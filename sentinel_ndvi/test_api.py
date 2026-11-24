import unittest
from http.client import IncompleteRead
from unittest.mock import patch

from fastapi import HTTPException

import api
from api_config import LOCAL_CORS_ORIGINS
import ndvi_service


class NdviApiTests(unittest.TestCase):
    def test_allows_both_local_vite_origins(self):
        self.assertEqual(
            LOCAL_CORS_ORIGINS,
            ("http://localhost:5173", "http://127.0.0.1:5173"),
        )

    def test_returns_502_after_three_incomplete_stac_responses(self):
        incomplete_read = IncompleteRead(b"partial", 100)
        request = api.NdviRequest(
            geometry={
                "type": "Polygon",
                "coordinates": [[[-5.6, 42.5], [-5.5, 42.5], [-5.5, 42.6], [-5.6, 42.5]]],
            }
        )

        with (
            patch.object(ndvi_service, "urlopen", side_effect=[incomplete_read] * 3) as urlopen,
            patch.object(ndvi_service, "sleep") as sleep,
        ):
            with self.assertRaises(ndvi_service.OpenEoProcessingError) as service_error:
                ndvi_service.find_sentinel_acquisitions(
                    request.geometry.dict(),
                    ndvi_service.date(2026, 10, 1),
                    ndvi_service.date(2026, 10, 10),
                )

        self.assertEqual(urlopen.call_count, 3)
        self.assertEqual(sleep.call_args_list[0].args, (1,))
        self.assertEqual(sleep.call_args_list[1].args, (2,))
        self.assertIsInstance(service_error.exception.__cause__, IncompleteRead)

        with patch.object(api, "calculate_ndvi", side_effect=service_error.exception):
            with self.assertRaises(HTTPException) as raised:
                api.calculate_mission_area_ndvi(request)

        self.assertEqual(raised.exception.status_code, 502)
        self.assertEqual(
            raised.exception.detail,
            "La respuesta del catálogo STAC de Copernicus se interrumpió tras tres intentos.",
        )


if __name__ == "__main__":
    unittest.main()
