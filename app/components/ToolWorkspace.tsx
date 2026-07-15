/* Dynamic local Blob URLs and remote thumbnail previews require native img elements. */
/* eslint-disable @next/next/no-img-element */
"use client";

import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clipboard,
  Download,
  File,
  FileCheck2,
  Gauge,
  LoaderCircle,
  LockKeyhole,
  RotateCcw,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ToolCategory, ToolDefinition } from "../data/tools";
import { downloadResult, generateQrResult, processLocalFiles, ProcessResult } from "../lib/clientProcessors";
import { CategoryIcon } from "./CategoryIcon";

type WorkspaceState = "input" | "ready" | "processing" | "result";
type Values = Record<string, string | number | boolean>;

const examples: Record<string, string> = {
  "json-format": '{"name":"Nextgen Dlm","private":true,"tools":["image","pdf","video"]}',
  base64: "Private browser tools",
  "url-encode": "https://example.com/search?q=private file tools",
  "html-minify": "<main>\n  <h1>Private tools</h1>\n  <p>Files stay under your control.</p>\n</main>",
  "css-minify": ".tool-card {\n  display: grid;\n  gap: 16px;\n  color: #0b1735;\n}",
  "color-convert": "#0AA36C",
  lorem: "3",
  "csv-view": "Tool,Category,Private\nCompress Image,Image,Yes\nMerge PDF,PDF,Yes",
  "dedupe-lines": "image\npdf\nvideo\nimage\naudio\npdf",
  "case-convert": "powerful file tools. all in one place.",
  "word-counter": "Paste or type your content here to count words, characters, sentences, and reading time.",
};

function defaultValues(tool: ToolDefinition): Values {
  const today = new Date();
  const birthday = new Date(today.getFullYear() - 30, today.getMonth(), Math.max(1, today.getDate() - 9));
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  if (tool.operation === "age") return { birthDate: iso(birthday), targetDate: iso(today) };
  if (tool.operation === "percentage") return { value: 250, percent: 18 };
  if (tool.operation === "unit") return { value: 1, from: "m", to: "ft" };
  if (tool.operation === "password") return { length: 20 };
  if (tool.operation === "invoice") return { business: "Nextgen Studio", client: "Sample Client", description: "Design and development services", amount: 1250, dueDate: iso(new Date(today.getTime() + 14 * 86_400_000)) };
  if (tool.operation === "youtube-thumbnail") return { input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" };
  if (tool.operation === "webpage-to-pdf") return { input: "https://example.com" };
  if (tool.operation === "lorem") return { input: "", count: 3 };
  if (tool.operation === "case-convert") return { input: examples[tool.operation], style: "title" };
  return { input: examples[tool.operation] ?? "", decode: false, minified: false };
}

function fileKey(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function getYoutubeId(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.hostname.includes("youtu.be")) return url.pathname.split("/").filter(Boolean)[0];
    if (url.hostname.includes("youtube.com")) return url.searchParams.get("v") || url.pathname.split("/").filter(Boolean).pop();
  } catch {
    return null;
  }
  return null;
}

function createInvoice(values: Values): ProcessResult {
  const safe = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[character]!));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice</title><style>body{font:16px Arial;color:#0b1735;max-width:800px;margin:50px auto;padding:32px}header{display:flex;justify-content:space-between;border-bottom:3px solid #0aa36c;padding-bottom:24px}h1{font-size:42px;margin:0;color:#0aa36c}.card{background:#f3fbf7;padding:24px;border-radius:14px;margin:28px 0}table{width:100%;border-collapse:collapse}td,th{padding:14px;border-bottom:1px solid #dce8e3;text-align:left}.total{text-align:right;font-size:28px;font-weight:800;margin-top:24px}</style></head><body><header><div><h1>INVOICE</h1><p>${safe(values.business)}</p></div><div><strong>Due</strong><p>${safe(values.dueDate)}</p></div></header><div class="card"><strong>Bill to</strong><p>${safe(values.client)}</p></div><table><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody><tr><td>${safe(values.description)}</td><td>$${Number(values.amount || 0).toFixed(2)}</td></tr></tbody></table><p class="total">Total: $${Number(values.amount || 0).toFixed(2)}</p><p>Created privately with Nextgen Dlm.</p></body></html>`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  return { blob, fileName: "nextgen-invoice.html", text: `Invoice for ${values.client}: $${Number(values.amount || 0).toFixed(2)}`, message: "Your printable invoice is ready.", details: [String(values.business), `Due ${values.dueDate}`, `$${Number(values.amount || 0).toFixed(2)}`] };
}

export function ToolWorkspace({ tool, category }: { tool: ToolDefinition; category: ToolCategory }) {
  const [state, setState] = useState<WorkspaceState>(tool.mode === "file" ? "input" : "ready");
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [values, setValues] = useState<Values>(() => defaultValues(tool));
  const [quality, setQuality] = useState(72);
  const [width, setWidth] = useState(1600);
  const [trimSeconds, setTrimSeconds] = useState(10);
  const [speed, setSpeed] = useState(1.25);
  const [note, setNote] = useState(() => ["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "" : "Nextgen Dlm");
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const previewUrl = useMemo(() => files[0] ? URL.createObjectURL(files[0]) : "", [files]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const selectFiles = (selected: File[]) => {
    const normalized = tool.multiple ? selected : selected.slice(0, 1);
    if (!normalized.length) return;
    setFiles((current) => tool.multiple ? [...current, ...normalized.filter((file) => !current.some((item) => fileKey(item) === fileKey(file)))] : normalized);
    setState("ready");
    setError("");
    setResult(null);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    selectFiles(Array.from(event.dataTransfer.files));
  };

  const updateValue = (name: string, value: string | number | boolean) => setValues((current) => ({ ...current, [name]: value }));

  const processStructuredInput = async () => {
    if (tool.operation === "qr") return generateQrResult(String(values.input || ""));
    if (tool.operation === "invoice") return createInvoice(values);
    if (tool.operation === "youtube-thumbnail") {
      const id = getYoutubeId(String(values.input || ""));
      if (!id) throw new Error("Enter a valid YouTube video URL.");
      const url = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
      return { previewUrl: url, fileName: `${id}-thumbnail.jpg`, message: "The public video thumbnail is ready.", details: ["Maximum available resolution", "Open or save the image from the preview"] } satisfies ProcessResult;
    }
    if (tool.operation === "webpage-to-pdf") {
      const url = new URL(String(values.input || ""));
      if (!/^https?:$/.test(url.protocol)) throw new Error("Enter a public HTTP or HTTPS webpage URL.");
      return { previewUrl: url.toString(), message: "The webpage is ready to open in a print-friendly browser view.", details: ["Open the page", "Choose Print", "Select Save as PDF"] } satisfies ProcessResult;
    }
    const response = await fetch("/api/process", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation: tool.operation, values }) });
    const payload = await response.json() as { ok: boolean; text?: string; details?: string[]; error?: string };
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The tool could not process this input.");
    return { text: payload.text, message: "Your result is ready.", details: payload.details } satisfies ProcessResult;
  };

  const runTool = async () => {
    setState("processing");
    setError("");
    setCopied(false);
    try {
      const processed = tool.mode === "file"
        ? await processLocalFiles(tool, files, { quality: quality / 100, width, height: width, trimSeconds, speed, watermark: note, note })
        : await processStructuredInput();
      setResult(processed);
      setState("result");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Processing failed.");
      setState(tool.mode === "file" && !files.length ? "input" : "ready");
    }
  };

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError("");
    setCopied(false);
    setValues(defaultValues(tool));
    setState(tool.mode === "file" ? "input" : "ready");
  };

  const copyResult = async () => {
    if (!result?.text) return;
    await navigator.clipboard.writeText(result.text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const downloadText = () => {
    if (!result?.text) return;
    downloadResult({ ...result, blob: new Blob([result.text], { type: "text/plain;charset=utf-8" }), fileName: `${tool.slug}-result.txt` });
  };

  return (
    <div className="tool-page page-shell" style={{ "--tool-accent": category.color, "--tool-soft": category.softColor } as React.CSSProperties}>
      <section className="tool-title-panel">
        <span className="tool-title-icon"><CategoryIcon name={category.icon} size={46} /></span>
        <div className="tool-title-copy"><span className="eyebrow">{category.name}</span><h1>{tool.title}</h1><p>{tool.description}</p></div>
        <div className="tool-title-metrics"><span><Gauge /> Fast workflow</span><span><LockKeyhole /> No file storage</span></div>
        <div className="tool-title-art"><Sparkles /><CategoryIcon name={category.icon} size={60} /></div>
      </section>

      <section className="workspace-card">
        {error ? <div className="tool-error" role="alert"><AlertCircle /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X /></button></div> : null}

        {tool.mode === "file" && state === "input" ? (
          <div
            className={dragActive ? "upload-state drag-active" : "upload-state"}
            onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
          >
            <span className="upload-art"><UploadCloud size={46} /></span>
            <span className="eyebrow">Start here</span>
            <h2>Drop {tool.multiple ? "your files" : "a file"} here</h2>
            <p>{tool.accept ? `Accepted formats: ${tool.accept.replaceAll(",", ", ")}` : "Choose a compatible file from your device."}</p>
            <button className="choose-file-button" type="button" onClick={() => inputRef.current?.click()}><UploadCloud size={18} /> Choose {tool.multiple ? "files" : "file"}</button>
            <input ref={inputRef} hidden type="file" accept={tool.accept} multiple={tool.multiple} onChange={(event) => selectFiles(Array.from(event.target.files ?? []))} />
            <div className="upload-assurances"><span><ShieldCheck /> Private by design</span><span><Gauge /> Clear result state</span><span><FileCheck2 /> No sign-up</span></div>
          </div>
        ) : null}

        {tool.mode === "file" && state !== "input" ? (
          <div className="file-workspace">
            <div className="workspace-preview-panel">
              <div className="panel-heading"><span><File /> Input preview</span><button type="button" onClick={() => inputRef.current?.click()}><UploadCloud /> Add {tool.multiple ? "files" : "another"}</button></div>
              <input ref={inputRef} hidden type="file" accept={tool.accept} multiple={tool.multiple} onChange={(event) => selectFiles(Array.from(event.target.files ?? []))} />
              <div className="file-preview">
                {files[0]?.type.startsWith("image/") ? <img src={previewUrl} alt={`Preview of ${files[0].name}`} /> : files[0]?.type.startsWith("video/") ? <video src={previewUrl} controls /> : files[0]?.type.startsWith("audio/") ? <audio src={previewUrl} controls /> : <div className="document-preview"><File size={58} /><strong>{files[0]?.name}</strong><span>{files[0] ? formatBytes(files[0].size) : ""}</span></div>}
              </div>
              <div className="file-list">
                {files.map((file) => <div key={fileKey(file)}><FileCheck2 /><span><strong>{file.name}</strong><small>{formatBytes(file.size)} · {file.type || "file"}</small></span><button type="button" onClick={() => setFiles((current) => current.filter((item) => fileKey(item) !== fileKey(file)))} aria-label={`Remove ${file.name}`}><X /></button></div>)}
              </div>
            </div>
            <div className="workspace-settings-panel">
              <div className="panel-heading"><span><Settings2 /> {state === "result" ? "Result" : "Processing settings"}</span><span className="status-chip">{state === "processing" ? "Working" : state === "result" ? "Complete" : "Ready"}</span></div>
              {state === "result" && result ? (
                <div className="result-state">
                  <span className="result-check"><CheckCircle2 /></span>
                  <span className="eyebrow">Processing complete</span>
                  <h2>{result.message}</h2>
                  {result.previewUrl && result.blob ? <img className="result-image" src={result.previewUrl} alt="Processed result preview" /> : null}
                  <div className="result-details">{result.details?.map((detail) => <span key={detail}><Check />{detail}</span>)}</div>
                  {result.items?.length ? <div className="result-items">{result.items.slice(0, 8).map((item) => <span key={item.name}><File />{item.name}</span>)}</div> : null}
                </div>
              ) : state === "processing" ? (
                <div className="processing-state"><LoaderCircle /><h2>Processing locally…</h2><p>Keep this page open while your browser creates the result.</p><div className="processing-bar"><span /></div></div>
              ) : (
                <div className="settings-stack">
                  {tool.category === "image" ? <label className="range-setting"><span><strong>Output quality</strong><em>{quality}%</em></span><input type="range" min="20" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></label> : null}
                  {["resize-image", "crop-image", "social-resize", "passport", "favicon"].includes(tool.operation) ? <label className="input-setting"><span>Output size</span><div><input type="number" min="64" max="4000" value={width} onChange={(event) => setWidth(Number(event.target.value))} /><small>px</small></div></label> : null}
                  {["watermark", "annotate-pdf", "sign-pdf", "protect-pdf", "unlock-pdf"].includes(tool.operation) ? <label className="input-setting"><span>{["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "PDF password" : tool.operation === "watermark" ? "Watermark text" : "Text to place"}</span><input type={["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "password" : "text"} minLength={["protect-pdf", "unlock-pdf"].includes(tool.operation) ? 8 : undefined} placeholder={["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "At least 8 characters" : undefined} value={note} onChange={(event) => setNote(event.target.value)} /></label> : null}
                  {["video-trim", "audio-trim"].includes(tool.operation) ? <label className="input-setting"><span>Output duration</span><div><input type="number" min="1" max="120" value={trimSeconds} onChange={(event) => setTrimSeconds(Number(event.target.value))} /><small>seconds</small></div></label> : null}
                  {tool.operation === "audio-speed" ? <label className="range-setting"><span><strong>Playback speed</strong><em>{speed.toFixed(2)}×</em></span><input type="range" min="0.5" max="2" step="0.05" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></label> : null}
                  <div className="setting-choice active"><SlidersHorizontal /><span><strong>Recommended settings</strong><small>Balanced quality and useful output</small></span><CheckCircle2 /></div>
                  <div className="setting-choice"><ShieldCheck /><span><strong>Local processing</strong><small>Source files stay in this tab</small></span><Check /></div>
                  <div className="setting-choice"><FileCheck2 /><span><strong>Clear result</strong><small>Preview and download after completion</small></span><Check /></div>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tool.mode !== "file" ? (
          <StructuredWorkspace tool={tool} state={state} values={values} updateValue={updateValue} result={result} copied={copied} copyResult={copyResult} />
        ) : null}

        {!(tool.mode === "file" && state === "input") ? (
          <div className="workspace-actions">
            <button className="secondary-action" type="button" onClick={reset}><RotateCcw /> Clear</button>
            {state === "result" && result ? (
              <div className="result-actions">
                {result.text ? <button className="secondary-action" type="button" onClick={copyResult}><Clipboard />{copied ? "Copied" : "Copy result"}</button> : null}
                {result.text && !result.blob ? <button className="secondary-action" type="button" onClick={downloadText}><Download />Download text</button> : null}
                {result.blob ? <button className="primary-tool-action" type="button" onClick={() => downloadResult(result)}><Download />Download result</button> : result.previewUrl ? <a className="primary-tool-action" href={result.previewUrl} target="_blank" rel="noreferrer"><ArrowRight />Open result</a> : null}
              </div>
            ) : <button className="primary-tool-action" type="button" onClick={runTool} disabled={state === "processing" || (tool.mode === "file" && !files.length)}>{state === "processing" ? <LoaderCircle className="spin" /> : <Sparkles />}{tool.action}</button>}
          </div>
        ) : null}
      </section>

      <section className="tool-privacy-banner"><LockKeyhole /><div><strong>Private, consistent processing</strong><span>The upload control, settings, action button, progress, and result stay in predictable positions on every tool.</span></div><ShieldCheck /></section>
    </div>
  );
}

function StructuredWorkspace({ tool, state, values, updateValue, result, copied, copyResult }: {
  tool: ToolDefinition;
  state: WorkspaceState;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
  result: ProcessResult | null;
  copied: boolean;
  copyResult: () => void;
}) {
  const operation = tool.operation;
  const isText = tool.mode === "text";
  return (
    <div className={isText ? "structured-workspace text-workspace" : "structured-workspace"}>
      <div className="structured-input-panel">
        <div className="panel-heading"><span><Settings2 /> {isText ? "Input" : tool.mode === "url" ? "Web address" : "Details"}</span><span className="status-chip">Ready</span></div>
        {isText ? <textarea value={String(values.input ?? "")} onChange={(event) => updateValue("input", event.target.value)} aria-label={`${tool.title} input`} spellCheck={false} /> : null}
        {tool.mode === "url" ? <label className="large-field"><span>{operation === "youtube-thumbnail" ? "YouTube video URL" : "Public webpage URL"}</span><input type="url" value={String(values.input ?? "")} onChange={(event) => updateValue("input", event.target.value)} /></label> : null}
        {operation === "age" ? <><label className="large-field"><span>Date of birth</span><input type="date" value={String(values.birthDate)} onChange={(event) => updateValue("birthDate", event.target.value)} /></label><label className="large-field"><span>Calculate as of</span><input type="date" value={String(values.targetDate)} onChange={(event) => updateValue("targetDate", event.target.value)} /></label></> : null}
        {operation === "percentage" ? <div className="field-row"><label className="large-field"><span>Value</span><input type="number" value={Number(values.value)} onChange={(event) => updateValue("value", Number(event.target.value))} /></label><label className="large-field"><span>Percentage</span><input type="number" value={Number(values.percent)} onChange={(event) => updateValue("percent", Number(event.target.value))} /></label></div> : null}
        {operation === "unit" ? <><label className="large-field"><span>Value</span><input type="number" value={Number(values.value)} onChange={(event) => updateValue("value", Number(event.target.value))} /></label><div className="field-row"><label className="large-field"><span>From</span><select value={String(values.from)} onChange={(event) => updateValue("from", event.target.value)}>{["mm", "cm", "m", "km", "in", "ft", "yd", "mi"].map((unit) => <option key={unit}>{unit}</option>)}</select></label><label className="large-field"><span>To</span><select value={String(values.to)} onChange={(event) => updateValue("to", event.target.value)}>{["mm", "cm", "m", "km", "in", "ft", "yd", "mi"].map((unit) => <option key={unit}>{unit}</option>)}</select></label></div></> : null}
        {operation === "password" ? <label className="large-field"><span>Password length: {Number(values.length)}</span><input type="range" min="8" max="64" value={Number(values.length)} onChange={(event) => updateValue("length", Number(event.target.value))} /></label> : null}
        {operation === "invoice" ? <div className="invoice-fields"><label className="large-field"><span>Your business</span><input value={String(values.business)} onChange={(event) => updateValue("business", event.target.value)} /></label><label className="large-field"><span>Client</span><input value={String(values.client)} onChange={(event) => updateValue("client", event.target.value)} /></label><label className="large-field"><span>Description</span><input value={String(values.description)} onChange={(event) => updateValue("description", event.target.value)} /></label><div className="field-row"><label className="large-field"><span>Amount</span><input type="number" value={Number(values.amount)} onChange={(event) => updateValue("amount", Number(event.target.value))} /></label><label className="large-field"><span>Due date</span><input type="date" value={String(values.dueDate)} onChange={(event) => updateValue("dueDate", event.target.value)} /></label></div></div> : null}
        {operation === "case-convert" ? <label className="large-field"><span>Output case</span><select value={String(values.style)} onChange={(event) => updateValue("style", event.target.value)}><option value="title">Title Case</option><option value="sentence">Sentence case</option><option value="upper">UPPER CASE</option><option value="lower">lower case</option></select></label> : null}
        {["base64", "url-encode"].includes(operation) ? <label className="toggle-field"><input type="checkbox" checked={Boolean(values.decode)} onChange={(event) => updateValue("decode", event.target.checked)} /><span>Decode input instead of encoding it</span></label> : null}
        {operation === "json-format" ? <label className="toggle-field"><input type="checkbox" checked={Boolean(values.minified)} onChange={(event) => updateValue("minified", event.target.checked)} /><span>Create minified JSON</span></label> : null}
        {operation === "lorem" ? <label className="large-field"><span>Paragraphs</span><input type="number" min="1" max="12" value={Number(values.count)} onChange={(event) => updateValue("count", Number(event.target.value))} /></label> : null}
      </div>
      <div className="structured-output-panel">
        <div className="panel-heading"><span><FileCheck2 /> Result</span>{result?.text ? <button type="button" onClick={copyResult}><Clipboard />{copied ? "Copied" : "Copy"}</button> : null}</div>
        {state === "processing" ? <div className="processing-state"><LoaderCircle /><h2>Working…</h2><p>The processing API is validating and creating the result.</p></div> : result ? <div className="structured-result"><span className="result-check"><CheckCircle2 /></span><h2>{result.message}</h2>{result.previewUrl && operation === "qr" ? <img className="result-image" src={result.previewUrl} alt="Generated QR code" /> : null}{result.previewUrl && operation === "youtube-thumbnail" ? <img className="thumbnail-result" src={result.previewUrl} alt="YouTube thumbnail" /> : null}{result.text ? <pre>{result.text}</pre> : null}<div className="result-details">{result.details?.map((detail) => <span key={detail}><Check />{detail}</span>)}</div></div> : <div className="empty-result"><Sparkles /><h2>Your result will appear here</h2><p>Review the input, then use the action button below.</p></div>}
      </div>
    </div>
  );
}
