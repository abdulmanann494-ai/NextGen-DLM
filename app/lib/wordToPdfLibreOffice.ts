"use client";

type ProgressReporter = (value: number) => void;

export type WordPdfExportOptions = {
  pageRange?: string;
  imageDpi?: number;
  imageQuality?: number;
  exportBookmarks?: boolean;
  taggedPdf?: boolean;
};

type PendingConversion = {
  resolve: (blob: Blob) => void;
  reject: (error: Error) => void;
  sourcePath: string;
  targetPath: string;
};

type ZetaEngine = {
  FS: {
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
    writeFile(path: string, data: Uint8Array): void;
  };
  thrPort: MessagePort;
  pending: Map<string, PendingConversion>;
};

type ZetaHelperInstance = {
  FS: ZetaEngine["FS"];
  Module: {
    onAbort?: (reason: unknown) => void;
  };
  thrPort: MessagePort;
  start(callback: () => void): void;
};

type ZetaHelperConstructor = new (
  threadScript: string,
  options: {
    threadJsType: string;
    wasmPkg: string;
    blockPageScroll: boolean;
  },
) => ZetaHelperInstance;

// The compressed runtime is roughly 53 MB on the wire and expands to more than
// 250 MB before compilation. Slow first visits need enough time to download and
// compile it; repeat visits reuse the browser cache and start much faster.
const ENGINE_TIMEOUT_MS = 480_000;
const CONVERSION_TIMEOUT_MS = 300_000;
const MAX_DOCX_BYTES = 25 * 1024 * 1024;

let enginePromise: Promise<ZetaEngine> | undefined;
let conversionQueue: Promise<void> = Promise.resolve();

function removeVirtualFile(engine: ZetaEngine, path: string) {
  try {
    engine.FS.unlink(path);
  } catch {
    // A failed conversion may not have created every virtual file.
  }
}

function ensureCanvas() {
  let canvas = document.getElementById("qtcanvas") as HTMLCanvasElement | null;
  if (canvas) return canvas;
  canvas = document.createElement("canvas");
  canvas.id = "qtcanvas";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.display = "none";
  document.body.appendChild(canvas);
  return canvas;
}

async function createEngine(reportProgress?: ProgressReporter) {
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === "undefined")
    throw new Error(
      "The private LibreOffice converter needs this page to be reloaded in secure document mode. Reload the tool and try again.",
    );

  ensureCanvas();
  reportProgress?.(8);
  const helperUrl = new URL(
    "/office/zetajs/zetaHelper.js",
    window.location.origin,
  ).toString();
  const helperModule = (await import(
    /* @vite-ignore */ helperUrl
  )) as { ZetaHelperMain: ZetaHelperConstructor };
  const helper = new helperModule.ZetaHelperMain(
    "/office/word-to-pdf-worker.js",
    {
      threadJsType: "module",
      wasmPkg: "url:/office/zetaoffice/",
      blockPageScroll: false,
    },
  );

  return new Promise<ZetaEngine>((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error("The LibreOffice layout engine took too long to start.")),
      ENGINE_TIMEOUT_MS,
    );
    const pending = new Map<string, PendingConversion>();
    helper.Module.onAbort = (reason) => {
      window.clearTimeout(timeout);
      reject(
        new Error(
          `The LibreOffice layout engine could not start${reason ? `: ${String(reason)}` : "."}`,
        ),
      );
    };

    try {
      helper.start(() => {
        helper.thrPort.onmessage = (event: MessageEvent) => {
          const message = event.data as {
            cmd?: string;
            id?: string;
            sourcePath?: string;
            targetPath?: string;
            error?: string;
          };
          if (message.cmd === "start") {
            window.clearTimeout(timeout);
            reportProgress?.(32);
            resolve({ FS: helper.FS, thrPort: helper.thrPort, pending });
            return;
          }
          if (!message.id) return;
          const request = pending.get(message.id);
          if (!request) return;
          pending.delete(message.id);
          if (message.cmd === "converted") {
            try {
              const bytes = helper.FS.readFile(request.targetPath);
              const copy = Uint8Array.from(bytes);
              request.resolve(new Blob([copy.buffer], { type: "application/pdf" }));
            } catch (error) {
              request.reject(
                error instanceof Error
                  ? error
                  : new Error("LibreOffice produced an unreadable PDF."),
              );
            } finally {
              removeVirtualFile(
                { FS: helper.FS, thrPort: helper.thrPort, pending },
                request.sourcePath,
              );
              removeVirtualFile(
                { FS: helper.FS, thrPort: helper.thrPort, pending },
                request.targetPath,
              );
            }
            return;
          }
          if (message.cmd === "conversion-error") {
            removeVirtualFile(
              { FS: helper.FS, thrPort: helper.thrPort, pending },
              request.sourcePath,
            );
            removeVirtualFile(
              { FS: helper.FS, thrPort: helper.thrPort, pending },
              request.targetPath,
            );
            request.reject(
              new Error(
                message.error ||
                  "LibreOffice could not convert this Word document.",
              ),
            );
          }
        };
      });
    } catch (error) {
      window.clearTimeout(timeout);
      reject(
        error instanceof Error
          ? error
          : new Error("The LibreOffice layout engine could not start."),
      );
    }
  });
}

function getEngine(reportProgress?: ProgressReporter) {
  enginePromise ??= createEngine(reportProgress).catch((error) => {
    enginePromise = undefined;
    throw error;
  });
  return enginePromise;
}

async function convertWithEngine(
  engine: ZetaEngine,
  file: File,
  pdfOptions: WordPdfExportOptions,
  signal?: AbortSignal,
) {
  if (signal?.aborted)
    throw new DOMException("Processing cancelled.", "AbortError");
  const id = crypto.randomUUID();
  const sourcePath = `/tmp/nextgen-${id}.docx`;
  const targetPath = `/tmp/nextgen-${id}.pdf`;
  engine.FS.writeFile(sourcePath, new Uint8Array(await file.arrayBuffer()));

  return new Promise<Blob>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      engine.pending.delete(id);
      removeVirtualFile(engine, sourcePath);
      removeVirtualFile(engine, targetPath);
      reject(new Error("LibreOffice took too long to convert this document."));
    }, CONVERSION_TIMEOUT_MS);
    engine.pending.set(id, {
      sourcePath,
      targetPath,
      resolve: (blob) => {
        window.clearTimeout(timeout);
        if (signal?.aborted)
          reject(new DOMException("Processing cancelled.", "AbortError"));
        else resolve(blob);
      },
      reject: (error) => {
        window.clearTimeout(timeout);
        reject(error);
      },
    });
    engine.thrPort.postMessage({
      cmd: "convert",
      id,
      sourcePath,
      targetPath,
      pdfOptions,
    });
  });
}

function normalizePageRange(value?: string) {
  if (!value) return undefined;
  const compact = value.replace(/\s+/g, "");
  if (!/^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(compact))
    throw new Error("Use a page range such as 1-3, 5, 8-10.");
  for (const part of compact.split(",")) {
    const [start, end = start] = part.split("-").map(Number);
    if (start < 1 || end < start)
      throw new Error("Page ranges must start at page 1 or later and run forward.");
  }
  return compact;
}

export async function convertWordToPdfWithLibreOffice(
  file: File,
  options: {
    signal?: AbortSignal;
    onProgress?: ProgressReporter;
    pdf?: WordPdfExportOptions;
  } = {},
) {
  if (!/\.docx$/i.test(file.name))
    throw new Error("Use a modern Microsoft Word .docx file.");
  if (file.size > MAX_DOCX_BYTES)
    throw new Error(
      "Word documents must be 25 MB or smaller for private browser conversion.",
    );
  options.onProgress?.(3);
  const pdfOptions: WordPdfExportOptions = {
    pageRange: normalizePageRange(options.pdf?.pageRange),
    imageDpi: [0, 150, 300, 600].includes(Number(options.pdf?.imageDpi))
      ? Number(options.pdf?.imageDpi)
      : 300,
    imageQuality: Math.min(
      100,
      Math.max(60, Math.round(Number(options.pdf?.imageQuality ?? 90))),
    ),
    exportBookmarks: options.pdf?.exportBookmarks !== false,
    taggedPdf: options.pdf?.taggedPdf !== false,
  };
  const run = async () => {
    const engine = await getEngine(options.onProgress);
    options.onProgress?.(42);
    const blob = await convertWithEngine(
      engine,
      file,
      pdfOptions,
      options.signal,
    );
    options.onProgress?.(96);
    return blob;
  };
  const task = conversionQueue.then(run, run);
  conversionQueue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}
