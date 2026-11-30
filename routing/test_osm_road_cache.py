from __future__ import annotations

import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import requests

from routing.access_config import load_access_config
from routing.osm_road_cache import LocalRoadDataError, OSMRoadGraphCache, RoadGraphLoad


class OSMRoadGraphCacheTests(unittest.TestCase):
    def test_reuses_an_in_memory_graph_that_covers_the_requested_extent(self):
        outer_bbox = (-5.58, 42.592, -5.574, 42.598)
        inner_bbox = (-5.579, 42.593, -5.575, 42.597)
        loaded = RoadGraphLoad(graph=SimpleNamespace(), source="local-osm-cache", downloaded_at="2026-01-01T00:00:00+00:00", bbox=outer_bbox)
        with tempfile.TemporaryDirectory() as cache_dir:
            cache = OSMRoadGraphCache(cache_dir, 50_000, 30)
            with patch.object(cache, "_load_cached", return_value=loaded) as load_cached:
                self.assertIs(cache.load(outer_bbox), loaded)
                self.assertIs(cache.load(inner_bbox), loaded)

        load_cached.assert_called_once_with(outer_bbox)

    def test_rounds_up_decimal_timeout_in_real_osmnx_overpass_settings(self):
        import osmnx as ox
        from osmnx._overpass import _make_overpass_settings

        original_timeout = ox.settings.requests_timeout
        try:
            with patch.dict("os.environ", {"ACCESS_LOCAL_OSM_TIMEOUT_S": "45.1"}):
                with tempfile.TemporaryDirectory() as cache_dir:
                    config = load_access_config()
                    cache = OSMRoadGraphCache(cache_dir, 50_000, 30, timeout_s=config.local_osm_timeout_s)
                    ox.settings.requests_timeout = cache.overpass_timeout_s
                    self.assertEqual(cache.overpass_timeout_s, 46)
                    self.assertIn("[timeout:46]", _make_overpass_settings())
                    self.assertNotIn("45.1", _make_overpass_settings())
        finally:
            ox.settings.requests_timeout = original_timeout

    def test_logs_provider_bbox_http_status_and_original_traceback(self):
        response = SimpleNamespace(status_code=429, url="https://example.test/api/interpreter", text="too many requests")
        error = requests.HTTPError("rate limited")
        error.response = response
        fake_osmnx = SimpleNamespace(
            settings=SimpleNamespace(useful_tags_way=[]),
            graph_from_bbox=lambda *args, **kwargs: (_ for _ in ()).throw(error),
        )
        bbox = (-5.58, 42.592, -5.574, 42.598)
        with tempfile.TemporaryDirectory() as cache_dir, patch.dict(sys.modules, {"osmnx": fake_osmnx}):
            cache = OSMRoadGraphCache(
                cache_dir, 50_000, 30, timeout_s=45, overpass_url="https://example.test/api", max_retries=0,
            )
            with self.assertLogs("routing.osm_road_cache", "ERROR") as logs:
                with self.assertRaises(LocalRoadDataError) as raised:
                    cache.load(bbox)

        self.assertEqual(raised.exception.provider, "https://example.test/api")
        self.assertIsNotNone(raised.exception.request_id)
        output = "\n".join(logs.output)
        self.assertIn("request_id", output)
        self.assertIn("https://example.test/api", output)
        self.assertIn("429", output)
        self.assertIn("rate limited", output)
        self.assertIn("Traceback", output)
        self.assertFalse(fake_osmnx.settings.overpass_rate_limit)
        self.assertEqual(fake_osmnx.settings.requests_timeout, 45)


if __name__ == "__main__":
    unittest.main()
