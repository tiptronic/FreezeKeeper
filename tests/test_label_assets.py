import unittest
from unittest.mock import AsyncMock

from custom_components.freezekeeper.store import FreezeKeeperStore


class LabelAssetTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.store = FreezeKeeperStore.__new__(FreezeKeeperStore)
        self.store._assets = None
        self.store._assets_store = AsyncMock()
        self.store._assets_store.async_load.return_value = None

    async def test_save_replace_delete(self):
        first = await self.store.async_save_label_asset("templates", "Mein Design", "<svg/>")
        again = await self.store.async_save_label_asset("templates", "Mein Design", "<svg id='2'/>")
        self.assertEqual(first, again)  # same name replaces, keeps the id
        assets = await self.store.async_get_label_assets()
        self.assertEqual(assets["templates"], [{"id": first, "name": "Mein Design", "data": "<svg id='2'/>"}])
        await self.store.async_delete_label_asset("templates", first)
        self.assertEqual((await self.store.async_get_label_assets())["templates"], [])
        self.assertEqual(self.store._assets_store.async_save.await_count, 3)


if __name__ == "__main__":
    unittest.main()
