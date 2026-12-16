from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import Any
from uuid import uuid4

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DEFAULT_CATEGORIES, DEFAULT_FREEZER_UNITS, STORAGE_KEY, STORAGE_VERSION
from .models import EntryStatus, FreezeCategory, FreezeEntry, FreezerUnit, TrafficLight


class FreezeKeeperStore:
    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._entries: dict[int, FreezeEntry] = {}
        self._categories: dict[str, FreezeCategory] = {}
        self._freezer_units: dict[str, FreezerUnit] = {}
        self._next_id: int = 1
        self._sheet_formats: list[dict[str, Any]] = []  # own label sheet formats; presets live in the panel
        # Uploaded label templates (SVG text) and fonts (base64): own file, so inventory saves stay small.
        self._assets_store: Store = Store(hass, 1, f"{STORAGE_KEY}.label_assets")
        self._assets: dict[str, list[dict[str, str]]] | None = None
        self._listeners: list[Callable[[], None]] = []

    # ── Lifecycle ──────────────────────────────────────────────────────────

    async def async_load(self) -> None:
        data: dict[str, Any] | None = await self._store.async_load()
        if data is None:
            self._categories = {c["id"]: FreezeCategory.from_dict(c) for c in DEFAULT_CATEGORIES}
            self._freezer_units = {u["id"]: FreezerUnit.from_dict(u) for u in DEFAULT_FREEZER_UNITS}
            return
        self._entries = {e["id"]: FreezeEntry.from_dict(e) for e in data.get("entries", [])}
        self._categories = {
            c["id"]: FreezeCategory.from_dict(c)
            for c in data.get("categories", DEFAULT_CATEGORIES)
        }
        self._freezer_units = {
            u["id"]: FreezerUnit.from_dict(u)
            for u in data.get("freezer_units", DEFAULT_FREEZER_UNITS)
        }
        self._next_id = data.get("next_id", 1)
        self._sheet_formats = data.get("sheet_formats", [])

    async def _async_save(self) -> None:
        await self._store.async_save({
            "entries": [e.to_dict() for e in self._entries.values()],
            "categories": [c.to_dict() for c in self._categories.values()],
            "freezer_units": [u.to_dict() for u in self._freezer_units.values()],
            "next_id": self._next_id,
            "sheet_formats": self._sheet_formats,
        })
        for cb in list(self._listeners):
            cb()

    def register_listener(self, cb: Callable[[], None]) -> None:
        self._listeners.append(cb)

    def unregister_listener(self, cb: Callable[[], None]) -> None:
        self._listeners.remove(cb)

    # ── Entries ────────────────────────────────────────────────────────────

    async def async_add_entries(
        self,
        description: str,
        category_id: str,
        portions: int,
        package_total: int,
        freezer_unit: str,
        frozen_date: date,
        gtin: str | None = None,
        code: int | None = None,
    ) -> list[FreezeEntry]:
        # code: a pre-printed label that is not assigned yet; it becomes the first package's id.
        if code is not None and self.get_code_status(code)[0] != "free":
            raise ValueError(f"Code {code} ist nicht frei.")
        category = self._categories[category_id]
        mhd_min = frozen_date + timedelta(days=category.min_days)
        mhd_max = frozen_date + timedelta(days=category.max_days)
        now = datetime.now()
        new_entries: list[FreezeEntry] = []
        for i in range(1, package_total + 1):
            entry_id = code if code is not None and i == 1 else self._next_id
            entry = FreezeEntry(
                id=entry_id,
                description=description,
                category_id=category_id,
                portions=portions,
                package_index=i,
                package_total=package_total,
                freezer_unit=freezer_unit,
                frozen_date=frozen_date,
                mhd_min=mhd_min,
                mhd_max=mhd_max,
                status=EntryStatus.ACTIVE,
                created_at=now,
                gtin=gtin or None,
            )
            self._entries[entry_id] = entry
            if entry_id == self._next_id:
                self._next_id += 1
            new_entries.append(entry)
        await self._async_save()
        return new_entries

    def get_code_status(self, code: int) -> tuple[str, FreezeEntry | None]:
        """active / withdrawn (entry exists), free (issued, e.g. pre-printed, not assigned), unknown."""
        entry = self._entries.get(code)
        if entry is not None:
            return entry.status.value, entry
        return ("free" if 1 <= code < self._next_id else "unknown"), None

    async def async_restore(self, entry_id: int) -> FreezeEntry | None:
        """Undo a withdrawal."""
        entry = self._entries.get(entry_id)
        if entry is None or entry.status != EntryStatus.WITHDRAWN:
            return None
        entry.status = EntryStatus.ACTIVE
        entry.withdrawn_at = None
        await self._async_save()
        return entry

    async def async_withdraw(self, entry_id: int) -> FreezeEntry | None:
        entry = self._entries.get(entry_id)
        if entry is None or entry.status == EntryStatus.WITHDRAWN:
            return None
        entry.status = EntryStatus.WITHDRAWN
        entry.withdrawn_at = datetime.now()
        await self._async_save()
        return entry

    async def async_update_entries(self, ids: list[int], changes: dict[str, Any]) -> list[FreezeEntry]:
        allowed = {"description", "category_id", "portions", "freezer_unit", "frozen_date"}
        if not ids or len(ids) != len(set(ids)) or not changes or not changes.keys() <= allowed:
            raise ValueError("Einträge und mindestens ein gültiges Feld angeben.")
        entries = [self._entries.get(entry_id) for entry_id in ids]
        if any(entry is None or entry.status != EntryStatus.ACTIVE for entry in entries):
            raise ValueError("Mindestens ein Eintrag fehlt oder wurde bereits entnommen.")
        if "description" in changes and not changes["description"].strip():
            raise ValueError("Beschreibung darf nicht leer sein.")
        if "description" in changes:
            changes = {**changes, "description": changes["description"].strip()}
        if "category_id" in changes and changes["category_id"] not in self._categories:
            raise ValueError("Kategorie nicht gefunden.")
        if "freezer_unit" in changes and changes["freezer_unit"] not in self._freezer_units:
            raise ValueError("Gefriereinheit nicht gefunden.")
        if "portions" in changes and not 1 <= changes["portions"] <= 100:
            raise ValueError("Portionen müssen zwischen 1 und 100 liegen.")
        if "frozen_date" in changes and not isinstance(changes["frozen_date"], date):
            raise ValueError("Ungültiges Einfrierdatum.")

        updated = []
        now = datetime.now()
        for entry in entries:
            fields = changes.copy()
            if "category_id" in changes or "frozen_date" in changes:
                category = self._categories[fields.get("category_id", entry.category_id)]
                frozen_date = fields.get("frozen_date", entry.frozen_date)
                fields["mhd_min"] = frozen_date + timedelta(days=category.min_days)
                fields["mhd_max"] = frozen_date + timedelta(days=category.max_days)
            changed = any(getattr(entry, key) != value for key, value in fields.items())
            updated.append(replace(entry, **fields, updated_at=now if changed else entry.updated_at))
        self._entries.update(zip(ids, updated))
        await self._async_save()
        return updated

    def get_latest_entry_by_gtin(self, gtin: str) -> FreezeEntry | None:
        """Most recently created entry (active or withdrawn) with this GTIN."""
        matches = [e for e in self._entries.values() if e.gtin == gtin]
        return max(matches, key=lambda e: (e.created_at, e.id), default=None)

    def get_entry(self, entry_id: int) -> FreezeEntry | None:
        return self._entries.get(entry_id)

    def get_active_entries(self) -> list[FreezeEntry]:
        return [e for e in self._entries.values() if e.status == EntryStatus.ACTIVE]

    def get_device_id(self, unit_id: str) -> str:
        """Device a location belongs to: its parent if it is a compartment, else itself."""
        unit = self._freezer_units.get(unit_id)
        return unit.parent_id if unit and unit.parent_id else unit_id

    def get_devices(self) -> list[FreezerUnit]:
        """Locations without a parent; each one is a Home Assistant device."""
        return [u for u in self._freezer_units.values() if not u.parent_id]

    def get_active_entries_for(self, device_id: str | None) -> list[FreezeEntry]:
        """Active entries of one device and its compartments; None = all."""
        active = self.get_active_entries()
        if device_id is None:
            return active
        return [e for e in active if self.get_device_id(e.freezer_unit) == device_id]

    def get_status_counts(self, device_id: str | None = None) -> dict[str, int]:
        entries = self.get_active_entries_for(device_id)
        counts = {"ok": 0, "due_soon": 0, "overdue": 0}
        names = {TrafficLight.GREEN: "ok", TrafficLight.ORANGE: "due_soon", TrafficLight.RED: "overdue"}
        for entry in entries:
            counts[names[entry.traffic_light()]] += 1
        return {**counts, "total": len(entries)}

    def get_traffic_light_counts(self) -> dict[str, int]:
        active = self.get_active_entries()
        counts: dict[str, int] = {tl.value: 0 for tl in TrafficLight}
        for entry in active:
            counts[entry.traffic_light().value] += 1
        return {
            "green": counts[TrafficLight.GREEN],
            "orange": counts[TrafficLight.ORANGE],
            "red": counts[TrafficLight.RED],
            "total": len(active),
        }

    # ── Categories ─────────────────────────────────────────────────────────

    def get_categories(self) -> list[FreezeCategory]:
        return list(self._categories.values())

    async def async_upsert_category(self, category: FreezeCategory) -> None:
        self._categories[category.id] = category
        await self._async_save()

    async def async_delete_category(self, category_id: str) -> None:
        self._categories.pop(category_id, None)
        await self._async_save()

    # ── Freezer Units ──────────────────────────────────────────────────────

    def get_next_id(self) -> int:
        return self._next_id

    async def async_reserve_codes(self, count: int) -> int:
        """Issue the next `count` codes for pre-printed labels; returns the first."""
        if count < 1:
            raise ValueError("Anzahl muss mindestens 1 sein.")
        first = self._next_id
        self._next_id += count
        await self._async_save()
        return first

    def get_sheet_formats(self) -> list[dict[str, Any]]:
        return self._sheet_formats

    async def async_set_sheet_formats(self, formats: list[dict[str, Any]]) -> None:
        self._sheet_formats = formats
        await self._async_save()

    async def async_get_label_assets(self) -> dict[str, list[dict[str, str]]]:
        if self._assets is None:
            self._assets = await self._assets_store.async_load() or {"templates": [], "fonts": []}
        return self._assets

    async def async_save_label_asset(self, kind: str, name: str, data: str) -> str:
        """kind: templates or fonts. Same name replaces the old one; returns the asset id."""
        assets = await self.async_get_label_assets()
        items = assets.setdefault(kind, [])
        old = next((a for a in items if a["name"] == name), None)
        asset_id = old["id"] if old else uuid4().hex[:12]
        if old:
            items.remove(old)
        items.append({"id": asset_id, "name": name, "data": data})
        await self._assets_store.async_save(assets)
        return asset_id

    async def async_delete_label_asset(self, kind: str, asset_id: str) -> None:
        assets = await self.async_get_label_assets()
        assets[kind] = [a for a in assets.get(kind, []) if a["id"] != asset_id]
        await self._assets_store.async_save(assets)

    async def async_set_next_id(self, value: int) -> None:
        self._next_id = value
        await self._async_save()

    async def async_move_entries(self, from_id: str, to_id: str) -> int:
        """Move all active entries of one location to another; returns how many moved."""
        if to_id not in self._freezer_units:
            raise ValueError("Ziel-Lagerort nicht gefunden.")
        if from_id == to_id:
            raise ValueError("Quelle und Ziel sind gleich.")
        now = datetime.now()
        moved = [e.id for e in self.get_active_entries() if e.freezer_unit == from_id]
        for entry_id in moved:
            self._entries[entry_id] = replace(self._entries[entry_id], freezer_unit=to_id, updated_at=now)
        if moved:
            await self._async_save()
        return len(moved)

    def get_freezer_units(self) -> list[FreezerUnit]:
        return list(self._freezer_units.values())

    async def async_upsert_freezer_unit(self, unit: FreezerUnit) -> None:
        if unit.parent_id:
            parent = self._freezer_units.get(unit.parent_id)
            if parent is None or parent.parent_id or parent.id == unit.id:
                raise ValueError("Übergeordneter Ort muss ein Gerät sein.")
            if any(u.parent_id == unit.id for u in self._freezer_units.values()):
                raise ValueError("Ein Gerät mit Fächern kann kein Fach werden.")
        self._freezer_units[unit.id] = unit
        await self._async_save()

    async def async_delete_freezer_unit(self, unit_id: str) -> None:
        if any(u.parent_id == unit_id for u in self._freezer_units.values()):
            raise ValueError("Zuerst die Fächer dieses Geräts löschen oder verschieben.")
        count = sum(1 for e in self.get_active_entries() if e.freezer_unit == unit_id)
        if count:
            name = self._freezer_units[unit_id].name if unit_id in self._freezer_units else unit_id
            word = "Eintrag" if count == 1 else "Einträge"
            raise ValueError(f"In „{name}“ liegen noch {count} {word}. Zuerst verschieben.")
        self._freezer_units.pop(unit_id, None)
        await self._async_save()
