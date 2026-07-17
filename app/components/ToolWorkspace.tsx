/* Dynamic local Blob URLs and remote thumbnail previews require native img elements. */
/* eslint-disable @next/next/no-img-element */
"use client";

import { AnimatePresence, motion } from "motion/react";
import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ToolCategory, ToolDefinition, ToolField } from "../data/tools";
import { getToolIcon } from "../data/tools";
import { downloadResult, generateQrResult, processLocalFiles, ProcessResult } from "../lib/clientProcessors";
import { getYoutubeId } from "../lib/socialUrls";
import { AppIcon } from "./AppIcon";
import { MotionState } from "./MotionSystem";

type WorkspaceState = "input" | "ready" | "processing" | "result";
type Values = Record<string, string | number | boolean>;

const mediaDownloadOperations = new Set([
  "youtube-download",
  "instagram-download",
  "tiktok-download",
  "facebook-download",
  "x-download",
  "vimeo-download",
  "direct-media-download",
  "stream-download",
]);

function isMediaDownloadOperation(operation: string) {
  return mediaDownloadOperations.has(operation);
}

const examples: Record<string, string> = {
  "json-format": '{"name":"Nextgen DLM","private":true,"tools":["image","pdf","social"]}',
  base64: "Useful browser tools",
  "url-encode": "https://example.com/search?q=private file tools",
  "html-minify": "<main>\n  <h1>Useful tools</h1>\n  <p>Files stay under your control.</p>\n</main>",
  "css-minify": ".tool-card {\n  display: grid;\n  gap: 16px;\n  color: #0b1735;\n}",
  "color-convert": "#0AA36C",
  "csv-view": "Tool,Category,Private\nCompress Image,Image,Yes\nLoan Calculator,Calculator,Yes",
  "dedupe-lines": "image\npdf\nvideo\nimage\naudio\npdf",
  "case-convert": "useful tools for every everyday task.",
  "word-counter": "Paste or type your content here to count words, characters, sentences, and reading time.",
  "csv-to-json": "Name,Category,Free\nImage Compressor,Image,Yes\nTip Calculator,Calculator,Yes",
  "json-to-csv": '[{"name":"Image Compressor","category":"Image"},{"name":"Tip Calculator","category":"Calculator"}]',
  "markdown-to-html": "# Better tools\n\nTurn **busy work** into useful results.\n\n- Private\n- Fast\n- Clear",
  "html-to-text": "<article><h1>Useful tools</h1><p>Clean browser-first workflows.</p></article>",
  "text-to-doc": "Useful Tools\n\nA clear document created directly from plain text.",
  "sort-csv": "Name,Score\nSam,82\nAlex,95\nJordan,88",
  "remove-empty-rows": "Name,Score\n\nSam,82\n,\nAlex,95",
  "word-frequency": "Useful tools save time. The most useful tools make repeated tasks simpler and faster.",
  "jwt-decode": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEyMyIsInJvbGUiOiJlZGl0b3IifQ.signature",
  sha256: "Hash this useful text",
  "xml-format": "<tools><tool><name>Image Compressor</name><free>true</free></tool></tools>",
  "sql-format": "select name, category from tools where free = true order by name",
  slug: "Useful Free Browser Tools for Everyone",
  "remove-line-breaks": "This paragraph was\nwrapped across several\nshort lines.",
  "sort-lines": "Zebra\nApple\nMango\nBanana",
  "reverse-text": "Nextgen DLM",
  "find-replace": "Replace old habits with old workflows that work better.",
  "extract-emails": "Contact hello@example.com or support@nextgen.test for help.",
  "extract-urls": "Useful links: https://example.com/tools and https://example.com/privacy.",
  "keyword-density": "Browser tools make file tools and text tools useful for everyday browser tasks.",
  "remove-emojis": "Useful tools ✨ make work faster 🚀 and clearer ✅.",
  "character-frequency": "Useful browser tools",
  "text-diff": "A useful tool library\nwith clear results.",
  "tweet-counter": "A useful browser tool should solve one task clearly, quickly, and privately.",
  "linkedin-format": "Good tools remove friction. They make the next action obvious. That is the standard we are building toward.",
  "social-format": "A better workflow starts with the right small tool.",
};

function defaultValues(tool: ToolDefinition): Values {
  const today = new Date();
  const birthday = new Date(today.getFullYear() - 30, today.getMonth(), Math.max(1, today.getDate() - 9));
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const fieldDefaults = Object.fromEntries((tool.fields ?? []).map((field) => [field.name, field.defaultValue ?? ""]));
  const base: Values = { input: examples[tool.operation] ?? "", decode: false, minified: false, ...fieldDefaults };
  if (tool.operation === "age") return { ...base, birthDate: iso(birthday), targetDate: iso(today) };
  if (tool.operation === "percentage") return { ...base, value: 250, percent: 18 };
  if (tool.operation === "unit") return { ...base, value: 1, from: "m", to: "ft" };
  if (tool.operation === "password") return { ...base, length: 20 };
  if (tool.operation === "invoice") return { ...base, business: "Nextgen Studio", client: "Sample Client", description: "Design and development services", amount: 1250, dueDate: iso(new Date(today.getTime() + 14 * 86_400_000)) };
  if (["youtube-thumbnail", "youtube-video-preview"].includes(tool.operation)) return { ...base, input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" };
  if (tool.operation === "youtube-download") return { ...base, input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" };
  if (tool.operation === "instagram-download") return { ...base, input: "https://www.instagram.com/reel/C8example/" };
  if (tool.operation === "tiktok-download") return { ...base, input: "https://www.tiktok.com/@tiktok/video/7106594312292453675" };
  if (tool.operation === "facebook-download") return { ...base, input: "https://www.facebook.com/Meta/posts/10100000000000000" };
  if (tool.operation === "x-download") return { ...base, input: "https://x.com/X/status/1796224003395506513" };
  if (tool.operation === "vimeo-download") return { ...base, input: "https://vimeo.com/76979871" };
  if (["direct-media-download", "stream-download"].includes(tool.operation)) return { ...base, input: "https://example.com/media/sample.mp4" };
  if (tool.operation === "webpage-to-pdf") return { ...base, input: "https://example.com" };
  return base;
}

function fileKey(file: File) { return `${file.name}-${file.size}-${file.lastModified}`; }
function formatBytes(bytes: number) { return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`; }
function friendlyFormat(format: string) {
  const normalized = format.trim().replace(/^\./, "").replace("/*", "");
  return normalized ? normalized.toUpperCase() : "FILE";
}

function createDemoAudioFile() {
  const sampleRate = 22_050;
  const durationSeconds = 4;
  const sampleCount = sampleRate * durationSeconds;
  const buffer = new ArrayBuffer(44 + sampleCount * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + sampleCount * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, sampleCount * 2, true);

  for (let index = 0; index < sampleCount; index += 1) {
    const time = index / sampleRate;
    const pulse = .55 + .45 * Math.sin(Math.PI * 2 * .82 * time);
    const fade = Math.min(1, time * 4, (durationSeconds - time) * 4);
    const sample = Math.sin(Math.PI * 2 * 220 * time) * .5 + Math.sin(Math.PI * 2 * 330 * time) * .24 + Math.sin(Math.PI * 2 * 440 * time) * .12;
    view.setInt16(44 + index * 2, Math.max(-1, Math.min(1, sample * pulse * fade)) * 0x7fff, true);
  }

  return new File([buffer], "nextgen-audio-demo.wav", { type: "audio/wav", lastModified: Date.now() });
}

async function createDemoImageFile() {
  const response = await fetch("/tool-universe.png");
  if (!response.ok) throw new Error("The sample image could not be loaded.");
  const blob = await response.blob();
  return new File([blob], "nextgen-image-demo.png", { type: blob.type || "image/png", lastModified: Date.now() });
}

async function createDemoPdfFile() {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  ["Browser-first workflow", "Clear visual output", "Private local processing"].forEach((title, index) => {
    const page = pdf.addPage([612, 792]);
    page.drawRectangle({ x: 0, y: 718, width: 612, height: 74, color: rgb(.39, .2, .9) });
    page.drawText(`NEXTGEN DLM  /  SAMPLE ${index + 1}`, { x: 48, y: 752, size: 11, font: bold, color: rgb(1, 1, 1) });
    page.drawText(title, { x: 48, y: 650, size: 28, font: bold, color: rgb(.05, .09, .2) });
    page.drawText("A polished sample document for previewing this tool safely in your browser.", { x: 48, y: 610, size: 13, font, color: rgb(.28, .33, .44) });
    for (let line = 0; line < 7; line += 1) page.drawRectangle({ x: 48, y: 548 - line * 34, width: line % 3 === 2 ? 320 : 500, height: 9, color: rgb(.86, .88, .93) });
  });
  const pdfBytes = Uint8Array.from(await pdf.save());
  return new File([pdfBytes.buffer], "nextgen-document-demo.pdf", { type: "application/pdf", lastModified: Date.now() });
}

function createDemoDocumentFiles(operation: string) {
  if (operation === "merge-text-docs") return [
    new File(["Project overview\n\nA clear first chapter for the merged document."], "project-overview.txt", { type: "text/plain" }),
    new File(["Implementation notes\n\nA useful second chapter with the next actions."], "implementation-notes.txt", { type: "text/plain" }),
  ];
  const table = "Name,Category,Private\nImage Compressor,Image,Yes\nJSON Formatter,Developer,Yes\nAge Calculator,Calculator,Yes";
  if (["table-to-csv", "csv-to-excel"].includes(operation)) return [new File([table], "nextgen-tools-demo.csv", { type: "text/csv" })];
  return [new File(["Nextgen DLM\n\nA clean browser-first document created without uploading your content."], "nextgen-document-demo.txt", { type: "text/plain" })];
}

async function createDemoArchiveFiles(operation: string) {
  if (operation === "zip-create") return createDemoDocumentFiles("merge-text-docs");
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  zip.file("project/readme.txt", "A private browser-first archive demo.");
  zip.file("project/data/tools.csv", "Tool,Category\nImage Compressor,Image\nJSON Formatter,Developer");
  zip.file("project/notes/next-steps.txt", "Inspect, preview, and extract locally.");
  const blob = await zip.generateAsync({ type: "blob" });
  return [new File([blob], "nextgen-archive-demo.zip", { type: "application/zip", lastModified: Date.now() })];
}

async function createDemoVideoFile() {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const context = canvas.getContext("2d");
  if (!context || !canvas.captureStream || typeof MediaRecorder === "undefined") throw new Error("This browser cannot create the sample video.");
  const stream = canvas.captureStream(24);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_600_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const completed = new Promise<void>((resolve, reject) => { recorder.onstop = () => resolve(); recorder.onerror = () => reject(new Error("The sample video could not be recorded.")); });
  const startedAt = Date.now();
  const drawFrame = () => {
    const elapsed = (Date.now() - startedAt) / 1000;
    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#11183d"); gradient.addColorStop(.55, "#6e36df"); gradient.addColorStop(1, "#ff3f7f");
    context.fillStyle = gradient; context.fillRect(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < 7; index += 1) { const x = ((elapsed * 120 + index * 170) % 1250) - 150; const y = 88 + (index % 3) * 130; context.fillStyle = `rgba(255,255,255,${.08 + index * .018})`; context.beginPath(); context.arc(x, y, 54 + index * 5, 0, Math.PI * 2); context.fill(); }
    context.fillStyle = "rgba(7,12,35,.44)"; context.fillRect(75, 345, 810, 128);
    context.fillStyle = "#ffffff"; context.font = "700 46px sans-serif"; context.fillText("NEXTGEN VIDEO STUDIO", 112, 405);
    context.font = "500 24px sans-serif"; context.fillStyle = "#e4ddff"; context.fillText("Private browser-first processing demo", 114, 445);
    if (Date.now() - startedAt < 3200) requestAnimationFrame(drawFrame); else recorder.stop();
  };
  recorder.start(200);
  drawFrame();
  await completed;
  stream.getTracks().forEach((track) => track.stop());
  const blob = new Blob(chunks, { type: mimeType });
  return new File([blob], "nextgen-video-demo.webm", { type: mimeType, lastModified: Date.now() });
}

async function createDemoFilesForTool(tool: ToolDefinition) {
  if (tool.category === "pdf") {
    if (tool.operation === "image-to-pdf") return [await createDemoImageFile()];
    if (tool.operation === "document-to-pdf") return createDemoDocumentFiles(tool.operation);
    return [await createDemoPdfFile()];
  }
  if (tool.category === "document") return createDemoDocumentFiles(tool.operation);
  if (tool.category === "archive") return createDemoArchiveFiles(tool.operation);
  return [];
}

function previewTitle(category: string) {
  return ({ image: "Live image preview", pdf: "Document preview", video: "Video preview", audio: "Waveform preview", document: "Document preview", archive: "Archive contents" } as Record<string, string>)[category] ?? "Live preview";
}

function settingsPanelTitle(tool: ToolDefinition, state: WorkspaceState) {
  if (state === "result") return "Output summary";
  if (tool.operation === "audio-compress") return "Compression Settings";
  return ({ image: "Image Settings", pdf: "PDF Settings", video: "Export Settings", audio: "Audio Settings", document: "Output Settings", archive: "Archive Options" } as Record<string, string>)[tool.category] ?? "Tool controls";
}

function previewPanelTitle(tool: ToolDefinition, state: WorkspaceState) {
  if (state === "result") return "Finished result";
  if (tool.operation === "audio-compress") return "Audio Preview";
  return previewTitle(tool.category);
}

function createInvoice(values: Values): ProcessResult {
  const safe = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[character]!));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice</title><style>body{font:16px Arial;color:#0b1735;max-width:800px;margin:50px auto;padding:32px}header{display:flex;justify-content:space-between;border-bottom:3px solid #0aa36c;padding-bottom:24px}h1{font-size:42px;margin:0;color:#0aa36c}.card{background:#f3fbf7;padding:24px;border-radius:14px;margin:28px 0}table{width:100%;border-collapse:collapse}td,th{padding:14px;border-bottom:1px solid #dce8e3;text-align:left}.total{text-align:right;font-size:28px;font-weight:700;margin-top:24px}</style></head><body><header><div><h1>INVOICE</h1><p>${safe(values.business)}</p></div><div><strong>Due</strong><p>${safe(values.dueDate)}</p></div></header><div class="card"><strong>Bill to</strong><p>${safe(values.client)}</p></div><table><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody><tr><td>${safe(values.description)}</td><td>$${Number(values.amount || 0).toFixed(2)}</td></tr></tbody></table><p class="total">Total: $${Number(values.amount || 0).toFixed(2)}</p><p>Created privately with Nextgen DLM.</p></body></html>`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  return { blob, fileName: "nextgen-invoice.html", text: `Invoice for ${values.client}: $${Number(values.amount || 0).toFixed(2)}`, message: "Your printable invoice is ready.", details: [String(values.business), `Due ${values.dueDate}`, `$${Number(values.amount || 0).toFixed(2)}`] };
}

export function ToolWorkspace({ tool, category }: { tool: ToolDefinition; category: ToolCategory }) {
  const [state, setState] = useState<WorkspaceState>(tool.mode === "file" ? "input" : "ready");
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [values, setValues] = useState<Values>(() => defaultValues(tool));
  const [quality, setQuality] = useState(72);
  const [audioBitrate, setAudioBitrate] = useState(128);
  const [width, setWidth] = useState(1600);
  const [trimSeconds, setTrimSeconds] = useState(10);
  const [speed, setSpeed] = useState(1.25);
  const [volume, setVolume] = useState(1.5);
  const [frameDuration, setFrameDuration] = useState(450);
  const [note, setNote] = useState(() => ["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "" : "Nextgen DLM");
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrl = useMemo(() => files[0] ? URL.createObjectURL(files[0]) : "", [files]);
  const activeStep = state === "result" ? 3 : state === "processing" || (tool.mode === "file" && state === "ready") ? 2 : 1;
  const acceptedFormats = (tool.accept ?? "Compatible files").split(",").map(friendlyFormat).slice(0, 6);
  const totalFileBytes = files.reduce((total, file) => total + file.size, 0);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { if (result?.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(result.previewUrl); }, [result]);

  const selectFiles = (selected: File[]) => {
    const normalized = tool.multiple ? selected : selected.slice(0, 1);
    if (!normalized.length) return;
    setFiles((current) => tool.multiple ? [...current, ...normalized.filter((file) => !current.some((item) => fileKey(item) === fileKey(file)))] : normalized);
    setState("ready"); setError(""); setResult(null);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragActive(false); selectFiles(Array.from(event.dataTransfer.files)); };
  const updateValue = (name: string, value: string | number | boolean) => setValues((current) => ({ ...current, [name]: value }));

  const processStructuredInput = async () => {
    if (tool.operation === "qr") return generateQrResult(String(values.input || ""));
    if (tool.operation === "invoice") return createInvoice(values);
    if (tool.operation === "webpage-to-pdf") {
      const input = String(values.input || "").trim();
      let url: URL;
      try { url = new URL(input); } catch { throw new Error("Enter a valid public webpage URL."); }
      if (!/^https?:$/.test(url.protocol)) throw new Error("Use an HTTP or HTTPS webpage URL.");
      return { previewUrl: url.toString(), message: "Your webpage is ready for PDF export.", details: ["Open the webpage", "Use Print in your browser", "Choose Save as PDF"] } satisfies ProcessResult;
    }
    if (tool.operation === "youtube-thumbnail") {
      const id = getYoutubeId(String(values.input || ""));
      if (!id) throw new Error("Enter a valid YouTube video URL.");
      const response = await fetch(`/api/youtube-thumbnail?id=${encodeURIComponent(id)}`);
      if (!response.ok) { const payload = await response.json().catch(() => null) as { error?: string } | null; throw new Error(payload?.error || "The public thumbnail could not be downloaded."); }
      const blob = await response.blob();
      return { blob, previewUrl: URL.createObjectURL(blob), fileName: `youtube-${id}-thumbnail.jpg`, message: "The public video thumbnail is ready.", details: ["Best available resolution", "Real downloadable JPG", "Fetched by the website backend"] } satisfies ProcessResult;
    }
    if (tool.operation === "youtube-video-preview") {
      const response = await fetch("/api/youtube-preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: values.input }) });
      const payload = await response.json() as { ok: boolean; text?: string; details?: string[]; previewUrl?: string; data?: Record<string, unknown>; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error || "The video preview could not be loaded.");
      return { text: payload.text, previewUrl: payload.previewUrl, message: "Official YouTube preview ready.", details: payload.details, data: payload.data } satisfies ProcessResult;
    }
    if (isMediaDownloadOperation(tool.operation)) {
      const response = await fetch("/api/media-resolver", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation: tool.operation, url: values.input }) });
      const payload = await response.json() as { ok: boolean; text?: string; details?: string[]; previewUrl?: string; data?: Record<string, unknown>; error?: string };
      if (!response.ok || !payload.ok) throw new Error(payload.error || "The media URL could not be checked.");
      return { text: payload.text, previewUrl: payload.previewUrl, message: "Media source checked.", details: payload.details, data: payload.data } satisfies ProcessResult;
    }
    const response = await fetch("/api/process", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation: tool.operation, values }) });
    const payload = await response.json() as { ok: boolean; text?: string; details?: string[]; data?: Record<string, unknown>; error?: string; fileName?: string; mimeType?: string };
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The tool could not process this input.");
    const blob = payload.text && payload.fileName ? new Blob([payload.text], { type: payload.mimeType || "text/plain;charset=utf-8" }) : undefined;
    return { text: payload.text, blob, fileName: payload.fileName, message: "Your result is ready.", details: payload.details, data: payload.data } satisfies ProcessResult;
  };

  const runTool = async () => {
    setState("processing"); setError(""); setCopied(false);
    try {
      const processed = tool.mode === "file"
        ? await processLocalFiles(tool, files, { quality: quality / 100, bitrate: audioBitrate, width, height: width, trimSeconds, speed, volume, frameDuration, watermark: note, note })
        : await processStructuredInput();
      setResult(processed); setState("result");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Processing failed.");
      setState(tool.mode === "file" && !files.length ? "input" : "ready");
    }
  };

  const reset = () => {
    setFiles([]); setResult(null); setError(""); setCopied(false); setValues(defaultValues(tool));
    setNote(["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "" : "Nextgen DLM");
    setFrameDuration(450);
    setState(tool.mode === "file" ? "input" : "ready");
  };

  const copyResult = async () => { if (result?.text) { await navigator.clipboard.writeText(result.text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } };
  const downloadText = () => { if (result?.text) downloadResult({ ...result, blob: new Blob([result.text], { type: "text/plain;charset=utf-8" }), fileName: `${tool.slug}-result.txt` }); };

  return (
    <div className={`tool-page tool-category-${category.slug} page-shell`} data-state={state} style={{ "--tool-accent": category.color, "--tool-soft": category.softColor } as React.CSSProperties}>
      <motion.section className="tool-title-panel" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
        <div className="tool-title-copy">
          <span className="tool-title-kicker"><AppIcon name={category.icon} size={17} /> {category.name}<i />Browser workspace</span>
          <h1>{tool.title}</h1><p>{tool.description}</p>
          <div className="tool-title-metrics"><span><AppIcon name="magic" /> Fast workflow</span><span><AppIcon name="lock" /> Private by design</span><span><AppIcon name="userCheck" /> No account</span></div>
        </div>
        <div className="tool-title-visual" aria-hidden="true">
          <span className="tool-visual-orbit orbit-a" /><span className="tool-visual-orbit orbit-b" />
          <motion.img className="tool-title-category-art" src={`/tool-art/${category.slug}.webp`} alt="" animate={{ y: [0, -6, 0] }} transition={{ duration: 4.8, repeat: Infinity }} />
          <span className="tool-title-operation-mark"><AppIcon name={getToolIcon(tool)} size={28} /></span>
          <span className="tool-visual-chip chip-fast"><AppIcon name="magic" size={15} /> {tool.action}</span>
          <span className="tool-visual-chip chip-private"><AppIcon name="shield" size={15} /> Private</span>
        </div>
      </motion.section>

      <ToolQuickStats tool={tool} state={state} files={files} totalFileBytes={totalFileBytes} acceptedFormats={acceptedFormats} />

      <section className="workspace-card">
        <WorkflowProgress activeStep={activeStep} structured={tool.mode !== "file"} />
        <AnimatePresence>{error ? <motion.div className="tool-error" role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><AppIcon name="warning" /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><AppIcon name="close" /></button></motion.div> : null}</AnimatePresence>

        {tool.mode === "file" && state === "input" ? (
          <motion.div className={dragActive ? `upload-state upload-${category.slug} drag-active` : `upload-state upload-${category.slug}`} onDragOver={(event) => { event.preventDefault(); setDragActive(true); }} onDragLeave={() => setDragActive(false)} onDrop={onDrop} whileHover={{ scale: 1.005 }}>
            <div className="upload-stage-copy">
              <span className="upload-kicker"><i><AppIcon name="upload" size={16} /></i> Start with your {tool.multiple ? "files" : "file"}</span>
              <h2>Drop {tool.multiple ? "your files" : "a file"}<br /><em>and let the tool do the rest.</em></h2>
              <p>Drag and drop anywhere in this area, or browse your device. You will review everything before processing.</p>
              <motion.button className="choose-file-button" type="button" onClick={() => inputRef.current?.click()} whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: 0.97 }}><AppIcon name="upload" size={20} /> Browse {tool.multiple ? "files" : "file"}<AppIcon name="arrowRight" size={17} /></motion.button>
              {category.slug === "audio" ? <button className="demo-file-button" type="button" onClick={() => selectFiles([createDemoAudioFile()])}><AppIcon name="music-notes-bold-duotone" size={18} /> Try sample audio</button> : null}
              {category.slug === "image" ? <button className="demo-file-button" type="button" onClick={async () => { try { selectFiles([await createDemoImageFile()]); } catch (sampleError) { setError(sampleError instanceof Error ? sampleError.message : "The sample image could not be loaded."); } }}><AppIcon name="gallery-wide-bold-duotone" size={18} /> Try sample image</button> : null}
              {category.slug === "video" ? <button className="demo-file-button" type="button" onClick={async () => { try { selectFiles([await createDemoVideoFile()]); } catch (sampleError) { setError(sampleError instanceof Error ? sampleError.message : "The sample video could not be created."); } }}><AppIcon name="video-frame-play-horizontal-bold-duotone" size={18} /> Try sample video</button> : null}
              {["pdf", "document", "archive"].includes(category.slug) ? <button className="demo-file-button" type="button" onClick={async () => { try { selectFiles(await createDemoFilesForTool(tool)); } catch (sampleError) { setError(sampleError instanceof Error ? sampleError.message : "The sample file could not be created."); } }}><AppIcon name={category.slug === "archive" ? "archive-bold-duotone" : "document-text-bold-duotone"} size={18} /> Try sample {category.shortName.toLowerCase()}</button> : null}
              <div className="format-row"><span>Works with</span>{acceptedFormats.map((format) => <b key={format}>{format}</b>)}</div>
            </div>
            <motion.div className="upload-stage-visual" animate={{ y: [0, -7, 0] }} transition={{ duration: 5, repeat: Infinity }}>
              <span className="upload-visual-halo" /><img src={`/tool-art/${category.slug}.webp`} alt={`${category.name} visual`} />
              <span className="upload-operation-mark"><AppIcon name={getToolIcon(tool)} size={27} /></span>
              <span className="upload-float-badge badge-category"><AppIcon name={category.icon} size={20} /> {category.shortName}</span>
              <span className="upload-float-badge badge-private"><AppIcon name="shield" size={18} /> Stays private</span>
            </motion.div>
            <input ref={inputRef} hidden type="file" accept={tool.accept} multiple={tool.multiple} onChange={(event) => selectFiles(Array.from(event.target.files ?? []))} />
            <div className="upload-assurances"><span><i><AppIcon name="shield" /></i><b>Private by design</b><small>Files stay in this tab</small></span><span><i><AppIcon name="magic" /></i><b>Purpose-built</b><small>Settings match this tool</small></span><span><i><AppIcon name="fileCheck" /></i><b>Clear result</b><small>Preview before download</small></span></div>
          </motion.div>
        ) : null}

        {tool.mode === "file" && state !== "input" ? (
          <div className={`file-workspace state-${state}`}>
            <div className="workspace-settings-panel">
              <div className="panel-heading"><span><b className="panel-step-number">1</b><AppIcon name="settings" /> {settingsPanelTitle(tool, state)}</span><span className="status-chip">{state === "processing" ? "Working" : state === "result" ? "Complete" : "Ready"}</span></div>
              <MotionState stateKey={state}>
                {state === "result" && result ? (
                  <div className="completion-rail"><span className="completion-rail-icon"><AppIcon name="check" size={30} /></span><span className="eyebrow">Processing complete</span><h2>Ready to use</h2><p>{result.message}</p><div className="source-summary"><span><AppIcon name="files" /><small>Source</small><strong>{files.length} {files.length === 1 ? "file" : "files"}</strong></span><span><AppIcon name="database" /><small>Input size</small><strong>{formatBytes(totalFileBytes)}</strong></span></div><div className="result-details">{result.details?.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div><div className="completion-privacy"><AppIcon name="shield" /><span><strong>Local-first workflow</strong><small>Your source stays under your control.</small></span></div></div>
                ) : state === "processing" ? (
                  <div className="processing-checklist"><span className="eyebrow">In progress</span><h2>Preparing your output</h2><p>The workspace is applying this tool&apos;s settings.</p><div><span className="done"><AppIcon name="check" />Input checked</span><span className="active"><AppIcon name="magic" />Processing content</span><span><AppIcon name="fileCheck" />Packaging result</span></div><div className="completion-privacy"><AppIcon name="shield" /><span><strong>Keep this tab open</strong><small>The result will appear in the preview.</small></span></div></div>
                ) : (
                  <FileToolSettings tool={tool} quality={quality} setQuality={setQuality} audioBitrate={audioBitrate} setAudioBitrate={setAudioBitrate} width={width} setWidth={setWidth} trimSeconds={trimSeconds} setTrimSeconds={setTrimSeconds} speed={speed} setSpeed={setSpeed} volume={volume} setVolume={setVolume} frameDuration={frameDuration} setFrameDuration={setFrameDuration} note={note} setNote={setNote} />
                )}
              </MotionState>
            </div>
            <div className="workspace-preview-panel">
              <div className="panel-heading"><span><b className="panel-step-number">2</b><AppIcon name={state === "result" ? "fileCheck" : "file"} /> {previewPanelTitle(tool, state)}</span>{state === "ready" ? <button type="button" onClick={() => inputRef.current?.click()}><AppIcon name="upload" /> Add {tool.multiple ? "files" : "another"}</button> : <span className="status-chip">{state === "processing" ? "Live" : "Output"}</span>}</div>
              <input ref={inputRef} hidden type="file" accept={tool.accept} multiple={tool.multiple} onChange={(event) => selectFiles(Array.from(event.target.files ?? []))} />
              {state === "result" && result ? (
                <div className="result-state result-preview-stage"><span className="result-check"><AppIcon name="check" /></span><span className="eyebrow">Your result</span><h2>{result.message}</h2><FileResultPreview tool={tool} result={result} /></div>
              ) : state === "processing" ? (
                <div className="processing-state"><span className="processing-orb"><AppIcon name={getToolIcon(tool)} size={34} /></span><h2>Building the result…</h2><p>Live progress stays visible in this workspace.</p><div className="processing-bar"><span /></div></div>
              ) : (
                <><ReferenceFilePreview tool={tool} category={category} files={files} previewUrl={previewUrl} quality={quality} audioBitrate={audioBitrate} width={width} trimSeconds={trimSeconds} speed={speed} volume={volume} />{tool.multiple ? <div className="file-list">{files.map((file) => <motion.div layout key={fileKey(file)}><AppIcon name="fileCheck" /><span><strong>{file.name}</strong><small>{formatBytes(file.size)} · {file.type || "file"}</small></span><button type="button" onClick={() => setFiles((current) => current.filter((item) => fileKey(item) !== fileKey(file)))} aria-label={`Remove ${file.name}`}><AppIcon name="close" /></button></motion.div>)}</div> : null}</>
              )}
            </div>
          </div>
        ) : null}

        {tool.mode !== "file" ? <StructuredWorkspace tool={tool} state={state} values={values} updateValue={updateValue} result={result} copied={copied} copyResult={copyResult} /> : null}

        {!(tool.mode === "file" && state === "input") ? (
          <div className="workspace-actions">
            <div className="workspace-action-context"><span>{state === "result" ? "Your result is ready" : state === "processing" ? "Creating your result" : "Everything looks good"}</span><strong>{state === "result" ? "Save, copy, or start again" : state === "processing" ? "Keep this tab open for a moment" : "Continue when you are ready"}</strong></div>
            <motion.button className="secondary-action" type="button" onClick={reset} whileTap={{ scale: 0.97 }}><AppIcon name="restart" /> Start over</motion.button>
            {state === "result" && result ? isMediaDownloadOperation(tool.operation) ? null : <div className="result-actions">{result.text ? <motion.button className="secondary-action" type="button" onClick={copyResult} whileTap={{ scale: 0.97 }}><AppIcon name="clipboard" />{copied ? "Copied" : "Copy result"}</motion.button> : null}{result.text && !result.blob ? <motion.button className="secondary-action" type="button" onClick={downloadText} whileTap={{ scale: 0.97 }}><AppIcon name="download" />Download text</motion.button> : null}{result.blob ? <motion.button className="primary-tool-action" type="button" onClick={() => downloadResult(result)} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}><AppIcon name="download" />Download result</motion.button> : result.previewUrl ? <a className="primary-tool-action" href={result.previewUrl} target="_blank" rel="noreferrer"><AppIcon name="arrowRight" />Open result</a> : null}</div> : <motion.button className="primary-tool-action" type="button" onClick={runTool} disabled={state === "processing" || (tool.mode === "file" && !files.length)} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>{state === "processing" ? <AppIcon name="restart" className="spin" /> : <AppIcon name="magic" />}{tool.action}</motion.button>}
          </div>
        ) : null}
      </section>

      <section className="tool-confidence-grid"><article><span><AppIcon name="lock" /></span><div><strong>Private by default</strong><small>Compatible files process inside your browser tab.</small></div></article><article><span><AppIcon name="magic" /></span><div><strong>Built for this task</strong><small>No generic settings or confusing extra controls.</small></div></article><article><span><AppIcon name="fileCheck" /></span><div><strong>Result you can use</strong><small>Preview, copy, open, or download in one clear step.</small></div></article></section>
    </div>
  );
}

type FileSettingsProps = {
  tool: ToolDefinition;
  quality: number; setQuality: (value: number) => void;
  audioBitrate: number; setAudioBitrate: (value: number) => void;
  width: number; setWidth: (value: number) => void;
  trimSeconds: number; setTrimSeconds: (value: number) => void;
  speed: number; setSpeed: (value: number) => void;
  volume: number; setVolume: (value: number) => void;
  frameDuration: number; setFrameDuration: (value: number) => void;
  note: string; setNote: (value: string) => void;
};

function SettingInfo({ icon, title, text, active = false }: { icon: string; title: string; text: string; active?: boolean }) {
  return <div className={active ? "setting-choice active" : "setting-choice"}><AppIcon name={icon} /><span><strong>{title}</strong><small>{text}</small></span>{active ? <AppIcon name="check" /> : null}</div>;
}

function AdvancedOptions({ label, text }: { label: string; text: string }) {
  return <details className="studio-advanced"><summary><AppIcon name="settings" /><span>{label}</span><AppIcon name="arrowDown" /></summary><p>{text}</p></details>;
}

function FileToolSettings({ tool, quality, setQuality, audioBitrate, setAudioBitrate, width, setWidth, trimSeconds, setTrimSeconds, speed, setSpeed, volume, setVolume, frameDuration, setFrameDuration, note, setNote }: FileSettingsProps) {
  const operation = tool.operation;
  if (tool.category === "audio") return <div className="settings-stack reference-settings audio-settings">
    {operation === "audio-compress" ? <><label className="range-setting studio-range"><span><strong>Target audio bitrate</strong><em>Estimated size: -{Math.max(12, Math.round((1 - audioBitrate / 365) * 100))}%</em></span><b>{audioBitrate} kbps</b><input aria-label="Target audio bitrate" type="range" min="32" max="320" step="32" value={audioBitrate} onChange={(event) => setAudioBitrate(Number(event.target.value))} /><small><i>32 kbps</i><i>128 kbps</i><i>192 kbps</i><i>320 kbps</i></small></label><div className="studio-section-label">Encoding presets</div><div className="preset-grid"><button className={audioBitrate === 128 ? "selected" : ""} type="button" aria-pressed={audioBitrate === 128} onClick={() => setAudioBitrate(128)}><AppIcon name="music-notes-bold-duotone" /><span><strong>128 kbps</strong><small>High quality, smaller size</small></span>{audioBitrate === 128 ? <AppIcon name="check" /> : null}</button><button className={audioBitrate === 64 ? "selected" : ""} type="button" aria-pressed={audioBitrate === 64} onClick={() => setAudioBitrate(64)}><AppIcon name="music-notes-bold-duotone" /><span><strong>64 kbps</strong><small>Smaller size, lower quality</small></span>{audioBitrate === 64 ? <AppIcon name="check" /> : null}</button></div><SettingInfo icon="slider" title="PCM compression profile" text="The selected bitrate changes the exported WAV sample rate." active /></> : null}
    {operation === "audio-convert" ? <><div className="studio-section-label">Output format</div><SettingInfo icon="music-notes-bold-duotone" title="WAV audio" text="Browser-native PCM output with the source channel layout." active /></> : null}
    {["audio-trim", "audio-ringtone"].includes(operation) ? <><label className="input-setting"><span>Clip duration</span><div><input aria-label="Clip duration" type="number" min="1" max="120" value={operation === "audio-ringtone" ? Math.min(30, trimSeconds) : trimSeconds} onChange={(event) => setTrimSeconds(Number(event.target.value))} /><small>seconds</small></div></label><div className="time-pair"><span><small>Start time</small><strong>00:00.000</strong></span><span><small>End time</small><strong>00:{String(Math.min(59, trimSeconds)).padStart(2, "0")}.000</strong></span></div></> : null}
    {operation === "audio-speed" ? <label className="range-setting studio-range"><span><strong>Playback speed</strong><em>{speed.toFixed(2)}×</em></span><input aria-label="Audio playback speed" type="range" min="0.5" max="2" step="0.05" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></label> : null}
    {operation === "audio-volume" ? <label className="range-setting studio-range"><span><strong>Output volume</strong><em>{volume.toFixed(1)}×</em></span><input aria-label="Output audio volume" type="range" min="0.1" max="3" step="0.1" value={volume} onChange={(event) => setVolume(Number(event.target.value))} /></label> : null}
    {["audio-reverse", "audio-fade"].includes(operation) ? <SettingInfo icon={operation === "audio-reverse" ? "restart" : "magic"} title={operation === "audio-reverse" ? "Reverse full track" : "Smooth two-sided fade"} text={operation === "audio-reverse" ? "The complete decoded track is rendered backwards." : "Fade-in and fade-out are applied to the exported audio."} active /> : null}
    <AdvancedOptions label="Audio processing details" text="The browser decodes the source, applies the selected setting, and creates a real WAV result without uploading the file." />
  </div>;

  if (tool.category === "video") return <div className="settings-stack reference-settings video-settings">
    {["video-compress", "video-convert"].includes(operation) ? <label className="range-setting studio-range"><span><strong>{operation === "video-compress" ? "Target quality" : "Output quality"}</strong><em>{quality}%</em></span><b>{quality}%</b><input aria-label="Video output quality" type="range" min="20" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></label> : null}
    {["video-trim", "video-to-gif"].includes(operation) ? <label className="input-setting"><span>Output duration</span><div><input aria-label="Video output duration" type="number" min="1" max="120" value={trimSeconds} onChange={(event) => setTrimSeconds(Number(event.target.value))} /><small>seconds</small></div></label> : null}
    {operation === "video-speed" ? <label className="range-setting studio-range"><span><strong>Playback speed</strong><em>{speed.toFixed(2)}×</em></span><input aria-label="Video playback speed" type="range" min="0.5" max="2" step="0.05" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></label> : null}
    <SettingInfo icon="video-frame-play-horizontal-bold-duotone" title="Source resolution preserved" text="The browser records a compatible WebM output at the source dimensions." active />
    <SettingInfo icon="shield" title={operation === "video-mute" ? "Audio track removed" : "Source audio retained when supported"} text="The export uses local browser media APIs." />
    <AdvancedOptions label="Video export details" text="Export availability depends on the codecs supported by this browser. Unsupported formats return a clear error instead of a fake file." />
  </div>;

  if (tool.category === "image") return <div className="settings-stack reference-settings image-settings">
    {["compress-image", "image-convert-jpg", "image-convert-webp", "gif-maker", "watermark", "collage", "blur-image", "pixelate-image", "grayscale-image", "sepia-image", "round-corners", "upscale-image"].includes(operation) ? <label className="range-setting studio-range"><span><strong>{operation === "compress-image" ? "Quality level" : "Output quality"}</strong><em>{quality}%</em></span><b>{quality}%</b><input aria-label="Image output quality" type="range" min="10" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /><small><i>10%</i><i>25%</i><i>50%</i><i>75%</i><i>100%</i></small></label> : null}
    {["resize-image", "crop-image", "social-resize", "passport", "favicon", "upscale-image"].includes(operation) ? <label className="input-setting"><span>Target dimension</span><div><input aria-label="Target image dimension" type="number" min="64" max="8000" value={width} onChange={(event) => setWidth(Number(event.target.value))} /><small>px</small></div></label> : null}
    {operation === "watermark" ? <label className="input-setting"><span>Watermark text</span><input aria-label="Watermark text" type="text" value={note} onChange={(event) => setNote(event.target.value)} /></label> : null}
    {operation === "gif-maker" ? <label className="input-setting"><span>Frame duration</span><div><input aria-label="GIF frame duration" type="number" min="80" max="2000" value={frameDuration} onChange={(event) => setFrameDuration(Number(event.target.value))} /><small>ms</small></div></label> : null}
    {operation === "image-to-text" ? <><SettingInfo icon="document-text-bold-duotone" title="English document recognition" text="OCR analyzes paragraphs and headings locally." active /><SettingInfo icon="magic" title="Automatic page cleanup" text="The recognizer improves contrast before reading text." /></> : null}
    {operation === "remove-metadata" ? <><SettingInfo icon="shield" title="Private EXIF fields removed" text="Location, camera, author, and timestamp metadata are stripped." active /><SettingInfo icon="gallery-wide-bold-duotone" title="Visible pixels preserved" text="Only hidden metadata is removed from the exported image." /></> : null}
    {operation === "image-to-pdf" ? <SettingInfo icon="documents-bold-duotone" title="Automatic page fitting" text="Each image gets a correctly sized PDF page without cropping." active /> : null}
    {!["image-to-text", "remove-metadata", "image-to-pdf"].includes(operation) ? <SettingInfo icon="gallery-wide-bold-duotone" title="Operation-specific output" text="The selected tool controls the real output format and dimensions." active /> : null}
    <AdvancedOptions label="Image processing details" text="Canvas and browser image APIs render the preview and create the downloadable result using the settings above." />
  </div>;

  if (tool.category === "pdf") return <div className="settings-stack reference-settings pdf-settings">
    {operation === "pdf-optimize" ? <SettingInfo icon="minimize-square-3-bold-duotone" title="Object-stream optimization" text="The PDF is rebuilt with compressed object streams for a smaller clean copy." active /> : null}
    {["protect-pdf", "unlock-pdf", "annotate-pdf", "sign-pdf"].includes(operation) ? <label className="input-setting"><span>{["protect-pdf", "unlock-pdf"].includes(operation) ? "PDF password" : operation === "sign-pdf" ? "Typed signature" : "Annotation text"}</span><input aria-label={["protect-pdf", "unlock-pdf"].includes(operation) ? "PDF password" : operation === "sign-pdf" ? "Typed signature" : "Annotation text"} type={["protect-pdf", "unlock-pdf"].includes(operation) ? "password" : "text"} minLength={["protect-pdf", "unlock-pdf"].includes(operation) ? 8 : undefined} value={note} onChange={(event) => setNote(event.target.value)} /></label> : null}
    <SettingInfo icon="documents-bold-duotone" title={operation === "merge-pdf" ? "Selected order preserved" : "Document layout preserved"} text="Pages remain organized and readable in the exported result." active />
    <SettingInfo icon="shield" title="Zero-upload processing" text="The PDF workflow runs in this browser tab." />
    <AdvancedOptions label="PDF processing details" text="PDF pages are parsed and rebuilt locally. Password tools use AES-256 where supported, and invalid files return a clear error." />
  </div>;

  if (tool.category === "document") return <div className="settings-stack reference-settings document-settings">
    {["table-to-csv", "csv-to-excel"].includes(operation) ? <SettingInfo icon="slider" title="Automatic table detection" text="Headers and CSV, TSV, or text delimiters are detected from the source." active /> : null}
    {operation === "document-to-pdf" ? <SettingInfo icon="documents-bold-duotone" title="A4 page layout" text="Content wraps across real A4 PDF pages with readable margins." active /> : null}
    {operation === "merge-text-docs" ? <SettingInfo icon="files" title="Selected order preserved" text="Each source starts as a clear new section." active /> : null}
    <SettingInfo icon="documents-bold-duotone" title="Readable structure preserved" text="Headings, rows, and content remain organized." active />
    <SettingInfo icon="shield" title="Local document processing" text="No source document is uploaded." />
  </div>;

  if (tool.category === "archive") return <div className="settings-stack reference-settings archive-settings">
    <div className="studio-section-label">{operation === "zip-create" ? "Compression profile" : "Archive handling"}</div>
    <SettingInfo icon="archive-bold-duotone" title={operation === "zip-create" ? "Balanced ZIP compression" : "Folder structure preserved"} text={operation === "zip-create" ? "Good size with fast local packaging." : "Nested files remain exactly as stored."} active />
    <SettingInfo icon="fileCheck" title={operation === "zip-extract" ? "Extract every compatible file" : operation === "zip-create" ? "Include every selected file" : "Build a readable inventory"} text="Review names and sizes before saving." />
  </div>;

  return <div className="settings-stack reference-settings"><SettingInfo icon="slider" title="Recommended conversion" text="Configured for a clear, usable result." active /><SettingInfo icon="shield" title="Local processing" text="Source files stay in this tab." /><SettingInfo icon="fileCheck" title="Downloadable output" text="Review the result before saving." /></div>;
}

const waveformHeights = Array.from({ length: 112 }, (_, index) => 18 + Math.abs(Math.sin(index * 1.71) * 42) + Math.abs(Math.cos(index * .47) * 26));

function Waveform({ compact = false }: { compact?: boolean }) {
  return <div className={compact ? "studio-waveform compact" : "studio-waveform"} aria-hidden="true">{waveformHeights.map((height, index) => <i key={index} style={{ height: `${compact ? Math.max(10, height * .55) : height}%` }} />)}</div>;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function StudioAudioPlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerVolume, setPlayerVolume] = useState(.82);
  const toggle = async () => { const audio = audioRef.current; if (!audio) return; if (audio.paused) { await audio.play(); setPlaying(true); } else { audio.pause(); setPlaying(false); } };
  const skip = (amount: number) => { const audio = audioRef.current; if (!audio) return; audio.currentTime = Math.max(0, Math.min(duration || 0, audio.currentTime + amount)); setCurrent(audio.currentTime); };
  const changeVolume = (value: number) => { setPlayerVolume(value); if (audioRef.current) audioRef.current.volume = value; };
  return <div className="studio-audio-player"><audio ref={audioRef} src={src} onLoadedMetadata={(event) => { setDuration(event.currentTarget.duration); event.currentTarget.volume = playerVolume; }} onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)} onEnded={() => setPlaying(false)} /><button type="button" onClick={toggle} aria-label={playing ? "Pause audio" : "Play audio"}><AppIcon name={playing ? "pause-circle-bold-duotone" : "play-circle-bold-duotone"} size={25} /></button><button type="button" onClick={() => skip(-10)} aria-label="Skip backward 10 seconds"><AppIcon name="arrowLeft" size={18} /></button><button type="button" onClick={() => skip(10)} aria-label="Skip forward 10 seconds"><AppIcon name="arrowRight" size={18} /></button><strong>{formatTime(current)} / {formatTime(duration)}</strong><input className="audio-position-slider" aria-label="Audio position" type="range" min="0" max={duration || 1} step=".05" value={Math.min(current, duration || 0)} onChange={(event) => { const value = Number(event.target.value); if (audioRef.current) audioRef.current.currentTime = value; setCurrent(value); }} /><AppIcon name="volume-loud-bold-duotone" size={22} /><input className="audio-volume-slider" aria-label="Audio volume" type="range" min="0" max="1" step=".05" value={playerVolume} onChange={(event) => changeVolume(Number(event.target.value))} /><AppIcon name="settings" size={20} /></div>;
}

function AudioReferencePreview({ tool, files, previewUrl, bitrate, trimSeconds, speed, volume }: { tool: ToolDefinition; files: File[]; previewUrl: string; bitrate: number; trimSeconds: number; speed: number; volume: number }) {
  const operation = tool.operation;
  if (operation === "audio-convert") return <div className="conversion-queue">{files.map((file, index) => <div key={fileKey(file)}><span className="queue-file-icon"><AppIcon name="music-notes-bold-duotone" /></span><span><strong>{file.name}</strong><small>{file.type.split("/").pop()?.toUpperCase() || "AUDIO"}</small></span><AppIcon name="arrowRight" /><b>WAV</b><em>{formatBytes(file.size)}</em><span className={index ? "queue-status" : "queue-status active"}>{index ? "Queued" : "Ready to convert"}</span></div>)}</div>;
  if (["audio-trim", "audio-ringtone"].includes(operation)) return <div className="audio-editor-stage"><div className="audio-wave-panel selection-wave"><span>00:00</span><span className="wave-title">Editable waveform</span><Waveform /><i className="selection-window"><b /><b /></i><small>Selected duration: {trimSeconds} seconds</small></div><StudioAudioPlayer src={previewUrl} /><div className="time-summary"><span><small>Start time</small><strong>00:00.000</strong></span><i>—</i><span><small>End time</small><strong>00:{String(Math.min(59, trimSeconds)).padStart(2, "0")}.000</strong></span></div></div>;
  if (operation === "audio-compress") return <div className="audio-compressor-stage"><div className="audio-wave-panel"><span>Original high fidelity</span><Waveform /><div className="wave-time-axis"><i>00:00</i><i>00:30</i><i>01:00</i><i>01:30</i><i>02:00</i><i>02:30</i><i>03:00</i><i>03:30</i><i>04:00</i></div></div><StudioAudioPlayer src={previewUrl} /><div className="audio-wave-panel compressed"><span>Compressed preview</span><b>{bitrate} kbps</b><Waveform compact /><div className="wave-time-axis"><i>00:00</i><i>00:30</i><i>01:00</i><i>01:30</i><i>02:00</i><i>02:30</i><i>03:00</i><i>03:30</i><i>04:00</i></div></div></div>;
  const parameter = operation === "audio-speed" ? `${speed.toFixed(2)}× speed` : operation === "audio-volume" ? `${volume.toFixed(1)}× volume` : operation === "audio-fade" ? "Smooth fade" : operation === "audio-reverse" ? "Reverse playback" : "WAV output";
  return <div className="audio-editor-stage"><div className="audio-wave-panel feature-wave"><span>Source waveform</span><b>{parameter}</b><Waveform /></div><StudioAudioPlayer src={previewUrl} /><div className="audio-feature-cards"><span><AppIcon name="magic" /><small>Transformation</small><strong>{parameter}</strong></span><span><AppIcon name="fileCheck" /><small>Output</small><strong>Browser-encoded WAV</strong></span><span><AppIcon name="shield" /><small>Privacy</small><strong>Local processing</strong></span></div></div>;
}

function InteractiveImageComparison({ tool, previewUrl, quality, effect }: { tool: ToolDefinition; previewUrl: string; quality: number; effect: string }) {
  const [position, setPosition] = useState(50);
  const updatePosition = (value: number) => setPosition(Math.max(0, Math.min(100, value)));
  const handleSliderKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const keySteps: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
    if (event.key === "Home" || event.key === "End") { event.preventDefault(); updatePosition(event.key === "Home" ? 0 : 100); return; }
    if (keySteps[event.key]) { event.preventDefault(); setPosition((current) => Math.max(0, Math.min(100, current + keySteps[event.key]))); }
  };
  return <div className={`image-comparison-stage effect-${effect} ${tool.operation === "watermark" ? "with-watermark" : ""}`}>
    <div className="comparison-canvas">
      <div className="comparison-layer comparison-source"><img src={previewUrl} alt="Original input preview" /><span>Original · 100% quality</span></div>
      <div className="comparison-layer comparison-output" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}><img src={previewUrl} alt="Output preview" />{tool.operation === "watermark" ? <b className="preview-watermark">Nextgen DLM</b> : null}<span>{tool.operation === "compress-image" ? `Optimized · ${quality}% quality` : "Live output preview"}</span></div>
      <input className="comparison-range" aria-label="Compare original and output" aria-valuetext={`${position}% output visible`} type="range" min="0" max="100" value={position} onInput={(event) => updatePosition(Number(event.currentTarget.value))} onChange={(event) => updatePosition(Number(event.target.value))} onKeyDown={handleSliderKey} />
      <i className="comparison-divider" style={{ left: `${position}%` }}><AppIcon name="slider" size={23} /></i>
      <span className="comparison-help"><AppIcon name="slider" />Drag to compare</span>
    </div>
    <footer><span><AppIcon name="gallery-wide-bold-duotone" /><small>Source</small><strong>Original file</strong></span><AppIcon name="arrowRight" /><span><AppIcon name="magic" /><small>Output</small><strong>{tool.title}</strong></span><b>-{Math.max(8, 100 - quality)}%</b></footer>
  </div>;
}

function ImageReferencePreview({ tool, files, previewUrl, quality }: { tool: ToolDefinition; files: File[]; previewUrl: string; quality: number }) {
  if (tool.operation === "image-to-text") return <div className="image-ocr-stage"><div><span>Source image</span><img src={previewUrl} alt="Source image for text recognition" /><i className="ocr-scan-beam" /></div><article><header><AppIcon name="document-text-bold-duotone" /><span><small>Recognized text</small><strong>Live extraction preview</strong></span><em>English</em></header><h3>The Future of Useful Browser Tools</h3><p>Artificial intelligence and thoughtful design can turn complex workflows into clear, practical steps.</p><p>Your recognized text will appear here with readable spacing and a downloadable result.</p><footer><AppIcon name="check" />Ready for local OCR</footer></article></div>;
  if (tool.operation === "remove-metadata") return <div className="metadata-image-stage"><div><img src={previewUrl} alt="Image metadata preview" /><span><AppIcon name="shield" />Private preview</span></div><article><header><AppIcon name="shield" /><span><small>Privacy controls</small><strong>Metadata removal plan</strong></span></header>{["Camera model", "Capture date and time", "GPS location", "Software and author", "Embedded thumbnail"].map((label) => <span key={label}><AppIcon name="check" /><b>{label}</b><em>Remove</em></span>)}<footer>Visible pixels stay unchanged</footer></article></div>;
  if (tool.operation === "gif-maker") return <div className="gif-maker-stage"><div className="gif-main-preview"><img src={previewUrl} alt="Animated GIF preview frame" /><span><AppIcon name="play-circle-bold-duotone" size={38} />GIF preview</span></div><div className="gif-filmstrip">{Array.from({ length: Math.max(5, Math.min(8, files.length * 2)) }, (_, index) => <span key={index}><img src={previewUrl} alt="" /><b>{index + 1}</b></span>)}</div><footer><span><small>Frames</small><strong>{Math.max(5, files.length * 2)}</strong></span><span><small>Looping</small><strong>Forever</strong></span><span><small>Quality</small><strong>{quality}%</strong></span></footer></div>;
  if (tool.operation === "collage") return <div className="collage-image-stage"><div>{Array.from({ length: 6 }, (_, index) => <img key={index} src={previewUrl} alt="" />)}</div><footer><span><AppIcon name="gallery-wide-bold-duotone" /><small>Layout</small><strong>Balanced grid</strong></span><span><AppIcon name="files" /><small>Photos</small><strong>{files.length}</strong></span><span><AppIcon name="magic" /><small>Spacing</small><strong>Clean white</strong></span></footer></div>;
  if (tool.operation === "image-to-pdf") return <div className="image-pdf-stage"><div className="image-pdf-sources">{files.map((file, index) => <span key={fileKey(file)}><img src={previewUrl} alt="" /><b>{index + 1}</b><small>{file.name}</small></span>)}</div><AppIcon name="arrowRight" size={30} /><div className="image-pdf-sheet"><AppIcon name="document-text-bold-duotone" size={46} /><strong>Combined PDF</strong><span>{files.length} image {files.length === 1 ? "page" : "pages"}</span><i /><i /><i /></div></div>;
  if (["passport", "favicon", "social-resize"].includes(tool.operation)) return <div className="image-format-stage"><div className={`format-main-preview ${tool.operation}`}><img src={previewUrl} alt="Primary formatted preview" /><span>{tool.operation === "passport" ? "Passport crop" : tool.operation === "favicon" ? "App icon" : "Social crop"}</span></div><div className="format-size-grid">{(tool.operation === "passport" ? ["35 × 45 mm", "2 × 2 inch", "Headroom", "White background"] : tool.operation === "favicon" ? ["16 px", "32 px", "64 px", "180 px", "512 px", "ICO ready"] : ["Instagram", "LinkedIn", "Facebook", "X / Twitter"]).map((label, index) => <span key={label}><img src={previewUrl} alt="" /><b>{label}</b><small>{index % 2 ? "Optimized" : "Preview"}</small></span>)}</div></div>;
  const effect = ({ "blur-image": "blur", "pixelate-image": "pixelate", "grayscale-image": "grayscale", "sepia-image": "sepia", "flip-image": "flip", "rotate-image": "rotate" } as Record<string, string>)[tool.operation] ?? "optimized";
  return <InteractiveImageComparison tool={tool} previewUrl={previewUrl} quality={quality} effect={effect} />;
}

function VideoReferencePreview({ tool, previewUrl, trimSeconds, speed }: { tool: ToolDefinition; previewUrl: string; trimSeconds: number; speed: number }) {
  return <div className={`video-studio-stage ${tool.operation}`}><div className="video-canvas"><video src={previewUrl} controls playsInline /><span className="video-label original">Original</span>{["video-compress", "video-convert"].includes(tool.operation) ? <span className="video-label output">Compressed preview</span> : null}</div><div className="video-timeline">{Array.from({ length: 10 }, (_, index) => <i key={index}><AppIcon name="video-frame-play-horizontal-bold-duotone" /></i>)}<span style={{ width: `${Math.min(100, Math.max(18, trimSeconds))}%` }} /></div><div className="video-summary"><span><small>Mode</small><strong>{tool.title}</strong></span><span><small>Duration</small><strong>{trimSeconds} seconds</strong></span><span><small>Speed</small><strong>{speed.toFixed(2)}×</strong></span></div></div>;
}

function DocumentReferencePreview({ tool, files }: { tool: ToolDefinition; files: File[] }) {
  if (["table-to-csv", "csv-to-excel"].includes(tool.operation)) return <div className="table-document-stage"><header><span><AppIcon name={getToolIcon(tool)} size={34} /><b>{files[0]?.name}</b></span><em>Live table preview</em></header><div className="table-preview-grid">{["Name", "Category", "Private", "Image Compressor", "Image", "Yes", "JSON Formatter", "Developer", "Yes", "Age Calculator", "Calculator", "Yes"].map((cell, index) => <span className={index < 3 ? "table-heading" : ""} key={`${cell}-${index}`}>{cell}</span>)}</div><footer><span><AppIcon name="check" />Header row detected</span><span><AppIcon name="files" />3 data rows</span><span><AppIcon name="shield" />Local preview</span></footer></div>;
  if (tool.operation === "merge-text-docs") return <div className="merge-document-stage"><div className="merge-source-list">{files.map((file, index) => <span key={fileKey(file)}><i>{index + 1}</i><AppIcon name="document-text-bold-duotone" /><b>{file.name}</b><small>{formatBytes(file.size)}</small></span>)}</div><AppIcon name="arrowRight" size={28} /><div className="merged-document-sheet"><AppIcon name="documents-bold-duotone" size={46} /><strong>Merged document</strong><span>{files.length} organized sections</span><i /><i /><i /></div></div>;
  return <div className={`document-studio-stage category-${tool.category}`}><div className="document-canvas"><span className="document-main-file"><AppIcon name={getToolIcon(tool)} size={56} /><b>{files[0]?.name}</b><small>{files[0] ? formatBytes(files[0].size) : ""}</small></span><div className="page-thumbnails">{Array.from({ length: Math.min(6, Math.max(3, files.length * 2)) }, (_, index) => <span key={index}><i /><i /><i /><b>{index + 1}</b></span>)}</div></div><div className="document-assembly"><span><AppIcon name="files" /><small>Documents</small><strong>{files.length}</strong></span><span><AppIcon name="documents-bold-duotone" /><small>Workflow</small><strong>{tool.title}</strong></span><span><AppIcon name="shield" /><small>Storage</small><strong>None</strong></span></div></div>;
}

function PdfReferencePreview({ tool, files }: { tool: ToolDefinition; files: File[] }) {
  const pageWorkflow = ["merge-pdf", "split-pdf", "delete-pdf-page", "rotate-pdf", "reverse-pdf", "number-pdf"].includes(tool.operation);
  const secureWorkflow = ["protect-pdf", "unlock-pdf"].includes(tool.operation);
  const markupWorkflow = ["sign-pdf", "annotate-pdf", "pdf-to-text"].includes(tool.operation);
  const badge = secureWorkflow ? (tool.operation === "protect-pdf" ? "AES-256" : "Unlock") : markupWorkflow ? (tool.operation === "sign-pdf" ? "Signature" : tool.operation === "annotate-pdf" ? "Annotation" : "OCR") : pageWorkflow ? "Page tools" : tool.operation === "pdf-optimize" ? "Compressed" : "Converted";
  return <div className={`pdf-studio-stage operation-${tool.operation}`}><aside><strong>Document pages</strong>{Array.from({ length: pageWorkflow ? 6 : 4 }, (_, index) => <span className={index === 0 || (tool.operation === "delete-pdf-page" && index === 5) ? "selected" : ""} key={index}><i /><i /><b>{index + 1}</b></span>)}</aside><div className="pdf-page-canvas"><header><AppIcon name="document-text-bold-duotone" /><span><small>NEXTGEN SAMPLE REPORT</small><strong>Browser-first document workflow</strong></span><em>{badge}</em></header><div className="pdf-page-content"><i /><i /><section><span /><span /><span /></section><i /><i /><i /></div>{secureWorkflow ? <div className="pdf-page-overlay"><AppIcon name="lock" size={58} /><strong>{tool.operation === "protect-pdf" ? "Ready to encrypt" : "Ready to unlock"}</strong></div> : null}{tool.operation === "sign-pdf" ? <div className="pdf-signature-overlay">Nextgen DLM</div> : null}{tool.operation === "annotate-pdf" ? <div className="pdf-note-overlay"><AppIcon name="magic" />Your annotation appears here</div> : null}{tool.operation === "pdf-to-text" ? <div className="pdf-scan-line"><span /></div> : null}<footer><span><AppIcon name="files" />{files.length} source {files.length === 1 ? "file" : "files"}</span><span><AppIcon name="shield" />Private local processing</span></footer></div></div>;
}

function ArchiveReferencePreview({ tool, files }: { tool: ToolDefinition; files: File[] }) {
  const creating = tool.operation === "zip-create";
  const rows = creating ? files.map((file) => ({ name: file.name, size: formatBytes(file.size) })) : [{ name: "project/readme.txt", size: "36 B" }, { name: "project/data/tools.csv", size: "64 B" }, { name: "project/notes/next-steps.txt", size: "39 B" }];
  return <div className="archive-studio-stage"><div className="archive-package"><span><AppIcon name="archive-bold-duotone" size={64} /></span><small>{creating ? "New archive" : files[0]?.name}</small><strong>{creating ? `${files.length} files selected` : "ZIP archive ready"}</strong><em>{creating ? "Balanced compression" : "Folder structure detected"}</em></div><div className="archive-file-browser"><header><span><AppIcon name="files" />Archive contents</span><b>{rows.length} files</b></header>{rows.map((row, index) => <div key={`${row.name}-${index}`}><i>{index + 1}</i><AppIcon name="file" /><strong>{row.name}</strong><small>{row.size}</small><span><AppIcon name="check" /></span></div>)}<footer><AppIcon name="shield" />Inspected locally · nothing uploaded</footer></div></div>;
}

function ReferenceFilePreview({ tool, files, previewUrl, quality, audioBitrate, trimSeconds, speed, volume }: { tool: ToolDefinition; category: ToolCategory; files: File[]; previewUrl: string; quality: number; audioBitrate: number; width: number; trimSeconds: number; speed: number; volume: number }) {
  if (tool.category === "audio") return <AudioReferencePreview tool={tool} files={files} previewUrl={previewUrl} bitrate={audioBitrate} trimSeconds={trimSeconds} speed={speed} volume={volume} />;
  if (tool.category === "image") return <ImageReferencePreview tool={tool} files={files} previewUrl={previewUrl} quality={quality} />;
  if (tool.category === "video") return <VideoReferencePreview tool={tool} previewUrl={previewUrl} trimSeconds={trimSeconds} speed={speed} />;
  if (tool.category === "pdf") return <PdfReferencePreview tool={tool} files={files} />;
  if (tool.category === "archive") return <ArchiveReferencePreview tool={tool} files={files} />;
  return <DocumentReferencePreview tool={tool} files={files} />;
}

function FileResultPreview({ tool, result }: { tool: ToolDefinition; result: ProcessResult }) {
  const generatedUrl = useMemo(() => result.previewUrl || (result.blob ? URL.createObjectURL(result.blob) : ""), [result.blob, result.previewUrl]);
  useEffect(() => () => { if (generatedUrl && !result.previewUrl) URL.revokeObjectURL(generatedUrl); }, [generatedUrl, result.previewUrl]);
  const mimeType = result.blob?.type ?? "";

  if (mimeType.startsWith("image/") && generatedUrl) return <div className="media-result-canvas"><img className="result-image" src={generatedUrl} alt="Processed result preview" /><span><AppIcon name="check" />Output rendered successfully</span></div>;
  if (tool.category === "audio" && generatedUrl) return <div className="audio-result-studio"><div className="audio-wave-panel compressed"><span>Compressed output</span><b>Ready</b><Waveform compact /><div className="wave-time-axis"><i>00:00</i><i>00:30</i><i>01:00</i><i>01:30</i><i>02:00</i><i>02:30</i><i>03:00</i><i>03:30</i><i>04:00</i></div></div><StudioAudioPlayer src={generatedUrl} /><div className="result-format-strip"><span><AppIcon name="music-notes-bold-duotone" /><small>Format</small><strong>WAV audio</strong></span><span><AppIcon name="shield" /><small>Privacy</small><strong>Processed locally</strong></span><span><AppIcon name="download" /><small>Next step</small><strong>Download below</strong></span></div></div>;
  if (tool.category === "video" && generatedUrl) return <div className="video-result-studio"><video src={generatedUrl} controls playsInline /><div className="result-format-strip"><span><AppIcon name="video-frame-play-horizontal-bold-duotone" /><small>Preview</small><strong>Finished video</strong></span><span><AppIcon name="shield" /><small>Privacy</small><strong>Processed locally</strong></span></div></div>;
  if (result.items?.length) return <div className="archive-result-studio"><div className="archive-result-heading"><AppIcon name="archive-bold-duotone" size={38} /><span><small>Archive prepared</small><strong>{result.items.length} files ready</strong></span></div><div className="result-items">{result.items.slice(0, 10).map((item) => <span key={item.name}><AppIcon name="file" /><b>{item.name}</b><small>{formatBytes(item.size)}</small></span>)}</div></div>;
  if (["pdf", "document"].includes(tool.category)) return <div className="document-result-studio"><div className="document-result-sheet"><span className="document-result-mark"><AppIcon name={tool.category === "pdf" ? "document-text-bold-duotone" : "documents-bold-duotone"} size={44} /></span><i /><i /><i /><strong>{result.fileName || `${tool.slug}-result`}</strong><small>Output document ready</small></div><div className="result-format-strip"><span><AppIcon name="fileCheck" /><small>Status</small><strong>Ready to save</strong></span><span><AppIcon name="shield" /><small>Privacy</small><strong>Processed locally</strong></span></div></div>;
  if (result.text) return <pre className="result-text-preview">{result.text}</pre>;
  return <div className="finished-result-art"><AppIcon name={getToolIcon(tool)} size={68} /><i><AppIcon name="check" size={22} /></i></div>;
}

function ToolQuickStats({ tool, state, files, totalFileBytes, acceptedFormats }: { tool: ToolDefinition; state: WorkspaceState; files: File[]; totalFileBytes: number; acceptedFormats: string[] }) {
  const inputValue = tool.mode === "file"
    ? files.length ? `${files.length} ${files.length === 1 ? "file" : "files"} · ${formatBytes(totalFileBytes)}` : acceptedFormats.slice(0, 3).join(" · ")
    : tool.mode === "url" ? "Public URL" : tool.mode === "text" ? "Text or code" : "Guided details";
  const statusValue = state === "result" ? "Result ready" : state === "processing" ? "Working now" : state === "ready" ? "Ready to run" : "Waiting for input";
  const outputValue = tool.mode === "file" ? "Preview + download" : "Preview + copy";
  return (
    <section className="tool-quick-stats" aria-label="Tool workspace summary">
      <article><span><AppIcon name="file" /></span><div><small>Input</small><strong>{inputValue}</strong></div></article>
      <article><span><AppIcon name="magic" /></span><div><small>Status</small><strong>{statusValue}</strong></div></article>
      <article><span><AppIcon name="shield" /></span><div><small>Processing</small><strong>Private by design</strong></div></article>
      <article><span><AppIcon name="download" /></span><div><small>Output</small><strong>{outputValue}</strong></div></article>
    </section>
  );
}

function WorkflowProgress({ activeStep, structured }: { activeStep: number; structured: boolean }) {
  const steps = [
    { icon: structured ? "settings" : "upload", title: structured ? "Add details" : "Add file", text: structured ? "Enter your input" : "Choose from device" },
    { icon: "magic", title: "Process", text: "Apply the tool" },
    { icon: "fileCheck", title: "Use result", text: "Preview and save" },
  ];
  return <div className="workflow-progress" aria-label={`Step ${activeStep} of 3`}>{steps.map((step, index) => { const number = index + 1; const status = number < activeStep ? "complete" : number === activeStep ? "active" : "upcoming"; return <div className={`workflow-step ${status}`} key={step.title}><span className="workflow-step-icon">{number < activeStep ? <AppIcon name="check" size={19} /> : <AppIcon name={step.icon} size={19} />}</span><span><strong>{number}. {step.title}</strong><small>{step.text}</small></span>{index < steps.length - 1 ? <i><b /></i> : null}</div>; })}</div>;
}

function GenericFields({ fields, values, updateValue }: { fields: ToolField[]; values: Values; updateValue: (name: string, value: string | number | boolean) => void }) {
  return <div className="dynamic-fields">{fields.map((field) => {
    const value = values[field.name] ?? field.defaultValue ?? "";
    if (field.type === "textarea") return <label className="large-field field-wide" key={field.name}><span>{field.label}</span><textarea value={String(value)} placeholder={field.placeholder} onChange={(event) => updateValue(field.name, event.target.value)} /></label>;
    if (field.type === "select") return <label className="large-field" key={field.name}><span>{field.label}</span><select value={String(value)} onChange={(event) => updateValue(field.name, event.target.value)}>{(field.options ?? []).map((option) => { const item = typeof option === "string" ? { label: titleLabel(option), value: option } : option; return <option value={item.value} key={item.value}>{item.label}</option>; })}</select></label>;
    if (field.type === "range") return <label className="large-field field-wide" key={field.name}><span>{field.label}: {String(value)}</span><input type="range" value={Number(value)} min={field.min} max={field.max} step={field.step} onChange={(event) => updateValue(field.name, Number(event.target.value))} /></label>;
    const numeric = field.type === "number";
    return <label className="large-field" key={field.name}><span>{field.label}</span><input type={field.type} value={numeric ? Number(value) : String(value)} placeholder={field.placeholder} min={field.min} max={field.max} step={field.step} onChange={(event) => updateValue(field.name, numeric ? Number(event.target.value) : event.target.value)} /></label>;
  })}</div>;
}

function titleLabel(value: string) { return value.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }

function urlFieldLabel(operation: string) {
  if (["youtube-thumbnail", "youtube-video-preview"].includes(operation)) return "YouTube video, Short, or live URL";
  if (operation === "youtube-download") return "Public YouTube video, Short, or live URL";
  if (operation === "instagram-download") return "Public Instagram post or reel URL";
  if (operation === "tiktok-download") return "Public TikTok video URL";
  if (operation === "facebook-download") return "Public Facebook video or post URL";
  if (operation === "x-download") return "Public X video post URL";
  if (operation === "vimeo-download") return "Public Vimeo video URL";
  if (operation === "direct-media-download") return "Direct HTTPS media file URL";
  if (operation === "stream-download") return "Direct HTTPS video or HLS playlist URL";
  return "Webpage URL";
}

function StructuredWorkspace({ tool, state, values, updateValue, result, copied, copyResult }: { tool: ToolDefinition; state: WorkspaceState; values: Values; updateValue: (name: string, value: string | number | boolean) => void; result: ProcessResult | null; copied: boolean; copyResult: () => void }) {
  const operation = tool.operation;
  const isText = tool.mode === "text";
  return (
    <div className={`${isText ? "structured-workspace text-workspace" : "structured-workspace"} structured-${tool.category} operation-${operation}`}>
      <div className="structured-input-panel">
        <div className="panel-heading"><span><b className="panel-step-number">1</b><AppIcon name="settings" /> {isText ? "Input" : tool.mode === "url" ? "Web address" : "Details"}</span><span className="status-chip">Ready</span></div>
        {isText ? <textarea value={String(values.input ?? "")} onChange={(event) => updateValue("input", event.target.value)} aria-label={`${tool.title} input`} spellCheck={false} /> : null}
        {tool.mode === "url" ? <label className="large-field"><span>{urlFieldLabel(operation)}</span><input type="url" value={String(values.input ?? "")} onChange={(event) => updateValue("input", event.target.value)} /></label> : null}
        {tool.fields?.length ? <GenericFields fields={tool.fields} values={values} updateValue={updateValue} /> : null}
        {operation === "age" ? <><label className="large-field"><span>Date of birth</span><input type="date" value={String(values.birthDate)} onChange={(event) => updateValue("birthDate", event.target.value)} /></label><label className="large-field"><span>Calculate as of</span><input type="date" value={String(values.targetDate)} onChange={(event) => updateValue("targetDate", event.target.value)} /></label></> : null}
        {operation === "percentage" ? <div className="field-row"><label className="large-field"><span>Value</span><input type="number" value={Number(values.value)} onChange={(event) => updateValue("value", Number(event.target.value))} /></label><label className="large-field"><span>Percentage</span><input type="number" value={Number(values.percent)} onChange={(event) => updateValue("percent", Number(event.target.value))} /></label></div> : null}
        {operation === "unit" ? <><label className="large-field"><span>Value</span><input type="number" value={Number(values.value)} onChange={(event) => updateValue("value", Number(event.target.value))} /></label><div className="field-row"><label className="large-field"><span>From</span><select value={String(values.from)} onChange={(event) => updateValue("from", event.target.value)}>{["mm", "cm", "m", "km", "in", "ft", "yd", "mi"].map((unit) => <option key={unit}>{unit}</option>)}</select></label><label className="large-field"><span>To</span><select value={String(values.to)} onChange={(event) => updateValue("to", event.target.value)}>{["mm", "cm", "m", "km", "in", "ft", "yd", "mi"].map((unit) => <option key={unit}>{unit}</option>)}</select></label></div></> : null}
        {operation === "password" ? <label className="large-field"><span>Password length: {Number(values.length)}</span><input type="range" min="8" max="64" value={Number(values.length)} onChange={(event) => updateValue("length", Number(event.target.value))} /></label> : null}
        {operation === "invoice" ? <div className="invoice-fields"><label className="large-field"><span>Your business</span><input value={String(values.business)} onChange={(event) => updateValue("business", event.target.value)} /></label><label className="large-field"><span>Client</span><input value={String(values.client)} onChange={(event) => updateValue("client", event.target.value)} /></label><label className="large-field"><span>Description</span><input value={String(values.description)} onChange={(event) => updateValue("description", event.target.value)} /></label><div className="field-row"><label className="large-field"><span>Amount</span><input type="number" value={Number(values.amount)} onChange={(event) => updateValue("amount", Number(event.target.value))} /></label><label className="large-field"><span>Due date</span><input type="date" value={String(values.dueDate)} onChange={(event) => updateValue("dueDate", event.target.value)} /></label></div></div> : null}
        {operation === "case-convert" ? <label className="large-field"><span>Output case</span><select value={String(values.style ?? "title")} onChange={(event) => updateValue("style", event.target.value)}><option value="title">Title Case</option><option value="sentence">Sentence case</option><option value="upper">UPPER CASE</option><option value="lower">lower case</option></select></label> : null}
        {["base64", "url-encode"].includes(operation) ? <label className="toggle-field"><input type="checkbox" checked={Boolean(values.decode)} onChange={(event) => updateValue("decode", event.target.checked)} /><span>Decode input instead of encoding it</span></label> : null}
        {operation === "json-format" ? <label className="toggle-field"><input type="checkbox" checked={Boolean(values.minified)} onChange={(event) => updateValue("minified", event.target.checked)} /><span>Create minified JSON</span></label> : null}
      </div>
      <div className="structured-output-panel">
        <div className="panel-heading"><span><b className="panel-step-number">2</b><AppIcon name="fileCheck" /> Live result</span>{result?.text ? <button type="button" onClick={copyResult}><AppIcon name="clipboard" />{copied ? "Copied" : "Copy"}</button> : null}</div>
        <MotionState stateKey={state}>
          {state === "processing" ? <div className="processing-state"><span className="processing-orb"><AppIcon name="magic" size={34} /></span><h2>Creating your result…</h2><p>The tool is checking your input and preparing a useful output.</p><div className="processing-bar"><span /></div></div> : result ? <StructuredReferenceResult tool={tool} result={result} /> : <StructuredEmptyReference tool={tool} values={values} />}
        </MotionState>
      </div>
    </div>
  );
}

function CodeResult({ text }: { text: string }) {
  const lines = text.split("\n");
  return <div className="code-result-editor"><ol>{lines.map((_, index) => <li key={index}>{index + 1}</li>)}</ol><pre>{text}</pre></div>;
}

function StructuredReferenceResult({ tool, result }: { tool: ToolDefinition; result: ProcessResult }) {
  const text = result.text ?? "";
  const details = result.details ?? [];
  if (tool.operation === "qr" && result.previewUrl) return <div className="qr-result-studio"><div className="qr-frame"><img src={result.previewUrl} alt="Generated QR code" /></div><span className="eyebrow">Scan-ready result</span><h2>Your QR code is ready</h2><p>Use the crisp code in print or digital layouts.</p><div className="result-details">{details.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div></div>;
  if (tool.operation === "youtube-thumbnail" && result.previewUrl) return <div className="thumbnail-result-studio"><img src={result.previewUrl} alt="YouTube thumbnail" /><div><span><AppIcon name="check" />Maximum available resolution</span><strong>Public thumbnail ready</strong></div></div>;
  if (tool.operation === "youtube-video-preview" && result.previewUrl) {
    const watchUrl = typeof result.data?.watchUrl === "string" ? result.data.watchUrl : "https://www.youtube.com";
    return <div className="youtube-preview-studio"><div className="youtube-preview-image"><img src={result.previewUrl} alt="YouTube video thumbnail" /><span><AppIcon name="video-frame-play-horizontal-bold-duotone" size={34} /></span></div><div className="youtube-preview-copy"><span className="eyebrow">Official public preview</span><h2>{text}</h2><p>{details[0]}</p><div className="result-details">{details.slice(1).map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div><a href={watchUrl} target="_blank" rel="noreferrer">Watch on YouTube <AppIcon name="arrowRight" /></a></div></div>;
  }
  if (isMediaDownloadOperation(tool.operation)) {
    const platform = typeof result.data?.platform === "string" ? result.data.platform : "Media";
    const actionUrl = typeof result.data?.actionUrl === "string" ? result.data.actionUrl : "";
    const downloadUrl = typeof result.data?.downloadUrl === "string" ? result.data.downloadUrl : "";
    const actionLabel = typeof result.data?.actionLabel === "string" ? result.data.actionLabel : "Open source";
    const rightsNotice = typeof result.data?.rightsNotice === "string" ? result.data.rightsNotice : "Download only media you own or have permission to save.";
    const directDownload = result.data?.directDownload === true;
    return <div className="media-download-result"><div className="media-download-preview">{result.previewUrl ? <img src={result.previewUrl} alt={`${platform} media preview`} /> : <div className="media-download-placeholder"><img src="/tool-art/video.webp" alt="" /><span><AppIcon name={getToolIcon(tool)} size={32} /></span></div>}<em><AppIcon name={directDownload ? "download" : "check"} />{directDownload ? "Direct file ready" : "Source validated"}</em></div><div className="media-download-copy"><span className="eyebrow">{platform} workflow</span><h2>{text}</h2><p>{rightsNotice}</p><div className="result-details">{details.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div>{downloadUrl ? <a className="media-primary-action" href={downloadUrl}><AppIcon name="download" />{actionLabel}</a> : actionUrl ? <a className="media-primary-action" href={actionUrl} target="_blank" rel="noreferrer"><AppIcon name="arrowRight" />{actionLabel}</a> : null}<small><AppIcon name="shield" />No account credentials are requested or stored.</small></div></div>;
  }
  if (["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(tool.operation)) return <div className="embed-result-studio"><header><span><AppIcon name={getToolIcon(tool)} size={34} /><span><small>Validated public URL</small><strong>{String(result.data?.platform ?? "Social")} embed is ready</strong></span></span><em><AppIcon name="check" />Valid</em></header><CodeResult text={text} /><div className="result-details">{details.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div></div>;
  if (["instagram-link-clean", "social-share-link", "youtube-timestamp-link"].includes(tool.operation)) return <div className="link-result-studio"><span className="link-result-icon"><AppIcon name="link-circle-bold-duotone" size={42} /></span><span className="eyebrow">Clean link ready</span><h2>{tool.title}</h2><a href={text} target="_blank" rel="noreferrer">{text}</a><div className="result-details">{details.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div></div>;
  if (tool.category === "calculators") {
    const ageParts = tool.operation === "age" ? text.match(/(\d+) years, (\d+) months, (\d+) days/) : null;
    return <div className="calculator-result-studio"><span className="eyebrow">Calculated result</span>{ageParts ? <div className="age-result-row"><span><AppIcon name="calendar-bold-duotone" /><b>{ageParts[1]}</b><small>Years</small></span><i>•</i><span><AppIcon name="calendar-bold-duotone" /><b>{ageParts[2]}</b><small>Months</small></span><i>•</i><span><AppIcon name="calendar-bold-duotone" /><b>{ageParts[3]}</b><small>Days</small></span></div> : <div className="calculator-hero-result"><AppIcon name={getToolIcon(tool)} size={46} /><strong>{text}</strong></div>}<div className="calculator-detail-grid">{details.map((detail, index) => <span key={detail}><AppIcon name={index === 0 ? "chart-square-bold-duotone" : index === 1 ? "clock-circle-bold-duotone" : "check"} /><small>Insight {index + 1}</small><strong>{detail}</strong></span>)}</div><div className="calculation-note"><AppIcon name="shield" />Calculated privately in your browser session.</div></div>;
  }
  if (tool.category === "social") return <div className="social-result-studio"><div className="social-profile-row"><span>N</span><div><strong>Your formatted content</strong><small>Preview · ready to publish</small></div><AppIcon name="check" /></div><div className="social-post-preview">{text.split("\n").filter(Boolean).slice(0, 12).map((line, index) => <p key={`${line}-${index}`}>{line}</p>)}</div><div className="social-metrics">{details.map((detail) => <span key={detail}><AppIcon name="hashtag-square-bold-duotone" />{detail}</span>)}</div></div>;
  if (tool.operation === "word-counter") return <div className="word-counter-result-studio"><header><span><AppIcon name="document-text-bold-duotone" size={34} /><small>Document analysis</small><strong>Writing dashboard</strong></span><em>Live result</em></header><div className="word-stat-grid">{details.slice(0, 4).map((detail, index) => { const [value, ...label] = detail.split(" "); return <span key={detail}><AppIcon name={index === 0 ? "document-text-bold-duotone" : index === 1 ? "chart-square-bold-duotone" : index === 2 ? "files" : "clock-circle-bold-duotone"} /><b>{value}</b><small>{label.join(" ")}</small></span>; })}</div><article>{text}</article><footer><AppIcon name="shield" />Analyzed locally in your browser</footer></div>;
  if (tool.operation === "case-convert") { const lower = text.toLowerCase(); const variants = [{ label: "UPPER CASE", value: text.toUpperCase() }, { label: "lower case", value: lower }, { label: "Title Case", value: lower.replace(/\b\w/g, (letter) => letter.toUpperCase()) }, { label: "Sentence case", value: lower.replace(/(^\s*\w|[.!?]\s+\w)/g, (letter) => letter.toUpperCase()) }]; return <div className="case-result-studio"><header><span><AppIcon name="magic" /><small>Converted output</small><strong>Four useful case styles</strong></span><em>{text.length} characters</em></header>{variants.map((variant) => <div key={variant.label}><span><small>{variant.label}</small><strong>{variant.value}</strong></span><AppIcon name="clipboard" /></div>)}<footer><AppIcon name="check" />Ready to copy or download</footer></div>; }
  if (tool.operation === "csv-view") { const rows = text.split("\n").filter(Boolean).map((row) => row.split(/\s+\|\s+/)); return <div className="csv-result-studio"><header><span><AppIcon name="documents-bold-duotone" /><small>Structured table</small><strong>CSV Viewer</strong></span><em>{rows.length} rows</em></header><div className="csv-result-grid" style={{ gridTemplateColumns: `repeat(${Math.max(1, rows[0]?.length ?? 1)}, minmax(110px,1fr))` }}>{rows.flatMap((row, rowIndex) => row.map((cell, cellIndex) => <span className={rowIndex === 0 ? "heading" : ""} key={`${rowIndex}-${cellIndex}`}>{cell}</span>))}</div><footer><AppIcon name="shield" />Table rendered locally</footer></div>; }
  if (tool.operation === "color-convert") return <div className="color-result-studio"><div className="color-swatch" style={{ background: text.match(/#[0-9A-Fa-f]{6}/)?.[0] ?? "#6d3ce7" }} /><span className="eyebrow">Converted color</span><h2>{text}</h2><div className="color-values">{details.map((detail) => <span key={detail}>{detail}</span>)}</div></div>;
  if (["json-format", "base64", "url-encode", "html-minify", "css-minify", "csv-view", "jwt-decode", "xml-format", "sql-format", "regex-test", "csv-to-json", "json-to-csv", "markdown-to-html"].includes(tool.operation)) return <div className="developer-result-studio"><div className="validity-banner"><AppIcon name="check" />Valid {tool.title} output</div><CodeResult text={text} /><div className="result-details">{details.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div></div>;
  if (tool.operation === "invoice") return <div className="invoice-result-studio"><header><span><small>INVOICE</small><strong>Nextgen DLM</strong></span><AppIcon name="bill-list-bold-duotone" size={44} /></header><div><small>Summary</small><strong>{text}</strong></div><footer><span>Prepared locally</span><b>READY</b></footer></div>;
  return <div className="text-result-studio"><span className="result-check"><AppIcon name="check" /></span><span className="eyebrow">Finished output</span><h2>{result.message}</h2>{text ? <pre>{text}</pre> : null}<div className="result-details">{details.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div></div>;
}

function StructuredEmptyReference({ tool, values }: { tool: ToolDefinition; values: Values }) {
  if (["youtube-thumbnail", "youtube-video-preview"].includes(tool.operation)) return <div className="youtube-empty-studio"><div className="youtube-empty-player"><span><AppIcon name="video-frame-play-horizontal-bold-duotone" size={44} /></span><i /><b /></div><span className="eyebrow">Official video details</span><h2>Paste a YouTube URL to begin</h2><p>Preview the public thumbnail and metadata without copying the video file.</p></div>;
  if (isMediaDownloadOperation(tool.operation)) return <div className="media-download-empty"><div className="media-download-empty-art"><img src="/tool-art/video.webp" alt="" /><span><AppIcon name={getToolIcon(tool)} size={34} /></span></div><span className="eyebrow">Permission-aware media workflow</span><h2>Paste the public media URL</h2><p>The tool validates the source first. Direct media files can download here; platform pages open the official download or viewing options.</p><div><span><AppIcon name="link-circle-bold-duotone" /><b>1. Add URL</b></span><span><AppIcon name="shield" /><b>2. Check source</b></span><span><AppIcon name="download" /><b>3. Use allowed option</b></span></div></div>;
  if (["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(tool.operation)) return <div className="embed-empty-studio"><div className="embed-browser"><header><i /><i /><i /><b /></header><main><AppIcon name={getToolIcon(tool)} size={46} /><span /><span /><span /></main></div><span className="eyebrow">Public content embed</span><h2>Your validated embed code will appear here</h2><p>Only public posts supported by the platform can render.</p></div>;
  if (tool.category === "calculators") return <div className="calculator-empty-studio"><div className="calculator-ghost-result"><AppIcon name={getToolIcon(tool)} size={52} /><span><i /><i /><i /></span></div><span className="eyebrow">Live calculation dashboard</span><h2>Your exact result will appear here</h2><p>Complete the fields and calculate to reveal the full breakdown.</p><div className="calculator-detail-grid ghost"><span /><span /><span /></div></div>;
  if (tool.category === "social") return <div className="social-empty-studio"><div className="phone-preview"><header><span>N</span><i /><i /></header><main><b /><b /><b /><small /></main><footer><i /><i /><i /></footer></div><span className="eyebrow">Platform-ready preview</span><h2>See the finished post here</h2></div>;
  if (tool.category === "developer" || ["csv-to-json", "json-to-csv", "markdown-to-html"].includes(tool.operation)) return <div className="developer-empty-studio"><div className="validity-banner muted"><AppIcon name="code-square-bold-duotone" />Output workspace</div><div className="ghost-code-lines">{Array.from({ length: 12 }, (_, index) => <span key={index}><i>{index + 1}</i><b style={{ width: `${38 + (index * 17) % 48}%` }} /></span>)}</div><small>Run {tool.title.toLowerCase()} to populate this editor.</small></div>;
  return <div className="empty-result"><div className="empty-result-visual"><span><AppIcon name={getToolIcon(tool)} size={42} /></span><i><AppIcon name="magic" size={19} /></i><b><AppIcon name="fileCheck" size={18} /></b></div><span className="eyebrow">Live preview</span><h2>Your result will appear here</h2><p>{String(values.input ?? "").trim() ? "Your input is ready. Run the tool to build the finished output." : "Add your content, then run the tool to see the finished result."}</p></div>;
}
