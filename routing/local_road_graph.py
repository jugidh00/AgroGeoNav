"""Obstacle-aware shortest paths on a directed local road graph.

The graph is intentionally supplied by the caller. Acquiring and caching OSM
data is a separate concern, so this module remains deterministic and offline.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Hashable, Iterable, Mapping, Sequence

import networkx as nx
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import nearest_points, substring


class LocalRoadGraphError(RuntimeError):
    """Raised when the loaded local graph cannot provide a valid route."""


class LocalRoadGraphDisconnectedError(LocalRoadGraphError):
    """The loaded graph has no route after its blocked edges are removed."""


@dataclass(frozen=True)
class LocalRoadRoute:
    """A route reconstructed from the retained directed edge geometries."""

    nodes: tuple[Hashable, ...]
    points: tuple[tuple[float, float], ...]
    distance_m: float
    total_edges: int
    blocked_edges: int


@dataclass(frozen=True)
class SnappedRoadNode:
    node: Hashable
    point: tuple[float, float]
    distance_m: float


def _edge_geometry(data: Mapping[str, object]) -> LineString:
    geometry = data.get("geometry")
    if not isinstance(geometry, LineString) or geometry.is_empty:
        raise LocalRoadGraphError("Every local road edge must have a non-empty LineString geometry.")
    return geometry


def _edge_length_m(data: Mapping[str, object], geometry: LineString) -> float:
    length_m = data.get("length_m", geometry.length)
    if not isinstance(length_m, (int, float)) or length_m < 0:
        raise LocalRoadGraphError("Every local road edge length_m must be a non-negative number.")
    return float(length_m)


def filtered_graph(
    graph: nx.MultiDiGraph,
    obstacles: Sequence[Polygon | MultiPolygon],
) -> tuple[nx.MultiDiGraph, int, int]:
    filtered = nx.MultiDiGraph()
    filtered.add_nodes_from(graph.nodes(data=True))
    total_edges = 0
    blocked_edges = 0
    for origin, destination, key, data in graph.edges(keys=True, data=True):
        total_edges += 1
        geometry = _edge_geometry(data)
        if any(geometry.intersects(obstacle) for obstacle in obstacles):
            blocked_edges += 1
            continue
        filtered.add_edge(
            origin,
            destination,
            key=key,
            geometry=geometry,
            length_m=_edge_length_m(data, geometry),
        )
    return filtered, total_edges, blocked_edges


def snap_to_graph(
    graph: nx.MultiDiGraph,
    point: Point,
    node_id: Hashable,
    maximum_distance_m: float,
) -> SnappedRoadNode:
    """Insert a node on the closest real edge without adding an off-network link.

    Every coincident directed representation of the selected road is split at
    the same point. This retains both directions of a bidirectional way while
    leaving a one-way edge one-way.
    """
    nearest: tuple[Hashable, Hashable, Hashable, Mapping[str, object], Point] | None = None
    nearest_distance = float("inf")
    for origin, destination, key, data in graph.edges(keys=True, data=True):
        geometry = _edge_geometry(data)
        candidate = nearest_points(geometry, point)[0]
        distance = candidate.distance(point)
        if distance < nearest_distance:
            nearest = (origin, destination, key, data, candidate)
            nearest_distance = distance
    if nearest is None or nearest_distance > maximum_distance_m:
        raise LocalRoadGraphError("No local road edge is within the configured snap distance.")

    origin, destination, _, _, snapped_point = nearest
    snapped = (float(snapped_point.x), float(snapped_point.y))
    tolerance = 1e-7
    for endpoint, endpoint_node in ((origin, origin), (destination, destination)):
        node = graph.nodes[endpoint]
        if abs(float(node["x"]) - snapped[0]) <= tolerance and abs(float(node["y"]) - snapped[1]) <= tolerance:
            return SnappedRoadNode(endpoint_node, snapped, nearest_distance)

    selected_geometry = _edge_geometry(nearest[3])
    graph.add_node(node_id, x=snapped[0], y=snapped[1])
    matching_edges = [
        (u, v, key, dict(data))
        for u, v, key, data in graph.edges(keys=True, data=True)
        if _edge_geometry(data).equals(selected_geometry)
    ]
    for edge_origin, edge_destination, key, data in matching_edges:
        geometry = _edge_geometry(data)
        distance_along = geometry.project(snapped_point)
        if distance_along <= tolerance or geometry.length - distance_along <= tolerance:
            continue
        first = substring(geometry, 0, distance_along)
        second = substring(geometry, distance_along, geometry.length)
        if not isinstance(first, LineString) or not isinstance(second, LineString):
            continue
        graph.remove_edge(edge_origin, edge_destination, key)
        original_length = _edge_length_m(data, geometry)
        ratio = first.length / geometry.length
        first_data = dict(data, geometry=first, length_m=original_length * ratio)
        second_data = dict(data, geometry=second, length_m=original_length * (1 - ratio))
        graph.add_edge(edge_origin, node_id, key=f"{key}:snap-a", **first_data)
        graph.add_edge(node_id, edge_destination, key=f"{key}:snap-b", **second_data)
    return SnappedRoadNode(node_id, snapped, nearest_distance)


def _route_points(graph: nx.MultiDiGraph, nodes: Sequence[Hashable]) -> tuple[tuple[float, float], ...]:
    points: list[tuple[float, float]] = []
    for origin, destination in zip(nodes, nodes[1:]):
        edges = graph.get_edge_data(origin, destination)
        if not edges:
            raise LocalRoadGraphError("The shortest-path result references a missing edge.")
        _, data = min(edges.items(), key=lambda item: _edge_length_m(item[1], _edge_geometry(item[1])))
        coordinates = [(float(x), float(y)) for x, y in _edge_geometry(data).coords]
        if points and coordinates[0] == points[-1]:
            points.extend(coordinates[1:])
        else:
            if points:
                raise LocalRoadGraphError("The reconstructed local road route has discontinuous edge geometries.")
            points.extend(coordinates)
    return tuple(points)


def shortest_route(
    graph: nx.MultiDiGraph,
    start: Hashable,
    destination: Hashable,
    obstacles: Iterable[Polygon | MultiPolygon] = (),
) -> LocalRoadRoute:
    """Return the shortest obstacle-free directed route in a complete local graph.

    Geometries and obstacles must share a metric coordinate reference system.
    An edge that crosses or touches an obstacle is removed in both its supplied
    directions; no geometric intersections are converted into graph junctions.
    """
    if not isinstance(graph, nx.MultiDiGraph):
        raise LocalRoadGraphError("The local road graph must be a networkx.MultiDiGraph.")
    if start not in graph or destination not in graph:
        raise LocalRoadGraphError("The start or destination node is absent from the local road graph.")

    obstacle_list = tuple(obstacles)
    if not all(isinstance(obstacle, (Polygon, MultiPolygon)) and not obstacle.is_empty for obstacle in obstacle_list):
        raise LocalRoadGraphError("Local road obstacles must be non-empty Polygon or MultiPolygon geometries.")

    filtered, total_edges, blocked_edges = filtered_graph(graph, obstacle_list)
    try:
        nodes = tuple(nx.shortest_path(filtered, start, destination, weight="length_m", method="dijkstra"))
    except nx.NetworkXNoPath as error:
        raise LocalRoadGraphDisconnectedError(
            f"No route was found in the loaded local graph after excluding {blocked_edges} of {total_edges} edges.",
        ) from error

    points = _route_points(filtered, nodes)
    route = LineString(points)
    if any(route.intersects(obstacle) for obstacle in obstacle_list):
        raise LocalRoadGraphError("The reconstructed local road route intersects or touches an obstacle.")
    return LocalRoadRoute(
        nodes=nodes,
        points=points,
        distance_m=sum(
            min(_edge_length_m(data, _edge_geometry(data)) for data in filtered.get_edge_data(origin, destination).values())
            for origin, destination in zip(nodes, nodes[1:])
        ),
        total_edges=total_edges,
        blocked_edges=blocked_edges,
    )
