"use client";

import JSZip from "jszip";
import { degrees, PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import type { ToolDefinition } from "../data/tools";

export type ProcessResult = {
  blob?: Blob;
  fileName?: string;
  text?: string;
  previewUrl?: string;
  message: string;
  details?: string[];
  items?: { name: string; size: number }[];
  data?: Record<string, unknown>;
};

export type ProcessOptions = {
  quality?: number;
  bitrate?: number;
  width?: number;
  height?: number;
  watermark?: string;
  speed?: number;
  trimSeconds?: number;
  note?: string;
  volume?: number;
  frameDuration?: number;
};

function baseName(name: string) {
  return name.replace(/\.[^/.]+$/, "") || "result";
}

function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function exactArrayBuffer(bytes: Uint8Array) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The browser could not create the requested image.")), type, quality);
  });
}

async function loadBitmap(file: File) {
  if (/\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)) {
    try {
      const { default: heic2any } = await import("heic2any");
      const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
      return await createImageBitmap(Array.isArray(converted) ? converted[0] : converted);
    } catch {
      throw new Error("This HEIC file could not be decoded. Try a photo exported without Live Photo data.");
    }
  }
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error("This image format is not supported by your browser. Try PNG, JPG, or WebP.");
  }
}

async function encodeGifFromBitmaps(bitmaps: ImageBitmap[], fileName: string, delay = 650): Promise<ProcessResult> {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const width = 480;
  const height = 360;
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
    context.drawImage(bitmap, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    const rgba = context.getImageData(0, 0, width, height).data;
    const palette = quantize(rgba, 256, { format: "rgb444" });
    const indexed = applyPalette(rgba, palette, "rgb444");
    gif.writeFrame(indexed, width, height, { palette, delay, repeat: 0 });
  }
  gif.finish();
  const bytes = gif.bytes();
  const blob = new Blob([exactArrayBuffer(bytes)], { type: "image/gif" });
  return { blob, fileName, previewUrl: URL.createObjectURL(blob), message: "Your animated GIF is ready.", details: [`${bitmaps.length} frames`, `${width} × ${height} px`, humanSize(blob.size)] };
}

async function drawImageResult(files: File[], operation: string, options: ProcessOptions): Promise<ProcessResult> {
  const bitmaps = await Promise.all(files.map(loadBitmap));
  if (operation === "gif-maker") return encodeGifFromBitmaps(bitmaps, `${baseName(files[0].name)}-animated.gif`, Math.min(2000, Math.max(80, options.frameDuration ?? 450)));
  const source = bitmaps[0];
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas processing is unavailable in this browser.");

  let width = source.width;
  let height = source.height;
  const maxWidth = Math.max(1, options.width ?? 1600);
  const maxHeight = Math.max(1, options.height ?? 1200);

  if (operation === "resize-image") {
    const ratio = Math.min(maxWidth / width, maxHeight / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  } else if (["crop-image", "favicon", "social-resize", "passport"].includes(operation)) {
    width = operation === "favicon" ? 256 : operation === "social-resize" ? 1080 : operation === "passport" ? 600 : Math.min(source.width, source.height);
    height = width;
  } else if (operation === "collage") {
    const cell = 700;
    const columns = Math.min(2, bitmaps.length);
    const rows = Math.ceil(bitmaps.length / columns);
    width = cell * columns;
    height = cell * rows;
  } else if (operation === "rotate-image") {
    [width, height] = [height, width];
  } else if (operation === "upscale-image") {
    width = Math.min(8000, source.width * 2);
    height = Math.min(8000, source.height * 2);
  }

  canvas.width = width;
  canvas.height = height;
  if (operation !== "round-corners") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }

  if (operation === "collage") {
    const columns = Math.min(2, bitmaps.length);
    const cellWidth = width / columns;
    const rows = Math.ceil(bitmaps.length / columns);
    const cellHeight = height / rows;
    bitmaps.forEach((bitmap, index) => {
      const x = (index % columns) * cellWidth;
      const y = Math.floor(index / columns) * cellHeight;
      const ratio = Math.max(cellWidth / bitmap.width, cellHeight / bitmap.height);
      const drawWidth = bitmap.width * ratio;
      const drawHeight = bitmap.height * ratio;
      context.drawImage(bitmap, x + (cellWidth - drawWidth) / 2, y + (cellHeight - drawHeight) / 2, drawWidth, drawHeight);
    });
  } else if (["crop-image", "favicon", "social-resize", "passport"].includes(operation)) {
    const ratio = Math.max(width / source.width, height / source.height);
    const drawWidth = source.width * ratio;
    const drawHeight = source.height * ratio;
    context.drawImage(source, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  } else if (operation === "rotate-image") {
    context.save();
    context.translate(width / 2, height / 2);
    context.rotate(Math.PI / 2);
    context.drawImage(source, -source.width / 2, -source.height / 2);
    context.restore();
  } else if (operation === "flip-image") {
    context.save();
    context.translate(width, 0);
    context.scale(-1, 1);
    context.drawImage(source, 0, 0, width, height);
    context.restore();
  } else if (operation === "pixelate-image") {
    const pixelWidth = Math.max(16, Math.round(width / 28));
    const pixelHeight = Math.max(16, Math.round(height / 28));
    const buffer = document.createElement("canvas");
    buffer.width = pixelWidth;
    buffer.height = pixelHeight;
    const bufferContext = buffer.getContext("2d");
    if (!bufferContext) throw new Error("Canvas processing is unavailable.");
    bufferContext.drawImage(source, 0, 0, pixelWidth, pixelHeight);
    context.imageSmoothingEnabled = false;
    context.drawImage(buffer, 0, 0, width, height);
  } else if (operation === "round-corners") {
    const radius = Math.max(18, Math.min(width, height) * 0.12);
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
  } else {
    if (operation === "blur-image") context.filter = "blur(12px)";
    if (operation === "grayscale-image") context.filter = "grayscale(1) contrast(1.04)";
    if (operation === "sepia-image") context.filter = "sepia(0.9) saturate(1.15) contrast(1.02)";
    context.drawImage(source, 0, 0, width, height);
    context.filter = "none";
  }

  if (operation === "watermark") {
    const text = (options.watermark || "Nextgen Dlm").slice(0, 80);
    context.save();
    context.globalAlpha = 0.72;
    context.fillStyle = "#ffffff";
    context.strokeStyle = "#11162f";
    context.lineWidth = Math.max(2, width / 500);
    context.font = `700 ${Math.max(24, Math.round(width / 18))}px Arial`;
    context.textAlign = "right";
    context.strokeText(text, width - width * 0.04, height - height * 0.06);
    context.fillText(text, width - width * 0.04, height - height * 0.06);
    context.restore();
  }

  const outputType = operation === "image-convert-png" || operation === "remove-metadata" || operation === "collage" || operation === "passport" || operation === "favicon" || operation === "social-resize" || operation === "round-corners" ? "image/png" : operation === "image-convert-webp" ? "image/webp" : "image/jpeg";
  const extension = outputType === "image/png" ? "png" : outputType === "image/webp" ? "webp" : "jpg";
  const quality = Math.min(1, Math.max(0.1, options.quality ?? (operation === "compress-image" ? 0.72 : 0.9)));
  const blob = await canvasToBlob(canvas, outputType, quality);
  return {
    blob,
    fileName: `${baseName(files[0].name)}-${operation}.${extension}`,
    previewUrl: URL.createObjectURL(blob),
    message: operation === "upscale-image" ? "Your two-times upscaled image is ready." : operation === "round-corners" ? "Your transparent rounded-corner image is ready." : "Your image is ready.",
    details: [`${width} × ${height} px`, `${humanSize(files[0].size)} → ${humanSize(blob.size)}`, outputType],
  };
}

async function loadReadablePdf(file: File) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  return loadingTask.promise;
}

async function extractPdfText(file: File) {
  const document = await loadReadablePdf(file);
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => "str" in item ? item.str : "").join(" ").replace(/\s+/g, " ").trim());
  }
  return pages;
}

async function pdfToTextOutput(file: File, operation: string): Promise<ProcessResult> {
  let pages = await extractPdfText(file);
  if (!pages.join(" ").trim() && operation === "pdf-to-text") pages = await ocrPdfPages(file);
  const text = pages.map((page, index) => `Page ${index + 1}\n${page}`).join("\n\n");
  if (!text.replace(/Page \d+/g, "").trim()) throw new Error("No readable text was found in this document.");
  if (operation === "pdf-to-word") {
    const escaped = text.replace(/[&<>]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[character]!)).replace(/\n/g, "<br>");
    const html = `<html><head><meta charset="utf-8"></head><body style="font-family:Arial;line-height:1.6">${escaped}</body></html>`;
    const blob = new Blob([html], { type: "application/msword" });
    return { blob, fileName: `${baseName(file.name)}.doc`, text, message: "Selectable PDF text was converted to a Word-compatible document.", details: [`${pages.length} pages`, `${text.split(/\s+/).filter(Boolean).length} words`, humanSize(blob.size)] };
  }
  if (operation === "pdf-to-csv") {
    const csv = pages.map((page, index) => `${index + 1},"${page.replaceAll('"', '""')}"`).join("\n");
    const output = `Page,Extracted text\n${csv}`;
    const blob = new Blob([output], { type: "text/csv;charset=utf-8" });
    return { blob, fileName: `${baseName(file.name)}.csv`, text: output, message: "PDF text was exported to a spreadsheet-ready CSV.", details: [`${pages.length} page rows`, humanSize(blob.size)] };
  }
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  return { blob, fileName: `${baseName(file.name)}-text.txt`, text, message: "Selectable PDF text was extracted.", details: [`${pages.length} pages`, `${text.split(/\s+/).filter(Boolean).length} words`, humanSize(blob.size)] };
}

async function recognizeBlobs(blobs: Blob[]) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  try {
    const pages: string[] = [];
    for (const blob of blobs) {
      const recognition = await worker.recognize(blob);
      pages.push(recognition.data.text.trim());
    }
    return pages;
  } finally {
    await worker.terminate();
  }
}

async function ocrPdfPages(file: File) {
  const pdfDocument = await loadReadablePdf(file);
  const blobs: Blob[] = [];
  const pageLimit = Math.min(12, pdfDocument.numPages);
  for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
    const page = await pdfDocument.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.7 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas processing is unavailable.");
    await page.render({ canvasContext: context, viewport }).promise;
    blobs.push(await canvasToBlob(canvas, "image/png"));
  }
  return recognizeBlobs(blobs);
}

async function ocrImage(file: File): Promise<ProcessResult> {
  const [text] = await recognizeBlobs([file]);
  if (!text) throw new Error("No readable English text was detected in this image.");
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  return { blob, fileName: `${baseName(file.name)}-text.txt`, text, message: "Image text was recognized locally with the browser OCR worker.", details: [`${text.split(/\s+/).filter(Boolean).length} words`, `${text.length} characters`, humanSize(blob.size)] };
}

async function pdfToJpg(file: File): Promise<ProcessResult> {
  const pdfDocument = await loadReadablePdf(file);
  const page = await pdfDocument.getPage(1);
  const viewport = page.getViewport({ scale: 1.7 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas processing is unavailable.");
  await page.render({ canvasContext: context, viewport }).promise;
  const blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
  return { blob, fileName: `${baseName(file.name)}-page-1.jpg`, previewUrl: URL.createObjectURL(blob), message: "The first PDF page was rendered as a JPG.", details: [`${canvas.width} × ${canvas.height} px`, `${pdfDocument.numPages} source pages`, humanSize(blob.size)] };
}

async function imageFilesToPdf(files: File[]): Promise<ProcessResult> {
  const pdf = await PDFDocument.create();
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
    const maxPageWidth = 595;
    const maxPageHeight = 842;
    const ratio = Math.min(maxPageWidth / embedded.width, maxPageHeight / embedded.height, 1);
    const page = pdf.addPage([Math.max(200, embedded.width * ratio), Math.max(200, embedded.height * ratio)]);
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width * ratio, height: embedded.height * ratio });
  }
  const bytes = await pdf.save();
  const blob = new Blob([exactArrayBuffer(bytes)], { type: "application/pdf" });
  return { blob, fileName: `${baseName(files[0].name)}.pdf`, message: `${files.length} image${files.length === 1 ? "" : "s"} added to a PDF.`, details: [`${pdf.getPageCount()} pages`, humanSize(blob.size)] };
}

async function processPdf(files: File[], operation: string, options: ProcessOptions): Promise<ProcessResult> {
  if (operation === "image-to-pdf") return imageFilesToPdf(files);
  if (operation === "document-to-pdf") return textFilesToPdf(files);
  if (["pdf-to-word", "pdf-to-text", "pdf-to-csv"].includes(operation)) return pdfToTextOutput(files[0], operation);
  if (operation === "pdf-to-jpg") return pdfToJpg(files[0]);

  if (["protect-pdf", "unlock-pdf"].includes(operation)) {
    const password = options.note?.trim() ?? "";
    if (password.length < 8) throw new Error("Enter a password with at least 8 characters.");
    const { PDF } = await import("@libpdf/core");
    try {
      const sourceBytes = new Uint8Array(await files[0].arrayBuffer());
      const securePdf = operation === "unlock-pdf"
        ? await PDF.load(sourceBytes, { credentials: password })
        : await PDF.load(sourceBytes);
      if (operation === "protect-pdf") {
        securePdf.setProtection({
          userPassword: password,
          algorithm: "AES-256",
          encryptMetadata: true,
        });
      } else {
        if (!securePdf.isEncrypted) throw new Error("This PDF is not password protected.");
        securePdf.removeProtection();
      }
      const outputBytes = await securePdf.save({ compressStreams: true });
      const blob = new Blob([exactArrayBuffer(outputBytes)], { type: "application/pdf" });
      const protectedCopy = operation === "protect-pdf";
      return {
        blob,
        fileName: `${baseName(files[0].name)}-${protectedCopy ? "protected" : "unlocked"}.pdf`,
        message: protectedCopy ? "Your AES-256 password-protected PDF is ready." : "Your unlocked PDF copy is ready.",
        details: [protectedCopy ? "AES-256 encryption" : "Password removed", humanSize(blob.size)],
      };
    } catch (caught) {
      if (caught instanceof Error && caught.message.includes("at least 8")) throw caught;
      if (operation === "unlock-pdf") throw new Error("The password could not unlock this PDF. Check the password and try again.");
      throw new Error("This PDF could not be encrypted. Try a standard, unencrypted PDF file.");
    }
  }

  const documents = await Promise.all(files.map(async (file) => PDFDocument.load(await file.arrayBuffer())));

  if (operation === "merge-pdf") {
    const output = await PDFDocument.create();
    for (const document of documents) {
      const pages = await output.copyPages(document, document.getPageIndices());
      pages.forEach((page) => output.addPage(page));
    }
    const blob = new Blob([exactArrayBuffer(await output.save())], { type: "application/pdf" });
    return { blob, fileName: "merged-documents.pdf", message: `${files.length} PDFs merged successfully.`, details: [`${output.getPageCount()} total pages`, humanSize(blob.size)] };
  }

  if (operation === "split-pdf") {
    const source = documents[0];
    const zip = new JSZip();
    for (let index = 0; index < source.getPageCount(); index += 1) {
      const pagePdf = await PDFDocument.create();
      const [page] = await pagePdf.copyPages(source, [index]);
      pagePdf.addPage(page);
      zip.file(`page-${index + 1}.pdf`, await pagePdf.save());
    }
    const blob = await zip.generateAsync({ type: "blob" });
    return { blob, fileName: `${baseName(files[0].name)}-pages.zip`, message: "Every PDF page has been exported.", details: [`${source.getPageCount()} PDF files`, humanSize(blob.size)] };
  }

  if (operation === "reverse-pdf") {
    const source = documents[0];
    const output = await PDFDocument.create();
    const indices = source.getPageIndices().reverse();
    const pages = await output.copyPages(source, indices);
    pages.forEach((page) => output.addPage(page));
    const blob = new Blob([exactArrayBuffer(await output.save({ useObjectStreams: true }))], { type: "application/pdf" });
    return { blob, fileName: `${baseName(files[0].name)}-reversed.pdf`, message: "The PDF page order has been reversed.", details: [`${pages.length} pages`, humanSize(blob.size)] };
  }

  const source = documents[0];
  if (operation === "delete-pdf-page" && source.getPageCount() > 1) source.removePage(source.getPageCount() - 1);
  if (operation === "rotate-pdf") source.getPages().forEach((page) => page.setRotation(degrees((page.getRotation().angle + 90) % 360)));
  if (operation === "number-pdf") {
    const font = await source.embedFont(StandardFonts.Helvetica);
    source.getPages().forEach((page, index) => {
      const label = `${index + 1} / ${source.getPageCount()}`;
      page.drawText(label, { x: Math.max(24, page.getWidth() / 2 - font.widthOfTextAtSize(label, 10) / 2), y: 18, size: 10, font, color: rgb(0.18, 0.22, 0.3) });
    });
  }
  if (operation === "clean-pdf-metadata") {
    source.setTitle("");
    source.setAuthor("");
    source.setSubject("");
    source.setKeywords([]);
    source.setCreator("Nextgen DLM");
    source.setProducer("Nextgen DLM private browser tools");
  }
  if (operation === "flatten-pdf") {
    try {
      source.getForm().flatten();
    } catch {
      throw new Error("No flattenable form fields were found in this PDF.");
    }
  }
  if (["annotate-pdf", "sign-pdf"].includes(operation)) {
    const page = source.getPage(0);
    const font = await source.embedFont(StandardFonts.HelveticaBold);
    const text = operation === "sign-pdf" ? `Signed: ${options.note || "Your signature"}` : options.note || "Reviewed with Nextgen Dlm";
    page.drawRectangle({ x: 32, y: 30, width: Math.min(page.getWidth() - 64, 300), height: 34, color: rgb(0.95, 1, 0.98), borderColor: rgb(0.05, 0.64, 0.42), borderWidth: 1 });
    page.drawText(text.slice(0, 60), { x: 44, y: 42, size: 11, font, color: rgb(0.05, 0.32, 0.23) });
  }
  const blob = new Blob([exactArrayBuffer(await source.save({ useObjectStreams: true }))], { type: "application/pdf" });
  const suffix = operation.replace("pdf-", "").replace("-pdf", "") || "processed";
  return { blob, fileName: `${baseName(files[0].name)}-${suffix}.pdf`, message: "Your PDF copy is ready.", details: [`${source.getPageCount()} pages`, `${humanSize(files[0].size)} → ${humanSize(blob.size)}`] };
}

async function readCompatibleDocument(file: File): Promise<string> {
  if (/\.docx$/i.test(file.name)) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return String(result.value);
  }
  if (/\.pptx$/i.test(file.name)) {
    const archive = await JSZip.loadAsync(file);
    const slides = Object.values(archive.files)
      .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(entry.name))
      .sort((left, right) => Number(left.name.match(/slide(\d+)/i)?.[1] ?? 0) - Number(right.name.match(/slide(\d+)/i)?.[1] ?? 0));
    if (!slides.length) throw new Error("No readable slides were found in this PPTX file.");
    const content: string[] = [];
    for (let index = 0; index < slides.length; index += 1) {
      const xml = await slides[index].async("string");
      const documentXml = new DOMParser().parseFromString(xml, "application/xml");
      const lines = Array.from(documentXml.getElementsByTagNameNS("*", "t"))
        .map((node) => node.textContent?.trim() ?? "")
        .filter(Boolean);
      content.push(`Slide ${index + 1}\n${lines.join("\n")}`);
    }
    return content.join("\n\n");
  }
  if (/\.(doc|ppt|xls|xlsx)$/i.test(file.name)) {
    throw new Error("This older Office format is not supported. Save it as DOCX, PPTX, or plain text first.");
  }
  return file.text();
}

async function textFilesToPdf(files: File[]): Promise<ProcessResult> {
  const text = (await Promise.all(files.map(readCompatibleDocument))).join("\n\n");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageSize: [number, number] = [595, 842];
  const margin = 52;
  const maxWidth = pageSize[0] - margin * 2;
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, 11) > maxWidth && current) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    lines.push(current || " ");
  }
  let page = pdf.addPage(pageSize);
  let y = pageSize[1] - margin;
  page.drawText("Nextgen Dlm Document", { x: margin, y, size: 16, font: bold, color: rgb(0.05, 0.09, 0.2) });
  y -= 30;
  for (const line of lines) {
    if (y < margin) {
      page = pdf.addPage(pageSize);
      y = pageSize[1] - margin;
    }
    page.drawText(line.slice(0, 160), { x: margin, y, size: 11, font, color: rgb(0.1, 0.12, 0.2) });
    y -= 16;
  }
  const blob = new Blob([exactArrayBuffer(await pdf.save())], { type: "application/pdf" });
  return { blob, fileName: `${baseName(files[0].name)}.pdf`, message: "Your document PDF is ready.", details: [`${pdf.getPageCount()} pages`, humanSize(blob.size)] };
}

async function processDocument(files: File[], operation: string): Promise<ProcessResult> {
  if (operation === "document-to-pdf") return textFilesToPdf(files);
  if (operation === "merge-text-docs") {
    const text = (await Promise.all(files.map(readCompatibleDocument))).join("\n\n---\n\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    return { blob, fileName: "merged-documents.txt", text, message: `${files.length} documents combined.`, details: [`${text.split(/\s+/).filter(Boolean).length} words`, humanSize(blob.size)] };
  }
  if (operation === "table-to-csv" && /\.xlsx$/i.test(files[0].name)) {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await files[0].arrayBuffer() as never);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new Error("The workbook does not contain a readable worksheet.");
    const rows: string[] = [];
    worksheet.eachRow({ includeEmpty: true }, (row) => {
      const values: string[] = [];
      for (let column = 1; column <= Math.max(1, worksheet.columnCount); column += 1) {
        const cell = row.getCell(column).text;
        values.push(/[",\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);
      }
      rows.push(values.join(","));
    });
    const csv = rows.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    return { blob, fileName: `${baseName(files[0].name)}.csv`, text: csv, message: "The first XLSX worksheet was converted to CSV.", details: [`${worksheet.rowCount} rows`, `${worksheet.columnCount} columns`, humanSize(blob.size)] };
  }

  const text = await readCompatibleDocument(files[0]);
  if (operation === "csv-to-excel") {
    const rows = text.split(/\r?\n/).filter(Boolean).map((line) => line.split(","));
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Converted CSV");
    worksheet.addRows(rows);
    if (rows.length) {
      worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      worksheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0AA36C" } };
      worksheet.columns.forEach((column) => {
        const columnIndex = Math.max(0, (column.number ?? 1) - 1);
        column.width = Math.min(42, Math.max(12, ...rows.map((row) => String(row[columnIndex] ?? "").length + 2)));
      });
    }
    const bytes = await workbook.xlsx.writeBuffer();
    const blob = new Blob([bytes as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    return { blob, fileName: `${baseName(files[0].name)}.xlsx`, message: "Your XLSX workbook is ready.", details: [`${rows.length} rows`, `${Math.max(0, ...rows.map((row) => row.length))} columns`, humanSize(blob.size)] };
  }
  if (operation === "table-to-csv") {
    const normalized = text.replace(/\t/g, ",");
    const blob = new Blob([normalized], { type: "text/csv;charset=utf-8" });
    return { blob, fileName: `${baseName(files[0].name)}.csv`, text: normalized, message: "Your CSV is ready.", details: [`${normalized.split(/\r?\n/).filter(Boolean).length} rows`, humanSize(blob.size)] };
  }
  throw new Error("This document operation is not available in the current browser engine.");
}

function encodeWav(audioBuffer: AudioBuffer) {
  const channels = Math.min(2, audioBuffer.numberOfChannels);
  const length = audioBuffer.length * channels * 2 + 44;
  const buffer = new ArrayBuffer(length);
  const view = new DataView(buffer);
  const writeString = (offset: number, value: string) => { for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index)); };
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
  const channelData = Array.from({ length: channels }, (_, index) => audioBuffer.getChannelData(index));
  let offset = 44;
  for (let index = 0; index < audioBuffer.length; index += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][index]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return buffer;
}

async function processAudio(file: File, operation: string, options: ProcessOptions): Promise<ProcessResult> {
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) throw new Error("Audio processing is unavailable in this browser.");
  const context = new AudioContextClass();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    await context.close();
    throw new Error("The browser could not decode this media file's audio track.");
  }
  let result = decoded;
  if (operation === "audio-reverse") {
    const reversed = context.createBuffer(decoded.numberOfChannels, decoded.length, decoded.sampleRate);
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) reversed.copyToChannel(Float32Array.from(decoded.getChannelData(channel)).reverse(), channel);
    result = reversed;
  }
  const trimSeconds = operation === "audio-trim" ? Math.min(decoded.duration, options.trimSeconds ?? 30) : decoded.duration;
  const speed = operation === "audio-speed" ? Math.min(2, Math.max(0.5, options.speed ?? 1.25)) : 1;
  if (trimSeconds < decoded.duration || speed !== 1 || ["audio-compress", "audio-volume", "audio-fade", "audio-ringtone"].includes(operation)) {
    const compact = operation === "audio-compress";
    const bitrate = Math.min(320, Math.max(32, options.bitrate ?? 128));
    const sampleRate = compact ? bitrate <= 64 ? 16_000 : bitrate <= 128 ? 22_050 : 32_000 : decoded.sampleRate;
    const channels = compact ? 1 : decoded.numberOfChannels;
    const renderSeconds = operation === "audio-ringtone" ? Math.min(30, decoded.duration) : trimSeconds;
    const frameCount = Math.max(1, Math.round((renderSeconds * sampleRate) / speed));
    const offline = new OfflineAudioContext(channels, frameCount, sampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = speed;
    if (["audio-volume", "audio-fade"].includes(operation)) {
      const gain = offline.createGain();
      if (operation === "audio-volume") gain.gain.value = Math.min(3, Math.max(0.1, options.volume ?? 1.5));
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
    source.start(0, 0, renderSeconds);
    result = await offline.startRendering();
  }
  const blob = new Blob([encodeWav(result)], { type: "audio/wav" });
  await context.close();
  return {
    blob,
    fileName: `${baseName(file.name)}-${operation}.wav`,
    message: operation === "audio-compress" ? "Your compact mono audio copy is ready." : "Your browser-encoded audio is ready.",
    details: [
      `${result.duration.toFixed(1)} seconds`,
      `${result.sampleRate} Hz`,
      ...(operation === "audio-compress" ? [`${options.bitrate ?? 128} kbps quality profile`] : []),
      result.numberOfChannels === 1 ? "Mono" : `${result.numberOfChannels} channels`,
      `${humanSize(file.size)} → ${humanSize(blob.size)}`,
    ],
  };
}

async function captureVideo(file: File, operation: string, options: ProcessOptions): Promise<ProcessResult> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.muted = true;
  video.defaultMuted = true;
  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("The browser could not open this video."));
  });
  const sourceDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 3.2;

  if (operation === "video-speed") video.playbackRate = Math.min(2, Math.max(0.5, options.speed ?? 1.25));

  if (operation === "video-preview") {
    video.currentTime = Math.min(1, Math.max(0, sourceDuration / 5));
    await new Promise<void>((resolve) => { video.onseeked = () => resolve(); });
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    const blob = await canvasToBlob(canvas, "image/png");
    URL.revokeObjectURL(url);
    return { blob, fileName: `${baseName(file.name)}-preview.png`, previewUrl: URL.createObjectURL(blob), message: "A video preview frame is ready.", details: [`${canvas.width} × ${canvas.height} px`, humanSize(blob.size)] };
  }

  if (operation === "video-to-gif") {
    const frames: ImageBitmap[] = [];
    const frameCount = 8;
    const sampleDuration = Math.min(4, Math.max(0.5, sourceDuration));
    for (let index = 0; index < frameCount; index += 1) {
      video.currentTime = sampleDuration * (index / frameCount);
      await new Promise<void>((resolve) => { video.onseeked = () => resolve(); });
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")?.drawImage(video, 0, 0);
      frames.push(await createImageBitmap(canvas));
    }
    URL.revokeObjectURL(url);
    return encodeGifFromBitmaps(frames, `${baseName(file.name)}-animated.gif`, Math.round(sampleDuration * 1000 / frameCount));
  }

  const capturable = video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream };
  const stream = capturable.captureStream?.() ?? capturable.mozCaptureStream?.();
  if (!stream || typeof MediaRecorder === "undefined") {
    URL.revokeObjectURL(url);
    throw new Error("Real-time video export is not supported by this browser.");
  }
  if (operation === "video-mute") stream.getAudioTracks().forEach((track) => stream.removeTrack(track));
  const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: operation === "video-compress" ? 900_000 : 2_200_000 });
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const duration = operation === "video-trim" ? Math.min(sourceDuration, options.trimSeconds ?? 10) : operation === "video-speed" ? sourceDuration / video.playbackRate : sourceDuration;
  const completed = new Promise<void>((resolve, reject) => {
    recorder.onerror = () => reject(new Error("The browser stopped the video export."));
    recorder.onstop = () => resolve();
  });
  await video.play();
  if (operation !== "video-mute") {
    video.muted = false;
    if (video.paused) {
      video.muted = true;
      await video.play();
    }
  }
  recorder.start(250);
  window.setTimeout(() => { video.pause(); if (recorder.state !== "inactive") recorder.stop(); }, Math.max(300, duration * 1000));
  video.onended = () => { if (recorder.state !== "inactive") recorder.stop(); };
  await completed;
  stream.getTracks().forEach((track) => track.stop());
  URL.revokeObjectURL(url);
  const blob = new Blob(chunks, { type: mimeType || "video/webm" });
  return { blob, fileName: `${baseName(file.name)}-${operation}.webm`, message: "Your browser-recorded video is ready.", details: [`${duration.toFixed(1)} seconds`, `${humanSize(file.size)} → ${humanSize(blob.size)}`, mimeType || "video/webm"] };
}

async function extractZip(file: File): Promise<ProcessResult> {
  const archive = await JSZip.loadAsync(file);
  const entries = Object.values(archive.files).filter((entry) => !entry.dir);
  const extractedEntries = await Promise.all(entries.map(async (entry) => ({ entry, content: await entry.async("blob") })));
  const output = new JSZip();
  for (const { entry, content } of extractedEntries) output.file(entry.name, content);
  const blob = await output.generateAsync({ type: "blob" });
  return { blob, fileName: `${baseName(file.name)}-extracted.zip`, message: `${entries.length} archive items inspected and repacked.`, details: [humanSize(blob.size)], items: extractedEntries.map(({ entry, content }) => ({ name: entry.name, size: content.size })) };
}

async function createZip(files: File[]): Promise<ProcessResult> {
  const archive = new JSZip();
  files.forEach((file) => archive.file(file.name, file));
  const blob = await archive.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { blob, fileName: "nextgen-files.zip", message: `${files.length} files were packed into a ZIP archive.`, details: [`${files.length} files`, humanSize(blob.size)], items: files.map((file) => ({ name: file.name, size: file.size })) };
}

async function inspectZip(file: File): Promise<ProcessResult> {
  const archive = await JSZip.loadAsync(file);
  const entries = Object.values(archive.files).filter((entry) => !entry.dir);
  const entrySizes = await Promise.all(entries.map(async (entry) => ({ name: entry.name, size: (await entry.async("blob")).size })));
  const text = entries.map((entry) => entry.name).join("\n");
  return { text, message: `${entries.length} files found in this ZIP archive.`, details: [`${entries.length} files`, humanSize(file.size)], items: entrySizes };
}

export async function generateQrResult(value: string): Promise<ProcessResult> {
  const dataUrl = await QRCode.toDataURL(value || "https://nextgendslm.com", { width: 900, margin: 3, color: { dark: "#0b1735", light: "#ffffff" } });
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return { blob, fileName: "nextgen-qr-code.png", previewUrl: dataUrl, message: "Your scannable QR code is ready.", details: ["900 × 900 px", humanSize(blob.size)] };
}

export async function processLocalFiles(tool: ToolDefinition, files: File[], options: ProcessOptions = {}): Promise<ProcessResult> {
  if (!files.length) throw new Error("Choose at least one file first.");
  const operation = tool.operation;
  if (tool.category === "image" && operation !== "image-to-pdf" && operation !== "image-to-text") return drawImageResult(files, operation, options);
  if (operation === "image-to-pdf" || tool.category === "pdf") return processPdf(files, operation, options);
  if (operation === "zip-extract") return extractZip(files[0]);
  if (operation === "zip-create") return createZip(files);
  if (operation === "zip-inspect") return inspectZip(files[0]);
  if (["table-to-csv", "csv-to-excel", "document-to-pdf", "merge-text-docs"].includes(operation)) return processDocument(files, operation);
  if (["audio-compress", "audio-convert", "audio-trim", "audio-speed", "audio-volume", "audio-reverse", "audio-fade", "audio-ringtone", "media-to-audio"].includes(operation)) return processAudio(files[0], operation, options);
  if (operation.startsWith("video-")) return captureVideo(files[0], operation, options);
  if (operation === "image-to-text") return ocrImage(files[0]);
  throw new Error("This format is not supported by the current local processing engine yet.");
}

export function downloadResult(result: ProcessResult) {
  if (!result.blob || !result.fileName) return;
  const url = URL.createObjectURL(result.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = result.fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
