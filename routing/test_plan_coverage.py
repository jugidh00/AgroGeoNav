from __future__ import annotations

import math
import json
import tempfile
import unittest
from pathlib import Path

from routing.geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag
from routing.plan_coverage import (
    CoverageValidationError,
    SEGMENT_TOLERANCE_M,
    publish_validated_route,
    publish_rejected_route,
    require_segment_containment,
    validate_parameters,
    validate_segments,
    validate_waypoints,
)


class PlanCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        import_geozigzag(DEFAULT_GEOZIGZAG_PATH)
        from geozigzag.coverage import generate_zigzag_polygon
        from geozigzag.export import export_geojson, export_ros_yaml
        from geozigzag.geometry import ll_to_xy, route_distance_m, xy_to_ll

        cls.generate_zigzag_polygon = staticmethod(generate_zigzag_polygon)
        cls.export_geojson = staticmethod(export_geojson)
        cls.export_ros_yaml = staticmethod(export_ros_yaml)
        cls.ll_to_xy = staticmethod(ll_to_xy)
        cls.route_distance_m = staticmethod(route_distance_m)
        cls.xy_to_ll = staticmethod(xy_to_ll)

    def waypoint(self, x: float, y: float) -> dict[str, float]:
        latitude, longitude = self.xy_to_ll(x, y, 42.0, -5.0)
        return {"latitude": latitude, "longitude": longitude, "yaw": 0.0}

    def polygon_from_xy(self, points: list[tuple[float, float]]) -> list[tuple[float, float]]:
        return [self.xy_to_ll(x, y, 42.0, -5.0) for x, y in points]

    def test_convex_coverage_is_contained_and_exports_coherently(self) -> None:
        vertices = self.polygon_from_xy([(0, 0), (24, 0), (24, 16), (0, 16)])
        waypoints, _ = self.generate_zigzag_polygon(
            vertices, row_spacing_m=4.0, point_spacing_m=2.0, row_direction_deg=90.0
        )
        self.assertGreater(validate_waypoints(waypoints, self.route_distance_m), 0)
        validation = validate_segments(vertices, waypoints, self.ll_to_xy)
        self.assertFalse(validation.outside_indices)
        with tempfile.TemporaryDirectory() as temporary:
            published = publish_validated_route(
                vertices,
                waypoints,
                Path(temporary),
                self.ll_to_xy,
                self.export_geojson,
                self.export_ros_yaml,
            )
            self.assertTrue(published.geojson_path.is_file())
            self.assertTrue(published.yaml_path.is_file())
            geojson = json.loads(published.geojson_path.read_text(encoding="utf-8"))
            containment = geojson["features"][0]["properties"]["containment"]
            self.assertEqual(containment["status"], "contained")
            self.assertEqual(containment["outside_segment_indices"], [])

    def test_concave_connector_with_interior_endpoints_publishes_only_diagnostic_geojson(self) -> None:
        vertices = self.polygon_from_xy([(0, 0), (10, 0), (10, 10), (6, 10), (6, 4), (4, 4), (4, 10), (0, 10)])
        waypoints = [self.waypoint(2, 8), self.waypoint(8, 8)]
        validation = validate_segments(vertices, waypoints, self.ll_to_xy)
        self.assertEqual(validation.outside_indices, (0,))
        with tempfile.TemporaryDirectory() as temporary:
            output_base = Path(temporary) / "diagnostics"
            published, published_validation = publish_rejected_route(
                vertices,
                waypoints,
                output_base,
                self.ll_to_xy,
                self.export_geojson,
            )
            self.assertEqual(published_validation, validation)
            self.assertTrue(published.geojson_path.is_file())
            self.assertFalse((published.directory / "waypoints_wgs84.yaml").exists())
            geojson = json.loads(published.geojson_path.read_text(encoding="utf-8"))
            self.assertEqual(len(geojson["features"]), 3)
            containment = geojson["features"][0]["properties"]["containment"]
            self.assertEqual(containment["status"], "outside")
            self.assertEqual(containment["outside_segment_indices"], [0])

    def test_boundary_contact_and_small_tolerance_are_accepted(self) -> None:
        vertices = self.polygon_from_xy([(0, 0), (10, 0), (10, 10), (0, 10)])
        waypoints = [self.waypoint(-SEGMENT_TOLERANCE_M / 2, 0), self.waypoint(10, 0)]
        validation = validate_segments(vertices, waypoints, self.ll_to_xy)
        self.assertFalse(validation.outside_indices)
        require_segment_containment(validation)

    def test_invalid_parameters_are_rejected(self) -> None:
        for row_spacing, point_spacing, direction in (
            (0.0, 1.0, None),
            (1.0, -1.0, None),
            (math.nan, 1.0, None),
            (1.0, 1.0, math.inf),
        ):
            with self.subTest(row_spacing=row_spacing, point_spacing=point_spacing, direction=direction):
                with self.assertRaises(CoverageValidationError):
                    validate_parameters(row_spacing, point_spacing, direction)


if __name__ == "__main__":
    unittest.main()
