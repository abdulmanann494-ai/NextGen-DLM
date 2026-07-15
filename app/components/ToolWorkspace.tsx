/* Dynamic local Blob URLs and remote thumbnail previews require native img elements. */
/* eslint-disable @next/next/no-img-element */
"use client";

import { AnimatePresence, motion } from "motion/react";
import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ToolCategory, ToolDefinition, ToolField } from "../data/tools";
import { getToolIcon } from "../data/tools";
import { downloadResult, generateQrResult, processLocalFiles, ProcessResult } from "../lib/clientProcessors";
import { AppIcon } from "./AppIcon";
import { MotionState } from "./MotionSystem";

type WorkspaceState = "input" | "ready" | "processing" | "result";
type Values = Record<string, string | number | boolean>;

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
  if (tool.operation === "youtube-thumbnail") return { ...base, input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" };
  if (tool.operation === "webpage-to-pdf") return { ...base, input: "https://example.com" };
  return base;
}

function fileKey(file: File) { return `${file.name}-${file.size}-${file.lastModified}`; }
function formatBytes(bytes: number) { return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`; }
function friendlyFormat(format: string) {
  const normalized = format.trim().replace(/^\./, "").replace("/*", "");
  return normalized ? normalized.toUpperCase() : "FILE";
}

function previewTitle(category: string) {
  return ({ image: "Live image preview", pdf: "Document preview", video: "Video preview", audio: "Waveform preview", document: "Document preview", archive: "Archive contents" } as Record<string, string>)[category] ?? "Live preview";
}

function getYoutubeId(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.hostname.includes("youtu.be")) return url.pathname.split("/").filter(Boolean)[0];
    if (url.hostname.includes("youtube.com")) return url.searchParams.get("v") || url.pathname.split("/").filter(Boolean).pop();
  } catch { return null; }
  return null;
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
  const [width, setWidth] = useState(1600);
  const [trimSeconds, setTrimSeconds] = useState(10);
  const [speed, setSpeed] = useState(1.25);
  const [volume, setVolume] = useState(1.5);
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
      const url = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
      return { previewUrl: url, fileName: `${id}-thumbnail.jpg`, message: "The public video thumbnail is ready.", details: ["Maximum available resolution", "Open or save the image from the preview"] } satisfies ProcessResult;
    }
    const response = await fetch("/api/process", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation: tool.operation, values }) });
    const payload = await response.json() as { ok: boolean; text?: string; details?: string[]; error?: string; fileName?: string; mimeType?: string };
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The tool could not process this input.");
    const blob = payload.text && payload.fileName ? new Blob([payload.text], { type: payload.mimeType || "text/plain;charset=utf-8" }) : undefined;
    return { text: payload.text, blob, fileName: payload.fileName, message: "Your result is ready.", details: payload.details } satisfies ProcessResult;
  };

  const runTool = async () => {
    setState("processing"); setError(""); setCopied(false);
    try {
      const processed = tool.mode === "file"
        ? await processLocalFiles(tool, files, { quality: quality / 100, width, height: width, trimSeconds, speed, volume, watermark: note, note })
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
    setState(tool.mode === "file" ? "input" : "ready");
  };

  const copyResult = async () => { if (result?.text) { await navigator.clipboard.writeText(result.text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } };
  const downloadText = () => { if (result?.text) downloadResult({ ...result, blob: new Blob([result.text], { type: "text/plain;charset=utf-8" }), fileName: `${tool.slug}-result.txt` }); };

  return (
    <div className={`tool-page tool-category-${category.slug} page-shell`} style={{ "--tool-accent": category.color, "--tool-soft": category.softColor } as React.CSSProperties}>
      <motion.section className="tool-title-panel" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
        <div className="tool-title-copy">
          <span className="tool-title-kicker"><AppIcon name={category.icon} size={17} /> {category.name}<i />Browser workspace</span>
          <h1>{tool.title}</h1><p>{tool.description}</p>
          <div className="tool-title-metrics"><span><AppIcon name="magic" /> Fast workflow</span><span><AppIcon name="lock" /> Private by design</span><span><AppIcon name="userCheck" /> No account</span></div>
        </div>
        <div className="tool-title-visual" aria-hidden="true">
          <span className="tool-visual-orbit orbit-a" /><span className="tool-visual-orbit orbit-b" />
          <motion.div className="tool-title-art" animate={{ y: [0, -7, 0], rotate: [0, 1.5, 0] }} transition={{ duration: 4.5, repeat: Infinity }}><AppIcon name={getToolIcon(tool)} size={68} /></motion.div>
          <span className="tool-visual-chip chip-fast"><AppIcon name="magic" size={15} /> Fast</span>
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
              <div className="format-row"><span>Works with</span>{acceptedFormats.map((format) => <b key={format}>{format}</b>)}</div>
            </div>
            <motion.div className="upload-stage-visual" animate={{ y: [0, -7, 0] }} transition={{ duration: 5, repeat: Infinity }}>
              <span className="upload-visual-halo" /><img src="/upload-illustration.png" alt="A file with an upload arrow and small image, document, and audio symbols" />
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
              <div className="panel-heading"><span><b className="panel-step-number">1</b><AppIcon name="settings" /> {state === "result" ? "Output summary" : "Tool controls"}</span><span className="status-chip">{state === "processing" ? "Working" : state === "result" ? "Complete" : "Ready"}</span></div>
              <MotionState stateKey={state}>
                {state === "result" && result ? (
                  <div className="completion-rail"><span className="completion-rail-icon"><AppIcon name="check" size={30} /></span><span className="eyebrow">Processing complete</span><h2>Ready to use</h2><p>{result.message}</p><div className="source-summary"><span><AppIcon name="files" /><small>Source</small><strong>{files.length} {files.length === 1 ? "file" : "files"}</strong></span><span><AppIcon name="database" /><small>Input size</small><strong>{formatBytes(totalFileBytes)}</strong></span></div><div className="result-details">{result.details?.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div><div className="completion-privacy"><AppIcon name="shield" /><span><strong>Local-first workflow</strong><small>Your source stays under your control.</small></span></div></div>
                ) : state === "processing" ? (
                  <div className="processing-checklist"><span className="eyebrow">In progress</span><h2>Preparing your output</h2><p>The workspace is applying this tool&apos;s settings.</p><div><span className="done"><AppIcon name="check" />Input checked</span><span className="active"><AppIcon name="magic" />Processing content</span><span><AppIcon name="fileCheck" />Packaging result</span></div><div className="completion-privacy"><AppIcon name="shield" /><span><strong>Keep this tab open</strong><small>The result will appear in the preview.</small></span></div></div>
                ) : (
                  <div className="settings-stack">
                    {tool.category === "image" ? <label className="range-setting"><span><strong>Output quality</strong><em>{quality}%</em></span><input type="range" min="20" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></label> : null}
                    {["resize-image", "crop-image", "social-resize", "passport", "favicon"].includes(tool.operation) ? <label className="input-setting"><span>Output size</span><div><input type="number" min="64" max="4000" value={width} onChange={(event) => setWidth(Number(event.target.value))} /><small>px</small></div></label> : null}
                    {["watermark", "annotate-pdf", "sign-pdf", "protect-pdf", "unlock-pdf"].includes(tool.operation) ? <label className="input-setting"><span>{["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "PDF password" : tool.operation === "watermark" ? "Watermark text" : "Text to place"}</span><input type={["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "password" : "text"} minLength={["protect-pdf", "unlock-pdf"].includes(tool.operation) ? 8 : undefined} placeholder={["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "At least 8 characters" : undefined} value={note} onChange={(event) => setNote(event.target.value)} /></label> : null}
                    {["video-trim", "audio-trim"].includes(tool.operation) ? <label className="input-setting"><span>Output duration</span><div><input type="number" min="1" max="120" value={trimSeconds} onChange={(event) => setTrimSeconds(Number(event.target.value))} /><small>seconds</small></div></label> : null}
                    {["audio-speed", "video-speed"].includes(tool.operation) ? <label className="range-setting"><span><strong>Playback speed</strong><em>{speed.toFixed(2)}×</em></span><input type="range" min="0.5" max="2" step="0.05" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></label> : null}
                    {tool.operation === "audio-volume" ? <label className="range-setting"><span><strong>Volume</strong><em>{volume.toFixed(1)}×</em></span><input type="range" min="0.1" max="3" step="0.1" value={volume} onChange={(event) => setVolume(Number(event.target.value))} /></label> : null}
                    <div className="setting-choice active"><AppIcon name="slider" /><span><strong>Recommended settings</strong><small>Balanced quality and useful output</small></span><AppIcon name="check" /></div>
                    <div className="setting-choice"><AppIcon name="shield" /><span><strong>Local processing</strong><small>Source files stay in this tab</small></span><AppIcon name="check" /></div>
                    <div className="setting-choice"><AppIcon name="fileCheck" /><span><strong>Clear result</strong><small>Preview and download after completion</small></span><AppIcon name="check" /></div>
                  </div>
                )}
              </MotionState>
            </div>
            <div className="workspace-preview-panel">
              <div className="panel-heading"><span><b className="panel-step-number">2</b><AppIcon name={state === "result" ? "fileCheck" : "file"} /> {state === "result" ? "Finished result" : previewTitle(category.slug)}</span>{state === "ready" ? <button type="button" onClick={() => inputRef.current?.click()}><AppIcon name="upload" /> Add {tool.multiple ? "files" : "another"}</button> : <span className="status-chip">{state === "processing" ? "Live" : "Output"}</span>}</div>
              <input ref={inputRef} hidden type="file" accept={tool.accept} multiple={tool.multiple} onChange={(event) => selectFiles(Array.from(event.target.files ?? []))} />
              {state === "result" && result ? (
                <div className="result-state result-preview-stage"><span className="result-check"><AppIcon name="check" /></span><span className="eyebrow">Your result</span><h2>{result.message}</h2>{result.previewUrl && result.blob ? <img className="result-image" src={result.previewUrl} alt="Processed result preview" /> : null}{result.text ? <pre className="result-text-preview">{result.text}</pre> : null}{result.items?.length ? <div className="result-items">{result.items.slice(0, 10).map((item) => <span key={item.name}><AppIcon name="file" />{item.name}</span>)}</div> : null}{!result.previewUrl && !result.text && !result.items?.length ? <div className="finished-result-art"><AppIcon name={getToolIcon(tool)} size={68} /><i><AppIcon name="check" size={22} /></i></div> : null}</div>
              ) : state === "processing" ? (
                <div className="processing-state"><span className="processing-orb"><AppIcon name={getToolIcon(tool)} size={34} /></span><h2>Building the result…</h2><p>Live progress stays visible in this workspace.</p><div className="processing-bar"><span /></div></div>
              ) : (
                <><div className={`file-preview preview-${category.slug}`}>
                  {files[0]?.type.startsWith("image/") ? <img src={previewUrl} alt={`Preview of ${files[0].name}`} /> : files[0]?.type.startsWith("video/") ? <video src={previewUrl} controls /> : files[0]?.type.startsWith("audio/") ? <audio src={previewUrl} controls /> : <div className="document-preview"><AppIcon name={getToolIcon(tool)} size={60} /><strong>{files[0]?.name}</strong><span>{files[0] ? formatBytes(files[0].size) : ""}</span></div>}
                </div><div className="file-list">{files.map((file) => <motion.div layout key={fileKey(file)}><AppIcon name="fileCheck" /><span><strong>{file.name}</strong><small>{formatBytes(file.size)} · {file.type || "file"}</small></span><button type="button" onClick={() => setFiles((current) => current.filter((item) => fileKey(item) !== fileKey(file)))} aria-label={`Remove ${file.name}`}><AppIcon name="close" /></button></motion.div>)}</div></>
              )}
            </div>
          </div>
        ) : null}

        {tool.mode !== "file" ? <StructuredWorkspace tool={tool} state={state} values={values} updateValue={updateValue} result={result} copied={copied} copyResult={copyResult} /> : null}

        {!(tool.mode === "file" && state === "input") ? (
          <div className="workspace-actions">
            <div className="workspace-action-context"><span>{state === "result" ? "Your result is ready" : state === "processing" ? "Creating your result" : "Everything looks good"}</span><strong>{state === "result" ? "Save, copy, or start again" : state === "processing" ? "Keep this tab open for a moment" : "Continue when you are ready"}</strong></div>
            <motion.button className="secondary-action" type="button" onClick={reset} whileTap={{ scale: 0.97 }}><AppIcon name="restart" /> Start over</motion.button>
            {state === "result" && result ? <div className="result-actions">{result.text ? <motion.button className="secondary-action" type="button" onClick={copyResult} whileTap={{ scale: 0.97 }}><AppIcon name="clipboard" />{copied ? "Copied" : "Copy result"}</motion.button> : null}{result.text && !result.blob ? <motion.button className="secondary-action" type="button" onClick={downloadText} whileTap={{ scale: 0.97 }}><AppIcon name="download" />Download text</motion.button> : null}{result.blob ? <motion.button className="primary-tool-action" type="button" onClick={() => downloadResult(result)} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}><AppIcon name="download" />Download result</motion.button> : result.previewUrl ? <a className="primary-tool-action" href={result.previewUrl} target="_blank" rel="noreferrer"><AppIcon name="arrowRight" />Open result</a> : null}</div> : <motion.button className="primary-tool-action" type="button" onClick={runTool} disabled={state === "processing" || (tool.mode === "file" && !files.length)} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>{state === "processing" ? <AppIcon name="restart" className="spin" /> : <AppIcon name="magic" />}{tool.action}</motion.button>}
          </div>
        ) : null}
      </section>

      <section className="tool-confidence-grid"><article><span><AppIcon name="lock" /></span><div><strong>Private by default</strong><small>Compatible files process inside your browser tab.</small></div></article><article><span><AppIcon name="magic" /></span><div><strong>Built for this task</strong><small>No generic settings or confusing extra controls.</small></div></article><article><span><AppIcon name="fileCheck" /></span><div><strong>Result you can use</strong><small>Preview, copy, open, or download in one clear step.</small></div></article></section>
    </div>
  );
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

function StructuredWorkspace({ tool, state, values, updateValue, result, copied, copyResult }: { tool: ToolDefinition; state: WorkspaceState; values: Values; updateValue: (name: string, value: string | number | boolean) => void; result: ProcessResult | null; copied: boolean; copyResult: () => void }) {
  const operation = tool.operation;
  const isText = tool.mode === "text";
  return (
    <div className={isText ? "structured-workspace text-workspace" : "structured-workspace"}>
      <div className="structured-input-panel">
        <div className="panel-heading"><span><b className="panel-step-number">1</b><AppIcon name="settings" /> {isText ? "Input" : tool.mode === "url" ? "Web address" : "Details"}</span><span className="status-chip">Ready</span></div>
        {isText ? <textarea value={String(values.input ?? "")} onChange={(event) => updateValue("input", event.target.value)} aria-label={`${tool.title} input`} spellCheck={false} /> : null}
        {tool.mode === "url" ? <label className="large-field"><span>{operation === "youtube-thumbnail" ? "YouTube video URL" : "Webpage URL"}</span><input type="url" value={String(values.input ?? "")} onChange={(event) => updateValue("input", event.target.value)} /></label> : null}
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
          {state === "processing" ? <div className="processing-state"><span className="processing-orb"><AppIcon name="magic" size={34} /></span><h2>Creating your result…</h2><p>The tool is checking your input and preparing a useful output.</p><div className="processing-bar"><span /></div></div> : result ? <div className="structured-result"><span className="result-check"><AppIcon name="check" /></span><h2>{result.message}</h2>{result.previewUrl && operation === "qr" ? <img className="result-image" src={result.previewUrl} alt="Generated QR code" /> : null}{result.previewUrl && operation === "youtube-thumbnail" ? <img className="thumbnail-result" src={result.previewUrl} alt="YouTube thumbnail" /> : null}{result.text ? <pre>{result.text}</pre> : null}<div className="result-details">{result.details?.map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div></div> : <div className="empty-result"><div className="empty-result-visual"><span><AppIcon name={getToolIcon(tool)} size={42} /></span><i><AppIcon name="magic" size={19} /></i><b><AppIcon name="fileCheck" size={18} /></b></div><span className="eyebrow">Live preview</span><h2>Your result will appear here</h2><p>Review your input, then run the tool to see the finished result.</p></div>}
        </MotionState>
      </div>
    </div>
  );
}
