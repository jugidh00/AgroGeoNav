"""OSM-backed fallback for access routes blocked by known obstacles."""

from __future__ import annotations

from typing import Any, Sequence

import networkx as nx
from shapely.geometry import LineString, MultiLineString, Point, Polygon, MultiPolygon
from shapely.ops import nearest_points, transform

from .access_config import AccessConfig
from .access_planner import (
    AccessPlan,
    AccessPlanningError,
    CandidateResult,
    _dedupe,
    _distance_m,
    _exteriors,
    _ll,
    _metric_transformers,
    _parse_geometry,
    _parse_obstacles,
    _route_distance_m,
    _automatic_entries,
)
from .local_road_graph import LocalRoadGraphDisconnectedError, LocalRoadGraphError, shortest_route, snap_to_graph
from .osm_road_cache import LocalRoadDataError, LocalRoadLimitError, RoadGraphLoader


_ALLOWED_HIGHWAYS = {"primary", "secondary", "tertiary", "unclassified", "residential", "service", "track"}
_DENIED_ACCESS = {"no", "private"}


def _tags(value: object) -> set[str]:
    if isinstance(value, (list, tuple, set)):
        return {str(item).strip().lower() for item in value}
    if value is None:
        return set()
    return {item.strip().lower() for item in str(value).split(";")}


def _is_eligible(data: dict[str, Any]) -> bool:
    if not (_tags(data.get("highway")) & _ALLOWED_HIGHWAYS):
        return False
    return not any(_tags(data.get(tag)) & _DENIED_ACCESS for tag in ("access", "vehicle", "motor_vehicle"))


def _project_eligible_graph(graph: nx.MultiDiGraph, to_metric: Any) -> nx.MultiDiGraph:
    projected = nx.MultiDiGraph()
    for node, data in graph.nodes(data=True):
        try:
            x, y = to_metric.transform(float(data["x"]), float(data["y"]))
        except (KeyError, TypeError, ValueError) as error:
            raise LocalRoadDataError("The local OSM graph has a node without valid WGS84 coordinates.") from error
        projected.add_node(node, x=x, y=y)
    for origin, destination, key, data in graph.edges(keys=True, data=True):
        if not _is_eligible(data):
            continue
        geometry = data.get("geometry")
        if not isinstance(geometry, LineString):
            geometry = LineString([
                (float(graph.nodes[origin]["x"]), float(graph.nodes[origin]["y"])),
                (float(graph.nodes[destination]["x"]), float(graph.nodes[destination]["y"])),
            ])
        metric_geometry = transform(to_metric.transform, geometry)
        if metric_geometry.is_empty or not isinstance(metric_geometry, LineString):
            continue
        length = data.get("length")
        length_m = float(length) if isinstance(length, (int, float)) and length >= 0 else metric_geometry.length
        projected.add_edge(origin, destination, key=key, geometry=metric_geometry, length_m=length_m)
    if not projected.number_of_edges():
        raise LocalRoadGraphDisconnectedError("The loaded local OSM graph has no roads allowed by the access policy.")
    return projected


def _local_bbox(
    start: Point,
    entries: Sequence[Point],
    to_wgs84: Any,
    config: AccessConfig,
) -> tuple[float, float, float, float]:
    points = [start, *entries]
    if max(start.distance(entry) for entry in entries) > config.local_osm_max_direct_distance_m:
        raise LocalRoadLimitError("The requested local routing distance exceeds the configured extent limit.")
    extent = MultiLineString([[start, entry] for entry in entries]).envelope.buffer(config.local_osm_buffer_m)
    if extent.area > config.local_osm_max_area_km2 * 1_000_000:
        raise LocalRoadLimitError("The requested local routing area exceeds the configured extent limit.")
    wgs84_extent = transform(to_wgs84.transform, extent)
    west, south, east, north = wgs84_extent.bounds
    return float(west), float(south), float(east), float(north)


def _entries(
    destination: Polygon | MultiPolygon,
    to_metric: Any,
    to_wgs84: Any,
    config: AccessConfig,
    requested_entry: tuple[float, float] | None,
    obstacles: Sequence[Polygon | MultiPolygon],
) -> tuple[list[Point], list[tuple[float, float]]]:
    metric_destination = transform(to_metric.transform, destination)
    if requested_entry is not None:
        requested = Point(to_metric.transform(requested_entry[1], requested_entry[0]))
        closest = nearest_points(requested, MultiLineString(_exteriors(metric_destination)))[1]
        if requested.distance(closest) > config.manual_point_max_offset_m:
            raise AccessPlanningError("The requested approach point is too far from the parcel boundary.")
        metric_entries = [closest]
    else:
        metric_entries = _automatic_entries(metric_destination, config.max_candidates)
    metric_entries = [entry for entry in metric_entries if not any(obstacle.intersects(entry) for obstacle in obstacles)]
    if not metric_entries:
        raise AccessPlanningError("No candidate parcel entries remain after obstacle checks.")
    return metric_entries, [_ll(transform(to_wgs84.transform, entry)) for entry in metric_entries]


def plan_local_osm_access(
    start: tuple[float, float],
    destination_geojson: dict[str, Any],
    config: AccessConfig,
    loader: RoadGraphLoader,
    requested_entry: tuple[float, float] | None = None,
    obstacles_geojson: Sequence[dict[str, Any]] = (),
) -> AccessPlan:
    """Find a bounded obstacle-free route in a downloaded OSM road graph."""
    if not config.local_osm_enabled:
        raise LocalRoadDataError("The local OSM fallback is disabled.")
    destination = _parse_geometry(destination_geojson)
    to_metric, to_wgs84 = _metric_transformers(destination)
    metric_destination = transform(to_metric.transform, destination)
    metric_obstacles = [transform(to_metric.transform, obstacle) for obstacle in _parse_obstacles(obstacles_geojson)]
    metric_start = Point(to_metric.transform(start[1], start[0]))
    if any(obstacle.intersects(metric_start) for obstacle in metric_obstacles):
        raise AccessPlanningError("The start point is inside or touches an obstacle.")
    metric_entries, entries = _entries(destination, to_metric, to_wgs84, config, requested_entry, metric_obstacles)
    loaded = loader.load(_local_bbox(metric_start, metric_entries, to_wgs84, config))
    graph = _project_eligible_graph(loaded.graph, to_metric)

    candidates: list[CandidateResult] = []
    failures = 0
    total_edges = graph.number_of_edges()
    blocked_edges = 0
    start_snapped = False
    entry_snapped = False
    for index, (metric_entry, entry) in enumerate(zip(metric_entries, entries)):
        # Snap on the complete eligible network first. Filtering beforehand can
        # remove an obstructed half of the same road and move the start snap to
        # a different street instead of retaining its free opposite half.
        candidate_graph = graph.copy()
        try:
            start_snap = snap_to_graph(candidate_graph, metric_start, f"_start_{index}", config.max_start_snap_m)
            start_snapped = True
            endpoint_snap = snap_to_graph(candidate_graph, metric_entry, f"_entry_{index}", config.max_remaining_separation_m)
            entry_snapped = True
            route = shortest_route(candidate_graph, start_snap.node, endpoint_snap.node, metric_obstacles)
        except (LocalRoadGraphError, LocalRoadGraphDisconnectedError):
            failures += 1
            continue
        total_edges = route.total_edges
        blocked_edges = route.blocked_edges
        route_points = tuple(_ll(Point(*to_wgs84.transform(x, y))) for x, y in route.points)
        route_line = LineString([to_metric.transform(longitude, latitude) for latitude, longitude in route_points])
        if any(route_line.intersects(obstacle) for obstacle in metric_obstacles):
            failures += 1
            continue
        endpoint = _ll(Point(*to_wgs84.transform(*endpoint_snap.point)))
        remaining_separation = _distance_m(endpoint, entry)
        separation_blocked = remaining_separation > 0 and any(
            LineString([endpoint_snap.point, metric_entry.coords[0]]).intersects(obstacle)
            for obstacle in metric_obstacles
        )
        candidates.append(CandidateResult(
            entry=entry,
            network_endpoint=endpoint,
            route_points=route_points,
            route_distance_m=_route_distance_m(route_points),
            remaining_separation_m=remaining_separation,
            start_snap_m=start_snap.distance_m,
            endpoint_snap_m=endpoint_snap.distance_m,
            remaining_separation_blocked_by_obstacles=separation_blocked,
            is_alternative=False,
        ))
    if not candidates:
        if not start_snapped:
            raise LocalRoadGraphDisconnectedError(
                "The requested start cannot be snapped to the eligible local OSM network.",
            )
        if not entry_snapped:
            raise LocalRoadGraphDisconnectedError(
                "No parcel entry can be snapped to the eligible local OSM network.",
            )
        raise LocalRoadGraphDisconnectedError(
            "The original start snap has no valid on-network route after obstacle filtering; "
            "no alternate street snap was used.",
        )
    deduplicated = _dedupe(candidates, config, to_metric)
    minimum_separation = min(candidate.remaining_separation_m for candidate in deduplicated)
    competitive = [
        candidate for candidate in deduplicated
        if candidate.remaining_separation_m <= minimum_separation + config.separation_competition_m
    ]
    chosen = min(competitive, key=lambda candidate: (candidate.route_distance_m, candidate.remaining_separation_m, candidate.entry))
    return AccessPlan(
        interior_reference=_ll(transform(to_wgs84.transform, metric_destination.representative_point())),
        entry=chosen.entry,
        network_endpoint=chosen.network_endpoint,
        route_points=chosen.route_points,
        route_distance_m=chosen.route_distance_m,
        remaining_separation_m=chosen.remaining_separation_m,
        start_snap_m=chosen.start_snap_m,
        endpoint_snap_m=chosen.endpoint_snap_m,
        requested_entry=requested_entry,
        candidates_considered=len(entries),
        candidates_accepted=len(deduplicated),
        candidates_blocked_by_obstacles=blocked_edges,
        remaining_separation_blocked_by_obstacles=chosen.remaining_separation_blocked_by_obstacles,
        separations_blocked_by_obstacles=sum(candidate.remaining_separation_blocked_by_obstacles for candidate in deduplicated),
        routes_considered=len(entries),
        alternatives_returned=0,
        alternatives_blocked_by_obstacles=0,
        alternatives_accepted=0,
        source="local-osm-graph",
        source_details={
            "graphSource": loaded.source,
            "downloadedAt": loaded.downloaded_at,
            "bbox": loaded.bbox,
            "totalEdges": total_edges,
            "blockedEdges": blocked_edges,
            "failedCandidates": failures,
        },
    )
