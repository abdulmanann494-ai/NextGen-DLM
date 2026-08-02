from __future__ import annotations

import mimetypes
import re
from pathlib import Path
from typing import Any, Callable

from .jobs import JobRecord, JobStore
from .security import safe_extension, safe_filename, validate_format_id, validate_remote_media_url


VIDEO_OUTPUTS = ("original", "mp4", "webm", "mkv")
AUDIO_OUTPUTS = ("mp3", "m4a", "opus", "wav", "flac", "aac")
OUTPUT_FORMATS = frozenset((*VIDEO_OUTPUTS, *AUDIO_OUTPUTS))
PRESET_HEIGHTS = (2160, 1440, 1080, 720, 480, 360)


def _yt_dlp():
    try:
        import yt_dlp  # type: ignore
    except ImportError as error:
        raise RuntimeError("The yt-dlp engine is not installed on this worker.") from error
    return yt_dlp


def _number(value: Any) -> float | None:
    return float(value) if isinstance(value, (int, float)) else None


def _format_label(item: dict[str, Any]) -> str:
    height = item.get("height")
    width = item.get("width")
    fps = item.get("fps")
    note = str(item.get("format_note") or item.get("resolution") or "").strip()
    parts: list[str] = []
    if height:
        parts.append(f"{int(height)}p")
    elif width:
        parts.append(f"{int(width)}px")
    elif note:
        parts.append(note)
    if fps and float(fps) > 30:
        parts.append(f"{round(float(fps))} fps")
    parts.append(str(item.get("ext") or "media").upper())
    return " · ".join(dict.fromkeys(part for part in parts if part))


def normalize_format(item: dict[str, Any]) -> dict[str, Any] | None:
    format_id = str(item.get("format_id") or "").strip()
    if not format_id or not re.fullmatch(r"[A-Za-z0-9._+-]{1,120}", format_id):
        return None
    vcodec = str(item.get("vcodec") or "none")
    acodec = str(item.get("acodec") or "none")
    has_video = vcodec != "none"
    has_audio = acodec != "none"
    if not has_video and not has_audio:
        return None
    filesize = _number(item.get("filesize")) or _number(item.get("filesize_approx"))
    return {
        "id": format_id,
        "label": _format_label(item),
        "extension": str(item.get("ext") or "unknown").lower(),
        "container": str(item.get("container") or item.get("ext") or "unknown"),
        "width": int(item["width"]) if _number(item.get("width")) else None,
        "height": int(item["height"]) if _number(item.get("height")) else None,
        "fps": round(float(item["fps"]), 2) if _number(item.get("fps")) else None,
        "bitrateKbps": round(float(item["tbr"]), 1)
        if _number(item.get("tbr"))
        else None,
        "audioBitrateKbps": round(float(item["abr"]), 1)
        if _number(item.get("abr"))
        else None,
        "fileSize": int(filesize) if filesize else None,
        "videoCodec": vcodec,
        "audioCodec": acodec,
        "protocol": str(item.get("protocol") or "unknown"),
        "hasVideo": has_video,
        "hasAudio": has_audio,
        "audioOnly": has_audio and not has_video,
        "videoOnly": has_video and not has_audio,
        "dynamicRange": str(item.get("dynamic_range") or "SDR"),
        "language": item.get("language"),
    }


def _base_options() -> dict[str, Any]:
    return {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "playlist_items": "1",
        "socket_timeout": 20,
        "retries": 2,
        "fragment_retries": 2,
        "extractor_retries": 2,
        "geo_bypass": False,
        "nocheckcertificate": False,
        "ignoreconfig": True,
        "cachedir": False,
        "skip_download": True,
    }


def inspect_media(operation: str, url: str, rights_confirmed: bool) -> dict[str, Any]:
    if not rights_confirmed:
        raise ValueError("Confirm that you own this media or have permission to save it.")
    safe_url = validate_remote_media_url(operation, url)
    yt_dlp = _yt_dlp()
    with yt_dlp.YoutubeDL(_base_options()) as downloader:
        info = downloader.extract_info(safe_url, download=False)
    if info.get("_type") in {"playlist", "multi_video"} or info.get("entries"):
        raise ValueError("Playlists and multi-video URLs are not supported.")
    if info.get("is_live"):
        raise ValueError("Live streams are not downloadable. Use a completed on-demand source.")
    if info.get("has_drm") or any(item.get("has_drm") for item in info.get("formats") or []):
        raise ValueError("DRM-protected media is not supported.")
    formats = [
        normalized
        for item in info.get("formats") or []
        if (normalized := normalize_format(item)) is not None
    ]
    formats.sort(
        key=lambda item: (
            0 if item["hasVideo"] else 1,
            -(item["height"] or 0),
            -(item["fps"] or 0),
            -(item["bitrateKbps"] or 0),
            item["extension"],
        )
    )
    available_heights = sorted(
        {item["height"] for item in formats if item["height"]}, reverse=True
    )
    presets = [
        {
            "id": "preset:best",
            "label": "Best available",
            "description": "Highest quality video with the best compatible audio",
        },
        *[
            {
                "id": f"preset:{height}",
                "label": f"Up to {height}p",
                "description": "Best video and audio at or below this resolution",
            }
            for height in PRESET_HEIGHTS
            if any(value >= height for value in available_heights)
        ],
        {
            "id": "preset:audio",
            "label": "Audio only",
            "description": "Best available audio stream",
        },
    ]
    return {
        "platform": (
            "HLS / DASH stream"
            if operation == "stream-download"
            else operation.removesuffix("-download").replace("x", "X").title()
        ),
        "id": str(info.get("id") or ""),
        "title": str(info.get("title") or "Untitled media"),
        "duration": int(info["duration"]) if _number(info.get("duration")) else None,
        "thumbnail": info.get("thumbnail"),
        "uploader": info.get("uploader") or info.get("channel"),
        "live": bool(info.get("is_live")),
        "formats": formats,
        "presets": presets,
        "outputFormats": {
            "video": list(VIDEO_OUTPUTS),
            "audio": list(AUDIO_OUTPUTS),
        },
        "formatCount": len(formats),
        "rightsNotice": "Download only media you own, created, or have explicit permission to save.",
    }


def _format_selector(format_id: str, output_format: str) -> str:
    if output_format in AUDIO_OUTPUTS:
        return "bestaudio/best" if format_id.startswith("preset:") else format_id
    if not format_id.startswith("preset:"):
        return format_id
    preset = format_id.removeprefix("preset:")
    if preset == "audio":
        return "bestaudio/best"
    height = int(preset) if preset.isdigit() else None
    limit = f"[height<={height}]" if height else ""
    if output_format == "mp4":
        return (
            f"bestvideo{limit}[ext=mp4]+bestaudio[ext=m4a]/"
            f"best{limit}[ext=mp4]/bestvideo{limit}+bestaudio/best{limit}"
        )
    if output_format == "webm":
        return (
            f"bestvideo{limit}[ext=webm]+bestaudio[ext=webm]/"
            f"best{limit}[ext=webm]/bestvideo{limit}+bestaudio/best{limit}"
        )
    return f"bestvideo{limit}+bestaudio/best{limit}"


def _download_options(
    job: JobRecord,
    store: JobStore,
    format_id: str,
    output_format: str,
) -> dict[str, Any]:
    def progress_hook(payload: dict[str, Any]) -> None:
        if job.cancel_event.is_set():
            raise RuntimeError("Download cancelled.")
        status = payload.get("status")
        if status == "downloading":
            downloaded = _number(payload.get("downloaded_bytes")) or 0
            total = (
                _number(payload.get("total_bytes"))
                or _number(payload.get("total_bytes_estimate"))
                or 0
            )
            fraction = (downloaded / total) if total else 0
            store.update(
                job,
                stage="Downloading media",
                progress=8 + fraction * 72,
                message="Receiving the selected source streams.",
            )
        elif status == "finished":
            store.update(
                job,
                stage="Packaging download",
                progress=84,
                message="FFmpeg is merging or converting the selected streams.",
            )

    def postprocessor_hook(payload: dict[str, Any]) -> None:
        if job.cancel_event.is_set():
            raise RuntimeError("Download cancelled.")
        if payload.get("status") == "started":
            store.update(
                job,
                stage="Converting format",
                progress=88,
                message="Preparing the requested output container.",
            )

    options = _base_options()
    options.update(
        {
            "skip_download": False,
            "format": _format_selector(format_id, output_format),
            "outtmpl": str(job.directory / "download.%(ext)s"),
            "restrictfilenames": True,
            "windowsfilenames": True,
            "overwrites": True,
            "continuedl": True,
            "concurrent_fragment_downloads": 4,
            "progress_hooks": [progress_hook],
            "postprocessor_hooks": [postprocessor_hook],
            "writethumbnail": False,
            "writeinfojson": False,
            "writesubtitles": False,
        }
    )
    if output_format in AUDIO_OUTPUTS:
        options["postprocessors"] = [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": output_format,
                "preferredquality": "0" if output_format in {"wav", "flac"} else "192",
            }
        ]
    elif output_format != "original":
        options["merge_output_format"] = output_format
        options["postprocessors"] = [
            {"key": "FFmpegVideoRemuxer", "preferedformat": output_format}
        ]
    return options


def download_media(
    job: JobRecord,
    store: JobStore,
    operation: str,
    url: str,
    rights_confirmed: bool,
    format_id: str,
    output_format: str,
    max_bytes: int,
) -> None:
    if not rights_confirmed:
        raise ValueError("Confirm that you own this media or have permission to save it.")
    safe_url = validate_remote_media_url(operation, url)
    format_id = validate_format_id(format_id)
    output_format = safe_extension(output_format)
    if output_format not in OUTPUT_FORMATS:
        raise ValueError("Choose one of the supported video or audio output formats.")
    store.update(
        job,
        stage="Inspecting formats",
        progress=5,
        message="yt-dlp is validating the URL and selected format.",
    )
    yt_dlp = _yt_dlp()
    with yt_dlp.YoutubeDL(_base_options()) as inspector:
        preflight = inspector.extract_info(safe_url, download=False)
    if preflight.get("_type") in {"playlist", "multi_video"} or preflight.get("entries"):
        raise ValueError("Playlists and multi-video URLs are not supported.")
    if preflight.get("is_live"):
        raise ValueError("Live streams are not downloadable. Use a completed on-demand source.")
    if preflight.get("has_drm") or any(item.get("has_drm") for item in preflight.get("formats") or []):
        raise ValueError("DRM-protected media is not supported.")
    predicted_sizes = [
        _number(item.get("filesize")) or _number(item.get("filesize_approx")) or 0
        for item in preflight.get("formats") or []
        if str(item.get("format_id") or "") == format_id
    ]
    if predicted_sizes and max(predicted_sizes) > max_bytes:
        raise ValueError("The selected source format exceeds this server's size limit.")
    options = _download_options(job, store, format_id, output_format)
    with yt_dlp.YoutubeDL(options) as downloader:
        info = downloader.extract_info(safe_url, download=True)
    if job.cancel_event.is_set():
        return
    candidates = [
        path
        for path in job.directory.glob("download.*")
        if path.is_file()
        and not path.name.endswith((".part", ".ytdl", ".json"))
    ]
    if not candidates:
        raise RuntimeError("The selected format did not produce a downloadable file.")
    result_path = max(candidates, key=lambda path: path.stat().st_mtime)
    size = result_path.stat().st_size
    if size <= 0:
        raise RuntimeError("The remote source returned an empty file.")
    if size > max_bytes:
        result_path.unlink(missing_ok=True)
        raise ValueError("The downloaded file exceeds this server's configured size limit.")
    extension = result_path.suffix.lower().lstrip(".") or output_format
    source_title = safe_filename(str(info.get("title") or "media"), "media")
    result_name = f"{source_title}.{extension}"
    mime = mimetypes.guess_type(result_name)[0] or "application/octet-stream"
    store.update(
        job,
        status="ready",
        stage="Ready to download",
        progress=100,
        message="The selected media format is ready.",
        result_path=result_path,
        result_name=result_name,
        result_mime=mime,
        metadata={
            "title": str(info.get("title") or "Media"),
            "platform": operation.removesuffix("-download"),
            "formatId": format_id,
            "outputFormat": extension,
            "size": size,
            "thumbnail": info.get("thumbnail"),
        },
    )
