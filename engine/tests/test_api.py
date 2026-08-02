from __future__ import annotations

import unittest

from fastapi.testclient import TestClient

from app.main import app


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_lists_engine_families(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["ok"])
        self.assertIn("ffmpeg", body["capabilities"])
        self.assertIn("pdf-optimize", body["capabilities"]["operations"])
        self.assertEqual(len(body["capabilities"]["routeCatalog"]), 38)

    def test_media_requires_supported_platform_and_rights(self):
        response = self.client.post(
            "/v1/media/formats",
            json={
                "operation": "generic-download",
                "url": "https://example.com/video",
                "rightsConfirmed": True,
            },
        )
        self.assertEqual(response.status_code, 400)

        response = self.client.post(
            "/v1/media/formats",
            json={
                "operation": "youtube-download",
                "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                "rightsConfirmed": False,
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("permission", response.json()["detail"])

    def test_unregistered_file_operation_is_rejected(self):
        response = self.client.post(
            "/v1/jobs",
            data={"operation": "run-any-command", "options": "{}"},
            files={"files": ("sample.txt", b"hello", "text/plain")},
        )
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
