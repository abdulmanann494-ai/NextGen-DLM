"use client";

export type PdfTextItem = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PdfTextPage = {
  pageNumber: number;
  text: string;
  width: number;
  height: number;
  items: PdfTextItem[];
};

export type RenderPdfPageOptions = {
  scale?: number;
  format?: "image/png" | "image/jpeg";
  quality?: number;
  grayscale?: boolean;
  signal?: AbortSignal;
};

export type PdfLoadDocumentOptions = {
  signal?: AbortSignal;
  password?: string;
};

let configuredPdfJs: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null;

// Keep the worker URL versioned. The original unversioned worker was briefly
// served with the wrong MIME type in production, and browsers are allowed to
// retain that failed module response in their HTTP cache. A distinct URL makes
// existing visitors fetch the corrected JavaScript worker immediately.
export const PDF_WORKER_URL = "/pdf.worker-4.10.38.min.mjs";

function abortError() {
  return new DOMException("Processing was cancelled.", "AbortError");
}

function assertNotAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw abortError();
}

export async function getPdfJs() {
  configuredPdfJs ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
    return pdfjs;
  });
  return configuredPdfJs;
}

export async function loadPdfDocument(
  source: File | ArrayBuffer | Uint8Array,
  options: PdfLoadDocumentOptions = {},
) {
  const { signal, password } = options;
  assertNotAborted(signal);
  const pdfjs = await getPdfJs();
  const data =
    source instanceof File
      ? new Uint8Array(await source.arrayBuffer())
      : source instanceof Uint8Array
        ? source
        : new Uint8Array(source);
  assertNotAborted(signal);
  const loadingTask = pdfjs.getDocument({
    data,
    ...(password ? { password } : {}),
  });
  const cancel = () => void loadingTask.destroy();
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const document = await loadingTask.promise;
    assertNotAborted(signal);
    return document;
  } catch (caught) {
    if (signal?.aborted) throw abortError();
    throw caught;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}

export async function renderPdfPage(
  document: Awaited<ReturnType<typeof loadPdfDocument>>,
  pageNumber: number,
  options: RenderPdfPageOptions = {},
) {
  assertNotAborted(options.signal);
  if (pageNumber < 1 || pageNumber > document.numPages)
    throw new Error(`Page ${pageNumber} is outside this PDF.`);
  const page = await document.getPage(pageNumber);
  const viewport = page.getViewport({
    scale: Math.min(5, Math.max(0.35, options.scale ?? 1.5)),
  });
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas processing is unavailable.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  assertNotAborted(options.signal);

  let outputCanvas = canvas;
  if (options.grayscale) {
    const grayscaleCanvas = window.document.createElement("canvas");
    grayscaleCanvas.width = canvas.width;
    grayscaleCanvas.height = canvas.height;
    const grayscaleContext = grayscaleCanvas.getContext("2d", { alpha: false });
    if (!grayscaleContext)
      throw new Error("Grayscale canvas processing is unavailable.");
    grayscaleContext.fillStyle = "#ffffff";
    grayscaleContext.fillRect(0, 0, canvas.width, canvas.height);
    grayscaleContext.filter = "grayscale(1)";
    grayscaleContext.drawImage(canvas, 0, 0);
    outputCanvas = grayscaleCanvas;
  }

  const format = options.format ?? "image/png";
  const blob = await new Promise<Blob>((resolve, reject) => {
    outputCanvas.toBlob(
      (value) =>
        value ? resolve(value) : reject(new Error("The PDF page could not be rendered.")),
      format,
      Math.min(1, Math.max(0.2, options.quality ?? 0.9)),
    );
  });
  return { blob, width: outputCanvas.width, height: outputCanvas.height };
}

export async function extractPdfTextPages(
  file: File,
  signal?: AbortSignal,
) {
  const document = await loadPdfDocument(file, { signal });
  const pages: PdfTextPage[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    assertNotAborted(signal);
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: PdfTextItem[] = content.items
      .filter(
        (item): item is Extract<typeof item, { str: string }> =>
          "str" in item && "transform" in item,
      )
      .map((item) => ({
        text: item.str.trim(),
        x: Number(item.transform?.[4] ?? 0),
        y: Number(item.transform?.[5] ?? 0),
        width: Number(item.width ?? 0),
        height: Number(item.height ?? Math.abs(item.transform?.[3] ?? 0)),
      }))
      .filter((item) => item.text);
    pages.push({
      pageNumber,
      width: viewport.width,
      height: viewport.height,
      items,
      text: items
        .map((item) => item.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    });
  }
  return pages;
}
