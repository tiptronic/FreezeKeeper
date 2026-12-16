import unittest
from datetime import date, datetime
from unittest.mock import AsyncMock

from custom_components.freezekeeper.models import EntryStatus, FreezeCategory, FreezeEntry
from custom_components.freezekeeper.store import FreezeKeeperStore


class CodeTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.store = FreezeKeeperStore.__new__(FreezeKeeperStore)
        self.store._categories = {"bread": FreezeCategory("bread", "Bread", 60, 90)}
        d = date(2026, 12, 1)
        self.store._entries = {
            1: FreezeEntry(1, "Rolls", "bread", 1, 1, 1, "top", d, d, d, EntryStatus.ACTIVE, datetime(2026, 12, 1)),
            2: FreezeEntry(2, "Cake", "bread", 1, 1, 1, "top", d, d, d, EntryStatus.WITHDRAWN, datetime(2026, 12, 1)),
        }
        self.store._next_id = 10  # 3..9 issued (e.g. pre-printed), not assigned
        self.store._async_save = AsyncMock()

    def test_status(self):
        self.assertEqual(self.store.get_code_status(1)[0], "active")
        self.assertEqual(self.store.get_code_status(2)[0], "withdrawn")
        self.assertEqual(self.store.get_code_status(5), ("free", None))
        self.assertEqual(self.store.get_code_status(10), ("unknown", None))

    async def test_add_with_free_code(self):
        new = await self.store.async_add_entries("Soup", "bread", 1, 2, "top", date(2026, 12, 15), code=5)
        self.assertEqual([e.id for e in new], [5, 10])
        self.assertEqual(self.store._next_id, 11)
        self.assertEqual(self.store.get_code_status(5)[0], "active")

    async def test_add_with_taken_code_fails(self):
        with self.assertRaises(ValueError):
            await self.store.async_add_entries("Soup", "bread", 1, 1, "top", date(2026, 12, 15), code=1)

    async def test_reserve_codes(self):
        self.assertEqual(await self.store.async_reserve_codes(20), 10)
        self.assertEqual(self.store._next_id, 30)
        self.assertEqual(self.store.get_code_status(29), ("free", None))
        with self.assertRaises(ValueError):
            await self.store.async_reserve_codes(0)

    async def test_restore(self):
        entry = await self.store.async_restore(2)
        self.assertEqual(entry.status, EntryStatus.ACTIVE)
        self.assertIsNone(entry.withdrawn_at)
        self.assertIsNone(await self.store.async_restore(1))


if __name__ == "__main__":
    unittest.main()
