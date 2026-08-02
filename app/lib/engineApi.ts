type Primitive = string | number | boolean | null | undefined;

declare global {
  interface Window {
    __NEXTGEN_ENGINE__?: { apiBaseUrl?: string };
  }
}

export type EngineJob = {
  id: string;
  operation: string;
  status: "queued" | "processing" | "ready" | "error" | "cancelled";
  stage: string;
  progress: number;
  message: string;
  error?: string | null;
  result?: {
    fileName: string;
    mimeType: string;
    size: number;
    downloadUrl: string;
  } | null;
  metadata?: Record<string, unknown>;
};

export type RemoteMediaFormat = {
  id: string;
  label: string;
  extension: string;
  container: string;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  bitrateKbps?: number | null;
  audioBitrateKbps?: number | null;
  fileSize?: number | null;
  videoCodec: string;
  audioCodec: string;
  protocol: string;
  hasVideo: boolean;
  hasAudio: boolean;
  audioOnly: boolean;
  videoOnly: boolean;
  dynamicRange?: string;
  language?: string | null;
};

export type RemoteMediaCatalog = {
  platform: string;
  id: string;
  title: string;
  duration?: number | null;
  thumbnail?: string | null;
  uploader?: string | null;
  live: boolean;
  formats: RemoteMediaFormat[];
  presets: Array<{ id: string; label: string; description: string }>;
  outputFormats: { video: string[]; audio: string[] };
  formatCount: number;
  rightsNotice: string;
};

function cleanBaseUrl(value: string) {
  return value.trim().replace(/\/+$/, "");
}

export function getEngineApiBaseUrl() {
  if (typeof window === "undefined") return "";
  const runtime = cleanBaseUrl(window.__NEXTGEN_ENGINE__?.apiBaseUrl || "");
  if (runtime) return runtime;
  const built = cleanBaseUrl(
    String(process.env.NEXT_PUBLIC_ENGINE_API_URL || ""),
  );
  if (built) return built;
  return ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? "http://127.0.0.1:8788"
    : "";
}

export function engineIsConfigured() {
  return Boolean(getEngineApiBaseUrl());
}

function absoluteEngineUrl(path: string) {
  const base = getEngineApiBaseUrl();
  if (!base)
    throw new Error(
      "The download engine is not connected yet. Deploy the VPS engine and set public/engine-config.js.",
    );
  return new URL(path, `${base}/`).toString();
}

async function engineFetch(path: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(absoluteEngineUrl(path), {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.headers || {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error(
      "The processing engine could not be reached. Confirm that its HTTPS health check is online.",
    );
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      detail?: string;
      error?: string;
    } | null;
    throw new Error(
      payload?.detail || payload?.error || `Engine request failed (${response.status}).`,
    );
  }
  return response;
}

export async function loadRemoteMediaFormats(input: {
  operation: string;
  url: string;
  rightsConfirmed: boolean;
  signal?: AbortSignal;
}) {
  const response = await engineFetch("v1/media/formats", {
    method: "POST",
    signal: input.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload = (await response.json()) as { ok: boolean } & RemoteMediaCatalog;
  return payload;
}

function serializableOptions(values: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) =>
      ["string", "number", "boolean"].includes(typeof value),
    ),
  );
}

async function cancelEngineJob(jobId: string) {
  await fetch(absoluteEngineUrl(`v1/jobs/${jobId}`), {
    method: "DELETE",
  }).catch(() => undefined);
}

function delayWithSignal(milliseconds: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      signal?.removeEventListener("abort", abort);
      resolve();
    };
    const abort = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      reject(new DOMException("Cancelled", "AbortError"));
    };
    const timer = window.setTimeout(finish, milliseconds);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

async function waitForEngineJob(
  initial: EngineJob,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: number) => void;
  },
) {
  let job = initial;
  const abort = () => void cancelEngineJob(job.id);
  options.signal?.addEventListener("abort", abort, { once: true });
  try {
    while (!(["ready", "error", "cancelled"] as string[]).includes(job.status)) {
      if (options.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      options.onProgress?.(Math.max(4, Math.min(98, job.progress || 4)));
      await delayWithSignal(650, options.signal);
      const response = await engineFetch(`v1/jobs/${job.id}`, {
        signal: options.signal,
      });
      const payload = (await response.json()) as { ok: boolean; job: EngineJob };
      job = payload.job;
    }
  } finally {
    options.signal?.removeEventListener("abort", abort);
  }
  if (job.status === "cancelled") throw new DOMException("Cancelled", "AbortError");
  if (job.status === "error")
    throw new Error(job.error || "The processing engine could not complete this job.");
  if (!job.result) throw new Error("The engine finished without a downloadable artifact.");
  options.onProgress?.(100);
  return job;
}

export async function createRemoteMediaDownload(input: {
  operation: string;
  url: string;
  rightsConfirmed: boolean;
  formatId: string;
  outputFormat: string;
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
}) {
  const response = await engineFetch("v1/media/download", {
    method: "POST",
    signal: input.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload = (await response.json()) as { ok: boolean; job: EngineJob };
  const job = await waitForEngineJob(payload.job, input);
  return {
    job,
    downloadUrl: absoluteEngineUrl(job.result!.downloadUrl),
  };
}

export async function processEngineFiles(input: {
  operation: string;
  toolSlug: string;
  files: File[];
  options: Record<string, unknown>;
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
}) {
  const data = new FormData();
  data.set("operation", input.operation);
  data.set(
    "options",
    JSON.stringify({
      ...serializableOptions(input.options),
      toolSlug: input.toolSlug,
    }),
  );
  input.files.forEach((file) => data.append("files", file, file.name));
  const response = await engineFetch("v1/jobs", {
    method: "POST",
    body: data,
    signal: input.signal,
  });
  const payload = (await response.json()) as { ok: boolean; job: EngineJob };
  const job = await waitForEngineJob(payload.job, input);
  const artifactResponse = await fetch(absoluteEngineUrl(job.result!.downloadUrl), {
    signal: input.signal,
  });
  if (!artifactResponse.ok)
    throw new Error("The engine result expired before it could be downloaded.");
  return {
    blob: await artifactResponse.blob(),
    fileName: job.result!.fileName,
    message: job.message,
    details: [
      "Processed by the private open-source engine",
      `${Math.max(1, Math.round(job.result!.size / 1024))} KB output`,
      "Temporary server files expire automatically",
    ],
    data: { engineJobId: job.id, ...job.metadata },
  };
}

export async function processWebpagePdf(input: {
  url: string;
  options: Record<string, Primitive>;
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
}) {
  const response = await engineFetch("v1/webpage/pdf", {
    method: "POST",
    signal: input.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: input.url, options: input.options }),
  });
  const payload = (await response.json()) as { ok: boolean; job: EngineJob };
  const job = await waitForEngineJob(payload.job, input);
  const artifactResponse = await fetch(absoluteEngineUrl(job.result!.downloadUrl), {
    signal: input.signal,
  });
  if (!artifactResponse.ok) throw new Error("The webpage PDF result has expired.");
  return {
    blob: await artifactResponse.blob(),
    fileName: job.result!.fileName,
    message: "The webpage PDF is ready.",
    details: ["Rendered by isolated Chromium", "Private-network addresses blocked"],
    data: { engineJobId: job.id, ...job.metadata },
  };
}
