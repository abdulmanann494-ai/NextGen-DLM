from __future__ import annotations

import shutil
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .config import Settings


TERMINAL_STATES = frozenset({"ready", "error", "cancelled"})


def public_processing_error(error: Exception) -> str:
    """Return a visitor-safe processing error without extractor instructions."""
    detail = str(error or "").lower()
    if any(marker in detail for marker in ("cookie", "not a bot", "sign in to confirm", "login", "authentication")):
        return "This public source is not available to the downloader right now. Try another public URL later."
    if "drm" in detail:
        return "This source is protected and cannot be downloaded by this tool."
    return str(error) or "The engine could not complete this job."


@dataclass
class JobRecord:
    id: str
    operation: str
    directory: Path
    status: str = "queued"
    stage: str = "Queued"
    progress: float = 0.0
    message: str = "Waiting for an engine slot"
    error: str | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    result_path: Path | None = None
    result_name: str | None = None
    result_mime: str = "application/octet-stream"
    metadata: dict[str, Any] = field(default_factory=dict)
    cancel_event: threading.Event = field(default_factory=threading.Event, repr=False)

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "operation": self.operation,
            "status": self.status,
            "stage": self.stage,
            "progress": round(max(0.0, min(100.0, self.progress)), 1),
            "message": self.message,
            "error": self.error,
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
            "result": (
                {
                    "fileName": self.result_name,
                    "mimeType": self.result_mime,
                    "size": self.result_path.stat().st_size
                    if self.result_path and self.result_path.exists()
                    else 0,
                    "downloadUrl": f"/v1/jobs/{self.id}/result",
                }
                if self.status == "ready" and self.result_path
                else None
            ),
            "metadata": self.metadata,
        }


class JobStore:
    def __init__(self, config: Settings):
        self.config = config
        self.config.job_root.mkdir(parents=True, exist_ok=True)
        self._jobs: dict[str, JobRecord] = {}
        self._lock = threading.RLock()
        self.slots = threading.BoundedSemaphore(config.max_concurrent_jobs)

    def create(self, operation: str) -> JobRecord:
        job_id = uuid.uuid4().hex
        directory = self.config.job_root / job_id
        directory.mkdir(parents=True, exist_ok=False)
        job = JobRecord(id=job_id, operation=operation, directory=directory)
        with self._lock:
            self._jobs[job_id] = job
        return job

    def get(self, job_id: str) -> JobRecord | None:
        with self._lock:
            return self._jobs.get(job_id)

    def update(self, job: JobRecord, **changes: Any) -> None:
        with self._lock:
            for name, value in changes.items():
                setattr(job, name, value)
            job.updated_at = time.time()

    def cancel(self, job: JobRecord) -> None:
        job.cancel_event.set()
        if job.status not in TERMINAL_STATES:
            self.update(
                job,
                status="cancelled",
                stage="Cancelled",
                message="The job was cancelled and its temporary files are being removed.",
            )

    def remove(self, job: JobRecord) -> None:
        job.cancel_event.set()
        with self._lock:
            self._jobs.pop(job.id, None)
        shutil.rmtree(job.directory, ignore_errors=True)

    def cleanup_expired(self) -> int:
        cutoff = time.time() - self.config.job_ttl_seconds
        with self._lock:
            expired = [
                job
                for job in self._jobs.values()
                if job.updated_at < cutoff and job.status in TERMINAL_STATES
            ]
        for job in expired:
            self.remove(job)
        return len(expired)


def run_guarded(store: JobStore, job: JobRecord, runner) -> None:
    acquired = store.slots.acquire(timeout=60)
    if not acquired:
        store.update(
            job,
            status="error",
            stage="Queue timeout",
            error="The processing queue is busy. Please try again shortly.",
        )
        return
    try:
        if job.cancel_event.is_set():
            return
        store.update(
            job,
            status="processing",
            stage="Starting engine",
            progress=2,
            message="A private processing worker is starting.",
        )
        runner()
    except Exception as error:  # The API returns a sanitized message, never a trace.
        if job.cancel_event.is_set():
            store.cancel(job)
        else:
            store.update(
                job,
                status="error",
                stage="Processing failed",
                error=public_processing_error(error),
            )
    finally:
        store.slots.release()
