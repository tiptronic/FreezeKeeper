"""To-do list per device: each stored entry is an item; checking it off withdraws the entry."""
from __future__ import annotations

from homeassistant.components.todo import (
    TodoItem,
    TodoItemStatus,
    TodoListEntity,
    TodoListEntityFeature,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, VERSION
from .models import FreezeEntry
from .sensor import FreezeKeeperEntity, async_track_locations, entry_place
from .store import FreezeKeeperStore


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    store: FreezeKeeperStore = hass.data[DOMAIN][entry.entry_id]
    version = VERSION

    def build(location_id: str | None) -> list[Entity]:
        return [FreezeKeeperTodo(hass, store, entry.entry_id, location_id, version)]

    async_track_locations(hass, entry, store, async_add_entities, build)


def _portions(n: int) -> str:
    return f"{n} Portion" if n == 1 else f"{n} Portionen"


class FreezeKeeperTodo(FreezeKeeperEntity, TodoListEntity):
    _attr_name = "FreezeKeeper"
    _attr_icon = "mdi:fridge-outline"
    _attr_supported_features = TodoListEntityFeature.UPDATE_TODO_ITEM

    def __init__(self, hass, store, entry_id, location_id, version) -> None:
        super().__init__(hass, store, entry_id, location_id, version)
        self._attr_unique_id = f"freezekeeper_{entry_id}_{location_id or 'all'}_todo"
        if location_id is None:
            self._attr_name = None  # hub: todo.freezekeeper

    @property
    def todo_items(self) -> list[TodoItem]:
        entries = sorted(self._store.get_active_entries_for(self._location_id),
                         key=lambda e: (e.mhd_min, e.id))
        items = []
        for e in entries:
            place = entry_place(self._store, e, self._location_id is not None)
            items.append(TodoItem(
                uid=str(e.id),
                summary=f"{e.description} · {_portions(e.portions)}",
                description=f"Code {e.id} · {place}" if place else f"Code {e.id}",
                due=e.mhd_min,
                status=TodoItemStatus.NEEDS_ACTION,
            ))
        return items

    async def async_update_todo_item(self, item: TodoItem) -> None:
        if item.status != TodoItemStatus.COMPLETED:
            raise HomeAssistantError("Einträge werden in FreezeKeeper bearbeitet; hier nur abhaken (entnehmen).")
        if await self._store.async_withdraw(int(item.uid)) is None:
            raise HomeAssistantError(f"Eintrag {item.uid} nicht gefunden oder bereits entnommen.")
