"""Read and validate field.geojson exports before route planning."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any


Coordinate = tuple[float, float]


class FieldValidationError(ValueError):
    """Raised when a field export cannot be adapted safely."""


@dataclass(frozen=True)
class AdaptedField:
    """A selected field ready for GeoZigZag's (latitude, longitude) API."""

    mission_area_id: str
    vertices: tuple[Coordinate, ...]
    geometry_type: str
    ring_count: int


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _read_json(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise FieldValidationError(f"Field file does not exist: '{path}'.")
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except OSError as error:
        raise FieldValidationError(f"Could not read field file '{path}': {error}.") from error
    except json.JSONDecodeError as error:
        raise FieldValidationError(f"Field file is not valid JSON: {error.msg}.") from error
    if not isinstance(value, dict):
        raise FieldValidationError("Field JSON root must be an object.")
    return value


def _mission_area_id(feature: Any, index: int) -> str:
    if not isinstance(feature, dict) or feature.get("type") != "Feature":
        raise FieldValidationError(f"Feature {index} must be a GeoJSON Feature object.")
    properties = feature.get("properties")
    if not isinstance(properties, dict):
        raise FieldValidationError(f"Feature {index} properties must be an object.")
    mission_area_id = properties.get("missionAreaId")
    if not isinstance(mission_area_id, str) or not mission_area_id:
        raise FieldValidationError(f"Feature {index} properties.missionAreaId must be a non-empty string.")
    feature_id = feature.get("id")
    if feature_id is not None and feature_id != mission_area_id:
        raise FieldValidationError(
            f"Feature {index} has inconsistent identifiers: id={feature_id!r} and "
            f"properties.missionAreaId={mission_area_id!r}."
        )
    return mission_area_id


def _select_feature(features: list[Any], requested_id: str | None) -> tuple[dict[str, Any], str]:
    identifiers = [_mission_area_id(feature, index) for index, feature in enumerate(features)]
    available = ", ".join(sorted(set(identifiers)))
    if len(features) == 1:
        if requested_id is not None and requested_id != identifiers[0]:
            raise FieldValidationError(
                f"missionAreaId '{requested_id}' was not found. Available missionAreaId values: {available}."
            )
        return features[0], identifiers[0]
    if requested_id is None:
        raise FieldValidationError(
            "Multiple field features require --mission-area-id. "
            f"Available missionAreaId values: {available}."
        )
    matches = [index for index, identifier in enumerate(identifiers) if identifier == requested_id]
    if not matches:
        raise FieldValidationError(
            f"missionAreaId '{requested_id}' was not found. Available missionAreaId values: {available}."
        )
    if len(matches) > 1:
        raise FieldValidationError(
            f"missionAreaId '{requested_id}' is ambiguous because it appears in {len(matches)} features."
        )
    return features[matches[0]], requested_id


def _parse_coordinate(value: Any, index: int) -> Coordinate:
    if not isinstance(value, list) or len(value) != 2:
        raise FieldValidationError(f"Ring coordinate {index} must contain exactly [longitude, latitude].")
    longitude, latitude = value
    if not _is_number(longitude) or not _is_number(latitude):
        raise FieldValidationError(f"Ring coordinate {index} must contain finite numeric longitude and latitude.")
    if not -180.0 <= longitude <= 180.0 or not -90.0 <= latitude <= 90.0:
        raise FieldValidationError(f"Ring coordinate {index} is outside WGS84 longitude/latitude ranges.")
    return float(longitude), float(latitude)


def _orientation(first: Coordinate, second: Coordinate, third: Coordinate) -> float:
    return (second[0] - first[0]) * (third[1] - first[1]) - (second[1] - first[1]) * (
        third[0] - first[0]
    )


def _on_segment(first: Coordinate, point: Coordinate, second: Coordinate) -> bool:
    return (
        min(first[0], second[0]) <= point[0] <= max(first[0], second[0])
        and min(first[1], second[1]) <= point[1] <= max(first[1], second[1])
    )


def _segments_intersect(
    first_start: Coordinate,
    first_end: Coordinate,
    second_start: Coordinate,
    second_end: Coordinate,
) -> bool:
    first = _orientation(first_start, first_end, second_start)
    second = _orientation(first_start, first_end, second_end)
    third = _orientation(second_start, second_end, first_start)
    fourth = _orientation(second_start, second_end, first_end)
    if first * second < 0 and third * fourth < 0:
        return True
    return (
        first == 0 and _on_segment(first_start, second_start, first_end)
    ) or (
        second == 0 and _on_segment(first_start, second_end, first_end)
    ) or (
        third == 0 and _on_segment(second_start, first_start, second_end)
    ) or (
        fourth == 0 and _on_segment(second_start, first_end, second_end)
    )


def _validate_ring(ring: Any) -> tuple[Coordinate, ...]:
    if not isinstance(ring, list):
        raise FieldValidationError("Polygon exterior ring must be an array.")
    coordinates = tuple(_parse_coordinate(value, index) for index, value in enumerate(ring))
    if len(coordinates) < 4:
        raise FieldValidationError("Polygon exterior ring must include at least three vertices and its closure.")
    if coordinates[0] != coordinates[-1]:
        raise FieldValidationError("Polygon exterior ring must be closed by repeating its first coordinate.")
    vertices = coordinates[:-1]
    if len(set(vertices)) < 3:
        raise FieldValidationError("Polygon exterior ring must contain at least three distinct vertices.")
    if len(set(vertices)) != len(vertices):
        raise FieldValidationError("Polygon exterior ring has repeated vertices other than its closing coordinate.")

    edges = list(zip(vertices, vertices[1:] + vertices[:1]))
    for index, current in enumerate(vertices):
        previous = vertices[index - 1]
        following = vertices[(index + 1) % len(vertices)]
        if _orientation(previous, current, following) == 0:
            incoming = (previous[0] - current[0], previous[1] - current[1])
            outgoing = (following[0] - current[0], following[1] - current[1])
            if incoming[0] * outgoing[0] + incoming[1] * outgoing[1] > 0:
                raise FieldValidationError("Polygon exterior ring has overlapping adjacent segments.")
    for first_index, (first_start, first_end) in enumerate(edges):
        for second_index in range(first_index + 1, len(edges)):
            if second_index == first_index + 1 or (first_index == 0 and second_index == len(edges) - 1):
                continue
            second_start, second_end = edges[second_index]
            if _segments_intersect(first_start, first_end, second_start, second_end):
                raise FieldValidationError("Polygon exterior ring has a self-intersection.")
    area_twice = sum(
        first[0] * second[1] - second[0] * first[1]
        for first, second in zip(vertices, vertices[1:] + vertices[:1])
    )
    if area_twice == 0:
        raise FieldValidationError("Polygon exterior ring has zero area.")
    return vertices


def adapt_field(path: str | Path, mission_area_id: str | None = None) -> AdaptedField:
    """Select one exported field and convert [longitude, latitude] to (latitude, longitude)."""

    resolved_path = Path(path).expanduser().resolve()
    collection = _read_json(resolved_path)
    if collection.get("type") != "FeatureCollection":
        raise FieldValidationError("Field JSON must be a GeoJSON FeatureCollection.")
    features = collection.get("features")
    if not isinstance(features, list) or not features:
        raise FieldValidationError("FeatureCollection must contain at least one Feature.")
    feature, selected_id = _select_feature(features, mission_area_id)
    geometry = feature.get("geometry")
    if not isinstance(geometry, dict):
        raise FieldValidationError("Selected Feature geometry must be an object.")
    geometry_type = geometry.get("type")
    if geometry_type == "MultiPolygon":
        raise FieldValidationError("Selected Feature geometry must be a Polygon, not a MultiPolygon.")
    if geometry_type != "Polygon":
        raise FieldValidationError("Selected Feature geometry must be a Polygon.")
    rings = geometry.get("coordinates")
    if not isinstance(rings, list) or len(rings) != 1:
        raise FieldValidationError("Polygon must contain exactly one exterior ring and no holes.")
    long_lat_vertices = _validate_ring(rings[0])
    return AdaptedField(
        mission_area_id=selected_id,
        vertices=tuple((latitude, longitude) for longitude, latitude in long_lat_vertices),
        geometry_type=geometry_type,
        ring_count=len(rings),
    )
