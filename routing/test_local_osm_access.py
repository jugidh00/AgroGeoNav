from __future__ import annotations

import unittest
from types import SimpleNamespace

import networkx as nx
from shapely.geometry import LineString, shape

from routing.access_config import AccessConfig
from routing.access_api import AccessRequest, create_app
from routing.local_osm_access import plan_local_osm_access
from routing.local_road_graph import LocalRoadGraphDisconnectedError
from routing.osm_road_cache import LocalRoadDataError, LocalRoadLimitError, RoadGraphLoad
from fastapi import HTTPException


CONFIG = AccessConfig(
    port=8001, osrm_base_url="https://example.test", osrm_profile="driving", request_timeout_s=1,
    total_timeout_s=2, max_candidates=4, max_alternatives=0, max_workers=1, max_start_snap_m=100,
    max_remaining_separation_m=50, separation_competition_m=10, manual_point_max_offset_m=250,
    dedupe_distance_m=5, cors_origins=("http://localhost:5173",), local_osm_buffer_m=250,
)
DESTINATION = {
    "type": "Polygon",
    "coordinates": [[[-5.001, 42.0], [-4.999, 42.0], [-4.999, 42.002], [-5.001, 42.002], [-5.001, 42.0]]],
}
START = (42.001, -5.004)
ENTRY = (42.001, -5.001)
OBSTACLE = {
    "type": "Polygon",
    "coordinates": [[[-5.0032, 42.0007], [-5.0022, 42.0007], [-5.0022, 42.0013], [-5.0032, 42.0013], [-5.0032, 42.0007]]],
}


def add_edge(graph, origin, destination, points):
    graph.add_edge(origin, destination, highway="tertiary", geometry=LineString(points), length=LineString(points).length * 100_000)


def graph_with_detour():
    graph = nx.MultiDiGraph()
    nodes = {
        "start": (-5.004, 42.001), "upper": (-5.002, 42.001), "end": (-5.0011, 42.001),
        "lower": (-5.0025, 42.0002),
    }
    for node, (x, y) in nodes.items():
        graph.add_node(node, x=x, y=y)
    for origin, destination, points in (
        ("start", "upper", [nodes["start"], nodes["upper"]]),
        ("upper", "end", [nodes["upper"], nodes["end"]]),
        ("start", "lower", [nodes["start"], nodes["lower"]]),
        ("lower", "end", [nodes["lower"], nodes["end"]]),
    ):
        add_edge(graph, origin, destination, points)
    return graph


def graph_with_start_road_detour(include_detour=True):
    graph = nx.MultiDiGraph()
    nodes = {
        "west": (-5.0045, 42.001), "east": (-5.0008, 42.001),
        "south-west": (-5.0045, 42.0000), "south-east": (-5.0008, 42.0000),
    }
    for node, (x, y) in nodes.items():
        graph.add_node(node, x=x, y=y)
    for origin, destination, points in (
        ("west", "east", [nodes["west"], nodes["east"]]),
        ("east", "west", [nodes["east"], nodes["west"]]),
    ):
        add_edge(graph, origin, destination, points)
    if include_detour:
        for origin, destination, points in (
            ("west", "south-west", [nodes["west"], nodes["south-west"]]),
            ("south-west", "south-east", [nodes["south-west"], nodes["south-east"]]),
            ("south-east", "east", [nodes["south-east"], nodes["east"]]),
        ):
            add_edge(graph, origin, destination, points)
    return graph


START_ROAD_OBSTACLE = {
    "type": "Polygon",
    "coordinates": [[[-5.0038, 42.0008], [-5.0032, 42.0008], [-5.0032, 42.0012], [-5.0038, 42.0012], [-5.0038, 42.0008]]],
}


class Loader:
    def __init__(self, graph):
        self.graph = graph
        self.requests = []

    def load(self, bbox):
        self.requests.append(bbox)
        return RoadGraphLoad(self.graph, "test-fixture", "2026-10-31T00:00:00+00:00", bbox)


class BlockedProvider:
    def route(self, points, **kwargs):
        return SimpleNamespace(points=[points[0], points[1]], snap_distances_m=[1.0, 1.0])


class FailingLoader:
    def __init__(self, error):
        self.error = error

    def load(self, bbox):
        raise self.error


class LocalOsmAccessTests(unittest.TestCase):
    def test_uses_longer_osm_detour_after_osrm_route_is_blocked(self):
        loader = Loader(graph_with_detour())
        plan = plan_local_osm_access(START, DESTINATION, CONFIG, loader, ENTRY, [OBSTACLE])

        self.assertEqual(plan.source, "local-osm-graph")
        self.assertEqual(plan.source_details["blockedEdges"], 1)
        self.assertGreaterEqual(len(plan.route_points), 3)
        self.assertLess(plan.remaining_separation_m, 50)

    def test_api_falls_back_to_local_osm_when_osrm_routes_are_all_blocked(self):
        app = create_app(CONFIG, BlockedProvider(), Loader(graph_with_detour()))
        endpoint = next(route.endpoint for route in app.routes if route.path == "/access-route")

        payload = endpoint(AccessRequest(
            start={"longitude": START[1], "latitude": START[0]}, destination=DESTINATION,
            requestedEntry={"longitude": ENTRY[1], "latitude": ENTRY[0]}, obstacles=[OBSTACLE],
        ))

        self.assertEqual(payload["source"], "local-osm-graph")
        self.assertEqual(payload["sourceDetails"]["graphSource"], "test-fixture")

    def test_accepts_multiple_obstacles_and_keeps_the_route_clear_of_each(self):
        extra_obstacle = {
            "type": "Polygon",
            "coordinates": [[[-5.0004, 42.0016], [-5.0002, 42.0016], [-5.0002, 42.0018], [-5.0004, 42.0018], [-5.0004, 42.0016]]],
        }

        plan = plan_local_osm_access(START, DESTINATION, CONFIG, Loader(graph_with_detour()), ENTRY, [OBSTACLE, extra_obstacle])

        self.assertEqual(plan.source_details["blockedEdges"], 1)
        self.assertGreater(plan.route_distance_m, 0)

    def test_keeps_the_original_start_snap_and_free_opposite_road_half(self):
        requested_start = (42.00102, -5.004)

        plan = plan_local_osm_access(
            requested_start, DESTINATION, CONFIG, Loader(graph_with_start_road_detour()), ENTRY, [START_ROAD_OBSTACLE],
        )

        self.assertGreater(plan.start_snap_m, 0)
        self.assertAlmostEqual(plan.route_points[0][0], 42.001, places=6)
        self.assertAlmostEqual(plan.route_points[0][1], -5.004, places=6)
        self.assertAlmostEqual(plan.route_points[1][1], -5.0045, places=6)
        self.assertAlmostEqual(plan.route_points[-1][1], -5.001, places=6)
        self.assertLess(plan.endpoint_snap_m, 0.01)
        self.assertGreaterEqual(len(plan.route_points), 5)
        self.assertEqual(plan.source_details["blockedEdges"], 2)
        self.assertFalse(
            LineString([(longitude, latitude) for latitude, longitude in plan.route_points]).intersects(
                shape(START_ROAD_OBSTACLE),
            ),
        )

    def test_reports_when_the_original_start_snap_has_no_valid_exit(self):
        with self.assertRaisesRegex(LocalRoadGraphDisconnectedError, "original start snap.*no alternate street snap"):
            plan_local_osm_access(
                START, DESTINATION, CONFIG, Loader(graph_with_start_road_detour(include_detour=False)), ENTRY,
                [START_ROAD_OBSTACLE],
            )

    def test_api_distinguishes_local_download_and_extent_errors(self):
        request = AccessRequest(
            start={"longitude": START[1], "latitude": START[0]}, destination=DESTINATION,
            requestedEntry={"longitude": ENTRY[1], "latitude": ENTRY[0]}, obstacles=[OBSTACLE],
        )
        for error, code, status in (
            (LocalRoadDataError("offline"), "local-network-data-unavailable", 503),
            (LocalRoadLimitError("too large"), "local-network-limits-exceeded", 422),
        ):
            app = create_app(CONFIG, BlockedProvider(), FailingLoader(error))
            endpoint = next(route.endpoint for route in app.routes if route.path == "/access-route")
            with self.assertRaises(HTTPException) as raised:
                endpoint(request)
            self.assertEqual(raised.exception.status_code, status)
            self.assertEqual(raised.exception.detail["code"], code)


if __name__ == "__main__":
    unittest.main()
