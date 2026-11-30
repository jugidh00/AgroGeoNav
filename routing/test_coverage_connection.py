import unittest

from routing.coverage_connection import CoverageConnectionError, connect_coverage


def polygon(exterior, holes=()):
    return {"type": "Polygon", "coordinates": [exterior, *holes]}


class CoverageConnectionTests(unittest.TestCase):
    def test_direct_link_inside_simple_field(self):
        field = polygon([[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]])
        path, distance = connect_coverage(field, field, (0, 0), (0.005, 0.005))
        self.assertEqual(len(path), 2)
        self.assertGreater(distance, 0)

    def test_concave_field_uses_boundary_visibility_path(self):
        field = polygon([[0, 0], [0.01, 0], [0.01, 0.01], [0.006, 0.01], [0.006, 0.004], [0.004, 0.004], [0.004, 0.01], [0, 0.01], [0, 0]])
        path, _ = connect_coverage(field, field, (0.002, 0.008), (0.008, 0.008))
        self.assertGreater(len(path), 2)

    def test_hole_is_not_crossed(self):
        field = polygon([[0, 0], [0.02, 0], [0.02, 0.02], [0, 0.02], [0, 0]], [[[0.008, 0.008], [0.012, 0.008], [0.012, 0.012], [0.008, 0.012], [0.008, 0.008]]])
        path, _ = connect_coverage(field, field, (0, 0), (0.02, 0.02))
        self.assertGreater(len(path), 2)

    def test_rejects_different_source_or_coverage_outside_field(self):
        field = polygon([[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]])
        other = polygon([[1, 1], [1.01, 1], [1.01, 1.01], [1, 1.01], [1, 1]])
        with self.assertRaisesRegex(CoverageConnectionError, "different field"):
            connect_coverage(field, other, (0, 0.005), (0.005, 0.005))
        with self.assertRaisesRegex(CoverageConnectionError, "outside"):
            connect_coverage(field, field, (0, 0), (0.02, 0.005))

    def test_accepts_field_with_sub_centimetre_projection_difference(self):
        field = polygon([[-5, 42], [-4.99, 42], [-4.99, 42.01], [-5, 42.01], [-5, 42]])
        rounding_shift = 0.00000001
        projected_again = polygon([
            [-5 + rounding_shift, 42 - rounding_shift],
            [-4.99 + rounding_shift, 42 - rounding_shift],
            [-4.99 + rounding_shift, 42.01 - rounding_shift],
            [-5 + rounding_shift, 42.01 - rounding_shift],
            [-5 + rounding_shift, 42 - rounding_shift],
        ])

        path, distance = connect_coverage(field, projected_again, (-5, 42), (-4.995, 42.005))

        self.assertEqual(len(path), 2)
        self.assertGreater(distance, 0)
