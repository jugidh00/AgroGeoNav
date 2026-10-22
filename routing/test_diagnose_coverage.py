from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from routing.diagnose_coverage import diagnose_segment, publish_diagnostic
from routing.geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag


class DiagnoseCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        import_geozigzag(DEFAULT_GEOZIGZAG_PATH)
        from geozigzag.geometry import ll_to_xy, xy_to_ll

        cls.ll_to_xy = staticmethod(ll_to_xy)
        cls.xy_to_ll = staticmethod(xy_to_ll)

    def point(self, x: float, y: float) -> tuple[float, float]:
        return self.xy_to_ll(x, y, 42.0, -5.0)

    def waypoint(self, x: float, y: float) -> dict[str, float]:
        latitude, longitude = self.point(x, y)
        return {"latitude": latitude, "longitude": longitude, "yaw": 0.0}

    def test_rejected_segment_reports_outside_length_and_creates_only_image(self) -> None:
        vertices = [
            self.point(x, y)
            for x, y in ((0, 0), (10, 0), (10, 10), (6, 10), (6, 4), (4, 4), (4, 10), (0, 10))
        ]
        diagnosis = diagnose_segment(
            vertices,
            [self.waypoint(2, 8), self.waypoint(8, 6)],
            segment_index=0,
            row_direction_deg=90.0,
            ll_to_xy=self.ll_to_xy,
        )
        self.assertTrue(diagnosis.is_connector)
        self.assertGreater(diagnosis.outside_length_m, 0)
        with tempfile.TemporaryDirectory() as temporary:
            image_path = publish_diagnostic(diagnosis, Path(temporary))
            self.assertTrue(image_path.is_file())
            self.assertEqual(image_path.name, "rejected-segment-0.png")
            self.assertFalse((image_path.parent / "route.geojson").exists())
            self.assertFalse((image_path.parent / "waypoints_wgs84.yaml").exists())


if __name__ == "__main__":
    unittest.main()
