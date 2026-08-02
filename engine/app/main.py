from __future__ import annotations

import asyncio
import json
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from .config import settings
from .jobs import JobRecord, JobStore, TERMINAL_STATES, public_processing_error, run_guarded
from .media import AUDIO_OUTPUTS, OUTPUT_FORMATS, download_media, inspect_media
from .operations import FILE_ENGINE_OPERATIONS, capabilities, render_webpage_pdf, run_file_operation
from .security import REMOTE_IMPORT_OPERATIONS, safe_filename


store = JobStore(settings)


class MediaInspectRequest(BaseModel):
    operation: str
    url: str = Field(min_length=8, max_length=2048)
    rightsConfirmed: bool = False


class MediaDownloadRequest(MediaInspectRequest):
    formatId: str = Field(default="preset:best", min_length=1, max_length=120)
    outputFormat: str = Field(default="mp4", min_length=2, max_length=12)


class WebpagePdfRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2048)
    options: dict[str, Any] = Field(default_factory=dict)


class SlidingWindowLimiter:
    def __init__(self, limit: int = 120, window_seconds: int = 60):
        self.limit = limit
        self.window_seconds = window_seconds
        self._hits: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            recent = [value for value in self._hits.get(key, []) if value >= cutoff]
            if len(recent) >= self.limit:
                self._hits[key] = recent
                return False
            recent.append(now)
            self._hits[key] = recent
            return True


limiter = SlidingWindowLimiter()


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.job_root.mkdir(parents=True, exist_ok=True)
    yield
    for job_id in list(store._jobs):  # Graceful development shutdown cleanup.
        job = store.get(job_id)
        if job:
            store.cancel(job)


app = FastAPI(
    title="Nextgen DLM Engine Gateway",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
    expose_headers=["Content-Disposition", "Content-Length"],
    max_age=3600,
)


@app.middleware("http")
async def request_guard(request: Request, call_next):
    store.cleanup_expired()
    client = request.client.host if request.client else "unknown"
    if not limiter.allow(client):
        return JSONResponse(
            {"error": "Too many requests. Please wait a moment and try again."},
            status_code=429,
            headers={"Retry-After": "60"},
        )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


def _start(job: JobRecord, runner) -> None:
    thread = threading.Thread(
        target=run_guarded,
        args=(store, job, runner),
        name=f"engine-{job.operation}-{job.id[:8]}",
        daemon=True,
    )
    thread.start()


def _require_job(job_id: str) -> JobRecord:
    job = store.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="This processing job was not found or has expired.")
    return job


@app.get("/health")
def health():
    return {
        "ok": True,
        "service": "nextgen-engine",
        "capabilities": capabilities(settings),
        "privacy": "Inputs and results use per-job temporary directories and expire automatically.",
    }


@app.get("/v1/capabilities")
def list_capabilities():
    return capabilities(settings)


@app.post("/v1/media/formats")
async def media_formats(payload: MediaInspectRequest):
    if payload.operation not in REMOTE_IMPORT_OPERATIONS:
        raise HTTPException(status_code=400, detail="This media platform is not enabled.")
    try:
        result = await asyncio.to_thread(
            inspect_media,
            payload.operation,
            payload.url,
            payload.rightsConfirmed,
        )
        return {"ok": True, **result}
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except Exception as error:
        raise HTTPException(status_code=502, detail=public_processing_error(error)) from error


@app.post("/v1/media/download", status_code=202)
def create_media_download(payload: MediaDownloadRequest):
    if payload.operation not in REMOTE_IMPORT_OPERATIONS:
        raise HTTPException(status_code=400, detail="This media platform is not enabled.")
    if payload.outputFormat.lower() not in OUTPUT_FORMATS:
        raise HTTPException(status_code=400, detail="Unsupported media output format.")
    job = store.create(payload.operation)
    _start(
        job,
        lambda: download_media(
            job,
            store,
            payload.operation,
            payload.url,
            payload.rightsConfirmed,
            payload.formatId,
            payload.outputFormat.lower(),
            settings.max_remote_bytes,
        ),
    )
    return {"ok": True, "job": job.public()}


async def _save_upload(job: JobRecord, upload: UploadFile, index: int) -> Path:
    original = safe_filename(upload.filename or f"input-{index}", f"input-{index}")
    destination = job.directory / f"input-{index}-{original}"
    total = 0
    with destination.open("wb") as stream:
        while chunk := await upload.read(1024 * 1024):
            total += len(chunk)
            if total > settings.max_upload_bytes:
                stream.close()
                destination.unlink(missing_ok=True)
                raise HTTPException(
                    status_code=413,
                    detail=f"Each uploaded file must be {settings.max_upload_bytes // 1024 // 1024} MB or smaller.",
                )
            stream.write(chunk)
    await upload.close()
    if total == 0:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="Empty files are not supported.")
    return destination


@app.post("/v1/jobs", status_code=202)
async def create_file_job(
    operation: str = Form(...),
    options: str = Form("{}"),
    files: list[UploadFile] = File(...),
):
    if operation not in FILE_ENGINE_OPERATIONS:
        raise HTTPException(status_code=400, detail="This operation has no server engine adapter.")
    if not 1 <= len(files) <= 20:
        raise HTTPException(status_code=400, detail="Upload between 1 and 20 files.")
    try:
        parsed_options = json.loads(options)
        if not isinstance(parsed_options, dict):
            raise ValueError
    except (json.JSONDecodeError, ValueError) as error:
        raise HTTPException(status_code=400, detail="Processing options must be a JSON object.") from error
    job = store.create(operation)
    try:
        saved = [await _save_upload(job, upload, index) for index, upload in enumerate(files, start=1)]
        if sum(path.stat().st_size for path in saved) > settings.max_upload_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"The complete upload must be {settings.max_upload_bytes // 1024 // 1024} MB or smaller.",
            )
    except Exception:
        store.remove(job)
        raise
    _start(
        job,
        lambda: run_file_operation(
            job, store, operation, saved, parsed_options, settings
        ),
    )
    return {"ok": True, "job": job.public()}


@app.post("/v1/webpage/pdf", status_code=202)
def create_webpage_pdf(payload: WebpagePdfRequest):
    job = store.create("webpage-to-pdf")
    _start(
        job,
        lambda: render_webpage_pdf(
            job, store, payload.url, payload.options, settings
        ),
    )
    return {"ok": True, "job": job.public()}


@app.get("/v1/jobs/{job_id}")
def job_status(job_id: str):
    return {"ok": True, "job": _require_job(job_id).public()}


@app.get("/v1/jobs/{job_id}/events")
async def job_events(job_id: str):
    job = _require_job(job_id)

    async def events():
        last = ""
        while True:
            current = json.dumps(job.public(), separators=(",", ":"))
            if current != last:
                yield f"event: progress\ndata: {current}\n\n"
                last = current
            if job.status in TERMINAL_STATES:
                break
            await asyncio.sleep(0.6)

    return StreamingResponse(events(), media_type="text/event-stream")


@app.get("/v1/jobs/{job_id}/result")
def job_result(job_id: str):
    job = _require_job(job_id)
    if job.status != "ready" or not job.result_path or not job.result_path.exists():
        raise HTTPException(status_code=409, detail="This result is not ready for download.")
    return FileResponse(
        job.result_path,
        media_type=job.result_mime,
        filename=job.result_name or job.result_path.name,
    )


@app.delete("/v1/jobs/{job_id}")
def cancel_job(job_id: str):
    job = _require_job(job_id)
    if job.status in TERMINAL_STATES:
        store.remove(job)
        return {"ok": True, "deleted": True}
    store.cancel(job)
    return {"ok": True, "cancelled": True}
