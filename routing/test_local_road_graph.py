from __future__ import annotations

import unittest

import networkx as nx
from shapely.geometry import LineString, Point, Polygon

from routing.local_road_graph import LocalRoadGraphError, shortest_route, snap_to_graph


def add_edge(graph, origin, destination, coordinates):
    geometry = LineString(coordinates)
    graph.add_edge(origin, destination, geometry=geometry, length_m=geometry.length)


def two_route_graph():
    graph = nx.MultiDiGraph()
    # The upper route is shorter but intersects the central obstacle.
    add_edge(graph, "start", "upper", [(0, 0), (4, 2)])
    add_edge(graph, "upper", "end", [(4, 2), (8, 0)])
    add_edge(graph, "start", "lower", [(0, 0), (4, -3)])
    add_edge(graph, "lower", "end", [(4, -3), (8, 0)])
    return graph


def snapped_detour_graph(bidirectional_main=True):
    graph = nx.MultiDiGraph()
    coordinates = {
        "west": (0, 0), "east": (10, 0), "south-west": (0, -5), "south-east": (10, -5),
    }
    for node, (x, y) in coordinates.items():
        graph.add_node(node, x=x, y=y)
    add_edge(graph, "west", "east", [coordinates["west"], coordinates["east"]])
    if bidirectional_main:
        add_edge(graph, "east", "west", [coordinates["east"], coordinates["west"]])
    add_edge(graph, "west", "south-west", [coordinates["west"], coordinates["south-west"]])
    add_edge(graph, "south-west", "south-east", [coordinates["south-west"], coordinates["south-east"]])
    add_edge(graph, "south-east", "east", [coordinates["south-east"], coordinates["east"]])
    return graph


class LocalRoadGraphTests(unittest.TestCase):
    def test_uses_the_free_directed_route_when_the_shorter_one_is_blocked(self):
        obstacle = Polygon([(3, 1.25), (5, 1.25), (5, 2.75), (3, 2.75)])

        route = shortest_route(two_route_graph(), "start", "end", [obstacle])

        self.assertEqual(route.nodes, ("start", "lower", "end"))
        self.assertEqual(route.blocked_edges, 2)
        self.assertEqual(route.total_edges, 4)
        self.assertFalse(LineString(route.points).intersects(obstacle))

    def test_returns_a_bounded_graph_diagnostic_when_every_route_is_blocked(self):
        obstacle = Polygon([(1, -4), (7, -4), (7, 4), (1, 4)])

        with self.assertRaisesRegex(LocalRoadGraphError, "loaded local graph after excluding 4 of 4 edges"):
            shortest_route(two_route_graph(), "start", "end", [obstacle])

    def test_preserves_one_way_direction(self):
        graph = nx.MultiDiGraph()
        add_edge(graph, "start", "end", [(0, 0), (1, 0)])

        with self.assertRaisesRegex(LocalRoadGraphError, "No route was found"):
            shortest_route(graph, "end", "start")

    def test_touching_an_obstacle_blocks_the_edge(self):
        graph = nx.MultiDiGraph()
        add_edge(graph, "start", "end", [(0, 0), (2, 0)])
        obstacle = Polygon([(1, 0), (2, 0), (2, 1), (1, 1)])

        with self.assertRaisesRegex(LocalRoadGraphError, "excluding 1 of 1 edges"):
            shortest_route(graph, "start", "end", [obstacle])

    def test_crossing_lines_without_a_shared_node_do_not_create_a_connection(self):
        graph = nx.MultiDiGraph()
        add_edge(graph, "start", "east", [(0, 0), (2, 0)])
        add_edge(graph, "north", "end", [(1, 1), (1, -1)])

        with self.assertRaisesRegex(LocalRoadGraphError, "No route was found"):
            shortest_route(graph, "start", "end")

    def test_keeps_the_free_opposite_half_of_a_bidirectional_snapped_road(self):
        graph = snapped_detour_graph()
        start = snap_to_graph(graph, Point(4, 0), "start-snap", 1)
        obstacle = Polygon([(5, -1), (9, -1), (9, 1), (5, 1)])

        route = shortest_route(graph, start.node, "east", [obstacle])

        self.assertEqual(route.points[:2], ((4.0, 0.0), (0.0, 0.0)))
        self.assertIn("south-west", route.nodes)
        self.assertFalse(LineString(route.points).intersects(obstacle))
        self.assertEqual(route.points, ((4.0, 0.0), (0.0, 0.0), (0.0, -5.0), (10.0, -5.0), (10.0, 0.0)))

    def test_snapping_a_one_way_road_does_not_create_a_reverse_exit(self):
        graph = snapped_detour_graph(bidirectional_main=False)
        start = snap_to_graph(graph, Point(4, 0), "start-snap", 1)
        obstacle = Polygon([(5, -1), (9, -1), (9, 1), (5, 1)])

        with self.assertRaisesRegex(LocalRoadGraphError, "No route was found"):
            shortest_route(graph, start.node, "east", [obstacle])


if __name__ == "__main__":
    unittest.main()
