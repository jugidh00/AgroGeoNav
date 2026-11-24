"""Validate and route an entry-to-coverage connector inside a field polygon."""

from __future__ import annotations

import heapq
import math
from typing import Any

from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import transform


class CoverageConnectionError(ValueError):
    """Raised when coverage cannot be safely connected to a field entry."""


def _metric_transformers(geometry: Polygon) -> tuple[Transformer, Transformer]:
    longitude, latitude = geometry.representative_point().coords[0]
    zone = int((longitude + 180) / 6) + 1
    epsg = 32600 + zone if latitude >= 0 else 32700 + zone
    return Transformer.from_crs(4326, epsg, always_xy=True), Transformer.from_crs(epsg, 4326, always_xy=True)


def _path(start: tuple[float, float], end: tuple[float, float], area: Polygon) -> list[tuple[float, float]]:
    if area.covers(LineString((start, end))):
        return [start, end]
    nodes = [start, end, *[(float(x), float(y)) for ring in [area.exterior, *area.interiors] for x, y in list(ring.coords)[:-1]]]
    distance = [math.inf] * len(nodes)
    previous: list[int | None] = [None] * len(nodes)
    distance[0] = 0
    queue = [(0.0, 0)]
    while queue:
        current_distance, current = heapq.heappop(queue)
        if current_distance != distance[current]:
            continue
        if current == 1:
            break
        for candidate in range(len(nodes)):
            if candidate == current:
                continue
            edge = LineString((nodes[current], nodes[candidate]))
            if not area.covers(edge):
                continue
            candidate_distance = current_distance + edge.length
            if candidate_distance < distance[candidate]:
                distance[candidate] = candidate_distance
                previous[candidate] = current
                heapq.heappush(queue, (candidate_distance, candidate))
    if previous[1] is None:
        raise CoverageConnectionError("No contained path exists from the parcel entry to the first coverage waypoint.")
    result: list[tuple[float, float]] = []
    node: int | None = 1
    while node is not None:
        result.append(nodes[node])
        node = previous[node]
    return list(reversed(result))


def connect_coverage(destination: dict[str, Any], source: dict[str, Any], entry: tuple[float, float], first_waypoint: tuple[float, float]) -> tuple[list[tuple[float, float]], float]:
    """Return a fully contained WGS84 path and its metric length."""
    try:
        field = shape(destination)
        source_field = shape(source)
    except Exception as error:
        raise CoverageConnectionError("The field or coverage-source geometry is invalid.") from error
    if not isinstance(field, Polygon) or not isinstance(source_field, Polygon) or field.is_empty or not field.is_valid or not source_field.is_valid:
        raise CoverageConnectionError("The field and coverage source must be valid Polygon geometries.")
    if not field.equals(source_field):
        raise CoverageConnectionError("The loaded coverage belongs to a different field geometry.")
    to_metric, to_wgs84 = _metric_transformers(field)
    metric_field = transform(to_metric.transform, field)
    metric_entry = Point(to_metric.transform(*entry))
    metric_start = Point(to_metric.transform(*first_waypoint))
    tolerated_field = metric_field.buffer(1e-6)
    if not tolerated_field.covers(metric_entry):
        raise CoverageConnectionError("The proposed entry is not on the coverage field.")
    if not tolerated_field.covers(metric_start):
        raise CoverageConnectionError("The first coverage waypoint is outside the coverage field.")
    path = _path(metric_entry.coords[0], metric_start.coords[0], tolerated_field)
    metric_line = LineString(path)
    if not tolerated_field.covers(metric_line):
        raise CoverageConnectionError("The computed interior connector leaves the field.")
    coordinates = [to_wgs84.transform(x, y) for x, y in path]
    return [(float(longitude), float(latitude)) for longitude, latitude in coordinates], float(metric_line.length)
