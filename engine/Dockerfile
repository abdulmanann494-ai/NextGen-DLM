FROM python:3.12.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1 \
    NEXTGEN_ENGINE_JOB_ROOT=/tmp/nextgen-engine

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    ffmpeg \
    fontconfig \
    fonts-dejavu-core \
    fonts-liberation \
    libgl1 \
    libglib2.0-0 \
    libvips-tools \
    poppler-utils \
    pngquant \
    qpdf \
    tesseract-ocr \
    tesseract-ocr-eng \
    unpaper \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv/engine
COPY requirements.txt ./requirements.txt
RUN pip install --requirement requirements.txt
COPY app ./app

RUN useradd --system --uid 10001 --home-dir /nonexistent --shell /usr/sbin/nologin nextgen
USER 10001:10001

EXPOSE 8788
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8788", "--proxy-headers", "--forwarded-allow-ips", "*"]

