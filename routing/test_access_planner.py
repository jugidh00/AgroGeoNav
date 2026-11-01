from __future__ import annotations

import unittest
from types import SimpleNamespace

from routing.access_config import AccessConfig
from routing.access_planner import AccessPlanningError, AccessProviderError, plan_access


CONFIG = AccessConfig(
    port=8001,
    osrm_base_url="https://example.test",
    osrm_profile="driving",
    request_timeout_s=1,
    total_timeout_s=2,
    max_candidates=4,
    max_alternatives=2,
    max_workers=2,
    max_start_snap_m=100,
    max_remaining_separation_m=50,
    separation_competition_m=10,
    manual_point_max_offset_m=250,
    dedupe_distance_m=5,
    cors_origins=("http://localhost:5173",),
)

DESTINATION = {
    "type": "Polygon",
    "coordinates": [[[-5.001, 42.0], [-4.999, 42.0], [-4.999, 42.002], [-5.001, 42.002], [-5.001, 42.0]]],
}


class Provider:
    def __init__(self, callback):
        self.callback = callback

    def route(self, points, profile="driving", route_key=None):
        return self.callback(points)


class AlternativesProvider:
    def __init__(self, callback):
        self.callback = callback

    def route(self, points, profile="driving", route_key=None):
        return self.callback(points)[0]

    def route_alternatives(self, points, profile="driving", route_key=None, alternatives=0):
        return self.callback(points)[: alternatives + 1]


def route_to(entry, endpoint=None, start_snap=1.0):
    endpoint = endpoint or entry
    return SimpleNamespace(points=[(42.01, -5.01), endpoint], snap_distances_m=[start_snap, 1.0])


class AccessPlannerTests(unittest.TestCase):
    def test_uses_interior_reference_and_selects_near_network_candidate(self):
        def callback(points):
            entry = points[1]
            # The western candidate is deliberately 80 m from the boundary and must be rejected.
            endpoint = (entry[0], entry[1] - 0.001) if entry[1] < -5.0005 else entry
            return route_to(entry, endpoint)

        plan = plan_access((42.01, -5.01), DESTINATION, Provider(callback), CONFIG)
        self.assertGreaterEqual(plan.candidates_considered, 4)
        self.assertLessEqual(plan.remaining_separation_m, CONFIG.max_remaining_separation_m)
        self.assertTrue(42.0 < plan.interior_reference[0] < 42.002)
        self.assertTrue(-5.001 < plan.interior_reference[1] < -4.999)

    def test_deduplicates_network_endpoints_deterministically(self):
        shared = (42.0, -5.0)
        plan = plan_access(
            (42.01, -5.01),
            DESTINATION,
            Provider(lambda points: route_to(points[1], shared)),
            CONFIG,
        )
        self.assertEqual(plan.candidates_accepted, 1)
        self.assertEqual(plan.network_endpoint, shared)

    def test_rejects_excessive_remaining_separation(self):
        with self.assertRaisesRegex(AccessPlanningError, "No acceptable network approach"):
            plan_access(
                (42.01, -5.01),
                DESTINATION,
                Provider(lambda points: route_to(points[1], (42.01, -5.01))),
                CONFIG,
            )

    def test_rejects_provider_failures_when_no_candidate_survives(self):
        with self.assertRaisesRegex(AccessProviderError, "offline"):
            plan_access((42.01, -5.01), DESTINATION, Provider(lambda points: (_ for _ in ()).throw(OSError("offline"))), CONFIG)

    def test_manual_correction_projects_to_boundary(self):
        requested = (42.001, -4.9988)
        plan = plan_access((42.01, -5.01), DESTINATION, Provider(lambda points: route_to(points[1])), CONFIG, requested)
        self.assertEqual(plan.requested_entry, requested)
        self.assertAlmostEqual(plan.entry[1], -4.999, places=6)

    def test_rejects_a_route_that_touches_an_obstacle(self):
        obstacle = {
            "type": "Polygon",
            "coordinates": [[[-5.006, 42.005], [-5.004, 42.005], [-5.004, 42.007], [-5.006, 42.007], [-5.006, 42.005]]],
        }
        with self.assertRaisesRegex(AccessPlanningError, "blocked by obstacles"):
            plan_access(
                (42.01, -5.01), DESTINATION, Provider(lambda points: route_to(points[1])), CONFIG,
                (42.001, -4.9988), [obstacle],
            )

    def test_selects_a_free_osrm_alternative_when_the_primary_route_is_blocked(self):
        obstacle = {
            "type": "Polygon",
            "coordinates": [[[-5.006, 42.005], [-5.004, 42.005], [-5.004, 42.007], [-5.006, 42.007], [-5.006, 42.005]]],
        }

        def routes(points):
            entry = points[1]
            return [
                SimpleNamespace(points=[points[0], entry], snap_distances_m=[1.0, 1.0]),
                SimpleNamespace(
                    points=[points[0], (42.009, -5.002), entry], snap_distances_m=[1.0, 1.0],
                ),
            ]

        plan = plan_access(
            (42.01, -5.01), DESTINATION, AlternativesProvider(routes), CONFIG,
            (42.001, -4.9988), [obstacle],
        )
        self.assertEqual(plan.routes_considered, 2)
        self.assertEqual(plan.alternatives_returned, 1)
        self.assertEqual(plan.alternatives_blocked_by_obstacles, 0)
        self.assertEqual(plan.alternatives_accepted, 1)
        self.assertEqual(plan.candidates_blocked_by_obstacles, 1)
        self.assertEqual(plan.route_points[1], (42.009, -5.002))

    def test_reports_an_obstacle_crossing_the_remaining_separation(self):
        obstacle = {
            "type": "Polygon",
            "coordinates": [[[-4.99908, 42.0009], [-4.99902, 42.0009], [-4.99902, 42.0011], [-4.99908, 42.0011], [-4.99908, 42.0009]]],
        }

        def callback(points):
            entry = points[1]
            endpoint = (entry[0], entry[1] - 0.0001)
            return SimpleNamespace(
                points=[points[0], (42.0005, -4.9992), endpoint],
                snap_distances_m=[1.0, 1.0],
            )

        plan = plan_access(
            (42.01, -5.01), DESTINATION, Provider(callback), CONFIG,
            (42.001, -4.9988), [obstacle],
        )
        self.assertTrue(plan.remaining_separation_blocked_by_obstacles)
        self.assertEqual(plan.separations_blocked_by_obstacles, 1)

    def test_rejects_an_invalid_obstacle_before_calling_osrm(self):
        invalid = {"type": "LineString", "coordinates": [[-5.0, 42.0], [-4.9, 42.1]]}
        with self.assertRaisesRegex(AccessPlanningError, "Polygon"):
            plan_access((42.01, -5.01), DESTINATION, Provider(lambda points: route_to(points[1])), CONFIG, obstacles_geojson=[invalid])


if __name__ == "__main__":
    unittest.main()
