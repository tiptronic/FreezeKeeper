import unittest
from datetime import date, datetime, timedelta
from unittest.mock import AsyncMock

from custom_components.freezekeeper.models import EntryStatus, FreezeCategory, FreezeEntry, FreezerUnit
from custom_components.freezekeeper.store import FreezeKeeperStore


class LocationTest(unittest.IsolatedAsyncioTestCase):
    """Devices (locations without parent) with compartments, moving and deleting."""

    def setUp(self):
        self.store = FreezeKeeperStore.__new__(FreezeKeeperStore)
        self.store._categories = {"bread": FreezeCategory("bread", "Bread", 60, 90)}
        self.store._freezer_units = {
            "freezer": FreezerUnit("freezer", "Freezer", "TK-1"),
            "drawer_1": FreezerUnit("drawer_1", "Drawer 1", "S1", "freezer"),
            "drawer_2": FreezerUnit("drawer_2", "Drawer 2", "S2", "freezer"),
            "fridge": FreezerUnit("fridge", "Fridge"),
        }
        today = date.today()
        def entry(i, unit, days_left):
            frozen = today - timedelta(days=90 - days_left)
            return FreezeEntry(i, f"Item {i}", "bread", 1, 1, 1, unit, frozen,
                               frozen + timedelta(days=60), frozen + timedelta(days=90),
                               EntryStatus.ACTIVE, datetime(2026, 12, 1))
        self.store._entries = {1: entry(1, "drawer_1", 50), 2: entry(2, "drawer_2", -3),
                               3: entry(3, "freezer", 10), 4: entry(4, "fridge", 80)}
        self.store._async_save = AsyncMock()
        self.store._listeners = []

    def test_parent_id_round_trip(self):
        unit = FreezerUnit.from_dict(self.store._freezer_units["drawer_1"].to_dict())
        self.assertEqual(unit.parent_id, "freezer")
        self.assertNotIn("parent_id", self.store._freezer_units["fridge"].to_dict())

    def test_devices_and_counts_include_compartments(self):
        self.assertEqual({u.id for u in self.store.get_devices()}, {"freezer", "fridge"})
        self.assertEqual(self.store.get_device_id("drawer_2"), "freezer")
        counts = self.store.get_status_counts("freezer")
        self.assertEqual(counts, {"ok": 1, "due_soon": 1, "overdue": 1, "total": 3})
        self.assertEqual(self.store.get_status_counts()["total"], 4)

    async def test_compartment_needs_a_device_as_parent(self):
        with self.assertRaises(ValueError):
            await self.store.async_upsert_freezer_unit(FreezerUnit("x", "X", parent_id="drawer_1"))
        with self.assertRaises(ValueError):
            await self.store.async_upsert_freezer_unit(FreezerUnit("freezer", "Freezer", parent_id="fridge"))

    async def test_delete_refuses_locations_with_entries_or_compartments(self):
        with self.assertRaises(ValueError):
            await self.store.async_delete_freezer_unit("drawer_1")
        with self.assertRaises(ValueError):
            await self.store.async_delete_freezer_unit("freezer")
        self.store._freezer_units["empty"] = FreezerUnit("empty", "Empty", parent_id="fridge")
        await self.store.async_delete_freezer_unit("empty")
        self.assertNotIn("empty", self.store._freezer_units)

    async def test_move_all_entries_then_delete(self):
        moved = await self.store.async_move_entries("drawer_1", "fridge")
        self.assertEqual(moved, 1)
        self.assertEqual(self.store._entries[1].freezer_unit, "fridge")
        self.assertIsNotNone(self.store._entries[1].updated_at)
        await self.store.async_delete_freezer_unit("drawer_1")
        with self.assertRaises(ValueError):
            await self.store.async_move_entries("drawer_2", "missing")


if __name__ == "__main__":
    unittest.main()
