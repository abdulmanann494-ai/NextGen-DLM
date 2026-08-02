/* Local Blob URLs are intentionally rendered with native image elements. */
/* eslint-disable @next/next/no-img-element */
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { AppIcon } from "../components/AppIcon";
import { loadPdfDocument, renderPdfPage } from "../lib/pdfRuntime";
import type { BenchmarkExperienceProps } from "./BenchmarkExperience";

export const PDF_PREVIEW_EXPERIENCE_KINDS = new Set([
  "pdf-compressor",
  "pdf-to-word",
  "pdf-to-jpg",
  "pdf-to-excel",
  "word-to-pdf",
  "jpg-to-pdf",
  "merge-pdf",
  "split-pdf",
  "delete-pdf-pages",
  "password-protect-pdf",
  "remove-pdf-password",
  "sign-pdf",
  "pdf-annotator",
  "pdf-ocr",
  "ppt-to-pdf",
  "rotate-pdf",
  "add-pdf-page-numbers",
  "reverse-pdf-pages",
  "pdf-metadata-cleaner",
  "flatten-pdf-forms",
]);

export type PdfPreviewStatus =
  | "idle"
  | "loading"
  | "ready"
  | "locked"
  | "error";

export type PdfPreviewErrorCode =
  | "password-required"
  | "password-incorrect"
  | "malformed"
  | "browser-limit"
  | "worker"
  | "render";

export type PdfPreviewModel = {
  status: PdfPreviewStatus;
  errorCode?: PdfPreviewErrorCode;
  message: string;
  canContinue: boolean;
  pageCount: number;
  selectedPage: number;
  activePageUrl: string;
  activeWidth: number;
  activeHeight: number;
  thumbnails: ReadonlyMap<number, string>;
  thumbnailPages: number[];
  retry: () => void;
};

type LoadedPdf = Awaited<ReturnType<typeof loadPdfDocument>>;

type PreviewFailure = Pick<
  PdfPreviewModel,
  "status" | "errorCode" | "message" | "canContinue"
>;

type PreviewConfig = {
  title: string;
  badge: string;
  icon: string;
  settingLabel: string;
  settingValue: string;
  output: string;
};

const MAX_PREVIEW_BYTES = 150 * 1024 * 1024;
const INITIAL_THUMBNAIL_COUNT = 12;
const THUMBNAIL_RENDER_CONCURRENCY = 3;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function classifyPdfError(error: unknown, password: string): PreviewFailure {
  const candidate = error as { name?: string; message?: string; code?: number };
  const name = candidate?.name ?? "";
  const message = candidate?.message ?? "";
  const passwordFailure =
    name === "PasswordException" ||
    candidate?.code === 1 ||
    candidate?.code === 2 ||
    /password/i.test(message);

  if (passwordFailure) {
    return {
      status: "locked",
      errorCode: password ? "password-incorrect" : "password-required",
      message: password
        ? "That password did not unlock this preview. Check it and try again."
        : "This PDF is locked. Enter its password in the settings to preview it.",
      canContinue: false,
    };
  }
  if (/worker|module|mime|script/i.test(`${name} ${message}`)) {
    return {
      status: "error",
      errorCode: "worker",
      message: "The page renderer could not start. Retry the preview in this browser.",
      canContinue: true,
    };
  }
  if (/invalid|malformed|corrupt|format|header/i.test(`${name} ${message}`)) {
    return {
      status: "error",
      errorCode: "malformed",
      message: "This file does not contain a readable PDF preview.",
      canContinue: false,
    };
  }
  return {
    status: "error",
    errorCode: "render",
    message: "This page could not be previewed. Processing can still continue when supported.",
    canContinue: true,
  };
}

function usePdfPreviewModel(
  file: File | undefined,
  selectedPage: number,
  password: string,
): PdfPreviewModel {
  const [document, setDocument] = useState<LoadedPdf | null>(null);
  const [status, setStatus] = useState<PdfPreviewStatus>(file ? "loading" : "idle");
  const [failure, setFailure] = useState<PreviewFailure | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [activePageUrl, setActivePageUrl] = useState("");
  const [activeSize, setActiveSize] = useState({ width: 0, height: 0 });
  const [thumbnails, setThumbnails] = useState<ReadonlyMap<number, string>>(
    () => new Map(),
  );
  const [retryKey, setRetryKey] = useState(0);
  const activeUrlRef = useRef("");
  const thumbnailUrlsRef = useRef(new Map<number, string>());

  const clearRenderedUrls = useCallback(() => {
    if (activeUrlRef.current) URL.revokeObjectURL(activeUrlRef.current);
    activeUrlRef.current = "";
    thumbnailUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    thumbnailUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let loadedDocument: LoadedPdf | null = null;
    let alive = true;

    clearRenderedUrls();
    queueMicrotask(() => {
      if (!alive) return;
      setDocument(null);
      setPageCount(0);
      setActivePageUrl("");
      setActiveSize({ width: 0, height: 0 });
      setThumbnails(new Map());
      setFailure(null);
      setStatus(file ? "loading" : "idle");
    });

    if (!file) {
      return () => {
        alive = false;
        controller.abort();
      };
    }
    if (file.size > MAX_PREVIEW_BYTES) {
      queueMicrotask(() => {
        if (!alive) return;
        setFailure({
          status: "error",
          errorCode: "browser-limit",
          message: "This file is too large for a safe in-browser preview.",
          canContinue: false,
        });
        setStatus("error");
      });
      return () => {
        alive = false;
        controller.abort();
      };
    }

    void loadPdfDocument(file, {
      signal: controller.signal,
      password: password || undefined,
    })
      .then((value) => {
        loadedDocument = value;
        if (!alive) {
          void value.destroy();
          return;
        }
        setDocument(value);
        setPageCount(value.numPages);
      })
      .catch((error: unknown) => {
        if (!alive || (error as { name?: string })?.name === "AbortError") return;
        const nextFailure = classifyPdfError(error, password);
        setFailure(nextFailure);
        setStatus(nextFailure.status);
      });

    return () => {
      alive = false;
      controller.abort();
      clearRenderedUrls();
      if (loadedDocument) void loadedDocument.destroy();
    };
    // A retry deliberately reloads the PDF worker and document state.
  }, [clearRenderedUrls, file, password, retryKey]);

  const safeSelectedPage = clamp(selectedPage || 1, 1, Math.max(1, pageCount));

  useEffect(() => {
    if (!document) return;
    const controller = new AbortController();
    let alive = true;
    queueMicrotask(() => {
      if (alive) setStatus("loading");
    });
    void renderPdfPage(document, safeSelectedPage, {
      scale: 1.35,
      format: "image/jpeg",
      quality: 0.88,
      signal: controller.signal,
    })
      .then((rendered) => {
        if (!alive) return;
        const url = URL.createObjectURL(rendered.blob);
        if (activeUrlRef.current) URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = url;
        setActivePageUrl(url);
        setActiveSize({ width: rendered.width, height: rendered.height });
        // The selected page is already rendered at high quality, so reuse its
        // blob for the selected thumbnail immediately. This prevents a rail of
        // empty placeholders while a long or image-heavy document is still
        // generating the remaining thumbnails in the background.
        if (!thumbnailUrlsRef.current.has(safeSelectedPage)) {
          const thumbnailUrl = URL.createObjectURL(rendered.blob);
          thumbnailUrlsRef.current.set(safeSelectedPage, thumbnailUrl);
          setThumbnails(new Map(thumbnailUrlsRef.current));
        }
        setFailure(null);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (!alive || (error as { name?: string })?.name === "AbortError") return;
        const nextFailure = classifyPdfError(error, password);
        setFailure(nextFailure);
        setStatus(nextFailure.status);
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [document, password, safeSelectedPage]);

  const thumbnailPages = useMemo(() => {
    const pages = Array.from(
      { length: Math.min(pageCount, INITIAL_THUMBNAIL_COUNT) },
      (_, index) => index + 1,
    );
    if (safeSelectedPage > INITIAL_THUMBNAIL_COUNT) pages.push(safeSelectedPage);
    return pages;
  }, [pageCount, safeSelectedPage]);

  useEffect(() => {
    if (!document || !thumbnailPages.length) return;
    const controller = new AbortController();
    let alive = true;
    void (async () => {
      const queue = [
        safeSelectedPage,
        ...thumbnailPages.filter((pageNumber) => pageNumber !== safeSelectedPage),
      ];
      let nextIndex = 0;
      const renderNext = async () => {
        while (alive) {
          const index = nextIndex;
          nextIndex += 1;
          if (index >= queue.length) return;
          const pageNumber = queue[index];
          if (thumbnailUrlsRef.current.has(pageNumber)) continue;
          try {
            const rendered = await renderPdfPage(document, pageNumber, {
              scale: 0.24,
              format: "image/jpeg",
              quality: 0.76,
              signal: controller.signal,
            });
            if (!alive || thumbnailUrlsRef.current.has(pageNumber)) continue;
            const url = URL.createObjectURL(rendered.blob);
            thumbnailUrlsRef.current.set(pageNumber, url);
            setThumbnails(new Map(thumbnailUrlsRef.current));
          } catch (error: unknown) {
            if (
              !alive ||
              (error as { name?: string })?.name === "AbortError"
            )
              return;
            // One difficult page must not stop every later thumbnail.
          }
        }
      };
      await Promise.all(
        Array.from(
          {
            length: Math.min(THUMBNAIL_RENDER_CONCURRENCY, queue.length),
          },
          () => renderNext(),
        ),
      );
    })();
    return () => {
      alive = false;
      controller.abort();
    };
  }, [document, safeSelectedPage, thumbnailPages]);

  useEffect(
    () => () => {
      clearRenderedUrls();
    },
    [clearRenderedUrls],
  );

  return {
    status,
    errorCode: failure?.errorCode,
    message: failure?.message ?? "",
    canContinue: failure?.canContinue ?? true,
    pageCount,
    selectedPage: safeSelectedPage,
    activePageUrl,
    activeWidth: activeSize.width,
    activeHeight: activeSize.height,
    thumbnails,
    thumbnailPages,
    retry: () => setRetryKey((value) => value + 1),
  };
}

function operationConfig(props: BenchmarkExperienceProps): PreviewConfig {
  const kind = props.experience.experienceKind ?? "";
  const values = props.experienceValues;
  const configs: Record<string, PreviewConfig> = {
    "pdf-compressor": {
      title: "Document compression preview",
      badge: String(values.pdfCompression ?? "balanced"),
      icon: "minimize-square-3-bold-duotone",
      settingLabel: "Compression",
      settingValue: String(values.pdfCompression ?? "Balanced"),
      output: "Optimized PDF",
    },
    "pdf-to-word": {
      title: "PDF page preview",
      badge: String(values.pdfLayout ?? "flow"),
      icon: "document-text-bold-duotone",
      settingLabel: "Word layout",
      settingValue:
        values.pdfLayout === "layout" ? "Image based" : "Editable flow",
      output: "Word DOCX",
    },
    "pdf-to-jpg": {
      title: "Page image preview",
      badge: `${Number(values.pdfDpi ?? 180)} DPI`,
      icon: "gallery-wide-bold-duotone",
      settingLabel: "JPG quality",
      settingValue: `${Number(values.pdfJpgQuality ?? 88)}%`,
      output: "JPG / ZIP",
    },
    "pdf-to-excel": {
      title: "Table extraction preview",
      badge: "Table mapping",
      icon: "database",
      settingLabel: "Header row",
      settingValue: values.pdfTableHeader === false ? "Disabled" : "Enabled",
      output: "Excel XLSX",
    },
    "word-to-pdf": {
      title: "Source document preview",
      badge: "LibreOffice layout",
      icon: "document-text-bold-duotone",
      settingLabel: "Privacy",
      settingValue: "Local conversion",
      output: "PDF document",
    },
    "jpg-to-pdf": {
      title: "Image page preview",
      badge: `${props.files.length || 1} image${props.files.length === 1 ? "" : "s"}`,
      icon: "gallery-wide-bold-duotone",
      settingLabel: "Page fit",
      settingValue: String(values.pdfImageFit ?? "Contain"),
      output: "PDF document",
    },
    "merge-pdf": {
      title: "Merge order preview",
      badge: `${props.files.length || 1} file${props.files.length === 1 ? "" : "s"}`,
      icon: "documents-bold-duotone",
      settingLabel: "Order",
      settingValue: "File list order",
      output: "Merged PDF",
    },
    "split-pdf": {
      title: "Split page preview",
      badge: String(values.pdfSplitMode ?? "all"),
      icon: "layers-bold-duotone",
      settingLabel: "Split mode",
      settingValue: String(values.pdfSplitMode ?? "All pages"),
      output: "PDF files / ZIP",
    },
    "delete-pdf-pages": {
      title: "Page removal preview",
      badge: `Remove ${String(values.pdfDeletePages ?? "") || "none"}`,
      icon: "trash",
      settingLabel: "Remove pages",
      settingValue: String(values.pdfDeletePages ?? "None"),
      output: "Cleaned PDF",
    },
    "password-protect-pdf": {
      title: "Document protection preview",
      badge: "AES-256",
      icon: "lock",
      settingLabel: "Password",
      settingValue: props.note.length >= 8 ? "Ready" : "Required",
      output: "Protected PDF",
    },
    "remove-pdf-password": {
      title: "Locked document preview",
      badge: props.note ? "Password entered" : "Locked",
      icon: "lock",
      settingLabel: "Unlock status",
      settingValue: props.note ? "Checking" : "Password required",
      output: "Unlocked PDF",
    },
    "sign-pdf": {
      title: "Visible signature preview",
      badge: `Page ${Number(values.pdfSelectedPage ?? 1)}`,
      icon: "pen-new-square-bold-duotone",
      settingLabel: "Signature",
      settingValue: props.note || "Visual mark",
      output: "Signed PDF copy",
    },
    "pdf-annotator": {
      title: "Annotation placement preview",
      badge: props.annotationKind || "note",
      icon: "pen-new-square-bold-duotone",
      settingLabel: "Mark type",
      settingValue: props.annotationKind || "Note",
      output: "Annotated PDF",
    },
    "pdf-ocr": {
      title: "OCR page preview",
      badge: "English OCR",
      icon: "magic",
      settingLabel: "Recognition",
      settingValue: "Searchable text",
      output: "PDF + TXT",
    },
    "ppt-to-pdf": {
      title: "Presentation source preview",
      badge: "Slide layout",
      icon: "presentation-graph-bold-duotone",
      settingLabel: "Pagination",
      settingValue: "One slide per page",
      output: "PDF document",
    },
    "rotate-pdf": {
      title: "Page rotation preview",
      badge: `${Number(values.pdfRotateAngle ?? 90)} degrees`,
      icon: "restart",
      settingLabel: "Rotation",
      settingValue: `${Number(values.pdfRotateAngle ?? 90)} degrees`,
      output: "Rotated PDF",
    },
    "add-pdf-page-numbers": {
      title: "Page-number placement preview",
      badge: String(values.pdfNumberPosition ?? "bottom-center").replaceAll("-", " "),
      icon: "hashtag-square-bold-duotone",
      settingLabel: "Number format",
      settingValue: String(values.pdfNumberFormat ?? "page-total"),
      output: "Numbered PDF",
    },
    "reverse-pdf-pages": {
      title: "Reversed order preview",
      badge: String(values.pdfReverseScope ?? "all"),
      icon: "restart",
      settingLabel: "Order",
      settingValue: "Last page first",
      output: "Reordered PDF",
    },
    "pdf-metadata-cleaner": {
      title: "Document privacy preview",
      badge: "Metadata only",
      icon: "shield",
      settingLabel: "Page content",
      settingValue: "Unchanged",
      output: "Clean PDF",
    },
    "flatten-pdf-forms": {
      title: "Form appearance preview",
      badge: "Static fields",
      icon: "layers-bold-duotone",
      settingLabel: "Form fields",
      settingValue: "Flattened",
      output: "Stable PDF",
    },
  };
  return (
    configs[kind] ?? {
      title: "Document preview",
      badge: "Local preview",
      icon: "document-text-bold-duotone",
      settingLabel: "Processing",
      settingValue: "Browser only",
      output: "PDF document",
    }
  );
}

function parsePageSet(value: unknown, pageCount: number) {
  const pages = new Set<number>();
  String(value ?? "")
    .split(/[\s,]+/)
    .forEach((part) => {
      const range = /^(\d+)\s*-\s*(\d+)$/.exec(part);
      if (range) {
        const start = clamp(Number(range[1]), 1, pageCount);
        const end = clamp(Number(range[2]), start, pageCount);
        for (let page = start; page <= end; page += 1) pages.add(page);
      } else if (/^\d+$/.test(part)) {
        pages.add(clamp(Number(part), 1, pageCount));
      }
    });
  return pages;
}

function pageStatus(
  props: BenchmarkExperienceProps,
  pageNumber: number,
  pageCount: number,
) {
  const kind = props.experience.experienceKind;
  const values = props.experienceValues;
  if (kind === "delete-pdf-pages") {
    return parsePageSet(values.pdfDeletePages, pageCount).has(pageNumber)
      ? "Remove"
      : "Keep";
  }
  if (kind === "rotate-pdf") {
    const affected =
      values.pdfRotateScope !== "selected" ||
      parsePageSet(values.pdfRotatePages, pageCount).has(pageNumber);
    return affected ? `${Number(values.pdfRotateAngle ?? 90)} degrees` : "Keep";
  }
  if (kind === "reverse-pdf-pages") return `Becomes ${pageCount - pageNumber + 1}`;
  if (kind === "split-pdf") return "New PDF";
  return `Page ${pageNumber}`;
}

function PreviewMetrics({
  source,
  config,
}: {
  source: string;
  config: PreviewConfig;
}) {
  return (
    <footer className="pdf-preview-metrics">
      <span>
        <AppIcon name="documents-bold-duotone" />
        <small>Source</small>
        <strong>{source}</strong>
      </span>
      <span>
        <AppIcon name="slider" />
        <small>{config.settingLabel}</small>
        <strong>{config.settingValue}</strong>
      </span>
      <span>
        <AppIcon name="fileCheck" />
        <small>Output</small>
        <strong>{config.output}</strong>
      </span>
    </footer>
  );
}

function PreviewHeader({ config, status }: { config: PreviewConfig; status: PdfPreviewStatus }) {
  return (
    <header className="pdf-preview-header">
      <span>
        <i className={`pdf-preview-status-dot status-${status}`} />
        <AppIcon name={config.icon} />
        <strong>{config.title}</strong>
      </span>
      <em>{config.badge}</em>
    </header>
  );
}

function PreviewMessage({
  model,
  file,
}: {
  model: PdfPreviewModel;
  file?: File;
}) {
  const loading = model.status === "loading";
  const locked = model.status === "locked";
  return (
    <div
      className={`pdf-preview-message state-${model.status}`}
      role={loading ? "status" : "alert"}
    >
      <span className="pdf-preview-message-icon">
        <AppIcon
          name={loading ? "document-text-bold-duotone" : locked ? "lock" : "warning"}
          size={34}
        />
      </span>
      <div>
        <strong>
          {loading
            ? "Preparing a clear page preview…"
            : locked
              ? "Password needed for preview"
              : "Preview unavailable"}
        </strong>
        <p>
          {loading
            ? `${file?.name ?? "Document"} stays on this device.`
            : model.message}
        </p>
        {!loading && model.canContinue ? (
          <small>Document processing remains available when the operation supports it.</small>
        ) : null}
      </div>
      {!loading ? (
        <button type="button" onClick={model.retry}>
          <AppIcon name="restart" /> Retry preview
        </button>
      ) : (
        <i className="pdf-preview-loading-bar" />
      )}
    </div>
  );
}

function OperationOverlay({
  props,
  model,
}: {
  props: BenchmarkExperienceProps;
  model: PdfPreviewModel;
}) {
  const kind = props.experience.experienceKind;
  const values = props.experienceValues;
  if (kind === "add-pdf-page-numbers") {
    const start = Number(values.pdfNumberStart ?? 1) + model.selectedPage - 1;
    const format = String(values.pdfNumberFormat ?? "page-total");
    const label =
      format === "plain"
        ? String(start)
        : format === "page"
          ? `Page ${start}`
          : `${start} / ${model.pageCount + Number(values.pdfNumberStart ?? 1) - 1}`;
    return (
      <span
        className={`pdf-live-overlay page-number ${String(values.pdfNumberPosition ?? "bottom-center")}`}
      >
        {label}
      </span>
    );
  }
  if (kind === "pdf-to-excel")
    return (
      <>
        <span className="pdf-live-region region-one">Detected table</span>
        <span className="pdf-live-region region-two">Detected rows</span>
      </>
    );
  if (kind === "pdf-ocr") return <i className="pdf-live-scan-line" />;
  if (kind === "delete-pdf-pages") {
    const removed = parsePageSet(values.pdfDeletePages, model.pageCount).has(
      model.selectedPage,
    );
    return removed ? (
      <span className="pdf-live-overlay warning-mark">
        <AppIcon name="trash" /> Removed in output
      </span>
    ) : null;
  }
  if (kind === "password-protect-pdf")
    return (
      <span className="pdf-live-overlay protection-mark">
        <AppIcon name="lock" /> AES-256 after export
      </span>
    );
  if (kind === "flatten-pdf-forms")
    return (
      <span className="pdf-live-overlay flatten-mark">
        <AppIcon name="layers-bold-duotone" /> Fields become static
      </span>
    );
  if (kind === "pdf-metadata-cleaner")
    return (
      <span className="pdf-live-overlay privacy-mark">
        <AppIcon name="shield" /> Page content is unchanged
      </span>
    );
  if (kind === "pdf-compressor")
    return (
      <span className="pdf-live-overlay compression-mark">
        <AppIcon name="minimize-square-3-bold-duotone" />
        {String(values.pdfCompression ?? "Balanced")} profile
      </span>
    );
  if (kind === "split-pdf")
    return <span className="pdf-live-overlay split-mark">Exports as its own PDF</span>;
  if (kind === "reverse-pdf-pages")
    return (
      <span className="pdf-live-overlay order-mark">
        Output position {model.pageCount - model.selectedPage + 1}
      </span>
    );
  return null;
}

function PdfPageViewer({
  props,
  model,
}: {
  props: BenchmarkExperienceProps;
  model: PdfPreviewModel;
}) {
  const kind = props.experience.experienceKind;
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const isDraggableMark = kind === "sign-pdf" || kind === "pdf-annotator";
  const angle = kind === "rotate-pdf" ? Number(props.experienceValues.pdfRotateAngle ?? 90) : 0;

  const moveMark = (clientX: number, clientY: number) => {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds) return;
    props.setAnnotationX(clamp(((clientX - bounds.left) / bounds.width) * 100, 5, 82));
    props.setAnnotationY(clamp(((clientY - bounds.top) / bounds.height) * 100, 8, 88));
  };

  const pointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging) moveMark(event.clientX, event.clientY);
  };

  return (
    <div className="pdf-viewer-layout">
      <aside className="pdf-thumbnail-rail" aria-label="PDF pages">
        {model.thumbnailPages.map((pageNumber) => {
          const selected = pageNumber === model.selectedPage;
          const state = pageStatus(props, pageNumber, model.pageCount);
          return (
            <button
              type="button"
              key={pageNumber}
              className={selected ? "selected" : ""}
              aria-pressed={selected}
              aria-label={`Preview page ${pageNumber}`}
              onClick={() => props.updateExperienceValue("pdfSelectedPage", pageNumber)}
            >
              <span>
                {model.thumbnails.get(pageNumber) ? (
                  <img src={model.thumbnails.get(pageNumber)} alt="" />
                ) : (
                  <i className="pdf-thumbnail-skeleton" />
                )}
              </span>
              <b>Page {pageNumber}</b>
              <small>{state}</small>
            </button>
          );
        })}
        {model.pageCount > INITIAL_THUMBNAIL_COUNT ? (
          <div className="pdf-thumbnail-more">
            +{model.pageCount - INITIAL_THUMBNAIL_COUNT} more
          </div>
        ) : null}
      </aside>
      <main className="pdf-active-page-area">
        <nav className="pdf-page-toolbar" aria-label="Page navigation">
          <button
            type="button"
            aria-label="Previous PDF page"
            disabled={model.selectedPage <= 1}
            onClick={() =>
              props.updateExperienceValue("pdfSelectedPage", model.selectedPage - 1)
            }
          >
            <AppIcon name="arrowLeft" />
          </button>
          <span>
            Page <strong>{model.selectedPage}</strong> of {model.pageCount}
          </span>
          <button
            type="button"
            aria-label="Next PDF page"
            disabled={model.selectedPage >= model.pageCount}
            onClick={() =>
              props.updateExperienceValue("pdfSelectedPage", model.selectedPage + 1)
            }
          >
            <AppIcon name="arrowRight" />
          </button>
          <em>Local preview</em>
        </nav>
        <div
          ref={stageRef}
          className="pdf-document-stage"
          onPointerMove={pointerMove}
          onPointerUp={(event) => {
            if (dragging) moveMark(event.clientX, event.clientY);
            setDragging(false);
          }}
          onPointerCancel={() => setDragging(false)}
        >
          <figure
            className="pdf-page-frame"
            style={
              {
                "--pdf-page-ratio": `${model.activeWidth || 1} / ${model.activeHeight || 1}`,
              } as CSSProperties
            }
          >
            <img
              src={model.activePageUrl}
              alt={`PDF page ${model.selectedPage}`}
              style={angle ? { transform: `rotate(${angle}deg) scale(.82)` } : undefined}
            />
            <OperationOverlay props={props} model={model} />
            {isDraggableMark ? (
              <button
                type="button"
                className={`pdf-draggable-mark kind-${kind === "sign-pdf" ? "signature" : props.annotationKind}`}
                style={{
                  left: `${props.annotationX}%`,
                  top: `${props.annotationY}%`,
                  color: props.annotationColor,
                  borderColor: props.annotationColor,
                  background: `${props.annotationColor}18`,
                }}
                onClick={(event) => moveMark(event.clientX, event.clientY)}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDragging(true);
                }}
              >
                <AppIcon
                  name={kind === "sign-pdf" ? "pen-new-square-bold-duotone" : "magic"}
                />
                <span>{props.note || (kind === "sign-pdf" ? "Signature" : "Reviewed")}</span>
              </button>
            ) : null}
          </figure>
        </div>
      </main>
    </div>
  );
}

function useImageUrls(files: File[]) {
  const imageFiles = useMemo(
    () => files.filter((file) => file.type.startsWith("image/")),
    [files],
  );
  const urls = useMemo(
    () => imageFiles.map((file) => URL.createObjectURL(file)),
    [imageFiles],
  );
  useEffect(
    () => () => urls.forEach((url) => URL.revokeObjectURL(url)),
    [urls],
  );
  return { imageFiles, urls };
}

function SourceFilePreview({
  props,
  config,
}: {
  props: BenchmarkExperienceProps;
  config: PreviewConfig;
}) {
  const { imageFiles, urls } = useImageUrls(props.files);
  const selected = clamp(
    Number(props.experienceValues.pdfSelectedPage ?? 1),
    1,
    Math.max(1, urls.length),
  );
  const file = props.files[0];
  const imageMode = props.experience.experienceKind === "jpg-to-pdf" && urls.length > 0;
  return (
    <div className="benchmark-preview pdf-preview-shell source-file-preview-shell">
      <PreviewHeader config={config} status="ready" />
      {imageMode ? (
        <div className="pdf-viewer-layout source-image-layout">
          <aside className="pdf-thumbnail-rail" aria-label="Image pages">
            {urls.map((url, index) => (
              <button
                type="button"
                key={`${imageFiles[index].name}-${index}`}
                className={selected === index + 1 ? "selected" : ""}
                aria-pressed={selected === index + 1}
                onClick={() => props.updateExperienceValue("pdfSelectedPage", index + 1)}
              >
                <span>
                  <img src={url} alt="" />
                </span>
                <b>Page {index + 1}</b>
                <small>{imageFiles[index].name}</small>
              </button>
            ))}
          </aside>
          <main className="pdf-active-page-area">
            <nav className="pdf-page-toolbar">
              <span>
                Image <strong>{selected}</strong> of {urls.length}
              </span>
              <em>Contained on page</em>
            </nav>
            <div className="pdf-document-stage">
              <figure className="pdf-page-frame source-image-page">
                <img src={urls[selected - 1]} alt={`Image page ${selected}`} />
              </figure>
            </div>
          </main>
        </div>
      ) : (
        <div className="pdf-source-summary">
          <span className="pdf-source-file-icon">
            <AppIcon name={config.icon} size={42} />
          </span>
          <div>
            <small>Selected source</small>
            <strong>{file?.name ?? "Choose a source document"}</strong>
            <p>
              {props.experience.experienceKind === "ppt-to-pdf"
                ? "Each supported slide becomes one PDF page. Charts, animations, and SmartArt are checked during conversion."
                : "LibreOffice converts the original DOCX locally, preserving its page sizes, typography, tables, images, headers, footers, and pagination as closely as the installed fonts allow."}
            </p>
          </div>
          <span className="pdf-source-file-facts">
            <b>{file ? formatBytes(file.size) : "No file"}</b>
            <small>{file?.name.split(".").pop()?.toUpperCase() || "Document"}</small>
          </span>
        </div>
      )}
      <PreviewMetrics
        source={
          imageMode
            ? `${urls.length} image${urls.length === 1 ? "" : "s"}`
            : file
              ? formatBytes(file.size)
              : "No file"
        }
        config={config}
      />
    </div>
  );
}

export function PdfPreviewExperience(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind ?? "";
  const config = operationConfig(props);
  const sourceNeedsPdf = !["word-to-pdf", "jpg-to-pdf", "ppt-to-pdf"].includes(kind);
  const selectedPage = Math.max(1, Number(props.experienceValues.pdfSelectedPage ?? 1));
  const password = kind === "remove-pdf-password" ? props.note : "";
  const pdfFile = sourceNeedsPdf ? props.files[0] : undefined;
  const model = usePdfPreviewModel(pdfFile, selectedPage, password);

  useEffect(() => {
    if (model.pageCount && selectedPage > model.pageCount)
      props.updateExperienceValue("pdfSelectedPage", model.pageCount);
  }, [model.pageCount, props, selectedPage]);

  if (!sourceNeedsPdf) return <SourceFilePreview props={props} config={config} />;

  const showViewer = model.status === "ready" && Boolean(model.activePageUrl);
  return (
    <div
      className={`benchmark-preview pdf-preview-shell operation-${kind}`}
      data-preview-status={model.status}
    >
      <PreviewHeader config={config} status={model.status} />
      {showViewer ? (
        <PdfPageViewer props={props} model={model} />
      ) : (
        <PreviewMessage model={model} file={pdfFile} />
      )}
      <PreviewMetrics
        source={
          model.pageCount
            ? `${model.pageCount} page${model.pageCount === 1 ? "" : "s"}`
            : model.status === "locked"
              ? "Locked document"
              : model.status === "error"
                ? "Not available"
                : "Reading document"
        }
        config={config}
      />
    </div>
  );
}
