from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from app.config import Settings
from app.jobs import JobStore
from app.media import _format_selector, download_media, inspect_media, normalize_format
from app.operations import build_ffmpeg_command
from app.security import (
    safe_filename,
    validate_format_id,
    validate_platform_url,
)


class SecurityTests(unittest.TestCase):
    def test_platform_hosts_are_operation_specific(self):
        self.assertEqual(
            validate_platform_url(
                "youtube-download", "http://www.youtube.com/watch?v=abc#comments"
            ),
            "https://www.youtube.com/watch?v=abc",
        )
        with self.assertRaisesRegex(ValueError, "does not match"):
            validate_platform_url(
                "youtube-download", "https://example.com/watch?v=abc"
            )
        with self.assertRaisesRegex(ValueError, "credentials"):
            validate_platform_url(
                "vimeo-download", "https://user:secret@vimeo.com/123"
            )

    def test_format_ids_cannot_be_yt_dlp_expressions(self):
        self.assertEqual(validate_format_id("preset:1080"), "preset:1080")
        self.assertEqual(validate_format_id("137"), "137")
        with self.assertRaises(ValueError):
            validate_format_id("bestvideo[height>0]/best")
        with self.assertRaises(ValueError):
            validate_format_id("1; touch /tmp/pwned")

    def test_filename_is_reduced_to_one_safe_segment(self):
        self.assertEqual(safe_filename("../../My video?.mp4"), "My video-.mp4")


class MediaFormatTests(unittest.TestCase):
    def test_every_source_format_exposes_useful_fields(self):
        result = normalize_format(
            {
                "format_id": "137",
                "ext": "mp4",
                "width": 1920,
                "height": 1080,
                "fps": 30,
                "tbr": 4200,
                "filesize_approx": 8_000_000,
                "vcodec": "avc1.640028",
                "acodec": "none",
                "protocol": "https",
            }
        )
        self.assertIsNotNone(result)
        assert result is not None
        self.assertEqual(result["label"], "1080p · MP4")
        self.assertTrue(result["videoOnly"])
        self.assertEqual(result["fileSize"], 8_000_000)

    def test_preset_selectors_are_bounded(self):
        selector = _format_selector("preset:1080", "mp4")
        self.assertIn("height<=1080", selector)
        self.assertIn("ext=mp4", selector)
        self.assertEqual(_format_selector("preset:audio", "mp3"), "bestaudio/best")
        self.assertEqual(_format_selector("251", "original"), "251")

    def test_inspector_returns_presets_and_every_source_format(self):
        class FakeDownloader:
            def __init__(self, _options):
                pass

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def extract_info(self, _url, download=False):
                self.assert_false = download
                return {
                    "id": "abc",
                    "title": "Owned sample",
                    "duration": 9,
                    "formats": [
                        {"format_id": "137", "ext": "mp4", "height": 1080, "vcodec": "avc1", "acodec": "none"},
                        {"format_id": "140", "ext": "m4a", "vcodec": "none", "acodec": "mp4a"},
                    ],
                }

        with patch(
            "app.media._yt_dlp",
            return_value=SimpleNamespace(YoutubeDL=FakeDownloader),
        ):
            catalog = inspect_media(
                "youtube-download",
                "https://www.youtube.com/watch?v=abc",
                True,
            )
        self.assertEqual(catalog["formatCount"], 2)
        self.assertEqual({item["id"] for item in catalog["formats"]}, {"137", "140"})
        self.assertIn("flac", catalog["outputFormats"]["audio"])
        self.assertIn("preset:1080", {item["id"] for item in catalog["presets"]})

    def test_download_job_returns_real_artifact_metadata(self):
        class FakeDownloader:
            def __init__(self, options):
                self.options = options

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def extract_info(self, _url, download=False):
                if not download:
                    return {
                        "title": "Creator sample",
                        "formats": [
                            {"format_id": "22", "ext": "mp4", "vcodec": "avc1", "acodec": "mp4a", "filesize": 10}
                        ],
                    }
                target = Path(self.options["outtmpl"].replace("%(ext)s", "mp4"))
                target.write_bytes(b"fake-media")
                for hook in self.options["progress_hooks"]:
                    hook({"status": "downloading", "downloaded_bytes": 5, "total_bytes": 10})
                    hook({"status": "finished"})
                return {"title": "Creator sample", "thumbnail": "https://example.com/thumb.jpg"}

        with tempfile.TemporaryDirectory() as root:
            config = Settings(
                allowed_origins=("https://nextgendlm.site",),
                job_root=Path(root),
                job_ttl_seconds=60,
                max_upload_bytes=1_000,
                max_remote_bytes=2_000,
                max_concurrent_jobs=1,
                gotenberg_url="http://gotenberg:3000",
                real_esrgan_command="",
            )
            store = JobStore(config)
            job = store.create("youtube-download")
            with patch(
                "app.media._yt_dlp",
                return_value=SimpleNamespace(YoutubeDL=FakeDownloader),
            ):
                download_media(
                    job,
                    store,
                    "youtube-download",
                    "https://www.youtube.com/watch?v=abc",
                    True,
                    "preset:720",
                    "mp4",
                    2_000,
                )
            self.assertEqual(job.status, "ready")
            self.assertTrue(job.result_path and job.result_path.exists())
            self.assertEqual(job.result_name, "Creator sample.mp4")
            self.assertEqual(job.metadata["formatId"], "preset:720")


class OperationTests(unittest.TestCase):
    def test_ffmpeg_commands_are_argument_arrays(self):
        source = Path("input.mp4")
        output = Path("result.mp4")
        command = build_ffmpeg_command(
            "video-compress",
            source,
            output,
            {"videoHeight": 720, "videoFps": 30, "videoBitrateKbps": 900},
        )
        self.assertEqual(command[0], "ffmpeg")
        self.assertEqual(command[-1], str(output))
        self.assertIn("libx264", command)
        self.assertNotIn("shell=True", command)

    def test_audio_speed_builds_legal_atempo_chain(self):
        command = build_ffmpeg_command(
            "audio-speed", Path("in.wav"), Path("out.mp3"), {"speed": 4}
        )
        filter_value = command[command.index("-filter:a") + 1]
        self.assertEqual(filter_value, "atempo=2,atempo=2")


class JobStoreTests(unittest.TestCase):
    def test_jobs_use_random_isolated_directories(self):
        with tempfile.TemporaryDirectory() as root:
            config = Settings(
                allowed_origins=("https://nextgendlm.site",),
                job_root=Path(root),
                job_ttl_seconds=60,
                max_upload_bytes=1_000,
                max_remote_bytes=2_000,
                max_concurrent_jobs=1,
                gotenberg_url="http://gotenberg:3000",
                real_esrgan_command="",
            )
            store = JobStore(config)
            first = store.create("test")
            second = store.create("test")
            self.assertNotEqual(first.id, second.id)
            self.assertTrue(first.directory.is_dir())
            store.remove(first)
            self.assertFalse(first.directory.exists())


if __name__ == "__main__":
    unittest.main()
