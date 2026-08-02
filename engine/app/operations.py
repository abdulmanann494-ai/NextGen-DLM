from __future__ import annotations

import json
import mimetypes
import os
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any, Iterable

import httpx

from .config import Settings
from .catalog import ENGINE_ROUTE_CATALOG
from .jobs import JobRecord, JobStore
from .security import safe_filename, validate_public_url


DOCUMENT_OPERATIONS = frozenset(
    {
        "pdf-optimize",
        "pdf-to-word",
        "pdf-to-csv",
        "document-to-pdf",
        "protect-pdf",
        "unlock-pdf",
        "pdf-to-text",
        "merge-text-docs",
    }
)
MEDIA_OPERATIONS = frozenset(
    {
        "video-compress",
        "video-convert",
        "video-trim",
        "video-to-gif",
        "media-to-audio",
        "video-mute",
        "video-speed",
        "audio-compress",
        "audio-convert",
        "audio-trim",
        "audio-speed",
        "audio-volume",
        "audio-reverse",
        "audio-fade",
        "audio-ringtone",
    }
)
IMAGE_OPERATIONS = frozenset(
    {"image-convert-jpg", "image-to-text", "upscale-image"}
)
FILE_ENGINE_OPERATIONS = frozenset(
    {*DOCUMENT_OPERATIONS, *MEDIA_OPERATIONS, *IMAGE_OPERATIONS}
)


def _float(options: dict[str, Any], name: str, default: float, low: float, high: float) -> float:
    try:
        value = float(options.get(name, default))
    except (TypeError, ValueError):
        value = default
    return min(high, max(low, value))


def _int(options: dict[str, Any], name: str, default: int, low: int, high: int) -> int:
    return round(_float(options, name, default, low, high))


def _bool(options: dict[str, Any], name: str, default: bool = False) -> bool:
    value = options.get(name, default)
    return value if isinstance(value, bool) else default


def _text(options: dict[str, Any], name: str, default: str, allowed: Iterable[str] | None = None) -> str:
    value = str(options.get(name, default)).strip().lower()
    if allowed and value not in set(allowed):
        return default
    return value


def _available(binary: str) -> bool:
    return shutil.which(binary) is not None


def _header(path: Path, length: int = 32) -> bytes:
    with path.open("rb") as stream:
        return stream.read(length)


def _looks_like_image(path: Path) -> bool:
    header = _header(path)
    return (
        header.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n", b"GIF8", b"II*\x00", b"MM\x00*"))
        or (len(header) >= 12 and header[8:12] == b"WEBP")
        or (b"ftyp" in header and any(kind in header for kind in (b"heic", b"heix", b"hevc", b"mif1", b"msf1")))
    )


def validate_file_signatures(operation: str, inputs: list[Path]) -> None:
    if operation in {
        "pdf-optimize",
        "pdf-to-word",
        "pdf-to-csv",
        "protect-pdf",
        "unlock-pdf",
        "pdf-to-text",
    }:
        if any(not _header(path, 8).startswith(b"%PDF-") for path in inputs):
            raise ValueError("The uploaded file is not a valid PDF signature.")
    if operation == "document-to-pdf":
        source = inputs[0]
        extension = source.suffix.lower()
        if extension not in {".docx", ".pptx", ".txt", ".md"}:
            raise ValueError("Upload a DOCX, PPTX, Markdown, or text document.")
        if extension in {".docx", ".pptx"} and not _header(source, 4).startswith(b"PK\x03\x04"):
            raise ValueError("The Office file is not a valid OOXML document.")
    if operation == "merge-text-docs":
        if any(path.suffix.lower() != ".docx" or not _header(path, 4).startswith(b"PK\x03\x04") for path in inputs):
            raise ValueError("The server merge engine accepts valid DOCX files only.")
    if operation in IMAGE_OPERATIONS and not _looks_like_image(inputs[0]):
        raise ValueError("The uploaded file is not a supported image signature.")
    if operation in MEDIA_OPERATIONS and _available("ffprobe"):
        probe = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=format_name", "-of", "default=nw=1", str(inputs[0])],
            capture_output=True,
            timeout=30,
            check=False,
        )
        if probe.returncode != 0:
            raise ValueError("FFprobe could not recognize the uploaded media file.")


def capabilities(config: Settings) -> dict[str, Any]:
    return {
        "ytDlp": _available("yt-dlp") or _python_module("yt_dlp"),
        "ffmpeg": _available("ffmpeg") and _available("ffprobe"),
        "qpdf": _available("qpdf"),
        "ocr": _available("ocrmypdf") and _available("tesseract"),
        "libvips": _available("vips"),
        "tesseract": _available("tesseract"),
        "pdf2docx": _python_module("pdf2docx"),
        "camelot": _python_module("camelot"),
        "docxcompose": _python_module("docxcompose"),
        "gotenberg": bool(config.gotenberg_url),
        "realEsrgan": bool(config.real_esrgan_command),
        "operations": sorted(FILE_ENGINE_OPERATIONS),
        "routeCatalog": ENGINE_ROUTE_CATALOG,
    }


def _python_module(name: str) -> bool:
    try:
        __import__(name)
        return True
    except ImportError:
        return False


def _run_command(
    job: JobRecord,
    store: JobStore,
    command: list[str],
    *,
    timeout: int = 900,
    env: dict[str, str] | None = None,
) -> None:
    process = subprocess.Popen(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )
    started = time.monotonic()
    while process.poll() is None:
        if job.cancel_event.wait(0.25):
            process.terminate()
            try:
                process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                process.kill()
            raise RuntimeError("Processing cancelled.")
        if time.monotonic() - started > timeout:
            process.kill()
            raise RuntimeError("The engine exceeded its processing time limit.")
    stdout, stderr = process.communicate()
    if process.returncode != 0:
        detail = (stderr or stdout).strip().splitlines()[-1:] or ["Unknown engine error"]
        raise RuntimeError(f"The open-source engine failed: {detail[0][:400]}")


def _probe_duration(path: Path) -> float:
    if not _available("ffprobe"):
        return 0
    completed = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        capture_output=True,
        text=True,
        timeout=20,
        check=False,
    )
    try:
        return max(0.0, float(completed.stdout.strip()))
    except ValueError:
        return 0


def _atempo_chain(speed: float) -> str:
    values: list[float] = []
    remaining = speed
    while remaining > 2:
        values.append(2)
        remaining /= 2
    while remaining < 0.5:
        values.append(0.5)
        remaining /= 0.5
    values.append(remaining)
    return ",".join(f"atempo={value:.5g}" for value in values)


def build_ffmpeg_command(
    operation: str,
    source: Path,
    output: Path,
    options: dict[str, Any],
) -> list[str]:
    start = _float(options, "trimStartSeconds", 0, 0, 86_400)
    duration = _float(options, "trimSeconds", 10, 0.1, 86_400)
    speed = _float(options, "speed", 1.25, 0.25, 4)
    height = _int(options, "videoHeight", 720, 144, 4320)
    fps = _int(options, "videoFps", 30, 10, 120)
    bitrate = _int(options, "videoBitrateKbps", 900, 96, 100_000)
    audio_bitrate = _int(options, "bitrate", 128, 32, 512)
    volume = _float(options, "volume", 1.5, 0, 8)
    base = ["ffmpeg", "-hide_banner", "-y", "-nostdin"]
    if operation in {"video-trim", "audio-trim", "audio-ringtone"}:
        base.extend(["-ss", f"{start:.3f}", "-t", f"{duration:.3f}"])
    base.extend(["-i", str(source)])

    if operation in {"video-compress"}:
        base.extend(
            [
                "-vf",
                f"scale=-2:'min({height},ih)',fps={fps}",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-b:v",
                f"{bitrate}k",
                "-maxrate",
                f"{round(bitrate * 1.35)}k",
                "-bufsize",
                f"{bitrate * 2}k",
                "-c:a",
                "aac",
                "-b:a",
                f"{audio_bitrate}k",
                "-movflags",
                "+faststart",
            ]
        )
    elif operation == "video-convert":
        base.extend(["-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-movflags", "+faststart"])
    elif operation == "video-trim":
        base.extend(["-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-movflags", "+faststart"])
    elif operation == "video-to-gif":
        gif_fps = _int(options, "gifFps", 10, 4, 30)
        gif_width = _int(options, "gifWidth", 480, 160, 1600)
        base.extend(
            [
                "-t",
                f"{duration:.3f}",
                "-filter_complex",
                f"fps={gif_fps},scale={gif_width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256[p];[s1][p]paletteuse=dither=sierra2_4a",
                "-loop",
                "0",
            ]
        )
    elif operation == "media-to-audio":
        base.extend(["-vn", "-c:a", "libmp3lame", "-b:a", f"{audio_bitrate}k"])
    elif operation == "video-mute":
        base.extend(["-map", "0:v:0", "-c:v", "copy", "-an", "-movflags", "+faststart"])
    elif operation == "video-speed":
        base.extend(
            [
                "-filter_complex",
                f"[0:v]setpts=PTS/{speed:.5g}[v];[0:a]{_atempo_chain(speed)}[a]",
                "-map",
                "[v]",
                "-map",
                "[a]",
                "-c:v",
                "libx264",
                "-crf",
                "20",
                "-c:a",
                "aac",
            ]
        )
    elif operation == "audio-compress":
        base.extend(["-vn", "-c:a", "libmp3lame", "-b:a", f"{audio_bitrate}k"])
    elif operation == "audio-convert":
        base.extend(["-vn", "-c:a", "libmp3lame", "-b:a", f"{audio_bitrate}k"])
    elif operation == "audio-trim":
        base.extend(["-vn", "-c:a", "libmp3lame", "-b:a", f"{audio_bitrate}k"])
    elif operation == "audio-speed":
        base.extend(["-vn", "-filter:a", _atempo_chain(speed), "-c:a", "libmp3lame", "-b:a", f"{audio_bitrate}k"])
    elif operation == "audio-volume":
        base.extend(["-vn", "-filter:a", f"volume={volume:.5g}", "-c:a", "libmp3lame", "-b:a", f"{audio_bitrate}k"])
    elif operation == "audio-reverse":
        base.extend(["-vn", "-filter:a", "areverse", "-c:a", "libmp3lame", "-b:a", f"{audio_bitrate}k"])
    elif operation == "audio-fade":
        fade_in = _float(options, "audioFadeIn", 1.5, 0, 30)
        fade_out = _float(options, "audioFadeOut", 2, 0, 30)
        source_duration = _probe_duration(source)
        fade_out_start = max(fade_in, source_duration - fade_out) if source_duration else 28
        base.extend(
            [
                "-vn",
                "-filter:a",
                f"afade=t=in:st=0:d={fade_in:.3f},afade=t=out:st={fade_out_start:.3f}:d={fade_out:.3f}",
                "-c:a",
                "libmp3lame",
                "-b:a",
                f"{audio_bitrate}k",
            ]
        )
    elif operation == "audio-ringtone":
        base.extend(["-vn", "-c:a", "aac", "-b:a", "192k"])
    else:
        raise ValueError("This FFmpeg operation is not supported.")
    base.append(str(output))
    return base


def _ffmpeg_output(operation: str, source: Path, options: dict[str, Any]) -> tuple[str, str]:
    if operation == "video-to-gif":
        return "result.gif", "image/gif"
    if operation in {"media-to-audio", "audio-compress", "audio-convert", "audio-trim", "audio-speed", "audio-volume", "audio-reverse", "audio-fade"}:
        return "result.mp3", "audio/mpeg"
    if operation == "audio-ringtone":
        return "result.m4a", "audio/mp4"
    return "result.mp4", "video/mp4"


def _convert_office(job: JobRecord, source: Path, config: Settings) -> Path:
    endpoint = f"{config.gotenberg_url}/forms/libreoffice/convert"
    with source.open("rb") as stream:
        response = httpx.post(
            endpoint,
            files={"files": (source.name, stream, "application/octet-stream")},
            data={"pdfa": "PDF/A-2b", "metadata": '{"Producer":"Nextgen DLM"}'},
            timeout=300,
        )
    if not response.is_success:
        raise RuntimeError(f"Gotenberg rejected the Office document ({response.status_code}).")
    output = job.directory / "result.pdf"
    output.write_bytes(response.content)
    return output


def _pdf_to_word(source: Path, output: Path) -> None:
    try:
        from pdf2docx import Converter  # type: ignore
    except ImportError as error:
        raise RuntimeError("The pdf2docx adapter is not installed.") from error
    converter = Converter(str(source))
    try:
        converter.convert(str(output), start=0, end=None)
    finally:
        converter.close()


def _pdf_to_excel(source: Path, output: Path) -> int:
    try:
        import camelot  # type: ignore
        import pandas as pd  # type: ignore
    except ImportError as error:
        raise RuntimeError("The Camelot spreadsheet adapter is not installed.") from error
    tables = camelot.read_pdf(str(source), pages="all", flavor="stream")
    if not tables:
        raise RuntimeError("No table-like rows were detected in this PDF.")
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        for index, table in enumerate(tables[:100], start=1):
            table.df.to_excel(writer, sheet_name=f"Table {index}", index=False, header=False)
    return len(tables)


def _merge_word(inputs: list[Path], output: Path) -> None:
    try:
        from docx import Document  # type: ignore
        from docxcompose.composer import Composer  # type: ignore
    except ImportError as error:
        raise RuntimeError("The DOCX merge adapter is not installed.") from error
    if any(path.suffix.lower() != ".docx" for path in inputs):
        raise ValueError("The server merge engine currently accepts DOCX files only.")
    master = Document(str(inputs[0]))
    composer = Composer(master)
    for path in inputs[1:]:
        composer.append(Document(str(path)))
    composer.save(str(output))


def _set_ready(job: JobRecord, store: JobStore, output: Path, file_name: str, mime: str, metadata: dict[str, Any] | None = None) -> None:
    if not output.exists() or output.stat().st_size <= 0:
        raise RuntimeError("The engine did not produce a valid output file.")
    store.update(
        job,
        status="ready",
        stage="Ready to download",
        progress=100,
        message="The open-source engine finished successfully.",
        result_path=output,
        result_name=safe_filename(file_name, "result"),
        result_mime=mime,
        metadata=metadata or {},
    )


def run_file_operation(
    job: JobRecord,
    store: JobStore,
    operation: str,
    inputs: list[Path],
    options: dict[str, Any],
    config: Settings,
) -> None:
    if operation not in FILE_ENGINE_OPERATIONS:
        raise ValueError("This file operation has no registered engine adapter.")
    if not inputs:
        raise ValueError("At least one input file is required.")
    source = inputs[0]
    store.update(job, stage="Validating input", progress=6, message="Checking the file signature and processing limits.")
    validate_file_signatures(operation, inputs)

    if operation in MEDIA_OPERATIONS:
        if not _available("ffmpeg"):
            raise RuntimeError("FFmpeg is not installed on this worker.")
        name, mime = _ffmpeg_output(operation, source, options)
        output = job.directory / name
        store.update(job, stage="Processing media", progress=14, message="FFmpeg is creating the requested media file.")
        _run_command(job, store, build_ffmpeg_command(operation, source, output, options))
        _set_ready(job, store, output, name, mime)
        return

    if operation == "pdf-optimize":
        if not _available("qpdf"):
            raise RuntimeError("qpdf is not installed on this worker.")
        output = job.directory / "compressed.pdf"
        _run_command(job, store, ["qpdf", "--object-streams=generate", "--stream-data=compress", "--recompress-flate", str(source), str(output)])
        if output.stat().st_size >= source.stat().st_size:
            shutil.copy2(source, output)
        _set_ready(job, store, output, "compressed.pdf", "application/pdf")
        return
    if operation == "protect-pdf":
        password = str(options.get("note") or "")
        if len(password) < 8:
            raise ValueError("Use a password containing at least 8 characters.")
        output = job.directory / "protected.pdf"
        owner = os.urandom(24).hex()
        command = ["qpdf", "--encrypt", password, owner, "256"]
        command.extend(["--print=full" if _bool(options, "pdfAllowPrint", True) else "--print=none"])
        command.extend(["--extract=y" if _bool(options, "pdfAllowCopy") else "--extract=n"])
        command.extend(["--modify=all" if _bool(options, "pdfAllowEdit") else "--modify=none", "--", str(source), str(output)])
        _run_command(job, store, command)
        _set_ready(job, store, output, "protected.pdf", "application/pdf")
        return
    if operation == "unlock-pdf":
        password = str(options.get("note") or "")
        if not password:
            raise ValueError("Enter the current PDF password.")
        output = job.directory / "unlocked.pdf"
        _run_command(job, store, ["qpdf", f"--password={password}", "--decrypt", str(source), str(output)])
        _set_ready(job, store, output, "unlocked.pdf", "application/pdf")
        return
    if operation == "pdf-to-text":
        if not _available("ocrmypdf"):
            raise RuntimeError("OCRmyPDF is not installed on this worker.")
        output = job.directory / "searchable.pdf"
        text_output = job.directory / "extracted.txt"
        language = _text(options, "ocrLanguage", "eng")
        command = ["ocrmypdf", "--output-type", "pdf", "--deskew", "--rotate-pages", "--sidecar", str(text_output), "-l", language]
        if _bool(options, "pdfOcrForce"):
            command.append("--force-ocr")
        else:
            command.append("--skip-text")
        command.extend([str(source), str(output)])
        _run_command(job, store, command, timeout=1800)
        _set_ready(job, store, output, "searchable.pdf", "application/pdf", {"sidecarText": text_output.read_text("utf-8", errors="replace")[:200_000] if text_output.exists() else ""})
        return
    if operation == "pdf-to-word":
        output = job.directory / "converted.docx"
        store.update(job, stage="Reconstructing Word layout", progress=18, message="pdf2docx is rebuilding editable paragraphs, tables, and images.")
        _pdf_to_word(source, output)
        _set_ready(job, store, output, "converted.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
        return
    if operation == "pdf-to-csv":
        output = job.directory / "tables.xlsx"
        store.update(job, stage="Detecting tables", progress=18, message="Camelot is detecting rows and columns across the PDF.")
        count = _pdf_to_excel(source, output)
        _set_ready(job, store, output, "tables.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", {"tables": count})
        return
    if operation == "document-to-pdf":
        store.update(job, stage="Rendering Office document", progress=18, message="LibreOffice is preserving the source page or slide layout.")
        output = _convert_office(job, source, config)
        _set_ready(job, store, output, f"{source.stem}.pdf", "application/pdf")
        return
    if operation == "merge-text-docs":
        output = job.directory / "merged.docx"
        _merge_word(inputs, output)
        _set_ready(job, store, output, "merged.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
        return
    if operation == "image-convert-jpg":
        if source.suffix.lower() not in {".heic", ".heif"}:
            raise ValueError("The server HEIC fallback accepts HEIC or HEIF files only.")
        output = job.directory / "converted.jpg"
        _run_command(job, store, ["vips", "jpegsave", str(source), str(output), f"--Q={_int(options, 'quality', 85, 40, 100)}", "--strip"])
        _set_ready(job, store, output, "converted.jpg", "image/jpeg")
        return
    if operation == "image-to-text":
        output = job.directory / "recognized.txt"
        language = _text(options, "ocrLanguage", "eng")
        _run_command(job, store, ["tesseract", str(source), str(output.with_suffix("")), "-l", language, "--psm", "3"])
        _set_ready(job, store, output, "recognized.txt", "text/plain")
        return
    if operation == "upscale-image":
        if not config.real_esrgan_command:
            raise RuntimeError("Real-ESRGAN is not enabled on this worker.")
        output = job.directory / "upscaled.png"
        factor = _int(options, "upscaleFactor", 2, 2, 4)
        command = config.real_esrgan_command.split() + ["-i", str(source), "-o", str(output), "-s", str(factor)]
        _run_command(job, store, command, timeout=1800)
        _set_ready(job, store, output, "upscaled.png", "image/png")
        return
    raise ValueError("This engine operation is not implemented.")


def render_webpage_pdf(
    job: JobRecord,
    store: JobStore,
    url: str,
    options: dict[str, Any],
    config: Settings,
) -> None:
    safe_url = validate_public_url(url)
    store.update(job, stage="Loading webpage", progress=12, message="Chromium is loading the public page in an isolated container.")
    endpoint = f"{config.gotenberg_url}/forms/chromium/convert/url"
    orientation = _text(options, "orientation", "portrait", {"portrait", "landscape"})
    data = {
        "url": safe_url,
        "printBackground": "true" if _bool(options, "printBackground", True) else "false",
        "landscape": "true" if orientation == "landscape" else "false",
        "paperWidth": "8.27",
        "paperHeight": "11.69",
        "marginTop": "0.39",
        "marginBottom": "0.39",
        "marginLeft": "0.39",
        "marginRight": "0.39",
    }
    response = httpx.post(endpoint, data=data, timeout=180)
    if not response.is_success:
        raise RuntimeError(f"Chromium could not print this webpage ({response.status_code}).")
    output = job.directory / "webpage.pdf"
    output.write_bytes(response.content)
    _set_ready(job, store, output, "webpage.pdf", "application/pdf", {"sourceUrl": safe_url})
