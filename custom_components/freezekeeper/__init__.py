from __future__ import annotations

import json
import logging
import socket
from datetime import date
from pathlib import Path

import voluptuous as vol

_LOGGER = logging.getLogger(__name__)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
import homeassistant.helpers.config_validation as cv

from .const import (
    CONF_HA_URL,
    CONF_LABEL_OUTPUT,
    CONF_LABEL_TYPE,
    CONF_PRINT_1D_BARCODE,
    CONF_PRINTER_URL,
    DEFAULT_LABEL_TYPE,
    DEFAULT_PRINT_1D_BARCODE,
    DOMAIN,
    PLATFORMS,
)
from .devices import (
    async_list_areas,
    async_location_areas,
    async_set_location_area,
    async_sync_devices,
)
from .barcode_lookup import async_lookup_gtin, normalize_gtin
from .label_printer import ensure_label_images
from .models import FreezeCategory, FreezeEntry, FreezerUnit
from .store import FreezeKeeperStore
from .webhook import async_register_webhook


def _build_webhook_url(hass: HomeAssistant, webhook_id: str, ha_url: str = "") -> str:
    """Return the full webhook URL, trying multiple sources for the base URL."""
    base = _base_url(hass, ha_url)
    if not base:
        _LOGGER.warning("FreezeKeeper: keine HA-URL ermittelbar — QR ohne Webhook-URL")
        return ""
    _LOGGER.info("FreezeKeeper webhook URL konfiguriert")
    return f"{base}/api/webhook/{webhook_id}"


def _base_url(hass: HomeAssistant, ha_url: str = "") -> str:
    """Home Assistant base URL for QR codes, trying multiple sources; empty if none found."""
    # 0. Explicitly set in integration config (most reliable)
    base = ha_url.strip() or None

    # 1. Explicitly configured HA URLs
    if not base:
        base = hass.config.external_url or hass.config.internal_url

    # 2. HA network helper (also finds LAN IP when no URL configured)
    if not base:
        try:
            from homeassistant.helpers.network import NoURLAvailableError, get_url
            base = get_url(hass, allow_ip=True, prefer_external=False)
        except Exception:
            pass

    # 3. Detect local outbound IP via socket (works without any HA URL config)
    if not base:
        try:
            port = 8123
            if hass.config.api:
                port = hass.config.api.port
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("8.8.8.8", 80))
                base = f"http://{s.getsockname()[0]}:{port}"
        except Exception:
            pass

    return (base or "").rstrip("/")


_VERSION    = json.loads((Path(__file__).parent / "manifest.json").read_text()).get("version", "0")
_CARD_JS    = "freezekeeper-card.js"
_PANEL_HTML = "freezekeeper-panel.html"
# Frontend files are served straight from the integration folder (HA static paths), nothing is copied to www/.
_STATIC     = f"/{DOMAIN}_static"
_CARD_URL   = f"{_STATIC}/{_CARD_JS}?v={_VERSION}-sheet22"
_PANEL_URL  = f"{_STATIC}/{_PANEL_HTML}?v={_VERSION}-filter2"
_PANEL_JS_URL = f"{_STATIC}/freezekeeper-panel.js?v={_VERSION}-sheet22"
# Card, panel, barcode fallback for browsers without BarcodeDetector (iOS Safari), the <label-sheet>
# component (prebuilt, source in the separate FreezeKeeper-Web folder) and the label templates.
_STATIC_FILES = (_CARD_JS, _PANEL_HTML, "freezekeeper-panel.js", "freezekeeper-barcode.js", "zxing_reader.wasm",
                 "freezekeeper-label-sheet.js", "freezekeeper-label-normal.svg",
                 "freezekeeper-label-dark.svg", "freezekeeper-label-small.svg")
# Old versions copied the files to www/ and loaded them from /local/; their Lovelace resources are removed.
_OLD_CARD_URL = f"/local/{_CARD_JS}"


def _label_dir(hass: HomeAssistant) -> Path:
    """Generated label images: a cache in the config folder, like HA's own tts/ folder."""
    return Path(hass.config.path(f"{DOMAIN}_labels"))


async def _deploy_static_files(hass: HomeAssistant) -> None:
    from homeassistant.components.frontend import add_extra_js_url
    from homeassistant.components.http import StaticPathConfig
    from homeassistant.const import EVENT_HOMEASSISTANT_STARTED

    # Routes live for the whole HA run; a reload of the integration must not add them twice.
    if not hass.data.get(f"{DOMAIN}_static"):
        here, labels = Path(__file__).parent, _label_dir(hass)
        await hass.async_add_executor_job(lambda: labels.mkdir(exist_ok=True))
        # Label images stay public (no HA login), as before under /local/, so they can be printed directly.
        # Browser caching like /local/ (31 days): every URL carries a version (?v=) or a content hash in its name.
        await hass.http.async_register_static_paths(
            [StaticPathConfig(f"{_STATIC}/{f}", str(here / f), True) for f in _STATIC_FILES]
            + [StaticPathConfig(f"{_STATIC}/labels", str(labels), True)]
        )
        hass.data[f"{DOMAIN}_static"] = True

    add_extra_js_url(hass, _CARD_URL)

    if hass.is_running:
        await _cleanup_lovelace_resources(hass)
    else:
        async def _on_started(_event) -> None:
            await _cleanup_lovelace_resources(hass)
        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _on_started)


async def _register_panel(hass: HomeAssistant) -> None:
    # Custom panel (freezekeeper-panel.js) that hosts the panel page in an iframe without the white flash
    # of HA's plain iframe panel; same URL /freezekeeper as before.
    from homeassistant.components.panel_custom import async_register_panel
    try:
        await async_register_panel(
            hass,
            frontend_url_path="freezekeeper",
            webcomponent_name="freezekeeper-panel",
            sidebar_title="FreezeKeeper",
            sidebar_icon="mdi:snowflake",
            module_url=_PANEL_JS_URL,
            config={"url": _PANEL_URL},
            require_admin=False,
        )
        _LOGGER.info("FreezeKeeper: Panel /freezekeeper registriert")
    except ValueError:
        pass  # already registered (e.g. integration reloaded)


async def _cleanup_lovelace_resources(hass: HomeAssistant) -> None:
    """Remove all FreezeKeeper entries from Lovelace resources.

    add_extra_js_url handles card loading — Lovelace resource entries are
    redundant and cause duplicate-load bugs when HA restarts mid-setup.
    """
    old = {_OLD_CARD_URL, f"{_STATIC}/{_CARD_JS}"}
    try:
        ll = hass.data.get("lovelace")
        resources = getattr(ll, "resources", None) if ll is not None else None
        if resources is None or not hasattr(resources, "async_delete_item"):
            return
        raw = await resources.async_get_info()
        if isinstance(raw, dict):
            item_list = [{"id": k, **v} if isinstance(v, dict) else v
                         for k, v in raw.items()]
        else:
            item_list = list(raw) if raw is not None else []

        def _res_url(item) -> str:
            return item.get("url", "") if isinstance(item, dict) else getattr(item, "url", "")

        def _res_id(item):
            return item.get("id") if isinstance(item, dict) else getattr(item, "id", None)

        for item in item_list:
            # Manually added resources may carry stray whitespace around the URL.
            if _res_url(item).split("?")[0].strip() in old:
                try:
                    await resources.async_delete_item(_res_id(item))
                    _LOGGER.info("FreezeKeeper: Lovelace-Ressource bereinigt: %s", _res_url(item))
                except Exception as exc:
                    _LOGGER.warning("FreezeKeeper: Bereinigung fehlgeschlagen: %s", exc)
    except Exception as exc:
        _LOGGER.warning("FreezeKeeper: Lovelace-Cleanup fehlgeschlagen: %s", exc)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    try:
        await _deploy_static_files(hass)
    except Exception as exc:
        _LOGGER.warning("FreezeKeeper: Dateien für Karte und Panel konnten nicht registriert werden: %s", exc)
    try:
        await _register_panel(hass)
    except Exception as exc:
        _LOGGER.warning("FreezeKeeper: Panel konnte nicht registriert werden: %s", exc)

    store = FreezeKeeperStore(hass)
    await store.async_load()
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = store

    # One HA device per top-level location; follows renames and deletions.
    def _sync_devices() -> None:
        async_sync_devices(hass, entry.entry_id, store, _VERSION)

    _sync_devices()
    store.register_listener(_sync_devices)
    entry.async_on_unload(lambda: store.unregister_listener(_sync_devices))

    _migrate_entity_ids(hass, entry)
    await async_register_webhook(hass, entry, store)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    if not hass.services.has_service(DOMAIN, "add_entries"):
        _register_services(hass, store)

    return True


def _migrate_entity_ids(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Device count sensors are called "Anzahl": sensor.<device>_freezekeeper → sensor.<device>_anzahl."""
    from homeassistant.helpers import entity_registry as er
    reg = er.async_get(hass)
    for ent in er.async_entries_for_config_entry(reg, entry.entry_id):
        if ent.domain == "sensor" and ent.unique_id.endswith("_total") and ent.entity_id.endswith("_freezekeeper"):
            new_id = ent.entity_id.removesuffix("_freezekeeper") + "_anzahl"
            if reg.async_get(new_id) is None:
                reg.async_update_entity(ent.entity_id, new_entity_id=new_id)
    # "Nächstes Ablaufdatum" uses the same prefix as the count sensor of its device.
    for ent in er.async_entries_for_config_entry(reg, entry.entry_id):
        if ent.domain != "sensor" or not ent.unique_id.endswith("_next_expiry"):
            continue
        count_uid = ent.unique_id.removesuffix("_next_expiry") + "_total"
        count_id = reg.async_get_entity_id("sensor", DOMAIN, count_uid)
        if count_id and count_id.endswith("_anzahl"):
            new_id = count_id.removesuffix("_anzahl") + "_nachstes_ablaufdatum"
            if ent.entity_id != new_id and reg.async_get(new_id) is None:
                reg.async_update_entity(ent.entity_id, new_entity_id=new_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    from homeassistant.components.webhook import async_unregister

    webhook_id: str | None = entry.data.get("webhook_id")
    if webhook_id:
        async_unregister(hass, webhook_id)

    try:
        from homeassistant.components.frontend import async_remove_panel
        async_remove_panel(hass, "freezekeeper")
    except Exception:
        pass

    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        hass.data[DOMAIN].pop(entry.entry_id)
    return unloaded


def _print_error_message(exc: Exception, printer_url: str) -> str:
    """Turn a print exception into a message the panel can show."""
    detail = str(exc) or exc.__class__.__name__
    if not printer_url:
        return "Drucker-URL nicht konfiguriert (Einstellungen → Geräte & Dienste → FreezeKeeper)."
    if isinstance(exc, OSError):  # covers ConnectionError, TimeoutError, socket errors
        return f"Drucker nicht erreichbar ({printer_url}): {detail}"
    return f"Etikettendruck fehlgeschlagen: {exc.__class__.__name__}: {detail}"


def _register_services(hass: HomeAssistant, store: FreezeKeeperStore) -> None:

    async def labelled_entries(entries: list[FreezeEntry]) -> list[dict]:
        cfg = hass.config_entries.async_entries(DOMAIN)
        entry_data = {**cfg[0].data, **cfg[0].options} if cfg else {}
        webhook_id = entry_data.get("webhook_id", "")
        try:
            urls = await hass.async_add_executor_job(
                ensure_label_images,
                entries,
                {c.id: c for c in store.get_categories()},
                {u.id: u for u in store.get_freezer_units()},
                _label_dir(hass),
                _build_webhook_url(hass, webhook_id, entry_data.get(CONF_HA_URL, "")),
                webhook_id,
            ) if entries else {}
        except Exception:
            _LOGGER.exception("FreezeKeeper: Etiketten konnten nicht gespeichert werden")
            urls = {}
        return [{**entry.to_dict(), "label_url": urls.get(entry.id)} for entry in entries]

    async def add_entries(call: ServiceCall) -> dict:
        frozen_date_raw: str | None = call.data.get("frozen_date")
        frozen_date = date.fromisoformat(frozen_date_raw) if frozen_date_raw else date.today()
        gtin_raw: str = (call.data.get("gtin") or "").strip()
        gtin = normalize_gtin(gtin_raw) if gtin_raw else None
        if gtin_raw and gtin is None:
            raise ServiceValidationError("Ungültige EAN: 8 bis 14 Ziffern erwartet.")
        try:
            entries = await store.async_add_entries(
                description=call.data["description"],
                category_id=call.data["category_id"],
                portions=int(call.data["portions"]),
                package_total=int(call.data["package_total"]),
                freezer_unit=call.data["freezer_unit"],
                frozen_date=frozen_date,
                gtin=gtin,
                code=call.data.get("code"),
            )
        except ValueError as exc:
            raise ServiceValidationError(str(exc)) from exc
        return {"entries": await labelled_entries(entries)}

    async def lookup_code(call: ServiceCall) -> dict:
        status, entry = store.get_code_status(int(call.data["code"]))
        return {"status": status, "entry": entry.to_dict() if entry else None}

    async def restore(call: ServiceCall) -> dict:
        entry = await store.async_restore(int(call.data["id"]))
        if entry is None:
            raise ServiceValidationError(f"Eintrag {call.data['id']} ist nicht entnommen.")
        return {"entry": entry.to_dict()}

    async def lookup_gtin(call: ServiceCall) -> dict:
        gtin = normalize_gtin(call.data["gtin"])
        if gtin is None:
            raise ServiceValidationError("Ungültige EAN: 8 bis 14 Ziffern erwartet.")
        return await async_lookup_gtin(hass, store, gtin, _VERSION)

    async def update_entries(call: ServiceCall) -> dict:
        changes = {key: call.data[key] for key in (
            "description", "category_id", "portions", "freezer_unit", "frozen_date"
        ) if key in call.data}
        if "frozen_date" in changes:
            try:
                changes["frozen_date"] = date.fromisoformat(changes["frozen_date"])
            except ValueError as exc:
                raise ServiceValidationError("Ungültiges Einfrierdatum.") from exc
        try:
            entries = await store.async_update_entries(call.data["ids"], changes)
        except ValueError as exc:
            raise ServiceValidationError(str(exc)) from exc
        return {"entries": await labelled_entries(entries)}

    async def withdraw(call: ServiceCall) -> dict:
        entry = await store.async_withdraw(int(call.data["id"]))
        if entry is None:
            raise ServiceValidationError(
                f"Eintrag {call.data['id']} nicht gefunden oder bereits entnommen."
            )
        return {"entry": entry.to_dict()}

    async def get_entries(_call: ServiceCall) -> dict:
        entries = store.get_active_entries()
        return {
            "entries": await labelled_entries(entries),
            "counts": store.get_traffic_light_counts(),
            "today": date.today().isoformat(),
        }

    async def get_config(_call: ServiceCall) -> dict:
        cfg = hass.config_entries.async_entries(DOMAIN)
        entry_data = {**cfg[0].data, **cfg[0].options} if cfg else {}
        printer_configured = bool(entry_data.get(CONF_PRINTER_URL, "").strip())
        areas = async_list_areas(hass)
        area_names = {a["id"]: a["name"] for a in areas}
        location_areas = async_location_areas(hass, cfg[0].entry_id, store) if cfg else {}
        units = []
        for u in store.get_freezer_units():
            data = u.to_dict()
            area_id = location_areas.get(u.id)
            if area_id:
                data["area_id"] = area_id
                data["area_name"] = area_names.get(area_id, area_id)
            units.append(data)
        return {
            "categories": [c.to_dict() for c in store.get_categories()],
            "freezer_units": units,
            "areas": areas,
            "next_id": store.get_next_id(),
            "printer_configured": printer_configured,
            "label_output": entry_data.get(CONF_LABEL_OUTPUT)
                or ("brother" if printer_configured else "browser"),
            "sheet_formats": store.get_sheet_formats(),
            "base_url": _base_url(hass, entry_data.get(CONF_HA_URL, "")),
        }

    async def upsert_category(call: ServiceCall) -> None:
        await store.async_upsert_category(
            FreezeCategory(
                id=call.data["id"],
                name=call.data["name"],
                min_days=int(call.data["min_days"]),
                max_days=int(call.data["max_days"]),
            )
        )

    async def delete_category(call: ServiceCall) -> None:
        await store.async_delete_category(call.data["id"])

    async def upsert_freezer_unit(call: ServiceCall) -> None:
        parent_id = (call.data.get("parent_id") or "").strip()
        try:
            await store.async_upsert_freezer_unit(
                FreezerUnit(id=call.data["id"], name=call.data["name"],
                            short_name=call.data.get("short_name", "").strip(),
                            parent_id=parent_id)
            )
            # Area belongs to the HA device (devices only, not compartments).
            if "area_id" in call.data and not parent_id:
                cfg = hass.config_entries.async_entries(DOMAIN)
                async_set_location_area(hass, cfg[0].entry_id, call.data["id"], call.data["area_id"] or None)
        except ValueError as exc:
            raise ServiceValidationError(str(exc)) from exc

    async def delete_freezer_unit(call: ServiceCall) -> None:
        try:
            await store.async_delete_freezer_unit(call.data["id"])
        except ValueError as exc:
            raise ServiceValidationError(str(exc)) from exc

    async def move_entries(call: ServiceCall) -> dict:
        try:
            moved = await store.async_move_entries(call.data["from_id"], call.data["to_id"])
        except ValueError as exc:
            raise ServiceValidationError(str(exc)) from exc
        return {"moved": moved}

    async def set_next_id(call: ServiceCall) -> None:
        value = int(call.data["value"])
        if value < 1:
            raise ServiceValidationError("Startwert muss ≥ 1 sein.")
        await store.async_set_next_id(value)

    hass.services.async_register(
        DOMAIN, "add_entries", add_entries,
        schema=vol.Schema({
            vol.Required("description"): cv.string,
            vol.Required("category_id"): cv.string,
            vol.Required("portions"): vol.Coerce(int),
            vol.Required("package_total"): vol.Coerce(int),
            vol.Required("freezer_unit"): cv.string,
            vol.Optional("frozen_date"): cv.string,
            vol.Optional("gtin"): cv.string,
            vol.Optional("code"): vol.All(vol.Coerce(int), vol.Range(min=1)),
        }),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "lookup_code", lookup_code,
        schema=vol.Schema({vol.Required("code"): vol.All(vol.Coerce(int), vol.Range(min=1))}),
        supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN, "restore", restore,
        schema=vol.Schema({vol.Required("id"): vol.Coerce(int)}),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "lookup_gtin", lookup_gtin,
        schema=vol.Schema({vol.Required("gtin"): cv.string}),
        supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN, "update_entries", update_entries,
        schema=vol.Schema({
            vol.Required("ids"): vol.All([vol.Coerce(int)], vol.Length(min=1)),
            vol.Optional("description"): cv.string,
            vol.Optional("category_id"): cv.string,
            vol.Optional("portions"): vol.All(vol.Coerce(int), vol.Range(min=1, max=100)),
            vol.Optional("freezer_unit"): cv.string,
            vol.Optional("frozen_date"): cv.string,
        }),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "withdraw", withdraw,
        schema=vol.Schema({vol.Required("id"): vol.Coerce(int)}),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "get_entries", get_entries,
        schema=vol.Schema({}),
        supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN, "get_config", get_config,
        schema=vol.Schema({}),
        supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN, "upsert_category", upsert_category,
        schema=vol.Schema({
            vol.Required("id"): cv.string,
            vol.Required("name"): cv.string,
            vol.Required("min_days"): vol.Coerce(int),
            vol.Required("max_days"): vol.Coerce(int),
        }),
    )
    hass.services.async_register(
        DOMAIN, "delete_category", delete_category,
        schema=vol.Schema({vol.Required("id"): cv.string}),
    )
    hass.services.async_register(
        DOMAIN, "upsert_freezer_unit", upsert_freezer_unit,
        schema=vol.Schema({
            vol.Required("id"): cv.string,
            vol.Required("name"): cv.string,
            vol.Optional("short_name", default=""): cv.string,
            vol.Optional("parent_id", default=""): vol.Any(None, cv.string),
            vol.Optional("area_id"): vol.Any(None, cv.string),
        }),
    )
    hass.services.async_register(
        DOMAIN, "delete_freezer_unit", delete_freezer_unit,
        schema=vol.Schema({vol.Required("id"): cv.string}),
    )
    hass.services.async_register(
        DOMAIN, "move_entries", move_entries,
        schema=vol.Schema({vol.Required("from_id"): cv.string, vol.Required("to_id"): cv.string}),
        supports_response=SupportsResponse.OPTIONAL,
    )

    async def print_labels(call: ServiceCall) -> None:
        ids: list[int] = [int(i) for i in call.data["ids"]]
        entries = [store.get_entry(i) for i in ids]
        entries = [e for e in entries if e is not None]
        if not entries:
            raise ServiceValidationError("Keine gültigen Eintrags-IDs angegeben.")
        cfg = hass.config_entries.async_entries(DOMAIN)
        entry_data = {**(cfg[0].data if cfg else {}), **(cfg[0].options if cfg else {})}
        printer_url: str = entry_data.get(CONF_PRINTER_URL, "")
        label_type: str = entry_data.get(CONF_LABEL_TYPE, DEFAULT_LABEL_TYPE)
        use_1d: bool = entry_data.get(CONF_PRINT_1D_BARCODE, DEFAULT_PRINT_1D_BARCODE)
        webhook_id: str = entry_data.get("webhook_id", "")
        ha_url: str = entry_data.get(CONF_HA_URL, "")
        webhook_url_base = _build_webhook_url(hass, webhook_id, ha_url)
        from .label_printer import print_labels as _print
        try:
            await hass.async_add_executor_job(
                _print,
                entries,
                {c.id: c for c in store.get_categories()},
                {u.id: u for u in store.get_freezer_units()},
                printer_url,
                label_type,
                webhook_url_base,
                webhook_id,
                use_1d,
            )
        except Exception as exc:
            # Full traceback into the HA log, readable reason back to the caller.
            _LOGGER.exception("FreezeKeeper: Etikettendruck fehlgeschlagen")
            raise HomeAssistantError(_print_error_message(exc, printer_url)) from exc

    hass.services.async_register(
        DOMAIN, "print_labels", print_labels,
        schema=vol.Schema({vol.Required("ids"): [vol.Coerce(int)]}),
    )
    async def print_codes(call: ServiceCall) -> dict:
        # output "sheet": the panel lays the codes out on a label sheet; the Brother path comes later.
        count = int(call.data["count"])
        first = call.data.get("first")
        # first = next free code: issue them now (the panel confirms the print first).
        # first + count <= next free code: reprint of issued codes, nothing changes.
        next_id = store.get_next_id()
        if first is None or first == next_id:
            first = await store.async_reserve_codes(count)
        elif first + count > next_id:
            raise ServiceValidationError(
                f"Die Codes ab {first:06d} sind nicht mehr die nächsten freien (nächster: {next_id:06d})."
            )
        codes = list(range(first, first + count))
        return {"first": f"{codes[0]:06d}", "last": f"{codes[-1]:06d}", "codes": codes}

    async def set_sheet_formats(call: ServiceCall) -> None:
        await store.async_set_sheet_formats(call.data["formats"])

    async def get_label_assets(_call: ServiceCall) -> dict:
        return await store.async_get_label_assets()

    async def save_label_asset(call: ServiceCall) -> dict:
        kind, data = call.data["kind"], call.data["data"]
        if kind == "templates" and "<svg" not in data[:2000]:
            raise ServiceValidationError("Keine SVG-Datei.")
        return {"id": await store.async_save_label_asset(kind, call.data["name"].strip(), data)}

    async def delete_label_asset(call: ServiceCall) -> None:
        await store.async_delete_label_asset(call.data["kind"], call.data["id"])

    num = vol.All(vol.Coerce(float), vol.Range(min=0, max=1000))
    hass.services.async_register(
        DOMAIN, "print_codes", print_codes,
        schema=vol.Schema({
            vol.Required("count"): vol.All(vol.Coerce(int), vol.Range(min=1, max=1000)),
            vol.Optional("first"): vol.All(vol.Coerce(int), vol.Range(min=1)),
            vol.Optional("output", default="sheet"): vol.In(["sheet"]),
            vol.Optional("template"): cv.string,
        }),
        supports_response=SupportsResponse.OPTIONAL,
    )
    asset_kind = vol.In(["templates", "fonts"])
    hass.services.async_register(
        DOMAIN, "get_label_assets", get_label_assets,
        schema=vol.Schema({}), supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN, "save_label_asset", save_label_asset,
        schema=vol.Schema({
            vol.Required("kind"): asset_kind,
            vol.Required("name"): vol.All(cv.string, vol.Length(min=1, max=80)),
            # SVG text or a base64 font; 3 MB keeps fonts with many glyphs possible.
            vol.Required("data"): vol.All(cv.string, vol.Length(max=3_000_000)),
        }),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "delete_label_asset", delete_label_asset,
        schema=vol.Schema({vol.Required("kind"): asset_kind, vol.Required("id"): cv.string}),
    )
    hass.services.async_register(
        DOMAIN, "set_sheet_formats", set_sheet_formats,
        schema=vol.Schema({vol.Required("formats"): [vol.Schema({
            vol.Required("id"): cv.string,
            vol.Required("name"): cv.string,
            vol.Required("cols"): vol.All(vol.Coerce(int), vol.Range(min=1, max=20)),
            vol.Required("rows"): vol.All(vol.Coerce(int), vol.Range(min=1, max=40)),
            vol.Required("w"): num, vol.Required("h"): num,
            vol.Optional("gap_x", default=0): num, vol.Optional("gap_y", default=0): num,
            vol.Optional("top"): vol.Any(None, num), vol.Optional("left"): vol.Any(None, num),
            vol.Optional("page_w", default=210): num, vol.Optional("page_h", default=297): num,
        })]}),
    )
    hass.services.async_register(
        DOMAIN, "set_next_id", set_next_id,
        schema=vol.Schema({vol.Required("value"): vol.All(vol.Coerce(int), vol.Range(min=1))}),
    )
