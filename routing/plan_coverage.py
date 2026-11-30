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
    from .inner_coverage import InnerCoverageError, InnerCoveragePlan, plan_inner_coverage
except ImportError:
    from field_adapter import AdaptedField, FieldValidationError, adapt_field
    from geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag
    from inner_coverage import InnerCoverageError, InnerCoveragePlan, plan_inner_coverage


SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_OUTPUT_BASE = SCRIPT_DIR / "outputs" / "coverage"
DEFAULT_DIAGNOSTICS_OUTPUT_BASE = SCRIPT_DIR / "outputs" / "diagnostics"
SEGMENT_TOLERANCE_M = 0.000001
EXPORT_COORDINATE_TOLERANCE_DEG = 1e-10
QUATERNION_TOLERANCE = 1e-10
SEGMENT_INDEX_DESCRIPTION = "Segment i joins waypoints i and i+1; indices are zero-based."


class CoverageValidationError(ValueError):
    """Raised when generated coverage cannot be safely exported."""


class ContainmentRejected(CoverageValidationError):
    """Raised after publishing a diagnostic GeoJSON for an exterior route."""

    def __init__(self, validation: "SegmentValidation", published: "PublishedDiagnosticRoute") -> None:
        self.validation = validation
        self.published = published
        super().__init__("Route containment failed.")


@dataclass(frozen=True)
class SegmentValidation:
    total_segments: int
    outside_indices: tuple[int, ...]


@dataclass(frozen=True)
class PublishedRoute:
    directory: Path
    geojson_path: Path
    yaml_path: Path


@dataclass(frozen=True)
class PublishedDiagnosticRoute:
    directory: Path
    geojson_path: Path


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
        "--diagnostics-out",
        type=Path,
        default=DEFAULT_DIAGNOSTICS_OUTPUT_BASE,
        help="Base directory for a new rejected-route diagnostic output directory.",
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
        "--inner-margin-m",
        type=float,
        default=1.0,
        help="Inset margin for coverage passes in metres (default: 1).",
    )
    parser.add_argument(
        "--row-direction-deg",
        type=float,
        help="Optional coverage azimuth in degrees; GeoZigZag normalizes finite values modulo 180.",
    )
    return parser.parse_args()


def validate_parameters(row_spacing_m: float, point_spacing_m: float, row_direction_deg: float | None, inner_margin_m: float = 0.0) -> None:
    for name, value in (("row-spacing-m", row_spacing_m), ("point-spacing-m", point_spacing_m)):
        if not math.isfinite(value) or value <= 0:
            raise CoverageValidationError(f"--{name} must be a finite value greater than zero.")
    if row_direction_deg is not None and not math.isfinite(row_direction_deg):
        raise CoverageValidationError("--row-direction-deg must be finite when provided.")
    if not math.isfinite(inner_margin_m) or inner_margin_m < 0:
        raise CoverageValidationError("--inner-margin-m must be a finite value greater than or equal to zero.")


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


def containment_metadata(validation: SegmentValidation, inner_margin_m: float = 0.0, segment_roles: Sequence[str] | None = None) -> dict[str, Any]:
    outside_indices = list(validation.outside_indices)
    metadata: dict[str, Any] = {
        "status": "outside" if outside_indices else "contained",
        "segment_tolerance_m": SEGMENT_TOLERANCE_M,
        "total_segments": validation.total_segments,
        "outside_segment_count": len(outside_indices),
        "outside_segment_indices": outside_indices,
        "segment_index_description": SEGMENT_INDEX_DESCRIPTION,
    }
    if segment_roles is not None:
        if len(segment_roles) != validation.total_segments or any(role not in {"coverage", "connector"} for role in segment_roles):
            raise CoverageValidationError("Segment roles do not match the final route.")
        metadata["segment_roles"] = list(segment_roles)
    metadata["inner_margin_m"] = inner_margin_m
    return metadata


def coverage_statistics_metadata(distance_m: float | None, coverage_rows: int | None) -> dict[str, Any] | None:
    if distance_m is None or coverage_rows is None:
        return None
    if not math.isfinite(distance_m) or distance_m <= 0 or not isinstance(coverage_rows, int) or coverage_rows < 0:
        raise CoverageValidationError("Coverage statistics are invalid.")
    return {"distance_m": distance_m, "coverage_rows": coverage_rows}


def add_coverage_source_metadata(geojson_path: Path, field: AdaptedField) -> None:
    """Bind an export to the exact field geometry used to generate it."""
    geojson = json.loads(geojson_path.read_text(encoding="utf-8"))
    line = next(feature for feature in geojson["features"] if feature.get("geometry", {}).get("type") == "LineString")
    line["properties"]["coverage_source"] = {
        "mission_area_id": field.mission_area_id,
        "geometry": {"type": "Polygon", "coordinates": [[[longitude, latitude] for latitude, longitude in [*field.vertices, field.vertices[0]]]]},
    }
    geojson_path.write_text(json.dumps(geojson, indent=2) + "\n", encoding="utf-8")


def add_containment_metadata(
    geojson_path: Path,
    validation: SegmentValidation,
    inner_margin_m: float = 0.0,
    segment_roles: Sequence[str] | None = None,
    working_vertices: Sequence[tuple[float, float]] | None = None,
    distance_m: float | None = None,
    coverage_rows: int | None = None,
) -> None:
    try:
        geojson = json.loads(geojson_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise CoverageValidationError(f"Could not read generated route GeoJSON: {error}.") from error
    features = geojson.get("features") if isinstance(geojson, dict) else None
    line_features = [
        feature for feature in features or []
        if isinstance(feature, dict)
        and isinstance(feature.get("geometry"), dict)
        and feature["geometry"].get("type") == "LineString"
    ]
    if not isinstance(features, list) or len(line_features) != 1:
        raise CoverageValidationError("Generated GeoJSON does not contain exactly one route LineString.")
    properties = line_features[0].get("properties")
    if not isinstance(properties, dict):
        raise CoverageValidationError("Generated route LineString has invalid properties.")
    properties["containment"] = containment_metadata(validation, inner_margin_m, segment_roles)
    statistics = coverage_statistics_metadata(distance_m, coverage_rows)
    if statistics is not None:
        properties["coverage_statistics"] = statistics
    if working_vertices is not None:
        if len(working_vertices) < 3:
            raise CoverageValidationError("Working polygon requires at least three vertices.")
        working_ring = [[longitude, latitude] for latitude, longitude in [*working_vertices, working_vertices[0]]]
        features.append({
            "type": "Feature",
            "properties": {"name": "working_polygon", "inner_margin_m": inner_margin_m},
            "geometry": {"type": "Polygon", "coordinates": [working_ring]},
        })
    try:
        geojson_path.write_text(json.dumps(geojson, indent=2) + "\n", encoding="utf-8")
    except OSError as error:
        raise CoverageValidationError(f"Could not write route containment metadata: {error}.") from error


def verify_geojson_export(
    geojson_path: Path,
    waypoints: Sequence[dict[str, Any]],
    validation: SegmentValidation,
    inner_margin_m: float = 0.0,
    segment_roles: Sequence[str] | None = None,
    expect_working_polygon: bool = False,
    distance_m: float | None = None,
    coverage_rows: int | None = None,
) -> None:
    try:
        geojson = json.loads(geojson_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise CoverageValidationError(f"Could not read generated route GeoJSON: {error}.") from error
    if not isinstance(geojson, dict) or geojson.get("type") != "FeatureCollection":
        raise CoverageValidationError("Exported GeoJSON is not a FeatureCollection.")
    features = geojson.get("features") if isinstance(geojson, dict) else None
    if not isinstance(features, list) or not features:
        raise CoverageValidationError("Exported GeoJSON does not contain route features.")
    line_features = [
        feature for feature in features
        if isinstance(feature, dict) and isinstance(feature.get("geometry"), dict) and feature["geometry"].get("type") == "LineString"
    ]
    if len(line_features) != 1:
        raise CoverageValidationError("Exported GeoJSON does not contain exactly one route LineString.")
    line_feature = line_features[0]
    geometry = line_feature.get("geometry")
    coordinates = geometry.get("coordinates") if isinstance(geometry, dict) else None
    if not isinstance(geometry, dict) or geometry.get("type") != "LineString" or not isinstance(coordinates, list):
        raise CoverageValidationError("Exported GeoJSON does not contain a route LineString.")
    properties = line_feature.get("properties")
    if not isinstance(properties, dict) or properties.get("name") != "route" or properties.get("waypoint_count") != len(waypoints):
        raise CoverageValidationError("Exported GeoJSON route properties do not match the generated route.")
    if properties.get("containment") != containment_metadata(validation, inner_margin_m, segment_roles):
        raise CoverageValidationError("Exported GeoJSON containment metadata does not match segment validation.")
    if properties.get("coverage_statistics") != coverage_statistics_metadata(distance_m, coverage_rows):
        raise CoverageValidationError("Exported GeoJSON coverage statistics do not match the generated route.")
    point_features = [
        feature for feature in features
        if isinstance(feature, dict) and isinstance(feature.get("geometry"), dict) and feature["geometry"].get("type") == "Point"
    ]
    if len(coordinates) != len(waypoints) or len(point_features) != len(waypoints):
        raise CoverageValidationError("Exported GeoJSON waypoint counts do not match the generated route.")
    seen_indices: set[int] = set()
    for index, (coordinate, waypoint) in enumerate(zip(coordinates, waypoints)):
        if not isinstance(coordinate, list) or len(coordinate) != 2:
            raise CoverageValidationError(f"Exported waypoint {index} has an invalid structure.")
        longitude, latitude = coordinate
        if not all(
            isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
            for value in (longitude, latitude)
        ):
            raise CoverageValidationError(f"Exported GeoJSON waypoint {index} has invalid coordinates.")
        if not (_close(longitude, waypoint["longitude"]) and _close(latitude, waypoint["latitude"])):
            raise CoverageValidationError(f"Exported GeoJSON waypoint {index} does not match the generated route.")
    for point_feature in point_features:
        point_properties = point_feature.get("properties")
        point_geometry = point_feature.get("geometry")
        point_coordinates = point_geometry.get("coordinates") if isinstance(point_geometry, dict) else None
        index = point_properties.get("index") if isinstance(point_properties, dict) else None
        if not isinstance(index, int) or isinstance(index, bool) or index < 0 or index >= len(waypoints) or index in seen_indices:
            raise CoverageValidationError("Exported GeoJSON waypoint indices are invalid.")
        if not isinstance(point_coordinates, list) or len(point_coordinates) != 2:
            raise CoverageValidationError(f"Exported GeoJSON waypoint {index} has invalid Point coordinates.")
        if not (_close(point_coordinates[0], coordinates[index][0]) and _close(point_coordinates[1], coordinates[index][1])):
            raise CoverageValidationError(f"Exported GeoJSON Point waypoint {index} does not match the route.")
        seen_indices.add(index)
    if len(seen_indices) != len(waypoints):
        raise CoverageValidationError("Exported GeoJSON waypoint indices are incomplete.")
    polygons = [feature for feature in features if isinstance(feature, dict) and isinstance(feature.get("geometry"), dict) and feature["geometry"].get("type") == "Polygon"]
    if expect_working_polygon:
        if len(polygons) != 1 or polygons[0].get("properties", {}).get("name") != "working_polygon":
            raise CoverageValidationError("Exported GeoJSON working polygon is missing or invalid.")
    elif polygons:
        raise CoverageValidationError("Exported GeoJSON unexpectedly contains a working polygon.")


def verify_exports(geojson_path: Path, yaml_path: Path, waypoints: Sequence[dict[str, Any]], validation: SegmentValidation, inner_margin_m: float = 0.0, segment_roles: Sequence[str] | None = None, expect_working_polygon: bool = False, distance_m: float | None = None, coverage_rows: int | None = None) -> None:
    verify_geojson_export(geojson_path, waypoints, validation, inner_margin_m, segment_roles, expect_working_polygon, distance_m, coverage_rows)
    try:
        yaml_data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError) as error:
        raise CoverageValidationError(f"Could not read generated route YAML: {error}.") from error
    yaml_waypoints = yaml_data.get("waypoints") if isinstance(yaml_data, dict) else None
    if not isinstance(yaml_waypoints, list) or len(yaml_waypoints) != len(waypoints):
        raise CoverageValidationError("Exported YAML waypoint count does not match the generated route.")
    for index, (yaml_waypoint, waypoint) in enumerate(zip(yaml_waypoints, waypoints)):
        if not isinstance(yaml_waypoint, dict):
            raise CoverageValidationError(f"Exported YAML waypoint {index} has an invalid structure.")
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
    inner_margin_m: float = 0.0,
    segment_roles: Sequence[str] | None = None,
    working_vertices: Sequence[tuple[float, float]] | None = None,
    distance_m: float | None = None,
    coverage_rows: int | None = None,
) -> PublishedRoute:
    validation = validate_segments(vertices, waypoints, ll_to_xy)
    require_segment_containment(validation)
    output_base.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".pending-", dir=output_base))
    final_directory = output_base / f"run-{uuid.uuid4().hex}"
    try:
        geojson_path = export_geojson(waypoints, staging / "route.geojson")
        yaml_path = export_ros_yaml(waypoints, staging / "waypoints_wgs84.yaml")
        add_containment_metadata(geojson_path, validation, inner_margin_m, segment_roles, working_vertices, distance_m, coverage_rows)
        verify_exports(geojson_path, yaml_path, waypoints, validation, inner_margin_m, segment_roles, working_vertices is not None, distance_m, coverage_rows)
        staging.rename(final_directory)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    return PublishedRoute(
        directory=final_directory,
        geojson_path=final_directory / "route.geojson",
        yaml_path=final_directory / "waypoints_wgs84.yaml",
    )


def publish_rejected_route(
    vertices: Sequence[tuple[float, float]],
    waypoints: Sequence[dict[str, Any]],
    output_base: Path,
    ll_to_xy: Callable[[float, float, float, float], tuple[float, float]],
    export_geojson: Callable[[Sequence[dict[str, float]], Path], Path],
    inner_margin_m: float = 0.0,
    segment_roles: Sequence[str] | None = None,
    working_vertices: Sequence[tuple[float, float]] | None = None,
    distance_m: float | None = None,
    coverage_rows: int | None = None,
) -> tuple[PublishedDiagnosticRoute, SegmentValidation]:
    validation = validate_segments(vertices, waypoints, ll_to_xy)
    if not validation.outside_indices:
        raise CoverageValidationError("A rejected route diagnostic requires at least one exterior segment.")
    output_base.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".pending-", dir=output_base))
    final_directory = output_base / f"rejected-route-{uuid.uuid4().hex}"
    try:
        geojson_path = export_geojson(waypoints, staging / "rejected_route.geojson")
        add_containment_metadata(geojson_path, validation, inner_margin_m, segment_roles, working_vertices, distance_m, coverage_rows)
        verify_geojson_export(geojson_path, waypoints, validation, inner_margin_m, segment_roles, working_vertices is not None, distance_m, coverage_rows)
        staging.rename(final_directory)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    return PublishedDiagnosticRoute(
        directory=final_directory,
        geojson_path=final_directory / "rejected_route.geojson",
    ), validation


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
        validate_parameters(args.row_spacing_m, args.point_spacing_m, args.row_direction_deg, args.inner_margin_m)
        field: AdaptedField = adapt_field(args.field, args.mission_area_id)
        module_path = import_geozigzag(args.geozigzag_path)
        commit = geozigzag_commit(args.geozigzag_path)
        from geozigzag.export import export_geojson, export_ros_yaml
        from geozigzag.geometry import ll_to_xy, points_to_waypoints, route_distance_m, xy_to_ll

        coverage_plan: InnerCoveragePlan = plan_inner_coverage(
            field.vertices,
            args.inner_margin_m,
            args.row_spacing_m,
            args.point_spacing_m,
            args.row_direction_deg,
            ll_to_xy,
            xy_to_ll,
            points_to_waypoints,
            SEGMENT_TOLERANCE_M,
        )
        waypoints = coverage_plan.waypoints
        distance_m = validate_waypoints(waypoints, route_distance_m)
        segment_validation = validate_segments(field.vertices, waypoints, ll_to_xy)
        if segment_validation.outside_indices:
            published_diagnostic, diagnostic_validation = publish_rejected_route(
                field.vertices,
                waypoints,
                args.diagnostics_out.expanduser().resolve(),
                ll_to_xy,
                export_geojson,
                args.inner_margin_m,
                coverage_plan.segment_roles,
                coverage_plan.working_vertices,
                distance_m,
                coverage_plan.coverage_rows,
            )
            raise ContainmentRejected(diagnostic_validation, published_diagnostic)
        published = publish_validated_route(
            field.vertices,
            waypoints,
            args.out.expanduser().resolve(),
            ll_to_xy,
            export_geojson,
            export_ros_yaml,
            args.inner_margin_m,
            coverage_plan.segment_roles,
            coverage_plan.working_vertices,
            distance_m,
            coverage_plan.coverage_rows,
        )
        add_coverage_source_metadata(published.geojson_path, field)
    except ContainmentRejected as error:
        indices = ", ".join(str(index) for index in error.validation.outside_indices)
        print(
            "Coverage planning rejected: containment failed for "
            f"{len(error.validation.outside_indices)} segment(s) ({indices}). "
            f"Diagnostic GeoJSON saved at: {error.published.geojson_path.resolve()}",
            file=sys.stderr,
        )
        return 1
    except (CoverageValidationError, FieldValidationError, ImportError, OSError, RuntimeError, TypeError, ValueError) as error:
        print(f"Coverage planning failed: {error}", file=sys.stderr)
        return 1

    print(f"Selected missionAreaId: {field.mission_area_id}")
    print(f"GeoZigZag module: {module_path}")
    print(f"GeoZigZag commit: {commit}")
    print(
            f"Parameters: row_spacing_m={args.row_spacing_m}, point_spacing_m={args.point_spacing_m}, inner_margin_m={args.inner_margin_m}, "
        f"row_direction={effective_direction_description(args.row_direction_deg)}"
    )
    print(f"Waypoints: {len(waypoints)}")
    print(f"Total route length: {distance_m:.2f} m")
    print(f"Clipped coverage sweep intervals: {coverage_plan.coverage_rows}")
    print(f"Segment validation: {segment_validation.total_segments} complete segments contained (tolerance {SEGMENT_TOLERANCE_M:g} m)")
    print(f"Route GeoJSON: {published.geojson_path}")
    print(f"Waypoints YAML: {published.yaml_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
