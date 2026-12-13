from __future__ import annotations

from collections.abc import Callable

from datetime import date

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, VERSION
from .devices import hub_device_id, hub_device_info, location_device_info
from .store import FreezeKeeperStore

# (key, entity name, icon); key None = all entries. Counts keep no long-term statistics.
SENSORS: list[tuple[str | None, str, str]] = [
    (None, "Anzahl", "mdi:counter"),
    ("due_soon", "Bald fällig", "mdi:snowflake-alert"),
    ("overdue", "Überfällig", "mdi:snowflake-off"),
]


def async_track_locations(
    hass: HomeAssistant,
    entry: ConfigEntry,
    store: FreezeKeeperStore,
    async_add_entities: AddEntitiesCallback,
    build: Callable[[str | None], list[Entity]],
) -> None:
    """Add entities for the hub and each device location; follow later changes."""
    known: dict[str | None, list[Entity]] = {}

    @callback
    def _sync() -> None:
        wanted = {None, *(u.id for u in store.get_devices())}
        new: list[Entity] = []
        for location_id in wanted - known.keys():
            known[location_id] = build(location_id)
            new.extend(known[location_id])
        # Removed locations: removing the device (devices.py) removes its entities.
        for location_id in known.keys() - wanted:
            known.pop(location_id)
        if new:
            async_add_entities(new)

    _sync()
    store.register_listener(_sync)
    entry.async_on_unload(lambda: store.unregister_listener(_sync))


class FreezeKeeperEntity(Entity):
    """Shared part: device info and store updates."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, hass: HomeAssistant, store: FreezeKeeperStore, entry_id: str,
                 location_id: str | None, version: str) -> None:
        self._store = store
        self._location_id = location_id
        if location_id is None:
            self._attr_device_info = hub_device_info(entry_id, version)
        else:
            unit = next(u for u in store.get_devices() if u.id == location_id)
            self._attr_device_info = location_device_info(entry_id, unit, hub_device_id(hass, entry_id))

    async def async_added_to_hass(self) -> None:
        self._store.register_listener(self._on_store_update)

    async def async_will_remove_from_hass(self) -> None:
        self._store.unregister_listener(self._on_store_update)

    @callback
    def _on_store_update(self) -> None:
        self.async_write_ha_state()


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    store: FreezeKeeperStore = hass.data[DOMAIN][entry.entry_id]
    version = VERSION

    def build(location_id: str | None) -> list[Entity]:
        return [FreezeKeeperSensor(hass, store, entry.entry_id, location_id, version, key, name, icon)
                for key, name, icon in SENSORS] + [
            FreezeKeeperNextExpirySensor(hass, store, entry.entry_id, location_id, version)]

    async_track_locations(hass, entry, store, async_add_entities, build)


def entry_place(store: FreezeKeeperStore, entry, within_device: bool) -> str:
    """Compartment name inside a device list, "Device · Compartment" in the hub list."""
    units = {u.id: u for u in store.get_freezer_units()}
    unit = units.get(entry.freezer_unit)
    if unit is None:
        return entry.freezer_unit
    if within_device:
        return unit.name if unit.parent_id else ""
    parent = units.get(unit.parent_id) if unit.parent_id else None
    return f"{parent.name} · {unit.name}" if parent else unit.name


class FreezeKeeperNextExpirySensor(FreezeKeeperEntity, SensorEntity):
    """Earliest best-before date in this device; the next entries as attribute."""

    _attr_device_class = SensorDeviceClass.DATE
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_icon = "mdi:calendar-clock"
    _attr_name = "Nächstes Ablaufdatum"
    NEXT = 5

    def __init__(self, hass, store, entry_id, location_id, version) -> None:
        super().__init__(hass, store, entry_id, location_id, version)
        self._attr_unique_id = f"freezekeeper_{entry_id}_{location_id or 'all'}_next_expiry"

    def _sorted(self):
        return sorted(self._store.get_active_entries_for(self._location_id), key=lambda e: (e.mhd_max, e.id))

    @property
    def native_value(self) -> date | None:
        entries = self._sorted()
        return entries[0].mhd_max if entries else None

    @property
    def extra_state_attributes(self) -> dict:
        inside = self._location_id is not None
        return {"next": [{
            "code": e.id,
            "description": e.description,
            "place": entry_place(self._store, e, inside),
            "due_soon": e.mhd_min.isoformat(),
            "best_before": e.mhd_max.isoformat(),
            "expiry_status": {"green": "ok", "orange": "due_soon", "red": "overdue"}[e.traffic_light().value],
        } for e in self._sorted()[: self.NEXT]]}


class FreezeKeeperSensor(FreezeKeeperEntity, SensorEntity):
    _attr_native_unit_of_measurement = "Einträge"
    # Counts are for automations; area views show the to-do list and the next expiry date instead.
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, hass, store, entry_id, location_id, version, key, name, icon) -> None:
        super().__init__(hass, store, entry_id, location_id, version)
        self._key = key
        self._attr_icon = icon
        if location_id is None and key is None:
            # Hub total: keeps its original id (sensor.freezekeeper) for existing cards.
            self._attr_unique_id = f"freezekeeper_{entry_id}_counts"
            self._attr_name = None
        else:
            self._attr_unique_id = f"freezekeeper_{entry_id}_{location_id or 'all'}_{key or 'total'}"
            self._attr_name = name

    def _counts(self) -> dict[str, int]:
        return self._store.get_status_counts(self._location_id)

    @property
    def native_value(self) -> int:
        counts = self._counts()
        return counts[self._key] if self._key else counts["total"]

    @property
    def extra_state_attributes(self) -> dict | None:
        if self._key:
            return None
        counts = self._counts()
        attrs: dict = {"ok": counts["ok"], "due_soon": counts["due_soon"], "overdue": counts["overdue"]}
        if self._location_id:
            attrs["location_id"] = self._location_id
        else:
            # Older dashboards read these names.
            attrs.update(green=counts["ok"], orange=counts["due_soon"], red=counts["overdue"], total=counts["total"])
        return attrs
