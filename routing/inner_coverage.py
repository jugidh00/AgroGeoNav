"""Plan coverage passes in an inset field and connect them inside the original field."""

from __future__ import annotations

import heapq
import math
from dataclasses import dataclass
from typing import Callable, Literal, Sequence

from shapely.geometry import LineString, Polygon

PointLL = tuple[float, float]
PointXY = tuple[float, float]
SegmentRole = Literal["coverage", "connector"]


class InnerCoverageError(ValueError):
    """Raised when an inset coverage plan cannot be formed safely."""


@dataclass(frozen=True)
class InnerCoveragePlan:
    waypoints: list[dict[str, float]]
    working_vertices: list[PointLL]
    segment_roles: list[SegmentRole]
    coverage_rows: int


def _positions(start: float, end: float, spacing: float) -> list[float]:
    direction = 1.0 if end >= start else -1.0
    values: list[float] = []
    value = start
    while (direction > 0 and value < end) or (direction < 0 and value > end):
        values.append(value)
        value += direction * spacing
    if not values or abs(values[-1] - end) > 1e-6:
        values.append(end)
    return values


def _effective_row_direction(vertices: Sequence[PointXY], requested_direction: float | None) -> float:
    if requested_direction is not None:
        return requested_direction % 180.0
    start, end = max(
        zip(vertices, [*vertices[1:], vertices[0]]),
        key=lambda edge: math.dist(*edge),
    )
    return math.degrees(math.atan2(end[0] - start[0], end[1] - start[1])) % 180.0


def _visibility_path(start: PointXY, end: PointXY, permitted_area: Polygon) -> list[PointXY]:
    direct = LineString((start, end))
    if permitted_area.covers(direct):
        return [start, end]

    boundary_vertices = list(permitted_area.exterior.coords)[:-1]
    nodes: list[PointXY] = [start, end, *[(float(x), float(y)) for x, y in boundary_vertices]]
    distances = [math.inf] * len(nodes)
    previous: list[int | None] = [None] * len(nodes)
    distances[0] = 0.0
    queue: list[tuple[float, int]] = [(0.0, 0)]

    while queue:
        distance, current = heapq.heappop(queue)
        if distance != distances[current]:
            continue
        if current == 1:
            break
        for candidate, point in enumerate(nodes):
            if candidate == current:
                continue
            edge = LineString((nodes[current], point))
            if not permitted_area.covers(edge):
                continue
            candidate_distance = distance + edge.length
            if candidate_distance < distances[candidate]:
                distances[candidate] = candidate_distance
                previous[candidate] = current
                heapq.heappush(queue, (candidate_distance, candidate))

    if previous[1] is None:
        raise InnerCoverageError("No contained connection exists between two coverage passes.")
    path: list[PointXY] = []
    node: int | None = 1
    while node is not None:
        path.append(nodes[node])
        node = previous[node]
    return list(reversed(path))


def _sample_edge(start: PointXY, end: PointXY, spacing_m: float) -> list[PointXY]:
    distance = math.dist(start, end)
    steps = max(1, math.ceil(distance / spacing_m))
    return [
        (start[0] + (end[0] - start[0]) * index / steps, start[1] + (end[1] - start[1]) * index / steps)
        for index in range(steps + 1)
    ]


def plan_inner_coverage(
    vertices: Sequence[PointLL],
    inner_margin_m: float,
    row_spacing_m: float,
    point_spacing_m: float,
    row_direction_deg: float | None,
    ll_to_xy: Callable[[float, float, float, float], PointXY],
    xy_to_ll: Callable[[float, float, float, float], PointLL],
    points_to_waypoints: Callable[[Sequence[PointLL]], list[dict[str, float]]],
    segment_tolerance_m: float,
) -> InnerCoveragePlan:
    """Reproduce GeoZigZag sweep intervals while making connectors explicit and safe."""

    origin_latitude, origin_longitude = vertices[0]
    original_xy = [ll_to_xy(latitude, longitude, origin_latitude, origin_longitude) for latitude, longitude in vertices]
    original_polygon = Polygon(original_xy)
    if original_polygon.is_empty or not original_polygon.is_valid:
        raise InnerCoverageError("The original field polygon is invalid in the local metric plane.")

    working_geometry = original_polygon.buffer(-inner_margin_m)
    if working_geometry.is_empty:
        raise InnerCoverageError("The inner margin removes the entire working polygon.")
    if working_geometry.geom_type == "MultiPolygon":
        raise InnerCoverageError("The inner margin splits the working polygon; choose a smaller margin.")
    if working_geometry.geom_type != "Polygon" or not working_geometry.is_valid:
        raise InnerCoverageError("The inner margin did not produce one valid working polygon.")
    if working_geometry.interiors:
        raise InnerCoverageError("The inner margin produces holes, which this coverage planner does not support.")

    working_xy = [(float(x), float(y)) for x, y in list(working_geometry.exterior.coords)[:-1]]
    if len(working_xy) < 3:
        raise InnerCoverageError("The working polygon has fewer than three vertices.")
    direction_deg = _effective_row_direction(working_xy, row_direction_deg)
    direction = math.radians(direction_deg)
    direction_sin = math.sin(direction)
    direction_cos = math.cos(direction)

    def project_row(x: float, y: float) -> float:
        return x * direction_sin + y * direction_cos

    def project_sweep(x: float, y: float) -> float:
        return x * direction_cos - y * direction_sin

    def sweep_to_xy(sweep: float, row: float) -> PointXY:
        return sweep * direction_cos + row * direction_sin, -sweep * direction_sin + row * direction_cos

    sweep_values = [project_sweep(*point) for point in working_xy]
    route_xy: list[PointXY] = []
    roles: list[SegmentRole] = []
    previous_endpoint: PointXY | None = None
    forward = True
    coverage_rows = 0

    def append_points(points: Sequence[PointXY], role: SegmentRole) -> None:
        for point in points:
            if route_xy and math.dist(route_xy[-1], point) <= 1e-9:
                continue
            if route_xy:
                roles.append(role)
            route_xy.append(point)

    for sweep in _positions(min(sweep_values), max(sweep_values), row_spacing_m):
        intersections: list[float] = []
        for start, end in zip(working_xy, [*working_xy[1:], working_xy[0]]):
            start_projection = project_sweep(*start)
            end_projection = project_sweep(*end)
            if abs(end_projection - start_projection) < 1e-9:
                continue
            low, high = sorted((start_projection, end_projection))
            if not (low <= sweep < high or abs(sweep - max(sweep_values)) < 1e-9 and low < sweep <= high):
                continue
            fraction = (sweep - start_projection) / (end_projection - start_projection)
            intersections.append(project_row(start[0] + fraction * (end[0] - start[0]), start[1] + fraction * (end[1] - start[1])))
        intervals = list(zip(sorted(intersections)[0::2], sorted(intersections)[1::2]))
        if not forward:
            intervals.reverse()
        for low, high in intervals:
            start, end = (low, high) if forward else (high, low)
            pass_points = [sweep_to_xy(sweep, row) for row in _positions(start, end, point_spacing_m)]
            if previous_endpoint is not None:
                direct = LineString((previous_endpoint, pass_points[0]))
                if original_polygon.buffer(segment_tolerance_m).covers(direct):
                    connector = [previous_endpoint, pass_points[0]]
                else:
                    # Use a microscopic interior graph clearance only for connector numerics; it does not alter coverage passes or the requested margin.
                    connector_area = original_polygon.buffer(-1e-4)
                    if connector_area.is_empty or connector_area.geom_type != "Polygon":
                        connector_area = original_polygon.buffer(segment_tolerance_m)
                    connector = _visibility_path(previous_endpoint, pass_points[0], connector_area)
                for edge_start, edge_end in zip(connector, connector[1:]):
                    append_points(_sample_edge(edge_start, edge_end, point_spacing_m), "connector")
            append_points(pass_points, "coverage")
            previous_endpoint = pass_points[-1]
            coverage_rows += 1
        forward = not forward

    if len(route_xy) < 2:
        raise InnerCoverageError("No valid coverage passes intersect the working polygon.")
    if len(roles) != len(route_xy) - 1:
        raise InnerCoverageError("The planned segment roles do not match the final route.")
    route_ll = [xy_to_ll(x, y, origin_latitude, origin_longitude) for x, y in route_xy]
    working_vertices = [xy_to_ll(x, y, origin_latitude, origin_longitude) for x, y in working_xy]
    return InnerCoveragePlan(
        waypoints=points_to_waypoints(route_ll),
        working_vertices=working_vertices,
        segment_roles=roles,
        coverage_rows=coverage_rows,
    )
