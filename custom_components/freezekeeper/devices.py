"""Home Assistant devices for FreezeKeeper: one hub plus one device per top-level location."""
from __future__ import annotations

from urllib.parse import quote

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.device_registry import DeviceInfo

from .const import DOMAIN
from .models import FreezerUnit
from .store import FreezeKeeperStore

MANUFACTURER = "FreezeKeeper"


def hub_identifier(entry_id: str) -> tuple[str, str]:
    return (DOMAIN, entry_id)


def location_identifier(entry_id: str, location_id: str) -> tuple[str, str]:
    return (DOMAIN, f"{entry_id}_{location_id}")


def hub_device_info(entry_id: str, version: str) -> DeviceInfo:
    return DeviceInfo(
        identifiers={hub_identifier(entry_id)},
        name="FreezeKeeper",
        manufacturer=MANUFACTURER,
        model="Gesamtbestand",
        sw_version=version,
        configuration_url="homeassistant://freezekeeper",
    )


def hub_device_id(hass: HomeAssistant, entry_id: str) -> str | None:
    device = dr.async_get(hass).async_get_device_by_identifier(hub_identifier(entry_id), entry_id)
    return device.id if device else None


def location_device_info(entry_id: str, unit: FreezerUnit, hub_id: str | None) -> DeviceInfo:
    return DeviceInfo(
        identifiers={location_identifier(entry_id, unit.id)},
        name=unit.name,
        manufacturer=MANUFACTURER,
        model="Lagerort",
        via_device_id=hub_id,
        configuration_url=f"homeassistant://freezekeeper?location={quote(unit.id)}",
    )


@callback
def async_sync_devices(hass: HomeAssistant, entry_id: str, store: FreezeKeeperStore, version: str) -> None:
    """Create, rename and remove devices so they match the top-level locations."""
    reg = dr.async_get(hass)
    hub = reg.async_get_or_create_from_info(config_entry_id=entry_id, device_info=hub_device_info(entry_id, version))
    wanted = {location_identifier(entry_id, u.id): u for u in store.get_devices()}
    for ident, unit in wanted.items():
        device = reg.async_get_device_by_identifier(ident, entry_id)
        if device is None:
            reg.async_get_or_create_from_info(
                config_entry_id=entry_id, device_info=location_device_info(entry_id, unit, hub.id))
        elif device.name != unit.name:
            reg.async_update_device(device.id, name=unit.name)
    for device in dr.async_entries_for_config_entry(reg, entry_id):
        idents = {i for i in device.identifiers if i[0] == DOMAIN}
        if idents and hub_identifier(entry_id) not in idents and not idents & wanted.keys():
            reg.async_update_device(device.id, remove_config_entry_id=entry_id)


@callback
def async_location_areas(hass: HomeAssistant, entry_id: str, store: FreezeKeeperStore) -> dict[str, str]:
    """location id → HA area id, for devices that have an area."""
    reg = dr.async_get(hass)
    result: dict[str, str] = {}
    for unit in store.get_devices():
        device = reg.async_get_device_by_identifier(location_identifier(entry_id, unit.id), entry_id)
        if device and device.area_id:
            result[unit.id] = device.area_id
    return result


@callback
def async_set_location_area(hass: HomeAssistant, entry_id: str, location_id: str, area_id: str | None) -> None:
    reg = dr.async_get(hass)
    device = reg.async_get_device_by_identifier(location_identifier(entry_id, location_id), entry_id)
    if device is None:
        raise ValueError("Gerät zu diesem Lagerort nicht gefunden.")
    if area_id and ar.async_get(hass).async_get_area(area_id) is None:
        raise ValueError("Bereich nicht gefunden.")
    reg.async_update_device(device.id, area_id=area_id or None)


@callback
def async_list_areas(hass: HomeAssistant) -> list[dict[str, str]]:
    areas = ar.async_get(hass).async_list_areas()
    return sorted(({"id": a.id, "name": a.name} for a in areas), key=lambda a: a["name"].lower())
