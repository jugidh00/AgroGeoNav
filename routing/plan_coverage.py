"""Generate, validate, and export GeoZigZag coverage for one field parcel."""

from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Sequence

import yaml
from shapely.geometry import LineString, Polygon

try:
    from .field_adapter import AdaptedField, FieldValidationError, adapt_field
    from .geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag
except ImportError:
    from field_adapter import AdaptedField, FieldValidationError, adapt_field
    from geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag


SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_OUTPUT_BASE = SCRIPT_DIR / "outputs" / "coverage"
SEGMENT_TOLERANCE_M = 0.000001
EXPORT_COORDINATE_TOLERANCE_DEG = 1e-10
QUATERNION_TOLERANCE = 1e-10


class CoverageValidationError(ValueError):
    """Raised when generated coverage cannot be safely exported."""


@dataclass(frozen=True)
class SegmentValidation:
    total_segments: int
    outside_indices: tuple[int, ...]


@dataclass(frozen=True)
class PublishedRoute:
    directory: Path
    geojson_path: Path
    yaml_path: Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate and validate GeoZigZag coverage for one field.geojson parcel.")
    parser.add_argument("--field", type=Path, required=True, help="Path to an exported field.geojson file.")
    parser.add_argument("--mission-area-id", help="Select one missionAreaId when the file has multiple Features.")
    parser.add_argument(
        "--geozigzag-path",
        type=Path,
        default=DEFAULT_GEOZIGZAG_PATH,
        help="Path to the external GeoZigZag repository.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_BASE,
        help="Base directory for a new successful route output directory.",
    )
    parser.add_argument("--row-spacing-m", type=float, required=True, help="Distance between coverage sweep lines in metres.")
    parser.add_argument("--point-spacing-m", type=float, required=True, help="Waypoint spacing within sweep lines in metres.")
    parser.add_argument(
        "--row-direction-deg",
        type=float,
        help="Optional coverage azimuth in degrees; GeoZigZag normalizes finite values modulo 180.",
    )
    return parser.parse_args()


def validate_parameters(row_spacing_m: float, point_spacing_m: float, row_direction_deg: float | None) -> None:
    for name, value in (("row-spacing-m", row_spacing_m), ("point-spacing-m", point_spacing_m)):
        if not math.isfinite(value) or value <= 0:
            raise CoverageValidationError(f"--{name} must be a finite value greater than zero.")
    if row_direction_deg is not None and not math.isfinite(row_direction_deg):
        raise CoverageValidationError("--row-direction-deg must be finite when provided.")


def _require_finite_waypoint(waypoint: dict[str, Any], index: int) -> None:
    for field in ("latitude", "longitude", "yaw"):
        value = waypoint.get(field)
        if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value):
            raise CoverageValidationError(f"Waypoint {index} has a non-finite '{field}' value: {value!r}.")


def validate_waypoints(waypoints: Sequence[dict[str, Any]], route_distance_m: Callable[[Sequence[dict[str, float]]], float]) -> float:
    if len(waypoints) < 2:
        raise CoverageValidationError("GeoZigZag generated fewer than two waypoints.")
    for index, waypoint in enumerate(waypoints):
        _require_finite_waypoint(waypoint, index)
    distance_m = route_distance_m(waypoints)
    if not math.isfinite(distance_m) or distance_m <= 0:
        raise CoverageValidationError("Generated route length must be finite and greater than zero.")
    return distance_m


def validate_segments(
    vertices: Sequence[tuple[float, float]],
    waypoints: Sequence[dict[str, Any]],
    ll_to_xy: Callable[[float, float, float, float], tuple[float, float]],
) -> SegmentValidation:
    """Check each complete route segment in GeoZigZag's local ENU plane."""

    polygon, route_xy = local_field_and_route(vertices, waypoints, ll_to_xy)
    permitted_area = polygon.buffer(SEGMENT_TOLERANCE_M)
    outside_indices = tuple(
        index
        for index, (start, end) in enumerate(zip(route_xy, route_xy[1:]))
        if not permitted_area.covers(LineString((start, end)))
    )
    return SegmentValidation(total_segments=len(route_xy) - 1, outside_indices=outside_indices)


def local_field_and_route(
    vertices: Sequence[tuple[float, float]],
    waypoints: Sequence[dict[str, Any]],
    ll_to_xy: Callable[[float, float, float, float], tuple[float, float]],
) -> tuple[Polygon, list[tuple[float, float]]]:
    """Project field and route with GeoZigZag's local ENU transform."""

    origin_latitude, origin_longitude = vertices[0]
    polygon = Polygon([ll_to_xy(latitude, longitude, origin_latitude, origin_longitude) for latitude, longitude in vertices])
    if not polygon.is_valid or polygon.is_empty:
        raise CoverageValidationError("The local field polygon is not valid for segment containment validation.")
    route_xy = [
        ll_to_xy(waypoint["latitude"], waypoint["longitude"], origin_latitude, origin_longitude)
        for waypoint in waypoints
    ]
    return polygon, route_xy


def require_segment_containment(validation: SegmentValidation) -> None:
    if validation.outside_indices:
        examples = ", ".join(str(index) for index in validation.outside_indices[:10])
        raise CoverageValidationError(
            f"{len(validation.outside_indices)} route segment(s) leave the field polygon; "
            f"examples: {examples}. GeoZigZag can create exterior connectors in concave fields. "
            "No route files were published."
        )


def _close(first: float, second: float, tolerance: float = EXPORT_COORDINATE_TOLERANCE_DEG) -> bool:
    return math.isclose(first, second, rel_tol=0.0, abs_tol=tolerance)


def verify_exports(geojson_path: Path, yaml_path: Path, waypoints: Sequence[dict[str, Any]]) -> None:
    try:
        geojson = json.loads(geojson_path.read_text(encoding="utf-8"))
        yaml_data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError, yaml.YAMLError) as error:
        raise CoverageValidationError(f"Could not read generated route exports: {error}.") from error
    features = geojson.get("features") if isinstance(geojson, dict) else None
    if not isinstance(features, list) or not features:
        raise CoverageValidationError("Exported GeoJSON does not contain route features.")
    geometry = features[0].get("geometry") if isinstance(features[0], dict) else None
    coordinates = geometry.get("coordinates") if isinstance(geometry, dict) else None
    if not isinstance(geometry, dict) or geometry.get("type") != "LineString" or not isinstance(coordinates, list):
        raise CoverageValidationError("Exported GeoJSON does not contain a route LineString.")
    yaml_waypoints = yaml_data.get("waypoints") if isinstance(yaml_data, dict) else None
    if len(coordinates) != len(waypoints) or not isinstance(yaml_waypoints, list) or len(yaml_waypoints) != len(waypoints):
        raise CoverageValidationError("Exported GeoJSON and YAML waypoint counts do not match the generated route.")
    for index, (coordinate, yaml_waypoint, waypoint) in enumerate(zip(coordinates, yaml_waypoints, waypoints)):
        if not isinstance(coordinate, list) or len(coordinate) != 2 or not isinstance(yaml_waypoint, dict):
            raise CoverageValidationError(f"Exported waypoint {index} has an invalid structure.")
        longitude, latitude = coordinate
        if not all(
            isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
            for value in (longitude, latitude)
        ):
            raise CoverageValidationError(f"Exported GeoJSON waypoint {index} has invalid coordinates.")
        if not (_close(longitude, waypoint["longitude"]) and _close(latitude, waypoint["latitude"])):
            raise CoverageValidationError(f"Exported GeoJSON waypoint {index} does not match the generated route.")
        for field in ("latitude", "longitude", "yaw"):
            value = yaml_waypoint.get(field)
            if (
                not isinstance(value, (int, float))
                or isinstance(value, bool)
                or not math.isfinite(value)
                or not _close(value, waypoint[field])
            ):
                raise CoverageValidationError(f"Exported YAML waypoint {index} has an invalid '{field}' value.")
        orientation = yaml_waypoint.get("orientation")
        if not isinstance(orientation, dict):
            raise CoverageValidationError(f"Exported YAML waypoint {index} has no orientation.")
        quaternion = tuple(orientation.get(field) for field in ("qx", "qy", "qz", "qw"))
        if not all(
            isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
            for value in quaternion
        ):
            raise CoverageValidationError(f"Exported YAML waypoint {index} has a non-finite quaternion.")
        if not math.isclose(sum(value * value for value in quaternion), 1.0, rel_tol=0.0, abs_tol=QUATERNION_TOLERANCE):
            raise CoverageValidationError(f"Exported YAML waypoint {index} has a non-normalized quaternion.")


def publish_validated_route(
    vertices: Sequence[tuple[float, float]],
    waypoints: Sequence[dict[str, Any]],
    output_base: Path,
    ll_to_xy: Callable[[float, float, float, float], tuple[float, float]],
    export_geojson: Callable[[Sequence[dict[str, float]], Path], Path],
    export_ros_yaml: Callable[[Sequence[dict[str, float]], Path], Path],
) -> PublishedRoute:
    validation = validate_segments(vertices, waypoints, ll_to_xy)
    require_segment_containment(validation)
    output_base.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".pending-", dir=output_base))
    final_directory = output_base / f"run-{uuid.uuid4().hex}"
    try:
        geojson_path = export_geojson(waypoints, staging / "route.geojson")
        yaml_path = export_ros_yaml(waypoints, staging / "waypoints_wgs84.yaml")
        verify_exports(geojson_path, yaml_path, waypoints)
        staging.rename(final_directory)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    return PublishedRoute(
        directory=final_directory,
        geojson_path=final_directory / "route.geojson",
        yaml_path=final_directory / "waypoints_wgs84.yaml",
    )


def geozigzag_commit(repository: Path) -> str:
    result = subprocess.run(
        ["git", "-C", str(repository.expanduser().resolve()), "rev-parse", "HEAD"],
        check=False,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise CoverageValidationError("Could not determine the GeoZigZag Git commit for the selected repository.")
    return result.stdout.strip()


def effective_direction_description(row_direction_deg: float | None) -> str:
    if row_direction_deg is None:
        return "automatic in GeoZigZag (not returned by its API)"
    return f"{row_direction_deg % 180.0:g} degrees after GeoZigZag modulo-180 normalization"


def main() -> int:
    args = parse_args()
    try:
        validate_parameters(args.row_spacing_m, args.point_spacing_m, args.row_direction_deg)
        field: AdaptedField = adapt_field(args.field, args.mission_area_id)
        module_path = import_geozigzag(args.geozigzag_path)
        commit = geozigzag_commit(args.geozigzag_path)
        from geozigzag.coverage import generate_zigzag_polygon
        from geozigzag.export import export_geojson, export_ros_yaml
        from geozigzag.geometry import ll_to_xy, route_distance_m

        waypoints, coverage = generate_zigzag_polygon(
            list(field.vertices),
            row_spacing_m=args.row_spacing_m,
            point_spacing_m=args.point_spacing_m,
            row_direction_deg=args.row_direction_deg,
        )
        distance_m = validate_waypoints(waypoints, route_distance_m)
        segment_validation = validate_segments(field.vertices, waypoints, ll_to_xy)
        require_segment_containment(segment_validation)
        published = publish_validated_route(
            field.vertices,
            waypoints,
            args.out.expanduser().resolve(),
            ll_to_xy,
            export_geojson,
            export_ros_yaml,
        )
    except (CoverageValidationError, FieldValidationError, ImportError, OSError, RuntimeError, TypeError, ValueError) as error:
        print(f"Coverage planning failed: {error}", file=sys.stderr)
        return 1

    print(f"Selected missionAreaId: {field.mission_area_id}")
    print(f"GeoZigZag module: {module_path}")
    print(f"GeoZigZag commit: {commit}")
    print(
        f"Parameters: row_spacing_m={args.row_spacing_m}, point_spacing_m={args.point_spacing_m}, "
        f"row_direction={effective_direction_description(args.row_direction_deg)}"
    )
    print(f"Waypoints: {len(waypoints)}")
    print(f"Total route length: {distance_m:.2f} m")
    print(f"Clipped coverage sweep intervals: {coverage['coverage_rows']}")
    print(f"Segment validation: {segment_validation.total_segments} complete segments contained (tolerance {SEGMENT_TOLERANCE_M:g} m)")
    print(f"Route GeoJSON: {published.geojson_path}")
    print(f"Waypoints YAML: {published.yaml_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
