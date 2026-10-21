"""Run an offline GeoZigZag coverage and export smoke test."""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any


SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_GEOZIGZAG_PATH = SCRIPT_DIR.parent.parent / "GeoZigZag"
DEFAULT_OUTPUT_DIR = SCRIPT_DIR / "outputs" / "smoke-test"

# Synthetic, convex WGS84 rectangle near Leon. It is not project field data.
SMOKE_TEST_POLYGON = [
    (42.600000, -5.570000),
    (42.600000, -5.569700),
    (42.599800, -5.569700),
    (42.599800, -5.570000),
]
ROW_SPACING_M = 4.0
POINT_SPACING_M = 3.0
ROW_DIRECTION_DEG = 90.0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate and export a synthetic GeoZigZag coverage route."
    )
    parser.add_argument(
        "--geozigzag-path",
        type=Path,
        default=DEFAULT_GEOZIGZAG_PATH,
        help="Path to the external GeoZigZag repository.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Directory for route.geojson and waypoints_wgs84.yaml.",
    )
    return parser.parse_args()


def import_geozigzag(repository: Path) -> Path:
    repository = repository.expanduser().resolve()
    package = repository / "geozigzag"
    if not (package.is_dir() and (package / "__init__.py").is_file()):
        raise RuntimeError(
            f"GeoZigZag was not found at '{repository}'. Expected a geozigzag package directory. "
            "Pass --geozigzag-path with the external repository location."
        )

    sys.path.insert(0, str(repository))
    import geozigzag  # noqa: PLC0415

    module_path = Path(geozigzag.__file__).resolve()
    try:
        module_path.relative_to(package)
    except ValueError as error:
        raise RuntimeError(
            f"Imported GeoZigZag module from '{module_path}', not from '{package}'."
        ) from error
    return module_path


def require_finite(values: dict[str, Any], fields: tuple[str, ...], description: str) -> None:
    for field in fields:
        value = values.get(field)
        if not isinstance(value, (int, float)) or not math.isfinite(value):
            raise RuntimeError(f"{description} has a non-finite '{field}' value: {value!r}.")


def verify_exports(geojson_path: Path, yaml_path: Path, waypoint_count: int) -> None:
    import yaml  # noqa: PLC0415

    geojson = json.loads(geojson_path.read_text(encoding="utf-8"))
    features = geojson.get("features")
    if not isinstance(features, list) or not features:
        raise RuntimeError("Exported GeoJSON does not contain any features.")
    route = features[0].get("geometry", {})
    coordinates = route.get("coordinates")
    if route.get("type") != "LineString" or not isinstance(coordinates, list):
        raise RuntimeError("Exported GeoJSON does not contain a route LineString.")
    if len(coordinates) != waypoint_count:
        raise RuntimeError("Exported GeoJSON route length does not match the generated waypoint count.")

    try:
        yaml_data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    except yaml.YAMLError as error:
        raise RuntimeError(f"Exported YAML is invalid: {error}") from error
    yaml_waypoints = yaml_data.get("waypoints") if isinstance(yaml_data, dict) else None
    if not isinstance(yaml_waypoints, list) or len(yaml_waypoints) != waypoint_count:
        raise RuntimeError("Exported YAML waypoint count does not match the generated waypoint count.")
    for index, waypoint in enumerate(yaml_waypoints):
        if not isinstance(waypoint, dict):
            raise RuntimeError(f"Exported YAML waypoint {index} is not an object.")
        require_finite(waypoint, ("latitude", "longitude", "yaw"), f"Exported YAML waypoint {index}")
        orientation = waypoint.get("orientation")
        if not isinstance(orientation, dict):
            raise RuntimeError(f"Exported YAML waypoint {index} has no orientation.")
        require_finite(orientation, ("qx", "qy", "qz", "qw"), f"Exported YAML waypoint {index} orientation")


def main() -> int:
    args = parse_args()
    try:
        module_path = import_geozigzag(args.geozigzag_path)
        from geozigzag.coverage import generate_zigzag_polygon
        from geozigzag.export import export_geojson, export_ros_yaml
        from geozigzag.geometry import route_distance_m

        waypoints, coverage = generate_zigzag_polygon(
            SMOKE_TEST_POLYGON,
            row_spacing_m=ROW_SPACING_M,
            point_spacing_m=POINT_SPACING_M,
            row_direction_deg=ROW_DIRECTION_DEG,
        )
        if len(waypoints) < 2:
            raise RuntimeError("GeoZigZag generated fewer than two waypoints.")
        for index, waypoint in enumerate(waypoints):
            require_finite(waypoint, ("latitude", "longitude", "yaw"), f"Generated waypoint {index}")

        total_distance_m = route_distance_m(waypoints)
        if not math.isfinite(total_distance_m):
            raise RuntimeError("Generated route distance is not finite.")

        output_dir = args.out.expanduser().resolve()
        geojson_path = export_geojson(waypoints, output_dir / "route.geojson")
        yaml_path = export_ros_yaml(waypoints, output_dir / "waypoints_wgs84.yaml")
        verify_exports(geojson_path, yaml_path, len(waypoints))
    except (ImportError, OSError, RuntimeError, TypeError, ValueError, json.JSONDecodeError) as error:
        print(f"GeoZigZag smoke test failed: {error}", file=sys.stderr)
        return 1

    print(f"GeoZigZag module: {module_path}")
    print("Synthetic test polygon: convex WGS84 rectangle near Leon (not project field data)")
    print(
        f"Parameters: row_spacing_m={ROW_SPACING_M}, point_spacing_m={POINT_SPACING_M}, "
        f"row_direction_deg={ROW_DIRECTION_DEG}"
    )
    print(f"Waypoints: {len(waypoints)}")
    print(f"Coverage rows: {coverage['coverage_rows']}")
    print(f"Total route length: {total_distance_m:.2f} m")
    print(f"Outputs: {output_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
