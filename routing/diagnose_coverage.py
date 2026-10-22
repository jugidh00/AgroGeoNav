"""Diagnose a rejected GeoZigZag coverage segment without exporting a route."""

from __future__ import annotations

import argparse
import math
import shutil
import sys
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Iterator, Sequence

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from shapely.geometry import LineString, Polygon

try:
    from .field_adapter import FieldValidationError, adapt_field
    from .geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag
    from .plan_coverage import (
        CoverageValidationError,
        SEGMENT_TOLERANCE_M,
        local_field_and_route,
        validate_parameters,
        validate_segments,
        validate_waypoints,
    )
except ImportError:
    from field_adapter import FieldValidationError, adapt_field
    from geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag
    from plan_coverage import (
        CoverageValidationError,
        SEGMENT_TOLERANCE_M,
        local_field_and_route,
        validate_parameters,
        validate_segments,
        validate_waypoints,
    )


SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_OUTPUT_BASE = SCRIPT_DIR / "outputs" / "diagnostics"
CONNECTOR_SWEEP_TOLERANCE_M = 0.001


@dataclass(frozen=True)
class SegmentDiagnosis:
    index: int
    start_waypoint: dict[str, Any]
    end_waypoint: dict[str, Any]
    segment_length_m: float
    outside_length_m: float
    is_connector: bool | None
    sweep_delta_m: float | None
    field_polygon: Polygon
    route_line: LineString
    segment: LineString
    outside_geometry: Any


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Create an image diagnostic for a rejected coverage segment.")
    parser.add_argument("--field", type=Path, required=True, help="Path to an exported field.geojson file.")
    parser.add_argument("--mission-area-id", help="Select one missionAreaId when the file has multiple Features.")
    parser.add_argument(
        "--geozigzag-path",
        type=Path,
        default=DEFAULT_GEOZIGZAG_PATH,
        help="Path to the external GeoZigZag repository.",
    )
    parser.add_argument("--out", type=Path, default=DEFAULT_OUTPUT_BASE, help="Base directory for a new diagnostic directory.")
    parser.add_argument("--row-spacing-m", type=float, required=True, help="Distance between coverage sweep lines in metres.")
    parser.add_argument("--point-spacing-m", type=float, required=True, help="Waypoint spacing within sweep lines in metres.")
    parser.add_argument("--row-direction-deg", type=float, required=True, help="Coverage azimuth used to reproduce the rejected route.")
    parser.add_argument("--segment-index", type=int, default=2926, help="Zero-based rejected route segment index.")
    return parser.parse_args()


def diagnose_segment(
    vertices: Sequence[tuple[float, float]],
    waypoints: Sequence[dict[str, Any]],
    segment_index: int,
    row_direction_deg: float,
    ll_to_xy: Callable[[float, float, float, float], tuple[float, float]],
) -> SegmentDiagnosis:
    if segment_index < 0 or segment_index >= len(waypoints) - 1:
        raise CoverageValidationError(
            f"Segment index {segment_index} is outside the generated route range 0 to {len(waypoints) - 2}."
        )
    validation = validate_segments(vertices, waypoints, ll_to_xy)
    if segment_index not in validation.outside_indices:
        raise CoverageValidationError(
            f"Segment {segment_index} is not outside the parcel under the current {SEGMENT_TOLERANCE_M:g} m tolerance."
        )
    polygon, route_xy = local_field_and_route(vertices, waypoints, ll_to_xy)
    start, end = route_xy[segment_index : segment_index + 2]
    segment = LineString((start, end))
    outside_geometry = segment.difference(polygon)
    direction = math.radians(row_direction_deg % 180.0)
    sweep_delta_m = (end[0] - start[0]) * math.cos(direction) - (end[1] - start[1]) * math.sin(direction)
    return SegmentDiagnosis(
        index=segment_index,
        start_waypoint=waypoints[segment_index],
        end_waypoint=waypoints[segment_index + 1],
        segment_length_m=segment.length,
        outside_length_m=outside_geometry.length,
        is_connector=abs(sweep_delta_m) > CONNECTOR_SWEEP_TOLERANCE_M,
        sweep_delta_m=sweep_delta_m,
        field_polygon=polygon,
        route_line=LineString(route_xy),
        segment=segment,
        outside_geometry=outside_geometry,
    )


def _line_parts(geometry: Any) -> Iterator[LineString]:
    if geometry.is_empty:
        return
    if geometry.geom_type == "LineString":
        yield geometry
        return
    for part in geometry.geoms:
        yield from _line_parts(part)


def _draw_polygon(axis: Any, polygon: Polygon) -> None:
    x_values, y_values = polygon.exterior.xy
    axis.plot(x_values, y_values, color="#1f2937", linewidth=1.5, label="Parcel boundary")
    axis.fill(x_values, y_values, color="#dbeafe", alpha=0.35)


def _draw_route(axis: Any, diagnosis: SegmentDiagnosis) -> None:
    x_values, y_values = diagnosis.route_line.xy
    axis.plot(x_values, y_values, color="#9ca3af", linewidth=0.6, label="Rejected route")
    x_values, y_values = diagnosis.segment.xy
    axis.plot(x_values, y_values, color="#f97316", linewidth=2.0, label=f"Segment {diagnosis.index}")
    for outside_part in _line_parts(diagnosis.outside_geometry):
        x_values, y_values = outside_part.xy
        axis.plot(x_values, y_values, color="#dc2626", linewidth=3.5, label="Outside original parcel")
    start_x, start_y = diagnosis.segment.coords[0]
    end_x, end_y = diagnosis.segment.coords[-1]
    axis.scatter((start_x, end_x), (start_y, end_y), color="#111827", zorder=4)
    axis.annotate(
        f"WP {diagnosis.index}", (start_x, start_y), xytext=(5, 5), textcoords="offset points", fontsize=8
    )
    axis.annotate(
        f"WP {diagnosis.index + 1}", (end_x, end_y), xytext=(5, -12), textcoords="offset points", fontsize=8
    )


def save_diagnostic_image(diagnosis: SegmentDiagnosis, path: Path) -> None:
    figure, (overview, detail) = plt.subplots(1, 2, figsize=(15, 7), constrained_layout=True)
    _draw_polygon(overview, diagnosis.field_polygon)
    _draw_route(overview, diagnosis)
    overview.set_title("REJECTED ROUTE: full coverage")
    overview.set_xlabel("Local east (m)")
    overview.set_ylabel("Local north (m)")
    overview.set_aspect("equal", adjustable="box")
    overview.legend(fontsize=8, loc="best")

    _draw_polygon(detail, diagnosis.field_polygon)
    _draw_route(detail, diagnosis)
    min_x, min_y, max_x, max_y = diagnosis.segment.bounds
    padding = max(3.0, (max_x - min_x) * 1.5, (max_y - min_y) * 1.5)
    detail.set_xlim(min_x - padding, max_x + padding)
    detail.set_ylim(min_y - padding, max_y + padding)
    detail.set_title(f"REJECTED ROUTE: segment {diagnosis.index} detail")
    detail.set_xlabel("Local east (m)")
    detail.set_ylabel("Local north (m)")
    detail.set_aspect("equal", adjustable="box")
    figure.suptitle(
        f"Segment {diagnosis.index} outside original parcel: {diagnosis.outside_length_m:.6f} m",
        color="#b91c1c",
        fontweight="bold",
    )
    figure.savefig(path, dpi=180)
    plt.close(figure)


def publish_diagnostic(diagnosis: SegmentDiagnosis, output_base: Path) -> Path:
    output_base.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".pending-", dir=output_base))
    final_directory = output_base / f"rejected-segment-{diagnosis.index}-{uuid.uuid4().hex}"
    try:
        image_path = staging / f"rejected-segment-{diagnosis.index}.png"
        save_diagnostic_image(diagnosis, image_path)
        staging.rename(final_directory)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    return final_directory / image_path.name


def main() -> int:
    args = parse_args()
    try:
        validate_parameters(args.row_spacing_m, args.point_spacing_m, args.row_direction_deg)
        field = adapt_field(args.field, args.mission_area_id)
        import_geozigzag(args.geozigzag_path)
        from geozigzag.coverage import generate_zigzag_polygon
        from geozigzag.geometry import ll_to_xy, route_distance_m

        waypoints, _ = generate_zigzag_polygon(
            list(field.vertices),
            row_spacing_m=args.row_spacing_m,
            point_spacing_m=args.point_spacing_m,
            row_direction_deg=args.row_direction_deg,
        )
        validate_waypoints(waypoints, route_distance_m)
        diagnosis = diagnose_segment(
            field.vertices,
            waypoints,
            args.segment_index,
            args.row_direction_deg,
            ll_to_xy,
        )
        image_path = publish_diagnostic(diagnosis, args.out.expanduser().resolve())
    except (CoverageValidationError, FieldValidationError, ImportError, OSError, RuntimeError, TypeError, ValueError) as error:
        print(f"Coverage diagnosis failed: {error}", file=sys.stderr)
        return 1

    print(f"Selected missionAreaId: {field.mission_area_id}")
    print(f"Segment index: {diagnosis.index} (zero-based; waypoints {diagnosis.index} to {diagnosis.index + 1})")
    print(
        "Start waypoint: "
        f"latitude={diagnosis.start_waypoint['latitude']:.12f}, longitude={diagnosis.start_waypoint['longitude']:.12f}"
    )
    print(
        "End waypoint: "
        f"latitude={diagnosis.end_waypoint['latitude']:.12f}, longitude={diagnosis.end_waypoint['longitude']:.12f}"
    )
    print(f"Segment classification: {'connector between sweeps' if diagnosis.is_connector else 'within-sweep segment'}")
    print(f"Sweep displacement: {diagnosis.sweep_delta_m:.6f} m")
    print(f"Segment length: {diagnosis.segment_length_m:.6f} m")
    print(f"Length outside original parcel: {diagnosis.outside_length_m:.6f} m")
    print(f"Containment tolerance: {SEGMENT_TOLERANCE_M:g} m")
    print(f"Rejected-route diagnostic image: {image_path}")
    print("No route.geojson or waypoints_wgs84.yaml files were created.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
