import tempfile
import unittest
from dataclasses import replace
from datetime import date, datetime, timedelta
from pathlib import Path
from unittest.mock import AsyncMock

from custom_components.freezekeeper.label_printer import ensure_label_images
from custom_components.freezekeeper.models import EntryStatus, FreezeCategory, FreezeEntry, FreezerUnit
from custom_components.freezekeeper.store import FreezeKeeperStore


class BulkEditTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.store = FreezeKeeperStore.__new__(FreezeKeeperStore)
        self.store._categories = {
            "bread": FreezeCategory("bread", "Bread", 60, 90),
            "cake": FreezeCategory("cake", "Cake", 30, 45),
        }
        self.store._freezer_units = {
            "top": FreezerUnit("top", "Top"),
            "bottom": FreezerUnit("bottom", "Bottom"),
        }
        frozen = date(2026, 12, 1)
        self.store._entries = {
            entry_id: FreezeEntry(entry_id, "Rolls", "bread", 1, entry_id, 3,
                                  "top", frozen, frozen + timedelta(days=60),
                                  frozen + timedelta(days=90), EntryStatus.ACTIVE,
                                  datetime(2026, 12, 1))
            for entry_id in (1, 2, 3)
        }
        self.store._async_save = AsyncMock()

    async def test_updates_selected_entries_once(self):
        result = await self.store.async_update_entries([1, 2], {"freezer_unit": "bottom"})
        self.assertEqual([entry.freezer_unit for entry in result], ["bottom", "bottom"])
        self.assertEqual(self.store._entries[3].freezer_unit, "top")
        self.assertIsNotNone(result[0].updated_at)
        self.assertEqual(result[0].updated_at, result[1].updated_at)
        self.assertEqual(FreezeEntry.from_dict(result[0].to_dict()).updated_at, result[0].updated_at)
        self.assertIsNone(self.store._entries[3].updated_at)
        self.store._async_save.assert_awaited_once()

    async def test_unchanged_entry_keeps_its_update_date(self):
        result = await self.store.async_update_entries([1], {"freezer_unit": "top"})
        self.assertIsNone(result[0].updated_at)

    def test_old_entry_without_update_date_loads(self):
        data = self.store._entries[1].to_dict()
        del data["updated_at"]
        self.assertIsNone(FreezeEntry.from_dict(data).updated_at)

    async def test_invalid_selection_changes_nothing(self):
        with self.assertRaises(ValueError):
            await self.store.async_update_entries([1, 99], {"freezer_unit": "bottom"})
        self.assertEqual(self.store._entries[1].freezer_unit, "top")
        self.store._async_save.assert_not_awaited()

    async def test_category_and_date_recalculate_mhd(self):
        frozen = date(2026, 12, 7)
        await self.store.async_update_entries([1, 2], {"category_id": "cake", "frozen_date": frozen})
        self.assertEqual(self.store._entries[1].mhd_min, frozen + timedelta(days=30))
        self.assertEqual(self.store._entries[2].mhd_max, frozen + timedelta(days=45))
        self.store._async_save.assert_awaited_once()

    async def test_label_url_changes_when_an_entry_changes(self):
        entry = self.store._entries[1]
        with tempfile.TemporaryDirectory() as directory:
            args = (self.store._categories, self.store._freezer_units, Path(directory),
                    "http://ha.test/api/webhook/test", "test")
            before = ensure_label_images([entry], *args)[entry.id]
            after = ensure_label_images([replace(entry, freezer_unit="bottom")], *args)[entry.id]
            self.assertNotEqual(before, after)
            self.assertTrue((Path(directory) / before.rsplit("/", 1)[-1]).exists())
            self.assertTrue((Path(directory) / after.rsplit("/", 1)[-1]).exists())

    def test_label_gets_small_thumbnail_and_old_labels_are_backfilled(self):
        from PIL import Image
        entry = self.store._entries[1]
        with tempfile.TemporaryDirectory() as directory:
            args = (self.store._categories, self.store._freezer_units, Path(directory),
                    "http://ha.test/api/webhook/test", "test")
            name = ensure_label_images([entry], *args)[entry.id].rsplit("/", 1)[-1]
            thumb = Path(directory) / "thumbs" / name
            with Image.open(thumb) as image:
                self.assertLessEqual(max(image.size), 240)
            thumb.unlink()  # label from before thumbnails existed
            ensure_label_images([entry], *args)
            self.assertTrue(thumb.exists())

    def test_freezer_unit_short_name_is_optional(self):
        self.assertEqual(FreezerUnit.from_dict({"id": "a", "name": "A"}).short_name, "")
        unit = FreezerUnit("tk1", "TK Schublade 1 (oben)", "TK-1")
        self.assertEqual(FreezerUnit.from_dict(unit.to_dict()), unit)
        self.assertNotIn("short_name", FreezerUnit("a", "A").to_dict())
