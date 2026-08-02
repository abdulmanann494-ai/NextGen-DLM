from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _positive_int(name: str, default: int) -> int:
    try:
        value = int(os.getenv(name, str(default)))
    except ValueError:
        return default
    return value if value > 0 else default


@dataclass(frozen=True)
class Settings:
    allowed_origins: tuple[str, ...]
    job_root: Path
    job_ttl_seconds: int
    max_upload_bytes: int
    max_remote_bytes: int
    max_concurrent_jobs: int
    gotenberg_url: str
    real_esrgan_command: str


def load_settings() -> Settings:
    origins = tuple(
        origin.strip().rstrip("/")
        for origin in os.getenv(
            "NEXTGEN_ENGINE_ALLOWED_ORIGINS",
            "https://nextgendlm.site,http://localhost:3000,http://127.0.0.1:3000",
        ).split(",")
        if origin.strip()
    )
    return Settings(
        allowed_origins=origins,
        job_root=Path(os.getenv("NEXTGEN_ENGINE_JOB_ROOT", "/tmp/nextgen-engine")),
        job_ttl_seconds=_positive_int("NEXTGEN_ENGINE_JOB_TTL_SECONDS", 1800),
        max_upload_bytes=_positive_int("NEXTGEN_ENGINE_MAX_UPLOAD_MB", 250)
        * 1024
        * 1024,
        max_remote_bytes=_positive_int("NEXTGEN_ENGINE_MAX_REMOTE_MB", 1000)
        * 1024
        * 1024,
        max_concurrent_jobs=_positive_int(
            "NEXTGEN_ENGINE_MAX_CONCURRENT_JOBS", 2
        ),
        gotenberg_url=os.getenv(
            "NEXTGEN_ENGINE_GOTENBERG_URL", "http://gotenberg:3000"
        ).rstrip("/"),
        real_esrgan_command=os.getenv(
            "NEXTGEN_ENGINE_REAL_ESRGAN_COMMAND", ""
        ).strip(),
    )


settings = load_settings()

