# Nextgen DLM engine gateway

This directory contains the compute tier for the routes that cannot be implemented
reliably in a static browser build. Hostinger continues to serve the website. This
stack runs on a VPS and exposes a narrow HTTPS job API.

## Included engines

- `yt-dlp` plus FFmpeg: format inspection and authorized media downloads for the
  six platform routes. The API never accepts cookies, account credentials, netrc,
  playlists, `--exec`, or arbitrary yt-dlp arguments.
- FFmpeg/ffprobe: every local audio and video conversion route.
- Gotenberg 8.34 with LibreOffice and Chromium: DOCX/PPTX to PDF and public webpage
  printing. Private-IP access is denied for Chromium, LibreOffice, and downloadFrom.
- qpdf: structural PDF optimization and AES-256 password protection/removal.
- OCRmyPDF/Tesseract: searchable PDFs and OCR text.
- pdf2docx and Camelot: editable Word reconstruction and table extraction to XLSX.
- libvips/libheif and Tesseract: HEIC compatibility and image OCR.
- docxcompose: Word-document merging.
- Real-ESRGAN is an explicit optional adapter. Set
  `NEXTGEN_ENGINE_REAL_ESRGAN_COMMAND` only after installing and reviewing a model;
  the Oracle Ampere free tier has no GPU, so CPU upscaling is intentionally not
  installed into the default image.

## Local/VPS start

1. Install Docker Engine and the Docker Compose plugin.
2. Copy `.env.example` to `.env` and set the allowed production/frontend origins.
3. Create `engine.nextgendlm.site` in DNS and point it to the VPS public IP.
4. Set `ENGINE_DOMAIN=engine.nextgendlm.site` in the shell or a top-level `.env`.
5. Run `docker compose up --build -d` from this directory.
6. Confirm `https://engine.nextgendlm.site/health` reports the expected capabilities.
7. Set the website's `public/engine-config.js` API URL to that HTTPS origin and
   rebuild/redeploy the static frontend.

The gateway is the only public container. Gotenberg is reachable only on the
private Compose network. Jobs use random temporary directories, return no-store
responses, and expire after the configured TTL.

## API summary

- `POST /v1/media/formats`: discover presets and every source format returned by
  yt-dlp for a rights-confirmed URL.
- `POST /v1/media/download`: create an authorized download job with an exact source
  format or preset and a requested output container.
- `POST /v1/jobs`: multipart upload for registered document, PDF, media, and image
  operations.
- `POST /v1/webpage/pdf`: print a public URL through isolated Chromium.
- `GET /v1/jobs/{id}` and `/events`: polling or SSE progress.
- `GET /v1/jobs/{id}/result`: short-lived artifact download.
- `DELETE /v1/jobs/{id}`: cancel processing or delete a completed job immediately.

## Production gates

- Keep yt-dlp pinned and rebuild promptly for security/extractor releases.
- Rebuild from current Debian security packages; do not reuse an old libvips image.
- Review FFmpeg enabled codecs and all third-party notices before public launch.
- Apply an external request-rate limit at the VPS/cloud firewall in addition to the
  application limiter.
- Never expose Gotenberg, Docker, Redis, or temporary directories publicly.
- This feature is for media the user owns or has explicit permission to save.
  Open-source extractor code does not override platform terms, copyright, DRM, or
  access controls.

