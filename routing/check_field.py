"""Validate an exported field.geojson and adapt one field for GeoZigZag."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from field_adapter import FieldValidationError, adapt_field


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate and adapt one exported field.geojson Feature.")
    parser.add_argument("--field", type=Path, required=True, help="Path to an exported field.geojson file.")
    parser.add_argument(
        "--mission-area-id",
        help="Select one missionAreaId when the FeatureCollection contains multiple Features.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        adapted = adapt_field(args.field, args.mission_area_id)
    except FieldValidationError as error:
        print(f"Field validation failed: {error}", file=sys.stderr)
        return 1

    source_example = [adapted.vertices[0][1], adapted.vertices[0][0]]
    adapted_example = adapted.vertices[0]
    print(f"Field file: {args.field.expanduser().resolve()}")
    print(f"Selected missionAreaId: {adapted.mission_area_id}")
    print(f"Geometry type: {adapted.geometry_type}")
    print(f"Ring count: {adapted.ring_count}")
    print(f"Vertices without closing coordinate: {len(adapted.vertices)}")
    print(f"Original GeoJSON coordinate [longitude, latitude]: {source_example}")
    print(f"Adapted GeoZigZag vertex (latitude, longitude): {adapted_example}")
    print("Field validation succeeded.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
