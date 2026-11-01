import unittest

from api_config import LOCAL_CORS_ORIGINS


class NdviApiTests(unittest.TestCase):
    def test_allows_both_local_vite_origins(self):
        self.assertEqual(
            LOCAL_CORS_ORIGINS,
            ("http://localhost:5173", "http://127.0.0.1:5173"),
        )


if __name__ == "__main__":
    unittest.main()
