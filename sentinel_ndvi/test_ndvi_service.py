from datetime import datetime, timezone
from http.client import IncompleteRead
from io import BytesIO
import json
from pathlib import Path
import unittest
from unittest.mock import ANY, patch

import ndvi_service


class NdviServiceTests(unittest.TestCase):
    def test_lookback_is_calculated_from_the_current_date(self):
        class FixedDate(ndvi_service.date):
            @classmethod
            def today(cls):
                return cls(2026, 10, 13)

        with (
            patch.object(ndvi_service, "date", FixedDate),
            patch.object(ndvi_service, "connect_to_copernicus", return_value=object()),
            patch.object(ndvi_service, "find_sentinel_acquisitions", return_value=[]) as find_acquisitions,
        ):
            with self.assertRaises(ndvi_service.NoValidAcquisitionError):
                ndvi_service.calculate_ndvi({"type": "Polygon", "coordinates": []})

        self.assertEqual(find_acquisitions.call_args.args[1].isoformat(), "2026-08-14")
        self.assertEqual(find_acquisitions.call_args.args[2].isoformat(), "2026-10-13")

    def test_scl_cloud_cover_excludes_nodata_and_snow(self):
        cloud_cover = ndvi_service._summarize_scl_values([0, 3, 4, 8, 9, 10, 11, float("nan")])

        self.assertIsNotNone(cloud_cover)
        self.assertEqual(cloud_cover.valid_pixels, 6)
        self.assertEqual(cloud_cover.cloud_pixels, 4)
        self.assertAlmostEqual(cloud_cover.percent, 66.6666666667)

    def test_latest_valid_acquisition_is_selected_before_a_clearer_older_one(self):
        newer = ndvi_service.SentinelAcquisition(datetime(2026, 10, 10, tzinfo=timezone.utc))
        latest_valid = ndvi_service.SentinelAcquisition(datetime(2026, 10, 8, tzinfo=timezone.utc))
        older_clearer = ndvi_service.SentinelAcquisition(datetime(2026, 10, 5, tzinfo=timezone.utc))
        cloud_cover = {
            newer: ndvi_service.ParcelCloudCover(32, 100, 32.0),
            latest_valid: ndvi_service.ParcelCloudCover(14, 100, 14.0),
            older_clearer: ndvi_service.ParcelCloudCover(2, 100, 2.0),
        }

        with (
            patch.object(ndvi_service, "connect_to_copernicus", return_value=object()),
            patch.object(ndvi_service, "find_sentinel_acquisitions", return_value=[newer, latest_valid, older_clearer]),
            patch.object(ndvi_service, "_calculate_acquisition_cloud_cover", side_effect=lambda _, __, acquisition: cloud_cover[acquisition]),
            patch.object(ndvi_service, "_download_acquisition_ndvi", return_value=Path("selected.tif")) as download,
        ):
            result = ndvi_service.calculate_ndvi({"type": "Polygon", "coordinates": []})

        self.assertEqual(result.acquisition_date.isoformat(), "2026-10-08")
        self.assertEqual(result.cloud_cover_percent, 14.0)
        download.assert_called_once_with(ANY, ANY, latest_valid)

    def test_no_valid_acquisition_returns_a_clear_error(self):
        acquisition = ndvi_service.SentinelAcquisition(datetime(2026, 10, 10, tzinfo=timezone.utc))

        with (
            patch.object(ndvi_service, "connect_to_copernicus", return_value=object()),
            patch.object(ndvi_service, "find_sentinel_acquisitions", return_value=[acquisition]),
            patch.object(ndvi_service, "_calculate_acquisition_cloud_cover", return_value=ndvi_service.ParcelCloudCover(20, 100, 20.0)),
        ):
            with self.assertRaises(ndvi_service.NoValidAcquisitionError):
                ndvi_service.calculate_ndvi({"type": "Polygon", "coordinates": []})

    def test_acquisition_temporal_extent_contains_one_acquisition(self):
        acquisition = ndvi_service.SentinelAcquisition(datetime(2026, 10, 9, 10, 30, tzinfo=timezone.utc))

        self.assertEqual(
            ndvi_service._acquisition_temporal_extent(acquisition),
            ["2026-10-09T10:30:00Z", "2026-10-09T10:30:01Z"],
        )

    def test_retries_incomplete_stac_response_and_uses_the_next_complete_response(self):
        response = BytesIO(json.dumps({
            "features": [
                {"properties": {"datetime": "2026-10-09T10:30:00Z"}},
                {"properties": {"datetime": "2026-10-08T10:30:00Z"}},
            ]
        }).encode("utf-8"))

        with (
            patch.object(
                ndvi_service,
                "urlopen",
                side_effect=[IncompleteRead(b"partial", 100), response],
            ) as urlopen,
            patch.object(ndvi_service, "sleep") as sleep,
        ):
            acquisitions = ndvi_service.find_sentinel_acquisitions(
                {"type": "Polygon", "coordinates": []},
                datetime(2026, 10, 1).date(),
                datetime(2026, 10, 10).date(),
            )

        self.assertEqual(urlopen.call_count, 2)
        sleep.assert_called_once_with(1)
        self.assertEqual(
            acquisitions,
            [
                ndvi_service.SentinelAcquisition(datetime(2026, 10, 9, 10, 30, tzinfo=timezone.utc)),
                ndvi_service.SentinelAcquisition(datetime(2026, 10, 8, 10, 30, tzinfo=timezone.utc)),
            ],
        )


if __name__ == "__main__":
    unittest.main()
