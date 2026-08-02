from __future__ import annotations


# Public route -> service family. This is deliberately route-level even when
# several routes share one internal operation so catalog coverage cannot silently
# disappear during future frontend refactors.
ENGINE_ROUTE_CATALOG: dict[str, str] = {
    # PDF and Office (9)
    "pdf/compress-pdf": "qpdf",
    "pdf/pdf-to-word": "pdf2docx",
    "pdf/pdf-to-excel": "camelot",
    "pdf/word-to-pdf": "gotenberg-libreoffice",
    "pdf/password-protect-pdf": "qpdf",
    "pdf/remove-pdf-password": "qpdf",
    "pdf/pdf-ocr": "ocrmypdf-tesseract",
    "pdf/ppt-to-pdf": "gotenberg-libreoffice",
    "pdf/webpage-to-pdf": "gotenberg-chromium",
    # Local video (9)
    "video/compress-video": "ffmpeg",
    "video/convert-video": "ffmpeg",
    "video/trim-video": "ffmpeg",
    "video/video-to-gif": "ffmpeg",
    "video/video-to-mp3": "ffmpeg",
    "video/mp4-to-mp3": "ffmpeg",
    "video/mute-video": "ffmpeg",
    "video/whatsapp-compressor": "ffmpeg",
    "video/video-speed-changer": "ffmpeg",
    # Local audio (8)
    "audio/compress-audio": "ffmpeg",
    "audio/convert-audio": "ffmpeg",
    "audio/trim-audio": "ffmpeg",
    "audio/audio-speed": "ffmpeg",
    "audio/audio-volume-booster": "ffmpeg",
    "audio/reverse-audio": "ffmpeg",
    "audio/fade-audio": "ffmpeg",
    "audio/ringtone-maker": "ffmpeg",
    # Rights-gated remote media (8)
    "video/youtube-video-downloader": "yt-dlp-ffmpeg",
    "video/instagram-video-downloader": "yt-dlp-ffmpeg",
    "video/tiktok-video-downloader": "yt-dlp-ffmpeg",
    "video/facebook-video-downloader": "yt-dlp-ffmpeg",
    "video/x-video-downloader": "yt-dlp-ffmpeg",
    "video/vimeo-video-downloader": "yt-dlp-ffmpeg",
    "video/direct-video-downloader": "restricted-http",
    "video/stream-video-downloader": "restricted-hls-ffmpeg",
    # Advanced image and document (4)
    "image/heic-to-jpg": "libvips-libheif",
    "image/image-to-text": "tesseract",
    "image/image-upscaler": "real-esrgan-optional",
    "document/merge-word": "docxcompose",
}


ENGINE_ROUTE_COUNT = len(ENGINE_ROUTE_CATALOG)

if ENGINE_ROUTE_COUNT != 38:
    raise RuntimeError(
        f"Engine catalog coverage changed unexpectedly: {ENGINE_ROUTE_COUNT} routes"
    )

