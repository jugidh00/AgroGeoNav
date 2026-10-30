"""Deterministic OSRM approach selection for a complete SIGPAC geometry."""

from __future__ import annotations

import math
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from typing import Any, Protocol, Sequence

from pyproj import CRS, Transformer
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, shape
from shapely.ops import nearest_points, transform

from .access_config import AccessConfig

PointLL = tuple[float, float]


class AccessPlanningError(RuntimeError):
    """Raised when no honest network approach can be proposed."""


class AccessProviderError(AccessPlanningError):
    """Raised when the routing provider cannot evaluate any candidate."""


class AccessProvider(Protocol):
    def route(self, points: Sequence[PointLL], profile: str = "driving", route_key: str | None = None) -> Any:
        ...


@dataclass(frozen=True)
class CandidateResult:
    entry: PointLL
    network_endpoint: PointLL
    route_points: tuple[PointLL, ...]
    route_distance_m: float
    remaining_separation_m: float
    start_snap_m: float
    endpoint_snap_m: float


@dataclass(frozen=True)
class AccessPlan:
    interior_reference: PointLL
    entry: PointLL
    network_endpoint: PointLL
    route_points: tuple[PointLL, ...]
    route_distance_m: float
    remaining_separation_m: float
    start_snap_m: float
    endpoint_snap_m: float
    requested_entry: PointLL | None
    candidates_considered: int
    candidates_accepted: int


def _ll(point: Point) -> PointLL:
    return float(point.y), float(point.x)


def _distance_m(first: PointLL, second: PointLL) -> float:
    lat1, lon1 = first
    lat2, lon2 = second
    radius_m = 6_371_008.8
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = phi2 - phi1
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius_m * math.asin(math.sqrt(a))


def _route_distance_m(points: Sequence[PointLL]) -> float:
    return sum(_distance_m(first, second) for first, second in zip(points, points[1:]))


def _metric_transformers(geometry: Polygon | MultiPolygon) -> tuple[Transformer, Transformer]:
    center = geometry.representative_point()
    zone = int((center.x + 180.0) // 6.0) + 1
    epsg = (32600 if center.y >= 0 else 32700) + zone
    metric = CRS.from_epsg(epsg)
    return (
        Transformer.from_crs("EPSG:4326", metric, always_xy=True),
        Transformer.from_crs(metric, "EPSG:4326", always_xy=True),
    )


def _parse_geometry(geojson: dict[str, Any]) -> Polygon | MultiPolygon:
    try:
        geometry = shape(geojson)
    except Exception as error:
        raise AccessPlanningError("The destination geometry is not valid GeoJSON.") from error
    if not isinstance(geometry, (Polygon, MultiPolygon)) or geometry.is_empty:
        raise AccessPlanningError("The destination must be a non-empty Polygon or MultiPolygon.")
    if not geometry.is_valid:
        raise AccessPlanningError("The destination geometry is not valid.")
    return geometry


def _exteriors(geometry: Polygon | MultiPolygon) -> list[LineString]:
    polygons = [geometry] if isinstance(geometry, Polygon) else list(geometry.geoms)
    return sorted((polygon.exterior for polygon in polygons), key=lambda ring: tuple(round(value, 9) for value in ring.bounds))


def _automatic_entries(metric_geometry: Polygon | MultiPolygon, count: int) -> list[Point]:
    exteriors = _exteriors(metric_geometry)
    total_length = sum(ring.length for ring in exteriors)
    if total_length <= 0:
        raise AccessPlanningError("The destination boundary has no measurable length.")
    entries: list[Point] = []
    for index in range(count):
        target = total_length * (index + 0.5) / count
        for ring in exteriors:
            if target <= ring.length:
                entries.append(ring.interpolate(target))
                break
            target -= ring.length
        else:
            entries.append(exteriors[-1].interpolate(exteriors[-1].length))
    return entries


def _candidate_from_route(entry: PointLL, routed: Any, config: AccessConfig) -> CandidateResult:
    points = tuple((float(latitude), float(longitude)) for latitude, longitude in routed.points)
    if len(points) < 2:
        raise AccessPlanningError("OSRM returned a route with fewer than two coordinates.")
    snap_distances = tuple(float(distance) for distance in routed.snap_distances_m)
    start_snap_m = snap_distances[0] if snap_distances else 0.0
    endpoint_snap_m = snap_distances[-1] if len(snap_distances) >= 2 else _distance_m(points[-1], entry)
    if start_snap_m > config.max_start_snap_m:
        raise AccessPlanningError("The start point is too far from the routing network.")
    remaining_separation_m = _distance_m(points[-1], entry)
    if remaining_separation_m > config.max_remaining_separation_m:
        raise AccessPlanningError("The network endpoint is too far from the parcel boundary.")
    return CandidateResult(
        entry=entry,
        network_endpoint=points[-1],
        route_points=points,
        route_distance_m=_route_distance_m(points),
        remaining_separation_m=remaining_separation_m,
        start_snap_m=start_snap_m,
        endpoint_snap_m=endpoint_snap_m,
    )


def _dedupe(candidates: Sequence[CandidateResult], config: AccessConfig, to_metric: Transformer) -> list[CandidateResult]:
    selected: dict[tuple[int, int], CandidateResult] = {}
    for candidate in candidates:
        x, y = to_metric.transform(candidate.network_endpoint[1], candidate.network_endpoint[0])
        key = (round(x / config.dedupe_distance_m), round(y / config.dedupe_distance_m))
        ranking = (candidate.remaining_separation_m, candidate.route_distance_m, candidate.entry)
        previous = selected.get(key)
        if previous is None or ranking < (previous.remaining_separation_m, previous.route_distance_m, previous.entry):
            selected[key] = candidate
    return list(selected.values())


def plan_access(
    start: PointLL,
    destination_geojson: dict[str, Any],
    provider: AccessProvider,
    config: AccessConfig,
    requested_entry: PointLL | None = None,
) -> AccessPlan:
    """Select a bounded, inspectable OSRM approach to a parcel exterior."""
    destination = _parse_geometry(destination_geojson)
    to_metric, to_wgs84 = _metric_transformers(destination)
    metric_destination = transform(to_metric.transform, destination)
    interior_reference = _ll(transform(to_wgs84.transform, metric_destination.representative_point()))

    if requested_entry is not None:
        requested_metric = Point(to_metric.transform(requested_entry[1], requested_entry[0]))
        exterior = _exteriors(metric_destination)
        closest = nearest_points(requested_metric, MultiLineString(exterior))[1]
        if requested_metric.distance(closest) > config.manual_point_max_offset_m:
            raise AccessPlanningError("The requested approach point is too far from the parcel boundary.")
        metric_entries = [closest]
    else:
        metric_entries = _automatic_entries(metric_destination, config.max_candidates)

    entries = [_ll(transform(to_wgs84.transform, entry)) for entry in metric_entries]
    outcomes: list[CandidateResult] = []
    failures: list[str] = []
    provider_failures = 0
    deadline = time.monotonic() + config.total_timeout_s

    def route_entry(entry: PointLL) -> CandidateResult:
        try:
            routed = provider.route([start, entry], profile=config.osrm_profile)
        except Exception as error:
            raise AccessProviderError(str(error)) from error
        return _candidate_from_route(entry, routed, config)

    with ThreadPoolExecutor(max_workers=min(config.max_workers, len(entries))) as executor:
        futures = {executor.submit(route_entry, entry): entry for entry in entries}
        try:
            for future in as_completed(futures, timeout=max(0.01, deadline - time.monotonic())):
                try:
                    outcomes.append(future.result())
                except AccessProviderError as error:
                    provider_failures += 1
                    failures.append(str(error))
                except Exception as error:
                    failures.append(str(error))
        except TimeoutError:
            failures.append("The candidate evaluation time budget was exceeded.")
        finally:
            for future in futures:
                future.cancel()

    if not outcomes:
        detail = " ".join(sorted(set(failures))) or "OSRM returned no usable routes."
        if provider_failures == len(entries):
            raise AccessProviderError(detail)
        raise AccessPlanningError(f"No acceptable network approach was found. {detail}")

    deduplicated = _dedupe(outcomes, config, to_metric)
    minimum_separation = min(candidate.remaining_separation_m for candidate in deduplicated)
    competitive = [
        candidate for candidate in deduplicated
        if candidate.remaining_separation_m <= minimum_separation + config.separation_competition_m
    ]
    chosen = min(competitive, key=lambda candidate: (
        candidate.route_distance_m,
        candidate.remaining_separation_m,
        candidate.entry,
    ))
    return AccessPlan(
        interior_reference=interior_reference,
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
    )
