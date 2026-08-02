/* Local Blob URLs are intentionally rendered with native media elements. */
/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ToolExperienceDefinition } from "./registry";
import { AppIcon } from "../components/AppIcon";
import { loadPdfDocument, renderPdfPage } from "../lib/pdfRuntime";
import {
  PDF_PREVIEW_EXPERIENCE_KINDS,
  PdfPreviewExperience,
} from "./PdfPreviewExperience";

export type BenchmarkExperienceProps = {
  experience: ToolExperienceDefinition;
  files: File[];
  previewUrl: string;
  quality: number;
  setQuality: (value: number) => void;
  audioBitrate: number;
  setAudioBitrate: (value: number) => void;
  trimStart: number;
  setTrimStart: (value: number) => void;
  trimSeconds: number;
  setTrimSeconds: (value: number) => void;
  speed: number;
  setSpeed: (value: number) => void;
  volume: number;
  setVolume: (value: number) => void;
  note: string;
  setNote: (value: string) => void;
  annotationColor: string;
  setAnnotationColor: (value: string) => void;
  annotationKind: string;
  setAnnotationKind: (value: string) => void;
  annotationX: number;
  setAnnotationX: (value: number) => void;
  annotationY: number;
  setAnnotationY: (value: number) => void;
  experienceValues: Record<string, string | number | boolean>;
  updateExperienceValue: (
    name: string,
    value: string | number | boolean,
  ) => void;
};

const qualityPresets = [
  { value: 84, label: "Balanced", help: "Best everyday choice" },
  { value: 64, label: "Compact", help: "Email and sharing" },
  { value: 42, label: "Tiny", help: "Maximum savings" },
];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function rgbHex(red: number, green: number, blue: number) {
  return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function rgbHsl(red: number, green: number, blue: number) {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  if (max === min) return `hsl(0 0% ${Math.round(lightness * 100)}%)`;
  const delta = max - min;
  const saturation =
    lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  const hue =
    max === r
      ? (g - b) / delta + (g < b ? 6 : 0)
      : max === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4;
  return `hsl(${Math.round(hue * 60)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%)`;
}

function timeLabel(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const remainder = safe - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${remainder.toFixed(2).padStart(5, "0")}`;
}

function useFileUrls(files: File[]) {
  const urls = useMemo(
    () => files.map((file) => URL.createObjectURL(file)),
    [files],
  );
  useEffect(
    () => () => urls.forEach((url) => URL.revokeObjectURL(url)),
    [urls],
  );
  return urls;
}

function useFileText(file?: File) {
  const [text, setText] = useState("");
  useEffect(() => {
    let cancelled = false;
    if (!file || /\.xlsx?$/i.test(file.name)) {
      queueMicrotask(() => {
        if (!cancelled) setText("");
      });
      return () => {
        cancelled = true;
      };
    }
    void file
      .text()
      .then((value) => {
        if (!cancelled) setText(value);
      })
      .catch(() => {
        if (!cancelled) setText("");
      });
    return () => {
      cancelled = true;
    };
  }, [file]);
  return text;
}

type ArchivePreviewEntry = {
  name: string;
  size: number;
  directory: boolean;
  hidden: boolean;
  suspicious: boolean;
  type: string;
};

function useArchiveEntries(file?: File) {
  const [entries, setEntries] = useState<ArchivePreviewEntry[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!file || !/\.zip$/i.test(file.name)) {
      queueMicrotask(() => {
        if (!cancelled) setEntries([]);
      });
      return () => {
        cancelled = true;
      };
    }
    queueMicrotask(() => {
      if (!cancelled) setLoading(true);
    });
    void (async () => {
      const { default: JSZip } = await import("jszip");
      const archive = await JSZip.loadAsync(file);
      const mapped = await Promise.all(
        Object.values(archive.files).map(async (entry) => {
          const originalName =
            (entry as typeof entry & { unsafeOriginalName?: string })
              .unsafeOriginalName || entry.name;
          const normalized = originalName.replace(/\\/g, "/");
          const extension = entry.name.toLowerCase().match(/\.([a-z0-9]+)$/);
          return {
            name: entry.name,
            size: entry.dir ? 0 : (await entry.async("blob")).size,
            directory: entry.dir,
            hidden: normalized
              .split("/")
              .some((part) => part.startsWith(".")),
            suspicious:
              normalized.startsWith("/") ||
              /^[a-z]:\//i.test(normalized) ||
              normalized.split("/").includes(".."),
            type: entry.dir ? "folder" : extension?.[1] || "other",
          } satisfies ArchivePreviewEntry;
        }),
      );
      if (!cancelled) setEntries(mapped);
    })()
      .catch(() => {
        if (!cancelled) setEntries([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);
  return { entries, loading };
}

function usePdfPagePreview(file?: File) {
  const [preview, setPreview] = useState({ url: "", pages: 0, error: "" });
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    void (async () => {
      if (!file) return;
      const document = await loadPdfDocument(file);
      const rendered = await renderPdfPage(document, 1, {
        scale: 1.15,
        format: "image/jpeg",
        quality: 0.82,
      });
      if (!cancelled)
        setPreview({
          url: (objectUrl = URL.createObjectURL(rendered.blob)),
          pages: document.numPages,
          error: "",
        });
    })().catch(() => {
      if (!cancelled)
        setPreview({
          url: "",
          pages: 0,
          error: "Preview unavailable - processing can still continue.",
        });
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);
  return preview;
}

function ChoiceButton({
  selected,
  icon,
  title,
  help,
  onClick,
}: {
  selected: boolean;
  icon: string;
  title: string;
  help: string;
  onClick: () => void;
}) {
  return (
    <button
      className={selected ? "benchmark-choice selected" : "benchmark-choice"}
      type="button"
      aria-pressed={selected}
      onClick={onClick}
    >
      <AppIcon name={icon} />
      <span>
        <strong>{title}</strong>
        <small>{help}</small>
      </span>
      {selected ? <AppIcon name="check" /> : null}
    </button>
  );
}

function SignatureAssetInput({
  mode,
  value,
  onChange,
}: {
  mode: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const drawAt = (clientX: number, clientY: number, start: boolean) => {
    const canvas = canvasRef.current;
    const bounds = canvas?.getBoundingClientRect();
    const context = canvas?.getContext("2d");
    if (!canvas || !bounds || !context) return;
    const x = ((clientX - bounds.left) / bounds.width) * canvas.width;
    const y = ((clientY - bounds.top) / bounds.height) * canvas.height;
    context.strokeStyle = "#08142f";
    context.lineWidth = 7;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (start) {
      context.beginPath();
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
      context.stroke();
    }
  };
  if (mode === "draw")
    return (
      <div className="signature-draw-pad">
        <canvas
          ref={canvasRef}
          width="800"
          height="240"
          aria-label="Draw your signature"
          onPointerDown={(event) => {
            drawing.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            drawAt(event.clientX, event.clientY, true);
          }}
          onPointerMove={(event) => {
            if (drawing.current) drawAt(event.clientX, event.clientY, false);
          }}
          onPointerUp={(event) => {
            if (!drawing.current) return;
            drawAt(event.clientX, event.clientY, false);
            drawing.current = false;
            onChange(event.currentTarget.toDataURL("image/png"));
          }}
          onPointerCancel={() => {
            drawing.current = false;
          }}
        />
        <button
          type="button"
          onClick={() => {
            const canvas = canvasRef.current;
            canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
            onChange("");
          }}
        >
          Clear drawing
        </button>
      </div>
    );
  if (mode === "upload")
    return (
      <label className="benchmark-text-field signature-upload-field">
        <span>PNG or JPG signature image</span>
        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => onChange(String(reader.result ?? ""));
            reader.readAsDataURL(file);
          }}
        />
        {value.startsWith("data:image/") ? (
          <img src={value} alt="Uploaded signature preview" />
        ) : null}
      </label>
    );
  return null;
}

export function BenchmarkSettings(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  if (kind === "image-compressor")
    return (
      <div className="benchmark-settings image-compressor-controls">
        <span className="benchmark-section-label">Compression goal</span>
        <div className="benchmark-choice-grid">
          {qualityPresets.map((preset) => (
            <ChoiceButton
              key={preset.value}
              selected={props.quality === preset.value}
              icon="minimize-square-3-bold-duotone"
              title={preset.label}
              help={preset.help}
              onClick={() => props.setQuality(preset.value)}
            />
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>JPEG quality</strong>
            <em>{props.quality}%</em>
          </span>
          <input
            aria-label="JPEG compression quality"
            type="range"
            min="20"
            max="95"
            value={props.quality}
            onChange={(event) => props.setQuality(Number(event.target.value))}
          />
          <small>
            <i>Smaller file</i>
            <i>Sharper image</i>
          </small>
        </label>
        <div className="benchmark-locked-option">
          <AppIcon name="shield" />
          <span>
            <strong>Metadata removal</strong>
            <small>Re-encoding strips private EXIF fields automatically.</small>
          </span>
          <AppIcon name="check" />
        </div>
        <details className="benchmark-details">
          <summary>
            Output contract <AppIcon name="arrowDown" />
          </summary>
          <p>
            Exports a real JPEG using this quality value. The preview is encoded
            with the same browser Canvas path.
          </p>
        </details>
      </div>
    );

  if (kind === "pdf-annotator")
    return (
      <div className="benchmark-settings pdf-annotator-controls">
        <span className="benchmark-section-label">Annotation tool</span>
        <div className="annotation-tool-grid">
          {[
            ["note", "pen-new-square-bold-duotone", "Note"],
            ["highlight", "magic", "Highlight"],
            ["stamp", "fileCheck", "Stamp"],
          ].map(([value, icon, label]) => (
            <button
              type="button"
              key={value}
              className={props.annotationKind === value ? "selected" : ""}
              aria-pressed={props.annotationKind === value}
              onClick={() => props.setAnnotationKind(value)}
            >
              <AppIcon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <label className="benchmark-text-field">
          <span>Annotation text</span>
          <input
            value={props.note}
            maxLength={60}
            onChange={(event) => props.setNote(event.target.value)}
          />
        </label>
        <label className="benchmark-text-field">
          <span>Target page</span>
          <input
            type="number"
            min="1"
            value={Number(props.experienceValues.pdfTargetPage ?? 1)}
            onChange={(event) =>
              props.updateExperienceValue(
                "pdfTargetPage",
                Math.max(1, Number(event.target.value)),
              )
            }
          />
        </label>
        <fieldset className="annotation-colors">
          <legend>Color</legend>
          {["#0aa36c", "#ffb020", "#ff5364", "#6d4aff", "#1689e8"].map(
            (color) => (
              <button
                type="button"
                key={color}
                aria-label={`Use ${color}`}
                aria-pressed={props.annotationColor === color}
                className={props.annotationColor === color ? "selected" : ""}
                style={{ background: color }}
                onClick={() => props.setAnnotationColor(color)}
              />
            ),
          )}
        </fieldset>
        <div className="benchmark-help-card">
          <AppIcon name="slider" />
          <span>
            <strong>Place it precisely</strong>
            <small>
              Drag the annotation on the page. Its position and color are
              written into the exported PDF.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "video-compressor")
    return (
      <div className="benchmark-settings video-compressor-controls">
        <span className="benchmark-section-label">Compression goal</span>
        <div
          className="video-mode-switch"
          role="group"
          aria-label="Compression mode"
        >
          {[
            ["quality", "Quality profile"],
            ["target", "Target size"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.videoCompressionMode === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                props.experienceValues.videoCompressionMode === value
              }
              onClick={() =>
                props.updateExperienceValue("videoCompressionMode", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        {props.experienceValues.videoCompressionMode === "target" ? (
          <label className="benchmark-range target-size-range">
            <span>
              <b>Desired maximum</b>
              <strong>
                {Number(props.experienceValues.videoTargetSizeMb ?? 12)} MB
              </strong>
            </span>
            <input
              aria-label="Target video size"
              type="range"
              min="2"
              max="100"
              step="1"
              value={Number(props.experienceValues.videoTargetSizeMb ?? 12)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoTargetSizeMb",
                  Number(event.target.value),
                )
              }
            />
            <small>
              The recorder calculates a real bitrate from the video duration.
            </small>
          </label>
        ) : (
          <label className="benchmark-range">
            <span>
              <b>Video bitrate</b>
              <strong>
                {Number(props.experienceValues.videoBitrateKbps ?? 900)} kbps
              </strong>
            </span>
            <input
              aria-label="Video bitrate"
              type="range"
              min="350"
              max="5000"
              step="50"
              value={Number(props.experienceValues.videoBitrateKbps ?? 900)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoBitrateKbps",
                  Number(event.target.value),
                )
              }
            />
            <small>
              Lower bitrates save more space; the preview estimate updates
              instantly.
            </small>
          </label>
        )}
        <span className="benchmark-section-label">Output frame</span>
        <div className="video-resolution-grid">
          {[
            [0, "Original", "No upscale"],
            [1080, "1080p", "Large display"],
            [720, "720p", "Balanced"],
            [480, "480p", "Small share"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.videoHeight) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.videoHeight) === value
              }
              onClick={() =>
                props.updateExperienceValue("videoHeight", Number(value))
              }
            >
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
        <div className="video-advanced-row">
          <label>
            <span>Codec</span>
            <select
              value={String(props.experienceValues.videoCodec ?? "auto")}
              onChange={(event) =>
                props.updateExperienceValue("videoCodec", event.target.value)
              }
            >
              <option value="auto">Best available</option>
              <option value="vp9">VP9</option>
              <option value="vp8">VP8</option>
            </select>
          </label>
          <label>
            <span>Frame rate</span>
            <select
              value={Number(props.experienceValues.videoFps ?? 30)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoFps",
                  Number(event.target.value),
                )
              }
            >
              <option value="24">24 fps</option>
              <option value="30">30 fps</option>
              <option value="60">60 fps</option>
            </select>
          </label>
        </div>
        <label className="toggle-field video-audio-toggle">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.videoIncludeAudio)}
            onChange={(event) =>
              props.updateExperienceValue(
                "videoIncludeAudio",
                event.target.checked,
              )
            }
          />
          <span>
            <strong>Keep audio track</strong>
            <small>
              Includes browser-readable audio at a practical profile.
            </small>
          </span>
        </label>
        <div className="conversion-warning honest-video-note">
          <AppIcon name="warning" />
          <span>
            <strong>Real WebM export</strong>
            <small>
              The browser records a true WebM file and reports unsupported
              codecs honestly.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "video-converter")
    return (
      <div className="benchmark-settings video-converter-controls">
        <span className="benchmark-section-label">Conversion contract</span>
        <div className="converter-format-card">
          <span>
            <AppIcon name="video-frame-play-horizontal-bold-duotone" />
            <small>Source</small>
            <strong>Browser-readable video</strong>
          </span>
          <AppIcon name="arrowRight" />
          <span className="output">
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>WebM</strong>
          </span>
        </div>
        <span className="benchmark-section-label">Codec compatibility</span>
        <div className="codec-choice-grid">
          {[
            ["auto", "Automatic", "VP9 → VP8 fallback"],
            ["vp9", "VP9", "Smaller modern output"],
            ["vp8", "VP8", "Wider compatibility"],
          ].map(([value, label, help]) => (
            <ChoiceButton
              key={value}
              selected={props.experienceValues.videoCodec === value}
              icon={
                value === "auto" ? "magic" : "clapperboard-play-bold-duotone"
              }
              title={label}
              help={help}
              onClick={() => props.updateExperienceValue("videoCodec", value)}
            />
          ))}
        </div>
        <div className="video-advanced-row three">
          <label>
            <span>Resolution</span>
            <select
              value={Number(props.experienceValues.videoHeight ?? 720)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoHeight",
                  Number(event.target.value),
                )
              }
            >
              <option value="0">Original</option>
              <option value="1080">1080p maximum</option>
              <option value="720">720p maximum</option>
              <option value="480">480p maximum</option>
            </select>
          </label>
          <label>
            <span>Frame rate</span>
            <select
              value={Number(props.experienceValues.videoFps ?? 30)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoFps",
                  Number(event.target.value),
                )
              }
            >
              <option value="24">24 fps</option>
              <option value="30">30 fps</option>
              <option value="60">60 fps</option>
            </select>
          </label>
          <label>
            <span>Bitrate</span>
            <select
              value={Number(props.experienceValues.videoBitrateKbps ?? 2200)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoBitrateKbps",
                  Number(event.target.value),
                )
              }
            >
              <option value="900">Compact · 900 kbps</option>
              <option value="2200">Balanced · 2200 kbps</option>
              <option value="4500">High · 4500 kbps</option>
            </select>
          </label>
        </div>
        <label className="toggle-field video-audio-toggle">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.videoIncludeAudio)}
            onChange={(event) =>
              props.updateExperienceValue(
                "videoIncludeAudio",
                event.target.checked,
              )
            }
          />
          <span>
            <strong>Include audio</strong>
            <small>Turn off for a silent WebM conversion.</small>
          </span>
        </label>
        <label className="toggle-field video-audio-toggle">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.videoTrimEnabled)}
            onChange={(event) =>
              props.updateExperienceValue(
                "videoTrimEnabled",
                event.target.checked,
              )
            }
          />
          <span>
            <strong>Convert a selected range</strong>
            <small>
              Useful for testing compatibility before a long export.
            </small>
          </span>
        </label>
        {props.experienceValues.videoTrimEnabled ? (
          <div className="trim-time-inputs">
            <label>
              <span>Start</span>
              <input
                type="number"
                min="0"
                step=".1"
                value={props.trimStart}
                onChange={(event) =>
                  props.setTrimStart(Math.max(0, Number(event.target.value)))
                }
              />
              <small>seconds</small>
            </label>
            <label>
              <span>Duration</span>
              <input
                type="number"
                min=".5"
                step=".5"
                value={props.trimSeconds}
                onChange={(event) =>
                  props.setTrimSeconds(
                    Math.max(0.5, Number(event.target.value)),
                  )
                }
              />
              <small>seconds</small>
            </label>
          </div>
        ) : null}
      </div>
    );

  if (kind === "video-to-gif")
    return (
      <div className="benchmark-settings video-gif-controls">
        <span className="benchmark-section-label">Clip selection</span>
        <div className="trim-time-inputs">
          <label>
            <span>Start</span>
            <input
              aria-label="GIF start time"
              type="number"
              min="0"
              step=".1"
              value={props.trimStart}
              onChange={(event) =>
                props.setTrimStart(Math.max(0, Number(event.target.value)))
              }
            />
            <small>seconds</small>
          </label>
          <label>
            <span>Duration</span>
            <input
              aria-label="GIF duration"
              type="number"
              min=".5"
              max="8"
              step=".5"
              value={props.trimSeconds}
              onChange={(event) =>
                props.setTrimSeconds(clamp(Number(event.target.value), 0.5, 8))
              }
            />
            <small>seconds</small>
          </label>
        </div>
        <span className="benchmark-section-label">Animation rhythm</span>
        <div className="gif-profile-grid">
          {[
            [6, "Light", "Fewer frames"],
            [10, "Smooth", "Recommended"],
            [15, "Fluid", "Larger file"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.gifFps) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={Number(props.experienceValues.gifFps) === value}
              onClick={() =>
                props.updateExperienceValue("gifFps", Number(value))
              }
            >
              <span>{value} fps</span>
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
        <div className="video-advanced-row three">
          <label>
            <span>Width</span>
            <select
              value={Number(props.experienceValues.gifWidth ?? 480)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "gifWidth",
                  Number(event.target.value),
                )
              }
            >
              <option value="320">320 px</option>
              <option value="480">480 px</option>
              <option value="640">640 px</option>
            </select>
          </label>
          <label>
            <span>Palette</span>
            <select
              value={Number(props.experienceValues.gifColors ?? 128)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "gifColors",
                  Number(event.target.value),
                )
              }
            >
              <option value="64">64 colors</option>
              <option value="128">128 colors</option>
              <option value="256">256 colors</option>
            </select>
          </label>
          <label>
            <span>Loop</span>
            <select
              value={Number(props.experienceValues.gifLoop ?? 0)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "gifLoop",
                  Number(event.target.value),
                )
              }
            >
              <option value="0">Forever</option>
              <option value="1">Once</option>
              <option value="3">3 times</option>
            </select>
          </label>
        </div>
        <div className="benchmark-help-card gif-frame-budget">
          <AppIcon name="gallery-wide-bold-duotone" />
          <span>
            <strong>
              {Math.min(
                60,
                Math.round(
                  props.trimSeconds *
                    Number(props.experienceValues.gifFps ?? 10),
                ),
              )}{" "}
              frames planned
            </strong>
            <small>
              The browser samples real video frames and encodes an actual GIF,
              capped at 60 frames for responsive local processing.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "video-to-audio")
    return (
      <div className="benchmark-settings video-audio-controls">
        <span className="benchmark-section-label">Audio range</span>
        <div
          className="video-mode-switch"
          role="group"
          aria-label="Audio extraction range"
        >
          {[
            ["full", "Full track"],
            ["selection", "Selected range"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.mediaAudioRange === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.mediaAudioRange === value}
              onClick={() =>
                props.updateExperienceValue("mediaAudioRange", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        {props.experienceValues.mediaAudioRange === "selection" ? (
          <div className="trim-time-inputs">
            <label>
              <span>Start</span>
              <input
                aria-label="Audio extraction start"
                type="number"
                min="0"
                step=".1"
                value={props.trimStart}
                onChange={(event) =>
                  props.setTrimStart(Math.max(0, Number(event.target.value)))
                }
              />
              <small>seconds</small>
            </label>
            <label>
              <span>Duration</span>
              <input
                aria-label="Audio extraction duration"
                type="number"
                min=".5"
                step=".5"
                value={props.trimSeconds}
                onChange={(event) =>
                  props.setTrimSeconds(
                    Math.max(0.5, Number(event.target.value)),
                  )
                }
              />
              <small>seconds</small>
            </label>
          </div>
        ) : null}
        <span className="benchmark-section-label">PCM output quality</span>
        <div className="audio-rate-grid">
          {[
            [22050, "22.05 kHz", "Voice"],
            [44100, "44.1 kHz", "Music"],
            [48000, "48 kHz", "Video"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.audioSampleRate) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.audioSampleRate) === value
              }
              onClick={() =>
                props.updateExperienceValue("audioSampleRate", Number(value))
              }
            >
              <AppIcon name="music-notes-bold-duotone" />
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
        <div className="channel-choice-row">
          <span>Channels</span>
          {[
            [1, "Mono"],
            [2, "Stereo"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.audioChannels) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.audioChannels) === value
              }
              onClick={() =>
                props.updateExperienceValue("audioChannels", Number(value))
              }
            >
              <AppIcon
                name={
                  value === 1
                    ? "volume-loud-bold-duotone"
                    : "soundwave-bold-duotone"
                }
              />
              {label}
            </button>
          ))}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="fileCheck" />
          <span>
            <strong>True PCM WAV</strong>
            <small>
              16-bit uncompressed audio—no fake MP3 extension and no upload.
            </small>
          </span>
          <AppIcon name="check" />
        </div>
      </div>
    );

  if (kind === "mp4-audio-inspector")
    return (
      <div className="benchmark-settings mp4-audio-controls">
        <span className="benchmark-section-label">MP4 track inspector</span>
        <div className="track-inspector-card">
          <span>
            <AppIcon name="clapperboard-play-bold-duotone" />
            <small>Container</small>
            <strong>MP4 video</strong>
          </span>
          <AppIcon name="arrowRight" />
          <span className="selected">
            <AppIcon name="music-notes-bold-duotone" />
            <small>Readable audio</small>
            <strong>Browser default track</strong>
          </span>
        </div>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Track visibility is browser-limited</strong>
            <small>
              The default decodable MP4 audio track is extracted; unavailable
              alternate tracks are never guessed.
            </small>
          </span>
        </div>
        <span className="benchmark-section-label">Output track</span>
        <div className="audio-rate-grid">
          {[
            [22050, "22.05 kHz", "Voice"],
            [44100, "44.1 kHz", "Balanced"],
            [48000, "48 kHz", "Video"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.audioSampleRate) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.audioSampleRate) === value
              }
              onClick={() =>
                props.updateExperienceValue("audioSampleRate", Number(value))
              }
            >
              <AppIcon name="music-notes-bold-duotone" />
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
        <div className="channel-choice-row">
          <span>Channels</span>
          {[
            [1, "Mono"],
            [2, "Stereo"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.audioChannels) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.audioChannels) === value
              }
              onClick={() =>
                props.updateExperienceValue("audioChannels", Number(value))
              }
            >
              <AppIcon
                name={
                  value === 1
                    ? "volume-loud-bold-duotone"
                    : "soundwave-bold-duotone"
                }
              />
              {label}
            </button>
          ))}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="fileCheck" />
          <span>
            <strong>PCM WAV result</strong>
            <small>
              Correct .wav filename, MIME type, preview player, and download.
            </small>
          </span>
          <AppIcon name="check" />
        </div>
      </div>
    );

  if (kind === "mute-video")
    return (
      <div className="benchmark-settings mute-video-controls">
        <span className="benchmark-section-label">Mute coverage</span>
        <div
          className="video-mode-switch"
          role="group"
          aria-label="Video mute mode"
        >
          {[
            ["full", "Entire video"],
            ["range", "Selected range"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.videoMuteMode === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.videoMuteMode === value}
              onClick={() =>
                props.updateExperienceValue("videoMuteMode", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        {props.experienceValues.videoMuteMode === "range" ? (
          <>
            <div className="trim-time-inputs">
              <label>
                <span>Mute from</span>
                <input
                  aria-label="Mute start"
                  type="number"
                  min="0"
                  step=".1"
                  value={props.trimStart}
                  onChange={(event) =>
                    props.setTrimStart(Math.max(0, Number(event.target.value)))
                  }
                />
                <small>seconds</small>
              </label>
              <label>
                <span>Duration</span>
                <input
                  aria-label="Mute duration"
                  type="number"
                  min=".1"
                  step=".1"
                  value={props.trimSeconds}
                  onChange={(event) =>
                    props.setTrimSeconds(
                      Math.max(0.1, Number(event.target.value)),
                    )
                  }
                />
                <small>seconds</small>
              </label>
            </div>
            <label className="benchmark-range">
              <span>
                <b>Edge fades</b>
                <strong>
                  {Number(props.experienceValues.videoMuteFade ?? 0.15).toFixed(
                    2,
                  )}
                  s
                </strong>
              </span>
              <input
                aria-label="Mute edge fade"
                type="range"
                min="0"
                max="1"
                step=".05"
                value={Number(props.experienceValues.videoMuteFade ?? 0.15)}
                onChange={(event) =>
                  props.updateExperienceValue(
                    "videoMuteFade",
                    Number(event.target.value),
                  )
                }
              />
              <small>
                Smooths clicks where the muted region begins and ends.
              </small>
            </label>
          </>
        ) : (
          <div className="benchmark-locked-option">
            <AppIcon name="volume-cross-bold-duotone" />
            <span>
              <strong>Audio track removed</strong>
              <small>The exported WebM contains video only.</small>
            </span>
            <AppIcon name="check" />
          </div>
        )}
        <span className="benchmark-section-label">Video output</span>
        <div className="video-advanced-row">
          <label>
            <span>Resolution</span>
            <select
              value={Number(props.experienceValues.videoHeight ?? 720)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoHeight",
                  Number(event.target.value),
                )
              }
            >
              <option value="0">Original</option>
              <option value="1080">1080p maximum</option>
              <option value="720">720p maximum</option>
              <option value="480">480p maximum</option>
            </select>
          </label>
          <label>
            <span>Codec</span>
            <select
              value={String(props.experienceValues.videoCodec ?? "auto")}
              onChange={(event) =>
                props.updateExperienceValue("videoCodec", event.target.value)
              }
            >
              <option value="auto">Best available</option>
              <option value="vp9">VP9</option>
              <option value="vp8">VP8</option>
            </select>
          </label>
        </div>
      </div>
    );

  if (kind === "whatsapp-video-compressor")
    return (
      <div className="benchmark-settings whatsapp-video-controls">
        <span className="benchmark-section-label">Sharing target</span>
        <div className="whatsapp-target-grid">
          {[
            [8, "Quick send", "Short clips"],
            [16, "Chat ready", "Recommended"],
            [32, "High detail", "Longer clips"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.videoTargetSizeMb) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.videoTargetSizeMb) === value
              }
              onClick={() => {
                props.updateExperienceValue("videoTargetSizeMb", Number(value));
                props.updateExperienceValue("videoCompressionMode", "target");
              }}
            >
              <AppIcon name="chat-round-dots-bold-duotone" />
              <strong>{value} MB</strong>
              <span>{label}</span>
              <small>{help}</small>
            </button>
          ))}
        </div>
        <span className="benchmark-section-label">Mobile delivery profile</span>
        <div className="video-resolution-grid">
          {[
            [480, "480p", "Smallest"],
            [720, "720p", "Balanced"],
            [1080, "1080p", "Detail"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.videoHeight) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.videoHeight) === value
              }
              onClick={() =>
                props.updateExperienceValue("videoHeight", Number(value))
              }
            >
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
        <div className="video-advanced-row">
          <label>
            <span>Frame rate</span>
            <select
              value={Number(props.experienceValues.videoFps ?? 30)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "videoFps",
                  Number(event.target.value),
                )
              }
            >
              <option value="24">24 fps · compact</option>
              <option value="30">30 fps · smooth</option>
            </select>
          </label>
          <label>
            <span>Codec</span>
            <select
              value={String(props.experienceValues.videoCodec ?? "auto")}
              onChange={(event) =>
                props.updateExperienceValue("videoCodec", event.target.value)
              }
            >
              <option value="auto">Automatic</option>
              <option value="vp8">VP8 compatibility</option>
              <option value="vp9">VP9 efficiency</option>
            </select>
          </label>
        </div>
        <label className="toggle-field video-audio-toggle">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.videoIncludeAudio)}
            onChange={(event) =>
              props.updateExperienceValue(
                "videoIncludeAudio",
                event.target.checked,
              )
            }
          />
          <span>
            <strong>Keep audio</strong>
            <small>
              The target-size bitrate reserves room for the audio track.
            </small>
          </span>
        </label>
        <div className="conversion-warning honest-video-note">
          <AppIcon name="warning" />
          <span>
            <strong>Share-ready, not platform-uploaded</strong>
            <small>
              The result stays on this device as a real WebM file for you to
              send.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "video-speed-changer")
    return (
      <div className="benchmark-settings speed-video-controls">
        <span className="benchmark-section-label">Speed motion</span>
        <div className="video-mode-switch" role="group" aria-label="Speed mode">
          {[
            ["fixed", "Fixed speed"],
            ["ramp", "Speed ramp"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.videoSpeedMode === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.videoSpeedMode === value}
              onClick={() =>
                props.updateExperienceValue("videoSpeedMode", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        {props.experienceValues.videoSpeedMode === "ramp" ? (
          <div className="speed-ramp-inputs">
            <label>
              <span>Start</span>
              <input
                type="range"
                min=".25"
                max="3"
                step=".05"
                value={Number(props.experienceValues.videoSpeedStart ?? 0.75)}
                onChange={(event) =>
                  props.updateExperienceValue(
                    "videoSpeedStart",
                    Number(event.target.value),
                  )
                }
              />
              <strong>
                {Number(props.experienceValues.videoSpeedStart ?? 0.75).toFixed(
                  2,
                )}
                ×
              </strong>
            </label>
            <i>
              <b />
            </i>
            <label>
              <span>End</span>
              <input
                type="range"
                min=".25"
                max="3"
                step=".05"
                value={Number(props.experienceValues.videoSpeedEnd ?? 1.5)}
                onChange={(event) =>
                  props.updateExperienceValue(
                    "videoSpeedEnd",
                    Number(event.target.value),
                  )
                }
              />
              <strong>
                {Number(props.experienceValues.videoSpeedEnd ?? 1.5).toFixed(2)}
                ×
              </strong>
            </label>
          </div>
        ) : (
          <>
            <label className="benchmark-range">
              <span>
                <b>Playback speed</b>
                <strong>
                  {Number(
                    props.experienceValues.fixedVideoSpeed ?? 1.25,
                  ).toFixed(2)}
                  ×
                </strong>
              </span>
              <input
                aria-label="Fixed video speed"
                type="range"
                min=".25"
                max="3"
                step=".05"
                value={Number(props.experienceValues.fixedVideoSpeed ?? 1.25)}
                onChange={(event) =>
                  props.updateExperienceValue(
                    "fixedVideoSpeed",
                    Number(event.target.value),
                  )
                }
              />
              <small>Choose a preset below for exact fixed playback.</small>
            </label>
            <div className="trim-preset-grid speed-preset-grid">
              {[0.5, 1, 1.25, 1.5, 2, 3].map((value) => (
                <button
                  type="button"
                  key={value}
                  className={
                    Number(props.experienceValues.fixedVideoSpeed ?? 1.25) ===
                    value
                      ? "selected"
                      : ""
                  }
                  aria-pressed={
                    Number(props.experienceValues.fixedVideoSpeed ?? 1.25) ===
                    value
                  }
                  onClick={() =>
                    props.updateExperienceValue("fixedVideoSpeed", value)
                  }
                >
                  {value}×
                </button>
              ))}
            </div>
          </>
        )}
        <label className="toggle-field video-audio-toggle">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.videoPreservePitch)}
            onChange={(event) =>
              props.updateExperienceValue(
                "videoPreservePitch",
                event.target.checked,
              )
            }
          />
          <span>
            <strong>Preserve audio pitch</strong>
            <small>
              Uses the browser&apos;s native pitch-preservation control while
              playback speed changes.
            </small>
          </span>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="clock-circle-bold-duotone" />
          <span>
            <strong>Real duration preview</strong>
            <small>
              The timeline calculates fixed and ramped playback time before
              recording.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "video-thumbnail-generator")
    return (
      <div className="benchmark-settings thumbnail-video-controls">
        <span className="benchmark-section-label">Exact frame</span>
        <label className="benchmark-range">
          <span>
            <b>Capture time</b>
            <strong>
              {Number(props.experienceValues.thumbnailTime ?? 1).toFixed(2)}s
            </strong>
          </span>
          <input
            aria-label="Thumbnail capture time"
            type="range"
            min="0"
            max="600"
            step=".1"
            value={Number(props.experienceValues.thumbnailTime ?? 1)}
            onChange={(event) =>
              props.updateExperienceValue(
                "thumbnailTime",
                Number(event.target.value),
              )
            }
          />
          <small>
            The live filmstrip also provides duration-aware scrubbing.
          </small>
        </label>
        <span className="benchmark-section-label">Crop and size</span>
        <div className="thumbnail-aspect-grid">
          {[
            ["source", "Source", "Original frame"],
            ["16:9", "16:9", "Video cover"],
            ["1:1", "1:1", "Square"],
            ["9:16", "9:16", "Story"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.thumbnailAspect === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.thumbnailAspect === value}
              onClick={() =>
                props.updateExperienceValue("thumbnailAspect", value)
              }
            >
              <i
                style={{
                  aspectRatio:
                    value === "source" ? "16/10" : value.replace(":", "/"),
                }}
              />
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
        <div className="video-advanced-row">
          <label>
            <span>Output width</span>
            <select
              value={Number(props.experienceValues.thumbnailWidth ?? 1280)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "thumbnailWidth",
                  Number(event.target.value),
                )
              }
            >
              <option value="640">640 px</option>
              <option value="1280">1280 px</option>
              <option value="1920">1920 px</option>
            </select>
          </label>
          <label>
            <span>Overlay position</span>
            <select
              value={String(
                props.experienceValues.thumbnailOverlayPosition ?? "bottom",
              )}
              onChange={(event) =>
                props.updateExperienceValue(
                  "thumbnailOverlayPosition",
                  event.target.value,
                )
              }
            >
              <option value="bottom">Bottom</option>
              <option value="top">Top</option>
            </select>
          </label>
        </div>
        <label className="thumbnail-overlay-input">
          <span>Optional text overlay</span>
          <input
            value={String(props.experienceValues.thumbnailOverlay ?? "")}
            maxLength={70}
            placeholder="Add a short title"
            onChange={(event) =>
              props.updateExperienceValue(
                "thumbnailOverlay",
                event.target.value,
              )
            }
          />
        </label>
        <div className="benchmark-locked-option">
          <AppIcon name="gallery-wide-bold-duotone" />
          <span>
            <strong>PNG capture</strong>
            <small>
              The chosen frame, crop, size, and overlay are rendered into the
              downloaded image.
            </small>
          </span>
          <AppIcon name="check" />
        </div>
      </div>
    );

  if (kind === "video-metadata-inspector")
    return (
      <div className="benchmark-settings video-metadata-controls">
        <span className="benchmark-section-label">Inspection depth</span>
        <div
          className="video-mode-switch"
          role="group"
          aria-label="Metadata detail level"
        >
          {[
            ["standard", "Essential"],
            ["technical", "Technical"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.metadataDetail === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.metadataDetail === value}
              onClick={() =>
                props.updateExperienceValue("metadataDetail", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="metadata-inspection-list">
          <span>
            <AppIcon name="file-bold-duotone" />
            <b>Container and MIME</b>
            <em>Browser + filename</em>
          </span>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <b>Dimensions and duration</b>
            <em>Browser metadata</em>
          </span>
          <span>
            <AppIcon name="graph-up-bold-duotone" />
            <b>Approximate bitrate</b>
            <em>Size ÷ duration</em>
          </span>
          <span
            className={
              props.experienceValues.metadataDetail === "technical"
                ? "active"
                : ""
            }
          >
            <AppIcon name="code-file-bold-duotone" />
            <b>Codec and track hints</b>
            <em>Readable header scan</em>
          </span>
          <span
            className={
              props.experienceValues.metadataDetail === "technical"
                ? "active"
                : ""
            }
          >
            <AppIcon name="palette-bold-duotone" />
            <b>FPS, color and HDR</b>
            <em>Honest availability</em>
          </span>
        </div>
        <span className="benchmark-section-label">JSON privacy</span>
        <label className="toggle-field video-audio-toggle">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.metadataIncludeFileName)}
            onChange={(event) =>
              props.updateExperienceValue(
                "metadataIncludeFileName",
                event.target.checked,
              )
            }
          />
          <span>
            <strong>Include source filename</strong>
            <small>Turn off before sharing the JSON report.</small>
          </span>
        </label>
        <label className="toggle-field video-audio-toggle">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.metadataIncludeUnavailable)}
            onChange={(event) =>
              props.updateExperienceValue(
                "metadataIncludeUnavailable",
                event.target.checked,
              )
            }
          />
          <span>
            <strong>Include unavailable fields</strong>
            <small>
              Shows which values the browser cannot expose instead of guessing
              them.
            </small>
          </span>
        </label>
        <div className="benchmark-locked-option">
          <AppIcon name="fileCheck" />
          <span>
            <strong>Downloadable JSON report</strong>
            <small>
              Every displayed fact and availability note is included in the
              result.
            </small>
          </span>
          <AppIcon name="check" />
        </div>
      </div>
    );

  if (kind === "video-trimmer")
    return (
      <div className="benchmark-settings video-trimmer-controls">
        <span className="benchmark-section-label">Precision selection</span>
        <div className="trim-time-inputs">
          <label>
            <span>Start</span>
            <input
              aria-label="Trim start time"
              type="number"
              min="0"
              step="0.1"
              value={props.trimStart}
              onChange={(event) =>
                props.setTrimStart(Math.max(0, Number(event.target.value)))
              }
            />
            <small>seconds</small>
          </label>
          <label>
            <span>Duration</span>
            <input
              aria-label="Trim duration"
              type="number"
              min="0.5"
              max="120"
              step="0.1"
              value={props.trimSeconds}
              onChange={(event) =>
                props.setTrimSeconds(Math.max(0.5, Number(event.target.value)))
              }
            />
            <small>seconds</small>
          </label>
        </div>
        <div className="trim-preset-grid">
          {[5, 10, 15, 30].map((seconds) => (
            <button
              type="button"
              key={seconds}
              className={props.trimSeconds === seconds ? "selected" : ""}
              aria-pressed={props.trimSeconds === seconds}
              onClick={() => props.setTrimSeconds(seconds)}
            >
              {seconds}s
            </button>
          ))}
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="video-frame-play-horizontal-bold-duotone" />
          <span>
            <strong>Source resolution preserved</strong>
            <small>
              The selected range is recorded locally to a browser-compatible
              WebM file.
            </small>
          </span>
        </div>
        <details className="benchmark-details">
          <summary>
            Browser codec note <AppIcon name="arrowDown" />
          </summary>
          <p>
            If the browser cannot record this codec, the tool returns an honest
            compatibility error instead of a renamed file.
          </p>
        </details>
      </div>
    );

  if (kind === "jpg-to-png")
    return (
      <div className="benchmark-settings image-conversion-controls jpg-png-controls">
        <span className="benchmark-section-label">Transparency treatment</span>
        <div className="conversion-segmented">
          {[
            ["clean", "Clean edges"],
            ["soft", "Soft alpha"],
            ["exact", "Exact pixels"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.alphaMode === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.alphaMode === value}
              onClick={() => props.updateExperienceValue("alphaMode", value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="gallery-wide-bold-duotone" />
          <span>
            <strong>PNG with full color</strong>
            <small>
              The output uses lossless PNG encoding with an alpha-capable
              canvas.
            </small>
          </span>
          <AppIcon name="check" />
        </div>
        <div className="conversion-info-grid">
          <span>
            <small>Color depth</small>
            <strong>RGBA 8-bit</strong>
          </span>
          <span>
            <small>Palette</small>
            <strong>Automatic</strong>
          </span>
        </div>
        <details className="benchmark-details">
          <summary>
            Why PNG? <AppIcon name="arrowDown" />
          </summary>
          <p>
            PNG keeps crisp edges and supports transparent pixels. A JPG source
            itself has no alpha channel, so no transparency is invented.
          </p>
        </details>
      </div>
    );

  if (kind === "png-to-jpg")
    return (
      <div className="benchmark-settings image-conversion-controls png-jpg-controls">
        <span className="benchmark-section-label">Transparency background</span>
        <label className="background-color-control">
          <input
            type="color"
            aria-label="JPEG background color"
            value={String(props.experienceValues.backgroundColor ?? "#ffffff")}
            onChange={(event) =>
              props.updateExperienceValue("backgroundColor", event.target.value)
            }
          />
          <span>
            <strong>Matte color</strong>
            <small>
              {String(
                props.experienceValues.backgroundColor ?? "#ffffff",
              ).toUpperCase()}
            </small>
          </span>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>JPEG quality</strong>
            <em>{props.quality}%</em>
          </span>
          <input
            aria-label="JPEG output quality"
            type="range"
            min="20"
            max="100"
            value={props.quality}
            onChange={(event) => props.setQuality(Number(event.target.value))}
          />
          <small>
            <i>Smaller</i>
            <i>Sharper</i>
          </small>
        </label>
        <span className="benchmark-section-label">Chroma sampling</span>
        <div className="conversion-segmented">
          {["4:2:0", "4:2:2", "4:4:4"].map((value) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.chroma === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.chroma === value}
              onClick={() => props.updateExperienceValue("chroma", value)}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Transparent pixels need a matte</strong>
            <small>
              The selected color is written behind the PNG before JPEG export.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "image-to-webp")
    return (
      <div className="benchmark-settings image-conversion-controls webp-controls">
        <span className="benchmark-section-label">Encoding mode</span>
        <div className="benchmark-choice-grid">
          <ChoiceButton
            selected={props.experienceValues.codecMode !== "lossless"}
            icon="minimize-square-3-bold-duotone"
            title="Lossy WebP"
            help="Adjustable quality and smaller output"
            onClick={() => props.updateExperienceValue("codecMode", "lossy")}
          />
          <ChoiceButton
            selected={props.experienceValues.codecMode === "lossless"}
            icon="shield"
            title="Lossless WebP"
            help="Pixel-preserving preview profile"
            onClick={() => props.updateExperienceValue("codecMode", "lossless")}
          />
        </div>
        {props.experienceValues.codecMode !== "lossless" ? (
          <label className="benchmark-range">
            <span>
              <strong>Visual quality</strong>
              <em>{props.quality}%</em>
            </span>
            <input
              aria-label="WebP visual quality"
              type="range"
              min="20"
              max="100"
              value={props.quality}
              onChange={(event) => props.setQuality(Number(event.target.value))}
            />
            <small>
              <i>Compact</i>
              <i>Detailed</i>
            </small>
          </label>
        ) : null}
        <label className="benchmark-range">
          <span>
            <strong>Alpha quality</strong>
            <em>{Number(props.experienceValues.alphaQuality ?? 85)}%</em>
          </span>
          <input
            aria-label="WebP alpha quality"
            type="range"
            min="20"
            max="100"
            value={Number(props.experienceValues.alphaQuality ?? 85)}
            onChange={(event) =>
              props.updateExperienceValue(
                "alphaQuality",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Smaller alpha</i>
            <i>Cleaner edges</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Encoder effort</strong>
            <em>{Number(props.experienceValues.effort ?? 4)}/6</em>
          </span>
          <input
            aria-label="WebP encoder effort"
            type="range"
            min="0"
            max="6"
            value={Number(props.experienceValues.effort ?? 4)}
            onChange={(event) =>
              props.updateExperienceValue("effort", Number(event.target.value))
            }
          />
          <small>
            <i>Faster</i>
            <i>Smaller</i>
          </small>
        </label>
      </div>
    );

  if (kind === "heic-to-jpg")
    return (
      <div className="benchmark-settings image-conversion-controls heic-jpg-controls">
        <span className="benchmark-section-label">Orientation correction</span>
        <div className="conversion-segmented">
          {[
            ["auto", "Auto"],
            ["portrait", "Portrait"],
            ["landscape", "Landscape"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.orientation === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.orientation === value}
              onClick={() => props.updateExperienceValue("orientation", value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>JPEG quality</strong>
            <em>{props.quality}%</em>
          </span>
          <input
            aria-label="HEIC conversion quality"
            type="range"
            min="30"
            max="100"
            value={props.quality}
            onChange={(event) => props.setQuality(Number(event.target.value))}
          />
          <small>
            <i>Compact</i>
            <i>Photo quality</i>
          </small>
        </label>
        <label className="benchmark-select">
          <span>Color profile</span>
          <select
            value={String(props.experienceValues.colorProfile ?? "srgb")}
            onChange={(event) =>
              props.updateExperienceValue("colorProfile", event.target.value)
            }
          >
            <option value="srgb">Convert to sRGB</option>
            <option value="display-p3">Preserve Display P3</option>
            <option value="auto">Use source profile</option>
          </select>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="smartphone-2-bold-duotone" />
          <span>
            <strong>Compatibility-ready JPG</strong>
            <small>
              Orientation is normalized during browser decoding when the source
              exposes it.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "image-resizer")
    return (
      <div className="benchmark-settings resizer-controls">
        <span className="benchmark-section-label">Output dimensions</span>
        <div className="dimension-inputs">
          <label>
            <span>Width</span>
            <div>
              <input
                aria-label="Output width"
                type="number"
                min="1"
                max="8000"
                value={Number(props.experienceValues.targetWidth ?? 1600)}
                onChange={(event) => {
                  const value = clamp(Number(event.target.value), 1, 8000);
                  props.updateExperienceValue("targetWidth", value);
                  if (props.experienceValues.aspectLock)
                    props.updateExperienceValue(
                      "targetHeight",
                      Math.round(value * 0.75),
                    );
                }}
              />
              <small>px</small>
            </div>
          </label>
          <button
            type="button"
            aria-label="Lock aspect ratio"
            aria-pressed={Boolean(props.experienceValues.aspectLock)}
            className={props.experienceValues.aspectLock ? "selected" : ""}
            onClick={() =>
              props.updateExperienceValue(
                "aspectLock",
                !props.experienceValues.aspectLock,
              )
            }
          >
            <AppIcon
              name={props.experienceValues.aspectLock ? "link" : "close"}
            />
          </button>
          <label>
            <span>Height</span>
            <div>
              <input
                aria-label="Output height"
                type="number"
                min="1"
                max="8000"
                value={Number(props.experienceValues.targetHeight ?? 1200)}
                onChange={(event) => {
                  const value = clamp(Number(event.target.value), 1, 8000);
                  props.updateExperienceValue("targetHeight", value);
                  if (props.experienceValues.aspectLock)
                    props.updateExperienceValue(
                      "targetWidth",
                      Math.round((value * 4) / 3),
                    );
                }}
              />
              <small>px</small>
            </div>
          </label>
        </div>
        <div className="preset-chip-row">
          {[
            [1080, 1080, "Square"],
            [1200, 628, "Social"],
            [1920, 1080, "HD"],
          ].map(([width, height, label]) => (
            <button
              type="button"
              key={String(label)}
              onClick={() => {
                props.updateExperienceValue("targetWidth", Number(width));
                props.updateExperienceValue("targetHeight", Number(height));
              }}
            >
              {String(label)}
              <small>
                {width} × {height}
              </small>
            </button>
          ))}
        </div>
        <span className="benchmark-section-label">Resize behavior</span>
        <div className="conversion-segmented">
          {[
            ["fit", "Fit"],
            ["fill", "Fill"],
            ["stretch", "Stretch"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.resizeMode === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.resizeMode === value}
              onClick={() => props.updateExperienceValue("resizeMode", value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="benchmark-select">
          <span>Resampling</span>
          <select
            value={String(props.experienceValues.resample ?? "lanczos")}
            onChange={(event) =>
              props.updateExperienceValue("resample", event.target.value)
            }
          >
            <option value="lanczos">Lanczos · crisp photos</option>
            <option value="bicubic">Bicubic · smooth</option>
            <option value="nearest">Nearest · pixel art</option>
          </select>
        </label>
      </div>
    );

  if (kind === "photo-cropper")
    return (
      <div className="benchmark-settings cropper-controls">
        <span className="benchmark-section-label">Crop aspect</span>
        <div className="conversion-segmented crop-aspects">
          {["1:1", "4:5", "16:9", "3:2"].map((value) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.cropAspect === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.cropAspect === value}
              onClick={() => props.updateExperienceValue("cropAspect", value)}
            >
              {value}
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Straighten</strong>
            <em>{Number(props.experienceValues.straighten ?? 0)}°</em>
          </span>
          <input
            aria-label="Straighten angle"
            type="range"
            min="-15"
            max="15"
            step=".5"
            value={Number(props.experienceValues.straighten ?? 0)}
            onChange={(event) =>
              props.updateExperienceValue(
                "straighten",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>−15°</i>
            <i>+15°</i>
          </small>
        </label>
        <div className="benchmark-locked-option">
          <AppIcon name="slider" />
          <span>
            <strong>Safe-area guides</strong>
            <small>Show thirds and central alignment while positioning.</small>
          </span>
          <button
            type="button"
            className="mini-toggle"
            aria-pressed={Boolean(props.experienceValues.safeGuides)}
            onClick={() =>
              props.updateExperienceValue(
                "safeGuides",
                !props.experienceValues.safeGuides,
              )
            }
          >
            <i />
          </button>
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="magic" />
          <span>
            <strong>Drag directly on the photo</strong>
            <small>
              The crop focal point and aspect are used by the exported image.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "image-to-pdf")
    return (
      <div className="benchmark-settings image-pdf-controls">
        <span className="benchmark-section-label">Page setup</span>
        <label className="benchmark-select">
          <span>Paper size</span>
          <select
            value={String(props.experienceValues.pageSize ?? "A4")}
            onChange={(event) =>
              props.updateExperienceValue("pageSize", event.target.value)
            }
          >
            <option value="A4">A4 · 210 × 297 mm</option>
            <option value="Letter">US Letter · 8.5 × 11 in</option>
          </select>
        </label>
        <div className="conversion-segmented">
          {[
            ["auto", "Auto"],
            ["portrait", "Portrait"],
            ["landscape", "Landscape"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pageOrientation === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.pageOrientation === value}
              onClick={() =>
                props.updateExperienceValue("pageOrientation", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Page margin</strong>
            <em>{Number(props.experienceValues.margin ?? 24)} pt</em>
          </span>
          <input
            aria-label="PDF page margin"
            type="range"
            min="0"
            max="72"
            value={Number(props.experienceValues.margin ?? 24)}
            onChange={(event) =>
              props.updateExperienceValue("margin", Number(event.target.value))
            }
          />
          <small>
            <i>Edge to edge</i>
            <i>Wide margin</i>
          </small>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="documents-bold-duotone" />
          <span>
            <strong>
              {props.files.length} PDF page{props.files.length === 1 ? "" : "s"}
            </strong>
            <small>Reorder the image cards in the live page organizer.</small>
          </span>
        </div>
      </div>
    );

  if (kind === "gif-maker")
    return (
      <div className="benchmark-settings gif-controls">
        <span className="benchmark-section-label">Animation timing</span>
        <label className="benchmark-range">
          <span>
            <strong>Frame duration</strong>
            <em>{Number(props.experienceValues.gifFrameDuration ?? 450)} ms</em>
          </span>
          <input
            aria-label="GIF frame duration"
            type="range"
            min="80"
            max="2000"
            step="10"
            value={Number(props.experienceValues.gifFrameDuration ?? 450)}
            onChange={(event) =>
              props.updateExperienceValue(
                "gifFrameDuration",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Fast</i>
            <i>Slow</i>
          </small>
        </label>
        <span className="benchmark-section-label">Loop playback</span>
        <div className="conversion-segmented">
          {[
            [0, "Forever"],
            [1, "Once"],
            [3, "3 times"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={String(value)}
              className={
                Number(props.experienceValues.gifLoop) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={Number(props.experienceValues.gifLoop) === value}
              onClick={() =>
                props.updateExperienceValue("gifLoop", Number(value))
              }
            >
              {String(label)}
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Output width</strong>
            <em>{Number(props.experienceValues.gifWidth ?? 480)} px</em>
          </span>
          <input
            aria-label="GIF output width"
            type="range"
            min="240"
            max="720"
            step="40"
            value={Number(props.experienceValues.gifWidth ?? 480)}
            onChange={(event) =>
              props.updateExperienceValue(
                "gifWidth",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Compact</i>
            <i>Large</i>
          </small>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="restart" />
          <span>
            <strong>
              {props.files.length} real source frame
              {props.files.length === 1 ? "" : "s"}
            </strong>
            <small>
              Order, duration, loop count, and width are written to the GIF.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "image-ocr")
    return (
      <div className="benchmark-settings ocr-controls">
        <span className="benchmark-section-label">Recognition setup</span>
        <label className="benchmark-select">
          <span>Document language</span>
          <select
            value={String(props.experienceValues.ocrLanguage ?? "eng")}
            onChange={(event) =>
              props.updateExperienceValue("ocrLanguage", event.target.value)
            }
          >
            <option value="eng">English · offline OCR</option>
          </select>
        </label>
        <span className="benchmark-section-label">Reading layout</span>
        <div className="conversion-segmented">
          {[
            ["blocks", "Text blocks"],
            ["lines", "Line by line"],
            ["sparse", "Sparse labels"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.ocrLayout === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.ocrLayout === value}
              onClick={() => props.updateExperienceValue("ocrLayout", value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Review threshold</strong>
            <em>{Number(props.experienceValues.ocrConfidence ?? 65)}%</em>
          </span>
          <input
            aria-label="OCR confidence review threshold"
            type="range"
            min="30"
            max="95"
            value={Number(props.experienceValues.ocrConfidence ?? 65)}
            onChange={(event) =>
              props.updateExperienceValue(
                "ocrConfidence",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Show more</i>
            <i>High confidence</i>
          </small>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="shield" />
          <span>
            <strong>Local OCR worker</strong>
            <small>
              The image stays in this browser while English text is recognized.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "metadata-cleaner")
    return (
      <div className="benchmark-settings metadata-controls">
        <span className="benchmark-section-label">
          Private fields to remove
        </span>
        {[
          ["removeGps", "Location and GPS", "Coordinates and place data"],
          [
            "removeCamera",
            "Camera and lens",
            "Device, lens and exposure fields",
          ],
          ["removeDate", "Creation timestamps", "Capture and edit dates"],
        ].map(([key, title, help]) => (
          <div className="benchmark-locked-option" key={key}>
            <AppIcon
              name={
                key === "removeGps"
                  ? "map-point-bold-duotone"
                  : key === "removeCamera"
                    ? "camera-bold-duotone"
                    : "calendar-bold-duotone"
              }
            />
            <span>
              <strong>{title}</strong>
              <small>{help}</small>
            </span>
            <button
              type="button"
              className="mini-toggle"
              aria-pressed={Boolean(props.experienceValues[key])}
              onClick={() =>
                props.updateExperienceValue(key, !props.experienceValues[key])
              }
            >
              <i />
            </button>
          </div>
        ))}
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Privacy-safe re-encoding</strong>
            <small>
              The current browser processor removes all embedded metadata
              together; individual switches are a review checklist.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "watermark-editor")
    return (
      <div className="benchmark-settings watermark-controls">
        <span className="benchmark-section-label">Watermark content</span>
        <label className="benchmark-text-field">
          <span>Text watermark</span>
          <input
            value={props.note}
            maxLength={50}
            onChange={(event) => props.setNote(event.target.value)}
          />
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Opacity</strong>
            <em>{Number(props.experienceValues.watermarkOpacity ?? 62)}%</em>
          </span>
          <input
            aria-label="Watermark opacity"
            type="range"
            min="5"
            max="100"
            value={Number(props.experienceValues.watermarkOpacity ?? 62)}
            onChange={(event) =>
              props.updateExperienceValue(
                "watermarkOpacity",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Subtle</i>
            <i>Solid</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Scale</strong>
            <em>{Number(props.experienceValues.watermarkScale ?? 7)}%</em>
          </span>
          <input
            aria-label="Watermark scale"
            type="range"
            min="3"
            max="16"
            value={Number(props.experienceValues.watermarkScale ?? 7)}
            onChange={(event) =>
              props.updateExperienceValue(
                "watermarkScale",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Small</i>
            <i>Large</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Rotation</strong>
            <em>{Number(props.experienceValues.watermarkRotation ?? -12)}°</em>
          </span>
          <input
            aria-label="Watermark rotation"
            type="range"
            min="-45"
            max="45"
            value={Number(props.experienceValues.watermarkRotation ?? -12)}
            onChange={(event) =>
              props.updateExperienceValue(
                "watermarkRotation",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>−45°</i>
            <i>+45°</i>
          </small>
        </label>
        <div className="benchmark-locked-option">
          <AppIcon name="restart" />
          <span>
            <strong>Tile across image</strong>
            <small>Repeat the mark over the full canvas.</small>
          </span>
          <button
            type="button"
            className="mini-toggle"
            aria-pressed={Boolean(props.experienceValues.watermarkTiling)}
            onClick={() =>
              props.updateExperienceValue(
                "watermarkTiling",
                !props.experienceValues.watermarkTiling,
              )
            }
          >
            <i />
          </button>
        </div>
      </div>
    );

  if (kind === "photo-collage")
    return (
      <div className="benchmark-settings collage-controls">
        <span className="benchmark-section-label">Collage layout</span>
        <div className="collage-layout-choices">
          {[
            ["grid", "widget-5-bold-duotone", "Balanced grid"],
            ["hero", "gallery-wide-bold-duotone", "Hero + stack"],
            ["strip", "slider", "Film strip"],
          ].map(([value, icon, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.collageLayout === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.collageLayout === value}
              onClick={() =>
                props.updateExperienceValue("collageLayout", value)
              }
            >
              <AppIcon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Spacing</strong>
            <em>{Number(props.experienceValues.collageSpacing ?? 18)} px</em>
          </span>
          <input
            aria-label="Collage spacing"
            type="range"
            min="0"
            max="64"
            value={Number(props.experienceValues.collageSpacing ?? 18)}
            onChange={(event) =>
              props.updateExperienceValue(
                "collageSpacing",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Tight</i>
            <i>Airy</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Corner radius</strong>
            <em>{Number(props.experienceValues.collageRadius ?? 22)} px</em>
          </span>
          <input
            aria-label="Collage corner radius"
            type="range"
            min="0"
            max="80"
            value={Number(props.experienceValues.collageRadius ?? 22)}
            onChange={(event) =>
              props.updateExperienceValue(
                "collageRadius",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Square</i>
            <i>Rounded</i>
          </small>
        </label>
        <label className="background-color-control">
          <input
            type="color"
            aria-label="Collage background color"
            value={String(props.experienceValues.backgroundColor ?? "#ffffff")}
            onChange={(event) =>
              props.updateExperienceValue("backgroundColor", event.target.value)
            }
          />
          <span>
            <strong>Canvas background</strong>
            <small>
              {String(
                props.experienceValues.backgroundColor ?? "#ffffff",
              ).toUpperCase()}
            </small>
          </span>
        </label>
      </div>
    );

  if (kind === "passport-photo")
    return (
      <div className="benchmark-settings passport-controls">
        <span className="benchmark-section-label">Photo standard</span>
        <label className="benchmark-select">
          <span>Country preset</span>
          <select
            value={String(props.experienceValues.passportCountry ?? "US")}
            onChange={(event) =>
              props.updateExperienceValue("passportCountry", event.target.value)
            }
          >
            <option value="US">United States · 2 × 2 in</option>
            <option value="EU">European Union · 35 × 45 mm</option>
            <option value="UK">United Kingdom · 35 × 45 mm</option>
            <option value="IN">India · 2 × 2 in</option>
          </select>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Face size</strong>
            <em>{Number(props.experienceValues.passportZoom ?? 112)}%</em>
          </span>
          <input
            aria-label="Passport photo face size"
            type="range"
            min="100"
            max="145"
            value={Number(props.experienceValues.passportZoom ?? 112)}
            onChange={(event) =>
              props.updateExperienceValue(
                "passportZoom",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>More space</i>
            <i>Closer</i>
          </small>
        </label>
        <label className="background-color-control">
          <input
            type="color"
            aria-label="Passport photo background"
            value={String(props.experienceValues.backgroundColor ?? "#ffffff")}
            onChange={(event) =>
              props.updateExperienceValue("backgroundColor", event.target.value)
            }
          />
          <span>
            <strong>Background reference</strong>
            <small>
              {String(
                props.experienceValues.backgroundColor ?? "#ffffff",
              ).toUpperCase()}
            </small>
          </span>
        </label>
        <div className="benchmark-locked-option">
          <AppIcon name="documents-bold-duotone" />
          <span>
            <strong>Printable 3 × 2 sheet</strong>
            <small>Export six aligned photo copies on one image.</small>
          </span>
          <button
            type="button"
            className="mini-toggle"
            aria-pressed={Boolean(props.experienceValues.passportSheet)}
            onClick={() =>
              props.updateExperienceValue(
                "passportSheet",
                !props.experienceValues.passportSheet,
              )
            }
          >
            <i />
          </button>
        </div>
      </div>
    );

  if (kind === "favicon-generator")
    return (
      <div className="benchmark-settings favicon-controls">
        <span className="benchmark-section-label">Icon crop</span>
        <div className="conversion-segmented">
          {[
            ["rounded", "Rounded"],
            ["circle", "Circle"],
            ["square", "Square"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.faviconShape === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.faviconShape === value}
              onClick={() => props.updateExperienceValue("faviconShape", value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Safe padding</strong>
            <em>{Number(props.experienceValues.faviconPadding ?? 14)}%</em>
          </span>
          <input
            aria-label="Favicon safe padding"
            type="range"
            min="0"
            max="40"
            value={Number(props.experienceValues.faviconPadding ?? 14)}
            onChange={(event) =>
              props.updateExperienceValue(
                "faviconPadding",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Full bleed</i>
            <i>More space</i>
          </small>
        </label>
        <span className="benchmark-section-label">Canvas</span>
        <div className="conversion-segmented">
          <button
            type="button"
            className={
              props.experienceValues.faviconBackground === "color"
                ? "selected"
                : ""
            }
            aria-pressed={props.experienceValues.faviconBackground === "color"}
            onClick={() =>
              props.updateExperienceValue("faviconBackground", "color")
            }
          >
            Solid color
          </button>
          <button
            type="button"
            className={
              props.experienceValues.faviconBackground === "transparent"
                ? "selected"
                : ""
            }
            aria-pressed={
              props.experienceValues.faviconBackground === "transparent"
            }
            onClick={() =>
              props.updateExperienceValue("faviconBackground", "transparent")
            }
          >
            Transparent
          </button>
        </div>
        {props.experienceValues.faviconBackground === "color" ? (
          <label className="background-color-control">
            <input
              type="color"
              aria-label="Favicon background color"
              value={String(
                props.experienceValues.backgroundColor ?? "#ffffff",
              )}
              onChange={(event) =>
                props.updateExperienceValue(
                  "backgroundColor",
                  event.target.value,
                )
              }
            />
            <span>
              <strong>Icon background</strong>
              <small>
                {String(
                  props.experienceValues.backgroundColor ?? "#ffffff",
                ).toUpperCase()}
              </small>
            </span>
          </label>
        ) : null}
      </div>
    );

  if (kind === "social-resizer")
    return (
      <div className="benchmark-settings social-resizer-controls">
        <span className="benchmark-section-label">Platform artboard</span>
        <div className="social-preset-list">
          {[
            [
              "instagram",
              "widget-5-bold-duotone",
              "Square post",
              "1080 × 1080",
            ],
            [
              "story",
              "smartphone-2-bold-duotone",
              "Vertical story",
              "1080 × 1920",
            ],
            [
              "linkedin",
              "gallery-wide-bold-duotone",
              "Feed banner",
              "1200 × 627",
            ],
            [
              "x",
              "video-frame-play-horizontal-bold-duotone",
              "Wide post",
              "1600 × 900",
            ],
          ].map(([value, icon, label, dimensions]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.socialPreset === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.socialPreset === value}
              onClick={() => props.updateExperienceValue("socialPreset", value)}
            >
              <AppIcon name={icon} />
              <span>
                <strong>{label}</strong>
                <small>{dimensions}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="map-point-bold-duotone" />
          <span>
            <strong>Drag the focal point</strong>
            <small>Every artboard keeps the selected subject in frame.</small>
          </span>
        </div>
      </div>
    );

  if (kind === "image-rotator")
    return (
      <div className="benchmark-settings rotator-controls">
        <span className="benchmark-section-label">Rotation angle</span>
        <div className="rotation-presets">
          {[-90, 0, 90, 180].map((value) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.rotateAngle) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.rotateAngle) === value
              }
              onClick={() => props.updateExperienceValue("rotateAngle", value)}
            >
              {value}°
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Fine angle</strong>
            <em>{Number(props.experienceValues.rotateAngle ?? 90)}°</em>
          </span>
          <input
            aria-label="Image rotation angle"
            type="range"
            min="-180"
            max="180"
            value={Number(props.experienceValues.rotateAngle ?? 90)}
            onChange={(event) =>
              props.updateExperienceValue(
                "rotateAngle",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>−180°</i>
            <i>+180°</i>
          </small>
        </label>
        <div className="benchmark-locked-option">
          <AppIcon name="maximize-square-3-bold-duotone" />
          <span>
            <strong>Expand canvas</strong>
            <small>Preserve the complete rotated image without cropping.</small>
          </span>
          <button
            type="button"
            className="mini-toggle"
            aria-pressed={Boolean(props.experienceValues.rotateExpand)}
            onClick={() =>
              props.updateExperienceValue(
                "rotateExpand",
                !props.experienceValues.rotateExpand,
              )
            }
          >
            <i />
          </button>
        </div>
        <label className="background-color-control">
          <input
            type="color"
            aria-label="Rotation canvas background"
            value={String(props.experienceValues.backgroundColor ?? "#ffffff")}
            onChange={(event) =>
              props.updateExperienceValue("backgroundColor", event.target.value)
            }
          />
          <span>
            <strong>Exposed corners</strong>
            <small>
              {String(
                props.experienceValues.backgroundColor ?? "#ffffff",
              ).toUpperCase()}
            </small>
          </span>
        </label>
      </div>
    );

  if (kind === "image-flipper")
    return (
      <div className="benchmark-settings flipper-controls">
        <span className="benchmark-section-label">Mirror direction</span>
        <div className="flip-mode-grid">
          {[
            [
              "horizontal",
              "transfer-horizontal-bold-duotone",
              "Horizontal",
              "Mirror left to right",
            ],
            [
              "vertical",
              "transfer-vertical-bold-duotone",
              "Vertical",
              "Mirror top to bottom",
            ],
            ["both", "restart", "Both axes", "Rotate-like reflection"],
          ].map(([value, icon, label, help]) => (
            <ChoiceButton
              key={value}
              selected={props.experienceValues.flipMode === value}
              icon={icon}
              title={label}
              help={help}
              onClick={() => props.updateExperienceValue("flipMode", value)}
            />
          ))}
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="slider" />
          <span>
            <strong>Split comparison</strong>
            <small>
              Move the divider over the original and mirrored image.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "blur-editor")
    return (
      <div className="benchmark-settings blur-controls">
        <span className="benchmark-section-label">Blur coverage</span>
        <div className="conversion-segmented">
          <button
            type="button"
            className={
              props.experienceValues.effectRegion === "full" ? "selected" : ""
            }
            aria-pressed={props.experienceValues.effectRegion === "full"}
            onClick={() => props.updateExperienceValue("effectRegion", "full")}
          >
            Full image
          </button>
          <button
            type="button"
            className={
              props.experienceValues.effectRegion === "center" ? "selected" : ""
            }
            aria-pressed={props.experienceValues.effectRegion === "center"}
            onClick={() =>
              props.updateExperienceValue("effectRegion", "center")
            }
          >
            Privacy region
          </button>
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Blur radius</strong>
            <em>{Number(props.experienceValues.blurRadius ?? 12)} px</em>
          </span>
          <input
            aria-label="Image blur radius"
            type="range"
            min="1"
            max="40"
            value={Number(props.experienceValues.blurRadius ?? 12)}
            onChange={(event) =>
              props.updateExperienceValue(
                "blurRadius",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Soft focus</i>
            <i>Anonymous</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Mask feather</strong>
            <em>{Number(props.experienceValues.blurFeather ?? 18)} px</em>
          </span>
          <input
            aria-label="Blur mask feather"
            type="range"
            min="0"
            max="60"
            value={Number(props.experienceValues.blurFeather ?? 18)}
            onChange={(event) =>
              props.updateExperienceValue(
                "blurFeather",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Hard edge</i>
            <i>Soft edge</i>
          </small>
        </label>
      </div>
    );

  if (kind === "pixelate-editor")
    return (
      <div className="benchmark-settings pixelate-controls">
        <span className="benchmark-section-label">Pixel privacy area</span>
        <div className="conversion-segmented">
          <button
            type="button"
            className={
              props.experienceValues.effectRegion === "full" ? "selected" : ""
            }
            aria-pressed={props.experienceValues.effectRegion === "full"}
            onClick={() => props.updateExperienceValue("effectRegion", "full")}
          >
            Whole image
          </button>
          <button
            type="button"
            className={
              props.experienceValues.effectRegion === "center" ? "selected" : ""
            }
            aria-pressed={props.experienceValues.effectRegion === "center"}
            onClick={() =>
              props.updateExperienceValue("effectRegion", "center")
            }
          >
            Selected zone
          </button>
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Pixel block size</strong>
            <em>{Number(props.experienceValues.pixelBlock ?? 28)} px</em>
          </span>
          <input
            aria-label="Pixelation block size"
            type="range"
            min="4"
            max="80"
            value={Number(props.experienceValues.pixelBlock ?? 28)}
            onChange={(event) =>
              props.updateExperienceValue(
                "pixelBlock",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Detailed</i>
            <i>Maximum privacy</i>
          </small>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="shield" />
          <span>
            <strong>Clear privacy preview</strong>
            <small>
              The exported canvas uses this exact block size and coverage mode.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "grayscale-editor")
    return (
      <div className="benchmark-settings grayscale-controls">
        <span className="benchmark-section-label">Monochrome treatment</span>
        <label className="benchmark-range">
          <span>
            <strong>Grayscale intensity</strong>
            <em>{Number(props.experienceValues.grayscaleIntensity ?? 100)}%</em>
          </span>
          <input
            aria-label="Grayscale intensity"
            type="range"
            min="0"
            max="100"
            value={Number(props.experienceValues.grayscaleIntensity ?? 100)}
            onChange={(event) =>
              props.updateExperienceValue(
                "grayscaleIntensity",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Original color</i>
            <i>Monochrome</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Contrast</strong>
            <em>{Number(props.experienceValues.grayscaleContrast ?? 104)}%</em>
          </span>
          <input
            aria-label="Grayscale contrast"
            type="range"
            min="60"
            max="150"
            value={Number(props.experienceValues.grayscaleContrast ?? 104)}
            onChange={(event) =>
              props.updateExperienceValue(
                "grayscaleContrast",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Flat</i>
            <i>Dramatic</i>
          </small>
        </label>
        <div className="channel-mixer">
          <span>
            <i className="red" />
            Red<b>30%</b>
          </span>
          <span>
            <i className="green" />
            Green<b>59%</b>
          </span>
          <span>
            <i className="blue" />
            Blue<b>11%</b>
          </span>
        </div>
      </div>
    );

  if (kind === "sepia-editor")
    return (
      <div className="benchmark-settings sepia-controls">
        <span className="benchmark-section-label">Vintage treatment</span>
        <label className="benchmark-range">
          <span>
            <strong>Sepia intensity</strong>
            <em>{Number(props.experienceValues.sepiaIntensity ?? 90)}%</em>
          </span>
          <input
            aria-label="Sepia intensity"
            type="range"
            min="0"
            max="100"
            value={Number(props.experienceValues.sepiaIntensity ?? 90)}
            onChange={(event) =>
              props.updateExperienceValue(
                "sepiaIntensity",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Original</i>
            <i>Full sepia</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Warmth</strong>
            <em>{Number(props.experienceValues.sepiaWarmth ?? 78)}%</em>
          </span>
          <input
            aria-label="Sepia warmth"
            type="range"
            min="0"
            max="100"
            value={Number(props.experienceValues.sepiaWarmth ?? 78)}
            onChange={(event) =>
              props.updateExperienceValue(
                "sepiaWarmth",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Neutral</i>
            <i>Warm amber</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Fade</strong>
            <em>{Number(props.experienceValues.sepiaFade ?? 8)}%</em>
          </span>
          <input
            aria-label="Sepia fade"
            type="range"
            min="0"
            max="60"
            value={Number(props.experienceValues.sepiaFade ?? 8)}
            onChange={(event) =>
              props.updateExperienceValue(
                "sepiaFade",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Rich</i>
            <i>Washed</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Film grain</strong>
            <em>{Number(props.experienceValues.sepiaGrain ?? 4)}%</em>
          </span>
          <input
            aria-label="Sepia film grain"
            type="range"
            min="0"
            max="18"
            value={Number(props.experienceValues.sepiaGrain ?? 4)}
            onChange={(event) =>
              props.updateExperienceValue(
                "sepiaGrain",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Clean</i>
            <i>Textured</i>
          </small>
        </label>
      </div>
    );

  if (kind === "corner-rounder")
    return (
      <div className="benchmark-settings corner-controls">
        <span className="benchmark-section-label">Corner geometry</span>
        <label className="benchmark-range">
          <span>
            <strong>Linked radius</strong>
            <em>{Number(props.experienceValues.cornerRadius ?? 12)}%</em>
          </span>
          <input
            aria-label="Image corner radius"
            type="range"
            min="0"
            max="50"
            value={Number(props.experienceValues.cornerRadius ?? 12)}
            onChange={(event) =>
              props.updateExperienceValue(
                "cornerRadius",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Square</i>
            <i>Round</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Border width</strong>
            <em>{Number(props.experienceValues.cornerBorder ?? 0)} px</em>
          </span>
          <input
            aria-label="Rounded image border width"
            type="range"
            min="0"
            max="40"
            value={Number(props.experienceValues.cornerBorder ?? 0)}
            onChange={(event) =>
              props.updateExperienceValue(
                "cornerBorder",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>None</i>
            <i>Bold</i>
          </small>
        </label>
        <label className="background-color-control">
          <input
            type="color"
            aria-label="Rounded image border color"
            value={String(props.experienceValues.backgroundColor ?? "#ffffff")}
            onChange={(event) =>
              props.updateExperienceValue("backgroundColor", event.target.value)
            }
          />
          <span>
            <strong>Border color</strong>
            <small>
              {String(
                props.experienceValues.backgroundColor ?? "#ffffff",
              ).toUpperCase()}
            </small>
          </span>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="shield" />
          <span>
            <strong>Transparent PNG output</strong>
            <small>Pixels outside the rounded path stay transparent.</small>
          </span>
        </div>
      </div>
    );

  if (kind === "image-upscaler")
    return (
      <div className="benchmark-settings upscaler-controls">
        <span className="benchmark-section-label">Scale target</span>
        <div className="benchmark-choice-grid">
          <ChoiceButton
            selected={Number(props.experienceValues.upscaleFactor) === 2}
            icon="maximize-square-3-bold-duotone"
            title="2× upscale"
            help="Everyday enhancement"
            onClick={() => props.updateExperienceValue("upscaleFactor", 2)}
          />
          <ChoiceButton
            selected={Number(props.experienceValues.upscaleFactor) === 4}
            icon="gallery-wide-bold-duotone"
            title="4× upscale"
            help="Large export, up to 8000 px"
            onClick={() => props.updateExperienceValue("upscaleFactor", 4)}
          />
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Sharpening</strong>
            <em>{Number(props.experienceValues.upscaleSharpen ?? 35)}%</em>
          </span>
          <input
            aria-label="Upscale sharpening"
            type="range"
            min="0"
            max="100"
            value={Number(props.experienceValues.upscaleSharpen ?? 35)}
            onChange={(event) =>
              props.updateExperienceValue(
                "upscaleSharpen",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Natural</i>
            <i>Crisp</i>
          </small>
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Denoise</strong>
            <em>{Number(props.experienceValues.upscaleDenoise ?? 18)}%</em>
          </span>
          <input
            aria-label="Upscale denoise"
            type="range"
            min="0"
            max="100"
            value={Number(props.experienceValues.upscaleDenoise ?? 18)}
            onChange={(event) =>
              props.updateExperienceValue(
                "upscaleDenoise",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Keep texture</i>
            <i>Smoother</i>
          </small>
        </label>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Browser resampling</strong>
            <small>
              This is high-quality Canvas interpolation, not a server AI model;
              the result is never misrepresented.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "color-picker")
    return (
      <div className="benchmark-settings color-picker-controls">
        <span className="benchmark-section-label">Sampling precision</span>
        <div className="conversion-segmented">
          {[
            [1, "Single pixel"],
            [3, "3 × 3 average"],
            [5, "5 × 5 average"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={String(value)}
              className={
                Number(props.experienceValues.pickerSample) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.pickerSample) === value
              }
              onClick={() =>
                props.updateExperienceValue("pickerSample", Number(value))
              }
            >
              {String(label)}
            </button>
          ))}
        </div>
        <span className="benchmark-section-label">Primary copy format</span>
        <div className="conversion-segmented">
          {["hex", "rgb", "hsl"].map((value) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pickerFormat === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.pickerFormat === value}
              onClick={() => props.updateExperienceValue("pickerFormat", value)}
            >
              {value.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="magic" />
          <span>
            <strong>Click anywhere on the image</strong>
            <small>
              The loupe, coordinates, color history, and copy values update
              together.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "pdf-compressor")
    return (
      <div className="benchmark-settings pdf-compressor-controls">
        <span className="benchmark-section-label">Compression profile</span>
        <div className="benchmark-choice-grid">
          {[
            ["balanced", "Balanced", "160 DPI, 82% image quality"],
            ["small", "Small file", "120 DPI, 65% image quality"],
            ["quality", "High quality", "Lossless structural cleanup"],
          ].map(([value, label, help]) => (
            <ChoiceButton
              key={value}
              selected={props.experienceValues.pdfCompression === value}
              icon="minimize-square-3-bold-duotone"
              title={label}
              help={help}
              onClick={() =>
                props.updateExperienceValue("pdfCompression", value)
              }
            />
          ))}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="gallery-wide-bold-duotone" />
          <span>
            <strong>Grayscale preview</strong>
            <small>Review how monochrome pages would look.</small>
          </span>
          <button
            type="button"
            className="mini-toggle"
            aria-pressed={Boolean(props.experienceValues.pdfGrayscale)}
            onClick={() =>
              props.updateExperienceValue(
                "pdfGrayscale",
                !props.experienceValues.pdfGrayscale,
              )
            }
          >
            <i />
          </button>
        </div>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Know what changes</strong>
            <small>
              Balanced and Small flatten pages to images. High quality keeps
              selectable text, vectors, links, and forms.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "pdf-to-word")
    return (
      <div className="benchmark-settings pdf-word-controls">
        <span className="benchmark-section-label">Document reconstruction</span>
        <div className="conversion-segmented">
          {[
            ["flow", "Reading flow"],
            ["layout", "Keep layout"],
            ["simple", "Plain text"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pdfLayout === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.pdfLayout === value}
              onClick={() => props.updateExperienceValue("pdfLayout", value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="document-text-bold-duotone" />
          <span>
            <strong>OCR scanned pages</strong>
            <small>
              Use the offline English OCR worker when selectable text is absent.
            </small>
          </span>
          <button
            type="button"
            className="mini-toggle"
            aria-pressed={Boolean(props.experienceValues.pdfOcr)}
            onClick={() =>
              props.updateExperienceValue(
                "pdfOcr",
                !props.experienceValues.pdfOcr,
              )
            }
          >
            <i />
          </button>
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="fileCheck" />
          <span>
            <strong>Real Word .docx output</strong>
            <small>
              Reading-flow mode is editable. Keep-layout mode places page
              images in Word and is not editable text.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "pdf-to-jpg")
    return (
      <div className="benchmark-settings pdf-jpg-controls">
        <span className="benchmark-section-label">Render quality</span>
        <div className="conversion-segmented">
          {[96, 150, 300].map((value) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.pdfDpi) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={Number(props.experienceValues.pdfDpi) === value}
              onClick={() => props.updateExperienceValue("pdfDpi", value)}
            >
              {value} DPI
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>JPEG quality</strong>
            <em>{Number(props.experienceValues.pdfJpgQuality ?? 88)}%</em>
          </span>
          <input
            aria-label="PDF to JPG quality"
            type="range"
            min="30"
            max="100"
            value={Number(props.experienceValues.pdfJpgQuality ?? 88)}
            onChange={(event) =>
              props.updateExperienceValue(
                "pdfJpgQuality",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Compact</i>
            <i>Detailed</i>
          </small>
        </label>
        <label className="benchmark-text-field">
          <span>Pages (all, 1, or 1-3,5)</span>
          <input
            value={String(props.experienceValues.pdfSelectedPages ?? "all")}
            placeholder="all"
            onChange={(event) =>
              props.updateExperienceValue("pdfSelectedPages", event.target.value)
            }
          />
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="gallery-wide-bold-duotone" />
          <span>
            <strong>Complete JPG export</strong>
            <small>
              One selected page downloads as JPG. Multiple pages download as a
              ZIP in page order.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "pdf-to-excel")
    return (
      <div className="benchmark-settings pdf-excel-controls">
        <span className="benchmark-section-label">Detected table region</span>
        <div className="table-region-list">
          {["Automatic columns", "Wider column gaps", "Page text fallback"].map(
            (label, index) => (
              <button
                type="button"
                key={label}
                className={
                  Number(props.experienceValues.pdfTableRegion) === index
                    ? "selected"
                    : ""
                }
                aria-pressed={
                  Number(props.experienceValues.pdfTableRegion) === index
                }
                onClick={() =>
                  props.updateExperienceValue("pdfTableRegion", index)
                }
              >
                <AppIcon name="widget-5-bold-duotone" />
                <span>{label}</span>
                <b>{index === 0 ? "Auto" : index === 1 ? "Loose" : "Text"}</b>
              </button>
            ),
          )}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="slider" />
          <span>
            <strong>First row is header</strong>
            <small>Use the first detected row as spreadsheet headings.</small>
          </span>
          <button
            type="button"
            className="mini-toggle"
            aria-pressed={Boolean(props.experienceValues.pdfTableHeader)}
            onClick={() =>
              props.updateExperienceValue(
                "pdfTableHeader",
                !props.experienceValues.pdfTableHeader,
              )
            }
          >
            <i />
          </button>
        </div>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Real Excel workbook output</strong>
            <small>
              Each detected page or table becomes an XLSX worksheet. Pages
              without a reliable table use an honest text-row fallback.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "word-to-pdf")
    return (
      <div className="benchmark-settings word-pdf-controls">
        <div className="word-pdf-section-heading">
          <span className="benchmark-section-label">PDF output customization</span>
          <span
            className="setting-tooltip"
            role="note"
            tabIndex={0}
            aria-label="About Word page layout"
            data-tooltip="Your Word file keeps control of paper size, orientation, margins, headers, footers, and pagination."
          >
            ?
          </span>
        </div>
        <div className="word-pdf-page-mode" aria-label="Pages to export">
          <button
            type="button"
            className={props.experienceValues.wordPdfPageMode === "all" ? "selected" : ""}
            aria-pressed={props.experienceValues.wordPdfPageMode === "all"}
            onClick={() => props.updateExperienceValue("wordPdfPageMode", "all")}
          >
            <strong>All pages</strong>
            <small>Export the complete document</small>
          </button>
          <button
            type="button"
            className={props.experienceValues.wordPdfPageMode === "custom" ? "selected" : ""}
            aria-pressed={props.experienceValues.wordPdfPageMode === "custom"}
            onClick={() => props.updateExperienceValue("wordPdfPageMode", "custom")}
          >
            <strong>Selected pages</strong>
            <small>Use a page range</small>
          </button>
        </div>
        {props.experienceValues.wordPdfPageMode === "custom" ? (
          <label className="benchmark-text-field word-pdf-range-field">
            <span>
              Page range
              <span
                className="setting-tooltip"
                role="note"
                tabIndex={0}
                aria-label="Page range examples"
                data-tooltip="Use individual pages and ranges, for example: 1-3, 5, 8-10."
              >
                ?
              </span>
            </span>
            <input
              value={String(props.experienceValues.wordPdfPageRange ?? "")}
              inputMode="numeric"
              placeholder="Example: 1-3, 5, 8-10"
              onChange={(event) =>
                props.updateExperienceValue("wordPdfPageRange", event.target.value)
              }
            />
          </label>
        ) : null}
        <div className="page-setting-row word-pdf-image-row">
          <label className="benchmark-select">
            <span>
              Image resolution
              <span
                className="setting-tooltip"
                role="note"
                tabIndex={0}
                aria-label="About image resolution"
                data-tooltip="Lower DPI can reduce the PDF size. It does not change text or vector quality."
              >
                ?
              </span>
            </span>
            <select
              value={Number(props.experienceValues.wordPdfImageDpi ?? 300)}
              onChange={(event) =>
                props.updateExperienceValue("wordPdfImageDpi", Number(event.target.value))
              }
            >
              <option value={0}>Keep original</option>
              <option value={600}>600 DPI</option>
              <option value={300}>300 DPI</option>
              <option value={150}>150 DPI</option>
            </select>
          </label>
          <label className="benchmark-range word-pdf-quality">
            <span>
              <strong>Image quality</strong>
              <em>{Number(props.experienceValues.wordPdfImageQuality ?? 90)}%</em>
            </span>
            <input
              type="range"
              min="60"
              max="100"
              step="1"
              value={Number(props.experienceValues.wordPdfImageQuality ?? 90)}
              onChange={(event) =>
                props.updateExperienceValue("wordPdfImageQuality", Number(event.target.value))
              }
            />
            <small><i>Smaller file</i><i>Clearer images</i></small>
          </label>
        </div>
        <span className="benchmark-section-label">Navigation and accessibility</span>
        {[
          [
            "wordPdfBookmarks",
            "Heading bookmarks",
            "Turn Word headings into PDF navigation bookmarks.",
            "fileCheck",
          ],
          [
            "wordPdfTagged",
            "Tagged PDF",
            "Preserve document structure for assistive technology when possible.",
            "shield",
          ],
        ].map(([key, title, help, icon]) => (
          <div className="benchmark-locked-option word-pdf-toggle" key={key}>
            <AppIcon name={icon} />
            <span>
              <strong>{title}</strong>
              <small>{help}</small>
            </span>
            <button
              type="button"
              className="mini-toggle"
              aria-label={`Toggle ${title}`}
              aria-pressed={Boolean(props.experienceValues[key])}
              onClick={() =>
                props.updateExperienceValue(key, !props.experienceValues[key])
              }
            >
              <i />
            </button>
          </div>
        ))}
        <div className="word-pdf-layout-note">
          <AppIcon name="document-text-bold-duotone" />
          <span>
            <strong>Word controls the page layout</strong>
            <small>
              Paper size, orientation, margins, headers, footers, tables, and page breaks stay faithful to the source document.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "jpg-to-pdf")
    return (
      <div className="benchmark-settings jpg-pdf-controls">
        <span className="benchmark-section-label">Photo page setup</span>
        <div className="page-setting-row">
          <label className="benchmark-select">
            <span>Paper</span>
            <select
              value={String(props.experienceValues.pageSize ?? "A4")}
              onChange={(event) =>
                props.updateExperienceValue("pageSize", event.target.value)
              }
            >
              <option value="A4">A4</option>
              <option value="Letter">US Letter</option>
            </select>
          </label>
          <label className="benchmark-select">
            <span>Orientation</span>
            <select
              value={String(props.experienceValues.pageOrientation ?? "auto")}
              onChange={(event) =>
                props.updateExperienceValue(
                  "pageOrientation",
                  event.target.value,
                )
              }
            >
              <option value="auto">Match photo</option>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </label>
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Image margin</strong>
            <em>{Number(props.experienceValues.margin ?? 24)} pt</em>
          </span>
          <input
            aria-label="Image PDF margin"
            type="range"
            min="0"
            max="96"
            value={Number(props.experienceValues.margin ?? 24)}
            onChange={(event) =>
              props.updateExperienceValue("margin", Number(event.target.value))
            }
          />
          <small>
            <i>Full bleed</i>
            <i>Wide border</i>
          </small>
        </label>
        <div className="benchmark-help-card">
          <AppIcon name="gallery-wide-bold-duotone" />
          <span>
            <strong>One image per page</strong>
            <small>
              Uploaded order, paper choice, orientation, and margins are written
              into the real PDF.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "merge-pdf")
    return (
      <div className="benchmark-settings merge-pdf-controls">
        <span className="benchmark-section-label">Document order</span>
        <div className="benchmark-choice-grid">
          <ChoiceButton
            selected={props.experienceValues.pdfMergeOrder !== "reverse"}
            icon="sort-from-top-to-bottom-bold-duotone"
            title="Uploaded order"
            help="First selected document begins the PDF"
            onClick={() =>
              props.updateExperienceValue("pdfMergeOrder", "original")
            }
          />
          <ChoiceButton
            selected={props.experienceValues.pdfMergeOrder === "reverse"}
            icon="sort-from-bottom-to-top-bold-duotone"
            title="Reverse order"
            help="Last selected document begins the PDF"
            onClick={() =>
              props.updateExperienceValue("pdfMergeOrder", "reverse")
            }
          />
        </div>
        <span className="benchmark-section-label">Pages from each PDF</span>
        <div className="conversion-segmented">
          {[
            ["all", "All pages"],
            ["first", "First page"],
            ["odd", "Odd pages"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pdfMergePages === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.pdfMergePages === value}
              onClick={() =>
                props.updateExperienceValue("pdfMergePages", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="documents-bold-duotone" />
          <span>
            <strong>Real page copying</strong>
            <small>
              The browser copies the selected pages into one PDF without
              uploading them.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "split-pdf")
    return (
      <div className="benchmark-settings split-pdf-controls">
        <span className="benchmark-section-label">Pages to export</span>
        <div className="split-mode-grid">
          {[
            ["all", "All", "Every page"],
            ["range", "Range", "Custom pages"],
            ["odd", "Odd", "1, 3, 5…"],
            ["even", "Even", "2, 4, 6…"],
          ].map(([value, label, help]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pdfSplitMode === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.pdfSplitMode === value}
              onClick={() => props.updateExperienceValue("pdfSplitMode", value)}
            >
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
        {props.experienceValues.pdfSplitMode === "range" ? (
          <label className="benchmark-text-field">
            <span>Page ranges</span>
            <input
              value={String(props.experienceValues.pdfSplitRange ?? "1-3")}
              placeholder="1-3, 6, 9-12"
              onChange={(event) =>
                props.updateExperienceValue("pdfSplitRange", event.target.value)
              }
            />
          </label>
        ) : null}
        <div className="benchmark-help-card">
          <AppIcon name="scissors-square-bold-duotone" />
          <span>
            <strong>ZIP of individual PDFs</strong>
            <small>
              Only the highlighted pages are copied into the downloadable
              archive.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "delete-pdf-pages")
    return (
      <div className="benchmark-settings delete-pages-controls">
        <span className="benchmark-section-label">
          Pages marked for removal
        </span>
        <label className="benchmark-text-field">
          <span>Page numbers or ranges</span>
          <input
            value={String(props.experienceValues.pdfDeletePages ?? "3")}
            placeholder="3, 5-7"
            onChange={(event) =>
              props.updateExperienceValue("pdfDeletePages", event.target.value)
            }
          />
        </label>
        <div className="conversion-segmented">
          {[
            ["3", "Last sample"],
            ["1", "First page"],
            ["2", "Middle page"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pdfDeletePages === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.pdfDeletePages === value}
              onClick={() =>
                props.updateExperienceValue("pdfDeletePages", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>The original stays untouched</strong>
            <small>
              The selected pages are removed only from a new downloadable copy.
              At least one page must remain.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "password-protect-pdf") {
    const score = Math.min(
      4,
      (props.note.length >= 8 ? 1 : 0) +
        (/[A-Z]/.test(props.note) ? 1 : 0) +
        (/\d/.test(props.note) ? 1 : 0) +
        (/[^\w]/.test(props.note) ? 1 : 0),
    );
    return (
      <div className="benchmark-settings protect-pdf-controls">
        <span className="benchmark-section-label">Open password</span>
        <label className="benchmark-text-field password-field">
          <span>AES-256 password</span>
          <input
            type="password"
            minLength={8}
            autoComplete="new-password"
            value={props.note}
            placeholder="At least 8 characters"
            onChange={(event) => props.setNote(event.target.value)}
          />
        </label>
        <div className={`password-strength strength-${score}`}>
          <span>
            <i />
            <i />
            <i />
            <i />
          </span>
          <b>{score < 2 ? "Weak" : score < 4 ? "Good" : "Strong"}</b>
        </div>
        <span className="benchmark-section-label">Reader permissions</span>
        <div className="permission-toggle-list">
          {[
            ["pdfAllowPrint", "printer-bold-duotone", "Allow printing"],
            ["pdfAllowCopy", "copy-bold-duotone", "Allow copying"],
            ["pdfAllowEdit", "pen-new-square-bold-duotone", "Allow editing"],
          ].map(([key, icon, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={Boolean(props.experienceValues[key])}
              className={props.experienceValues[key] ? "active" : ""}
              onClick={() =>
                props.updateExperienceValue(key, !props.experienceValues[key])
              }
            >
              <AppIcon name={icon} />
              <span>{label}</span>
              <i />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (kind === "remove-pdf-password")
    return (
      <div className="benchmark-settings unlock-pdf-controls">
        <span className="benchmark-section-label">Verify document access</span>
        <label className="benchmark-text-field password-field">
          <span>Current PDF password</span>
          <input
            type="password"
            minLength={1}
            required
            autoComplete="current-password"
            value={props.note}
            placeholder="Enter the correct password"
            onChange={(event) => props.setNote(event.target.value)}
          />
        </label>
        {props.files[0]?.name === "protected-demo.pdf" ? (
          <div className="sample-password-note">
            <AppIcon name="lock" />
            <span>
              <strong>Built-in sample password</strong>
              <small>
                Enter <code>Nextgen123!</code> to test the sample. It is not
                inserted automatically.
              </small>
            </span>
          </div>
        ) : null}
        <div
          className={
            props.note.trim().length > 0
              ? "credential-status ready"
              : "credential-status"
          }
        >
          <AppIcon name={props.note.trim().length > 0 ? "check" : "lock"} />
          <span>
            <strong>
              {props.note.trim().length > 0
                ? "Ready to verify"
                : "Password required"}
            </strong>
            <small>
              The processor validates the password against the encrypted PDF
              before creating an unlocked copy.
            </small>
          </span>
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="shield" />
          <span>
            <strong>No recovery or bypass</strong>
            <small>
              The correct password is required and stays inside this browser
              session.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "sign-pdf")
    return (
      <div className="benchmark-settings sign-pdf-controls">
        <span className="benchmark-section-label">Signature source</span>
        <div className="conversion-segmented">
          {[
            ["typed", "Type"],
            ["draw", "Draw"],
            ["upload", "Upload"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pdfSignatureMode === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.pdfSignatureMode === value}
              onClick={() => {
                props.updateExperienceValue("pdfSignatureMode", value);
                props.setNote("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {props.experienceValues.pdfSignatureMode === "typed" ? (
          <label className="benchmark-text-field">
            <span>Signer name</span>
            <input
              value={props.note}
              maxLength={48}
              placeholder="Your name"
              onChange={(event) => props.setNote(event.target.value)}
            />
          </label>
        ) : (
          <SignatureAssetInput
            mode={String(props.experienceValues.pdfSignatureMode)}
            value={props.note}
            onChange={props.setNote}
          />
        )}
        <div className="conversion-segmented">
          {[
            ["script", "Script"],
            ["clean", "Clean"],
            ["strong", "Strong"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.signatureStyle === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.signatureStyle === value}
              onClick={() =>
                props.updateExperienceValue("signatureStyle", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Signature size</strong>
            <em>{Number(props.experienceValues.signatureSize ?? 24)} pt</em>
          </span>
          <input
            aria-label="Signature size"
            type="range"
            min="12"
            max="42"
            value={Number(props.experienceValues.signatureSize ?? 24)}
            onChange={(event) =>
              props.updateExperienceValue(
                "signatureSize",
                Number(event.target.value),
              )
            }
          />
          <small>
            <i>Subtle</i>
            <i>Prominent</i>
          </small>
        </label>
        <label className="benchmark-text-field">
          <span>Target page</span>
          <input
            type="number"
            min="1"
            value={Number(props.experienceValues.pdfTargetPage ?? 1)}
            onChange={(event) =>
              props.updateExperienceValue(
                "pdfTargetPage",
                Math.max(1, Number(event.target.value)),
              )
            }
          />
        </label>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Visual signature mark</strong>
            <small>
              This adds a visible signature mark. It is not certificate-based
              digital signing.
            </small>
          </span>
        </div>
        <span className="benchmark-section-label">Quick placement</span>
        <div className="signature-placement-grid">
          {[
            [15, 18, "Top left"],
            [50, 78, "Bottom center"],
            [78, 78, "Bottom right"],
          ].map(([x, y, label]) => (
            <button
              type="button"
              key={String(label)}
              onClick={() => {
                props.setAnnotationX(Number(x));
                props.setAnnotationY(Number(y));
              }}
            >
              <i style={{ left: `${Number(x)}%`, top: `${Number(y)}%` }} />
              <span>{String(label)}</span>
            </button>
          ))}
        </div>
      </div>
    );

  if (kind === "pdf-ocr")
    return (
      <div className="benchmark-settings pdf-ocr-controls">
        <span className="benchmark-section-label">Recognition strategy</span>
        <div className="benchmark-choice-grid">
          <ChoiceButton
            selected={!props.experienceValues.pdfOcrForce}
            icon="document-text-bold-duotone"
            title="Automatic"
            help="Use selectable text, OCR only when needed"
            onClick={() => props.updateExperienceValue("pdfOcrForce", false)}
          />
          <ChoiceButton
            selected={Boolean(props.experienceValues.pdfOcrForce)}
            icon="scanner-bold-duotone"
            title="Force OCR"
            help="Scan every rendered page with OCR"
            onClick={() => props.updateExperienceValue("pdfOcrForce", true)}
          />
        </div>
        <span className="benchmark-section-label">Scan resolution</span>
        <div className="conversion-segmented">
          {[
            [1.4, "Fast"],
            [1.7, "Balanced"],
            [2.2, "Detailed"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.pdfOcrScale) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.pdfOcrScale) === value
              }
              onClick={() =>
                props.updateExperienceValue("pdfOcrScale", Number(value))
              }
            >
              {String(label)}
            </button>
          ))}
        </div>
        <span className="benchmark-section-label">Primary download</span>
        <div className="conversion-segmented">
          {[
            ["searchable", "Searchable PDF"],
            ["text", "Text file"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pdfOcrOutput === value ? "selected" : ""
              }
              aria-pressed={props.experienceValues.pdfOcrOutput === value}
              onClick={() =>
                props.updateExperienceValue("pdfOcrOutput", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="global-bold-duotone" />
          <span>
            <strong>English recognition</strong>
            <small>
              The locally hosted English model scans up to 25 pages without
              uploading the document.
            </small>
          </span>
          <AppIcon name="check" />
        </div>
      </div>
    );

  if (kind === "ppt-to-pdf")
    return (
      <div className="benchmark-settings ppt-pdf-controls">
        <span className="benchmark-section-label">Slide document setup</span>
        <div className="page-setting-row">
          <label className="benchmark-select">
            <span>Paper</span>
            <select
              value={String(props.experienceValues.pageSize ?? "A4")}
              onChange={(event) =>
                props.updateExperienceValue("pageSize", event.target.value)
              }
            >
              <option value="A4">A4</option>
              <option value="Letter">US Letter</option>
            </select>
          </label>
          <label className="benchmark-select">
            <span>Orientation</span>
            <select
              value={String(
                props.experienceValues.pageOrientation ?? "landscape",
              )}
              onChange={(event) =>
                props.updateExperienceValue(
                  "pageOrientation",
                  event.target.value,
                )
              }
            >
              <option value="landscape">Landscape</option>
              <option value="portrait">Portrait</option>
            </select>
          </label>
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Content margins</strong>
            <em>{Number(props.experienceValues.margin ?? 24)} pt</em>
          </span>
          <input
            aria-label="PPTX PDF margins"
            type="range"
            min="24"
            max="96"
            value={Number(props.experienceValues.margin ?? 24)}
            onChange={(event) =>
              props.updateExperienceValue("margin", Number(event.target.value))
            }
          />
          <small>
            <i>Wide content</i>
            <i>More margin</i>
          </small>
        </label>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Readable slide content export</strong>
            <small>
              Slide dimensions, basic text placement, and JPG/PNG images are
              preserved. Charts, SmartArt, and animations are reported but are
              not rendered pixel-perfectly.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "rotate-pdf")
    return (
      <div className="benchmark-settings rotate-pdf-controls">
        <span className="benchmark-section-label">Clockwise rotation</span>
        <div className="conversion-segmented">
          {[90, 180, 270].map((value) => (
            <button
              type="button"
              key={value}
              className={
                Number(props.experienceValues.pdfRotateAngle) === value
                  ? "selected"
                  : ""
              }
              aria-pressed={
                Number(props.experienceValues.pdfRotateAngle) === value
              }
              onClick={() =>
                props.updateExperienceValue("pdfRotateAngle", value)
              }
            >
              {value}°
            </button>
          ))}
        </div>
        <span className="benchmark-section-label">Apply to</span>
        <div className="benchmark-choice-grid">
          <ChoiceButton
            selected={props.experienceValues.pdfRotateScope !== "selected"}
            icon="documents-bold-duotone"
            title="Every page"
            help="Rotate the complete PDF in one pass"
            onClick={() => props.updateExperienceValue("pdfRotateScope", "all")}
          />
          <ChoiceButton
            selected={props.experienceValues.pdfRotateScope === "selected"}
            icon="widget-5-bold-duotone"
            title="Selected pages"
            help="Use page numbers or ranges"
            onClick={() =>
              props.updateExperienceValue("pdfRotateScope", "selected")
            }
          />
        </div>
        {props.experienceValues.pdfRotateScope === "selected" ? (
          <label className="benchmark-text-field">
            <span>Page selection</span>
            <input
              value={String(props.experienceValues.pdfRotatePages ?? "1")}
              placeholder="1, 3-5"
              onChange={(event) =>
                props.updateExperienceValue(
                  "pdfRotatePages",
                  event.target.value,
                )
              }
            />
          </label>
        ) : null}
      </div>
    );

  if (kind === "add-pdf-page-numbers")
    return (
      <div className="benchmark-settings number-pdf-controls">
        <span className="benchmark-section-label">Number format</span>
        <div className="conversion-segmented">
          {[
            ["plain", "1"],
            ["page", "Page 1"],
            ["page-total", "1 / 8"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={
                props.experienceValues.pdfNumberFormat === value
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.pdfNumberFormat === value}
              onClick={() =>
                props.updateExperienceValue("pdfNumberFormat", value)
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="number-input-row">
          <label className="benchmark-text-field">
            <span>Start at</span>
            <input
              type="number"
              min="1"
              max="9999"
              value={Number(props.experienceValues.pdfNumberStart ?? 1)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "pdfNumberStart",
                  Math.max(1, Number(event.target.value)),
                )
              }
            />
          </label>
          <label className="benchmark-text-field">
            <span>Edge margin</span>
            <input
              type="number"
              min="10"
              max="72"
              value={Number(props.experienceValues.pdfNumberMargin ?? 18)}
              onChange={(event) =>
                props.updateExperienceValue(
                  "pdfNumberMargin",
                  Number(event.target.value),
                )
              }
            />
          </label>
        </div>
        <span className="benchmark-section-label">Placement</span>
        <div className="number-position-grid">
          {[
            "top-left",
            "top-center",
            "top-right",
            "bottom-left",
            "bottom-center",
            "bottom-right",
          ].map((value) => (
            <button
              type="button"
              aria-label={value.replace("-", " ")}
              key={value}
              className={
                props.experienceValues.pdfNumberPosition === value
                  ? "selected"
                  : ""
              }
              onClick={() =>
                props.updateExperienceValue("pdfNumberPosition", value)
              }
            >
              <i />
            </button>
          ))}
        </div>
      </div>
    );

  if (kind === "reverse-pdf-pages")
    return (
      <div className="benchmark-settings reverse-pdf-controls">
        <span className="benchmark-section-label">Reverse scope</span>
        <div className="benchmark-choice-grid">
          <ChoiceButton
            selected={props.experienceValues.pdfReverseScope !== "range"}
            icon="sort-from-bottom-to-top-bold-duotone"
            title="Complete document"
            help="Last page becomes first"
            onClick={() =>
              props.updateExperienceValue("pdfReverseScope", "all")
            }
          />
          <ChoiceButton
            selected={props.experienceValues.pdfReverseScope === "range"}
            icon="widget-5-bold-duotone"
            title="Selected range"
            help="Reverse only chosen positions"
            onClick={() =>
              props.updateExperienceValue("pdfReverseScope", "range")
            }
          />
        </div>
        {props.experienceValues.pdfReverseScope === "range" ? (
          <label className="benchmark-text-field">
            <span>Page positions</span>
            <input
              value={String(props.experienceValues.pdfReverseRange ?? "1-3")}
              placeholder="1-3, 6"
              onChange={(event) =>
                props.updateExperienceValue(
                  "pdfReverseRange",
                  event.target.value,
                )
              }
            />
          </label>
        ) : null}
        <div className="benchmark-help-card">
          <AppIcon name="restart" />
          <span>
            <strong>Visual before/after order</strong>
            <small>
              The processor copies pages into a new PDF in exactly the previewed
              sequence.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "pdf-metadata-cleaner")
    return (
      <div className="benchmark-settings pdf-metadata-controls">
        <span className="benchmark-section-label">Metadata to remove</span>
        <div className="metadata-field-list">
          {[
            ["pdfCleanTitle", "document-text-bold-duotone", "Title"],
            ["pdfCleanAuthor", "user-bold-duotone", "Author"],
            ["pdfCleanSubject", "hashtag-square-bold-duotone", "Subject"],
            ["pdfCleanKeywords", "tag-bold-duotone", "Keywords"],
            ["pdfCleanCreator", "settings", "Creator & producer"],
          ].map(([key, icon, label]) => (
            <button
              type="button"
              key={key}
              className={props.experienceValues[key] ? "selected" : ""}
              aria-pressed={Boolean(props.experienceValues[key])}
              onClick={() =>
                props.updateExperienceValue(key, !props.experienceValues[key])
              }
            >
              <AppIcon name={icon} />
              <span>{label}</span>
              <AppIcon name={props.experienceValues[key] ? "check" : "close"} />
            </button>
          ))}
        </div>
        <div className="benchmark-help-card">
          <AppIcon name="shield" />
          <span>
            <strong>Content and pages stay intact</strong>
            <small>
              Only the selected document-information fields are cleared.
            </small>
          </span>
        </div>
      </div>
    );

  if (kind === "flatten-pdf-forms")
    return (
      <div className="benchmark-settings flatten-pdf-controls">
        <span className="benchmark-section-label">Flattening contract</span>
        <div className="flatten-layer-list">
          <span>
            <AppIcon name="widget-5-bold-duotone" />
            <b>Form fields</b>
            <em>Interactive</em>
          </span>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <b>Appearances</b>
            <em>Preserved</em>
          </span>
          <span>
            <AppIcon name="document-text-bold-duotone" />
            <b>Page content</b>
            <em>Unchanged</em>
          </span>
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="layers-bold-duotone" />
          <span>
            <strong>Flatten every form field</strong>
            <small>
              Text fields, checkboxes, and selections become stable page
              appearances.
            </small>
          </span>
          <AppIcon name="check" />
        </div>
        <div className="conversion-warning">
          <AppIcon name="warning" />
          <span>
            <strong>Editing becomes permanent</strong>
            <small>
              The exported copy cannot edit its flattened fields; the original
              PDF remains untouched.
            </small>
          </span>
        </div>
      </div>
    );

  if (
    ["zip-extractor", "zip-creator", "zip-inspector"].includes(kind ?? "")
  )
    return <ArchiveWorkbenchSettings {...props} />;

  if (
    [
      "audio-converter",
      "audio-trimmer",
      "audio-speed-changer",
      "audio-volume-booster",
      "audio-reverser",
      "audio-fade-editor",
      "ringtone-maker",
    ].includes(kind ?? "")
  )
    return <AudioWorkbenchSettings {...props} />;

  return (
    <div className="benchmark-settings audio-compressor-controls">
      <span className="benchmark-section-label">Audio profile</span>
      <div className="benchmark-choice-grid audio-profile-grid">
        {[
          [64, "Speech", "16 kHz mono"],
          [128, "Balanced", "22.05 kHz mono"],
          [192, "Music", "32 kHz mono"],
        ].map(([value, label, help]) => (
          <ChoiceButton
            key={value}
            selected={props.audioBitrate === value}
            icon="music-notes-bold-duotone"
            title={String(label)}
            help={String(help)}
            onClick={() => props.setAudioBitrate(Number(value))}
          />
        ))}
      </div>
      <label className="benchmark-range">
        <span>
          <strong>Compression profile</strong>
          <em>{props.audioBitrate} kbps</em>
        </span>
        <input
          aria-label="Audio compression bitrate"
          type="range"
          min="32"
          max="320"
          step="32"
          value={props.audioBitrate}
          onChange={(event) =>
            props.setAudioBitrate(Number(event.target.value))
          }
        />
        <small>
          <i>Smaller</i>
          <i>Higher fidelity</i>
        </small>
      </label>
      <div className="benchmark-locked-option">
        <AppIcon name="slider" />
        <span>
          <strong>Mono PCM output</strong>
          <small>The chosen profile changes the real WAV sample rate.</small>
        </span>
        <AppIcon name="check" />
      </div>
    </div>
  );
}

function ArchiveWorkbenchSettings(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const update = props.updateExperienceValue;
  const values = props.experienceValues;
  if (kind === "zip-extractor")
    return (
      <div className="benchmark-settings archive-purpose-controls extractor-controls">
        <span className="benchmark-section-label">Extraction selection</span>
        <label className="benchmark-text-field">
          <span>File or folder filter</span>
          <input
            value={String(values.archivePattern ?? "*")}
            placeholder="* · or *.pdf, images/"
            onChange={(event) => update("archivePattern", event.target.value)}
          />
          <small>Use * for everything, a folder name, or comma-separated extensions.</small>
        </label>
        <label className="archive-option-card safety-option">
          <input
            type="checkbox"
            checked={values.archiveSkipUnsafe !== false}
            onChange={(event) => update("archiveSkipUnsafe", event.target.checked)}
          />
          <AppIcon name="shield" />
          <span>
            <strong>Block unsafe paths</strong>
            <small>Reject absolute paths and parent-folder traversal entries.</small>
          </span>
          <AppIcon name="check" />
        </label>
        <label className="archive-option-card">
          <input
            type="checkbox"
            checked={values.archiveFlattenFolders === true}
            onChange={(event) => update("archiveFlattenFolders", event.target.checked)}
          />
          <AppIcon name="layers-bold-duotone" />
          <span>
            <strong>Flatten folder structure</strong>
            <small>Put selected files at the root and safely rename duplicates.</small>
          </span>
        </label>
      </div>
    );
  if (kind === "zip-creator")
    return (
      <div className="benchmark-settings archive-purpose-controls creator-controls">
        <span className="benchmark-section-label">Compression strength</span>
        <div className="archive-level-grid">
          {[
            [0, "Store", "Fastest"],
            [3, "Quick", "Light"],
            [6, "Balanced", "Recommended"],
            [9, "Maximum", "Smallest"],
          ].map(([level, label, help]) => (
            <button
              type="button"
              key={level}
              className={Number(values.archiveCompressionLevel ?? 6) === level ? "selected" : ""}
              aria-pressed={Number(values.archiveCompressionLevel ?? 6) === level}
              onClick={() => update("archiveCompressionLevel", Number(level))}
            >
              <strong>{label}</strong>
              <small>{help} · L{level}</small>
            </button>
          ))}
        </div>
        <label className="archive-option-card">
          <input
            type="checkbox"
            checked={values.archivePreserveFolders !== false}
            onChange={(event) => update("archivePreserveFolders", event.target.checked)}
          />
          <AppIcon name="files" />
          <span><strong>Preserve folder paths</strong><small>Keep relative folders supplied by the browser.</small></span>
          <AppIcon name="check" />
        </label>
        <label className="archive-option-card manifest-option">
          <input
            type="checkbox"
            checked={values.archiveIncludeManifest !== false}
            onChange={(event) => update("archiveIncludeManifest", event.target.checked)}
          />
          <AppIcon name="bill-list-bold-duotone" />
          <span><strong>Include JSON manifest</strong><small>Record paths, sizes, MIME types, and compression level.</small></span>
          <AppIcon name="check" />
        </label>
      </div>
    );
  return (
    <div className="benchmark-settings archive-purpose-controls inspector-controls">
      <span className="benchmark-section-label">Inspection depth</span>
      <label className="archive-option-card safety-option">
        <input
          type="checkbox"
          checked={values.archiveSafetyScan !== false}
          onChange={(event) => update("archiveSafetyScan", event.target.checked)}
        />
        <AppIcon name="warning" />
        <span><strong>Suspicious-path scan</strong><small>Flag traversal and absolute-path entries without extracting them.</small></span>
        <AppIcon name="check" />
      </label>
      <label className="archive-option-card">
        <input
          type="checkbox"
          checked={values.archiveShowHidden === true}
          onChange={(event) => update("archiveShowHidden", event.target.checked)}
        />
        <AppIcon name="eye" />
        <span><strong>Show hidden entries</strong><small>Include dotfiles and hidden folders in the report.</small></span>
      </label>
      <div className="archive-inspection-contract">
        <span><AppIcon name="files" /><b>Folder tree</b></span>
        <span><AppIcon name="chart-square-bold-duotone" /><b>Type + size chart</b></span>
        <span><AppIcon name="fileCheck" /><b>JSON report</b></span>
      </div>
    </div>
  );
}

function AudioWorkbenchSettings(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const value = (key: string, fallback: number) =>
    Number(props.experienceValues[key] ?? fallback);
  if (kind === "audio-converter")
    return (
      <div className="benchmark-settings audio-converter-controls">
        <span className="benchmark-section-label">PCM output contract</span>
        <div className="audio-sample-rate-grid">
          {[16000, 22050, 44100, 48000].map((rate) => (
            <button
              type="button"
              key={rate}
              className={
                value("audioSampleRate", 44100) === rate ? "selected" : ""
              }
              aria-pressed={value("audioSampleRate", 44100) === rate}
              onClick={() =>
                props.updateExperienceValue("audioSampleRate", rate)
              }
            >
              <strong>{rate >= 1000 ? `${rate / 1000} kHz` : rate}</strong>
              <small>{rate <= 22050 ? "Compact" : "Full range"}</small>
            </button>
          ))}
        </div>
        <span className="benchmark-section-label">Channel layout</span>
        <div className="audio-channel-grid">
          {[1, 2].map((channels) => (
            <button
              type="button"
              key={channels}
              className={
                value("audioChannels", 2) === channels ? "selected" : ""
              }
              aria-pressed={value("audioChannels", 2) === channels}
              onClick={() =>
                props.updateExperienceValue("audioChannels", channels)
              }
            >
              <AppIcon
                name={channels === 1 ? "music-notes-bold-duotone" : "slider"}
              />
              <span>
                <strong>{channels === 1 ? "Mono" : "Stereo"}</strong>
                <small>{channels} channel PCM</small>
              </span>
              {value("audioChannels", 2) === channels ? (
                <AppIcon name="check" />
              ) : null}
            </button>
          ))}
        </div>
        <div className="benchmark-locked-option">
          <AppIcon name="fileCheck" />
          <span>
            <strong>WAV · 16-bit PCM</strong>
            <small>The exported sample rate and channel choice are real.</small>
          </span>
          <AppIcon name="check" />
        </div>
      </div>
    );
  if (kind === "audio-trimmer" || kind === "ringtone-maker") {
    const ringtone = kind === "ringtone-maker";
    return (
      <div
        className={`benchmark-settings ${ringtone ? "ringtone-controls" : "audio-trimmer-controls"}`}
      >
        <span className="benchmark-section-label">Precise selection</span>
        <div className="audio-timecode-inputs">
          <label>
            <span>Start</span>
            <input
              type="number"
              min="0"
              step="0.05"
              value={props.trimStart}
              onChange={(event) =>
                props.setTrimStart(Math.max(0, Number(event.target.value)))
              }
            />
            <small>seconds</small>
          </label>
          <label>
            <span>Duration</span>
            <input
              type="number"
              min="0.1"
              max={ringtone ? 30 : 600}
              step="0.1"
              value={
                ringtone ? Math.min(30, props.trimSeconds) : props.trimSeconds
              }
              onChange={(event) =>
                props.setTrimSeconds(Math.max(0.1, Number(event.target.value)))
              }
            />
            <small>{ringtone ? "30s max" : "seconds"}</small>
          </label>
        </div>
        {ringtone ? (
          <>
            <span className="benchmark-section-label">Phone preset</span>
            <div className="ringtone-preset-grid">
              {[
                ["iphone", "smartphone-2-bold-duotone", "iPhone"],
                ["android", "settings", "Android"],
                ["universal", "global", "Universal"],
              ].map(([preset, icon, label]) => (
                <button
                  type="button"
                  key={preset}
                  className={
                    props.experienceValues.audioRingtonePreset === preset
                      ? "selected"
                      : ""
                  }
                  aria-pressed={
                    props.experienceValues.audioRingtonePreset === preset
                  }
                  onClick={() =>
                    props.updateExperienceValue("audioRingtonePreset", preset)
                  }
                >
                  <AppIcon name={icon} />
                  <strong>{label}</strong>
                </button>
              ))}
            </div>
            <label className="benchmark-range">
              <span>
                <strong>Ringtone loudness</strong>
                <em>{value("audioRingtoneGain", 1.15).toFixed(2)}×</em>
              </span>
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.05"
                value={value("audioRingtoneGain", 1.15)}
                onChange={(event) =>
                  props.updateExperienceValue(
                    "audioRingtoneGain",
                    Number(event.target.value),
                  )
                }
              />
            </label>
          </>
        ) : null}
        <span className="benchmark-section-label">Edge fades</span>
        <div className="audio-fade-pair">
          {[
            ["audioTrimFadeIn", "Fade in", 0.15],
            ["audioTrimFadeOut", "Fade out", 0.2],
          ].map(([key, label, fallback]) => (
            <label key={String(key)}>
              <span>{label}</span>
              <strong>
                {value(String(key), Number(fallback)).toFixed(2)}s
              </strong>
              <input
                type="range"
                min="0"
                max="2"
                step="0.05"
                value={value(String(key), Number(fallback))}
                onChange={(event) =>
                  props.updateExperienceValue(
                    String(key),
                    Number(event.target.value),
                  )
                }
              />
            </label>
          ))}
        </div>
      </div>
    );
  }
  if (kind === "audio-speed-changer")
    return (
      <div className="benchmark-settings audio-speed-controls">
        <span className="benchmark-section-label">Playback speed</span>
        <div className="audio-speed-presets">
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
            <button
              type="button"
              key={speed}
              className={Math.abs(props.speed - speed) < 0.01 ? "selected" : ""}
              aria-pressed={Math.abs(props.speed - speed) < 0.01}
              onClick={() => props.setSpeed(speed)}
            >
              {speed}×
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Precise speed</strong>
            <em>{props.speed.toFixed(2)}×</em>
          </span>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.05"
            value={props.speed}
            onChange={(event) => props.setSpeed(Number(event.target.value))}
          />
          <small>
            <i>Longer</i>
            <i>Shorter</i>
          </small>
        </label>
        <label className="audio-feature-toggle">
          <input
            type="checkbox"
            checked={props.experienceValues.audioPreservePitch !== false}
            onChange={(event) =>
              props.updateExperienceValue(
                "audioPreservePitch",
                event.target.checked,
              )
            }
          />
          <AppIcon name="shield" />
          <span>
            <strong>Preserve pitch</strong>
            <small>
              Granular overlap-add rendering keeps voices near their original
              pitch.
            </small>
          </span>
        </label>
      </div>
    );
  if (kind === "audio-volume-booster")
    return (
      <div className="benchmark-settings audio-volume-controls">
        <span className="benchmark-section-label">Gain and safety</span>
        <label className="benchmark-range">
          <span>
            <strong>Output gain</strong>
            <em>{props.volume.toFixed(1)}×</em>
          </span>
          <input
            type="range"
            min="0.1"
            max="3"
            step="0.1"
            value={props.volume}
            onChange={(event) => props.setVolume(Number(event.target.value))}
          />
          <small>
            <i>Quieter</i>
            <i>Up to +9.5 dB</i>
          </small>
        </label>
        <div className="gain-warning-meter">
          <span
            style={{ width: `${Math.min(100, (props.volume / 3) * 100)}%` }}
          />
          <i>Safe</i>
          <i>Hot</i>
          <i>Clip risk</i>
        </div>
        <label className="audio-feature-toggle limiter-toggle">
          <input
            type="checkbox"
            checked={props.experienceValues.audioLimiter !== false}
            onChange={(event) =>
              props.updateExperienceValue("audioLimiter", event.target.checked)
            }
          />
          <AppIcon name="shield" />
          <span>
            <strong>True-peak safety limiter</strong>
            <small>
              -1 dBFS ceiling with fast attack and controlled release.
            </small>
          </span>
        </label>
      </div>
    );
  if (kind === "audio-fade-editor")
    return (
      <div className="benchmark-settings audio-envelope-controls">
        <span className="benchmark-section-label">Volume envelope</span>
        <div className="audio-fade-duration-grid">
          {[
            ["audioFadeIn", "Fade in", 1.5],
            ["audioFadeOut", "Fade out", 2],
          ].map(([key, label, fallback]) => (
            <label key={String(key)}>
              <span>{label}</span>
              <strong>
                {value(String(key), Number(fallback)).toFixed(1)}s
              </strong>
              <input
                type="range"
                min="0"
                max="10"
                step="0.1"
                value={value(String(key), Number(fallback))}
                onChange={(event) =>
                  props.updateExperienceValue(
                    String(key),
                    Number(event.target.value),
                  )
                }
              />
            </label>
          ))}
        </div>
        <span className="benchmark-section-label">Curve</span>
        <div className="fade-curve-grid">
          {[
            ["equal-power", "Equal power"],
            ["linear", "Linear"],
          ].map(([curve, label]) => (
            <button
              type="button"
              key={curve}
              className={
                props.experienceValues.audioFadeCurve === curve
                  ? "selected"
                  : ""
              }
              aria-pressed={props.experienceValues.audioFadeCurve === curve}
              onClick={() =>
                props.updateExperienceValue("audioFadeCurve", curve)
              }
            >
              <i className={`curve-${curve}`} />
              <strong>{label}</strong>
            </button>
          ))}
        </div>
      </div>
    );
  if (
    [
      "excel-to-csv",
      "csv-to-excel",
      "txt-to-pdf",
      "merge-word-documents",
    ].includes(kind ?? "")
  )
    return <DocumentFileSettings {...props} />;
  return (
    <div className="benchmark-settings audio-reverse-controls">
      <span className="benchmark-section-label">Reverse contract</span>
      <div className="reverse-direction-card">
        <span>
          <AppIcon name="arrowRight" />
          <small>First sample</small>
          <strong>Becomes last</strong>
        </span>
        <i>
          <AppIcon name="restart" />
        </i>
        <span>
          <AppIcon name="arrowLeft" />
          <small>Last sample</small>
          <strong>Becomes first</strong>
        </span>
      </div>
      <div className="benchmark-choice-grid">
        {[
          [
            "source",
            "play-circle-bold-duotone",
            "Forward source",
            "Preview original timing",
          ],
          ["processed", "restart", "Reversed map", "Inspect output direction"],
        ].map(([mode, icon, title, help]) => (
          <ChoiceButton
            key={mode}
            selected={props.experienceValues.audioPreviewMode === mode}
            icon={icon}
            title={title}
            help={help}
            onClick={() =>
              props.updateExperienceValue("audioPreviewMode", mode)
            }
          />
        ))}
      </div>
      <div className="benchmark-help-card">
        <AppIcon name="shield" />
        <span>
          <strong>Lossless sample order</strong>
          <small>
            Every decoded PCM sample is reversed before WAV encoding.
          </small>
        </span>
      </div>
    </div>
  );
}

function DocumentFileSettings(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const update = props.updateExperienceValue;
  if (kind === "excel-to-csv")
    return (
      <div className="benchmark-settings document-file-settings excel-csv-settings">
        <span className="benchmark-section-label">Workbook extraction</span>
        <label className="benchmark-select-field">
          <span>Worksheet</span>
          <select
            value={String(props.experienceValues.documentSheet ?? "first")}
            onChange={(event) => update("documentSheet", event.target.value)}
          >
            <option value="first">First worksheet</option>
            <option value="all">Every worksheet in ZIP</option>
          </select>
        </label>
        <span className="benchmark-section-label">Delimiter</span>
        <div className="document-option-row">
          {[
            [",", "Comma", "CSV"],
            [";", "Semicolon", "EU"],
            ["\t", "Tab", "TSV"],
          ].map(([value, label, badge]) => (
            <button
              type="button"
              key={label}
              className={
                props.experienceValues.documentDelimiter === value
                  ? "selected"
                  : ""
              }
              onClick={() => update("documentDelimiter", value)}
            >
              <b>{badge}</b>
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="document-toggle-stack">
          <label>
            <input
              type="checkbox"
              checked={props.experienceValues.documentQuoteMode === "all"}
              onChange={(event) =>
                update(
                  "documentQuoteMode",
                  event.target.checked ? "all" : "minimal",
                )
              }
            />
            <AppIcon name="code-square-bold-duotone" />
            <span>
              <strong>Quote every cell</strong>
              <small>Otherwise only quote fields that need escaping.</small>
            </span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={Boolean(props.experienceValues.documentIncludeBom)}
              onChange={(event) =>
                update("documentIncludeBom", event.target.checked)
              }
            />
            <AppIcon name="document-text-bold-duotone" />
            <span>
              <strong>Excel-friendly UTF-8</strong>
              <small>Add a BOM for reliable non-Latin characters.</small>
            </span>
          </label>
        </div>
      </div>
    );
  if (kind === "csv-to-excel")
    return (
      <div className="benchmark-settings document-file-settings csv-excel-settings">
        <span className="benchmark-section-label">Workbook structure</span>
        <label className="benchmark-text-field">
          <span>Worksheet name</span>
          <input
            value={String(
              props.experienceValues.documentWorksheetName ?? "Converted CSV",
            )}
            maxLength={31}
            onChange={(event) =>
              update("documentWorksheetName", event.target.value)
            }
          />
        </label>
        <div className="document-toggle-stack">
          {[
            [
              "documentTypedCells",
              "calculator-bold-duotone",
              "Detect dates and numbers",
              "Store typed values instead of plain strings.",
            ],
            [
              "documentFreezeHeader",
              "pin-bold-duotone",
              "Freeze header row",
              "Keep column labels visible while scrolling.",
            ],
            [
              "documentAutoFilter",
              "filter-bold-duotone",
              "Add column filters",
              "Enable sorting and filtering in the workbook.",
            ],
          ].map(([key, icon, label, help]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={Boolean(props.experienceValues[key])}
                onChange={(event) => update(key, event.target.checked)}
              />
              <AppIcon name={icon} />
              <span>
                <strong>{label}</strong>
                <small>{help}</small>
              </span>
            </label>
          ))}
        </div>
      </div>
    );
  if (kind === "txt-to-pdf")
    return (
      <div className="benchmark-settings document-file-settings text-pdf-settings">
        <span className="benchmark-section-label">Page composition</span>
        <div className="document-paper-grid">
          {["A4", "Letter"].map((size) => (
            <button
              type="button"
              key={size}
              className={
                props.experienceValues.pageSize === size ? "selected" : ""
              }
              onClick={() => update("pageSize", size)}
            >
              <AppIcon name="document-text-bold-duotone" />
              <strong>{size}</strong>
            </button>
          ))}
          {["portrait", "landscape"].map((orientation) => (
            <button
              type="button"
              key={orientation}
              className={
                props.experienceValues.pageOrientation === orientation
                  ? "selected"
                  : ""
              }
              onClick={() => update("pageOrientation", orientation)}
            >
              <AppIcon name="slider" />
              <strong>{orientation}</strong>
            </button>
          ))}
        </div>
        <label className="benchmark-range">
          <span>
            <strong>Body type</strong>
            <em>{Number(props.experienceValues.documentFontSize ?? 11)} pt</em>
          </span>
          <input
            type="range"
            min="9"
            max="14"
            value={Number(props.experienceValues.documentFontSize ?? 11)}
            onChange={(event) =>
              update("documentFontSize", Number(event.target.value))
            }
          />
        </label>
        <label className="benchmark-range">
          <span>
            <strong>Margins</strong>
            <em>{Number(props.experienceValues.margin ?? 52)} pt</em>
          </span>
          <input
            type="range"
            min="24"
            max="88"
            value={Number(props.experienceValues.margin ?? 52)}
            onChange={(event) => update("margin", Number(event.target.value))}
          />
        </label>
        <label className="document-switch-card">
          <input
            type="checkbox"
            checked={Boolean(props.experienceValues.pdfHeaderFooter)}
            onChange={(event) =>
              update("pdfHeaderFooter", event.target.checked)
            }
          />
          <AppIcon name="documents-bold-duotone" />
          <span>
            <strong>Header and page numbers</strong>
            <small>Add a clean running header and numbered footer.</small>
          </span>
        </label>
      </div>
    );
  return (
    <div className="benchmark-settings document-file-settings merge-word-settings">
      <span className="benchmark-section-label">Merge plan</span>
      <div className="benchmark-choice-grid">
        <ChoiceButton
          selected={props.experienceValues.documentMergeOrder !== "reverse"}
          icon="sort-from-top-to-bottom-bold-duotone"
          title="Selected order"
          help="Keep the file tray sequence"
          onClick={() => update("documentMergeOrder", "original")}
        />
        <ChoiceButton
          selected={props.experienceValues.documentMergeOrder === "reverse"}
          icon="sort-by-time-bold-duotone"
          title="Reverse order"
          help="Last document comes first"
          onClick={() => update("documentMergeOrder", "reverse")}
        />
      </div>
      <div className="document-toggle-stack">
        {[
          [
            "documentPageBreaks",
            "documents-bold-duotone",
            "Start each document on a new page",
            "Create a clean section boundary in the DOCX.",
          ],
          [
            "documentSectionTitles",
            "text-field-focus-bold-duotone",
            "Use filenames as section titles",
            "Add a heading before every merged document.",
          ],
        ].map(([key, icon, label, help]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={Boolean(props.experienceValues[key])}
              onChange={(event) => update(key, event.target.checked)}
            />
            <AppIcon name={icon} />
            <span>
              <strong>{label}</strong>
              <small>{help}</small>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

function ImageCompressorPreview(props: BenchmarkExperienceProps) {
  const [position, setPosition] = useState(52);
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<"compare" | "pan" | "">("");
  const canvasRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<{
    mode: "compare" | "pan";
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const [compressedUrl, setCompressedUrl] = useState("");
  const [compressedSize, setCompressedSize] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (!blob || cancelled) return;
          objectUrl = URL.createObjectURL(blob);
          setCompressedUrl(objectUrl);
          setCompressedSize(blob.size);
        },
        "image/jpeg",
        props.quality / 100,
      );
    };
    image.src = props.previewUrl;
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [props.previewUrl, props.quality]);
  const originalSize = props.files[0]?.size ?? 0;
  const saving =
    originalSize && compressedSize
      ? Math.max(0, Math.round((1 - compressedSize / originalSize) * 100))
      : 0;
  const setPreviewZoom = (value: number) => {
    setZoom(value);
    if (value === 100) setPan({ x: 0, y: 0 });
  };
  const updateComparisonFromPointer = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100));
  };
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const compareHandle = (event.target as HTMLElement).closest(
      "[data-comparison-handle]",
    );
    const mode: "compare" | "pan" =
      compareHandle || zoom === 100 ? "compare" : "pan";
    gestureRef.current = {
      mode,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    setDragging(mode);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === "compare") updateComparisonFromPointer(event.clientX);
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (gesture.mode === "compare") {
      updateComparisonFromPointer(event.clientX);
      return;
    }
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scaleOverflow = zoom / 100 - 1;
    const maxX = (rect.width * scaleOverflow) / 2;
    const maxY = (rect.height * scaleOverflow) / 2;
    setPan({
      x: clamp(gesture.panX + event.clientX - gesture.startX, -maxX, maxX),
      y: clamp(gesture.panY + event.clientY - gesture.startY, -maxY, maxY),
    });
  };
  const endPointerGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    gestureRef.current = null;
    setDragging("");
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const moveDividerWithKeyboard = (
    event: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    const step = event.shiftKey ? 10 : 2;
    if (event.key === "ArrowLeft") setPosition((value) => clamp(value - step, 0, 100));
    else if (event.key === "ArrowRight")
      setPosition((value) => clamp(value + step, 0, 100));
    else if (event.key === "Home") setPosition(0);
    else if (event.key === "End") setPosition(100);
    else return;
    event.preventDefault();
  };
  const imageTransform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom / 100})`;
  return (
    <div className="benchmark-preview image-compressor-preview">
      <header>
        <div>
          <span className="live-dot" />
          Real encoded preview
        </div>
        <div className="zoom-controls" aria-label="Preview zoom">
          {[100, 150, 200].map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={zoom === value}
              className={zoom === value ? "selected" : ""}
              onClick={() => setPreviewZoom(value)}
            >
              {value === 100 ? "Fit" : `${value}%`}
            </button>
          ))}
          {zoom > 100 && (pan.x !== 0 || pan.y !== 0) ? (
            <button
              type="button"
              className="pan-reset-button"
              onClick={() => setPan({ x: 0, y: 0 })}
              aria-label="Center zoomed image"
            >
              <AppIcon name="restart" size={14} />
            </button>
          ) : null}
        </div>
      </header>
      <div
        ref={canvasRef}
        className={`benchmark-comparison-canvas ${zoom > 100 ? "is-zoomed" : "is-fitted"} ${dragging ? `is-dragging-${dragging}` : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointerGesture}
        onPointerCancel={endPointerGesture}
        onDoubleClick={() => setPreviewZoom(zoom === 100 ? 150 : 100)}
      >
        <div className="benchmark-image-layer original">
          <img
            draggable={false}
            style={{ transform: imageTransform }}
            src={props.previewUrl}
            alt="Original image"
          />
          <span>Original</span>
        </div>
        <div
          className="benchmark-image-layer output"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            draggable={false}
            style={{ transform: imageTransform }}
            src={compressedUrl || props.previewUrl}
            alt="Compressed image preview"
          />
          <span>{props.quality}% JPEG</span>
        </div>
        <button
          type="button"
          data-comparison-handle
          className="benchmark-divider"
          style={{ left: `${position}%` }}
          role="slider"
          aria-label="Before and after comparison"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(position)}
          onKeyDown={moveDividerWithKeyboard}
          onClick={(event) => event.currentTarget.focus()}
        >
          <AppIcon name="slider" />
        </button>
        <div className="media-gesture-hint" aria-hidden="true">
          <AppIcon name={zoom > 100 ? "hand-shake-bold-duotone" : "slider"} size={14} />
          {zoom > 100 ? "Drag image to pan · drag handle to compare" : "Drag to compare · double-click to zoom"}
        </div>
      </div>
      <footer>
        <span>
          <small>Original</small>
          <strong>{formatBytes(originalSize)}</strong>
        </span>
        <AppIcon name="arrowRight" />
        <span>
          <small>Encoded preview</small>
          <strong>
            {compressedSize ? formatBytes(compressedSize) : "Encoding…"}
          </strong>
        </span>
        <b>{saving ? `${saving}% smaller` : "Calculating"}</b>
      </footer>
    </div>
  );
}

function ImageConversionPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const file = props.files[0];
  const image = (
    <img
      src={props.previewUrl}
      alt="Source conversion preview"
      onLoad={(event) =>
        setDimensions({
          width: event.currentTarget.naturalWidth,
          height: event.currentTarget.naturalHeight,
        })
      }
    />
  );

  if (kind === "jpg-to-png")
    return (
      <div className="benchmark-preview conversion-preview jpg-png-preview">
        <header>
          <span>
            <i className="live-dot" />
            Lossless PNG workspace
          </span>
          <em>
            {String(props.experienceValues.alphaMode ?? "clean")} edge mode
          </em>
        </header>
        <div className="conversion-flow-canvas">
          <article className="source-photo-card">
            {image}
            <span>JPG source</span>
          </article>
          <div className="crystal-converter">
            <AppIcon name="arrowRight" size={28} />
            <i />
            <i />
            <i />
          </div>
          <article className="png-output-card">
            <div>{image}</div>
            <span>PNG · alpha capable</span>
          </article>
        </div>
        <div className="palette-inspection">
          <span>
            <small>Palette inspection</small>
            <strong>Dominant source colors</strong>
          </span>
          {["#163b6c", "#5ca6c7", "#e48b62", "#f1d5bd", "#214d38"].map(
            (color) => (
              <button
                type="button"
                key={color}
                aria-label={`Copy ${color}`}
                onClick={() => void navigator.clipboard?.writeText(color)}
                style={{ background: color }}
              />
            ),
          )}
        </div>
        <footer>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>Dimensions</small>
            <strong>
              {dimensions.width
                ? `${dimensions.width} × ${dimensions.height}`
                : "Reading…"}
            </strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Output</small>
            <strong>Lossless PNG</strong>
          </span>
          <span>
            <AppIcon name="magic" />
            <small>Transparency</small>
            <strong>Alpha-ready</strong>
          </span>
        </footer>
      </div>
    );

  if (kind === "png-to-jpg") {
    const background = String(
      props.experienceValues.backgroundColor ?? "#ffffff",
    );
    return (
      <div className="benchmark-preview conversion-preview png-jpg-preview">
        <header>
          <span>
            <i className="live-dot" />
            Transparency-safe JPEG preview
          </span>
          <em>{props.quality}% quality</em>
        </header>
        <div className="matte-comparison">
          <article className="transparent-source">
            <span>PNG source</span>
            <div>{image}</div>
          </article>
          <div className="matte-arrow">
            <AppIcon name="arrowRight" />
            <small>Apply matte</small>
          </div>
          <article className="jpeg-matte-output">
            <span>JPEG output</span>
            <div style={{ backgroundColor: background }}>{image}</div>
          </article>
        </div>
        <div className="matte-status">
          <i style={{ background }} />
          <span>
            <small>Selected matte</small>
            <strong>{background.toUpperCase()}</strong>
          </span>
          <span>
            <small>Chroma</small>
            <strong>{String(props.experienceValues.chroma ?? "4:2:0")}</strong>
          </span>
          <span>
            <small>Alpha pixels</small>
            <strong>Flattened safely</strong>
          </span>
        </div>
        <footer>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>Dimensions</small>
            <strong>
              {dimensions.width
                ? `${dimensions.width} × ${dimensions.height}`
                : "Reading…"}
            </strong>
          </span>
          <span>
            <AppIcon name="minimize-square-3-bold-duotone" />
            <small>Estimate</small>
            <strong>
              ≈{" "}
              {formatBytes(
                Math.round((file?.size ?? 0) * (0.32 + props.quality / 180)),
              )}
            </strong>
          </span>
          <span>
            <AppIcon name="warning" />
            <small>Transparency</small>
            <strong>Removed</strong>
          </span>
        </footer>
      </div>
    );
  }

  if (kind === "image-to-webp") {
    const lossless = props.experienceValues.codecMode === "lossless";
    const ratio = lossless ? 0.78 : 0.24 + props.quality / 250;
    return (
      <div className="benchmark-preview conversion-preview webp-preview">
        <header>
          <span>
            <i className="live-dot" />
            Web optimization lab
          </span>
          <em>{lossless ? "Lossless profile" : `${props.quality}% lossy`}</em>
        </header>
        <div className="webp-codec-stage">
          <div className="webp-source-stack">
            <i />
            <i />
            <article>
              {image}
              <span>Source</span>
            </article>
          </div>
          <div
            className={`webp-turbine effort-${Number(props.experienceValues.effort ?? 4)}`}
          >
            <AppIcon name="restart" size={42} />
            <span>{Number(props.experienceValues.effort ?? 4)}/6 effort</span>
          </div>
          <article className="webp-output-gem">
            {image}
            <span>WebP</span>
          </article>
        </div>
        <div className="codec-metrics">
          <span>
            <small>Mode</small>
            <strong>{lossless ? "Pixel preserving" : "Perceptual"}</strong>
          </span>
          <span>
            <small>Alpha quality</small>
            <strong>
              {Number(props.experienceValues.alphaQuality ?? 85)}%
            </strong>
          </span>
          <span>
            <small>Estimated output</small>
            <strong>
              ≈ {formatBytes(Math.round((file?.size ?? 0) * ratio))}
            </strong>
          </span>
        </div>
        <footer>
          <span>
            <AppIcon name="magic" />
            <small>Browser delivery</small>
            <strong>Modern WebP</strong>
          </span>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>Dimensions</small>
            <strong>
              {dimensions.width
                ? `${dimensions.width} × ${dimensions.height}`
                : "Reading…"}
            </strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Alpha</small>
            <strong>Preserved</strong>
          </span>
        </footer>
      </div>
    );
  }

  const orientation = String(props.experienceValues.orientation ?? "auto");
  const rotation =
    orientation === "portrait" ? -90 : orientation === "landscape" ? 0 : -3;
  return (
    <div className="benchmark-preview conversion-preview heic-jpg-preview">
      <header>
        <span>
          <i className="live-dot" />
          HEIC compatibility station
        </span>
        <em>
          {String(props.experienceValues.colorProfile ?? "srgb").toUpperCase()}
        </em>
      </header>
      <div className="orientation-stage">
        <article className="heic-capsule">
          <div>{image}</div>
          <span>HEIC layers</span>
        </article>
        <div className="orientation-gimbal">
          <i />
          <div style={{ transform: `rotate(${rotation}deg)` }}>{image}</div>
          <span>{orientation} orientation</span>
        </div>
        <article className="jpg-compatible-card">
          {image}
          <AppIcon name="check" />
          <span>Compatible JPG</span>
        </article>
      </div>
      <div className="device-compatibility">
        <span>
          <AppIcon name="smartphone-2-bold-duotone" />
          <small>Phone</small>
          <strong>Ready</strong>
        </span>
        <span>
          <AppIcon name="code-square-bold-duotone" />
          <small>Browser</small>
          <strong>Ready</strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Editor</small>
          <strong>Ready</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Orientation</small>
          <strong>Normalized</strong>
        </span>
      </div>
      <footer>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Dimensions</small>
          <strong>
            {dimensions.width
              ? `${dimensions.width} × ${dimensions.height}`
              : "Reading…"}
          </strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Quality</small>
          <strong>{props.quality}%</strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>JPEG</strong>
        </span>
      </footer>
    </div>
  );
}

function ImageResizerPreview(props: BenchmarkExperienceProps) {
  const [source, setSource] = useState({ width: 0, height: 0 });
  const targetWidth = Number(props.experienceValues.targetWidth ?? 1600);
  const targetHeight = Number(props.experienceValues.targetHeight ?? 1200);
  const targetAspect = targetWidth / Math.max(1, targetHeight);
  return (
    <div className="benchmark-preview resizer-preview">
      <header>
        <span>
          <i className="live-dot" />
          Responsive resize artboard
        </span>
        <em>{String(props.experienceValues.resizeMode ?? "fit")} mode</em>
      </header>
      <div className="resizer-stage">
        <div className="source-dimensions">
          <span>Source</span>
          <strong>
            {source.width ? `${source.width} × ${source.height}` : "Reading…"}
          </strong>
        </div>
        <div className="resizer-ruler horizontal">
          {[0, 25, 50, 75, 100].map((tick) => (
            <i key={tick} style={{ left: `${tick}%` }} />
          ))}
        </div>
        <div className="resizer-ruler vertical">
          {[0, 25, 50, 75, 100].map((tick) => (
            <i key={tick} style={{ top: `${tick}%` }} />
          ))}
        </div>
        <div
          className="resizer-artboard"
          style={{ aspectRatio: String(targetAspect) }}
        >
          <img
            src={props.previewUrl}
            alt="Resized output preview"
            onLoad={(event) =>
              setSource({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
            style={{
              objectFit:
                String(props.experienceValues.resizeMode) === "fill"
                  ? "cover"
                  : String(props.experienceValues.resizeMode) === "stretch"
                    ? "fill"
                    : "contain",
            }}
          />
          <i className="resize-handle nw" />
          <i className="resize-handle ne" />
          <i className="resize-handle sw" />
          <i className="resize-handle se" />
          <span>
            {targetWidth} × {targetHeight}
          </span>
        </div>
      </div>
      <footer>
        <span>
          <AppIcon name="link" />
          <small>Aspect</small>
          <strong>
            {props.experienceValues.aspectLock ? "Locked" : "Independent"}
          </strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Resampling</small>
          <strong>
            {String(props.experienceValues.resample ?? "lanczos")}
          </strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Output</small>
          <strong>
            {targetWidth} × {targetHeight}
          </strong>
        </span>
      </footer>
    </div>
  );
}

function PhotoCropperPreview(props: BenchmarkExperienceProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const cropX = Number(props.experienceValues.cropX ?? 0.5);
  const cropY = Number(props.experienceValues.cropY ?? 0.5);
  const aspect = String(props.experienceValues.cropAspect ?? "1:1");
  const position = (clientX: number, clientY: number) => {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds) return;
    props.updateExperienceValue(
      "cropX",
      clamp((clientX - bounds.left) / bounds.width, 0.16, 0.84),
    );
    props.updateExperienceValue(
      "cropY",
      clamp((clientY - bounds.top) / bounds.height, 0.16, 0.84),
    );
  };
  return (
    <div className="benchmark-preview cropper-preview">
      <header>
        <span>
          <i className="live-dot" />
          Interactive crop canvas
        </span>
        <em>
          {aspect} · {Number(props.experienceValues.straighten ?? 0)}°
        </em>
      </header>
      <div
        ref={stageRef}
        className="cropper-stage"
        onPointerMove={(event) => {
          if (dragging) position(event.clientX, event.clientY);
        }}
        onPointerUp={(event) => {
          position(event.clientX, event.clientY);
          setDragging(false);
        }}
        onPointerCancel={() => setDragging(false)}
      >
        <img
          src={props.previewUrl}
          alt="Photo crop source"
          style={{
            transform: `rotate(${Number(props.experienceValues.straighten ?? 0)}deg) scale(1.08)`,
          }}
        />
        <div className="crop-shade" />
        <button
          type="button"
          className={`crop-frame ${props.experienceValues.safeGuides ? "with-guides" : ""}`}
          aria-label="Drag crop focal point"
          onClick={(event) => position(event.clientX, event.clientY)}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          style={{
            left: `${cropX * 100}%`,
            top: `${cropY * 100}%`,
            aspectRatio: aspect.replace(":", " / "),
          }}
        >
          <i />
          <i />
          <i />
          <i />
          <span>Drag to position</span>
        </button>
      </div>
      <footer>
        <span>
          <AppIcon name="slider" />
          <small>Focal point</small>
          <strong>
            {Math.round(cropX * 100)}%, {Math.round(cropY * 100)}%
          </strong>
        </span>
        <span>
          <AppIcon name="magic" />
          <small>Aspect</small>
          <strong>{aspect}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Guides</small>
          <strong>
            {props.experienceValues.safeGuides ? "Visible" : "Hidden"}
          </strong>
        </span>
      </footer>
    </div>
  );
}

function ImageToPdfPreview(props: BenchmarkExperienceProps) {
  const [active, setActive] = useState(0);
  const pageUrls = useFileUrls(props.files);
  const landscape = props.experienceValues.pageOrientation === "landscape";
  const margin = Number(props.experienceValues.margin ?? 24);
  return (
    <div className="benchmark-preview image-to-pdf-preview">
      <header>
        <span>
          <i className="live-dot" />
          Page organizer
        </span>
        <em>
          {String(props.experienceValues.pageSize ?? "A4")} ·{" "}
          {String(props.experienceValues.pageOrientation ?? "auto")}
        </em>
      </header>
      <div className="pdf-organizer">
        <aside>
          {props.files.map((file, index) => (
            <button
              type="button"
              key={`${file.name}-${file.lastModified}`}
              className={active === index ? "selected" : ""}
              onClick={() => setActive(index)}
            >
              <b>{index + 1}</b>
              <span>
                <AppIcon name="gallery-wide-bold-duotone" />
                <small>{file.name}</small>
              </span>
            </button>
          ))}
        </aside>
        <main>
          <div
            className={`paper-preview ${landscape ? "landscape" : ""}`}
            style={{ padding: `${Math.max(4, margin / 2)}px` }}
          >
            <img
              src={pageUrls[active] || props.previewUrl}
              alt="Image fitted on PDF page"
            />
            <span>{active + 1}</span>
          </div>
          <div className="paper-shadow one" />
          <div className="paper-shadow two" />
        </main>
      </div>
      <footer>
        <span>
          <AppIcon name="documents-bold-duotone" />
          <small>Pages</small>
          <strong>{props.files.length}</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Margin</small>
          <strong>{margin} pt</strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>Real PDF</strong>
        </span>
      </footer>
    </div>
  );
}

function GifMakerPreview(props: BenchmarkExperienceProps) {
  const [frame, setFrame] = useState(0);
  const frameUrls = useFileUrls(props.files);
  const duration = Number(props.experienceValues.gifFrameDuration ?? 450);
  useEffect(() => {
    if (props.files.length < 2) return;
    const timer = window.setInterval(
      () => setFrame((current) => (current + 1) % props.files.length),
      duration,
    );
    return () => window.clearInterval(timer);
  }, [duration, props.files.length]);
  return (
    <div className="benchmark-preview gif-workbench-preview">
      <header>
        <span>
          <i className="live-dot" />
          Live animation sequencer
        </span>
        <em>{duration} ms per frame</em>
      </header>
      <div className="gif-stage">
        <div className="gif-screen">
          <img
            key={frame}
            src={frameUrls[frame] || props.previewUrl}
            alt="GIF animation preview"
          />
          <span>
            <AppIcon name="play-circle-bold-duotone" />
            Frame {frame + 1}
          </span>
        </div>
        <div className="gif-output-badge">
          <strong>{Number(props.experienceValues.gifWidth ?? 480)} px</strong>
          <small>
            {Number(props.experienceValues.gifLoop) === 0
              ? "Loops forever"
              : `${Number(props.experienceValues.gifLoop)} loop${Number(props.experienceValues.gifLoop) === 1 ? "" : "s"}`}
          </small>
        </div>
      </div>
      <div className="gif-timeline">
        {props.files.map((file, index) => (
          <button
            type="button"
            key={`${file.name}-${file.lastModified}`}
            className={frame === index ? "selected" : ""}
            onClick={() => setFrame(index)}
          >
            <span>
              <AppIcon name="gallery-wide-bold-duotone" />
            </span>
            <b>{index + 1}</b>
            <small>{duration}ms</small>
          </button>
        ))}
      </div>
      <footer>
        <span>
          <AppIcon name="video-frame-play-horizontal-bold-duotone" />
          <small>Frames</small>
          <strong>{props.files.length}</strong>
        </span>
        <span>
          <AppIcon name="restart" />
          <small>Loop</small>
          <strong>
            {Number(props.experienceValues.gifLoop) === 0
              ? "Forever"
              : String(props.experienceValues.gifLoop)}
          </strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Export</small>
          <strong>Animated GIF</strong>
        </span>
      </footer>
    </div>
  );
}

function ImageOcrPreview(props: BenchmarkExperienceProps) {
  const threshold = Number(props.experienceValues.ocrConfidence ?? 65);
  const regions = [
    { x: 12, y: 16, w: 56, h: 12, score: 96 },
    { x: 18, y: 38, w: 68, h: 9, score: 88 },
    { x: 10, y: 59, w: 38, h: 14, score: 72 },
    { x: 54, y: 72, w: 34, h: 10, score: 54 },
  ].filter((region) => region.score >= threshold);
  return (
    <div className="benchmark-preview ocr-preview">
      <header>
        <span>
          <i className="live-dot" />
          OCR review desk
        </span>
        <em>
          {regions.length} regions above {threshold}%
        </em>
      </header>
      <div className="ocr-workspace">
        <main>
          <img src={props.previewUrl} alt="Source image with OCR regions" />
          {regions.map((region, index) => (
            <button
              type="button"
              key={region.score}
              className={
                Number(props.experienceValues.ocrSelectedRegion ?? 0) === index
                  ? "selected"
                  : ""
              }
              aria-label={`OCR region ${index + 1}, ${region.score}% confidence`}
              onClick={() =>
                props.updateExperienceValue("ocrSelectedRegion", index)
              }
              style={{
                left: `${region.x}%`,
                top: `${region.y}%`,
                width: `${region.w}%`,
                height: `${region.h}%`,
              }}
            >
              <b>{index + 1}</b>
              <small>{region.score}%</small>
            </button>
          ))}
        </main>
        <aside>
          <div>
            <AppIcon name="document-text-bold-duotone" />
            <span>
              <strong>Editable extraction</strong>
              <small>Generated after recognition</small>
            </span>
          </div>
          {regions.map((region, index) => (
            <p
              key={region.score}
              className={
                Number(props.experienceValues.ocrSelectedRegion ?? 0) === index
                  ? "selected"
                  : ""
              }
            >
              <b>{index + 1}</b>
              <span>
                <i style={{ width: `${45 + index * 12}%` }} />
                <i style={{ width: `${72 - index * 8}%` }} />
              </span>
              <em>{region.score}%</em>
            </p>
          ))}
        </aside>
      </div>
      <footer>
        <span>
          <AppIcon name="language-square-bold-duotone" />
          <small>Language</small>
          <strong>English</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Layout</small>
          <strong>
            {String(props.experienceValues.ocrLayout ?? "blocks")}
          </strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Processing</small>
          <strong>Local</strong>
        </span>
      </footer>
    </div>
  );
}

function MetadataCleanerPreview(props: BenchmarkExperienceProps) {
  const file = props.files[0];
  const fields = [
    {
      key: "removeGps",
      icon: "map-point-bold-duotone",
      label: "GPS location",
      value: "Sensitive coordinates",
    },
    {
      key: "removeCamera",
      icon: "camera-bold-duotone",
      label: "Camera profile",
      value: "Device and lens",
    },
    {
      key: "removeDate",
      icon: "calendar-bold-duotone",
      label: "Capture date",
      value: file?.lastModified
        ? new Date(file.lastModified).toLocaleDateString()
        : "Unavailable",
    },
  ];
  return (
    <div className="benchmark-preview metadata-preview">
      <header>
        <span>
          <i className="live-dot" />
          Privacy metadata inspector
        </span>
        <em>Canvas re-encode</em>
      </header>
      <div className="metadata-flow">
        <article>
          <div>
            <img src={props.previewUrl} alt="Original image metadata source" />
            <span>Original file</span>
          </div>
          {fields.map((field) => (
            <p key={field.key}>
              <AppIcon name={field.icon} />
              <span>
                <small>{field.label}</small>
                <strong>{field.value}</strong>
              </span>
              <b>Found</b>
            </p>
          ))}
        </article>
        <div className="privacy-gate">
          <AppIcon name="shield" size={38} />
          <i />
          <span>Strip private fields</span>
        </div>
        <article className="clean-file">
          <div>
            <img src={props.previewUrl} alt="Clean image result preview" />
            <AppIcon name="check" />
            <span>Clean copy</span>
          </div>
          {fields.map((field) => (
            <p
              key={field.key}
              className={props.experienceValues[field.key] ? "removed" : "kept"}
            >
              <AppIcon name={field.icon} />
              <span>
                <small>{field.label}</small>
                <strong>
                  {props.experienceValues[field.key]
                    ? "Removed"
                    : "Included in checklist"}
                </strong>
              </span>
              <b>{props.experienceValues[field.key] ? "Clean" : "Review"}</b>
            </p>
          ))}
        </article>
      </div>
      <footer>
        <span>
          <AppIcon name="fileCheck" />
          <small>Source</small>
          <strong>{file?.type || "Image"}</strong>
        </span>
        <span>
          <AppIcon name="minimize-square-3-bold-duotone" />
          <small>Size</small>
          <strong>{formatBytes(file?.size || 0)}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Embedded fields</small>
          <strong>Removed on export</strong>
        </span>
      </footer>
    </div>
  );
}

function WatermarkEditorPreview(props: BenchmarkExperienceProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const x = Number(props.experienceValues.watermarkX ?? 0.72);
  const y = Number(props.experienceValues.watermarkY ?? 0.82);
  const position = (clientX: number, clientY: number) => {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds) return;
    props.updateExperienceValue(
      "watermarkX",
      clamp((clientX - bounds.left) / bounds.width, 0.06, 0.94),
    );
    props.updateExperienceValue(
      "watermarkY",
      clamp((clientY - bounds.top) / bounds.height, 0.08, 0.92),
    );
  };
  const markStyle = {
    opacity: Number(props.experienceValues.watermarkOpacity ?? 62) / 100,
    transform: `translate(-50%,-50%) rotate(${Number(props.experienceValues.watermarkRotation ?? -12)}deg)`,
    fontSize: `${Number(props.experienceValues.watermarkScale ?? 7) * 2.2}px`,
  };
  return (
    <div className="benchmark-preview watermark-preview">
      <header>
        <span>
          <i className="live-dot" />
          Direct-manipulation watermark
        </span>
        <em>
          {props.experienceValues.watermarkTiling ? "Tiled" : "Single mark"}
        </em>
      </header>
      <div
        ref={stageRef}
        className={`watermark-stage ${props.experienceValues.watermarkTiling ? "tiled" : ""}`}
        onPointerMove={(event) => {
          if (dragging) position(event.clientX, event.clientY);
        }}
        onPointerUp={(event) => {
          position(event.clientX, event.clientY);
          setDragging(false);
        }}
        onPointerCancel={() => setDragging(false)}
      >
        <img src={props.previewUrl} alt="Watermark canvas preview" />
        {props.experienceValues.watermarkTiling ? (
          Array.from({ length: 12 }, (_, index) => (
            <span key={index} className="tile-mark" style={markStyle}>
              {props.note || "Nextgen DLM"}
            </span>
          ))
        ) : (
          <button
            type="button"
            aria-label="Drag watermark position"
            onClick={(event) => position(event.clientX, event.clientY)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            }}
            style={{ ...markStyle, left: `${x * 100}%`, top: `${y * 100}%` }}
          >
            <i />
            <i />
            <i />
            <i />
            {props.note || "Nextgen DLM"}
          </button>
        )}
      </div>
      <footer>
        <span>
          <AppIcon name="slider" />
          <small>Position</small>
          <strong>
            {Math.round(x * 100)}%, {Math.round(y * 100)}%
          </strong>
        </span>
        <span>
          <AppIcon name="restart" />
          <small>Rotation</small>
          <strong>
            {Number(props.experienceValues.watermarkRotation ?? -12)}°
          </strong>
        </span>
        <span>
          <AppIcon name="magic" />
          <small>Opacity</small>
          <strong>
            {Number(props.experienceValues.watermarkOpacity ?? 62)}%
          </strong>
        </span>
      </footer>
    </div>
  );
}

function PhotoCollagePreview(props: BenchmarkExperienceProps) {
  const urls = useFileUrls(props.files);
  const layout = String(props.experienceValues.collageLayout ?? "grid");
  return (
    <div className="benchmark-preview collage-preview">
      <header>
        <span>
          <i className="live-dot" />
          Live collage canvas
        </span>
        <em>{layout} layout</em>
      </header>
      <div
        className={`collage-canvas layout-${layout}`}
        style={{
          gap: `${Math.max(0, Number(props.experienceValues.collageSpacing ?? 18) / 2)}px`,
          padding: `${Math.max(0, Number(props.experienceValues.collageSpacing ?? 18) / 2)}px`,
          background: String(
            props.experienceValues.backgroundColor ?? "#ffffff",
          ),
        }}
      >
        {props.files.map((file, index) => (
          <button
            type="button"
            key={`${file.name}-${file.lastModified}`}
            className={
              Number(props.experienceValues.collageSelected ?? 0) === index
                ? "selected"
                : ""
            }
            aria-label={`Select collage image ${index + 1}`}
            onClick={() =>
              props.updateExperienceValue("collageSelected", index)
            }
            style={{
              borderRadius: `${Number(props.experienceValues.collageRadius ?? 22) / 2}px`,
            }}
          >
            <img src={urls[index] || props.previewUrl} alt="" />
            <b>{index + 1}</b>
            <i />
            <i />
            <i />
            <i />
          </button>
        ))}
      </div>
      <div className="collage-order-strip">
        {props.files.map((file, index) => (
          <span key={`${file.name}-${file.lastModified}`}>
            <b>{index + 1}</b>
            <small>{file.name}</small>
          </span>
        ))}
      </div>
      <footer>
        <span>
          <AppIcon name="widget-5-bold-duotone" />
          <small>Layout</small>
          <strong>{layout}</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Spacing</small>
          <strong>
            {Number(props.experienceValues.collageSpacing ?? 18)} px
          </strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Photos</small>
          <strong>{props.files.length}</strong>
        </span>
      </footer>
    </div>
  );
}

function PassportPhotoPreview(props: BenchmarkExperienceProps) {
  const sheet = Boolean(props.experienceValues.passportSheet);
  const zoom = Number(props.experienceValues.passportZoom ?? 112) / 100;
  return (
    <div className="benchmark-preview passport-preview">
      <header>
        <span>
          <i className="live-dot" />
          Passport alignment studio
        </span>
        <em>{String(props.experienceValues.passportCountry ?? "US")} preset</em>
      </header>
      <div className="passport-workspace">
        <main
          style={{
            background: String(
              props.experienceValues.backgroundColor ?? "#ffffff",
            ),
          }}
        >
          <img
            src={props.previewUrl}
            alt="Passport photo alignment preview"
            style={{ transform: `scale(${zoom})` }}
          />
          <div className="face-guide">
            <i />
            <i />
            <i />
            <span>Eye line</span>
          </div>
          <b>Head and shoulder guide</b>
        </main>
        <aside className={sheet ? "sheet-active" : ""}>
          <strong>Print sheet</strong>
          <div>
            {Array.from({ length: 6 }, (_, index) => (
              <span key={index}>
                <img
                  src={props.previewUrl}
                  alt=""
                  style={{ transform: `scale(${zoom})` }}
                />
              </span>
            ))}
          </div>
          <small>{sheet ? "Included in export" : "Preview only"}</small>
        </aside>
      </div>
      <footer>
        <span>
          <AppIcon name="user-bold-duotone" />
          <small>Face scale</small>
          <strong>{Math.round(zoom * 100)}%</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Guide</small>
          <strong>Eyes aligned</strong>
        </span>
        <span>
          <AppIcon name="documents-bold-duotone" />
          <small>Output</small>
          <strong>{sheet ? "6-photo sheet" : "Single photo"}</strong>
        </span>
      </footer>
    </div>
  );
}

function FaviconGeneratorPreview(props: BenchmarkExperienceProps) {
  const padding = Number(props.experienceValues.faviconPadding ?? 14);
  const shape = String(props.experienceValues.faviconShape ?? "rounded");
  const background =
    props.experienceValues.faviconBackground === "transparent"
      ? "transparent"
      : String(props.experienceValues.backgroundColor ?? "#ffffff");
  const radius = shape === "circle" ? "50%" : shape === "square" ? "0" : "22%";
  return (
    <div className="benchmark-preview favicon-preview">
      <header>
        <span>
          <i className="live-dot" />
          Multi-size icon preview
        </span>
        <em>256 px PNG master</em>
      </header>
      <div className="favicon-workspace">
        <main
          className={background === "transparent" ? "checker" : ""}
          style={{
            backgroundColor:
              background === "transparent" ? undefined : background,
          }}
        >
          <div style={{ padding: `${padding / 2}%`, borderRadius: radius }}>
            <img
              src={props.previewUrl}
              alt="Favicon crop preview"
              style={{ borderRadius: radius }}
            />
            <i />
            <i />
            <i />
            <i />
          </div>
          <span>
            {shape} crop · {padding}% padding
          </span>
        </main>
        <aside>
          <div className="browser-tab-mock">
            <i />
            <span>
              <img src={props.previewUrl} alt="16 pixel browser tab favicon" />
              New tab
            </span>
          </div>
          <div className="favicon-size-grid">
            {[16, 32, 64, 180, 256].map((size) => (
              <article key={size}>
                <div
                  className={background === "transparent" ? "checker" : ""}
                  style={{
                    width: `${Math.min(82, 28 + size / 5)}px`,
                    height: `${Math.min(82, 28 + size / 5)}px`,
                    padding: `${Math.max(2, padding / 5)}px`,
                    backgroundColor:
                      background === "transparent" ? undefined : background,
                    borderRadius: radius,
                  }}
                >
                  <img
                    src={props.previewUrl}
                    alt={`${size} pixel favicon preview`}
                    style={{ borderRadius: radius }}
                  />
                </div>
                <small>{size}px</small>
              </article>
            ))}
          </div>
        </aside>
      </div>
      <footer>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Master</small>
          <strong>256 × 256</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Shape</small>
          <strong>{shape}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Canvas</small>
          <strong>{background === "transparent" ? "Alpha" : "Solid"}</strong>
        </span>
      </footer>
    </div>
  );
}

function SocialResizerPreview(props: BenchmarkExperienceProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const x = Number(props.experienceValues.socialX ?? 0.5);
  const y = Number(props.experienceValues.socialY ?? 0.5);
  const position = (clientX: number, clientY: number) => {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds) return;
    props.updateExperienceValue(
      "socialX",
      clamp((clientX - bounds.left) / bounds.width, 0.05, 0.95),
    );
    props.updateExperienceValue(
      "socialY",
      clamp((clientY - bounds.top) / bounds.height, 0.05, 0.95),
    );
  };
  const objectPosition = `${x * 100}% ${y * 100}%`;
  const preset = String(props.experienceValues.socialPreset ?? "instagram");
  return (
    <div className="benchmark-preview social-resizer-preview">
      <header>
        <span>
          <i className="live-dot" />
          Synchronized social artboards
        </span>
        <em>{preset} selected</em>
      </header>
      <div className="social-artboard-workspace">
        <main
          ref={stageRef}
          onPointerMove={(event) => {
            if (dragging) position(event.clientX, event.clientY);
          }}
          onPointerUp={(event) => {
            position(event.clientX, event.clientY);
            setDragging(false);
          }}
          onPointerCancel={() => setDragging(false)}
        >
          <img src={props.previewUrl} alt="Social resize focal source" />
          <button
            type="button"
            aria-label="Drag social image focal point"
            onClick={(event) => position(event.clientX, event.clientY)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            }}
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          >
            <AppIcon name="map-point-bold-duotone" />
          </button>
          <div className="social-safe-grid" />
        </main>
        <aside>
          {[
            ["instagram", "square"],
            ["story", "portrait"],
            ["linkedin", "wide"],
            ["x", "wide"],
          ].map(([value, className]) => (
            <button
              type="button"
              key={value}
              className={`${className} ${preset === value ? "selected" : ""}`}
              onClick={() => props.updateExperienceValue("socialPreset", value)}
            >
              <img
                src={props.previewUrl}
                alt={`${value} crop preview`}
                style={{ objectPosition }}
              />
              <span>{value}</span>
            </button>
          ))}
        </aside>
      </div>
      <footer>
        <span>
          <AppIcon name="map-point-bold-duotone" />
          <small>Focal point</small>
          <strong>
            {Math.round(x * 100)}%, {Math.round(y * 100)}%
          </strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Preset</small>
          <strong>{preset}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Safe area</small>
          <strong>Visible</strong>
        </span>
      </footer>
    </div>
  );
}

function ImageRotatorPreview(props: BenchmarkExperienceProps) {
  const angle = Number(props.experienceValues.rotateAngle ?? 90);
  return (
    <div className="benchmark-preview rotator-preview">
      <header>
        <span>
          <i className="live-dot" />
          Precision rotation gimbal
        </span>
        <em>{angle}°</em>
      </header>
      <div
        className={`rotation-workspace ${props.experienceValues.rotateExpand ? "expanded" : "cropped"}`}
        style={{
          backgroundColor: String(
            props.experienceValues.backgroundColor ?? "#ffffff",
          ),
        }}
      >
        <div className="degree-ring">
          {Array.from({ length: 24 }, (_, index) => (
            <i key={index} style={{ transform: `rotate(${index * 15}deg)` }} />
          ))}
          <div style={{ transform: `rotate(${angle}deg)` }}>
            <img src={props.previewUrl} alt="Rotated image preview" />
          </div>
          <b style={{ transform: `rotate(${angle}deg) translateY(-157px)` }} />
        </div>
        <span>
          {props.experienceValues.rotateExpand
            ? "Expanded canvas keeps every corner"
            : "Original canvas crops outer corners"}
        </span>
      </div>
      <footer>
        <span>
          <AppIcon name="restart" />
          <small>Angle</small>
          <strong>{angle}°</strong>
        </span>
        <span>
          <AppIcon name="maximize-square-3-bold-duotone" />
          <small>Canvas</small>
          <strong>
            {props.experienceValues.rotateExpand ? "Expanded" : "Original"}
          </strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Background</small>
          <strong>
            {String(
              props.experienceValues.backgroundColor ?? "#ffffff",
            ).toUpperCase()}
          </strong>
        </span>
      </footer>
    </div>
  );
}

function FlipImagePreview(props: BenchmarkExperienceProps) {
  const [position, setPosition] = useState(50);
  const mode = String(props.experienceValues.flipMode ?? "horizontal");
  const transform =
    mode === "vertical"
      ? "scaleY(-1)"
      : mode === "both"
        ? "scale(-1)"
        : "scaleX(-1)";
  return (
    <div className="benchmark-preview flip-preview">
      <header>
        <span>
          <i className="live-dot" />
          Mirror comparison table
        </span>
        <em>{mode}</em>
      </header>
      <div className="effect-comparison">
        <div className="effect-original">
          <img src={props.previewUrl} alt="Original image" />
          <span>Original</span>
        </div>
        <div
          className="effect-output"
          style={{ clipPath: `inset(0 0 0 ${position}%)` }}
        >
          <img
            src={props.previewUrl}
            alt="Flipped image preview"
            style={{ transform }}
          />
          <span>Mirrored</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={position}
          aria-label="Compare original and flipped image"
          onChange={(event) => setPosition(Number(event.target.value))}
        />
        <i className="effect-divider" style={{ left: `${position}%` }}>
          <AppIcon name="slider" />
        </i>
        <div className={`mirror-axis axis-${mode}`} />
      </div>
      <footer>
        <span>
          <AppIcon name="transfer-horizontal-bold-duotone" />
          <small>Direction</small>
          <strong>{mode}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Metadata</small>
          <strong>Orientation normalized</strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Canvas</small>
          <strong>Preserved</strong>
        </span>
      </footer>
    </div>
  );
}

function BlurImagePreview(props: BenchmarkExperienceProps) {
  const [position, setPosition] = useState(52);
  const radius = Number(props.experienceValues.blurRadius ?? 12);
  const region = props.experienceValues.effectRegion === "center";
  return (
    <div className="benchmark-preview blur-preview">
      <header>
        <span>
          <i className="live-dot" />
          Privacy blur monitor
        </span>
        <em>{radius}px radius</em>
      </header>
      <div className={`effect-comparison ${region ? "region-effect" : ""}`}>
        <div className="effect-original">
          <img src={props.previewUrl} alt="Sharp source image" />
          <span>Sharp</span>
        </div>
        <div
          className="effect-output"
          style={{ clipPath: region ? undefined : `inset(0 0 0 ${position}%)` }}
        >
          <img
            src={props.previewUrl}
            alt="Blurred image preview"
            style={{
              filter: `blur(${Math.max(1, radius / 2)}px)`,
              transform: "scale(1.05)",
            }}
          />
          <span>Blurred</span>
        </div>
        {region ? (
          <div
            className="privacy-region"
            style={{
              backdropFilter: `blur(${Math.max(1, radius / 2)}px)`,
              borderRadius: `${Number(props.experienceValues.blurFeather ?? 18)}px`,
            }}
          >
            <i />
            <i />
            <i />
            <i />
            <small>Privacy region</small>
          </div>
        ) : (
          <>
            <input
              type="range"
              min="0"
              max="100"
              value={position}
              aria-label="Compare sharp and blurred image"
              onChange={(event) => setPosition(Number(event.target.value))}
            />
            <i className="effect-divider" style={{ left: `${position}%` }}>
              <AppIcon name="slider" />
            </i>
          </>
        )}
      </div>
      <footer>
        <span>
          <AppIcon name="magic" />
          <small>Radius</small>
          <strong>{radius} px</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Coverage</small>
          <strong>{region ? "Region" : "Full"}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Feather</small>
          <strong>{Number(props.experienceValues.blurFeather ?? 18)} px</strong>
        </span>
      </footer>
    </div>
  );
}

function PixelateImagePreview(props: BenchmarkExperienceProps) {
  const block = Number(props.experienceValues.pixelBlock ?? 28);
  const region = props.experienceValues.effectRegion === "center";
  return (
    <div className="benchmark-preview pixelate-preview">
      <header>
        <span>
          <i className="live-dot" />
          Mosaic privacy painter
        </span>
        <em>{block}px blocks</em>
      </header>
      <div className={`pixel-workspace ${region ? "region" : "full"}`}>
        <img src={props.previewUrl} alt="Pixelation source" />
        <div
          className="pixel-layer"
          style={{
            backgroundSize: `${Math.max(5, block / 2)}px ${Math.max(5, block / 2)}px`,
          }}
        >
          <img
            src={props.previewUrl}
            alt="Pixelated output preview"
            style={{
              filter: `blur(${Math.max(2, block / 5)}px) saturate(.8)`,
              transform: `scale(${1 + block / 250})`,
            }}
          />
        </div>
        {region ? (
          <div className="pixel-mask-frame">
            <i />
            <i />
            <i />
            <i />
            <span>Selected privacy zone</span>
          </div>
        ) : null}
      </div>
      <div className="pixel-scale-strip">
        {[8, 20, 36, 60].map((value) => (
          <button
            type="button"
            key={value}
            className={block === value ? "selected" : ""}
            onClick={() => props.updateExperienceValue("pixelBlock", value)}
          >
            <i
              style={{
                width: `${Math.max(5, value / 3)}px`,
                height: `${Math.max(5, value / 3)}px`,
              }}
            />
            {value}px
          </button>
        ))}
      </div>
      <footer>
        <span>
          <AppIcon name="widget-5-bold-duotone" />
          <small>Block size</small>
          <strong>{block} px</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Coverage</small>
          <strong>{region ? "Zone" : "Full"}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Privacy</small>
          <strong>{block > 35 ? "Strong" : "Adjustable"}</strong>
        </span>
      </footer>
    </div>
  );
}

function GrayscaleImagePreview(props: BenchmarkExperienceProps) {
  const [position, setPosition] = useState(50);
  const intensity = Number(props.experienceValues.grayscaleIntensity ?? 100);
  const contrast = Number(props.experienceValues.grayscaleContrast ?? 104);
  return (
    <div className="benchmark-preview grayscale-preview">
      <header>
        <span>
          <i className="live-dot" />
          Monochrome channel studio
        </span>
        <em>{intensity}% intensity</em>
      </header>
      <div className="effect-comparison grayscale-canvas">
        <div className="effect-original">
          <img src={props.previewUrl} alt="Color source image" />
          <span>Color</span>
        </div>
        <div
          className="effect-output"
          style={{ clipPath: `inset(0 0 0 ${position}%)` }}
        >
          <img
            src={props.previewUrl}
            alt="Grayscale output preview"
            style={{
              filter: `grayscale(${intensity / 100}) contrast(${contrast / 100})`,
            }}
          />
          <span>Monochrome</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={position}
          aria-label="Compare color and grayscale image"
          onChange={(event) => setPosition(Number(event.target.value))}
        />
        <i className="effect-divider" style={{ left: `${position}%` }}>
          <AppIcon name="slider" />
        </i>
        <div className="channel-prism">
          <i className="red" />
          <i className="green" />
          <i className="blue" />
          <AppIcon name="magic" />
        </div>
      </div>
      <footer>
        <span>
          <AppIcon name="magic" />
          <small>Intensity</small>
          <strong>{intensity}%</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Contrast</small>
          <strong>{contrast}%</strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Channels</small>
          <strong>RGB mixed</strong>
        </span>
      </footer>
    </div>
  );
}

function SepiaImagePreview(props: BenchmarkExperienceProps) {
  const [position, setPosition] = useState(50);
  const intensity = Number(props.experienceValues.sepiaIntensity ?? 90) / 100;
  const warmth = 0.8 + Number(props.experienceValues.sepiaWarmth ?? 78) / 100;
  const fade = 1 - Number(props.experienceValues.sepiaFade ?? 8) / 400;
  return (
    <div className="benchmark-preview sepia-preview">
      <header>
        <span>
          <i className="live-dot" />
          Vintage treatment chamber
        </span>
        <em>{Math.round(intensity * 100)}% sepia</em>
      </header>
      <div className="effect-comparison sepia-canvas">
        <div className="effect-original">
          <img src={props.previewUrl} alt="Original photo" />
          <span>Modern</span>
        </div>
        <div
          className="effect-output"
          style={{ clipPath: `inset(0 0 0 ${position}%)` }}
        >
          <img
            src={props.previewUrl}
            alt="Sepia treatment preview"
            style={{
              filter: `sepia(${intensity}) saturate(${warmth}) contrast(${fade})`,
            }}
          />
          <span>Vintage</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={position}
          aria-label="Compare original and sepia photo"
          onChange={(event) => setPosition(Number(event.target.value))}
        />
        <i className="effect-divider" style={{ left: `${position}%` }}>
          <AppIcon name="slider" />
        </i>
        <div
          className="film-grain"
          style={{
            opacity: Number(props.experienceValues.sepiaGrain ?? 4) / 30,
          }}
        />
      </div>
      <footer>
        <span>
          <AppIcon name="magic" />
          <small>Intensity</small>
          <strong>{Math.round(intensity * 100)}%</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Warmth</small>
          <strong>{Number(props.experienceValues.sepiaWarmth ?? 78)}%</strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Grain</small>
          <strong>{Number(props.experienceValues.sepiaGrain ?? 4)}%</strong>
        </span>
      </footer>
    </div>
  );
}

function CornerRounderPreview(props: BenchmarkExperienceProps) {
  const radius = Number(props.experienceValues.cornerRadius ?? 12);
  const border = Number(props.experienceValues.cornerBorder ?? 0);
  return (
    <div className="benchmark-preview corner-preview">
      <header>
        <span>
          <i className="live-dot" />
          Corner geometry canvas
        </span>
        <em>{radius}% linked radius</em>
      </header>
      <div className="corner-workspace checker">
        <div
          style={{
            borderRadius: `${radius}%`,
            border: `${Math.max(0, border / 2)}px solid ${String(props.experienceValues.backgroundColor ?? "#ffffff")}`,
          }}
        >
          <img
            src={props.previewUrl}
            alt="Rounded corner image preview"
            style={{ borderRadius: `${radius}%` }}
          />
          <i className="corner-handle tl" />
          <i className="corner-handle tr" />
          <i className="corner-handle bl" />
          <i className="corner-handle br" />
          <span>
            <AppIcon name="link" />
            Corners linked
          </span>
        </div>
        <aside>
          {[0, 8, 16, 28, 50].map((value) => (
            <button
              type="button"
              key={value}
              className={radius === value ? "selected" : ""}
              onClick={() => props.updateExperienceValue("cornerRadius", value)}
            >
              <i style={{ borderRadius: `${value}%` }} />
              {value}%
            </button>
          ))}
        </aside>
      </div>
      <footer>
        <span>
          <AppIcon name="link" />
          <small>Radius</small>
          <strong>{radius}%</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Border</small>
          <strong>{border} px</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Output</small>
          <strong>Transparent PNG</strong>
        </span>
      </footer>
    </div>
  );
}

function ImageUpscalerPreview(props: BenchmarkExperienceProps) {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [loupe, setLoupe] = useState({ x: 70, y: 35 });
  const factor = Number(props.experienceValues.upscaleFactor ?? 2);
  return (
    <div className="benchmark-preview upscaler-preview">
      <header>
        <span>
          <i className="live-dot" />
          High-quality resampling lab
        </span>
        <em>{factor}× scale</em>
      </header>
      <div
        className="upscale-workspace"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          setLoupe({
            x: clamp(
              ((event.clientX - bounds.left) / bounds.width) * 100,
              12,
              88,
            ),
            y: clamp(
              ((event.clientY - bounds.top) / bounds.height) * 100,
              16,
              84,
            ),
          });
        }}
      >
        <article className="upscale-source">
          <img
            src={props.previewUrl}
            alt="Original resolution image"
            onLoad={(event) =>
              setDimensions({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
          />
          <span>
            Source · {dimensions.width || "…"} × {dimensions.height || "…"}
          </span>
        </article>
        <div className="enhancement-engine">
          <AppIcon name="magic" size={36} />
          <i />
          <strong>{factor}×</strong>
        </div>
        <article className="upscale-output">
          <img
            src={props.previewUrl}
            alt="Upscaled image preview"
            style={{
              filter: `contrast(${1 + Number(props.experienceValues.upscaleSharpen ?? 35) / 250}) blur(${Number(props.experienceValues.upscaleDenoise ?? 18) / 120}px)`,
            }}
          />
          <span>
            Output · {dimensions.width ? dimensions.width * factor : "…"} ×{" "}
            {dimensions.height ? dimensions.height * factor : "…"}
          </span>
        </article>
        <div
          className="zoom-loupe"
          style={{ left: `${loupe.x}%`, top: `${loupe.y}%` }}
        >
          <img
            src={props.previewUrl}
            alt="Upscale detail loupe"
            style={{ objectPosition: `${loupe.x}% ${loupe.y}%` }}
          />
          <i />
        </div>
      </div>
      <footer>
        <span>
          <AppIcon name="maximize-square-3-bold-duotone" />
          <small>Scale</small>
          <strong>{factor}×</strong>
        </span>
        <span>
          <AppIcon name="magic" />
          <small>Sharpen</small>
          <strong>
            {Number(props.experienceValues.upscaleSharpen ?? 35)}%
          </strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Denoise</small>
          <strong>
            {Number(props.experienceValues.upscaleDenoise ?? 18)}%
          </strong>
        </span>
      </footer>
    </div>
  );
}

function ImageColorPickerPreview(props: BenchmarkExperienceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sample, setSample] = useState({
    x: 0,
    y: 0,
    red: 10,
    green: 163,
    blue: 108,
    canvasWidth: 1,
    canvasHeight: 1,
  });
  const [history, setHistory] = useState<string[]>([
    "#0AA36C",
    "#15213F",
    "#7C4CE6",
  ]);
  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!canvas || !context) return;
      const ratio = Math.min(
        800 / image.naturalWidth,
        420 / image.naturalHeight,
      );
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setSample((current) => ({
        ...current,
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
      }));
    };
    image.src = props.previewUrl;
  }, [props.previewUrl]);
  const inspect = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const bounds = canvas?.getBoundingClientRect();
    if (!canvas || !context || !bounds) return;
    const x = clamp(
      Math.floor(((clientX - bounds.left) / bounds.width) * canvas.width),
      0,
      canvas.width - 1,
    );
    const y = clamp(
      Math.floor(((clientY - bounds.top) / bounds.height) * canvas.height),
      0,
      canvas.height - 1,
    );
    const pixel = context.getImageData(x, y, 1, 1).data;
    const next = {
      x,
      y,
      red: pixel[0],
      green: pixel[1],
      blue: pixel[2],
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
    };
    const hex = rgbHex(next.red, next.green, next.blue);
    setSample(next);
    setHistory((current) =>
      [hex, ...current.filter((value) => value !== hex)].slice(0, 6),
    );
  };
  const hex = rgbHex(sample.red, sample.green, sample.blue);
  const rgb = `rgb(${sample.red}, ${sample.green}, ${sample.blue})`;
  const hsl = rgbHsl(sample.red, sample.green, sample.blue);
  const format = String(props.experienceValues.pickerFormat ?? "hex");
  const copyValue = format === "rgb" ? rgb : format === "hsl" ? hsl : hex;
  return (
    <div className="benchmark-preview color-picker-preview">
      <header>
        <span>
          <i className="live-dot" />
          Pixel inspection desk
        </span>
        <em>
          {Number(props.experienceValues.pickerSample ?? 1)} ×{" "}
          {Number(props.experienceValues.pickerSample ?? 1)} sample
        </em>
      </header>
      <div className="picker-workspace">
        <main
          onPointerMove={(event) => {
            if (event.buttons === 1) inspect(event.clientX, event.clientY);
          }}
          onClick={(event) => inspect(event.clientX, event.clientY)}
        >
          <canvas ref={canvasRef} aria-label="Click image to inspect a color" />
          <button
            type="button"
            aria-label="Current sampled color"
            onClick={() => void navigator.clipboard?.writeText(copyValue)}
            style={{
              left: `${(sample.x / sample.canvasWidth) * 100}%`,
              top: `${(sample.y / sample.canvasHeight) * 100}%`,
              background: hex,
            }}
          >
            <i />
          </button>
        </main>
        <aside>
          <div className="picker-loupe" style={{ backgroundColor: hex }}>
            <i />
            <span>
              {sample.x}, {sample.y}
            </span>
          </div>
          <button
            type="button"
            className="picked-color-value"
            onClick={() => void navigator.clipboard?.writeText(copyValue)}
          >
            <i style={{ background: hex }} />
            <span>
              <small>Click to copy {format.toUpperCase()}</small>
              <strong>{copyValue}</strong>
            </span>
            <AppIcon name="copy" />
          </button>
          <div className="color-values">
            <span>
              <small>HEX</small>
              <strong>{hex}</strong>
            </span>
            <span>
              <small>RGB</small>
              <strong>{rgb}</strong>
            </span>
            <span>
              <small>HSL</small>
              <strong>{hsl}</strong>
            </span>
          </div>
        </aside>
      </div>
      <div className="color-history">
        <span>History</span>
        {history.map((color) => (
          <button
            type="button"
            key={color}
            aria-label={`Copy ${color}`}
            style={{ background: color }}
            onClick={() => void navigator.clipboard?.writeText(color)}
          />
        ))}
      </div>
    </div>
  );
}

function PdfConversionPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const page = usePdfPagePreview(props.files[0]);
  const sourceSize = props.files[0]?.size ?? 0;
  if (kind === "pdf-compressor") {
    const profile = String(props.experienceValues.pdfCompression ?? "balanced");
    const ratio =
      profile === "small" ? 0.62 : profile === "quality" ? 0.91 : 0.76;
    return (
      <div className="benchmark-preview pdf-compressor-preview">
        <header>
          <span>
            <i className="live-dot" />
            Per-page compression analysis
          </span>
          <em>{profile}</em>
        </header>
        <div className="pdf-compression-workspace">
          <aside>
            {Array.from(
              { length: Math.min(5, Math.max(1, page.pages)) },
              (_, index) => (
                <button
                  type="button"
                  key={index}
                  onClick={() =>
                    props.updateExperienceValue("pdfSelectedPage", index + 1)
                  }
                  className={
                    Number(props.experienceValues.pdfSelectedPage) === index + 1
                      ? "selected"
                      : ""
                  }
                >
                  <div>
                    {page.url ? (
                      <img src={page.url} alt="" />
                    ) : (
                      <AppIcon name="document-text-bold-duotone" />
                    )}
                  </div>
                  <span>Page {index + 1}</span>
                </button>
              ),
            )}
          </aside>
          <main>
            <div className="compression-press">
              <i />
              <article className="pdf-stack before">
                <AppIcon name="documents-bold-duotone" size={44} />
                <b>{formatBytes(sourceSize)}</b>
                <span>Original</span>
              </article>
              <div>
                <AppIcon name="minimize-square-3-bold-duotone" size={36} />
                <strong>{Math.round((1 - ratio) * 100)}%</strong>
                <small>estimated saving</small>
              </div>
              <article className="pdf-stack after">
                <AppIcon name="document-text-bold-duotone" size={38} />
                <b>≈ {formatBytes(Math.round(sourceSize * ratio))}</b>
                <span>Optimized</span>
              </article>
            </div>
            <div className="page-analysis-bars">
              {[82, 64, 91, 58, 74]
                .slice(0, Math.min(5, Math.max(1, page.pages)))
                .map((value, index) => (
                  <span key={index}>
                    <small>Page {index + 1}</small>
                    <i>
                      <b style={{ width: `${value}%` }} />
                    </i>
                    <em>{value}% retained</em>
                  </span>
                ))}
            </div>
          </main>
        </div>
        <footer>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Pages</small>
            <strong>{page.pages || page.error || "Reading…"}</strong>
          </span>
          <span>
            <AppIcon name="minimize-square-3-bold-duotone" />
            <small>Estimate</small>
            <strong>{formatBytes(Math.round(sourceSize * ratio))}</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Mode</small>
            <strong>Local structure</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "pdf-to-word")
    return (
      <div className="benchmark-preview pdf-word-preview">
        <header>
          <span>
            <i className="live-dot" />
            Layout reconstruction desk
          </span>
          <em>{String(props.experienceValues.pdfLayout ?? "flow")}</em>
        </header>
        <div className="pdf-word-workspace">
          <article>
            {page.url ? (
              <img
                src={page.url}
                alt="First PDF page"
                style={{
                  filter: props.experienceValues.pdfOcr
                    ? "contrast(1.08)"
                    : undefined,
                }}
              />
            ) : (
              <AppIcon name="document-text-bold-duotone" size={60} />
            )}
            <div className="detected-block block-one">Text</div>
            <div className="detected-block block-two">Image</div>
            <span>PDF source · {page.pages || "…"} pages</span>
          </article>
          <div className="layout-engine">
            <AppIcon name="magic" size={34} />
            <i />
            <i />
            <i />
          </div>
          <article className="word-document">
            <header>
              <i />
              <i />
              <i />
            </header>
            <h3 />
            <p />
            <p />
            <p className="short" />
            <div />
            <p />
            <p className="medium" />
            <span>
              {props.experienceValues.pdfLayout === "layout"
                ? "Image-based .docx"
                : "Editable .docx"}
            </span>
          </article>
        </div>
        <footer>
          <span>
            <AppIcon name="document-text-bold-duotone" />
            <small>Layout</small>
            <strong>
              {String(props.experienceValues.pdfLayout ?? "flow")}
            </strong>
          </span>
          <span>
            <AppIcon name="magic" />
            <small>OCR</small>
            <strong>
              {props.experienceValues.pdfOcr ? "Enabled" : "Selectable text"}
            </strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Word .docx</strong>
          </span>
        </footer>
      </div>
    );
  if (kind === "pdf-to-jpg")
    return (
      <div className="benchmark-preview pdf-jpg-preview">
        <header>
          <span>
            <i className="live-dot" />
            Page image renderer
          </span>
          <em>{Number(props.experienceValues.pdfDpi ?? 180)} DPI</em>
        </header>
        <div className="pdf-jpg-workspace">
          <main>
            {Array.from(
              { length: Math.min(6, Math.max(1, page.pages)) },
              (_, index) => (
                <button
                  type="button"
                  key={index}
                  className={
                    Number(props.experienceValues.pdfSelectedPage) === index + 1
                      ? "selected"
                      : ""
                  }
                  onClick={() =>
                    props.updateExperienceValue("pdfSelectedPage", index + 1)
                  }
                >
                  <div>
                    {page.url ? (
                      <img src={page.url} alt={`PDF page ${index + 1}`} />
                    ) : (
                      <AppIcon name="document-text-bold-duotone" />
                    )}
                  </div>
                  <span>
                    <b>Page {index + 1}</b>
                    <small>
                      {index === 0
                        ? "Ready for export"
                        : "Preview representation"}
                    </small>
                  </span>
                  <AppIcon
                    name={
                      Number(props.experienceValues.pdfSelectedPage) ===
                      index + 1
                        ? "check"
                        : "gallery-wide-bold-duotone"
                    }
                  />
                </button>
              ),
            )}
          </main>
          <aside>
            <article>
              {page.url ? (
                <img src={page.url} alt="Selected JPG result preview" />
              ) : (
                <AppIcon name="gallery-wide-bold-duotone" size={55} />
              )}
              <span>JPG preview</span>
            </article>
            <div>
              <small>Resolution</small>
              <strong>
                {Number(props.experienceValues.pdfDpi ?? 180)} DPI
              </strong>
              <small>Quality</small>
              <strong>
                {Number(props.experienceValues.pdfJpgQuality ?? 88)}%
              </strong>
            </div>
          </aside>
        </div>
        <footer>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Source pages</small>
            <strong>{page.pages || page.error || "Reading…"}</strong>
          </span>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>Selected</small>
            <strong>
              Page {Number(props.experienceValues.pdfSelectedPage ?? 1)}
            </strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Real JPEG</strong>
          </span>
        </footer>
      </div>
    );
  return (
    <div className="benchmark-preview pdf-excel-preview">
      <header>
        <span>
          <i className="live-dot" />
          Table region mapper
        </span>
        <em>Region {Number(props.experienceValues.pdfTableRegion ?? 0) + 1}</em>
      </header>
      <div className="pdf-excel-workspace">
        <article>
          {page.url ? (
            <img src={page.url} alt="PDF with detected table regions" />
          ) : (
            <AppIcon name="document-text-bold-duotone" size={60} />
          )}
          <button
            type="button"
            className={
              Number(props.experienceValues.pdfTableRegion) === 0
                ? "selected region-a"
                : "region-a"
            }
            onClick={() => props.updateExperienceValue("pdfTableRegion", 0)}
          >
            <span>Table A</span>
          </button>
          <button
            type="button"
            className={
              Number(props.experienceValues.pdfTableRegion) === 1
                ? "selected region-b"
                : "region-b"
            }
            onClick={() => props.updateExperienceValue("pdfTableRegion", 1)}
          >
            <span>Table B</span>
          </button>
        </article>
        <div className="table-transfer">
          <AppIcon name="arrowRight" size={28} />
          <span>Map cells</span>
        </div>
        <main>
          <div className="sheet-tabs">
            <b>Sheet 1</b>
            <span>+</span>
          </div>
          <div className="spreadsheet-grid">
            {Array.from({ length: 42 }, (_, index) => (
              <i
                key={index}
                className={
                  props.experienceValues.pdfTableHeader && index < 7
                    ? "header"
                    : ""
                }
              >
                {index < 7
                  ? String.fromCharCode(65 + index)
                  : index % 7 === 0
                    ? Math.floor(index / 7)
                    : ""}
              </i>
            ))}
          </div>
          <div className="cell-inspector">
            <small>Selected mapping</small>
            <strong>
              {Number(props.experienceValues.pdfTableRegion) === 0
                ? "Primary table"
                : "Secondary table"}
            </strong>
          </div>
        </main>
      </div>
      <footer>
        <span>
          <AppIcon name="widget-5-bold-duotone" />
          <small>Region</small>
          <strong>{Number(props.experienceValues.pdfTableRegion) + 1}</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Header row</small>
          <strong>
            {props.experienceValues.pdfTableHeader ? "Enabled" : "Data only"}
          </strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>Excel .xlsx</strong>
        </span>
      </footer>
    </div>
  );
}

function PdfAssemblyPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const page = usePdfPagePreview(
    ["merge-pdf", "split-pdf"].includes(kind ?? "")
      ? props.files[0]
      : undefined,
  );
  const imageUrls = useFileUrls(props.files);
  const orientation = String(props.experienceValues.pageOrientation ?? "auto");
  if (kind === "word-to-pdf") {
    const margin = clamp(
      Number(props.experienceValues.margin ?? 52) / 2,
      12,
      48,
    );
    return (
      <div className="benchmark-preview word-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            Paginated document studio
          </span>
          <em>
            {String(props.experienceValues.pageSize ?? "A4")} · {orientation}
          </em>
        </header>
        <div className={`word-pdf-workspace ${orientation}`}>
          <aside>
            <button
              type="button"
              className={
                Number(props.experienceValues.pdfSelectedPage ?? 1) === 1
                  ? "selected"
                  : ""
              }
              onClick={() => props.updateExperienceValue("pdfSelectedPage", 1)}
            >
              <span>
                <i />
                <i />
                <i />
              </span>
              <b>1</b>
            </button>
            <button
              type="button"
              className={
                Number(props.experienceValues.pdfSelectedPage ?? 1) === 2
                  ? "selected"
                  : ""
              }
              onClick={() => props.updateExperienceValue("pdfSelectedPage", 2)}
            >
              <span>
                <i />
                <i />
              </span>
              <b>2</b>
            </button>
          </aside>
          <article style={{ padding: `${margin}px` }}>
            <div className="word-ruler">
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            {props.experienceValues.pdfHeaderFooter ? (
              <h4>Nextgen DLM Document</h4>
            ) : null}
            <h2>
              {props.files[0]?.name.replace(/\.[^.]+$/, "") || "Your document"}
            </h2>
            <p />
            <p />
            <p className="short" />
            <div className="word-content-card">
              <i />
              <span>
                <b />
                <b />
                <b />
              </span>
            </div>
            <p />
            <p className="medium" />
            <footer>
              {props.experienceValues.pdfHeaderFooter
                ? String(props.experienceValues.pdfSelectedPage ?? 1)
                : ""}
            </footer>
          </article>
          <div className="page-dimensions">
            <span>
              {Number(props.experienceValues.documentFontSize ?? 11)} pt
            </span>
            <b>{Number(props.experienceValues.margin ?? 52)} pt margins</b>
          </div>
        </div>
        <footer>
          <span>
            <AppIcon name="document-text-bold-duotone" />
            <small>Typography</small>
            <strong>
              {Number(props.experienceValues.documentFontSize ?? 11)} pt
            </strong>
          </span>
          <span>
            <AppIcon name="slider" />
            <small>Margins</small>
            <strong>{Number(props.experienceValues.margin ?? 52)} pt</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Real PDF</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "jpg-to-pdf")
    return (
      <div className="benchmark-preview jpg-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            Photo page organizer
          </span>
          <em>
            {props.files.length} page{props.files.length === 1 ? "" : "s"}
          </em>
        </header>
        <div className="jpg-pdf-workspace">
          <aside>
            {imageUrls.map((url, index) => (
              <button
                type="button"
                key={url}
                className={
                  Number(props.experienceValues.pdfSelectedPage ?? 1) ===
                  index + 1
                    ? "selected"
                    : ""
                }
                onClick={() =>
                  props.updateExperienceValue("pdfSelectedPage", index + 1)
                }
              >
                <AppIcon name="hamburger-menu" />
                <img src={url} alt={`Photo ${index + 1}`} />
                <span>
                  <b>Page {index + 1}</b>
                  <small>{props.files[index]?.name}</small>
                </span>
              </button>
            ))}
          </aside>
          <main className={orientation}>
            <div
              style={{
                padding: `${clamp(Number(props.experienceValues.margin ?? 24) / 3, 0, 32)}px`,
              }}
            >
              {imageUrls[
                Number(props.experienceValues.pdfSelectedPage ?? 1) - 1
              ] ? (
                <img
                  src={
                    imageUrls[
                      Number(props.experienceValues.pdfSelectedPage ?? 1) - 1
                    ]
                  }
                  alt="Selected PDF page"
                />
              ) : (
                <AppIcon name="gallery-wide-bold-duotone" size={52} />
              )}
            </div>
            <span>{String(props.experienceValues.pageSize ?? "A4")} page</span>
          </main>
        </div>
        <footer>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Order</small>
            <strong>Uploaded sequence</strong>
          </span>
          <span>
            <AppIcon name="slider" />
            <small>Margin</small>
            <strong>{Number(props.experienceValues.margin ?? 24)} pt</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>{props.files.length} PDF pages</strong>
          </span>
        </footer>
      </div>
    );
  if (kind === "merge-pdf") {
    const ordered =
      props.experienceValues.pdfMergeOrder === "reverse"
        ? [...props.files].reverse()
        : props.files;
    return (
      <div className="benchmark-preview merge-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            Document merge rail
          </span>
          <em>{String(props.experienceValues.pdfMergePages ?? "all")} pages</em>
        </header>
        <div className="merge-pdf-workspace">
          <div className="merge-source-rail">
            {Array.from({ length: Math.max(2, ordered.length) }, (_, index) => (
              <button
                type="button"
                key={index}
                onClick={() =>
                  props.updateExperienceValue("pdfSelectedPage", index + 1)
                }
                className={
                  Number(props.experienceValues.pdfSelectedPage ?? 1) ===
                  index + 1
                    ? "selected"
                    : ""
                }
              >
                <AppIcon name="hamburger-menu" />
                <span>
                  {page.url ? (
                    <img src={page.url} alt="PDF source page" />
                  ) : (
                    <AppIcon name="document-text-bold-duotone" />
                  )}
                </span>
                <b>{ordered[index]?.name ?? `Document ${index + 1}`}</b>
                <small>
                  {String(props.experienceValues.pdfMergePages ?? "all")}
                </small>
              </button>
            ))}
          </div>
          <div className="merge-hub">
            <i />
            <AppIcon name="link-circle-bold-duotone" size={34} />
            <i />
          </div>
          <article>
            <div>
              {page.url ? (
                <img src={page.url} alt="Merged PDF preview" />
              ) : (
                <AppIcon name="documents-bold-duotone" size={52} />
              )}
            </div>
            <b>Merged document</b>
            <span>{ordered.length} sources · one PDF</span>
          </article>
        </div>
        <footer>
          <span>
            <AppIcon name="sort-from-top-to-bottom-bold-duotone" />
            <small>Order</small>
            <strong>
              {props.experienceValues.pdfMergeOrder === "reverse"
                ? "Reversed"
                : "Uploaded"}
            </strong>
          </span>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Sources</small>
            <strong>{ordered.length}</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Processing</small>
            <strong>Local page copy</strong>
          </span>
        </footer>
      </div>
    );
  }
  const mode = String(props.experienceValues.pdfSplitMode ?? "all");
  const rangeText = String(props.experienceValues.pdfSplitRange ?? "1-3");
  const selected = (pageNumber: number) =>
    mode === "all" ||
    (mode === "odd" && pageNumber % 2 === 1) ||
    (mode === "even" && pageNumber % 2 === 0) ||
    (mode === "range" &&
      rangeText.split(",").some((part) => {
        const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
        return Boolean(
          match &&
          pageNumber >= Number(match[1]) &&
          pageNumber <= Number(match[2] ?? match[1]),
        );
      }));
  const pageCount = Math.min(12, Math.max(1, page.pages));
  const selectedCount = Array.from(
    { length: pageCount },
    (_, index) => index + 1,
  ).filter(selected).length;
  return (
    <div className="benchmark-preview split-pdf-preview">
      <header>
        <span>
          <i className="live-dot" />
          Visual split points
        </span>
        <em>{mode === "range" ? rangeText : mode}</em>
      </header>
      <div className="split-pdf-workspace">
        <article>
          {page.url ? (
            <img src={page.url} alt="PDF ready to split" />
          ) : (
            <AppIcon name="document-text-bold-duotone" size={58} />
          )}
          <span>
            <AppIcon name="scissors-square-bold-duotone" />
            {page.pages || "…"} pages
          </span>
        </article>
        <div className="split-page-rail">
          {Array.from({ length: pageCount }, (_, index) => (
            <button
              type="button"
              key={index}
              className={selected(index + 1) ? "selected" : ""}
              onClick={() => {
                props.updateExperienceValue("pdfSplitMode", "range");
                props.updateExperienceValue("pdfSplitRange", String(index + 1));
              }}
            >
              <span>{page.url ? <img src={page.url} alt="" /> : <i />}</span>
              <b>{index + 1}</b>
              <AppIcon name={selected(index + 1) ? "check" : "close"} />
            </button>
          ))}
        </div>
        <aside>
          <AppIcon name="folder-with-files-bold-duotone" size={48} />
          <strong>{selectedCount} files</strong>
          <small>ZIP package</small>
          <div>
            {Array.from({ length: Math.min(4, selectedCount) }, (_, index) => (
              <i key={index} />
            ))}
          </div>
        </aside>
      </div>
      <footer>
        <span>
          <AppIcon name="scissors-square-bold-duotone" />
          <small>Selected</small>
          <strong>{selectedCount} pages</strong>
        </span>
        <span>
          <AppIcon name="folder-with-files-bold-duotone" />
          <small>Package</small>
          <strong>ZIP archive</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Source</small>
          <strong>Unchanged</strong>
        </span>
      </footer>
    </div>
  );
}

function PdfSecurityPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const page = usePdfPagePreview(props.files[0]);
  const pageRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const moveSignature = (clientX: number, clientY: number) => {
    const bounds = pageRef.current?.getBoundingClientRect();
    if (!bounds) return;
    props.setAnnotationX(
      clamp(((clientX - bounds.left) / bounds.width) * 100, 5, 78),
    );
    props.setAnnotationY(
      clamp(((clientY - bounds.top) / bounds.height) * 100, 8, 88),
    );
  };
  if (kind === "delete-pdf-pages") {
    const selected = new Set(
      String(props.experienceValues.pdfDeletePages ?? "3")
        .split(",")
        .flatMap((part) => {
          const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
          if (!match) return [];
          const start = Number(match[1]);
          const end = Number(match[2] ?? match[1]);
          return Array.from(
            { length: Math.max(0, end - start + 1) },
            (_, index) => start + index,
          );
        }),
    );
    const count = Math.min(10, Math.max(1, page.pages));
    const toggle = (pageNumber: number) => {
      const next = new Set(selected);
      if (next.has(pageNumber)) next.delete(pageNumber);
      else next.add(pageNumber);
      props.updateExperienceValue(
        "pdfDeletePages",
        [...next].sort((a, b) => a - b).join(","),
      );
    };
    return (
      <div className="benchmark-preview delete-pages-preview">
        <header>
          <span>
            <i className="live-dot" />
            Visual page removal
          </span>
          <em>{selected.size} selected</em>
        </header>
        <div className="delete-pages-workspace">
          <main>
            {Array.from({ length: count }, (_, index) => (
              <button
                type="button"
                key={index}
                className={selected.has(index + 1) ? "selected" : ""}
                aria-pressed={selected.has(index + 1)}
                onClick={() => toggle(index + 1)}
              >
                <span>
                  {page.url ? (
                    <img src={page.url} alt="" />
                  ) : (
                    <AppIcon name="document-text-bold-duotone" />
                  )}
                </span>
                <b>Page {index + 1}</b>
                {selected.has(index + 1) ? (
                  <i>
                    <AppIcon name="trash-bin-trash-bold-duotone" />
                    Remove
                  </i>
                ) : (
                  <i>Keep</i>
                )}
              </button>
            ))}
          </main>
          <div className="deletion-flow">
            <AppIcon name="arrowRight" size={28} />
            <span>
              <AppIcon name="trash-bin-trash-bold-duotone" size={34} />
              <b>{selected.size}</b>
              <small>deletion tray</small>
            </span>
            <AppIcon name="arrowRight" size={28} />
          </div>
          <aside>
            <div>
              {page.url ? (
                <img src={page.url} alt="Resulting PDF preview" />
              ) : (
                <AppIcon name="documents-bold-duotone" size={52} />
              )}
            </div>
            <strong>
              {Math.max(1, (page.pages || count) - selected.size)} pages remain
            </strong>
            <button
              type="button"
              onClick={() => props.updateExperienceValue("pdfDeletePages", "")}
            >
              <AppIcon name="restart" />
              Undo all
            </button>
          </aside>
        </div>
        <footer>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Original</small>
            <strong>{page.pages || count} pages</strong>
          </span>
          <span>
            <AppIcon name="trash-bin-trash-bold-duotone" />
            <small>Remove</small>
            <strong>{selected.size} pages</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Original file</small>
            <strong>Untouched</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "password-protect-pdf") {
    const permissions = [
      [
        "printer-bold-duotone",
        "Print",
        Boolean(props.experienceValues.pdfAllowPrint),
      ],
      [
        "copy-bold-duotone",
        "Copy",
        Boolean(props.experienceValues.pdfAllowCopy),
      ],
      [
        "pen-new-square-bold-duotone",
        "Edit",
        Boolean(props.experienceValues.pdfAllowEdit),
      ],
    ] as const;
    return (
      <div className="benchmark-preview protect-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            AES-256 security console
          </span>
          <em>{props.note.length >= 8 ? "Ready" : "Password needed"}</em>
        </header>
        <div className="protect-pdf-workspace">
          <article>
            {page.url ? (
              <img src={page.url} alt="PDF ready for encryption" />
            ) : (
              <AppIcon name="document-text-bold-duotone" size={58} />
            )}
            <span>PDF source</span>
          </article>
          <div className="encryption-vault">
            <i />
            <AppIcon name="shield" size={68} />
            <b>
              <AppIcon name="lock" size={28} />
            </b>
            <strong>AES-256</strong>
            <span>
              {Array.from(
                { length: Math.max(8, props.note.length) },
                (_, index) => (
                  <i key={index} />
                ),
              )}
            </span>
          </div>
          <aside>
            <strong>Permission policy</strong>
            {permissions.map(([icon, label, allowed]) => (
              <button
                type="button"
                key={label}
                className={allowed ? "allowed" : "blocked"}
                onClick={() =>
                  props.updateExperienceValue(
                    label === "Print"
                      ? "pdfAllowPrint"
                      : label === "Copy"
                        ? "pdfAllowCopy"
                        : "pdfAllowEdit",
                    !allowed,
                  )
                }
              >
                <AppIcon name={icon} />
                <span>{label}</span>
                <b>{allowed ? "Allowed" : "Blocked"}</b>
              </button>
            ))}
            <div>
              <AppIcon name="check" />
              <span>
                <small>Encryption</small>
                <strong>Metadata included</strong>
              </span>
            </div>
          </aside>
        </div>
        <footer>
          <span>
            <AppIcon name="lock" />
            <small>Algorithm</small>
            <strong>AES-256</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Accessibility</small>
            <strong>Preserved</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Protected PDF</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "remove-pdf-password")
    return (
      <div className="benchmark-preview unlock-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            Credential verification
          </span>
          <em>{props.note.length >= 8 ? "Ready to test" : "Locked"}</em>
        </header>
        <div className="unlock-pdf-workspace">
          <article>
            {page.url ? (
              <img src={page.url} alt="Locked PDF document" />
            ) : (
              <AppIcon name="document-text-bold-duotone" size={58} />
            )}
            <b>
              <AppIcon name="lock" size={30} />
            </b>
            <span>Encrypted source</span>
          </article>
          <div
            className={
              props.note.length >= 8
                ? "credential-engine ready"
                : "credential-engine"
            }
          >
            <AppIcon name="key-minimalistic-square-2-bold-duotone" size={44} />
            <span>
              {Array.from(
                { length: Math.max(8, props.note.length) },
                (_, index) => (
                  <i key={index} />
                ),
              )}
            </span>
            <strong>
              {props.note.length >= 8 ? "Credential ready" : "Enter password"}
            </strong>
            <AppIcon name="arrowRight" />
          </div>
          <article className={props.note.length >= 8 ? "unlocked" : "waiting"}>
            {page.url ? (
              <img src={page.url} alt="Unlocked PDF result preview" />
            ) : (
              <AppIcon name="document-text-bold-duotone" size={58} />
            )}
            <b>
              <AppIcon
                name={
                  props.note.length >= 8 ? "lock-unlocked-bold-duotone" : "lock"
                }
                size={30}
              />
            </b>
            <span>Unlocked copy</span>
          </article>
        </div>
        <footer>
          <span>
            <AppIcon name="key-minimalistic-square-2-bold-duotone" />
            <small>Password</small>
            <strong>{props.note.length >= 8 ? "Ready" : "Required"}</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Bypass</small>
            <strong>Never</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Clean PDF copy</strong>
          </span>
        </footer>
      </div>
    );
  const style = String(props.experienceValues.signatureStyle ?? "script");
  return (
    <div className="benchmark-preview sign-pdf-preview">
      <header>
        <span>
          <i className="live-dot" />
          Interactive signing desk
        </span>
        <em>{style}</em>
      </header>
      <div className="sign-pdf-workspace">
        <aside>
          <strong>Pages</strong>
          {Array.from(
            { length: Math.min(4, Math.max(1, page.pages)) },
            (_, index) => (
              <button
                type="button"
                key={index}
                className={index === 0 ? "selected" : ""}
                disabled={index > 0}
                onClick={() =>
                  props.updateExperienceValue("pdfSelectedPage", index + 1)
                }
              >
                <span>{page.url ? <img src={page.url} alt="" /> : <i />}</span>
                <b>{index + 1}</b>
              </button>
            ),
          )}
        </aside>
        <main
          ref={pageRef}
          onPointerMove={(event) => {
            if (dragging) moveSignature(event.clientX, event.clientY);
          }}
          onPointerUp={(event) => {
            if (dragging) moveSignature(event.clientX, event.clientY);
            setDragging(false);
          }}
          onPointerCancel={() => setDragging(false)}
        >
          {page.url ? (
            <img src={page.url} alt="PDF signature placement" />
          ) : (
            <AppIcon name="document-text-bold-duotone" size={62} />
          )}
          <button
            type="button"
            className={`live-signature style-${style}`}
            style={{
              left: `${props.annotationX}%`,
              top: `${props.annotationY}%`,
              fontSize: `${clamp(Number(props.experienceValues.signatureSize ?? 24) * 0.55, 10, 23)}px`,
            }}
            onClick={(event) => moveSignature(event.clientX, event.clientY)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            }}
          >
            <i />
            <span>{props.note || "Your signature"}</span>
            <b />
            <b />
          </button>
        </main>
        <div className="signature-methods">
          <strong>Signature style</strong>
          {[
            ["script", "pen-new-square-bold-duotone"],
            ["clean", "text-square-bold-duotone"],
            ["strong", "bill-list-bold-duotone"],
          ].map(([value, icon]) => (
            <button
              type="button"
              key={value}
              className={style === value ? "selected" : ""}
              onClick={() =>
                props.updateExperienceValue("signatureStyle", value)
              }
            >
              <AppIcon name={icon} />
              <span>{value}</span>
            </button>
          ))}
          <small>
            <AppIcon name="cursor-square-bold-duotone" />
            Drag the signature on the page
          </small>
        </div>
      </div>
      <footer>
        <span>
          <AppIcon name="pen-new-square-bold-duotone" />
          <small>Method</small>
          <strong>Typed signature</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Size</small>
          <strong>
            {Number(props.experienceValues.signatureSize ?? 24)} pt
          </strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Placement</small>
          <strong>Written into PDF</strong>
        </span>
      </footer>
    </div>
  );
}

function PdfProductionPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const page = usePdfPagePreview(
    kind === "ppt-to-pdf" ? undefined : props.files[0],
  );
  if (kind === "pdf-ocr") {
    const forced = Boolean(props.experienceValues.pdfOcrForce);
    const scale = Number(props.experienceValues.pdfOcrScale ?? 1.7);
    return (
      <div className="benchmark-preview pdf-ocr-preview">
        <header>
          <span>
            <i className="live-dot" />
            OCR review workspace
          </span>
          <em>{forced ? "Forced OCR" : "Automatic"}</em>
        </header>
        <div className="pdf-ocr-workspace">
          <article>
            {page.url ? (
              <img src={page.url} alt="PDF with OCR regions" />
            ) : (
              <AppIcon name="document-text-bold-duotone" size={58} />
            )}
            <div className="ocr-region region-one">
              <span>Text · 96%</span>
            </div>
            <div className="ocr-region region-two">
              <span>Table · 89%</span>
            </div>
            <div className="ocr-region region-three">
              <span>Field · 93%</span>
            </div>
            <i className="ocr-scan-beam" />
          </article>
          <div className="ocr-transfer">
            <AppIcon name="scanner-bold-duotone" size={38} />
            <b>{scale.toFixed(1)}×</b>
            <span>Recognize</span>
            <AppIcon name="arrowRight" />
          </div>
          <main>
            <header>
              <i />
              <i />
              <i />
              <span>Editable text</span>
            </header>
            <h3 />
            <p />
            <p />
            <p className="short" />
            <div className="ocr-confidence-bars">
              {[96, 89, 93, 84].map((value) => (
                <span key={value}>
                  <i style={{ width: `${value}%` }} />
                  <b>{value}%</b>
                </span>
              ))}
            </div>
            <textarea
              aria-label="OCR correction preview"
              defaultValue="Recognized text becomes editable here after processing."
            />
          </main>
        </div>
        <footer>
          <span>
            <AppIcon name="global-bold-duotone" />
            <small>Language</small>
            <strong>English</strong>
          </span>
          <span>
            <AppIcon name="scanner-bold-duotone" />
            <small>Render scale</small>
            <strong>{scale.toFixed(1)}×</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Selectable TXT</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "ppt-to-pdf") {
    const landscape = props.experienceValues.pageOrientation !== "portrait";
    return (
      <div className="benchmark-preview ppt-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            Slide content converter
          </span>
          <em>{landscape ? "Landscape" : "Portrait"}</em>
        </header>
        <div className="ppt-pdf-workspace">
          <aside>
            {[
              "Title slide",
              "Content slide",
              "Chart slide",
              "Closing slide",
            ].map((label, index) => (
              <button
                type="button"
                key={label}
                className={
                  Number(props.experienceValues.pdfSelectedPage ?? 1) ===
                  index + 1
                    ? "selected"
                    : ""
                }
                onClick={() =>
                  props.updateExperienceValue("pdfSelectedPage", index + 1)
                }
              >
                <span>
                  <i />
                  <b />
                  <b />
                </span>
                <small>{index + 1}</small>
              </button>
            ))}
          </aside>
          <article className={landscape ? "landscape" : "portrait"}>
            <div className="slide-canvas">
              <header>
                <i />
                <i />
              </header>
              <h3>
                {props.files[0]?.name.replace(/\.[^.]+$/, "") || "Presentation"}
              </h3>
              <p />
              <p />
              <div>
                <i />
                <span>
                  <b />
                  <b />
                  <b />
                </span>
              </div>
            </div>
            <span>Extract readable slide content</span>
          </article>
          <div className="slide-converter">
            <AppIcon name="presentation-graph-bold-duotone" size={38} />
            <i />
            <AppIcon name="arrowRight" />
          </div>
          <main className={landscape ? "landscape" : "portrait"}>
            <header />
            <h3 />
            <p />
            <p />
            <p className="short" />
            <footer />
          </main>
        </div>
        <footer>
          <span>
            <AppIcon name="presentation-graph-bold-duotone" />
            <small>Source</small>
            <strong>PPTX content</strong>
          </span>
          <span>
            <AppIcon name="slider" />
            <small>Margins</small>
            <strong>{Number(props.experienceValues.margin ?? 24)} pt</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Clean PDF</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "rotate-pdf") {
    const angle = Number(props.experienceValues.pdfRotateAngle ?? 90);
    const count = Math.min(8, Math.max(1, page.pages));
    const selectedText = String(props.experienceValues.pdfRotatePages ?? "1");
    const selected = new Set(
      selectedText.split(",").flatMap((part) => {
        const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
        if (!match) return [];
        const start = Number(match[1]);
        const end = Number(match[2] ?? match[1]);
        return Array.from(
          { length: Math.max(0, end - start + 1) },
          (_, index) => start + index,
        );
      }),
    );
    const all = props.experienceValues.pdfRotateScope !== "selected";
    const toggle = (pageNumber: number) => {
      const next = new Set(selected);
      if (next.has(pageNumber)) next.delete(pageNumber);
      else next.add(pageNumber);
      props.updateExperienceValue("pdfRotateScope", "selected");
      props.updateExperienceValue(
        "pdfRotatePages",
        [...next].sort((a, b) => a - b).join(","),
      );
    };
    return (
      <div className="benchmark-preview rotate-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            Batch rotation platform
          </span>
          <em>{angle}° clockwise</em>
        </header>
        <div className="rotate-pdf-workspace">
          <div className="rotation-page-grid">
            {Array.from({ length: count }, (_, index) => {
              const active = all || selected.has(index + 1);
              return (
                <button
                  type="button"
                  key={index}
                  className={active ? "selected" : ""}
                  onClick={() => toggle(index + 1)}
                >
                  <span
                    style={{
                      transform: active ? `rotate(${angle}deg)` : "none",
                    }}
                  >
                    {page.url ? (
                      <img src={page.url} alt="" />
                    ) : (
                      <AppIcon name="document-text-bold-duotone" />
                    )}
                  </span>
                  <b>Page {index + 1}</b>
                  <AppIcon name={active ? "check" : "close"} />
                </button>
              );
            })}
          </div>
          <div className="rotation-hub">
            <i />
            <AppIcon name="restart" size={46} />
            <strong>{angle}°</strong>
            <button
              type="button"
              onClick={() =>
                props.updateExperienceValue(
                  "pdfRotateScope",
                  all ? "selected" : "all",
                )
              }
            >
              {all ? "All pages" : `${selected.size} selected`}
            </button>
          </div>
        </div>
        <footer>
          <span>
            <AppIcon name="restart" />
            <small>Angle</small>
            <strong>{angle}°</strong>
          </span>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Scope</small>
            <strong>{all ? "Every page" : `${selected.size} pages`}</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Content</small>
            <strong>Unchanged</strong>
          </span>
        </footer>
      </div>
    );
  }
  const start = Number(props.experienceValues.pdfNumberStart ?? 1);
  const total = Math.max(1, page.pages);
  const format = String(props.experienceValues.pdfNumberFormat ?? "page-total");
  const label =
    format === "plain"
      ? String(start)
      : format === "page"
        ? `Page ${start}`
        : `${start} / ${total + start - 1}`;
  const position = String(
    props.experienceValues.pdfNumberPosition ?? "bottom-center",
  );
  return (
    <div className="benchmark-preview number-pdf-preview">
      <header>
        <span>
          <i className="live-dot" />
          Pagination layout desk
        </span>
        <em>{position.replace("-", " ")}</em>
      </header>
      <div className="number-pdf-workspace">
        <aside>
          {Array.from({ length: Math.min(5, total) }, (_, index) => (
            <button
              type="button"
              key={index}
              className={
                Number(props.experienceValues.pdfSelectedPage ?? 1) ===
                index + 1
                  ? "selected"
                  : ""
              }
              onClick={() =>
                props.updateExperienceValue("pdfSelectedPage", index + 1)
              }
            >
              <span>{page.url ? <img src={page.url} alt="" /> : <i />}</span>
              <b>{index + 1}</b>
            </button>
          ))}
        </aside>
        <main>
          {page.url ? (
            <img src={page.url} alt="Page number preview" />
          ) : (
            <AppIcon name="document-text-bold-duotone" size={60} />
          )}
          <span
            className={`page-number-label ${position}`}
            style={{
              margin: `${Math.max(5, Number(props.experienceValues.pdfNumberMargin ?? 18) / 3)}px`,
            }}
          >
            {Number(props.experienceValues.pdfSelectedPage ?? 1) > 1
              ? label.replace(
                  String(start),
                  String(
                    start + Number(props.experienceValues.pdfSelectedPage) - 1,
                  ),
                )
              : label}
          </span>
          <div className="page-safe-area" />
        </main>
        <div className="number-layout-panel">
          <strong>Placement grid</strong>
          <div>
            {[
              "top-left",
              "top-center",
              "top-right",
              "bottom-left",
              "bottom-center",
              "bottom-right",
            ].map((value) => (
              <button
                type="button"
                aria-label={value.replace("-", " ")}
                key={value}
                className={position === value ? "selected" : ""}
                onClick={() =>
                  props.updateExperienceValue("pdfNumberPosition", value)
                }
              >
                <i />
              </button>
            ))}
          </div>
          <span>
            <small>Start</small>
            <b>{start}</b>
          </span>
          <span>
            <small>Margin</small>
            <b>{Number(props.experienceValues.pdfNumberMargin ?? 18)} pt</b>
          </span>
        </div>
      </div>
      <footer>
        <span>
          <AppIcon name="documents-bold-duotone" />
          <small>Pages</small>
          <strong>{total}</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Format</small>
          <strong>{format}</strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>Numbered PDF</strong>
        </span>
      </footer>
    </div>
  );
}

function PdfFinalPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const page = usePdfPagePreview(props.files[0]);
  if (kind === "reverse-pdf-pages") {
    const count = Math.min(7, Math.max(1, page.pages));
    const original = Array.from({ length: count }, (_, index) => index + 1);
    const output = [...original];
    if (props.experienceValues.pdfReverseScope === "range") {
      const match = /^(\d+)\s*-\s*(\d+)$/.exec(
        String(props.experienceValues.pdfReverseRange ?? "1-3"),
      );
      if (match) {
        const start = clamp(Number(match[1]) - 1, 0, count - 1);
        const end = clamp(Number(match[2]), start + 1, count);
        output.splice(
          start,
          end - start,
          ...output.slice(start, end).reverse(),
        );
      }
    } else output.reverse();
    const rail = (items: number[], label: string) => (
      <div className="page-order-rail">
        <strong>{label}</strong>
        <div>
          {items.map((number) => (
            <span key={number}>
              <i>
                {page.url ? (
                  <img src={page.url} alt="" />
                ) : (
                  <AppIcon name="document-text-bold-duotone" />
                )}
              </i>
              <b>{number}</b>
            </span>
          ))}
        </div>
      </div>
    );
    return (
      <div className="benchmark-preview reverse-pdf-preview">
        <header>
          <span>
            <i className="live-dot" />
            Page order comparison
          </span>
          <em>
            {props.experienceValues.pdfReverseScope === "range"
              ? String(props.experienceValues.pdfReverseRange)
              : "Complete reverse"}
          </em>
        </header>
        <div className="reverse-pdf-workspace">
          {rail(original, "Original order")}
          <div className="reverse-order-hub">
            <AppIcon name="restart" size={42} />
            <span>Reverse</span>
          </div>
          {rail(output, "Result order")}
        </div>
        <footer>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Pages</small>
            <strong>{page.pages || count}</strong>
          </span>
          <span>
            <AppIcon name="restart" />
            <small>Scope</small>
            <strong>
              {props.experienceValues.pdfReverseScope === "range"
                ? "Range"
                : "All"}
            </strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Original</small>
            <strong>Untouched</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "pdf-metadata-cleaner") {
    const fields = [
      ["pdfCleanTitle", "Title", "Quarterly review"],
      ["pdfCleanAuthor", "Author", "Document owner"],
      ["pdfCleanSubject", "Subject", "Internal report"],
      ["pdfCleanKeywords", "Keywords", "report, private"],
      ["pdfCleanCreator", "Creator", "Desktop editor"],
    ] as const;
    const removed = fields.filter(([key]) =>
      Boolean(props.experienceValues[key]),
    ).length;
    return (
      <div className="benchmark-preview pdf-metadata-preview">
        <header>
          <span>
            <i className="live-dot" />
            Privacy metadata diff
          </span>
          <em>{removed} fields selected</em>
        </header>
        <div className="pdf-metadata-workspace">
          <article>
            {page.url ? (
              <img src={page.url} alt="PDF metadata source" />
            ) : (
              <AppIcon name="document-text-bold-duotone" size={60} />
            )}
            <span>Document content</span>
          </article>
          <main>
            <header>
              <AppIcon name="database" />
              <span>
                <small>Document information</small>
                <strong>Before / after inspector</strong>
              </span>
            </header>
            {fields.map(([key, label, value]) => {
              const clean = Boolean(props.experienceValues[key]);
              return (
                <button
                  type="button"
                  key={key}
                  className={clean ? "removed" : "kept"}
                  onClick={() => props.updateExperienceValue(key, !clean)}
                >
                  <span>
                    <small>{label}</small>
                    <b>{value}</b>
                  </span>
                  <AppIcon name="arrowRight" />
                  <strong>{clean ? "Removed" : "Kept"}</strong>
                </button>
              );
            })}
          </main>
          <aside>
            <AppIcon name="shield" size={52} />
            <strong>{removed} removed</strong>
            <small>privacy report</small>
            <div>
              {fields.map(([key]) => (
                <i
                  key={key}
                  className={props.experienceValues[key] ? "clean" : ""}
                />
              ))}
            </div>
          </aside>
        </div>
        <footer>
          <span>
            <AppIcon name="database" />
            <small>Selected</small>
            <strong>{removed} fields</strong>
          </span>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Pages</small>
            <strong>{page.pages || page.error || "Reading…"}</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>Clean PDF</strong>
          </span>
        </footer>
      </div>
    );
  }
  return (
    <div className="benchmark-preview flatten-pdf-preview">
      <header>
        <span>
          <i className="live-dot" />
          Form layer inspector
        </span>
        <em>All fields</em>
      </header>
      <div className="flatten-pdf-workspace">
        <div className="form-layer-stack">
          {["Text field", "Checkbox", "Dropdown", "Page content"].map(
            (label, index) => (
              <article
                key={label}
                style={{
                  transform: `translateY(${index * 18}px) translateX(${index * 7}px)`,
                }}
              >
                <span>{index === 1 ? <AppIcon name="check" /> : null}</span>
                <i />
                <i />
                <b>{label}</b>
              </article>
            ),
          )}
        </div>
        <div className="flatten-press">
          <i />
          <AppIcon name="layers-bold-duotone" size={40} />
          <strong>Flatten</strong>
          <i />
        </div>
        <article className="flat-result">
          {page.url ? (
            <img src={page.url} alt="Flattened PDF result" />
          ) : (
            <AppIcon name="document-text-bold-duotone" size={60} />
          )}
          <span>
            <AppIcon name="check" />
            Static appearance
          </span>
        </article>
      </div>
      <footer>
        <span>
          <AppIcon name="layers-bold-duotone" />
          <small>Input</small>
          <strong>Interactive fields</strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>Stable page</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Original</small>
          <strong>Untouched</strong>
        </span>
      </footer>
    </div>
  );
}

function PdfAnnotatorPreview(props: BenchmarkExperienceProps) {
  const [pagePreview, setPagePreview] = useState("");
  const [dragging, setDragging] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    void (async () => {
      if (!props.files[0]) return;
      const document = await loadPdfDocument(props.files[0]);
      const rendered = await renderPdfPage(document, 1, {
        scale: 1.25,
        format: "image/png",
      });
      if (!cancelled)
        setPagePreview((objectUrl = URL.createObjectURL(rendered.blob)));
    })().catch(() => {
      if (!cancelled) setPagePreview("");
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [props.files]);
  const moveAnnotation = (clientX: number, clientY: number) => {
    const bounds = pageRef.current?.getBoundingClientRect();
    if (!bounds) return;
    props.setAnnotationX(
      clamp(((clientX - bounds.left) / bounds.width) * 100, 5, 82),
    );
    props.setAnnotationY(
      clamp(((clientY - bounds.top) / bounds.height) * 100, 8, 88),
    );
  };
  return (
    <div className="benchmark-preview pdf-annotator-preview">
      <aside>
        <strong>Pages</strong>
        {[1, 2, 3, 4].map((page) => (
          <button
            type="button"
            key={page}
            className={page === 1 ? "selected" : ""}
            disabled={page !== 1}
          >
            <span>
              <i />
              <i />
              <i />
            </span>
            <b>{page}</b>
          </button>
        ))}
      </aside>
      <main
        ref={pageRef}
        onPointerMove={(event) => {
          if (dragging) moveAnnotation(event.clientX, event.clientY);
        }}
        onPointerUp={(event) => {
          if (dragging) moveAnnotation(event.clientX, event.clientY);
          setDragging(false);
        }}
        onPointerCancel={() => setDragging(false)}
      >
        {pagePreview ? (
          <img src={pagePreview} alt="First PDF page" />
        ) : (
          <div className="pdf-loading-sheet">
            <AppIcon name="document-text-bold-duotone" size={44} />
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
        <button
          type="button"
          className={`live-pdf-annotation kind-${props.annotationKind}`}
          style={{
            left: `${props.annotationX}%`,
            top: `${props.annotationY}%`,
            borderColor: props.annotationColor,
            background: `${props.annotationColor}20`,
            color: props.annotationColor,
          }}
          onClick={(event) => moveAnnotation(event.clientX, event.clientY)}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
        >
          <AppIcon
            name={
              props.annotationKind === "stamp"
                ? "fileCheck"
                : props.annotationKind === "highlight"
                  ? "magic"
                  : "pen-new-square-bold-duotone"
            }
          />
          <span>{props.note || "Reviewed"}</span>
        </button>
      </main>
      <footer>
        <span>
          <AppIcon name="restart" />
          Undo history: 1 action
        </span>
        <span>
          <AppIcon name="shield" />
          Local page rendering
        </span>
      </footer>
    </div>
  );
}

function useVideoProbe(url: string) {
  const [metadata, setMetadata] = useState({
    duration: 30,
    width: 1920,
    height: 1080,
  });
  useEffect(() => {
    if (!url) return;
    const video = document.createElement("video");
    video.preload = "metadata";
    video.src = url;
    video.onloadedmetadata = () =>
      setMetadata({
        duration:
          Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : 30,
        width: video.videoWidth || 1920,
        height: video.videoHeight || 1080,
      });
    return () => {
      video.removeAttribute("src");
      video.load();
    };
  }, [url]);
  return metadata;
}

function VideoCompressorPreview(props: BenchmarkExperienceProps) {
  const metadata = useVideoProbe(props.previewUrl);
  const includeAudio = Boolean(props.experienceValues.videoIncludeAudio);
  const mode = String(props.experienceValues.videoCompressionMode ?? "quality");
  const targetBytes =
    mode === "target"
      ? Number(props.experienceValues.videoTargetSizeMb ?? 12) * 1024 * 1024
      : ((Number(props.experienceValues.videoBitrateKbps ?? 900) +
          (includeAudio ? 128 : 0)) *
          1000 *
          metadata.duration) /
        8;
  const sourceBytes = props.files[0]?.size ?? 0;
  const savings = sourceBytes
    ? Math.max(0, Math.round((1 - targetBytes / sourceBytes) * 100))
    : 0;
  const chosenHeight = Number(props.experienceValues.videoHeight ?? 720);
  const outputHeight =
    chosenHeight > 0
      ? Math.min(chosenHeight, metadata.height)
      : metadata.height;
  const outputWidth =
    Math.round(
      (metadata.width * outputHeight) / Math.max(1, metadata.height) / 2,
    ) * 2;
  return (
    <div className="benchmark-preview video-compressor-preview">
      <header>
        <span>
          <i className="live-dot" />
          Live compression model
        </span>
        <em>
          {mode === "target"
            ? `${Number(props.experienceValues.videoTargetSizeMb ?? 12)} MB target`
            : `${Number(props.experienceValues.videoBitrateKbps ?? 900)} kbps`}
        </em>
      </header>
      <div className="compressor-player-shell">
        <video src={props.previewUrl} controls playsInline preload="metadata" />
        <div className="compressor-hud">
          <span>
            <small>Source</small>
            <strong>
              {metadata.width} × {metadata.height}
            </strong>
          </span>
          <AppIcon name="arrowRight" />
          <span>
            <small>Output</small>
            <strong>
              {outputWidth} × {outputHeight}
            </strong>
          </span>
        </div>
      </div>
      <div className="compression-meter">
        <div>
          <span
            style={{ width: `${Math.min(100, Math.max(8, 100 - savings))}%` }}
          />
        </div>
        <strong>{savings}%</strong>
        <small>estimated space saved</small>
      </div>
      <div className="video-metric-strip">
        <span>
          <AppIcon name="database" />
          <small>Original</small>
          <strong>{formatBytes(sourceBytes)}</strong>
        </span>
        <span className="accent">
          <AppIcon name="download" />
          <small>Estimated output</small>
          <strong>≈ {formatBytes(targetBytes)}</strong>
        </span>
        <span>
          <AppIcon name="clapperboard-play-bold-duotone" />
          <small>Recording</small>
          <strong>
            {Number(props.experienceValues.videoFps ?? 30)} fps ·{" "}
            {String(props.experienceValues.videoCodec ?? "auto").toUpperCase()}
          </strong>
        </span>
      </div>
    </div>
  );
}

function VideoConverterPreview(props: BenchmarkExperienceProps) {
  const metadata = useVideoProbe(props.previewUrl);
  const sourceType = (
    props.files[0]?.type.split("/").pop() ||
    props.files[0]?.name.split(".").pop() ||
    "VIDEO"
  ).toUpperCase();
  const codec = String(props.experienceValues.videoCodec ?? "auto");
  const chosenHeight = Number(props.experienceValues.videoHeight ?? 720);
  const outputHeight =
    chosenHeight > 0
      ? Math.min(chosenHeight, metadata.height)
      : metadata.height;
  return (
    <div className="benchmark-preview video-converter-preview">
      <div className="converter-preview-player">
        <video src={props.previewUrl} controls playsInline preload="metadata" />
        <span>
          <AppIcon name="play-circle-bold-duotone" />
          Source compatibility preview
        </span>
      </div>
      <div className="conversion-pipeline">
        <article>
          <i>
            <AppIcon name="video-frame-play-horizontal-bold-duotone" />
          </i>
          <small>Input container</small>
          <strong>{sourceType}</strong>
          <em>
            {metadata.width} × {metadata.height}
          </em>
        </article>
        <div className="conversion-engine">
          <span />
          <AppIcon name="restart" />
          <b>Local recorder</b>
          <small>decode → canvas → encode</small>
        </div>
        <article className="output">
          <i>
            <AppIcon name="fileCheck" />
          </i>
          <small>Output container</small>
          <strong>WEBM</strong>
          <em>
            {codec === "auto" ? "VP9 / VP8 fallback" : codec.toUpperCase()} ·{" "}
            {outputHeight}p max
          </em>
        </article>
      </div>
      <div className="compatibility-matrix">
        <span>
          <AppIcon name="check" />
          <b>Container</b>
          <em>WebM</em>
        </span>
        <span>
          <AppIcon name="check" />
          <b>Audio</b>
          <em>
            {props.experienceValues.videoIncludeAudio ? "Included" : "Removed"}
          </em>
        </span>
        <span>
          <AppIcon name="check" />
          <b>Range</b>
          <em>
            {props.experienceValues.videoTrimEnabled
              ? `${props.trimSeconds}s clip`
              : "Full video"}
          </em>
        </span>
      </div>
    </div>
  );
}

function VideoGifPreview(props: BenchmarkExperienceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const metadata = useVideoProbe(props.previewUrl);
  const start = clamp(props.trimStart, 0, Math.max(0, metadata.duration - 0.1));
  const end = clamp(start + props.trimSeconds, 0.5, metadata.duration);
  const frameCount = Math.min(
    60,
    Math.max(
      2,
      Math.round((end - start) * Number(props.experienceValues.gifFps ?? 10)),
    ),
  );
  const playLoop = async () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = start;
    await video.play();
  };
  return (
    <div className="benchmark-preview video-gif-preview">
      <div className="gif-player-stage">
        <video
          ref={videoRef}
          src={props.previewUrl}
          playsInline
          muted
          onTimeUpdate={(event) => {
            if (event.currentTarget.currentTime >= end)
              event.currentTarget.currentTime = start;
          }}
        />
        <button type="button" onClick={playLoop}>
          <AppIcon name="play-circle-bold-duotone" />
          Preview loop
        </button>
        <span className="gif-badge">
          GIF · {Number(props.experienceValues.gifWidth ?? 480)} px
        </span>
      </div>
      <div
        className="gif-filmstrip"
        aria-label={`${frameCount} sampled animation frames`}
      >
        {Array.from({ length: Math.min(10, frameCount) }, (_, index) => (
          <i
            key={index}
            style={{ "--frame-shift": `${index * 7}%` } as React.CSSProperties}
          >
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>
              {timeLabel(
                start +
                  ((end - start) * index) /
                    Math.max(1, Math.min(10, frameCount) - 1),
              )}
            </small>
          </i>
        ))}
      </div>
      <div className="gif-output-summary">
        <span>
          <AppIcon name="restart" />
          <small>Loop</small>
          <strong>
            {Number(props.experienceValues.gifLoop ?? 0) === 0
              ? "Forever"
              : `${Number(props.experienceValues.gifLoop)}×`}
          </strong>
        </span>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Frames</small>
          <strong>{frameCount}</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Palette</small>
          <strong>
            {Number(props.experienceValues.gifColors ?? 128)} colors
          </strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Encoder</small>
          <strong>Local GIF</strong>
        </span>
      </div>
    </div>
  );
}

function VideoAudioPreview(props: BenchmarkExperienceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const metadata = useVideoProbe(props.previewUrl);
  const selected = props.experienceValues.mediaAudioRange === "selection";
  const start = selected
    ? clamp(props.trimStart, 0, Math.max(0, metadata.duration - 0.1))
    : 0;
  const end = selected
    ? clamp(start + props.trimSeconds, 0.5, metadata.duration)
    : metadata.duration;
  const bars = useMemo(
    () =>
      Array.from(
        { length: 72 },
        (_, index) => 18 + ((index * 31 + index * index * 7) % 70),
      ),
    [],
  );
  const playRange = async () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = start;
    await video.play();
  };
  const selectionLeft = (start / Math.max(0.1, metadata.duration)) * 100;
  const selectionWidth =
    ((end - start) / Math.max(0.1, metadata.duration)) * 100;
  return (
    <div className="benchmark-preview video-audio-preview">
      <header>
        <span>
          <i className="live-dot" />
          Audio track monitor
        </span>
        <em>
          PCM WAV ·{" "}
          {Number(props.experienceValues.audioSampleRate ?? 44100) / 1000} kHz
        </em>
      </header>
      <video
        ref={videoRef}
        src={props.previewUrl}
        playsInline
        controls
        preload="metadata"
        onTimeUpdate={(event) => {
          if (selected && event.currentTarget.currentTime >= end)
            event.currentTarget.pause();
        }}
      />
      <div className="extracted-waveform">
        <div>
          {bars.map((height, index) => (
            <i key={index} style={{ height: `${height}%` }} />
          ))}
        </div>
        <span
          className="audio-range-selection"
          style={{
            left: `${selectionLeft}%`,
            width: `${Math.max(2, selectionWidth)}%`,
          }}
        >
          <b />
          <b />
        </span>
        <small>{timeLabel(start)}</small>
        <small>{timeLabel(end)}</small>
      </div>
      <button className="audio-range-play" type="button" onClick={playRange}>
        <AppIcon name="play-circle-bold-duotone" />
        Play {selected ? "selection" : "full track"}
      </button>
      <div className="audio-extraction-flow">
        <span>
          <AppIcon name="video-frame-play-horizontal-bold-duotone" />
          <small>Video</small>
          <strong>{metadata.duration.toFixed(1)} seconds</strong>
        </span>
        <AppIcon name="arrowRight" />
        <span className="output">
          <AppIcon name="music-notes-bold-duotone" />
          <small>Audio output</small>
          <strong>
            {props.experienceValues.audioChannels === 1 ? "Mono" : "Stereo"} ·
            16-bit WAV
          </strong>
        </span>
      </div>
    </div>
  );
}

function Mp4AudioInspectorPreview(props: BenchmarkExperienceProps) {
  const metadata = useVideoProbe(props.previewUrl);
  const bars = useMemo(
    () =>
      Array.from(
        { length: 58 },
        (_, index) => 16 + ((index * 29 + index * index * 11) % 76),
      ),
    [],
  );
  return (
    <div className="benchmark-preview mp4-audio-preview">
      <header>
        <span>
          <i className="live-dot" />
          MP4 container inspection
        </span>
        <em>{props.files[0]?.type || "video/mp4"}</em>
      </header>
      <div className="mp4-track-layout">
        <video src={props.previewUrl} controls playsInline preload="metadata" />
        <aside>
          <span>
            <AppIcon name="clapperboard-play-bold-duotone" />
            <small>Video stream</small>
            <strong>
              {metadata.width} × {metadata.height}
            </strong>
            <em>Preview only</em>
          </span>
          <span className="selected">
            <AppIcon name="music-notes-bold-duotone" />
            <small>Audio stream</small>
            <strong>Default readable track</strong>
            <em>Selected for WAV</em>
          </span>
        </aside>
      </div>
      <div className="mp4-wave-track">
        <label>
          <span>Audio 1</span>
          <b>
            {Number(props.experienceValues.audioChannels ?? 2) === 1
              ? "MONO"
              : "STEREO"}
          </b>
        </label>
        <div>
          {bars.map((height, index) => (
            <i key={index} style={{ height: `${height}%` }} />
          ))}
        </div>
      </div>
      <footer>
        <span>
          <AppIcon name="clock-circle-bold-duotone" />
          <small>Duration</small>
          <strong>{metadata.duration.toFixed(2)}s</strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Sample rate</small>
          <strong>
            {Number(props.experienceValues.audioSampleRate ?? 44100) / 1000} kHz
          </strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>16-bit PCM WAV</strong>
        </span>
      </footer>
    </div>
  );
}

function MuteVideoPreview(props: BenchmarkExperienceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const metadata = useVideoProbe(props.previewUrl);
  const full = props.experienceValues.videoMuteMode !== "range";
  const start = clamp(props.trimStart, 0, metadata.duration);
  const end = clamp(start + props.trimSeconds, start, metadata.duration);
  const left = (start / Math.max(0.1, metadata.duration)) * 100;
  const width = ((end - start) / Math.max(0.1, metadata.duration)) * 100;
  const fade = Number(props.experienceValues.videoMuteFade ?? 0.15);
  const updatePreviewVolume = (time: number) => {
    const video = videoRef.current;
    if (!video) return;
    if (full) {
      video.muted = true;
      return;
    }
    video.muted = false;
    video.volume =
      time < start - fade || time > end + fade
        ? 1
        : time < start
          ? (start - time) / Math.max(0.01, fade)
          : time <= end
            ? 0
            : (time - end) / Math.max(0.01, fade);
  };
  return (
    <div className="benchmark-preview mute-video-preview">
      <div className="mute-player">
        <video
          ref={videoRef}
          src={props.previewUrl}
          controls
          playsInline
          preload="metadata"
          muted={full}
          onTimeUpdate={(event) =>
            updatePreviewVolume(event.currentTarget.currentTime)
          }
        />
        <span>
          <AppIcon name="volume-cross-bold-duotone" />
          {full ? "Full video muted" : "Ranged mute preview"}
        </span>
      </div>
      <div className="mute-wave-timeline">
        <div>
          {Array.from({ length: 64 }, (_, index) => (
            <i
              key={index}
              style={{
                height: `${14 + ((index * 23 + index * index * 3) % 72)}%`,
              }}
            />
          ))}
        </div>
        {full ? (
          <span className="full-mute-zone">
            <AppIcon name="volume-cross-bold-duotone" />
            Silent output
          </span>
        ) : (
          <span
            className="mute-zone"
            style={{ left: `${left}%`, width: `${Math.max(1.5, width)}%` }}
          >
            <b />
            <em>Muted {timeLabel(end - start)}</em>
            <b />
          </span>
        )}
        <small>00:00</small>
        <small>{timeLabel(metadata.duration)}</small>
      </div>
      <div className="mute-status-strip">
        <span className={full ? "active" : ""}>
          <AppIcon name="volume-cross-bold-duotone" />
          <small>Coverage</small>
          <strong>
            {full ? "Entire track" : `${timeLabel(start)}–${timeLabel(end)}`}
          </strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Edge fade</small>
          <strong>{full ? "Not needed" : `${fade.toFixed(2)} seconds`}</strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Video</small>
          <strong>Preserved as WebM</strong>
        </span>
      </div>
    </div>
  );
}

function WhatsappVideoPreview(props: BenchmarkExperienceProps) {
  const metadata = useVideoProbe(props.previewUrl);
  const targetMb = Number(props.experienceValues.videoTargetSizeMb ?? 16);
  const estimatedBitrate = Math.max(
    250,
    Math.round(
      (targetMb * 8192) / Math.max(0.25, metadata.duration) -
        (props.experienceValues.videoIncludeAudio ? 128 : 0),
    ),
  );
  return (
    <div className="benchmark-preview whatsapp-video-preview">
      <div className="whatsapp-phone">
        <header>
          <span>
            <i />
            <b />
          </span>
          <strong>Private video preview</strong>
          <AppIcon name="shield" />
        </header>
        <main>
          <div className="message-video">
            <video
              src={props.previewUrl}
              controls
              playsInline
              preload="metadata"
            />
            <span>{timeLabel(metadata.duration)}</span>
          </div>
          <div className="message-meta">
            <span>
              <AppIcon name="fileCheck" />
              Ready after export
            </span>
            <em>Local preview</em>
          </div>
        </main>
      </div>
      <div className="share-compression-route">
        <span>
          <small>Original</small>
          <strong>{formatBytes(props.files[0]?.size ?? 0)}</strong>
        </span>
        <i>
          <b
            style={{
              width: `${Math.min(100, Math.max(18, ((targetMb * 1024 * 1024) / Math.max(1, props.files[0]?.size ?? 1)) * 100))}%`,
            }}
          />
        </i>
        <AppIcon name="arrowRight" />
        <span className="target">
          <small>Target</small>
          <strong>{targetMb} MB</strong>
        </span>
      </div>
      <div className="whatsapp-metrics">
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Frame</small>
          <strong>
            {Number(props.experienceValues.videoHeight ?? 720)}p maximum
          </strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Calculated video rate</small>
          <strong>{estimatedBitrate} kbps</strong>
        </span>
        <span>
          <AppIcon name="music-notes-bold-duotone" />
          <small>Audio</small>
          <strong>
            {props.experienceValues.videoIncludeAudio ? "Included" : "Removed"}
          </strong>
        </span>
      </div>
    </div>
  );
}

function SpeedVideoPreview(props: BenchmarkExperienceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const metadata = useVideoProbe(props.previewUrl);
  const ramp = props.experienceValues.videoSpeedMode === "ramp";
  const fixed = Number(props.experienceValues.fixedVideoSpeed ?? 1.25);
  const start = Number(props.experienceValues.videoSpeedStart ?? 0.75);
  const end = Number(props.experienceValues.videoSpeedEnd ?? 1.5);
  const rampDuration =
    Math.abs(end - start) < 0.001
      ? metadata.duration / start
      : (metadata.duration * (Math.log(end) - Math.log(start))) / (end - start);
  const outputDuration = ramp ? rampDuration : metadata.duration / fixed;
  const playPreview = async () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.playbackRate = ramp ? start : fixed;
    video.preservesPitch = props.experienceValues.videoPreservePitch !== false;
    await video.play();
  };
  return (
    <div className="benchmark-preview speed-video-preview">
      <div className="speed-player">
        <video
          ref={videoRef}
          src={props.previewUrl}
          playsInline
          controls
          preload="metadata"
          onTimeUpdate={(event) => {
            if (ramp)
              event.currentTarget.playbackRate = clamp(
                start +
                  (end - start) *
                    (event.currentTarget.currentTime /
                      Math.max(0.1, metadata.duration)),
                0.25,
                3,
              );
          }}
        />
        <button type="button" onClick={playPreview}>
          <AppIcon name="play-circle-bold-duotone" />
          Play {ramp ? "speed ramp" : `${fixed.toFixed(2)}×`}
        </button>
      </div>
      <div className="speed-curve-stage">
        <div className="speed-grid-lines">
          {Array.from({ length: 5 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
        <svg
          viewBox="0 0 500 130"
          role="img"
          aria-label={
            ramp
              ? `Speed rises from ${start} to ${end}`
              : `Fixed speed ${fixed}`
          }
        >
          <path
            d={
              ramp
                ? end >= start
                  ? "M10 112 C150 105 320 48 490 18"
                  : "M10 18 C160 30 330 100 490 112"
                : `M10 ${90 - fixed * 22} L490 ${90 - fixed * 22}`
            }
          />
          <circle
            cx="10"
            cy={ramp ? (end >= start ? 112 : 18) : 90 - fixed * 22}
            r="7"
          />
          <circle
            cx="490"
            cy={ramp ? (end >= start ? 18 : 112) : 90 - fixed * 22}
            r="7"
          />
        </svg>
        <span className="curve-start">
          {ramp ? start.toFixed(2) : fixed.toFixed(2)}×
        </span>
        <span className="curve-end">
          {ramp ? end.toFixed(2) : fixed.toFixed(2)}×
        </span>
      </div>
      <div className="speed-duration-cards">
        <span>
          <AppIcon name="clock-circle-bold-duotone" />
          <small>Original duration</small>
          <strong>{timeLabel(metadata.duration)}</strong>
        </span>
        <AppIcon name="arrowRight" />
        <span className="output">
          <AppIcon name="restart" />
          <small>New duration</small>
          <strong>{timeLabel(outputDuration)}</strong>
        </span>
        <span>
          <AppIcon name="music-notes-bold-duotone" />
          <small>Pitch</small>
          <strong>
            {props.experienceValues.videoPreservePitch
              ? "Preserved"
              : "Follows speed"}
          </strong>
        </span>
      </div>
    </div>
  );
}

function ThumbnailVideoPreview(props: BenchmarkExperienceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const metadata = useVideoProbe(props.previewUrl);
  const captureTime = clamp(
    Number(props.experienceValues.thumbnailTime ?? 1),
    0,
    Math.max(0, metadata.duration - 0.001),
  );
  const aspect = String(props.experienceValues.thumbnailAspect ?? "source");
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !props.previewUrl) return;
    const draw = () => {
      const sourceAspect =
        (video.videoWidth || metadata.width) /
        Math.max(1, video.videoHeight || metadata.height);
      const targetAspect =
        aspect === "16:9"
          ? 16 / 9
          : aspect === "1:1"
            ? 1
            : aspect === "9:16"
              ? 9 / 16
              : sourceAspect;
      let sx = 0,
        sy = 0,
        sw = video.videoWidth || metadata.width,
        sh = video.videoHeight || metadata.height;
      if (sourceAspect > targetAspect) {
        sw = sh * targetAspect;
        sx = ((video.videoWidth || metadata.width) - sw) / 2;
      } else if (sourceAspect < targetAspect) {
        sh = sw / targetAspect;
        sy = ((video.videoHeight || metadata.height) - sh) / 2;
      }
      canvas.width = 720;
      canvas.height = Math.round(720 / targetAspect);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(
        video,
        sx,
        sy,
        sw,
        sh,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const overlay = String(
        props.experienceValues.thumbnailOverlay ?? "",
      ).trim();
      if (overlay) {
        const fontSize = Math.max(25, Math.round(canvas.width * 0.052));
        const padding = Math.round(fontSize * 0.55);
        context.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
        context.textBaseline = "middle";
        const textWidth = Math.min(
          canvas.width - padding * 2,
          context.measureText(overlay).width,
        );
        const boxHeight = fontSize + padding;
        const y =
          props.experienceValues.thumbnailOverlayPosition === "top"
            ? padding
            : canvas.height - boxHeight - padding;
        context.fillStyle = "rgba(5,11,27,.78)";
        context.fillRect(padding, y, textWidth + padding * 1.25, boxHeight);
        context.fillStyle = "#fff";
        context.fillText(
          overlay.slice(0, 70),
          padding * 1.6,
          y + boxHeight / 2,
          canvas.width - padding * 3,
        );
      }
    };
    const seek = () => {
      if (Math.abs(video.currentTime - captureTime) < 0.002) draw();
      else video.currentTime = captureTime;
    };
    video.addEventListener("loadedmetadata", seek, { once: true });
    video.addEventListener("seeked", draw, { once: true });
    if (video.readyState >= 1) seek();
    return () => {
      video.removeEventListener("loadedmetadata", seek);
      video.removeEventListener("seeked", draw);
    };
  }, [
    props.previewUrl,
    captureTime,
    aspect,
    props.experienceValues.thumbnailOverlay,
    props.experienceValues.thumbnailOverlayPosition,
    metadata.width,
    metadata.height,
  ]);
  return (
    <div className="benchmark-preview thumbnail-video-preview">
      <video
        ref={videoRef}
        src={props.previewUrl}
        muted
        playsInline
        preload="metadata"
      />
      <div
        className={`thumbnail-canvas-stage aspect-${aspect.replace(":", "-")}`}
      >
        <canvas ref={canvasRef} />
        <i className="crop-corner tl" />
        <i className="crop-corner tr" />
        <i className="crop-corner bl" />
        <i className="crop-corner br" />
        <span>
          <AppIcon name="camera-bold-duotone" />
          {captureTime.toFixed(2)} seconds
        </span>
      </div>
      <div className="thumbnail-scrubber">
        <div>
          {Array.from({ length: 10 }, (_, index) => (
            <i key={index}>
              <AppIcon name="gallery-wide-bold-duotone" />
            </i>
          ))}
        </div>
        <input
          aria-label="Thumbnail frame scrubber"
          type="range"
          min="0"
          max={Math.max(0.1, metadata.duration)}
          step=".1"
          value={captureTime}
          onChange={(event) =>
            props.updateExperienceValue(
              "thumbnailTime",
              Number(event.target.value),
            )
          }
        />
        <span
          style={{
            left: `${(captureTime / Math.max(0.1, metadata.duration)) * 100}%`,
          }}
        />
      </div>
      <footer>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Output</small>
          <strong>
            {Number(props.experienceValues.thumbnailWidth ?? 1280)} px PNG
          </strong>
        </span>
        <span>
          <AppIcon name="crop-bold-duotone" />
          <small>Aspect</small>
          <strong>{aspect === "source" ? "Source frame" : aspect}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Capture</small>
          <strong>Local canvas</strong>
        </span>
      </footer>
    </div>
  );
}

function VideoMetadataPreview(props: BenchmarkExperienceProps) {
  const metadata = useVideoProbe(props.previewUrl);
  const file = props.files[0];
  const [hints, setHints] = useState({
    video: "Scanning…",
    audio: "Scanning…",
    tracks: 0,
  });
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!file) return;
      const bytes = new Uint8Array(
        await file.slice(0, Math.min(file.size, 8 * 1024 * 1024)).arrayBuffer(),
      );
      const header = new TextDecoder("latin1").decode(bytes);
      const video =
        [
          ["av01", "AV1"],
          ["vp09", "VP9"],
          ["V_VP9", "VP9"],
          ["V_VP8", "VP8"],
          ["hvc1", "HEVC"],
          ["hev1", "HEVC"],
          ["avc1", "H.264"],
        ].find(([token]) => header.includes(token))?.[1] ?? "Not exposed";
      const audio =
        [
          ["A_OPUS", "Opus"],
          ["Opus", "Opus"],
          ["mp4a", "AAC"],
          ["ec-3", "E-AC-3"],
          ["ac-3", "AC-3"],
        ].find(([token]) => header.includes(token))?.[1] ?? "Not exposed";
      const tracks = Math.max(
        header.match(/trak/g)?.length ?? 0,
        ["V_VP9", "V_VP8", "V_AV1", "A_OPUS", "A_VORBIS"].filter((token) =>
          header.includes(token),
        ).length,
      );
      if (!cancelled) setHints({ video, audio, tracks });
    })().catch(() => {
      if (!cancelled)
        setHints({ video: "Unavailable", audio: "Unavailable", tracks: 0 });
    });
    return () => {
      cancelled = true;
    };
  }, [file]);
  const view = String(props.experienceValues.metadataView ?? "summary");
  const bitrate =
    metadata.duration > 0 && file
      ? Math.round((file.size * 8) / metadata.duration / 1000)
      : 0;
  const jsonPreview = {
    ...(props.experienceValues.metadataIncludeFileName
      ? { fileName: file?.name }
      : {}),
    mimeType: file?.type || "unknown",
    containerHint: file?.name.split(".").pop()?.toLowerCase() || "unknown",
    sizeBytes: file?.size || 0,
    width: metadata.width,
    height: metadata.height,
    durationSeconds: Number(metadata.duration.toFixed(3)),
    approximateBitrateBps: bitrate * 1000,
    ...(props.experienceValues.metadataDetail === "technical"
      ? {
          videoCodecHint: hints.video,
          audioCodecHint: hints.audio,
          trackCountHint: hints.tracks || "Not exposed",
          frameRate: props.experienceValues.metadataIncludeUnavailable
            ? "Not exposed"
            : undefined,
          colorAndHdr: props.experienceValues.metadataIncludeUnavailable
            ? "Not exposed"
            : undefined,
        }
      : {}),
  };
  return (
    <div className="benchmark-preview video-metadata-preview">
      <header>
        <span>
          <AppIcon name="video-frame-play-horizontal-bold-duotone" />
          <b>{file?.name}</b>
          <small>
            {file?.type || "Unknown MIME"} · {formatBytes(file?.size ?? 0)}
          </small>
        </span>
        <em>
          <i className="live-dot" />
          Local inspection
        </em>
      </header>
      <nav aria-label="Metadata preview sections">
        {[
          ["summary", "Summary"],
          ["tracks", "Tracks"],
          ["json", "JSON"],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={view === value ? "selected" : ""}
            aria-pressed={view === value}
            onClick={() => props.updateExperienceValue("metadataView", value)}
          >
            {label}
          </button>
        ))}
      </nav>
      {view === "summary" ? (
        <main className="metadata-summary-grid">
          <span className="hero">
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>Frame</small>
            <strong>
              {metadata.width} × {metadata.height}
            </strong>
            <em>
              {metadata.width >= 3840
                ? "4K"
                : metadata.width >= 1920
                  ? "Full HD"
                  : metadata.width >= 1280
                    ? "HD"
                    : "Standard"}
            </em>
          </span>
          <span>
            <AppIcon name="clock-circle-bold-duotone" />
            <small>Duration</small>
            <strong>{timeLabel(metadata.duration)}</strong>
          </span>
          <span>
            <AppIcon name="graph-up-bold-duotone" />
            <small>Approx. bitrate</small>
            <strong>{bitrate || "—"} kbps</strong>
          </span>
          <span>
            <AppIcon name="code-file-bold-duotone" />
            <small>Video codec hint</small>
            <strong>{hints.video}</strong>
          </span>
          <span>
            <AppIcon name="music-notes-bold-duotone" />
            <small>Audio codec hint</small>
            <strong>{hints.audio}</strong>
          </span>
          <span>
            <AppIcon name="palette-bold-duotone" />
            <small>Color / HDR</small>
            <strong>Not exposed</strong>
          </span>
        </main>
      ) : view === "tracks" ? (
        <main className="metadata-track-table">
          <header>
            <span>Stream</span>
            <span>Type</span>
            <span>Codec hint</span>
            <span>Status</span>
          </header>
          <div>
            <i>V1</i>
            <b>Video</b>
            <span>{hints.video}</span>
            <em>Decoded</em>
          </div>
          <div>
            <i>A1</i>
            <b>Audio</b>
            <span>{hints.audio}</span>
            <em>{hints.audio === "Not exposed" ? "Unknown" : "Found"}</em>
          </div>
          {hints.tracks > 2
            ? Array.from(
                { length: Math.min(3, hints.tracks - 2) },
                (_, index) => (
                  <div key={index}>
                    <i>T{index + 3}</i>
                    <b>Track hint</b>
                    <span>Header structure</span>
                    <em>Found</em>
                  </div>
                ),
              )
            : null}
          <footer>
            <AppIcon name="warning" />
            Track labels are header hints, not guessed demuxer data.
          </footer>
        </main>
      ) : (
        <main className="metadata-json-view">
          <header>
            <span>
              <i />
              <i />
              <i />
              video-metadata.json
            </span>
            <b>Preview</b>
          </header>
          <pre>{JSON.stringify(jsonPreview, null, 2)}</pre>
        </main>
      )}
      <footer>
        <span>
          <AppIcon name="shield" />
          No upload
        </span>
        <span>
          <AppIcon name="fileCheck" />
          JSON export ready
        </span>
        <span>
          <AppIcon name="warning" />
          Unavailable fields stay honest
        </span>
      </footer>
    </div>
  );
}

function VideoTrimmerPreview(props: BenchmarkExperienceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(30);
  const [current, setCurrent] = useState(0);
  const end = clamp(props.trimStart + props.trimSeconds, 0.5, duration);
  const selectionLeft = duration ? (props.trimStart / duration) * 100 : 0;
  const selectionWidth = duration
    ? Math.max(2, ((end - props.trimStart) / duration) * 100)
    : 25;
  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = clamp(seconds, 0, duration);
    setCurrent(video.currentTime);
  };
  const playSelection = async () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = props.trimStart;
    await video.play();
  };
  return (
    <div className="benchmark-preview video-trimmer-preview">
      <div className="trim-player">
        <video
          ref={videoRef}
          src={props.previewUrl}
          playsInline
          controls
          onLoadedMetadata={(event) => {
            const next = Number.isFinite(event.currentTarget.duration)
              ? event.currentTarget.duration
              : 30;
            setDuration(next);
            props.setTrimStart(
              clamp(props.trimStart, 0, Math.max(0, next - 0.5)),
            );
            props.setTrimSeconds(clamp(props.trimSeconds, 0.5, next));
          }}
          onTimeUpdate={(event) => {
            const value = event.currentTarget.currentTime;
            setCurrent(value);
            if (value >= end) {
              event.currentTarget.pause();
              event.currentTarget.currentTime = props.trimStart;
            }
          }}
        />
        <span>
          <AppIcon name="video-frame-play-horizontal-bold-duotone" />
          Selection preview
        </span>
      </div>
      <div className="precision-timeline">
        <div className="filmstrip">
          {Array.from({ length: 12 }, (_, index) => (
            <i key={index}>
              <AppIcon name="video-frame-play-horizontal-bold-duotone" />
              <small>{timeLabel((duration * index) / 12)}</small>
            </i>
          ))}
        </div>
        <div
          className="trim-selection"
          style={{ left: `${selectionLeft}%`, width: `${selectionWidth}%` }}
        >
          <b />
          <b />
          <span>{timeLabel(end - props.trimStart)}</span>
        </div>
        <input
          className="trim-start-range"
          aria-label="Trim start handle"
          type="range"
          min="0"
          max={Math.max(0.5, duration - 0.5)}
          step="0.1"
          value={Math.min(props.trimStart, duration - 0.5)}
          onChange={(event) => props.setTrimStart(Number(event.target.value))}
        />
        <input
          className="trim-end-range"
          aria-label="Trim end handle"
          type="range"
          min=".5"
          max={duration}
          step="0.1"
          value={end}
          onChange={(event) =>
            props.setTrimSeconds(
              Math.max(0.5, Number(event.target.value) - props.trimStart),
            )
          }
        />
      </div>
      <div className="trim-transport">
        <button type="button" onClick={() => seek(Math.max(0, current - 0.1))}>
          −0.1s
        </button>
        <button
          className="play-selection"
          type="button"
          onClick={playSelection}
        >
          <AppIcon name="play-circle-bold-duotone" />
          Play selection
        </button>
        <button
          type="button"
          onClick={() => seek(Math.min(duration, current + 0.1))}
        >
          +0.1s
        </button>
        <span>
          <small>In</small>
          <strong>{timeLabel(props.trimStart)}</strong>
        </span>
        <span>
          <small>Out</small>
          <strong>{timeLabel(end)}</strong>
        </span>
      </div>
    </div>
  );
}

const audioWorkbenchBars = [
  24, 46, 70, 42, 84, 55, 34, 72, 90, 58, 31, 64, 78, 48, 28, 67, 92, 61, 39,
  75, 52, 88, 43, 69, 96, 57, 35, 74, 86, 49, 66, 32, 82, 54, 71, 40, 94, 63,
  47, 79, 56, 89, 37, 68, 85, 51, 73, 44,
];

function AudioTrackBars({ reverse = false }: { reverse?: boolean }) {
  const bars = reverse ? [...audioWorkbenchBars].reverse() : audioWorkbenchBars;
  return (
    <div className="purpose-audio-bars">
      {bars.map((height, index) => (
        <i key={index} style={{ height: `${height}%` }} />
      ))}
    </div>
  );
}

function PurposeAudioPlayer({
  src,
  speed = 1,
  preservePitch = true,
}: {
  src: string;
  speed?: number;
  preservePitch?: boolean;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.playbackRate = speed;
    ref.current.preservesPitch = preservePitch;
  }, [speed, preservePitch]);
  return <audio ref={ref} controls src={src} />;
}

function AudioWorkbenchPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const numeric = (key: string, fallback: number) =>
    Number(props.experienceValues[key] ?? fallback);
  if (kind === "audio-converter")
    return (
      <div className="purpose-audio-preview audio-converter-preview">
        <header>
          <span>
            <i className="live-dot" /> Decode → resample → encode
          </span>
          <em>Local WebAudio</em>
        </header>
        <div className="audio-conversion-route">
          <span>
            <AppIcon name="music-notes-bold-duotone" />
            <small>Source</small>
            <strong>
              {props.files[0]?.type.split("/").pop()?.toUpperCase() || "AUDIO"}
            </strong>
          </span>
          <div>
            <AudioTrackBars />
          </div>
          <i>
            <AppIcon name="arrowRight" />
          </i>
          <span className="output">
            <AppIcon name="fileCheck" />
            <small>Output</small>
            <strong>WAV</strong>
          </span>
        </div>
        <PurposeAudioPlayer src={props.previewUrl} />
        <footer>
          <span>
            <AppIcon name="settings" />
            <small>Sample rate</small>
            <strong>
              {numeric("audioSampleRate", 44100).toLocaleString()} Hz
            </strong>
          </span>
          <span>
            <AppIcon name="slider" />
            <small>Channels</small>
            <strong>
              {numeric("audioChannels", 2) === 1 ? "Mono" : "Stereo"}
            </strong>
          </span>
          <span>
            <AppIcon name="file" />
            <small>Bit depth</small>
            <strong>16-bit PCM</strong>
          </span>
        </footer>
      </div>
    );
  if (kind === "audio-trimmer") {
    const start = props.trimStart;
    const duration = Math.max(0.1, props.trimSeconds);
    const total = Math.max(60, start + duration + 5);
    const left = Math.min(92, (start / total) * 100);
    const width = Math.min(100 - left, (duration / total) * 100);
    return (
      <div className="purpose-audio-preview audio-trimmer-preview">
        <header>
          <span>
            <AppIcon name="slider" /> Precision selection
          </span>
          <em>{timeLabel(duration)}</em>
        </header>
        <div className="audio-selection-stage">
          <AudioTrackBars />
          <span
            className="audio-selection-mask"
            style={{ left: `${left}%`, width: `${Math.max(3, width)}%` }}
          >
            <b />
            <b />
            <em>
              {timeLabel(start)} — {timeLabel(start + duration)}
            </em>
          </span>
          <input
            aria-label="Audio trim start"
            type="range"
            min="0"
            max={Math.max(1, total - duration)}
            step=".05"
            value={Math.min(start, total - duration)}
            onChange={(event) => props.setTrimStart(Number(event.target.value))}
          />
          <div className="audio-fade-ramps">
            <i
              style={{
                width: `${Math.min(25, numeric("audioTrimFadeIn", 0.15) * 12)}%`,
              }}
            />
            <i
              style={{
                width: `${Math.min(25, numeric("audioTrimFadeOut", 0.2) * 12)}%`,
              }}
            />
          </div>
        </div>
        <PurposeAudioPlayer src={props.previewUrl} />
        <footer>
          <span>
            <small>Start</small>
            <strong>{timeLabel(start)}</strong>
          </span>
          <AppIcon name="arrowRight" />
          <span>
            <small>End</small>
            <strong>{timeLabel(start + duration)}</strong>
          </span>
          <span>
            <small>Selected</small>
            <strong>{duration.toFixed(2)}s</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "audio-speed-changer") {
    const preserve = props.experienceValues.audioPreservePitch !== false;
    return (
      <div className="purpose-audio-preview audio-speed-preview">
        <header>
          <span>
            <AppIcon name="clock-circle-bold-duotone" /> Time map
          </span>
          <em>{props.speed.toFixed(2)}×</em>
        </header>
        <div className="audio-speed-stage">
          <AudioTrackBars />
          <svg viewBox="0 0 500 150" preserveAspectRatio="none">
            <path
              d={`M10 125 C ${150 / props.speed} 95, ${330 * props.speed} 52, 490 25`}
            />
            <circle cx="10" cy="125" r="7" />
            <circle cx="490" cy="25" r="7" />
          </svg>
          <span className="speed-clock slow">
            <AppIcon name="clock-circle-bold-duotone" />
            <b>Source</b>
          </span>
          <span className="speed-clock fast">
            <AppIcon name="clock-circle-bold-duotone" />
            <b>{props.speed.toFixed(2)}×</b>
          </span>
        </div>
        <PurposeAudioPlayer
          src={props.previewUrl}
          speed={props.speed}
          preservePitch={preserve}
        />
        <footer>
          <span>
            <AppIcon name="clock-circle-bold-duotone" />
            <small>Duration</small>
            <strong>÷ {props.speed.toFixed(2)}</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Pitch</small>
            <strong>{preserve ? "Preserved" : "Shifts naturally"}</strong>
          </span>
          <span>
            <AppIcon name="settings" />
            <small>Engine</small>
            <strong>{preserve ? "Granular OLA" : "Playback rate"}</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "audio-volume-booster") {
    const meter = Math.min(100, (props.volume / 3) * 100);
    const limiter = props.experienceValues.audioLimiter !== false;
    return (
      <div className="purpose-audio-preview audio-volume-preview">
        <header>
          <span>
            <AppIcon name="volume-loud-bold-duotone" /> Gain staging
          </span>
          <em>{(20 * Math.log10(props.volume)).toFixed(1)} dB</em>
        </header>
        <div className="volume-wave-stage">
          <AudioTrackBars />
          <span className="volume-ceiling" />
          <i style={{ height: `${meter}%` }} />
          <b className={meter > 78 ? "hot" : ""}>
            {meter > 78 ? "Limiter catches peaks" : "Safe headroom"}
          </b>
        </div>
        <div className="audio-meter-pair">
          <span>
            <small>Input peak</small>
            <div>
              <i style={{ width: "63%" }} />
            </div>
            <strong>-4.2 dBFS</strong>
          </span>
          <span>
            <small>Predicted output</small>
            <div>
              <i style={{ width: `${Math.min(100, 63 * props.volume)}%` }} />
            </div>
            <strong>{limiter ? "≤ -1.0 dBFS" : "Uncapped"}</strong>
          </span>
        </div>
        <PurposeAudioPlayer src={props.previewUrl} />
        <footer>
          <span>
            <AppIcon name="slider" />
            <small>Gain</small>
            <strong>{props.volume.toFixed(1)}×</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Limiter</small>
            <strong>{limiter ? "Enabled" : "Off"}</strong>
          </span>
          <span>
            <AppIcon name="warning" />
            <small>Clipping</small>
            <strong>
              {limiter ? "Protected" : meter > 78 ? "Possible" : "Low risk"}
            </strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "audio-reverser") {
    const reversed = props.experienceValues.audioPreviewMode !== "source";
    return (
      <div className="purpose-audio-preview audio-reverse-preview">
        <header>
          <span>
            <AppIcon name="restart" /> Sample-order comparison
          </span>
          <em>{reversed ? "Reversed map" : "Forward source"}</em>
        </header>
        <div className="reverse-wave-pair">
          <section>
            <small>FORWARD</small>
            <AudioTrackBars />
          </section>
          <i>
            <AppIcon name="restart" />
          </i>
          <section className="reversed">
            <small>REVERSED</small>
            <AudioTrackBars reverse />
          </section>
        </div>
        <PurposeAudioPlayer src={props.previewUrl} />
        <footer>
          <span>
            <AppIcon name="arrowRight" />
            <small>First sample</small>
            <strong>{reversed ? "Output end" : "Source start"}</strong>
          </span>
          <span>
            <AppIcon name="arrowLeft" />
            <small>Last sample</small>
            <strong>{reversed ? "Output start" : "Source end"}</strong>
          </span>
          <span>
            <AppIcon name="fileCheck" />
            <small>Export</small>
            <strong>Reversed PCM</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (kind === "audio-fade-editor") {
    const fadeIn = numeric("audioFadeIn", 1.5);
    const fadeOut = numeric("audioFadeOut", 2);
    const total = Math.max(12, fadeIn + fadeOut + 4);
    return (
      <div className="purpose-audio-preview audio-fade-preview">
        <header>
          <span>
            <AppIcon name="magic" /> Draggable-style envelope
          </span>
          <em>
            {String(props.experienceValues.audioFadeCurve || "equal-power")}
          </em>
        </header>
        <div className="audio-envelope-stage">
          <AudioTrackBars />
          <svg viewBox="0 0 500 180" preserveAspectRatio="none">
            <path
              d={`M0 170 Q ${(fadeIn / total) * 500 * 0.55} 45 ${(fadeIn / total) * 500} 24 L ${500 - (fadeOut / total) * 500} 24 Q ${500 - (fadeOut / total) * 500 * 0.45} 55 500 170`}
            />
            <circle cx="0" cy="170" r="7" />
            <circle cx={(fadeIn / total) * 500} cy="24" r="7" />
            <circle cx={500 - (fadeOut / total) * 500} cy="24" r="7" />
            <circle cx="500" cy="170" r="7" />
          </svg>
          <span className="fade-label in">{fadeIn.toFixed(1)}s in</span>
          <span className="fade-label out">{fadeOut.toFixed(1)}s out</span>
        </div>
        <PurposeAudioPlayer src={props.previewUrl} />
        <footer>
          <span>
            <AppIcon name="arrowRight" />
            <small>Fade in</small>
            <strong>{fadeIn.toFixed(1)} seconds</strong>
          </span>
          <span>
            <AppIcon name="slider" />
            <small>Curve</small>
            <strong>
              {String(props.experienceValues.audioFadeCurve || "equal-power")}
            </strong>
          </span>
          <span>
            <AppIcon name="arrowLeft" />
            <small>Fade out</small>
            <strong>{fadeOut.toFixed(1)} seconds</strong>
          </span>
        </footer>
      </div>
    );
  }
  const duration = Math.min(30, props.trimSeconds);
  return (
    <div className="purpose-audio-preview ringtone-preview">
      <header>
        <span>
          <AppIcon name="smartphone-2-bold-duotone" /> Phone ringtone canvas
        </span>
        <em>
          {String(props.experienceValues.audioRingtonePreset || "iphone")}
        </em>
      </header>
      <div className="ringtone-layout">
        <div className="ringtone-phone">
          <img src={props.experience.artwork} alt="" />
          <span>
            <AppIcon name="music-notes-bold-duotone" />
            <b>{duration.toFixed(1)}s clip</b>
          </span>
        </div>
        <div className="ringtone-timeline">
          <AudioTrackBars />
          <span
            style={{
              left: `${Math.min(75, props.trimStart)}%`,
              width: `${Math.max(8, Math.min(92, (duration / 30) * 100))}%`,
            }}
          >
            <b />
            <b />
            <em>
              {timeLabel(props.trimStart)} —{" "}
              {timeLabel(props.trimStart + duration)}
            </em>
          </span>
        </div>
      </div>
      <PurposeAudioPlayer src={props.previewUrl} />
      <footer>
        <span>
          <AppIcon name="clock-circle-bold-duotone" />
          <small>Length</small>
          <strong>{duration.toFixed(1)} seconds</strong>
        </span>
        <span>
          <AppIcon name="volume-loud-bold-duotone" />
          <small>Loudness</small>
          <strong>{numeric("audioRingtoneGain", 1.15).toFixed(2)}×</strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>Phone-ready WAV</strong>
        </span>
      </footer>
    </div>
  );
}

function AudioCompressorPreview(props: BenchmarkExperienceProps) {
  const estimate = useMemo(() => {
    const file = props.files[0];
    if (!file) return 0;
    const ratio =
      props.audioBitrate <= 64 ? 0.24 : props.audioBitrate <= 128 ? 0.37 : 0.52;
    return Math.round(file.size * ratio);
  }, [props.files, props.audioBitrate]);
  const bars = useMemo(
    () =>
      Array.from(
        { length: 68 },
        (_, index) => 14 + ((index * 37 + index * index * 5) % 76),
      ),
    [],
  );
  return (
    <div className="benchmark-preview audio-compressor-preview">
      <header>
        <span>
          <i className="live-dot" />
          A/B compression monitor
        </span>
        <em>{props.audioBitrate} kbps profile</em>
      </header>
      <div className="ab-wave original">
        <label>A · Original</label>
        <div>
          {bars.map((height, index) => (
            <i key={index} style={{ height: `${height}%` }} />
          ))}
        </div>
        <strong>{formatBytes(props.files[0]?.size ?? 0)}</strong>
      </div>
      <audio src={props.previewUrl} controls preload="metadata" />
      <div className="ab-wave compressed">
        <label>B · Output profile</label>
        <div>
          {bars.map((height, index) => (
            <i
              key={index}
              style={{
                height: `${Math.max(8, height * (props.audioBitrate / 320 + 0.45))}%`,
              }}
            />
          ))}
        </div>
        <strong>≈ {formatBytes(estimate)}</strong>
      </div>
      <footer>
        <span>
          <AppIcon name="music-notes-bold-duotone" />
          <small>Sample rate</small>
          <strong>
            {props.audioBitrate <= 64
              ? "16 kHz"
              : props.audioBitrate <= 128
                ? "22.05 kHz"
                : "32 kHz"}
          </strong>
        </span>
        <span>
          <AppIcon name="slider" />
          <small>Channels</small>
          <strong>Mono</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Processing</small>
          <strong>Local WebAudio</strong>
        </span>
      </footer>
    </div>
  );
}

function DocumentFilePreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const sourceText = useFileText(props.files[0]);
  const fallbackTable =
    "Name,Category,Status\nImage Compressor,Image,Ready\nPDF Annotator,PDF,Ready\nVideo Trimmer,Video,Ready\nAudio Compressor,Audio,Ready";
  const tableText = sourceText.trim() || fallbackTable;
  const rows = tableText
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(0, 7)
    .map((row) => row.split(/,|\t/).slice(0, 5));
  const columnCount = Math.max(1, ...rows.map((row) => row.length));

  if (kind === "excel-to-csv") {
    const delimiter = String(props.experienceValues.documentDelimiter ?? ",");
    const delimiterName =
      delimiter === "\t" ? "Tab" : delimiter === ";" ? "Semicolon" : "Comma";
    return (
      <div className="benchmark-preview document-file-preview excel-csv-preview">
        <header>
          <span>
            <i className="live-dot" /> Workbook extraction map
          </span>
          <em>{props.files[0]?.name || "workbook.xlsx"}</em>
        </header>
        <div className="workbook-preview-shell">
          <nav>
            <button type="button" className="selected" disabled>
              Sheet 1
            </button>
            <button type="button" disabled>
              Summary
            </button>
            <button type="button" disabled>
              +
            </button>
          </nav>
          <div
            className="document-data-grid"
            style={{ gridTemplateColumns: `38px repeat(${columnCount}, 1fr)` }}
          >
            {rows.flatMap((row, rowIndex) => [
              <span className="row-number" key={`row-${rowIndex}`}>
                {rowIndex + 1}
              </span>,
              ...Array.from({ length: columnCount }, (_, columnIndex) => (
                <span
                  className={rowIndex === 0 ? "heading" : ""}
                  key={`${rowIndex}-${columnIndex}`}
                >
                  {row[columnIndex] ?? ""}
                </span>
              )),
            ])}
          </div>
        </div>
        <div className="document-transform-lane">
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Input</small>
            <strong>{rows.length} visible rows</strong>
          </span>
          <i>
            <AppIcon name="arrowRight" />
          </i>
          <span className="active">
            <AppIcon name="code-square-bold-duotone" />
            <small>CSV contract</small>
            <strong>{delimiterName} separated</strong>
          </span>
        </div>
        <footer>
          <span>
            {props.experienceValues.documentSheet === "all"
              ? "All worksheets"
              : "First worksheet"}
          </span>
          <span>
            {props.experienceValues.documentQuoteMode === "all"
              ? "Every field quoted"
              : "Minimal quoting"}
          </span>
          <span>
            {props.experienceValues.documentIncludeBom ? "UTF-8 BOM" : "UTF-8"}
          </span>
        </footer>
      </div>
    );
  }

  if (kind === "csv-to-excel")
    return (
      <div className="benchmark-preview document-file-preview csv-excel-preview">
        <header>
          <span>
            <i className="live-dot" /> Typed workbook preview
          </span>
          <em>.xlsx</em>
        </header>
        <div className="excel-window-preview">
          <div className="excel-formula-bar">
            <b>A1</b>
            <span>{rows[0]?.[0] || "Name"}</span>
          </div>
          <div
            className="document-data-grid excel-grid"
            style={{ gridTemplateColumns: `38px repeat(${columnCount}, 1fr)` }}
          >
            {rows.flatMap((row, rowIndex) => [
              <span className="row-number" key={`row-${rowIndex}`}>
                {rowIndex + 1}
              </span>,
              ...Array.from({ length: columnCount }, (_, columnIndex) => (
                <span
                  className={rowIndex === 0 ? "heading" : ""}
                  key={`${rowIndex}-${columnIndex}`}
                >
                  {row[columnIndex] ?? ""}
                  {props.experienceValues.documentTypedCells &&
                  rowIndex > 0 &&
                  columnIndex === 2 ? (
                    <i className="typed-cell-dot" />
                  ) : null}
                </span>
              )),
            ])}
            {props.experienceValues.documentFreezeHeader ? (
              <i className="freeze-row-line" />
            ) : null}
          </div>
          <footer>
            <span>
              {String(
                props.experienceValues.documentWorksheetName ?? "Converted CSV",
              )}
            </span>
            <button type="button" disabled>
              +
            </button>
          </footer>
        </div>
        <div className="workbook-feature-strip">
          <span
            className={props.experienceValues.documentTypedCells ? "on" : ""}
          >
            <AppIcon name="calculator-bold-duotone" /> Typed cells
          </span>
          <span
            className={props.experienceValues.documentFreezeHeader ? "on" : ""}
          >
            <AppIcon name="pin-bold-duotone" /> Frozen header
          </span>
          <span
            className={props.experienceValues.documentAutoFilter ? "on" : ""}
          >
            <AppIcon name="filter-bold-duotone" /> Filters
          </span>
        </div>
      </div>
    );

  if (kind === "txt-to-pdf") {
    const source =
      sourceText.trim() ||
      "Nextgen DLM\n\nA clean browser-first document created without uploading your content.\n\nClear typography, balanced spacing, and an honest downloadable PDF.";
    const landscape = props.experienceValues.pageOrientation === "landscape";
    const margin = Number(props.experienceValues.margin ?? 52);
    return (
      <div className="benchmark-preview document-file-preview text-pdf-preview">
        <header>
          <span>
            <i className="live-dot" /> Paginated PDF proof
          </span>
          <em>
            {String(props.experienceValues.pageSize ?? "A4")} ·{" "}
            {landscape ? "Landscape" : "Portrait"}
          </em>
        </header>
        <div
          className={`document-page-stage ${landscape ? "landscape" : "portrait"}`}
        >
          <article style={{ padding: `${Math.max(18, margin / 2.5)}px` }}>
            {props.experienceValues.pdfHeaderFooter ? (
              <header>
                <AppIcon name="document-text-bold-duotone" /> Nextgen document
                <span>01</span>
              </header>
            ) : null}
            <div
              style={{
                fontSize: `${Number(props.experienceValues.documentFontSize ?? 11) + 2}px`,
              }}
            >
              {source
                .split(/\r?\n/)
                .slice(0, 12)
                .map((line, index) =>
                  line ? (
                    index === 0 ? (
                      <h3 key={`${line}-${index}`}>{line}</h3>
                    ) : (
                      <p key={`${line}-${index}`}>{line}</p>
                    )
                  ) : (
                    <br key={`blank-${index}`} />
                  ),
                )}
            </div>
            {props.experienceValues.pdfHeaderFooter ? (
              <footer>1 / 1</footer>
            ) : null}
          </article>
          <aside>
            {[1, 2].map((page) => (
              <span className={page === 1 ? "selected" : ""} key={page}>
                <i />
                Page {page}
              </span>
            ))}
          </aside>
        </div>
        <footer>
          <span>
            <small>Body</small>
            <strong>
              {Number(props.experienceValues.documentFontSize ?? 11)} pt
            </strong>
          </span>
          <span>
            <small>Margins</small>
            <strong>{margin} pt</strong>
          </span>
          <span>
            <small>Header</small>
            <strong>
              {props.experienceValues.pdfHeaderFooter ? "On" : "Off"}
            </strong>
          </span>
        </footer>
      </div>
    );
  }

  const orderedFiles =
    props.experienceValues.documentMergeOrder === "reverse"
      ? [...props.files].reverse()
      : props.files;
  return (
    <div className="benchmark-preview document-file-preview merge-word-preview">
      <header>
        <span>
          <i className="live-dot" /> Document assembly rail
        </span>
        <em>{orderedFiles.length} sections</em>
      </header>
      <div className="merge-document-builder">
        <nav>
          {orderedFiles.map((file, index) => (
            <span key={`${file.name}-${index}`}>
              <i>{index + 1}</i>
              <AppIcon name="document-text-bold-duotone" />
              <b>{file.name.replace(/\.[^.]+$/, "")}</b>
              <small>{formatBytes(file.size)}</small>
            </span>
          ))}
        </nav>
        <div className="merge-output-pages">
          {orderedFiles.slice(0, 4).map((file, index) => (
            <article key={`${file.name}-page`}>
              {props.experienceValues.documentSectionTitles ? (
                <h3>{file.name.replace(/\.[^.]+$/, "")}</h3>
              ) : (
                <i className="merge-title-placeholder" />
              )}
              <p />
              <p />
              <p />
              <small>{index + 1}</small>
            </article>
          ))}
          <span className="merge-output-badge">
            <AppIcon name="documents-bold-duotone" />
            <b>Merged DOCX</b>
            <small>
              {props.experienceValues.documentPageBreaks
                ? "New page per section"
                : "Continuous flow"}
            </small>
          </span>
        </div>
      </div>
    </div>
  );
}

function ArchiveWorkbenchPreview(props: BenchmarkExperienceProps) {
  const kind = props.experience.experienceKind;
  const { entries, loading } = useArchiveEntries(
    kind === "zip-creator" ? undefined : props.files[0],
  );
  const values = props.experienceValues;
  const artwork = (
    <img
      className="archive-purpose-art"
      src={props.experience.artwork}
      alt=""
      aria-hidden="true"
    />
  );
  if (kind === "zip-creator") {
    const level = Number(values.archiveCompressionLevel ?? 6);
    const total = props.files.reduce((sum, file) => sum + file.size, 0);
    return (
      <div className="archive-purpose-preview archive-creator-preview">
        {artwork}
        <header>
          <span><AppIcon name="archive" /><small>ZIP package builder</small><strong>{props.files.length} queued files</strong></span>
          <em>Level {level}</em>
        </header>
        <div className="archive-creator-layout">
          <section className="archive-queue-panel">
            <div className="archive-panel-title"><span>File queue</span><b>{formatBytes(total)}</b></div>
            {props.files.slice(0, 8).map((file, index) => (
              <article key={`${file.name}-${index}`}>
                <i>{String(index + 1).padStart(2, "0")}</i>
                <AppIcon name="file" />
                <span><strong>{file.name}</strong><small>{file.type || "file"}</small></span>
                <em>{formatBytes(file.size)}</em>
              </article>
            ))}
          </section>
          <aside className="archive-compression-panel">
            <div className="archive-compression-dial" style={{ "--archive-level": `${(level / 9) * 100}%` } as React.CSSProperties}>
              <span><strong>L{level}</strong><small>compression</small></span>
            </div>
            <div className="archive-flow-line"><span>Files</span><i /><AppIcon name="arrowRight" /><i /><span>ZIP</span></div>
            <div className="archive-manifest-card">
              <AppIcon name="bill-list-bold-duotone" />
              <span><strong>Manifest</strong><small>{values.archiveIncludeManifest !== false ? "Included in output" : "Not included"}</small></span>
              <em>{values.archiveIncludeManifest !== false ? "ON" : "OFF"}</em>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  const pattern = String(values.archivePattern ?? "*").toLowerCase();
  const showHidden = values.archiveShowHidden === true;
  const filtered = entries.filter((entry) => {
    if (kind === "zip-inspector" && !showHidden && entry.hidden) return false;
    if (kind !== "zip-extractor" || !pattern || pattern === "*") return true;
    return pattern
      .split(",")
      .map((part) => part.trim().replaceAll("*", ""))
      .filter(Boolean)
      .some((part) => entry.name.toLowerCase().includes(part));
  });
  const selected = filtered.filter(
    (entry) =>
      !entry.directory &&
      !(values.archiveSkipUnsafe !== false && entry.suspicious),
  );
  const typeSummary = filtered
    .filter((entry) => !entry.directory)
    .reduce<Record<string, number>>((summary, entry) => {
      summary[entry.type] = (summary[entry.type] || 0) + 1;
      return summary;
    }, {});
  const suspiciousCount = entries.filter((entry) => entry.suspicious).length;

  if (kind === "zip-extractor")
    return (
      <div className="archive-purpose-preview archive-extractor-preview">
        {artwork}
        <header>
          <span><AppIcon name="archive" /><small>Selective extraction</small><strong>{props.files[0]?.name}</strong></span>
          <em>{selected.length} selected</em>
        </header>
        <div className="archive-search-strip"><AppIcon name="search" /><span>{pattern === "*" ? "All files" : pattern}</span><b>{filtered.length} matches</b></div>
        <div className="archive-extractor-layout">
          <section className="archive-tree-panel">
            <div className="archive-panel-title"><span>Archive tree</span><b>{loading ? "Reading…" : `${entries.length} entries`}</b></div>
            {filtered.slice(0, 10).map((entry, index) => (
              <article className={entry.suspicious ? "suspicious" : ""} key={`${entry.name}-${index}`}>
                <i style={{ marginLeft: `${Math.min(3, entry.name.split("/").length - 1) * 14}px` }} />
                <AppIcon name={entry.directory ? "files" : "file"} />
                <span><strong>{entry.name}</strong><small>{entry.directory ? "Folder" : formatBytes(entry.size)}</small></span>
                {entry.suspicious ? <AppIcon name="warning" /> : !entry.directory ? <AppIcon name="check" /> : null}
              </article>
            ))}
          </section>
          <aside className="archive-extraction-tray">
            <span className="tray-icon"><AppIcon name="download" /></span>
            <small>Extraction tray</small>
            <strong>{selected.length} files</strong>
            <p>{values.archiveFlattenFolders ? "Flat output" : "Folders preserved"}</p>
            <div><AppIcon name="shield" />{suspiciousCount ? `${suspiciousCount} unsafe blocked` : "Safe paths only"}</div>
          </aside>
        </div>
      </div>
    );

  return (
    <div className="archive-purpose-preview archive-inspector-preview">
      {artwork}
      <header>
        <span><AppIcon name="search" /><small>Read-only archive audit</small><strong>{props.files[0]?.name}</strong></span>
        <em>No extraction</em>
      </header>
      <div className="archive-inspector-layout">
        <section className="archive-tree-panel inspector-tree">
          <div className="archive-panel-title"><span>Folder tree</span><b>{loading ? "Reading…" : `${filtered.length} entries`}</b></div>
          {filtered.slice(0, 9).map((entry, index) => (
            <article className={entry.suspicious ? "suspicious" : ""} key={`${entry.name}-${index}`}>
              <i style={{ marginLeft: `${Math.min(3, entry.name.split("/").length - 1) * 14}px` }} />
              <AppIcon name={entry.directory ? "files" : "file"} />
              <span><strong>{entry.name}</strong><small>{entry.type.toUpperCase()} · {formatBytes(entry.size)}</small></span>
              {entry.suspicious ? <AppIcon name="warning" /> : null}
            </article>
          ))}
        </section>
        <aside className="archive-analysis-panel">
          <div className="archive-type-chart">
            <span className="archive-type-ring" />
            <div><strong>{Object.keys(typeSummary).length}</strong><small>file types</small></div>
          </div>
          <div className="archive-type-bars">
            {Object.entries(typeSummary).slice(0, 5).map(([type, count], index) => (
              <span key={type}><b>{type.toUpperCase()}</b><i style={{ width: `${Math.max(16, (count / Math.max(1, filtered.length)) * 100)}%`, "--bar-index": index } as React.CSSProperties} /><em>{count}</em></span>
            ))}
          </div>
          <div className={`archive-safety-status ${suspiciousCount ? "warning" : "safe"}`}>
            <AppIcon name={suspiciousCount ? "warning" : "shield"} />
            <span><strong>{suspiciousCount ? `${suspiciousCount} warning${suspiciousCount === 1 ? "" : "s"}` : "Paths look safe"}</strong><small>{values.archiveSafetyScan !== false ? "Safety scan enabled" : "Safety scan disabled"}</small></span>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function BenchmarkPreview(props: BenchmarkExperienceProps) {
  if (
    PDF_PREVIEW_EXPERIENCE_KINDS.has(
      props.experience.experienceKind ?? "",
    )
  )
    return <PdfPreviewExperience {...props} />;
  if (props.experience.experienceKind === "image-compressor")
    return <ImageCompressorPreview {...props} />;
  if (
    ["jpg-to-png", "png-to-jpg", "image-to-webp", "heic-to-jpg"].includes(
      props.experience.experienceKind ?? "",
    )
  )
    return <ImageConversionPreview {...props} />;
  if (props.experience.experienceKind === "image-resizer")
    return <ImageResizerPreview {...props} />;
  if (props.experience.experienceKind === "photo-cropper")
    return <PhotoCropperPreview {...props} />;
  if (props.experience.experienceKind === "image-to-pdf")
    return <ImageToPdfPreview {...props} />;
  if (props.experience.experienceKind === "gif-maker")
    return <GifMakerPreview {...props} />;
  if (props.experience.experienceKind === "image-ocr")
    return <ImageOcrPreview {...props} />;
  if (props.experience.experienceKind === "metadata-cleaner")
    return <MetadataCleanerPreview {...props} />;
  if (props.experience.experienceKind === "watermark-editor")
    return <WatermarkEditorPreview {...props} />;
  if (props.experience.experienceKind === "photo-collage")
    return <PhotoCollagePreview {...props} />;
  if (props.experience.experienceKind === "passport-photo")
    return <PassportPhotoPreview {...props} />;
  if (props.experience.experienceKind === "favicon-generator")
    return <FaviconGeneratorPreview {...props} />;
  if (props.experience.experienceKind === "social-resizer")
    return <SocialResizerPreview {...props} />;
  if (props.experience.experienceKind === "image-rotator")
    return <ImageRotatorPreview {...props} />;
  if (props.experience.experienceKind === "image-flipper")
    return <FlipImagePreview {...props} />;
  if (props.experience.experienceKind === "blur-editor")
    return <BlurImagePreview {...props} />;
  if (props.experience.experienceKind === "pixelate-editor")
    return <PixelateImagePreview {...props} />;
  if (props.experience.experienceKind === "grayscale-editor")
    return <GrayscaleImagePreview {...props} />;
  if (props.experience.experienceKind === "sepia-editor")
    return <SepiaImagePreview {...props} />;
  if (props.experience.experienceKind === "corner-rounder")
    return <CornerRounderPreview {...props} />;
  if (props.experience.experienceKind === "image-upscaler")
    return <ImageUpscalerPreview {...props} />;
  if (props.experience.experienceKind === "color-picker")
    return <ImageColorPickerPreview {...props} />;
  if (
    ["pdf-compressor", "pdf-to-word", "pdf-to-jpg", "pdf-to-excel"].includes(
      props.experience.experienceKind ?? "",
    )
  )
    return <PdfConversionPreview {...props} />;
  if (
    ["word-to-pdf", "jpg-to-pdf", "merge-pdf", "split-pdf"].includes(
      props.experience.experienceKind ?? "",
    )
  )
    return <PdfAssemblyPreview {...props} />;
  if (
    [
      "delete-pdf-pages",
      "password-protect-pdf",
      "remove-pdf-password",
      "sign-pdf",
    ].includes(props.experience.experienceKind ?? "")
  )
    return <PdfSecurityPreview {...props} />;
  if (
    ["pdf-ocr", "ppt-to-pdf", "rotate-pdf", "add-pdf-page-numbers"].includes(
      props.experience.experienceKind ?? "",
    )
  )
    return <PdfProductionPreview {...props} />;
  if (
    ["reverse-pdf-pages", "pdf-metadata-cleaner", "flatten-pdf-forms"].includes(
      props.experience.experienceKind ?? "",
    )
  )
    return <PdfFinalPreview {...props} />;
  if (props.experience.experienceKind === "pdf-annotator")
    return <PdfAnnotatorPreview {...props} />;
  if (props.experience.experienceKind === "video-compressor")
    return <VideoCompressorPreview {...props} />;
  if (props.experience.experienceKind === "video-converter")
    return <VideoConverterPreview {...props} />;
  if (props.experience.experienceKind === "video-to-gif")
    return <VideoGifPreview {...props} />;
  if (props.experience.experienceKind === "video-to-audio")
    return <VideoAudioPreview {...props} />;
  if (props.experience.experienceKind === "mp4-audio-inspector")
    return <Mp4AudioInspectorPreview {...props} />;
  if (props.experience.experienceKind === "mute-video")
    return <MuteVideoPreview {...props} />;
  if (props.experience.experienceKind === "whatsapp-video-compressor")
    return <WhatsappVideoPreview {...props} />;
  if (props.experience.experienceKind === "video-speed-changer")
    return <SpeedVideoPreview {...props} />;
  if (props.experience.experienceKind === "video-thumbnail-generator")
    return <ThumbnailVideoPreview {...props} />;
  if (props.experience.experienceKind === "video-metadata-inspector")
    return <VideoMetadataPreview {...props} />;
  if (props.experience.experienceKind === "video-trimmer")
    return <VideoTrimmerPreview {...props} />;
  if (
    ["zip-extractor", "zip-creator", "zip-inspector"].includes(
      props.experience.experienceKind ?? "",
    )
  )
    return <ArchiveWorkbenchPreview {...props} />;
  if (
    [
      "audio-converter",
      "audio-trimmer",
      "audio-speed-changer",
      "audio-volume-booster",
      "audio-reverser",
      "audio-fade-editor",
      "ringtone-maker",
    ].includes(props.experience.experienceKind ?? "")
  )
    return <AudioWorkbenchPreview {...props} />;
  if (
    [
      "excel-to-csv",
      "csv-to-excel",
      "txt-to-pdf",
      "merge-word-documents",
    ].includes(props.experience.experienceKind ?? "")
  )
    return <DocumentFilePreview {...props} />;
  return <AudioCompressorPreview {...props} />;
}
