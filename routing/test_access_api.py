from __future__ import annotations

import unittest
from types import SimpleNamespace

from fastapi import HTTPException

from routing.access_api import AccessRequest, CoverageConnectionRequest, create_app
from routing.access_config import AccessConfig


CONFIG = AccessConfig(
    port=8001, osrm_base_url="https://example.test", osrm_profile="driving", request_timeout_s=1,
    total_timeout_s=2, max_candidates=4, max_alternatives=2, max_workers=2, max_start_snap_m=100,
    max_remaining_separation_m=50, separation_competition_m=10, manual_point_max_offset_m=250,
    dedupe_distance_m=5, cors_origins=("http://localhost:5173",),
)
DESTINATION = {"type": "Polygon", "coordinates": [[[-5.001, 42.0], [-4.999, 42.0], [-4.999, 42.002], [-5.001, 42.002], [-5.001, 42.0]]]}


class Provider:
    def route(self, points, profile="driving", route_key=None):
        return SimpleNamespace(points=[points[0], points[1]], snap_distances_m=[1.0, 1.0])


class AccessApiTests(unittest.TestCase):
    def test_returns_network_route_and_distinct_access_points(self):
        app = create_app(CONFIG, Provider())
        endpoint = next(route.endpoint for route in app.routes if route.path == "/access-route")
        payload = endpoint(AccessRequest(start={"longitude": -5.01, "latitude": 42.01}, destination=DESTINATION))
        kinds = {feature["properties"].get("kind") for feature in payload["features"]}
        self.assertTrue({"network-route", "interior-reference", "proposed-entry", "network-endpoint"}.issubset(kinds))
        self.assertIn("remainingSeparationBlockedByObstacles", payload)
        self.assertIn("candidatesBlockedByObstacles", payload)
        self.assertEqual(payload["alternativesReturned"], 0)

    def test_accepts_obstacles_in_request_contract(self):
        request = AccessRequest(
            start={"longitude": -5.01, "latitude": 42.01},
            destination=DESTINATION,
            obstacles=[{"type": "Polygon", "coordinates": [[[-5.02, 42.02], [-5.019, 42.02], [-5.019, 42.021], [-5.02, 42.021], [-5.02, 42.02]]]}],
        )
        self.assertEqual(len(request.obstacles), 1)

    def test_returns_clear_error_when_provider_has_no_route(self):
        class FailingProvider:
            def route(self, *args, **kwargs):
                raise OSError("offline")

        app = create_app(CONFIG, FailingProvider())
        endpoint = next(route.endpoint for route in app.routes if route.path == "/access-route")
        with self.assertRaises(HTTPException) as raised:
            endpoint(AccessRequest(start={"longitude": -5.01, "latitude": 42.01}, destination=DESTINATION))
        self.assertEqual(raised.exception.status_code, 503)
        self.assertIn("offline", raised.exception.detail)
        self.assertNotIn("OSRM request failed: OSRM request failed", raised.exception.detail)

    def test_reports_coverage_geometry_mismatch_with_field_mismatch_code(self):
        app = create_app(CONFIG, Provider())
        endpoint = next(route.endpoint for route in app.routes if route.path == "/coverage-connection")
        other_field = {"type": "Polygon", "coordinates": [[[-5.011, 42.0], [-5.009, 42.0], [-5.009, 42.002], [-5.011, 42.002], [-5.011, 42.0]]]}

        with self.assertRaises(HTTPException) as raised:
            endpoint(CoverageConnectionRequest(
                destination=DESTINATION,
                coverageSource=other_field,
                entry={"longitude": -5.001, "latitude": 42.0},
                firstWaypoint={"longitude": -5.0, "latitude": 42.001},
            ))

        self.assertEqual(raised.exception.status_code, 422)
        self.assertEqual(raised.exception.detail["code"], "coverage-field-mismatch")


if __name__ == "__main__":
    unittest.main()
