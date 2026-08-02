"use client";

import JSZip from "jszip";
import { degrees, PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import type { ToolDefinition } from "../data/tools";
import {
  extractPdfTextPages,
  loadPdfDocument,
  renderPdfPage,
  type PdfTextPage,
} from "./pdfRuntime";

export type ProcessArtifact = {
  blob: Blob;
  fileName: string;
  label: string;
  mimeType?: string;
  previewUrl?: string;
};

export type ProcessResult = {
  blob?: Blob;
  fileName?: string;
  text?: string;
  previewUrl?: string;
  message: string;
  details?: string[];
  items?: { name: string; size: number }[];
  data?: Record<string, unknown>;
  artifacts?: ProcessArtifact[];
};

export type ProcessOptions = {
  quality?: number;
  bitrate?: number;
  width?: number;
  height?: number;
  watermark?: string;
  watermarkOpacity?: number;
  watermarkRotation?: number;
  watermarkScale?: number;
  watermarkX?: number;
  watermarkY?: number;
  watermarkTiling?: boolean;
  collageLayout?: string;
  collageSpacing?: number;
  collageRadius?: number;
  passportZoom?: number;
  passportSheet?: boolean;
  faviconPadding?: number;
  faviconShape?: string;
  socialPreset?: string;
  socialX?: number;
  socialY?: number;
  rotateAngle?: number;
  rotateExpand?: boolean;
  flipMode?: string;
  blurRadius?: number;
  effectRegion?: string;
  pixelBlock?: number;
  grayscaleIntensity?: number;
  grayscaleContrast?: number;
  sepiaWarmth?: number;
  sepiaIntensity?: number;
  sepiaFade?: number;
  sepiaGrain?: number;
  cornerRadius?: number;
  cornerBorder?: number;
  upscaleFactor?: number;
  upscaleSharpen?: number;
  upscaleDenoise?: number;
  pdfDpi?: number;
  pdfJpgQuality?: number;
  wordPdfPageMode?: string;
  wordPdfPageRange?: string;
  wordPdfImageDpi?: number;
  wordPdfImageQuality?: number;
  wordPdfBookmarks?: boolean;
  wordPdfTagged?: boolean;
  pdfCompression?: string;
  pdfGrayscale?: boolean;
  pdfLayout?: string;
  pdfOcr?: boolean;
  pdfSelectedPage?: number;
  pdfSelectedPages?: string;
  pdfTableHeader?: boolean;
  pdfTableRegion?: number;
  pdfOcrOutput?: string;
  pdfSignatureMode?: string;
  pdfTargetPage?: number;
  documentFontSize?: number;
  pdfHeaderFooter?: boolean;
  pdfMergeOrder?: string;
  pdfMergePages?: string;
  pdfSplitMode?: string;
  pdfSplitRange?: string;
  pdfDeletePages?: string;
  pdfAllowPrint?: boolean;
  pdfAllowCopy?: boolean;
  pdfAllowEdit?: boolean;
  signatureStyle?: string;
  signatureSize?: number;
  pdfOcrForce?: boolean;
  pdfOcrScale?: number;
  ocrLanguage?: string;
  pdfRotateAngle?: number;
  pdfRotateScope?: string;
  pdfRotatePages?: string;
  pdfNumberPosition?: string;
  pdfNumberFormat?: string;
  pdfNumberStart?: number;
  pdfNumberMargin?: number;
  pdfReverseScope?: string;
  pdfReverseRange?: string;
  pdfCleanTitle?: boolean;
  pdfCleanAuthor?: boolean;
  pdfCleanSubject?: boolean;
  pdfCleanKeywords?: boolean;
  pdfCleanCreator?: boolean;
  speed?: number;
  trimStartSeconds?: number;
  trimSeconds?: number;
  note?: string;
  volume?: number;
  frameDuration?: number;
  annotationColor?: string;
  annotationKind?: string;
  annotationX?: number;
  annotationY?: number;
  backgroundColor?: string;
  resizeMode?: string;
  resample?: string;
  cropAspect?: string;
  cropX?: number;
  cropY?: number;
  straighten?: number;
  gifLoop?: number;
  gifWidth?: number;
  gifFps?: number;
  gifColors?: number;
  videoCodec?: string;
  videoBitrateKbps?: number;
  videoHeight?: number;
  videoFps?: number;
  videoTargetSizeMb?: number;
  videoCompressionMode?: string;
  videoIncludeAudio?: boolean;
  videoTrimEnabled?: boolean;
  videoMuteMode?: string;
  videoMuteFade?: number;
  videoSpeedMode?: string;
  videoSpeedStart?: number;
  videoSpeedEnd?: number;
  videoPreservePitch?: boolean;
  thumbnailTime?: number;
  thumbnailAspect?: string;
  thumbnailWidth?: number;
  thumbnailOverlay?: string;
  thumbnailOverlayPosition?: string;
  metadataDetail?: string;
  metadataIncludeFileName?: boolean;
  metadataIncludeUnavailable?: boolean;
  mediaAudioRange?: string;
  audioChannels?: number;
  audioSampleRate?: number;
  audioTrimFadeIn?: number;
  audioTrimFadeOut?: number;
  audioPreservePitch?: boolean;
  audioLimiter?: boolean;
  audioFadeIn?: number;
  audioFadeOut?: number;
  audioFadeCurve?: string;
  audioRingtoneGain?: number;
  audioRingtonePreset?: string;
  documentSheet?: string;
  documentDelimiter?: string;
  documentQuoteMode?: string;
  documentIncludeBom?: boolean;
  documentWorksheetName?: string;
  documentTypedCells?: boolean;
  documentFreezeHeader?: boolean;
  documentAutoFilter?: boolean;
  documentMergeOrder?: string;
  documentPageBreaks?: boolean;
  documentSectionTitles?: boolean;
  archivePattern?: string;
  archiveSkipUnsafe?: boolean;
  archiveFlattenFolders?: boolean;
  archiveCompressionLevel?: number;
  archivePreserveFolders?: boolean;
  archiveIncludeManifest?: boolean;
  archiveShowHidden?: boolean;
  archiveSafetyScan?: boolean;
  pageSize?: string;
  pageOrientation?: string;
  margin?: number;
  signal?: AbortSignal;
  onProgress?: (value: number) => void;
};

function assertNotAborted(options: ProcessOptions) {
  if (options.signal?.aborted)
    throw new DOMException("Processing cancelled.", "AbortError");
}

function reportProgress(options: ProcessOptions, value: number) {
  options.onProgress?.(Math.min(100, Math.max(0, value)));
}

function colorFromHex(value = "#0aa36c") {
  const match = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  return match
    ? rgb(
        parseInt(match[1], 16) / 255,
        parseInt(match[2], 16) / 255,
        parseInt(match[3], 16) / 255,
      )
    : rgb(0.04, 0.64, 0.42);
}

function baseName(name: string) {
  return name.replace(/\.[^/.]+$/, "") || "result";
}

function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function exactArrayBuffer(bytes: Uint8Array) {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(
              new Error("The browser could not create the requested image."),
            ),
      type,
      quality,
    );
  });
}

async function loadBitmap(file: File) {
  if (/\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)) {
    try {
      const { default: heic2any } = await import("heic2any");
      const converted = await heic2any({
        blob: file,
        toType: "image/jpeg",
        quality: 0.92,
      });
      return await createImageBitmap(
        Array.isArray(converted) ? converted[0] : converted,
      );
    } catch {
      throw new Error(
        "This HEIC file could not be decoded. Try a photo exported without Live Photo data.",
      );
    }
  }
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error(
      "This image format is not supported by your browser. Try PNG, JPG, or WebP.",
    );
  }
}

async function inspectImageColors(file: File): Promise<ProcessResult> {
  const bitmap = await loadBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas color inspection is unavailable.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const colors = new Map<string, number>();
  for (let index = 0; index < pixels.length; index += 16) {
    if (pixels[index + 3] < 80) continue;
    const red = Math.round(pixels[index] / 32) * 32;
    const green = Math.round(pixels[index + 1] / 32) * 32;
    const blue = Math.round(pixels[index + 2] / 32) * 32;
    const hex =
      `#${[red, green, blue].map((value) => Math.min(255, value).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    colors.set(hex, (colors.get(hex) ?? 0) + 1);
  }
  const palette = [...colors.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 12)
    .map(([hex, samples]) => ({ hex, samples }));
  const data = {
    fileName: file.name,
    mimeType: file.type || "unknown",
    width: bitmap.width,
    height: bitmap.height,
    palette,
  };
  const text = JSON.stringify(data, null, 2);
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  return {
    blob,
    fileName: `${baseName(file.name)}-color-palette.json`,
    text,
    message: "Your image palette and dimensions are ready.",
    details: [
      `${bitmap.width} × ${bitmap.height} px`,
      `${palette.length} dominant colors`,
      "Local pixel sampling",
    ],
    data,
  };
}

async function inspectVideoMetadata(
  file: File,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () =>
        reject(new Error("The browser could not read this video's metadata."));
    });
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const headerBytes = new Uint8Array(
      await file.slice(0, Math.min(file.size, 8 * 1024 * 1024)).arrayBuffer(),
    );
    const header = new TextDecoder("latin1").decode(headerBytes);
    const videoCodec = [
      ["av01", "AV1"],
      ["vp09", "VP9"],
      ["V_VP9", "VP9"],
      ["vp08", "VP8"],
      ["V_VP8", "VP8"],
      ["hvc1", "HEVC / H.265"],
      ["hev1", "HEVC / H.265"],
      ["avc1", "AVC / H.264"],
    ].find(([token]) => header.includes(token))?.[1];
    const audioCodec = [
      ["A_OPUS", "Opus"],
      ["Opus", "Opus"],
      ["mp4a", "AAC / MPEG-4 Audio"],
      ["ec-3", "Dolby Digital Plus"],
      ["ac-3", "Dolby Digital"],
    ].find(([token]) => header.includes(token))?.[1];
    const mp4Tracks = header.match(/trak/g)?.length ?? 0;
    const webmTracks = ["V_VP9", "V_VP8", "V_AV1", "A_OPUS", "A_VORBIS"].filter(
      (token) => header.includes(token),
    ).length;
    const trackCountHint = Math.max(mp4Tracks, webmTracks) || null;
    const technical = options.metadataDetail !== "standard";
    const includeUnavailable = options.metadataIncludeUnavailable !== false;
    const data = {
      ...(options.metadataIncludeFileName !== false
        ? { fileName: file.name }
        : {}),
      mimeType: file.type || "unknown",
      containerHint: file.name.split(".").pop()?.toLowerCase() || "unknown",
      sizeBytes: file.size,
      width: video.videoWidth,
      height: video.videoHeight,
      durationSeconds: Number(duration.toFixed(3)),
      approximateBitrateBps:
        duration > 0 ? Math.round((file.size * 8) / duration) : null,
      ...(technical
        ? {
            videoCodecHint:
              videoCodec ??
              (includeUnavailable
                ? "Not found in the readable header"
                : undefined),
            audioCodecHint:
              audioCodec ??
              (includeUnavailable
                ? "Not found in the readable header"
                : undefined),
            trackCountHint:
              trackCountHint ??
              (includeUnavailable ? "Not exposed" : undefined),
            frameRate: includeUnavailable
              ? "Not exposed by this browser metadata API"
              : undefined,
            colorAndHdr: includeUnavailable
              ? "Not exposed without a compatible demuxer"
              : undefined,
          }
        : {}),
      note: "Codec and track values are header hints only; unavailable FPS, HDR, and color fields are never guessed.",
    };
    const text = JSON.stringify(data, null, 2);
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    return {
      blob,
      fileName: `${baseName(file.name)}-video-metadata.json`,
      text,
      message: "Your honest browser-readable video metadata is ready.",
      details: [
        `${video.videoWidth} × ${video.videoHeight} px`,
        `${duration.toFixed(2)} seconds`,
        data.approximateBitrateBps
          ? `${Math.round(data.approximateBitrateBps / 1000)} kbps approximate bitrate`
          : "Bitrate unavailable",
        ...(videoCodec ? [`${videoCodec} header hint`] : []),
        ...(trackCountHint ? [`${trackCountHint} track structures found`] : []),
      ],
      data,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function encodeGifFromBitmaps(
  bitmaps: ImageBitmap[],
  fileName: string,
  delay = 650,
  repeat = 0,
  targetWidth = 480,
  colorCount = 256,
): Promise<ProcessResult> {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const width = Math.min(960, Math.max(160, Math.round(targetWidth)));
  const first = bitmaps[0];
  const height = Math.max(
    120,
    Math.round((width * (first?.height || 3)) / (first?.width || 4)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas processing is unavailable.");
  const gif = GIFEncoder();
  for (const bitmap of bitmaps) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    const ratio = Math.min(width / bitmap.width, height / bitmap.height);
    const drawWidth = bitmap.width * ratio;
    const drawHeight = bitmap.height * ratio;
    context.drawImage(
      bitmap,
      (width - drawWidth) / 2,
      (height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    const rgba = context.getImageData(0, 0, width, height).data;
    const palette = quantize(
      rgba,
      Math.min(256, Math.max(16, Math.round(colorCount))),
      { format: "rgb444" },
    );
    const indexed = applyPalette(rgba, palette, "rgb444");
    gif.writeFrame(indexed, width, height, {
      palette,
      delay,
      repeat: Math.max(0, Math.round(repeat)),
    });
  }
  gif.finish();
  const bytes = gif.bytes();
  const blob = new Blob([exactArrayBuffer(bytes)], { type: "image/gif" });
  bitmaps.forEach((bitmap) => bitmap.close());
  return {
    blob,
    fileName,
    previewUrl: URL.createObjectURL(blob),
    message: "Your animated GIF is ready.",
    details: [
      `${bitmaps.length} frames`,
      `${width} × ${height} px`,
      `${Math.min(256, Math.max(16, Math.round(colorCount)))} colors`,
      humanSize(blob.size),
    ],
  };
}

async function drawImageResult(
  files: File[],
  operation: string,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const bitmaps = await Promise.all(files.map(loadBitmap));
  if (operation === "gif-maker")
    return encodeGifFromBitmaps(
      bitmaps,
      `${baseName(files[0].name)}-animated.gif`,
      Math.min(2000, Math.max(80, options.frameDuration ?? 450)),
      options.gifLoop ?? 0,
      options.gifWidth ?? 480,
    );
  const source = bitmaps[0];
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context)
    throw new Error("Canvas processing is unavailable in this browser.");

  let width = source.width;
  let height = source.height;
  const maxWidth = Math.max(1, options.width ?? 1600);
  const maxHeight = Math.max(1, options.height ?? 1200);

  if (operation === "resize-image") {
    width = maxWidth;
    height = maxHeight;
  } else if (
    ["crop-image", "favicon", "social-resize", "passport"].includes(operation)
  ) {
    if (operation === "crop-image") {
      const [aspectWidth, aspectHeight] = String(options.cropAspect || "1:1")
        .split(":")
        .map(Number);
      const targetAspect =
        aspectWidth > 0 && aspectHeight > 0
          ? aspectWidth / aspectHeight
          : source.width / source.height;
      if (source.width / source.height > targetAspect) {
        height = source.height;
        width = Math.round(height * targetAspect);
      } else {
        width = source.width;
        height = Math.round(width / targetAspect);
      }
    } else if (operation === "favicon") {
      width = 256;
      height = 256;
    } else if (operation === "social-resize") {
      const preset = options.socialPreset || "instagram";
      [width, height] =
        preset === "story"
          ? [1080, 1920]
          : preset === "linkedin"
            ? [1200, 627]
            : preset === "x"
              ? [1600, 900]
              : [1080, 1080];
    } else {
      [width, height] = options.passportSheet ? [1200, 800] : [600, 600];
    }
  } else if (operation === "collage") {
    const layout = options.collageLayout || "grid";
    width = layout === "strip" ? Math.max(1200, bitmaps.length * 420) : 1400;
    height = layout === "strip" ? 700 : layout === "hero" ? 900 : 1400;
  } else if (operation === "rotate-image") {
    const radians = ((options.rotateAngle ?? 90) * Math.PI) / 180;
    if (options.rotateExpand !== false) {
      width = Math.max(
        1,
        Math.round(
          Math.abs(source.width * Math.cos(radians)) +
            Math.abs(source.height * Math.sin(radians)),
        ),
      );
      height = Math.max(
        1,
        Math.round(
          Math.abs(source.width * Math.sin(radians)) +
            Math.abs(source.height * Math.cos(radians)),
        ),
      );
    }
  } else if (operation === "upscale-image") {
    const factor = options.upscaleFactor === 4 ? 4 : 2;
    width = Math.min(8000, source.width * factor);
    height = Math.min(8000, source.height * factor);
  }

  canvas.width = width;
  canvas.height = height;
  if (
    options.backgroundColor !== "transparent" &&
    !["round-corners", "image-convert-png", "image-convert-webp"].includes(
      operation,
    )
  ) {
    context.fillStyle = options.backgroundColor || "#ffffff";
    context.fillRect(0, 0, width, height);
  }

  if (operation === "resize-image") {
    context.imageSmoothingEnabled = options.resample !== "nearest";
    context.imageSmoothingQuality =
      options.resample === "nearest"
        ? "low"
        : options.resample === "bicubic"
          ? "medium"
          : "high";
    if (options.resizeMode === "fill" || options.resizeMode === "fit") {
      const ratio =
        options.resizeMode === "fill"
          ? Math.max(width / source.width, height / source.height)
          : Math.min(width / source.width, height / source.height);
      const drawWidth = source.width * ratio;
      const drawHeight = source.height * ratio;
      context.drawImage(
        source,
        (width - drawWidth) / 2,
        (height - drawHeight) / 2,
        drawWidth,
        drawHeight,
      );
    } else {
      context.drawImage(source, 0, 0, width, height);
    }
  } else if (operation === "collage") {
    const spacing = Math.min(80, Math.max(0, options.collageSpacing ?? 18));
    const radius = Math.min(100, Math.max(0, options.collageRadius ?? 22));
    const layout = options.collageLayout || "grid";
    const cells = bitmaps.map((_, index) => {
      if (layout === "strip")
        return {
          x: spacing + index * ((width - spacing * 2) / bitmaps.length),
          y: spacing,
          width: (width - spacing * (bitmaps.length + 1)) / bitmaps.length,
          height: height - spacing * 2,
        };
      if (layout === "hero" && index === 0)
        return {
          x: spacing,
          y: spacing,
          width: width * 0.62 - spacing * 1.5,
          height: height - spacing * 2,
        };
      if (layout === "hero") {
        const count = Math.max(1, bitmaps.length - 1);
        const cellHeight = (height - spacing * (count + 1)) / count;
        return {
          x: width * 0.62 + spacing * 0.5,
          y: spacing + (index - 1) * (cellHeight + spacing),
          width: width * 0.38 - spacing * 1.5,
          height: cellHeight,
        };
      }
      const columns = Math.min(2, bitmaps.length);
      const rows = Math.ceil(bitmaps.length / columns);
      const cellWidth = (width - spacing * (columns + 1)) / columns;
      const cellHeight = (height - spacing * (rows + 1)) / rows;
      return {
        x: spacing + (index % columns) * (cellWidth + spacing),
        y: spacing + Math.floor(index / columns) * (cellHeight + spacing),
        width: cellWidth,
        height: cellHeight,
      };
    });
    bitmaps.forEach((bitmap, index) => {
      const cell = cells[index];
      const ratio = Math.max(
        cell.width / bitmap.width,
        cell.height / bitmap.height,
      );
      const drawWidth = bitmap.width * ratio;
      const drawHeight = bitmap.height * ratio;
      context.save();
      context.beginPath();
      context.roundRect(cell.x, cell.y, cell.width, cell.height, radius);
      context.clip();
      context.drawImage(
        bitmap,
        cell.x + (cell.width - drawWidth) / 2,
        cell.y + (cell.height - drawHeight) / 2,
        drawWidth,
        drawHeight,
      );
      context.restore();
    });
  } else if (
    ["crop-image", "favicon", "social-resize", "passport"].includes(operation)
  ) {
    if (operation === "crop-image") {
      const cropX = Math.min(1, Math.max(0, options.cropX ?? 0.5));
      const cropY = Math.min(1, Math.max(0, options.cropY ?? 0.5));
      const sourceX = Math.min(
        source.width - width,
        Math.max(0, cropX * source.width - width / 2),
      );
      const sourceY = Math.min(
        source.height - height,
        Math.max(0, cropY * source.height - height / 2),
      );
      const angle =
        (Math.min(15, Math.max(-15, options.straighten ?? 0)) * Math.PI) / 180;
      context.save();
      context.translate(width / 2, height / 2);
      context.rotate(angle);
      context.drawImage(
        source,
        sourceX,
        sourceY,
        width,
        height,
        -width / 2,
        -height / 2,
        width,
        height,
      );
      context.restore();
    } else if (operation === "favicon") {
      const padding = Math.min(44, Math.max(0, options.faviconPadding ?? 14));
      const inset = (width * padding) / 100;
      const size = width - inset * 2;
      context.save();
      context.beginPath();
      const radius =
        options.faviconShape === "circle"
          ? size / 2
          : options.faviconShape === "square"
            ? 0
            : size * 0.2;
      context.roundRect(inset, inset, size, size, radius);
      context.clip();
      const ratio = Math.max(size / source.width, size / source.height);
      const drawWidth = source.width * ratio;
      const drawHeight = source.height * ratio;
      context.drawImage(
        source,
        inset + (size - drawWidth) / 2,
        inset + (size - drawHeight) / 2,
        drawWidth,
        drawHeight,
      );
      context.restore();
    } else if (operation === "social-resize") {
      const ratio = Math.max(width / source.width, height / source.height);
      const drawWidth = source.width * ratio;
      const drawHeight = source.height * ratio;
      const overflowX = Math.max(0, drawWidth - width);
      const overflowY = Math.max(0, drawHeight - height);
      context.drawImage(
        source,
        -overflowX * Math.min(1, Math.max(0, options.socialX ?? 0.5)),
        -overflowY * Math.min(1, Math.max(0, options.socialY ?? 0.5)),
        drawWidth,
        drawHeight,
      );
    } else {
      const zoom = Math.min(
        1.5,
        Math.max(1, (options.passportZoom ?? 112) / 100),
      );
      const drawPortrait = (
        x: number,
        y: number,
        cellWidth: number,
        cellHeight: number,
      ) => {
        const ratio =
          Math.max(cellWidth / source.width, cellHeight / source.height) * zoom;
        const drawWidth = source.width * ratio;
        const drawHeight = source.height * ratio;
        context.save();
        context.beginPath();
        context.rect(x, y, cellWidth, cellHeight);
        context.clip();
        context.drawImage(
          source,
          x + (cellWidth - drawWidth) / 2,
          y + (cellHeight - drawHeight) / 2,
          drawWidth,
          drawHeight,
        );
        context.restore();
      };
      if (options.passportSheet) {
        const gap = 24;
        const cellWidth = (width - gap * 4) / 3;
        const cellHeight = (height - gap * 3) / 2;
        for (let row = 0; row < 2; row += 1)
          for (let column = 0; column < 3; column += 1)
            drawPortrait(
              gap + column * (cellWidth + gap),
              gap + row * (cellHeight + gap),
              cellWidth,
              cellHeight,
            );
      } else drawPortrait(0, 0, width, height);
    }
  } else if (operation === "rotate-image") {
    context.save();
    context.translate(width / 2, height / 2);
    context.rotate(((options.rotateAngle ?? 90) * Math.PI) / 180);
    context.drawImage(source, -source.width / 2, -source.height / 2);
    context.restore();
  } else if (operation === "flip-image") {
    context.save();
    const horizontal = options.flipMode !== "vertical";
    const vertical =
      options.flipMode === "vertical" || options.flipMode === "both";
    context.translate(horizontal ? width : 0, vertical ? height : 0);
    context.scale(horizontal ? -1 : 1, vertical ? -1 : 1);
    context.drawImage(source, 0, 0, width, height);
    context.restore();
  } else if (operation === "pixelate-image") {
    const block = Math.min(80, Math.max(4, options.pixelBlock ?? 28));
    const pixelWidth = Math.max(8, Math.round(width / block));
    const pixelHeight = Math.max(8, Math.round(height / block));
    const buffer = document.createElement("canvas");
    buffer.width = pixelWidth;
    buffer.height = pixelHeight;
    const bufferContext = buffer.getContext("2d");
    if (!bufferContext) throw new Error("Canvas processing is unavailable.");
    bufferContext.drawImage(source, 0, 0, pixelWidth, pixelHeight);
    context.imageSmoothingEnabled = false;
    if (options.effectRegion === "center") {
      context.drawImage(source, 0, 0, width, height);
      context.save();
      context.beginPath();
      context.roundRect(
        width * 0.25,
        height * 0.25,
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.04,
      );
      context.clip();
      context.drawImage(buffer, 0, 0, width, height);
      context.restore();
    } else context.drawImage(buffer, 0, 0, width, height);
  } else if (operation === "round-corners") {
    const radius = Math.max(
      0,
      (Math.min(width, height) *
        Math.min(50, Math.max(0, options.cornerRadius ?? 12))) /
        100,
    );
    context.save();
    context.beginPath();
    context.moveTo(radius, 0);
    context.lineTo(width - radius, 0);
    context.quadraticCurveTo(width, 0, width, radius);
    context.lineTo(width, height - radius);
    context.quadraticCurveTo(width, height, width - radius, height);
    context.lineTo(radius, height);
    context.quadraticCurveTo(0, height, 0, height - radius);
    context.lineTo(0, radius);
    context.quadraticCurveTo(0, 0, radius, 0);
    context.clip();
    context.drawImage(source, 0, 0, width, height);
    context.restore();
    if ((options.cornerBorder ?? 0) > 0) {
      context.beginPath();
      context.roundRect(1, 1, width - 2, height - 2, radius);
      context.strokeStyle = options.backgroundColor || "#ffffff";
      context.lineWidth = Math.min(40, Math.max(1, options.cornerBorder ?? 0));
      context.stroke();
    }
  } else {
    if (operation === "blur-image" && options.effectRegion === "center") {
      context.drawImage(source, 0, 0, width, height);
      context.save();
      context.beginPath();
      context.roundRect(
        width * 0.25,
        height * 0.25,
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.04,
      );
      context.clip();
      context.filter = `blur(${Math.min(40, Math.max(1, options.blurRadius ?? 12))}px)`;
      context.drawImage(source, 0, 0, width, height);
      context.restore();
      context.filter = "none";
    } else {
      if (operation === "blur-image")
        context.filter = `blur(${Math.min(40, Math.max(1, options.blurRadius ?? 12))}px)`;
      if (operation === "grayscale-image")
        context.filter = `grayscale(${Math.min(1, Math.max(0, (options.grayscaleIntensity ?? 100) / 100))}) contrast(${Math.min(1.6, Math.max(0.5, (options.grayscaleContrast ?? 104) / 100))})`;
      if (operation === "sepia-image") {
        const intensity = Math.min(
          1,
          Math.max(0, (options.sepiaIntensity ?? 90) / 100),
        );
        const warmth =
          0.8 + Math.min(1.4, Math.max(0, (options.sepiaWarmth ?? 78) / 100));
        const contrast =
          1 - Math.min(0.25, Math.max(0, (options.sepiaFade ?? 8) / 400));
        context.filter = `sepia(${intensity}) saturate(${warmth}) contrast(${contrast})`;
      }
      if (operation === "upscale-image") {
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        const denoise = Math.min(
          0.7,
          Math.max(0, (options.upscaleDenoise ?? 18) / 100),
        );
        const sharpen =
          1 + Math.min(0.35, Math.max(0, (options.upscaleSharpen ?? 35) / 250));
        context.filter = `blur(${denoise}px) contrast(${sharpen})`;
      }
      context.drawImage(source, 0, 0, width, height);
      context.filter = "none";
      if (operation === "sepia-image" && (options.sepiaGrain ?? 0) > 0) {
        const amount = Math.min(18, Math.max(0, options.sepiaGrain ?? 0));
        const data = context.getImageData(0, 0, width, height);
        for (let index = 0; index < data.data.length; index += 16) {
          const noise = ((((index * 17) % 23) - 11) * amount) / 18;
          data.data[index] = Math.min(
            255,
            Math.max(0, data.data[index] + noise),
          );
          data.data[index + 1] = Math.min(
            255,
            Math.max(0, data.data[index + 1] + noise),
          );
          data.data[index + 2] = Math.min(
            255,
            Math.max(0, data.data[index + 2] + noise),
          );
        }
        context.putImageData(data, 0, 0);
      }
    }
  }

  if (operation === "watermark") {
    const text = (options.watermark || "Nextgen Dlm").slice(0, 80);
    context.save();
    context.globalAlpha = Math.min(
      1,
      Math.max(0.05, (options.watermarkOpacity ?? 62) / 100),
    );
    context.fillStyle = "#ffffff";
    context.strokeStyle = "#11162f";
    context.lineWidth = Math.max(2, width / 500);
    const fontSize = Math.max(
      20,
      Math.round(
        (width * Math.min(16, Math.max(3, options.watermarkScale ?? 7))) / 100,
      ),
    );
    context.font = `700 ${fontSize}px Arial`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const angle = ((options.watermarkRotation ?? -12) * Math.PI) / 180;
    const drawMark = (x: number, y: number) => {
      context.save();
      context.translate(x, y);
      context.rotate(angle);
      context.strokeText(text, 0, 0);
      context.fillText(text, 0, 0);
      context.restore();
    };
    if (options.watermarkTiling) {
      for (let y = fontSize; y < height; y += fontSize * 3.2)
        for (let x = fontSize * 2; x < width; x += fontSize * 5.5)
          drawMark(x, y);
    } else {
      drawMark(
        Math.min(0.95, Math.max(0.05, options.watermarkX ?? 0.72)) * width,
        Math.min(0.95, Math.max(0.05, options.watermarkY ?? 0.82)) * height,
      );
    }
    context.restore();
  }

  const outputType =
    operation === "image-convert-png" ||
    operation === "remove-metadata" ||
    operation === "collage" ||
    operation === "passport" ||
    operation === "favicon" ||
    operation === "social-resize" ||
    operation === "round-corners"
      ? "image/png"
      : operation === "image-convert-webp"
        ? "image/webp"
        : "image/jpeg";
  const extension =
    outputType === "image/png"
      ? "png"
      : outputType === "image/webp"
        ? "webp"
        : "jpg";
  const quality = Math.min(
    1,
    Math.max(
      0.1,
      options.quality ?? (operation === "compress-image" ? 0.72 : 0.9),
    ),
  );
  const blob = await canvasToBlob(canvas, outputType, quality);
  return {
    blob,
    fileName: `${baseName(files[0].name)}-${operation}.${extension}`,
    previewUrl: URL.createObjectURL(blob),
    message:
      operation === "upscale-image"
        ? `Your ${options.upscaleFactor === 4 ? "four" : "two"}-times upscaled image is ready.`
        : operation === "round-corners"
          ? "Your transparent rounded-corner image is ready."
          : "Your image is ready.",
    details: [
      `${width} × ${height} px`,
      `${humanSize(files[0].size)} → ${humanSize(blob.size)}`,
      outputType,
    ],
  };
}

async function extractPdfText(file: File) {
  return (await extractPdfTextPages(file)).map((page) => page.text);
}

async function pdfToTextOutput(
  file: File,
  operation: string,
  options: ProcessOptions = {},
): Promise<ProcessResult> {
  const extractedPages = await extractPdfTextPages(file, options.signal);
  let pages = extractedPages.map((page) => page.text);
  let searchablePdf: Blob | undefined;
  const requiresOcr =
    options.pdfOcrForce ||
    ((operation === "pdf-to-text" || options.pdfOcr) &&
      !pages.join(" ").trim());
  if (requiresOcr) {
    const recognized = await ocrPdfPages(
      file,
      options.ocrLanguage ?? "eng",
      options.pdfOcrScale ?? 1.7,
      options,
    );
    pages = recognized.pages;
    searchablePdf = recognized.searchablePdf;
  }
  const text = pages
    .map((page, index) => `Page ${index + 1}\n${page}`)
    .join("\n\n");
  if (!text.replace(/Page \d+/g, "").trim())
    throw new Error("No readable text was found in this document.");
  if (operation === "pdf-to-word") {
    const blob = await pdfPagesToDocx(file, pages, options);
    return {
      blob,
      fileName: `${baseName(file.name)}.docx`,
      text,
      message:
        options.pdfLayout === "layout"
          ? "Each PDF page was placed into a layout-preserving Word document."
          : "PDF text was converted into an editable Word document.",
      details: [
        `${pages.length} pages`,
        options.pdfLayout === "layout"
          ? "Page images - not editable text"
          : "Editable reading flow",
        `${text.split(/\s+/).filter(Boolean).length} words`,
        humanSize(blob.size),
      ],
    };
  }
  if (operation === "pdf-to-csv") {
    const blob = await pdfPagesToWorkbook(extractedPages, options);
    return {
      blob,
      fileName: `${baseName(file.name)}.xlsx`,
      message: "PDF content was exported to a real Excel workbook.",
      details: [`${pages.length} worksheets`, humanSize(blob.size)],
    };
  }
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  if (operation === "pdf-to-text") {
    const pdfBlob = searchablePdf ?? file.slice(0, file.size, "application/pdf");
    const pdfArtifact: ProcessArtifact = {
      blob: pdfBlob,
      fileName: `${baseName(file.name)}-searchable.pdf`,
      label: requiresOcr ? "Searchable OCR PDF" : "Searchable PDF copy",
      mimeType: "application/pdf",
    };
    const textArtifact: ProcessArtifact = {
      blob,
      fileName: `${baseName(file.name)}-text.txt`,
      label: "Extracted text",
      mimeType: "text/plain",
    };
    return {
      blob: options.pdfOcrOutput === "text" ? blob : pdfBlob,
      fileName:
        options.pdfOcrOutput === "text"
          ? textArtifact.fileName
          : pdfArtifact.fileName,
      text,
      artifacts: [pdfArtifact, textArtifact],
      message: requiresOcr
        ? "OCR created a searchable PDF and extracted text."
        : "Selectable PDF text was extracted without OCR.",
      details: [
        `${pages.length} pages`,
        `${text.split(/\s+/).filter(Boolean).length} words`,
        humanSize((options.pdfOcrOutput === "text" ? blob : pdfBlob).size),
      ],
    };
  }
  return {
    blob,
    fileName: `${baseName(file.name)}-text.txt`,
    text,
    message: "Selectable PDF text was extracted.",
    details: [
      `${pages.length} pages`,
      `${text.split(/\s+/).filter(Boolean).length} words`,
      humanSize(blob.size),
    ],
  };
}

async function pdfPagesToDocx(
  file: File,
  pages: string[],
  options: ProcessOptions,
) {
  const zip = new JSZip();
  const layoutMode = options.pdfLayout === "layout";
  const relationships: string[] = [];
  const body: string[] = [];
  if (layoutMode) {
    const document = await loadPdfDocument(file, { signal: options.signal });
    for (let index = 0; index < document.numPages; index += 1) {
      const rendered = await renderPdfPage(document, index + 1, {
        scale: 1.5,
        format: "image/png",
        signal: options.signal,
      });
      const imageName = `page-${index + 1}.png`;
      const relationshipId = `rId${index + 1}`;
      zip.file(`word/media/${imageName}`, rendered.blob);
      relationships.push(
        `<Relationship Id="${relationshipId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${imageName}"/>`,
      );
      const ratio = Math.min(
        5_943_600 / rendered.width,
        7_772_400 / rendered.height,
      );
      const width = Math.round(rendered.width * ratio);
      const height = Math.round(rendered.height * ratio);
      body.push(
        `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${width}" cy="${height}"/><wp:docPr id="${index + 1}" name="PDF page ${index + 1}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="${imageName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relationshipId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
      );
      if (index < document.numPages - 1)
        body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      reportProgress(options, 12 + ((index + 1) / document.numPages) * 60);
    }
  } else {
    pages.forEach((pageText, pageIndex) => {
      if (pageIndex && options.pdfLayout !== "simple")
        body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      for (const line of pageText.replace(/\r/g, "").split("\n"))
        body.push(
          line
            ? `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`
            : "<w:p/>",
        );
    });
  }
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships.join("")}</Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>`,
  );
  return zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

function pageItemsToRows(page: PdfTextPage, gapMultiplier: number) {
  const rows: Array<{
    y: number;
    height: number;
    items: PdfTextPage["items"];
  }> = [];
  for (const item of [...page.items].sort(
    (left, right) => right.y - left.y || left.x - right.x,
  )) {
    const tolerance = Math.max(2, item.height * 0.55);
    const row = rows.find(
      (candidate) => Math.abs(candidate.y - item.y) <= tolerance,
    );
    if (row) row.items.push(item);
    else rows.push({ y: item.y, height: Math.max(8, item.height), items: [item] });
  }
  return rows
    .sort((left, right) => right.y - left.y)
    .map((row) => {
      const cells: string[] = [];
      let current = "";
      let previousEnd = Number.NEGATIVE_INFINITY;
      for (const item of row.items.sort((left, right) => left.x - right.x)) {
        const gap = item.x - previousEnd;
        if (current && gap > row.height * gapMultiplier) {
          cells.push(current.trim());
          current = item.text;
        } else current += `${current ? " " : ""}${item.text}`;
        previousEnd = item.x + item.width;
      }
      if (current) cells.push(current.trim());
      return cells;
    })
    .filter((row) => row.some(Boolean));
}

async function pdfPagesToWorkbook(
  pages: PdfTextPage[],
  options: ProcessOptions,
) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  pages.forEach((page) => {
    const worksheet = workbook.addWorksheet(`Page ${page.pageNumber}`);
    const rows =
      options.pdfTableRegion === 2
        ? [[page.text]]
        : pageItemsToRows(page, options.pdfTableRegion === 1 ? 3.6 : 2.2);
    (rows.length ? rows : [["No readable table text found"]]).forEach((row) =>
      worksheet.addRow(row),
    );
    if (options.pdfTableHeader !== false && worksheet.rowCount) {
      worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      worksheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF176BFF" },
      };
      worksheet.views = [{ state: "frozen", ySplit: 1 }];
      if (worksheet.columnCount)
        worksheet.autoFilter = {
          from: { row: 1, column: 1 },
          to: {
            row: Math.max(1, worksheet.rowCount),
            column: worksheet.columnCount,
          },
        };
    }
    worksheet.columns.forEach((column) => {
      let longest = 10;
      column.eachCell?.({ includeEmpty: true }, (cell) => {
        longest = Math.max(longest, String(cell.text ?? "").length);
      });
      column.width = Math.min(60, longest + 2);
    });
  });
  const bytes = await workbook.xlsx.writeBuffer();
  return new Blob([exactArrayBuffer(new Uint8Array(bytes))], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

async function recognizeBlobs(
  blobs: Blob[],
  language = "eng",
  includePdf = false,
  options: ProcessOptions = {},
) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(language, 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/core",
    langPath: "/ocr/lang",
    gzip: true,
    logger: (message) => {
      if (typeof message.progress === "number")
        reportProgress(options, 25 + message.progress * 65);
    },
  });
  try {
    const pages: string[] = [];
    const pdfs: Uint8Array[] = [];
    for (let index = 0; index < blobs.length; index += 1) {
      assertNotAborted(options);
      const recognition = await worker.recognize(
        blobs[index],
        { pdfTitle: `OCR page ${index + 1}` },
        { text: true, pdf: includePdf } as never,
      );
      pages.push(recognition.data.text.trim());
      const data = recognition.data as typeof recognition.data & {
        pdf?: Uint8Array;
      };
      if (data.pdf) pdfs.push(data.pdf);
    }
    return { pages, pdfs };
  } finally {
    await worker.terminate();
  }
}

async function ocrPdfPages(
  file: File,
  language = "eng",
  scale = 1.7,
  options: ProcessOptions = {},
) {
  const pdfDocument = await loadPdfDocument(file, { signal: options.signal });
  const blobs: Blob[] = [];
  const pageLimit = Math.min(25, pdfDocument.numPages);
  for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
    const rendered = await renderPdfPage(pdfDocument, pageNumber, {
      scale: Math.min(2.4, Math.max(1.2, scale)),
      format: "image/png",
      signal: options.signal,
    });
    blobs.push(rendered.blob);
    reportProgress(options, 8 + (pageNumber / pageLimit) * 15);
  }
  const recognized = await recognizeBlobs(blobs, language, true, options);
  const output = await PDFDocument.create();
  for (const bytes of recognized.pdfs) {
    const pagePdf = await PDFDocument.load(bytes);
    const pages = await output.copyPages(pagePdf, pagePdf.getPageIndices());
    pages.forEach((page) => output.addPage(page));
  }
  const searchablePdf = output.getPageCount()
    ? new Blob([exactArrayBuffer(await output.save())], {
        type: "application/pdf",
      })
    : undefined;
  return { pages: recognized.pages, searchablePdf };
}

async function ocrImage(file: File): Promise<ProcessResult> {
  const { pages } = await recognizeBlobs([file]);
  const [text] = pages;
  if (!text)
    throw new Error("No readable English text was detected in this image.");
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  return {
    blob,
    fileName: `${baseName(file.name)}-text.txt`,
    text,
    message: "Image text was recognized locally with the browser OCR worker.",
    details: [
      `${text.split(/\s+/).filter(Boolean).length} words`,
      `${text.length} characters`,
      humanSize(blob.size),
    ],
  };
}

function parsePdfPageSelection(input: string, pageCount: number) {
  if (!input.trim() || input.trim().toLowerCase() === "all")
    return Array.from({ length: pageCount }, (_, index) => index);
  const selected = new Set<number>();
  for (const part of input.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!match) continue;
    const start = Math.max(1, Number(match[1]));
    const end = Math.min(pageCount, Number(match[2] ?? match[1]));
    for (
      let pageNumber = Math.min(start, end);
      pageNumber <= Math.max(start, end);
      pageNumber += 1
    )
      selected.add(pageNumber - 1);
  }
  const indices = [...selected].sort((left, right) => left - right);
  if (!indices.length)
    throw new Error("Select at least one valid PDF page.");
  return indices;
}

async function pdfToJpgPages(
  file: File,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const pdfDocument = await loadPdfDocument(file, { signal: options.signal });
  const indices = parsePdfPageSelection(
    options.pdfSelectedPages ?? "all",
    pdfDocument.numPages,
  );
  const renderedPages: Array<{
    pageNumber: number;
    blob: Blob;
    width: number;
    height: number;
  }> = [];
  for (let index = 0; index < indices.length; index += 1) {
    const rendered = await renderPdfPage(pdfDocument, indices[index] + 1, {
      scale: Math.min(4, Math.max(1, (options.pdfDpi ?? 180) / 72)),
      format: "image/jpeg",
      quality: Math.min(1, Math.max(0.2, (options.pdfJpgQuality ?? 88) / 100)),
      signal: options.signal,
    });
    renderedPages.push({ pageNumber: indices[index] + 1, ...rendered });
    reportProgress(options, 10 + ((index + 1) / indices.length) * 80);
  }
  const first = renderedPages[0];
  if (renderedPages.length === 1)
    return {
      blob: first.blob,
      fileName: `${baseName(file.name)}-page-${first.pageNumber}.jpg`,
      previewUrl: URL.createObjectURL(first.blob),
      message: `PDF page ${first.pageNumber} was rendered as a JPG.`,
      details: [
        `${first.width} x ${first.height} px`,
        `${pdfDocument.numPages} source pages`,
        humanSize(first.blob.size),
      ],
    };
  const zip = new JSZip();
  renderedPages.forEach((page) =>
    zip.file(
      `page-${String(page.pageNumber).padStart(3, "0")}.jpg`,
      page.blob,
    ),
  );
  const blob = await zip.generateAsync({ type: "blob" });
  return {
    blob,
    fileName: `${baseName(file.name)}-jpg-pages.zip`,
    previewUrl: URL.createObjectURL(first.blob),
    message: `${renderedPages.length} PDF pages were rendered as JPG files.`,
    details: [
      `${renderedPages.length} JPG files`,
      `${options.pdfDpi ?? 180} DPI`,
      humanSize(blob.size),
    ],
  };
}

async function imageFilesToPdf(
  files: File[],
  options: ProcessOptions,
): Promise<ProcessResult> {
  const pdf = await PDFDocument.create();
  const requestedSize = String(options.pageSize || "A4").toLowerCase();
  const requestedOrientation = String(
    options.pageOrientation || "auto",
  ).toLowerCase();
  const margin = Math.min(96, Math.max(0, options.margin ?? 24));
  for (const file of files) {
    const bitmap = await loadBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas processing is unavailable.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    const png = await canvasToBlob(canvas, "image/png");
    const embedded = await pdf.embedPng(await png.arrayBuffer());
    let pageWidth = requestedSize === "letter" ? 612 : 595;
    let pageHeight = requestedSize === "letter" ? 792 : 842;
    const orientation =
      requestedOrientation === "auto"
        ? embedded.width > embedded.height
          ? "landscape"
          : "portrait"
        : requestedOrientation;
    if (orientation === "landscape")
      [pageWidth, pageHeight] = [pageHeight, pageWidth];
    const availableWidth = Math.max(100, pageWidth - margin * 2);
    const availableHeight = Math.max(100, pageHeight - margin * 2);
    const ratio = Math.min(
      availableWidth / embedded.width,
      availableHeight / embedded.height,
      1,
    );
    const drawWidth = embedded.width * ratio;
    const drawHeight = embedded.height * ratio;
    const page = pdf.addPage([pageWidth, pageHeight]);
    page.drawImage(embedded, {
      x: (pageWidth - drawWidth) / 2,
      y: (pageHeight - drawHeight) / 2,
      width: drawWidth,
      height: drawHeight,
    });
  }
  const bytes = await pdf.save();
  const blob = new Blob([exactArrayBuffer(bytes)], { type: "application/pdf" });
  return {
    blob,
    fileName: `${baseName(files[0].name)}.pdf`,
    message: `${files.length} image${files.length === 1 ? "" : "s"} added to a PDF.`,
    details: [`${pdf.getPageCount()} pages`, humanSize(blob.size)],
  };
}

async function validatePdfInputs(files: File[], operation: string) {
  if (!files.length) throw new Error("Choose a compatible file first.");
  if (files.some((file) => file.size > 100 * 1024 * 1024))
    throw new Error("Each file must be 100 MB or smaller for browser processing.");
  if (files.reduce((total, file) => total + file.size, 0) > 250 * 1024 * 1024)
    throw new Error("The selected files exceed the 250 MB browser-processing limit.");
  if (operation === "merge-pdf" && files.length < 2)
    throw new Error("Choose at least two PDF files to merge.");
  if (["image-to-pdf", "document-to-pdf"].includes(operation)) return;
  for (const file of files) {
    const header = new TextDecoder("latin1").decode(
      await file.slice(0, Math.min(8, file.size)).arrayBuffer(),
    );
    if (!header.startsWith("%PDF-"))
      throw new Error(`${file.name} is not a valid PDF file.`);
  }
}

async function compressPdfBrowser(
  file: File,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const sourceBytes = new Uint8Array(await file.arrayBuffer());
  const profile = options.pdfCompression ?? "balanced";
  let candidate: Blob;
  let description: string;
  if (profile === "quality") {
    const source = await PDFDocument.load(sourceBytes);
    candidate = new Blob(
      [exactArrayBuffer(await source.save({ useObjectStreams: true }))],
      { type: "application/pdf" },
    );
    description = "Lossless structural cleanup";
  } else {
    const dpi = profile === "small" ? 120 : 160;
    const jpegQuality = profile === "small" ? 0.65 : 0.82;
    const readable = await loadPdfDocument(sourceBytes.slice(), {
      signal: options.signal,
    });
    if (readable.numPages > 100)
      throw new Error(
        "Raster compression supports up to 100 pages per browser session.",
      );
    const source = await PDFDocument.load(sourceBytes);
    const output = await PDFDocument.create();
    for (let index = 0; index < readable.numPages; index += 1) {
      assertNotAborted(options);
      const rendered = await renderPdfPage(readable, index + 1, {
        scale: dpi / 72,
        format: "image/jpeg",
        quality: jpegQuality,
        grayscale: Boolean(options.pdfGrayscale),
        signal: options.signal,
      });
      const image = await output.embedJpg(await rendered.blob.arrayBuffer());
      const sourcePage = source.getPage(index);
      const page = output.addPage([sourcePage.getWidth(), sourcePage.getHeight()]);
      page.drawImage(image, {
        x: 0,
        y: 0,
        width: page.getWidth(),
        height: page.getHeight(),
      });
      reportProgress(options, 8 + ((index + 1) / readable.numPages) * 86);
    }
    candidate = new Blob(
      [exactArrayBuffer(await output.save({ useObjectStreams: true }))],
      { type: "application/pdf" },
    );
    description = `${dpi} DPI raster compression${options.pdfGrayscale ? " - grayscale" : ""}`;
  }
  const original = new Blob([exactArrayBuffer(sourceBytes)], {
    type: "application/pdf",
  });
  const blob = candidate.size < original.size ? candidate : original;
  const saved = Math.max(0, original.size - blob.size);
  const percent = original.size ? Math.round((saved / original.size) * 100) : 0;
  return {
    blob,
    fileName: `${baseName(file.name)}-compressed.pdf`,
    message:
      saved > 0
        ? `Your PDF is ${percent}% smaller.`
        : "This PDF was already optimized, so the smaller original was preserved.",
    details: [
      description,
      profile === "quality" ? "Text and vectors preserved" : "Pages flattened",
      `${humanSize(original.size)} -> ${humanSize(blob.size)}`,
    ],
  };
}

async function processPdf(
  files: File[],
  operation: string,
  options: ProcessOptions,
): Promise<ProcessResult> {
  await validatePdfInputs(files, operation);
  if (operation === "image-to-pdf") return imageFilesToPdf(files, options);
  if (operation === "document-to-pdf") return textFilesToPdf(files, options);
  if (operation === "pdf-optimize") return compressPdfBrowser(files[0], options);
  if (["pdf-to-word", "pdf-to-text", "pdf-to-csv"].includes(operation))
    return pdfToTextOutput(files[0], operation, options);
  if (operation === "pdf-to-jpg") return pdfToJpgPages(files[0], options);

  if (["protect-pdf", "unlock-pdf"].includes(operation)) {
    const password = options.note?.trim() ?? "";
    if (operation === "protect-pdf" && password.length < 8)
      throw new Error("Enter a password with at least 8 characters.");
    if (operation === "unlock-pdf" && !password)
      throw new Error("Enter the current PDF password.");
    const { PDF } = await import("@libpdf/core");
    try {
      const sourceBytes = new Uint8Array(await files[0].arrayBuffer());
      const securePdf =
        operation === "unlock-pdf"
          ? await PDF.load(sourceBytes, { credentials: password })
          : await PDF.load(sourceBytes);
      if (operation === "protect-pdf") {
        securePdf.setProtection({
          userPassword: password,
          algorithm: "AES-256",
          encryptMetadata: true,
          permissions: {
            print: options.pdfAllowPrint ?? true,
            printHighQuality: options.pdfAllowPrint ?? true,
            copy: options.pdfAllowCopy ?? false,
            modify: options.pdfAllowEdit ?? false,
            annotate: options.pdfAllowEdit ?? false,
            fillForms: options.pdfAllowEdit ?? false,
            assemble: options.pdfAllowEdit ?? false,
            accessibility: true,
          },
        });
      } else {
        if (!securePdf.isEncrypted)
          throw new Error("This PDF is not password protected.");
        securePdf.removeProtection();
      }
      const outputBytes = await securePdf.save({ compressStreams: true });
      if (operation === "unlock-pdf") {
        const verifiedCopy = await PDF.load(Uint8Array.from(outputBytes));
        if (verifiedCopy.isEncrypted)
          throw new Error("The unlocked PDF copy could not be verified.");
      }
      const blob = new Blob([exactArrayBuffer(outputBytes)], {
        type: "application/pdf",
      });
      const protectedCopy = operation === "protect-pdf";
      return {
        blob,
        fileName: `${baseName(files[0].name)}-${protectedCopy ? "protected" : "unlocked"}.pdf`,
        message: protectedCopy
          ? "Your AES-256 password-protected PDF is ready."
          : "Your unlocked PDF copy is ready.",
        details: [
          protectedCopy ? "AES-256 encryption" : "Password removed",
          humanSize(blob.size),
        ],
      };
    } catch (caught) {
      if (caught instanceof Error && caught.message.includes("at least 8"))
        throw caught;
      if (
        caught instanceof Error &&
        (caught.message.includes("current PDF password") ||
          caught.message.includes("not password protected") ||
          caught.message.includes("could not be verified"))
      )
        throw caught;
      if (operation === "unlock-pdf")
        throw new Error(
          "The password could not unlock this PDF. Check the password and try again.",
        );
      throw new Error(
        "This PDF could not be encrypted. Try a standard, unencrypted PDF file.",
      );
    }
  }

  const editingOperations = new Set([
    "merge-pdf",
    "split-pdf",
    "reverse-pdf",
    "delete-pdf-page",
    "rotate-pdf",
    "number-pdf",
    "clean-pdf-metadata",
    "flatten-pdf",
    "annotate-pdf",
    "sign-pdf",
  ]);
  if (!editingOperations.has(operation))
    throw new Error(`The PDF operation "${operation}" is not implemented.`);

  const documents = await Promise.all(
    files.map(async (file) => PDFDocument.load(await file.arrayBuffer())),
  );

  if (operation === "merge-pdf") {
    const output = await PDFDocument.create();
    const orderedDocuments =
      options.pdfMergeOrder === "reverse"
        ? [...documents].reverse()
        : documents;
    for (const document of orderedDocuments) {
      const all = document.getPageIndices();
      const indices =
        options.pdfMergePages === "first"
          ? all.slice(0, 1)
          : options.pdfMergePages === "odd"
            ? all.filter((_, index) => index % 2 === 0)
            : all;
      const pages = await output.copyPages(document, indices);
      pages.forEach((page) => output.addPage(page));
    }
    const blob = new Blob([exactArrayBuffer(await output.save())], {
      type: "application/pdf",
    });
    return {
      blob,
      fileName: "merged-documents.pdf",
      message: `${files.length} PDFs merged successfully.`,
      details: [`${output.getPageCount()} total pages`, humanSize(blob.size)],
    };
  }

  if (operation === "split-pdf") {
    const source = documents[0];
    const zip = new JSZip();
    const allIndices = source.getPageIndices();
    const parseRange = (input: string) => {
      const selected = new Set<number>();
      for (const part of input.split(",")) {
        const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
        if (!match) continue;
        const start = Math.max(1, Number(match[1]));
        const end = Math.min(
          source.getPageCount(),
          Number(match[2] ?? match[1]),
        );
        for (
          let page = Math.min(start, end);
          page <= Math.max(start, end);
          page += 1
        )
          selected.add(page - 1);
      }
      return [...selected].sort((a, b) => a - b);
    };
    const indices =
      options.pdfSplitMode === "odd"
        ? allIndices.filter((_, index) => index % 2 === 0)
        : options.pdfSplitMode === "even"
          ? allIndices.filter((_, index) => index % 2 === 1)
          : options.pdfSplitMode === "range"
            ? parseRange(options.pdfSplitRange ?? "")
            : allIndices;
    if (!indices.length)
      throw new Error("The selected split range does not contain any pages.");
    for (const index of indices) {
      const pagePdf = await PDFDocument.create();
      const [page] = await pagePdf.copyPages(source, [index]);
      pagePdf.addPage(page);
      zip.file(`page-${index + 1}.pdf`, await pagePdf.save());
    }
    const blob = await zip.generateAsync({ type: "blob" });
    return {
      blob,
      fileName: `${baseName(files[0].name)}-pages.zip`,
      message: "The selected PDF pages have been exported.",
      details: [`${indices.length} PDF files`, humanSize(blob.size)],
    };
  }

  if (operation === "reverse-pdf") {
    const source = documents[0];
    const output = await PDFDocument.create();
    let indices = source.getPageIndices();
    if (options.pdfReverseScope === "range") {
      const selected = new Set<number>();
      for (const part of String(options.pdfReverseRange ?? "1-3").split(",")) {
        const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
        if (!match) continue;
        const start = Math.max(1, Number(match[1]));
        const end = Math.min(
          source.getPageCount(),
          Number(match[2] ?? match[1]),
        );
        for (
          let pageNumber = Math.min(start, end);
          pageNumber <= Math.max(start, end);
          pageNumber += 1
        )
          selected.add(pageNumber - 1);
      }
      const positions = [...selected]
        .filter((index) => index >= 0 && index < indices.length)
        .sort((a, b) => a - b);
      const reversed = positions.map((position) => indices[position]).reverse();
      positions.forEach((position, index) => {
        indices[position] = reversed[index];
      });
    } else indices = indices.reverse();
    const pages = await output.copyPages(source, indices);
    pages.forEach((page) => output.addPage(page));
    const blob = new Blob(
      [exactArrayBuffer(await output.save({ useObjectStreams: true }))],
      { type: "application/pdf" },
    );
    return {
      blob,
      fileName: `${baseName(files[0].name)}-reversed.pdf`,
      message: "The PDF page order has been reversed.",
      details: [`${pages.length} pages`, humanSize(blob.size)],
    };
  }

  const source = documents[0];
  if (operation === "delete-pdf-page") {
    const selected = new Set<number>();
    for (const part of String(
      options.pdfDeletePages ?? source.getPageCount(),
    ).split(",")) {
      const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
      if (!match) continue;
      const start = Math.max(1, Number(match[1]));
      const end = Math.min(source.getPageCount(), Number(match[2] ?? match[1]));
      for (
        let pageNumber = Math.min(start, end);
        pageNumber <= Math.max(start, end);
        pageNumber += 1
      )
        selected.add(pageNumber - 1);
    }
    const indices = [...selected]
      .filter((index) => index >= 0 && index < source.getPageCount())
      .sort((a, b) => b - a);
    if (!indices.length) throw new Error("Select at least one page to remove.");
    if (indices.length >= source.getPageCount())
      throw new Error("Keep at least one page in the PDF.");
    indices.forEach((index) => source.removePage(index));
  }
  if (operation === "rotate-pdf") {
    const selected = new Set<number>();
    for (const part of String(options.pdfRotatePages ?? "1").split(",")) {
      const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
      if (!match) continue;
      const start = Math.max(1, Number(match[1]));
      const end = Math.min(source.getPageCount(), Number(match[2] ?? match[1]));
      for (
        let pageNumber = Math.min(start, end);
        pageNumber <= Math.max(start, end);
        pageNumber += 1
      )
        selected.add(pageNumber - 1);
    }
    const amount = [90, 180, 270].includes(options.pdfRotateAngle ?? 90)
      ? Number(options.pdfRotateAngle)
      : 90;
    source.getPages().forEach((page, index) => {
      if (options.pdfRotateScope !== "selected" || selected.has(index))
        page.setRotation(degrees((page.getRotation().angle + amount) % 360));
    });
  }
  if (operation === "number-pdf") {
    const font = await source.embedFont(StandardFonts.Helvetica);
    source.getPages().forEach((page, index) => {
      const value = index + Number(options.pdfNumberStart ?? 1);
      const label =
        options.pdfNumberFormat === "plain"
          ? String(value)
          : options.pdfNumberFormat === "page"
            ? `Page ${value}`
            : `${value} / ${source.getPageCount() + Number(options.pdfNumberStart ?? 1) - 1}`;
      const margin = Math.min(72, Math.max(10, options.pdfNumberMargin ?? 18));
      const position = String(options.pdfNumberPosition ?? "bottom-center");
      const textWidth = font.widthOfTextAtSize(label, 10);
      const x = position.endsWith("left")
        ? margin
        : position.endsWith("right")
          ? Math.max(margin, page.getWidth() - margin - textWidth)
          : Math.max(margin, page.getWidth() / 2 - textWidth / 2);
      const y = position.startsWith("top")
        ? page.getHeight() - margin - 10
        : margin;
      page.drawText(label, {
        x,
        y,
        size: 10,
        font,
        color: rgb(0.18, 0.22, 0.3),
      });
    });
  }
  if (operation === "clean-pdf-metadata") {
    if (options.pdfCleanTitle !== false) source.setTitle("");
    if (options.pdfCleanAuthor !== false) source.setAuthor("");
    if (options.pdfCleanSubject !== false) source.setSubject("");
    if (options.pdfCleanKeywords !== false) source.setKeywords([]);
    if (options.pdfCleanCreator !== false) {
      source.setCreator("");
      source.setProducer("");
    }
  }
  if (operation === "flatten-pdf") {
    try {
      source.getForm().flatten();
    } catch {
      throw new Error("No flattenable form fields were found in this PDF.");
    }
  }
  if (["annotate-pdf", "sign-pdf"].includes(operation)) {
    const targetPage = Math.min(
      source.getPageCount(),
      Math.max(1, Number(options.pdfTargetPage ?? options.pdfSelectedPage ?? 1)),
    );
    const page = source.getPage(targetPage - 1);
    const font = await source.embedFont(
      operation === "sign-pdf" && options.signatureStyle === "script"
        ? StandardFonts.HelveticaOblique
        : StandardFonts.HelveticaBold,
    );
    const text =
      operation === "sign-pdf"
        ? `Signed: ${options.note || "Your signature"}`
        : options.note || "Reviewed with Nextgen Dlm";
    const annotationWidth = Math.min(page.getWidth() - 48, 300);
    const x =
      24 +
      (page.getWidth() - annotationWidth - 48) *
        Math.min(1, Math.max(0, (options.annotationX ?? 12) / 100));
    const y =
      24 +
      (page.getHeight() - 82) *
        (1 - Math.min(1, Math.max(0, (options.annotationY ?? 72) / 100)));
    const color =
      operation === "annotate-pdf"
        ? colorFromHex(options.annotationColor)
        : rgb(0.05, 0.64, 0.42);
    const kind = options.annotationKind ?? "note";
    const imageSignature =
      operation === "sign-pdf" && options.pdfSignatureMode !== "typed";
    if (imageSignature) {
      if (!options.note?.startsWith("data:image/"))
        throw new Error("Draw or upload a signature image before processing.");
      const signatureBytes = await (await fetch(options.note)).arrayBuffer();
      const image = options.note.startsWith("data:image/jpeg")
        ? await source.embedJpg(signatureBytes)
        : await source.embedPng(signatureBytes);
      const signatureWidth = Math.min(
        annotationWidth,
        Math.max(90, Number(options.signatureSize ?? 24) * 7),
      );
      const signatureHeight = Math.min(
        110,
        signatureWidth * (image.height / image.width),
      );
      page.drawImage(image, {
        x,
        y,
        width: signatureWidth,
        height: signatureHeight,
      });
    }
    if (!imageSignature) page.drawRectangle({
      x,
      y,
      width: annotationWidth,
      height: kind === "highlight" ? 26 : 34,
      color,
      opacity: kind === "highlight" ? 0.24 : 0.12,
      borderColor: color,
      borderWidth: kind === "highlight" ? 0 : 1.2,
    });
    if (!imageSignature) page.drawText(
      `${kind === "stamp" ? "APPROVED · " : ""}${text}`.slice(0, 60),
      {
        x: x + 12,
        y: y + (kind === "highlight" ? 8 : 12),
        size:
          operation === "sign-pdf"
            ? Math.min(42, Math.max(12, options.signatureSize ?? 24))
            : 11,
        font,
        color,
      },
    );
  }
  const blob = new Blob(
    [exactArrayBuffer(await source.save({ useObjectStreams: true }))],
    { type: "application/pdf" },
  );
  const suffix =
    operation.replace("pdf-", "").replace("-pdf", "") || "processed";
  return {
    blob,
    fileName: `${baseName(files[0].name)}-${suffix}.pdf`,
    message:
      operation === "sign-pdf"
        ? "Your PDF with a visual signature mark is ready."
        : operation === "annotate-pdf"
          ? "Your annotated PDF copy is ready."
          : "Your PDF copy is ready.",
    details: [
      `${source.getPageCount()} pages`,
      `${humanSize(files[0].size)} → ${humanSize(blob.size)}`,
    ],
  };
}

async function readCompatibleDocument(file: File): Promise<string> {
  if (/\.docx$/i.test(file.name)) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({
      arrayBuffer: await file.arrayBuffer(),
    });
    return String(result.value);
  }
  if (/\.pptx$/i.test(file.name)) {
    const archive = await JSZip.loadAsync(file);
    const slides = Object.values(archive.files)
      .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(entry.name))
      .sort(
        (left, right) =>
          Number(left.name.match(/slide(\d+)/i)?.[1] ?? 0) -
          Number(right.name.match(/slide(\d+)/i)?.[1] ?? 0),
      );
    if (!slides.length)
      throw new Error("No readable slides were found in this PPTX file.");
    const content: string[] = [];
    for (let index = 0; index < slides.length; index += 1) {
      const xml = await slides[index].async("string");
      const documentXml = new DOMParser().parseFromString(
        xml,
        "application/xml",
      );
      const lines = Array.from(documentXml.getElementsByTagNameNS("*", "t"))
        .map((node) => node.textContent?.trim() ?? "")
        .filter(Boolean);
      content.push(`Slide ${index + 1}\n${lines.join("\n")}`);
    }
    return content.join("\n\n");
  }
  if (/\.(doc|ppt|xls|xlsx)$/i.test(file.name)) {
    throw new Error(
      "This older Office format is not supported. Save it as DOCX, PPTX, or plain text first.",
    );
  }
  return file.text();
}

function safePdfText(value: string) {
  return value.replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
}

function resolveOfficeArchivePath(sourcePath: string, target: string) {
  const parts = [...sourcePath.split("/").slice(0, -1), ...target.split("/")];
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") resolved.pop();
    else resolved.push(part);
  }
  return resolved.join("/");
}

async function pptxFileToPdf(
  file: File,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const archive = await JSZip.loadAsync(file);
  const slideEntries = Object.values(archive.files)
    .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(entry.name))
    .sort(
      (left, right) =>
        Number(left.name.match(/slide(\d+)/i)?.[1] ?? 0) -
        Number(right.name.match(/slide(\d+)/i)?.[1] ?? 0),
    );
  if (!slideEntries.length)
    throw new Error("No readable slides were found in this PPTX file.");

  const presentationEntry = archive.file("ppt/presentation.xml");
  const presentationXml = presentationEntry
    ? new DOMParser().parseFromString(
        await presentationEntry.async("string"),
        "application/xml",
      )
    : null;
  const slideSize = presentationXml?.getElementsByTagNameNS("*", "sldSz")[0];
  const sourceWidth = Number(slideSize?.getAttribute("cx") || 12_192_000);
  const sourceHeight = Number(slideSize?.getAttribute("cy") || 6_858_000);
  const pageWidth = sourceWidth / 12_700;
  const pageHeight = sourceHeight / 12_700;
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let imageCount = 0;
  let unsupportedCount = 0;

  const toPageX = (value: number) => (value / sourceWidth) * pageWidth;
  const toPageY = (value: number) => (value / sourceHeight) * pageHeight;

  for (let slideIndex = 0; slideIndex < slideEntries.length; slideIndex += 1) {
    assertNotAborted(options);
    const entry = slideEntries[slideIndex];
    const documentXml = new DOMParser().parseFromString(
      await entry.async("string"),
      "application/xml",
    );
    const page = pdf.addPage([pageWidth, pageHeight]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
      color: rgb(1, 1, 1),
    });

    const relPath = entry.name.replace(
      /([^/]+)$/,
      "_rels/$1.rels",
    );
    const relationships = new Map<string, string>();
    const relEntry = archive.file(relPath);
    if (relEntry) {
      const relXml = new DOMParser().parseFromString(
        await relEntry.async("string"),
        "application/xml",
      );
      Array.from(relXml.getElementsByTagNameNS("*", "Relationship")).forEach(
        (relationship) => {
          const id = relationship.getAttribute("Id");
          const target = relationship.getAttribute("Target");
          if (id && target)
            relationships.set(id, resolveOfficeArchivePath(entry.name, target));
        },
      );
    }

    for (const picture of Array.from(
      documentXml.getElementsByTagNameNS("*", "pic"),
    )) {
      const blip = picture.getElementsByTagNameNS("*", "blip")[0];
      const relationshipId =
        blip?.getAttributeNS(
          "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
          "embed",
        ) || blip?.getAttribute("r:embed");
      const mediaPath = relationshipId
        ? relationships.get(relationshipId)
        : undefined;
      const media = mediaPath ? archive.file(mediaPath) : null;
      const transform = picture.getElementsByTagNameNS("*", "xfrm")[0];
      const offset = transform?.getElementsByTagNameNS("*", "off")[0];
      const extent = transform?.getElementsByTagNameNS("*", "ext")[0];
      if (!media || !offset || !extent) continue;
      try {
        const bytes = await media.async("uint8array");
        const embedded = /\.png$/i.test(media.name)
          ? await pdf.embedPng(bytes)
          : /\.(?:jpe?g)$/i.test(media.name)
            ? await pdf.embedJpg(bytes)
            : null;
        if (!embedded) {
          unsupportedCount += 1;
          continue;
        }
        const x = toPageX(Number(offset.getAttribute("x") || 0));
        const width = toPageX(Number(extent.getAttribute("cx") || sourceWidth));
        const height = toPageY(Number(extent.getAttribute("cy") || sourceHeight));
        const top = toPageY(Number(offset.getAttribute("y") || 0));
        page.drawImage(embedded, {
          x,
          y: pageHeight - top - height,
          width,
          height,
        });
        imageCount += 1;
      } catch {
        unsupportedCount += 1;
      }
    }

    const shapes = Array.from(documentXml.getElementsByTagNameNS("*", "sp"));
    for (let shapeIndex = 0; shapeIndex < shapes.length; shapeIndex += 1) {
      const shape = shapes[shapeIndex];
      const text = safePdfText(
        Array.from(shape.getElementsByTagNameNS("*", "t"))
          .map((node) => node.textContent?.trim() || "")
          .filter(Boolean)
          .join(" "),
      );
      if (!text) continue;
      const transform = shape.getElementsByTagNameNS("*", "xfrm")[0];
      const offset = transform?.getElementsByTagNameNS("*", "off")[0];
      const extent = transform?.getElementsByTagNameNS("*", "ext")[0];
      const x = offset ? toPageX(Number(offset.getAttribute("x") || 0)) : 42;
      const top = offset ? toPageY(Number(offset.getAttribute("y") || 0)) : 48 + shapeIndex * 42;
      const width = extent
        ? Math.max(80, toPageX(Number(extent.getAttribute("cx") || 0)))
        : pageWidth - x - 42;
      const rawSize = Number(
        shape.getElementsByTagNameNS("*", "rPr")[0]?.getAttribute("sz") || 0,
      );
      const size = Math.min(
        44,
        Math.max(11, rawSize ? rawSize / 100 : shapeIndex === 0 ? 28 : 18),
      );
      const font = shapeIndex === 0 || size >= 24 ? bold : regular;
      const lines: string[] = [];
      let current = "";
      for (const word of text.split(/\s+/)) {
        const candidate = current ? `${current} ${word}` : word;
        if (current && font.widthOfTextAtSize(candidate, size) > width) {
          lines.push(current);
          current = word;
        } else current = candidate;
      }
      if (current) lines.push(current);
      lines.slice(0, 10).forEach((line, lineIndex) => {
        page.drawText(line, {
          x,
          y: Math.max(12, pageHeight - top - size - lineIndex * size * 1.22),
          size,
          font,
          color: rgb(0.08, 0.1, 0.18),
        });
      });
    }
    if (
      documentXml.getElementsByTagNameNS("*", "graphicFrame").length ||
      documentXml.getElementsByTagNameNS("*", "timing").length
    )
      unsupportedCount += 1;
    reportProgress(options, 10 + ((slideIndex + 1) / slideEntries.length) * 82);
  }

  const blob = new Blob([exactArrayBuffer(await pdf.save())], {
    type: "application/pdf",
  });
  return {
    blob,
    fileName: `${baseName(file.name)}.pdf`,
    message: "Your presentation PDF is ready with one PDF page per slide.",
    details: [
      `${slideEntries.length} slides`,
      `${Math.round(pageWidth)} x ${Math.round(pageHeight)} pt slide size`,
      `${imageCount} embedded images`,
      unsupportedCount
        ? `${unsupportedCount} unsupported chart, SmartArt, animation, or image items reported`
        : "Basic text placement and images preserved",
      humanSize(blob.size),
    ],
  };
}

async function docxFileToPdf(
  file: File,
  options: ProcessOptions,
): Promise<ProcessResult> {
  assertNotAborted(options);
  const { convertWordToPdfWithLibreOffice } = await import(
    "./wordToPdfLibreOffice"
  );
  const blob = await convertWordToPdfWithLibreOffice(file, {
    signal: options.signal,
    onProgress: options.onProgress,
    pdf: {
      pageRange:
        options.wordPdfPageMode === "custom"
          ? options.wordPdfPageRange
          : undefined,
      imageDpi: options.wordPdfImageDpi,
      imageQuality: options.wordPdfImageQuality,
      exportBookmarks: options.wordPdfBookmarks,
      taggedPdf: options.wordPdfTagged,
    },
  });
  assertNotAborted(options);
  const output = await PDFDocument.load(await blob.arrayBuffer());
  return {
    blob,
    fileName: `${baseName(file.name)}.pdf`,
    message: "Your layout-preserving Word PDF is ready.",
    details: [
      `${output.getPageCount()} page${output.getPageCount() === 1 ? "" : "s"}`,
      "Converted by LibreOffice",
      options.wordPdfPageMode === "custom"
        ? `Exported pages ${options.wordPdfPageRange}`
        : "All document pages exported",
      `${options.wordPdfImageDpi || "Original"} image DPI · ${options.wordPdfImageQuality ?? 90}% image quality`,
      options.wordPdfBookmarks === false
        ? "Heading bookmarks disabled"
        : "Heading bookmarks enabled",
      options.wordPdfTagged === false ? "PDF tagging disabled" : "Tagged PDF enabled",
      "Source page sizes, typography, tables, images, headers, and footers retained",
      "Text and vectors remain selectable where the Word document supports them",
      "Processed locally in this browser",
      humanSize(blob.size),
    ],
  };
}

async function textFilesToPdf(
  files: File[],
  options: ProcessOptions = {},
): Promise<ProcessResult> {
  if (files.length === 1 && /\.pptx$/i.test(files[0].name))
    return pptxFileToPdf(files[0], options);
  if (files.length === 1 && /\.docx$/i.test(files[0].name))
    return docxFileToPdf(files[0], options);
  const text = (await Promise.all(files.map(readCompatibleDocument))).join(
    "\n\n",
  );
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let pageSize: [number, number] =
    String(options.pageSize ?? "A4").toLowerCase() === "letter"
      ? [612, 792]
      : [595, 842];
  if (
    String(options.pageOrientation ?? "portrait").toLowerCase() === "landscape"
  )
    pageSize = [pageSize[1], pageSize[0]];
  const margin = Math.min(96, Math.max(24, options.margin ?? 52));
  const fontSize = Math.min(14, Math.max(9, options.documentFontSize ?? 11));
  const maxWidth = pageSize[0] - margin * 2;
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, fontSize) > maxWidth && current) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    lines.push(current || " ");
  }
  let page = pdf.addPage(pageSize);
  let y = pageSize[1] - margin;
  if (options.pdfHeaderFooter !== false) {
    page.drawText("Nextgen Dlm Document", {
      x: margin,
      y,
      size: 16,
      font: bold,
      color: rgb(0.05, 0.09, 0.2),
    });
    y -= 30;
  }
  for (const line of lines) {
    if (y < margin) {
      page = pdf.addPage(pageSize);
      y = pageSize[1] - margin;
      if (options.pdfHeaderFooter !== false) {
        page.drawText("Nextgen Dlm Document", {
          x: margin,
          y,
          size: 12,
          font: bold,
          color: rgb(0.05, 0.09, 0.2),
        });
        y -= 24;
      }
    }
    page.drawText(line.slice(0, 180), {
      x: margin,
      y,
      size: fontSize,
      font,
      color: rgb(0.1, 0.12, 0.2),
    });
    y -= fontSize * 1.48;
  }
  if (options.pdfHeaderFooter !== false) {
    const pages = pdf.getPages();
    pages.forEach((currentPage, index) => {
      const label = `${index + 1} / ${pages.length}`;
      currentPage.drawText(label, {
        x: pageSize[0] - margin - font.widthOfTextAtSize(label, 8),
        y: Math.max(12, margin / 2),
        size: 8,
        font,
        color: rgb(0.4, 0.44, 0.52),
      });
    });
  }
  const blob = new Blob([exactArrayBuffer(await pdf.save())], {
    type: "application/pdf",
  });
  return {
    blob,
    fileName: `${baseName(files[0].name)}.pdf`,
    message: /\.docx$/i.test(files[0].name)
      ? "Your reflowed Word PDF is ready. Exact Word pagination is not guaranteed."
      : "Your document PDF is ready.",
    details: [
      `${pdf.getPageCount()} pages`,
      `${fontSize} pt body`,
      `${margin} pt margins`,
      options.pdfHeaderFooter === false
        ? "Clean pages"
        : "Header and page numbers",
      humanSize(blob.size),
    ],
  };
}

function parseDelimitedRows(text: string) {
  const source = text.replace(/\r\n?/g, "\n");
  const firstLine = source.split("\n", 1)[0] ?? "";
  const delimiter = firstLine.includes("\t")
    ? "\t"
    : (firstLine.match(/;/g)?.length ?? 0) >
        (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (character === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if (character === "\n" && !quoted) {
      row.push(cell);
      if (row.some((value) => value.length)) rows.push(row);
      row = [];
      cell = "";
    } else cell += character;
  }
  row.push(cell);
  if (row.some((value) => value.length)) rows.push(row);
  return rows;
}

function csvCell(value: string, delimiter: string, quoteAll: boolean) {
  return quoteAll || value.includes(delimiter) || /["\r\n]/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
}

function rowsToDelimited(
  rows: string[][],
  delimiter: string,
  quoteAll: boolean,
) {
  return rows
    .map((row) =>
      row
        .map((value) => csvCell(String(value), delimiter, quoteAll))
        .join(delimiter),
    )
    .join("\n");
}

function xmlEscape(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[character]!,
  );
}

async function mergedDocumentsToDocx(
  files: File[],
  options: ProcessOptions,
): Promise<ProcessResult> {
  const ordered =
    options.documentMergeOrder === "reverse" ? [...files].reverse() : files;
  const sources = await Promise.all(
    ordered.map(async (file) => ({
      file,
      text: await readCompatibleDocument(file),
    })),
  );
  const paragraphs: string[] = [];
  sources.forEach(({ file, text }, sourceIndex) => {
    if (sourceIndex && options.documentPageBreaks !== false)
      paragraphs.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    if (options.documentSectionTitles !== false)
      paragraphs.push(
        `<w:p><w:pPr><w:spacing w:after="240"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>${xmlEscape(baseName(file.name))}</w:t></w:r></w:p>`,
      );
    for (const line of text.replace(/\r/g, "").split("\n"))
      paragraphs.push(
        line
          ? `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`
          : "<w:p/>",
      );
  });
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
  );
  const blob = await zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  return {
    blob,
    fileName: "merged-documents.docx",
    message: `${files.length} documents combined into a real DOCX file.`,
    details: [
      `${files.length} sections`,
      options.documentPageBreaks === false
        ? "Continuous flow"
        : "Page break per section",
      humanSize(blob.size),
    ],
  };
}

async function processDocument(
  files: File[],
  operation: string,
  options: ProcessOptions = {},
): Promise<ProcessResult> {
  if (operation === "document-to-pdf") return textFilesToPdf(files, options);
  if (operation === "merge-text-docs") {
    return mergedDocumentsToDocx(files, options);
  }
  if (operation === "table-to-csv" && /\.xlsx$/i.test(files[0].name)) {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await files[0].arrayBuffer()) as never);
    const worksheets =
      options.documentSheet === "all"
        ? workbook.worksheets
        : workbook.worksheets.slice(0, 1);
    if (!worksheets.length)
      throw new Error("The workbook does not contain a readable worksheet.");
    const delimiter = options.documentDelimiter || ",";
    const quoteAll = options.documentQuoteMode === "all";
    const extracted = worksheets.map((worksheet) => {
      const rows: string[][] = [];
      worksheet.eachRow({ includeEmpty: true }, (row) => {
        const values: string[] = [];
        for (
          let column = 1;
          column <= Math.max(1, worksheet.columnCount);
          column += 1
        )
          values.push(row.getCell(column).text);
        rows.push(values);
      });
      const csv = rowsToDelimited(rows, delimiter, quoteAll);
      return {
        worksheet,
        csv: options.documentIncludeBom === false ? csv : `\uFEFF${csv}`,
      };
    });
    if (extracted.length > 1) {
      const archive = new JSZip();
      extracted.forEach(({ worksheet, csv }, index) =>
        archive.file(
          `${String(worksheet.name || `sheet-${index + 1}`).replace(/[\\/:*?"<>|]/g, "-")}.csv`,
          csv,
        ),
      );
      const blob = await archive.generateAsync({
        type: "blob",
        mimeType: "application/zip",
        compression: "DEFLATE",
      });
      return {
        blob,
        fileName: `${baseName(files[0].name)}-csv-sheets.zip`,
        message: `${extracted.length} worksheets were converted to CSV files.`,
        details: [
          `${extracted.length} CSV files`,
          `${delimiter === "\t" ? "Tab" : delimiter === ";" ? "Semicolon" : "Comma"} delimiter`,
          humanSize(blob.size),
        ],
      };
    }
    const worksheet = extracted[0].worksheet;
    const csv = extracted[0].csv;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    return {
      blob,
      fileName: `${baseName(files[0].name)}.csv`,
      text: csv,
      message: "The first XLSX worksheet was converted to CSV.",
      details: [
        `${worksheet.rowCount} rows`,
        `${worksheet.columnCount} columns`,
        humanSize(blob.size),
      ],
    };
  }

  const text = await readCompatibleDocument(files[0]);
  if (operation === "csv-to-excel") {
    const sourceRows = parseDelimitedRows(text);
    const rows = sourceRows.map((row, rowIndex) =>
      row.map((value) => {
        if (rowIndex === 0 || options.documentTypedCells === false)
          return value;
        const trimmed = value.trim();
        if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return Number(trimmed);
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
          const parsed = new Date(`${trimmed}T00:00:00`);
          if (!Number.isNaN(parsed.getTime())) return parsed;
        }
        return value;
      }),
    );
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const worksheetName = String(
      options.documentWorksheetName || "Converted CSV",
    )
      .replace(/[\\/:*?\[\]]/g, "-")
      .slice(0, 31);
    const worksheet = workbook.addWorksheet(worksheetName || "Converted CSV");
    worksheet.addRows(rows);
    if (rows.length) {
      worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      worksheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0AA36C" },
      };
      worksheet.columns.forEach((column) => {
        const columnIndex = Math.max(0, (column.number ?? 1) - 1);
        column.width = Math.min(
          42,
          Math.max(
            12,
            ...rows.map((row) => String(row[columnIndex] ?? "").length + 2),
          ),
        );
      });
      if (options.documentFreezeHeader !== false)
        worksheet.views = [{ state: "frozen", ySplit: 1 }];
      if (options.documentAutoFilter !== false)
        worksheet.autoFilter = {
          from: { row: 1, column: 1 },
          to: { row: 1, column: Math.max(1, rows[0].length) },
        };
    }
    const bytes = await workbook.xlsx.writeBuffer();
    const blob = new Blob([bytes as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    return {
      blob,
      fileName: `${baseName(files[0].name)}.xlsx`,
      message: "Your XLSX workbook is ready.",
      details: [
        `${rows.length} rows`,
        `${Math.max(0, ...rows.map((row) => row.length))} columns`,
        humanSize(blob.size),
      ],
    };
  }
  if (operation === "table-to-csv") {
    const delimiter = options.documentDelimiter || ",";
    const normalizedRows = parseDelimitedRows(text);
    const normalizedBody = rowsToDelimited(
      normalizedRows,
      delimiter,
      options.documentQuoteMode === "all",
    );
    const normalized =
      options.documentIncludeBom === false
        ? normalizedBody
        : `\uFEFF${normalizedBody}`;
    const blob = new Blob([normalized], { type: "text/csv;charset=utf-8" });
    return {
      blob,
      fileName: `${baseName(files[0].name)}.csv`,
      text: normalized,
      message: "Your CSV is ready.",
      details: [
        `${normalized.split(/\r?\n/).filter(Boolean).length} rows`,
        humanSize(blob.size),
      ],
    };
  }
  throw new Error(
    "This document operation is not available in the current browser engine.",
  );
}

function encodeWav(audioBuffer: AudioBuffer) {
  const channels = Math.min(2, audioBuffer.numberOfChannels);
  const length = audioBuffer.length * channels * 2 + 44;
  const buffer = new ArrayBuffer(length);
  const view = new DataView(buffer);
  const writeString = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1)
      view.setUint8(offset + index, value.charCodeAt(index));
  };
  writeString(0, "RIFF");
  view.setUint32(4, length - 8, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, audioBuffer.sampleRate, true);
  view.setUint32(28, audioBuffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, length - 44, true);
  const channelData = Array.from({ length: channels }, (_, index) =>
    audioBuffer.getChannelData(index),
  );
  let offset = 44;
  for (let index = 0; index < audioBuffer.length; index += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][index]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true,
      );
      offset += 2;
    }
  }
  return buffer;
}

function stretchAudioPreservingPitch(
  context: AudioContext,
  input: AudioBuffer,
  speed: number,
) {
  if (Math.abs(speed - 1) < 0.005) return input;
  const outputLength = Math.max(1, Math.round(input.length / speed));
  const output = context.createBuffer(
    input.numberOfChannels,
    outputLength,
    input.sampleRate,
  );
  const frameSize = 2048;
  const synthesisHop = 512;
  const analysisHop = synthesisHop * speed;
  const window = Float32Array.from(
    { length: frameSize },
    (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (frameSize - 1)),
  );
  for (let channel = 0; channel < input.numberOfChannels; channel += 1) {
    const source = input.getChannelData(channel);
    const rendered = new Float32Array(outputLength);
    const weights = new Float32Array(outputLength);
    let sourcePosition = 0;
    for (
      let outputPosition = 0;
      outputPosition < outputLength;
      outputPosition += synthesisHop
    ) {
      const sourceOffset = Math.round(sourcePosition);
      for (let frame = 0; frame < frameSize; frame += 1) {
        const sourceIndex = sourceOffset + frame;
        const outputIndex = outputPosition + frame;
        if (sourceIndex >= source.length || outputIndex >= outputLength) break;
        const weight = window[frame];
        rendered[outputIndex] += source[sourceIndex] * weight;
        weights[outputIndex] += weight;
      }
      sourcePosition += analysisHop;
    }
    for (let index = 0; index < outputLength; index += 1)
      if (weights[index] > 0.0001) rendered[index] /= weights[index];
    output.copyToChannel(rendered, channel);
  }
  return output;
}

function applyAudioEnvelope(
  parameter: AudioParam,
  duration: number,
  peak: number,
  fadeIn: number,
  fadeOut: number,
  curve: string,
) {
  const safeIn = Math.min(Math.max(0, fadeIn), duration / 2);
  const safeOut = Math.min(Math.max(0, fadeOut), duration / 2);
  parameter.cancelScheduledValues(0);
  parameter.setValueAtTime(safeIn > 0 ? 0 : peak, 0);
  if (safeIn > 0) {
    if (curve === "equal-power")
      parameter.setValueCurveAtTime(
        Float32Array.from(
          { length: 64 },
          (_, index) => peak * Math.sin((index / 63) * (Math.PI / 2)),
        ),
        0,
        safeIn,
      );
    else parameter.linearRampToValueAtTime(peak, safeIn);
  }
  parameter.setValueAtTime(peak, Math.max(safeIn, duration - safeOut));
  if (safeOut > 0) {
    if (curve === "equal-power")
      parameter.setValueCurveAtTime(
        Float32Array.from(
          { length: 64 },
          (_, index) => peak * Math.cos((index / 63) * (Math.PI / 2)),
        ),
        duration - safeOut,
        safeOut,
      );
    else parameter.linearRampToValueAtTime(0, duration);
  }
}

function audioPeakDb(buffer: AudioBuffer) {
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const samples = buffer.getChannelData(channel);
    for (let index = 0; index < samples.length; index += 1)
      peak = Math.max(peak, Math.abs(samples[index]));
  }
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

async function processPurposeBuiltAudio(
  file: File,
  operation: string,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const AudioContextClass =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextClass)
    throw new Error("Audio processing is unavailable in this browser.");
  const context = new AudioContextClass();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    await context.close();
    throw new Error(
      "The browser could not decode this media file's audio track.",
    );
  }
  assertNotAborted(options);
  reportProgress(options, 24);

  const ranged = ["audio-trim", "audio-ringtone"].includes(operation);
  const trimStart = ranged
    ? Math.min(
        Math.max(0, options.trimStartSeconds ?? 0),
        Math.max(0, decoded.duration - 0.05),
      )
    : 0;
  const available = Math.max(0.05, decoded.duration - trimStart);
  const trimDuration = ranged
    ? Math.min(
        available,
        Math.max(
          0.05,
          operation === "audio-ringtone"
            ? Math.min(30, options.trimSeconds ?? 30)
            : (options.trimSeconds ?? 30),
        ),
      )
    : decoded.duration;

  let sourceBuffer = decoded;
  if (operation === "audio-reverse") {
    const reversed = context.createBuffer(
      decoded.numberOfChannels,
      decoded.length,
      decoded.sampleRate,
    );
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1)
      reversed.copyToChannel(
        Float32Array.from(decoded.getChannelData(channel)).reverse(),
        channel,
      );
    sourceBuffer = reversed;
  }

  const speed =
    operation === "audio-speed"
      ? Math.min(2, Math.max(0.5, options.speed ?? 1.25))
      : 1;
  const preservePitch =
    operation === "audio-speed" && options.audioPreservePitch !== false;
  if (preservePitch)
    sourceBuffer = stretchAudioPreservingPitch(context, sourceBuffer, speed);
  const playbackRate = preservePitch ? 1 : speed;
  const converter = operation === "audio-convert";
  const ringtone = operation === "audio-ringtone";
  const ringtonePreset = options.audioRingtonePreset ?? "iphone";
  const sampleRate = converter
    ? Math.min(
        48_000,
        Math.max(16_000, Math.round(options.audioSampleRate ?? 44_100)),
      )
    : ringtone
      ? ringtonePreset === "android"
        ? 48_000
        : 44_100
      : sourceBuffer.sampleRate;
  const channels = converter
    ? Math.min(
        2,
        Math.max(
          1,
          Math.round(
            options.audioChannels ?? Math.min(2, sourceBuffer.numberOfChannels),
          ),
        ),
      )
    : ringtone
      ? ringtonePreset === "universal"
        ? Math.min(2, sourceBuffer.numberOfChannels)
        : 1
      : sourceBuffer.numberOfChannels;
  const sourceOffset = preservePitch ? 0 : trimStart;
  const sourceDuration = preservePitch
    ? sourceBuffer.duration
    : ranged
      ? trimDuration
      : sourceBuffer.duration;
  const outputDuration = sourceDuration / playbackRate;
  const frameCount = Math.max(1, Math.round(outputDuration * sampleRate));
  const offline = new OfflineAudioContext(channels, frameCount, sampleRate);
  const source = offline.createBufferSource();
  source.buffer = sourceBuffer;
  source.playbackRate.value = playbackRate;
  let lastNode: AudioNode = source;

  if (
    ["audio-volume", "audio-fade", "audio-trim", "audio-ringtone"].includes(
      operation,
    )
  ) {
    const gain = offline.createGain();
    const peak =
      operation === "audio-volume"
        ? Math.min(3, Math.max(0.1, options.volume ?? 1.5))
        : operation === "audio-ringtone"
          ? Math.min(2, Math.max(0.5, options.audioRingtoneGain ?? 1.15))
          : 1;
    const fadeIn =
      operation === "audio-fade"
        ? (options.audioFadeIn ?? 1.5)
        : operation === "audio-trim" || operation === "audio-ringtone"
          ? (options.audioTrimFadeIn ?? 0.15)
          : 0;
    const fadeOut =
      operation === "audio-fade"
        ? (options.audioFadeOut ?? 2)
        : operation === "audio-trim" || operation === "audio-ringtone"
          ? (options.audioTrimFadeOut ?? 0.2)
          : 0;
    applyAudioEnvelope(
      gain.gain,
      outputDuration,
      peak,
      fadeIn,
      fadeOut,
      options.audioFadeCurve ?? "equal-power",
    );
    lastNode.connect(gain);
    lastNode = gain;
  }
  if (operation === "audio-volume" && options.audioLimiter !== false) {
    const limiter = offline.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    lastNode.connect(limiter);
    lastNode = limiter;
  }
  lastNode.connect(offline.destination);
  source.start(0, sourceOffset, sourceDuration);
  const result = await offline.startRendering();
  assertNotAborted(options);
  reportProgress(options, 82);

  const blob = new Blob([encodeWav(result)], { type: "audio/wav" });
  const outputPeak = audioPeakDb(result);
  await context.close();
  return {
    blob,
    fileName: `${baseName(file.name)}-${operation}.wav`,
    message:
      operation === "audio-ringtone"
        ? "Your ringtone-ready clip is ready."
        : operation === "audio-trim"
          ? "Your precise audio selection is ready."
          : "Your browser-encoded audio is ready.",
    details: [
      `${result.duration.toFixed(2)} seconds`,
      `${result.sampleRate} Hz · 16-bit PCM`,
      result.numberOfChannels === 1
        ? "Mono"
        : `${result.numberOfChannels} channels`,
      ...(ranged ? [`Starts at ${trimStart.toFixed(2)} seconds`] : []),
      ...(ringtone ? [`${ringtonePreset} phone profile`] : []),
      ...(operation === "audio-speed"
        ? [
            `${speed.toFixed(2)}× speed`,
            preservePitch
              ? "Granular pitch preservation"
              : "Natural pitch shift",
          ]
        : []),
      ...(operation === "audio-volume"
        ? [
            options.audioLimiter !== false
              ? "Peak limiter enabled"
              : "Limiter disabled",
            `Output peak ${Number.isFinite(outputPeak) ? outputPeak.toFixed(1) : "−∞"} dBFS`,
          ]
        : []),
      ...(operation === "audio-fade"
        ? [
            `${Number(options.audioFadeIn ?? 1.5).toFixed(1)}s in · ${Number(options.audioFadeOut ?? 2).toFixed(1)}s out`,
          ]
        : []),
      `${humanSize(file.size)} → ${humanSize(blob.size)}`,
    ],
    data: {
      duration: result.duration,
      sampleRate: result.sampleRate,
      channels: result.numberOfChannels,
      peakDb: outputPeak,
      preservePitch,
      limiter: operation === "audio-volume" && options.audioLimiter !== false,
    },
  };
}

async function processAudio(
  file: File,
  operation: string,
  options: ProcessOptions,
): Promise<ProcessResult> {
  if (
    [
      "audio-convert",
      "audio-trim",
      "audio-speed",
      "audio-volume",
      "audio-reverse",
      "audio-fade",
      "audio-ringtone",
    ].includes(operation)
  )
    return processPurposeBuiltAudio(file, operation, options);
  const AudioContextClass =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextClass)
    throw new Error("Audio processing is unavailable in this browser.");
  const context = new AudioContextClass();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    await context.close();
    throw new Error(
      "The browser could not decode this media file's audio track.",
    );
  }
  let result = decoded;
  if (operation === "audio-reverse") {
    const reversed = context.createBuffer(
      decoded.numberOfChannels,
      decoded.length,
      decoded.sampleRate,
    );
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1)
      reversed.copyToChannel(
        Float32Array.from(decoded.getChannelData(channel)).reverse(),
        channel,
      );
    result = reversed;
  }
  const mediaExtraction = operation === "media-to-audio";
  const selectedMediaRange =
    mediaExtraction && options.mediaAudioRange === "selection";
  const trimStart = selectedMediaRange
    ? Math.min(
        Math.max(0, options.trimStartSeconds ?? 0),
        Math.max(0, decoded.duration - 0.05),
      )
    : 0;
  const availableDuration = Math.max(0.05, decoded.duration - trimStart);
  const trimSeconds =
    operation === "audio-trim"
      ? Math.min(decoded.duration, options.trimSeconds ?? 30)
      : selectedMediaRange
        ? Math.min(
            availableDuration,
            Math.max(0.05, options.trimSeconds ?? availableDuration),
          )
        : decoded.duration;
  const speed =
    operation === "audio-speed"
      ? Math.min(2, Math.max(0.5, options.speed ?? 1.25))
      : 1;
  if (
    trimStart > 0 ||
    trimSeconds < decoded.duration ||
    speed !== 1 ||
    mediaExtraction ||
    ["audio-compress", "audio-volume", "audio-fade", "audio-ringtone"].includes(
      operation,
    )
  ) {
    const compact = operation === "audio-compress";
    const bitrate = Math.min(320, Math.max(32, options.bitrate ?? 128));
    const sampleRate = compact
      ? bitrate <= 64
        ? 16_000
        : bitrate <= 128
          ? 22_050
          : 32_000
      : mediaExtraction
        ? Math.min(
            48_000,
            Math.max(16_000, Math.round(options.audioSampleRate ?? 44_100)),
          )
        : decoded.sampleRate;
    const channels = compact
      ? 1
      : mediaExtraction
        ? Math.min(
            2,
            Math.max(
              1,
              Math.round(
                options.audioChannels ?? Math.min(2, decoded.numberOfChannels),
              ),
            ),
          )
        : decoded.numberOfChannels;
    const renderSeconds =
      operation === "audio-ringtone"
        ? Math.min(30, decoded.duration)
        : trimSeconds;
    const frameCount = Math.max(
      1,
      Math.round((renderSeconds * sampleRate) / speed),
    );
    const offline = new OfflineAudioContext(channels, frameCount, sampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = speed;
    if (["audio-volume", "audio-fade"].includes(operation)) {
      const gain = offline.createGain();
      if (operation === "audio-volume")
        gain.gain.value = Math.min(3, Math.max(0.1, options.volume ?? 1.5));
      else {
        const fade = Math.min(2.5, renderSeconds / 4);
        gain.gain.setValueAtTime(0, 0);
        gain.gain.linearRampToValueAtTime(1, fade);
        gain.gain.setValueAtTime(1, Math.max(fade, renderSeconds - fade));
        gain.gain.linearRampToValueAtTime(0, renderSeconds);
      }
      source.connect(gain);
      gain.connect(offline.destination);
    } else source.connect(offline.destination);
    source.start(0, trimStart, renderSeconds);
    result = await offline.startRendering();
  }
  const blob = new Blob([encodeWav(result)], { type: "audio/wav" });
  await context.close();
  return {
    blob,
    fileName: mediaExtraction
      ? `${baseName(file.name)}-audio.wav`
      : `${baseName(file.name)}-${operation}.wav`,
    message:
      operation === "audio-compress"
        ? "Your compact mono audio copy is ready."
        : mediaExtraction
          ? "Your extracted PCM audio track is ready."
          : "Your browser-encoded audio is ready.",
    details: [
      `${result.duration.toFixed(1)} seconds`,
      `${result.sampleRate} Hz`,
      ...(operation === "audio-compress"
        ? [`${options.bitrate ?? 128} kbps quality profile`]
        : []),
      ...(mediaExtraction
        ? [
            options.mediaAudioRange === "selection"
              ? `Selection starts at ${trimStart.toFixed(1)} seconds`
              : "Full audio track",
          ]
        : []),
      result.numberOfChannels === 1
        ? "Mono"
        : `${result.numberOfChannels} channels`,
      `${humanSize(file.size)} → ${humanSize(blob.size)}`,
    ],
  };
}

async function captureVideo(
  file: File,
  operation: string,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.muted = true;
  video.defaultMuted = true;
  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () =>
      reject(new Error("The browser could not open this video."));
  });
  const sourceDuration =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : 3.2;
  const seek = async (time: number) => {
    const next = Math.min(
      Math.max(0, time),
      Math.max(0, sourceDuration - 0.001),
    );
    if (Math.abs(video.currentTime - next) < 0.002) return;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = next;
    });
  };
  const usesSelection =
    operation === "video-trim" || options.videoTrimEnabled === true;
  const trimStart = usesSelection
    ? Math.min(
        Math.max(0, options.trimStartSeconds ?? 0),
        Math.max(0, sourceDuration - 0.1),
      )
    : 0;

  if (operation === "video-speed") {
    const initialSpeed =
      options.videoSpeedMode === "ramp"
        ? (options.videoSpeedStart ?? 0.75)
        : (options.speed ?? 1.25);
    video.playbackRate = Math.min(3, Math.max(0.25, initialSpeed));
    video.preservesPitch = options.videoPreservePitch !== false;
  }

  if (operation === "video-preview") {
    const thumbnailTime = Math.min(
      Math.max(0, options.thumbnailTime ?? Math.min(1, sourceDuration / 5)),
      Math.max(0, sourceDuration - 0.001),
    );
    await seek(thumbnailTime);
    const sourceAspect = video.videoWidth / Math.max(1, video.videoHeight);
    const requestedAspect = String(options.thumbnailAspect ?? "source");
    const targetAspect =
      requestedAspect === "16:9"
        ? 16 / 9
        : requestedAspect === "1:1"
          ? 1
          : requestedAspect === "9:16"
            ? 9 / 16
            : sourceAspect;
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = video.videoWidth;
    let sourceHeight = video.videoHeight;
    if (sourceAspect > targetAspect) {
      sourceWidth = Math.round(sourceHeight * targetAspect);
      sourceX = Math.round((video.videoWidth - sourceWidth) / 2);
    } else if (sourceAspect < targetAspect) {
      sourceHeight = Math.round(sourceWidth / targetAspect);
      sourceY = Math.round((video.videoHeight - sourceHeight) / 2);
    }
    const outputWidth = Math.min(
      1920,
      Math.max(320, Math.round(options.thumbnailWidth ?? 1280)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = outputWidth;
    canvas.height = Math.max(1, Math.round(outputWidth / targetAspect));
    const thumbnailContext = canvas.getContext("2d");
    if (!thumbnailContext) throw new Error("Thumbnail canvas is unavailable.");
    thumbnailContext.drawImage(
      video,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const overlay = String(options.thumbnailOverlay ?? "").trim();
    if (overlay) {
      const fontSize = Math.max(24, Math.round(canvas.width * 0.052));
      const padding = Math.round(fontSize * 0.55);
      thumbnailContext.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
      thumbnailContext.textBaseline = "middle";
      const textWidth = Math.min(
        canvas.width - padding * 2,
        thumbnailContext.measureText(overlay).width,
      );
      const boxHeight = fontSize + padding;
      const y =
        options.thumbnailOverlayPosition === "top"
          ? padding
          : canvas.height - boxHeight - padding;
      thumbnailContext.fillStyle = "rgba(5, 11, 27, .78)";
      thumbnailContext.fillRect(
        padding,
        y,
        textWidth + padding * 1.25,
        boxHeight,
      );
      thumbnailContext.fillStyle = "#ffffff";
      thumbnailContext.fillText(
        overlay.slice(0, 70),
        padding * 1.6,
        y + boxHeight / 2,
        canvas.width - padding * 3,
      );
    }
    const blob = await canvasToBlob(canvas, "image/png");
    URL.revokeObjectURL(url);
    return {
      blob,
      fileName: `${baseName(file.name)}-preview.png`,
      previewUrl: URL.createObjectURL(blob),
      message: "A video preview frame is ready.",
      details: [
        `${canvas.width} × ${canvas.height} px`,
        `Captured at ${thumbnailTime.toFixed(2)} seconds`,
        requestedAspect === "source"
          ? "Source aspect ratio"
          : `${requestedAspect} crop`,
        ...(overlay ? ["Text overlay applied"] : []),
        humanSize(blob.size),
      ],
    };
  }

  if (operation === "video-to-gif") {
    const frames: ImageBitmap[] = [];
    const gifStart = Math.min(
      Math.max(0, options.trimStartSeconds ?? 0),
      Math.max(0, sourceDuration - 0.1),
    );
    const sampleDuration = Math.min(
      Math.max(0.5, options.trimSeconds ?? 3),
      sourceDuration - gifStart,
    );
    const fps = Math.min(15, Math.max(4, Math.round(options.gifFps ?? 10)));
    const frameCount = Math.min(
      60,
      Math.max(2, Math.round(sampleDuration * fps)),
    );
    for (let index = 0; index < frameCount; index += 1) {
      assertNotAborted(options);
      await seek(gifStart + sampleDuration * (index / frameCount));
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")?.drawImage(video, 0, 0);
      frames.push(await createImageBitmap(canvas));
      reportProgress(options, 20 + ((index + 1) / frameCount) * 55);
    }
    URL.revokeObjectURL(url);
    return encodeGifFromBitmaps(
      frames,
      `${baseName(file.name)}-animated.gif`,
      Math.round(1000 / fps),
      options.gifLoop ?? 0,
      options.gifWidth ?? 480,
      options.gifColors ?? 128,
    );
  }

  const capturable = video as HTMLVideoElement & {
    captureStream?: () => MediaStream;
    mozCaptureStream?: () => MediaStream;
  };
  const sourceStream =
    capturable.captureStream?.() ?? capturable.mozCaptureStream?.();
  if (!sourceStream || typeof MediaRecorder === "undefined") {
    URL.revokeObjectURL(url);
    throw new Error("Real-time video export is not supported by this browser.");
  }
  const requestedHeight = Math.round(options.videoHeight ?? 0);
  const targetHeight =
    requestedHeight > 0
      ? Math.min(video.videoHeight, Math.max(240, requestedHeight))
      : video.videoHeight;
  const targetWidth = Math.max(
    2,
    Math.round(
      (video.videoWidth * targetHeight) / Math.max(1, video.videoHeight) / 2,
    ) * 2,
  );
  const fps = Math.min(60, Math.max(12, Math.round(options.videoFps ?? 30)));
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = Math.max(2, Math.round(targetHeight / 2) * 2);
  const context = canvas.getContext("2d");
  const canvasCapture = canvas.captureStream?.bind(canvas);
  if (!context || !canvasCapture) {
    sourceStream.getTracks().forEach((track) => track.stop());
    URL.revokeObjectURL(url);
    throw new Error("Canvas video export is not supported by this browser.");
  }
  const stream = canvasCapture(fps);
  const rangedMute =
    operation === "video-mute" && options.videoMuteMode === "range";
  const includeAudio =
    (operation !== "video-mute" || rangedMute) &&
    options.videoIncludeAudio !== false;
  let audioProcessingContext: AudioContext | null = null;
  let rangeGain: GainNode | null = null;
  if (includeAudio && sourceStream.getAudioTracks().length) {
    const AudioContextClass =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioContextClass) {
      audioProcessingContext = new AudioContextClass();
      const mediaSource =
        audioProcessingContext.createMediaElementSource(video);
      const audioGain = audioProcessingContext.createGain();
      audioGain.gain.value =
        rangedMute && (options.trimStartSeconds ?? 0) <= 0 ? 0 : 1;
      if (rangedMute) rangeGain = audioGain;
      const destination = audioProcessingContext.createMediaStreamDestination();
      mediaSource.connect(audioGain);
      audioGain.connect(destination);
      destination.stream
        .getAudioTracks()
        .forEach((track) => stream.addTrack(track));
    } else {
      sourceStream.getAudioTracks().forEach((track) => stream.addTrack(track));
    }
  }
  const codec = String(options.videoCodec ?? "auto");
  const candidates =
    codec === "vp8"
      ? ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp8", "video/webm"]
      : codec === "vp9"
        ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp9", "video/webm"]
        : [
            "video/webm;codecs=vp9,opus",
            "video/webm;codecs=vp8,opus",
            "video/webm;codecs=vp9",
            "video/webm;codecs=vp8",
            "video/webm",
          ];
  const mimeType =
    candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  const chunks: BlobPart[] = [];
  const sourceRangeDuration = usesSelection
    ? Math.min(sourceDuration - trimStart, options.trimSeconds ?? 10)
    : sourceDuration;
  const rampStart = Math.min(
    3,
    Math.max(0.25, options.videoSpeedStart ?? 0.75),
  );
  const rampEnd = Math.min(3, Math.max(0.25, options.videoSpeedEnd ?? 1.5));
  const rampDuration =
    Math.abs(rampEnd - rampStart) < 0.001
      ? sourceRangeDuration / rampStart
      : (sourceRangeDuration * (Math.log(rampEnd) - Math.log(rampStart))) /
        (rampEnd - rampStart);
  const exportDuration =
    operation === "video-speed"
      ? options.videoSpeedMode === "ramp"
        ? rampDuration
        : sourceRangeDuration / video.playbackRate
      : sourceRangeDuration;
  let bitrateKbps = Math.min(
    20_000,
    Math.max(
      250,
      Math.round(
        options.videoBitrateKbps ??
          (operation === "video-compress" ? 900 : 2200),
      ),
    ),
  );
  if (
    operation === "video-compress" &&
    options.videoCompressionMode === "target" &&
    Number(options.videoTargetSizeMb) > 0
  ) {
    const availableKbps =
      (Number(options.videoTargetSizeMb) * 8192) /
        Math.max(0.25, exportDuration) -
      (includeAudio ? 128 : 0);
    bitrateKbps = Math.min(20_000, Math.max(250, Math.round(availableKbps)));
  }
  const recorderOptions: MediaRecorderOptions = {
    videoBitsPerSecond: bitrateKbps * 1000,
  };
  if (mimeType) recorderOptions.mimeType = mimeType;
  if (includeAudio && stream.getAudioTracks().length)
    recorderOptions.audioBitsPerSecond = 128_000;
  const recorder = new MediaRecorder(stream, recorderOptions);
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const completed = new Promise<void>((resolve, reject) => {
    recorder.onerror = () =>
      reject(new Error("The browser stopped the video export."));
    recorder.onstop = () => resolve();
  });
  await seek(trimStart);
  assertNotAborted(options);
  reportProgress(options, 24);
  let drawing = true;
  const drawFrame = () => {
    if (!drawing) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    requestAnimationFrame(drawFrame);
  };
  drawFrame();
  recorder.start(250);
  await video.play();
  const muteStart = Math.min(
    Math.max(0, options.trimStartSeconds ?? 0),
    sourceDuration,
  );
  const muteEnd = Math.min(
    sourceDuration,
    muteStart + Math.max(0.1, options.trimSeconds ?? 5),
  );
  const muteFade = Math.min(1, Math.max(0, options.videoMuteFade ?? 0.15));
  const progressTimer = window.setInterval(() => {
    const sourceProgress = Math.min(
      1,
      Math.max(
        0,
        (video.currentTime - trimStart) / Math.max(0.1, sourceRangeDuration),
      ),
    );
    if (operation === "video-speed" && options.videoSpeedMode === "ramp") {
      video.playbackRate = rampStart + (rampEnd - rampStart) * sourceProgress;
    }
    if (rangeGain) {
      const time = video.currentTime;
      const gain =
        time < muteStart - muteFade || time > muteEnd + muteFade
          ? 1
          : time < muteStart
            ? muteFade > 0
              ? (muteStart - time) / muteFade
              : 0
            : time <= muteEnd
              ? 0
              : muteFade > 0
                ? (time - muteEnd) / muteFade
                : 1;
      rangeGain.gain.setValueAtTime(
        Math.min(1, Math.max(0, gain)),
        audioProcessingContext?.currentTime ?? 0,
      );
    }
    reportProgress(options, 24 + Math.min(68, sourceProgress * 68));
  }, 180);
  const stopTimer = window.setTimeout(
    () => {
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
    },
    Math.max(300, exportDuration * 1000),
  );
  const abortHandler = () => {
    video.pause();
    if (recorder.state !== "inactive") recorder.stop();
  };
  options.signal?.addEventListener("abort", abortHandler, { once: true });
  video.onended = () => {
    if (recorder.state !== "inactive") recorder.stop();
  };
  await completed;
  drawing = false;
  window.clearInterval(progressTimer);
  window.clearTimeout(stopTimer);
  options.signal?.removeEventListener("abort", abortHandler);
  assertNotAborted(options);
  stream.getTracks().forEach((track) => track.stop());
  sourceStream.getTracks().forEach((track) => track.stop());
  if (audioProcessingContext) await audioProcessingContext.close();
  URL.revokeObjectURL(url);
  const blob = new Blob(chunks, { type: mimeType || "video/webm" });
  const suffix =
    operation === "video-compress"
      ? "compressed"
      : operation === "video-convert"
        ? "converted"
        : operation === "video-trim"
          ? "trimmed"
          : operation.replace("video-", "");
  return {
    blob,
    fileName: `${baseName(file.name)}-${suffix}.webm`,
    message: "Your browser-encoded WebM video is ready.",
    details: [
      `${exportDuration.toFixed(1)} seconds`,
      `${canvas.width} × ${canvas.height} px at ${fps} fps`,
      `${bitrateKbps} kbps video profile`,
      rangedMute
        ? `Audio muted from ${muteStart.toFixed(1)}s to ${muteEnd.toFixed(1)}s`
        : includeAudio && stream.getAudioTracks().length
          ? "Audio track included"
          : "No audio track",
      `${humanSize(file.size)} → ${humanSize(blob.size)}`,
      mimeType || "video/webm",
    ],
  };
}

type ArchiveEntryReport = {
  name: string;
  originalName: string;
  size: number;
  directory: boolean;
  hidden: boolean;
  suspicious: boolean;
  type: string;
};

function archiveEntryType(name: string) {
  const match = name.toLowerCase().match(/\.([a-z0-9]{1,12})$/);
  return match?.[1] || "other";
}

function isHiddenArchivePath(name: string) {
  return name.split("/").some((part) => part.startsWith(".") && part !== ".");
}

function isSuspiciousArchivePath(name: string) {
  const normalized = name.replace(/\\/g, "/");
  return (
    normalized.startsWith("/") ||
    /^[a-z]:\//i.test(normalized) ||
    normalized.split("/").includes("..") ||
    normalized.includes("\0")
  );
}

function matchesArchivePattern(name: string, pattern = "*") {
  const filters = pattern
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (!filters.length || filters.includes("*")) return true;
  const lower = name.toLowerCase();
  return filters.some((filter) => {
    if (filter.startsWith("*.")) return lower.endsWith(filter.slice(1));
    if (filter.startsWith(".")) return lower.endsWith(filter);
    return lower.includes(filter.replaceAll("*", ""));
  });
}

function archiveOutputName(name: string, flatten: boolean) {
  if (!flatten) return name;
  return name.replace(/\\/g, "/").split("/").filter(Boolean).pop() || "file";
}

async function archiveReports(archive: JSZip) {
  return Promise.all(
    Object.values(archive.files).map(async (entry) => {
      const originalName =
        (entry as typeof entry & { unsafeOriginalName?: string })
          .unsafeOriginalName || entry.name;
      const blob = entry.dir ? undefined : await entry.async("blob");
      return {
        name: entry.name,
        originalName,
        size: blob?.size || 0,
        directory: entry.dir,
        hidden: isHiddenArchivePath(originalName),
        suspicious: isSuspiciousArchivePath(originalName),
        type: entry.dir ? "folder" : archiveEntryType(entry.name),
      } satisfies ArchiveEntryReport;
    }),
  );
}

async function extractZip(
  file: File,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const archive = await JSZip.loadAsync(file);
  const reports = await archiveReports(archive);
  const pattern = options.archivePattern || "*";
  const skipUnsafe = options.archiveSkipUnsafe !== false;
  const selectedReports = reports.filter(
    (entry) =>
      !entry.directory &&
      matchesArchivePattern(entry.name, pattern) &&
      (!skipUnsafe || !entry.suspicious),
  );
  if (!selectedReports.length)
    throw new Error("No safe archive files matched the extraction filter.");
  const extractedEntries = await Promise.all(
    selectedReports.map(async (report, index) => ({
      report,
      content: await archive.files[report.name].async("blob").then((content) => {
        reportProgress(options, 24 + ((index + 1) / selectedReports.length) * 48);
        assertNotAborted(options);
        return content;
      }),
    })),
  );
  const output = new JSZip();
  const usedNames = new Set<string>();
  for (const { report, content } of extractedEntries) {
    let outputName = archiveOutputName(
      report.name,
      options.archiveFlattenFolders === true,
    );
    if (usedNames.has(outputName)) {
      const extensionIndex = outputName.lastIndexOf(".");
      const stem = extensionIndex > 0 ? outputName.slice(0, extensionIndex) : outputName;
      const extension = extensionIndex > 0 ? outputName.slice(extensionIndex) : "";
      let counter = 2;
      while (usedNames.has(`${stem}-${counter}${extension}`)) counter += 1;
      outputName = `${stem}-${counter}${extension}`;
    }
    usedNames.add(outputName);
    output.file(outputName, content);
  }
  const blob = await output.generateAsync(
    { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } },
    (metadata) => reportProgress(options, 74 + metadata.percent * 0.2),
  );
  const suspicious = reports.filter((entry) => entry.suspicious).length;
  return {
    blob,
    fileName: `${baseName(file.name)}-extracted.zip`,
    message: `${selectedReports.length} selected archive files are ready.`,
    details: [
      `${selectedReports.length} of ${reports.filter((entry) => !entry.directory).length} files`,
      options.archiveFlattenFolders ? "Folder paths flattened" : "Folder paths preserved",
      suspicious ? `${suspicious} unsafe path${suspicious === 1 ? "" : "s"} blocked` : "No unsafe paths found",
      humanSize(blob.size),
    ],
    items: extractedEntries.map(({ report, content }) => ({
      name: archiveOutputName(report.name, options.archiveFlattenFolders === true),
      size: content.size,
    })),
    data: {
      mode: "extract",
      pattern,
      totalEntries: reports.length,
      extractedFiles: selectedReports.length,
      suspiciousPaths: reports.filter((entry) => entry.suspicious).map((entry) => entry.originalName),
      entries: reports,
    },
  };
}

async function createZip(
  files: File[],
  options: ProcessOptions,
): Promise<ProcessResult> {
  const archive = new JSZip();
  const preserveFolders = options.archivePreserveFolders !== false;
  const paths = files.map((file) => {
    const relativePath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name;
    return preserveFolders ? relativePath : archiveOutputName(relativePath, true);
  });
  files.forEach((file, index) => archive.file(paths[index], file));
  const level = Math.min(
    9,
    Math.max(0, Math.round(options.archiveCompressionLevel ?? 6)),
  );
  const manifest = {
    createdAt: new Date().toISOString(),
    compressionLevel: level,
    preserveFolders,
    files: files.map((file, index) => ({
      path: paths[index],
      size: file.size,
      type: file.type || "application/octet-stream",
    })),
  };
  if (options.archiveIncludeManifest !== false)
    archive.file("nextgen-manifest.json", JSON.stringify(manifest, null, 2));
  const blob = await archive.generateAsync(
    {
      type: "blob",
      compression: level === 0 ? "STORE" : "DEFLATE",
      compressionOptions: { level },
    },
    (metadata) => {
      assertNotAborted(options);
      reportProgress(options, 24 + metadata.percent * 0.68);
    },
  );
  const totalInputSize = files.reduce((total, file) => total + file.size, 0);
  return {
    blob,
    fileName: "nextgen-files.zip",
    message: `${files.length} files were packed into a ZIP archive.`,
    details: [
      `${files.length} source files`,
      `Compression level ${level}`,
      options.archiveIncludeManifest !== false ? "Manifest included" : "No manifest",
      `${humanSize(totalInputSize)} → ${humanSize(blob.size)}`,
    ],
    items: files.map((file, index) => ({ name: paths[index], size: file.size })),
    data: {
      mode: "create",
      manifest,
      manifestIncluded: options.archiveIncludeManifest !== false,
      compressionLevel: level,
      preserveFolders,
      totalInputSize,
      outputSize: blob.size,
    },
  };
}

async function inspectZip(
  file: File,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const archive = await JSZip.loadAsync(file);
  const reports = await archiveReports(archive);
  const visible = reports.filter(
    (entry) => options.archiveShowHidden === true || !entry.hidden,
  );
  const files = visible.filter((entry) => !entry.directory);
  const folders = visible.filter((entry) => entry.directory);
  const suspiciousPaths = options.archiveSafetyScan === false
    ? []
    : reports.filter((entry) => entry.suspicious).map((entry) => entry.originalName);
  const types = files.reduce<Record<string, { count: number; size: number }>>(
    (summary, entry) => {
      summary[entry.type] ||= { count: 0, size: 0 };
      summary[entry.type].count += 1;
      summary[entry.type].size += entry.size;
      return summary;
    },
    {},
  );
  const report = {
    archive: file.name,
    archiveSize: file.size,
    totalFiles: files.length,
    totalFolders: folders.length,
    unpackedSize: files.reduce((total, entry) => total + entry.size, 0),
    suspiciousPaths,
    hiddenEntriesExcluded:
      options.archiveShowHidden === true
        ? 0
        : reports.filter((entry) => entry.hidden).length,
    types,
    entries: visible,
  };
  const text = JSON.stringify(report, null, 2);
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  return {
    blob,
    fileName: `${baseName(file.name)}-inventory.json`,
    text,
    message: `${files.length} files and ${folders.length} folders mapped.`,
    details: [
      `${files.length} files`,
      `${folders.length} folders`,
      `${Object.keys(types).length} file types`,
      suspiciousPaths.length
        ? `${suspiciousPaths.length} suspicious path warning${suspiciousPaths.length === 1 ? "" : "s"}`
        : options.archiveSafetyScan === false
          ? "Safety scan disabled"
          : "No suspicious paths",
    ],
    items: files.map((entry) => ({ name: entry.name, size: entry.size })),
    data: { ...report, mode: "inspect" },
  };
}

export async function generateQrResult(
  value: string,
  options: {
    size?: number;
    margin?: number;
    correction?: "L" | "M" | "Q" | "H";
    dark?: string;
    light?: string;
    format?: "png" | "svg";
  } = {},
): Promise<ProcessResult> {
  const width = Math.min(1600, Math.max(256, options.size ?? 900));
  const margin = Math.min(10, Math.max(0, options.margin ?? 3));
  const correction = options.correction ?? "M";
  const dark = options.dark ?? "#0b1735";
  const light = options.light ?? "#ffffff";
  const source = value || "https://nextgendslm.com";
  if (options.format === "svg") {
    const svg = await QRCode.toString(source, {
      type: "svg",
      width,
      margin,
      errorCorrectionLevel: correction,
      color: { dark, light },
    });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    return {
      blob,
      fileName: "nextgen-qr-code.svg",
      previewUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      message: "Your scalable QR code is ready.",
      details: [
        `${width} × ${width} viewBox`,
        `${correction} correction`,
        humanSize(blob.size),
      ],
    };
  }
  const dataUrl = await QRCode.toDataURL(source, {
    width,
    margin,
    errorCorrectionLevel: correction,
    color: { dark, light },
  });
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return {
    blob,
    fileName: "nextgen-qr-code.png",
    previewUrl: dataUrl,
    message: "Your scannable QR code is ready.",
    details: [
      `${width} × ${width} px`,
      `${correction} correction`,
      humanSize(blob.size),
    ],
  };
}

export async function processLocalFiles(
  tool: ToolDefinition,
  files: File[],
  options: ProcessOptions = {},
): Promise<ProcessResult> {
  if (!files.length) throw new Error("Choose at least one file first.");
  assertNotAborted(options);
  reportProgress(options, 8);
  const operation = tool.operation;
  reportProgress(options, 18);
  let result: ProcessResult;
  if (operation === "image-color-picker")
    result = await inspectImageColors(files[0]);
  else if (operation === "video-metadata")
    result = await inspectVideoMetadata(files[0], options);
  else if (
    tool.category === "image" &&
    operation !== "image-to-pdf" &&
    operation !== "image-to-text"
  )
    result = await drawImageResult(files, operation, options);
  else if (operation === "image-to-pdf" || tool.category === "pdf")
    result = await processPdf(files, operation, options);
  else if (operation === "zip-extract")
    result = await extractZip(files[0], options);
  else if (operation === "zip-create") result = await createZip(files, options);
  else if (operation === "zip-inspect")
    result = await inspectZip(files[0], options);
  else if (
    [
      "table-to-csv",
      "csv-to-excel",
      "document-to-pdf",
      "merge-text-docs",
    ].includes(operation)
  )
    result = await processDocument(files, operation, options);
  else if (
    [
      "audio-compress",
      "audio-convert",
      "audio-trim",
      "audio-speed",
      "audio-volume",
      "audio-reverse",
      "audio-fade",
      "audio-ringtone",
      "media-to-audio",
    ].includes(operation)
  )
    result = await processAudio(files[0], operation, options);
  else if (operation.startsWith("video-"))
    result = await captureVideo(files[0], operation, options);
  else if (operation === "image-to-text") result = await ocrImage(files[0]);
  else
    throw new Error(
      "This format is not supported by the current local processing engine yet.",
    );
  assertNotAborted(options);
  reportProgress(options, 100);
  return result;
}

/* Reads plain text out of a resume or job description so the career workspaces can
   be filled from a file instead of by pasting. Runs entirely in the browser.
   Returns "" when the file carries no text layer (a scanned PDF, for example), so
   callers can say so rather than analysing an empty string. */
export async function extractDocumentText(file: File): Promise<string> {
  if (/\.pdf$/i.test(file.name)) {
    const pages = await extractPdfText(file);
    return pages.join("\n\n").trim();
  }
  if (/\.docx$/i.test(file.name)) {
    return (await readCompatibleDocument(file)).trim();
  }
  if (/\.(txt|md|markdown|csv)$/i.test(file.name)) {
    return (await file.text()).trim();
  }
  if (/\.(doc|pages|odt)$/i.test(file.name)) {
    throw new Error(
      `${file.name.split(".").pop()?.toUpperCase()} is not readable in the browser. Save as PDF or DOCX first.`,
    );
  }
  throw new Error("Unsupported file. Use PDF, DOCX, or TXT.");
}

export function downloadResult(result: ProcessResult) {
  const remoteAction = result.data?.actionUrl;
  const remoteUrl =
    (typeof remoteAction === "string" ? remoteAction : "") || result.previewUrl;
  if (!result.blob && !remoteUrl) return;
  const url = result.blob ? URL.createObjectURL(result.blob) : remoteUrl!;
  const anchor = document.createElement("a");
  anchor.href = url;
  if (result.fileName) anchor.download = result.fileName;
  if (!result.blob) {
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
  }
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  if (result.blob) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
