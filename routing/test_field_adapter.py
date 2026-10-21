from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from routing.field_adapter import FieldValidationError, adapt_field


def feature(mission_area_id: str, coordinates: list[list[list[float]]] | None = None) -> dict:
    return {
        "type": "Feature",
        "id": mission_area_id,
        "properties": {"missionAreaId": mission_area_id},
        "geometry": {
            "type": "Polygon",
            "coordinates": coordinates
            or [[[-5.0, 42.0], [-4.9, 42.0], [-4.9, 41.9], [-5.0, 42.0]]],
        },
    }


class FieldAdapterTests(unittest.TestCase):
    def write_collection(self, features: list[dict]) -> Path:
        temporary = tempfile.NamedTemporaryFile(mode="w", suffix=".geojson", encoding="utf-8", delete=False)
        self.addCleanup(lambda: Path(temporary.name).unlink(missing_ok=True))
        with temporary:
            json.dump({"type": "FeatureCollection", "features": features}, temporary)
        return Path(temporary.name)

    def test_valid_polygon_converts_coordinate_order_and_removes_only_closure(self) -> None:
        coordinates = [[[-5.0, 42.0], [-4.8, 42.0], [-4.8, 41.8], [-5.0, 41.8], [-5.0, 42.0]]]
        adapted = adapt_field(self.write_collection([feature("area-1", coordinates)]))
        self.assertEqual(adapted.mission_area_id, "area-1")
        self.assertEqual(adapted.vertices, ((42.0, -5.0), (42.0, -4.8), (41.8, -4.8), (41.8, -5.0)))
        self.assertEqual(adapted.ring_count, 1)

    def test_multiple_features_require_explicit_selection(self) -> None:
        path = self.write_collection([feature("area-1"), feature("area-2")])
        with self.assertRaisesRegex(FieldValidationError, "--mission-area-id.*area-1.*area-2"):
            adapt_field(path)
        self.assertEqual(adapt_field(path, "area-2").mission_area_id, "area-2")

    def test_missing_and_ambiguous_identifiers_are_rejected(self) -> None:
        path = self.write_collection([feature("area-1"), feature("area-2")])
        with self.assertRaisesRegex(FieldValidationError, "was not found"):
            adapt_field(path, "missing")
        duplicate = self.write_collection([feature("area-1"), feature("area-1")])
        with self.assertRaisesRegex(FieldValidationError, "ambiguous"):
            adapt_field(duplicate, "area-1")

    def test_inconsistent_identifier_is_rejected(self) -> None:
        invalid = feature("area-1")
        invalid["id"] = "another-area"
        with self.assertRaisesRegex(FieldValidationError, "inconsistent identifiers"):
            adapt_field(self.write_collection([invalid]))

    def test_holes_and_multipolygons_are_rejected(self) -> None:
        with_hole = feature(
            "area-1",
            [
                [[-5.0, 42.0], [-4.8, 42.0], [-4.8, 41.8], [-5.0, 42.0]],
                [[-4.95, 41.95], [-4.9, 41.95], [-4.9, 41.9], [-4.95, 41.95]],
            ],
        )
        with self.assertRaisesRegex(FieldValidationError, "exactly one exterior ring"):
            adapt_field(self.write_collection([with_hole]))
        multi = feature("area-1")
        multi["geometry"] = {"type": "MultiPolygon", "coordinates": []}
        with self.assertRaisesRegex(FieldValidationError, "not a MultiPolygon"):
            adapt_field(self.write_collection([multi]))

    def test_invalid_coordinates_and_degenerate_geometries_are_rejected(self) -> None:
        invalid_coordinate = feature("area-1", [[[True, 42.0], [-4.8, 42.0], [-5.0, 41.8], [True, 42.0]]])
        with self.assertRaisesRegex(FieldValidationError, "finite numeric"):
            adapt_field(self.write_collection([invalid_coordinate]))
        degenerate = feature("area-1", [[[-5.0, 42.0], [-4.9, 42.0], [-4.8, 42.0], [-5.0, 42.0]]])
        with self.assertRaisesRegex(FieldValidationError, "zero area|overlapping adjacent segments"):
            adapt_field(self.write_collection([degenerate]))
        overlapping_segments = feature(
            "area-1",
            [[[-5.0, 42.0], [-4.8, 42.0], [-4.9, 42.0], [-4.9, 41.8], [-5.0, 42.0]]],
        )
        with self.assertRaisesRegex(FieldValidationError, "overlapping adjacent segments"):
            adapt_field(self.write_collection([overlapping_segments]))

    def test_self_intersection_is_rejected(self) -> None:
        bow_tie = feature("area-1", [[[-5.0, 42.0], [-4.8, 41.8], [-5.0, 41.8], [-4.8, 42.0], [-5.0, 42.0]]])
        with self.assertRaisesRegex(FieldValidationError, "self-intersection"):
            adapt_field(self.write_collection([bow_tie]))


if __name__ == "__main__":
    unittest.main()
