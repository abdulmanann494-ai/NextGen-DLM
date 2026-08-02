"use client";

import Link from "next/link";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppIcon } from "./AppIcon";
import { CategoryIcon } from "./CategoryIcon";

export type HomeCategoryCard = {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  color: string;
  softColor: string;
  icon: string;
  count: number;
};

type HomeExperienceProps = {
  categories: HomeCategoryCard[];
  toolCount: number;
};

type CategoryFilter = "all" | "files" | "media" | "content" | "build" | "career";
type WorkbenchTab = "image" | "pdf" | "video" | "career";

/* Real photography, used wherever the mockups show a user's file. */
const SAMPLE_PHOTO = "/sample/landscape-photo.jpg";
const SAMPLE_PHOTO_ALT = "/sample/landscape-photo-alt.jpg";
const SAMPLE_VIDEO_FRAME = "/sample/video-frame.jpg";

const filterDefinitions: Array<{ id: CategoryFilter; label: string; icon: string; slugs?: string[] }> = [
  { id: "all", label: "All", icon: "widget" },
  { id: "files", label: "Files", icon: "files", slugs: ["image", "pdf", "document", "archive"] },
  { id: "media", label: "Media", icon: "video-frame-play-horizontal-bold-duotone", slugs: ["image", "video", "audio"] },
  { id: "content", label: "Content", icon: "file", slugs: ["document", "text", "social"] },
  { id: "build", label: "Build", icon: "code-square-bold-duotone", slugs: ["developer", "calculators"] },
  { id: "career", label: "Career", icon: "handshake", slugs: ["career"] },
];

const popularTools = [
  { label: "Image Compressor", icon: "gallery-wide-bold-duotone", href: "/tools/image/compress-image" },
  { label: "PDF to Word", icon: "document-text-bold-duotone", href: "/tools/pdf/pdf-to-word" },
  { label: "JSON Formatter", icon: "code-square-bold-duotone", href: "/tools/developer/json-formatter" },
  { label: "Password Generator", icon: "shield", href: "/tools/calculators/password-generator" },
  { label: "Video Trimmer", icon: "video-frame-play-horizontal-bold-duotone", href: "/tools/video/trim-video" },
];

/* Drives the searchable list inside the hero preview. `kind` picks which set of
   working controls the preview panel shows when the tool is selected. */
type FinderKind = "quality" | "resize" | "format" | "crop" | "color";

type FinderTool = {
  slug: string;
  title: string;
  description: string;
  icon: string;
  kind: FinderKind;
};

const finderTools: FinderTool[] = [
  { slug: "compress-image", title: "Image Compressor", description: "Compress JPG, PNG, WebP", icon: "gallery-wide-bold-duotone", kind: "quality" },
  { slug: "resize-image", title: "Image Resizer", description: "Resize by dimensions", icon: "gallery-round-bold-duotone", kind: "resize" },
  { slug: "image-to-webp", title: "Convert to WebP", description: "Modern image output", icon: "layers", kind: "format" },
  { slug: "crop-image", title: "Crop Image", description: "Crop by area or ratio", icon: "cursor", kind: "crop" },
  { slug: "image-color-picker", title: "Color Picker", description: "Inspect image colors", icon: "palette-bold-duotone", kind: "color" },
  { slug: "blur-image", title: "Blur Image", description: "Soften or hide detail", icon: "radial-blur-bold-duotone", kind: "quality" },
  { slug: "rotate-image", title: "Rotate Image", description: "Straighten and flip", icon: "restart", kind: "crop" },
  { slug: "image-upscaler", title: "Image Upscaler", description: "Enlarge without mush", icon: "magic", kind: "resize" },
];

const featuredCategories = ["image", "pdf", "video", "career"];

const SOURCE_WIDTH = 4032;
const SOURCE_HEIGHT = 3024;
const SOURCE_MB = 4.7;

const formatOptions = [
  { id: "webp", label: "WebP", mb: 1.6, note: "Best size for the web" },
  { id: "jpg", label: "JPG", mb: 3.1, note: "Widest compatibility" },
  { id: "png", label: "PNG", mb: 8.4, note: "Lossless, much larger" },
  { id: "avif", label: "AVIF", mb: 1.1, note: "Smallest, newer support" },
];

const cropRatios = [
  { id: "original", label: "Original", ratio: SOURCE_WIDTH / SOURCE_HEIGHT },
  { id: "square", label: "1:1", ratio: 1 },
  { id: "portrait", label: "4:5", ratio: 4 / 5 },
  { id: "wide", label: "16:9", ratio: 16 / 9 },
];

const workbenchTabs: Array<{ id: WorkbenchTab; label: string; icon: string }> = [
  { id: "image", label: "Image", icon: "gallery-wide-bold-duotone" },
  { id: "pdf", label: "PDF", icon: "document-text-bold-duotone" },
  { id: "video", label: "Video", icon: "video-frame-play-horizontal-bold-duotone" },
  { id: "career", label: "Career", icon: "handshake" },
];

const faqItems = [
  {
    question: "Are my files uploaded?",
    answer: "Many tools run directly in your browser. When a workflow needs temporary server processing, the tool explains that before you start.",
  },
  {
    question: "Do I need an account?",
    answer: "No. Every tool can be opened without creating an account, and there is no profile wall before your result.",
  },
  {
    question: "Which browsers are supported?",
    answer: "Current desktop and mobile browsers work best. Individual tools explain any format or codec limitation inside the workspace.",
  },
  {
    question: "Can I use tools on mobile?",
    answer: "Yes. Controls adapt for touch and smaller screens, though very large media jobs are usually easier on a desktop device.",
  },
  {
    question: "What happens to processed files?",
    answer: "Browser-processed files stay on your device. Temporary server requests are handled for the active job and are not used as a personal file library.",
  },
  {
    question: "Why do some formats have limits?",
    answer: "Browsers do not support every codec and document feature. Each tool shows honest limits instead of returning a renamed or fake file.",
  },
];

const ease = [0.22, 1, 0.36, 1] as const;

const sectionMotion = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.12 },
  transition: { duration: 0.52, ease },
};

const staggerParent = {
  initial: {},
  whileInView: {},
  viewport: { once: true, amount: 0.1 },
  transition: { staggerChildren: 0.05 },
};

const staggerChild = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  transition: { duration: 0.45, ease },
};

/* Counts a number up once it scrolls into view.
   The final value is what renders, so server and client markup always agree;
   the animation is written straight to the DOM node afterwards. */
function useCountUp(target: number) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || !inView || reduceMotion) return;
    const duration = 900;
    let raf = 0;
    let startedAt: number | null = null;
    const tick = (now: number) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / duration);
      node.textContent = String(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      node.textContent = String(target);
    };
  }, [inView, reduceMotion, target]);

  return ref;
}

/* A real photograph. `degrade` mirrors the chosen quality so the preview reacts to the slider. */
function ProductPhoto({
  compact = false,
  src = SAMPLE_PHOTO,
  degrade = 0,
  alt = "",
}: {
  compact?: boolean;
  src?: string;
  degrade?: number;
  alt?: string;
}) {
  return (
    <span className={compact ? "clean-product-photo compact" : "clean-product-photo"}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        style={degrade ? ({ "--photo-degrade": degrade } as CSSProperties) : undefined}
      />
    </span>
  );
}

function CategoryArt({ slug, name }: { slug: string; name: string }) {
  return (
    <span className="mini-category-art">
      <img src={`/tool-art/${slug}.webp`} alt={`${name} illustration`} loading="lazy" decoding="async" />
    </span>
  );
}

function MiniCategoryPreview({ slug, name, quality }: { slug: string; name: string; quality: number }) {
  if (slug === "image") {
    return (
      <div className="mini-category-preview mini-image-preview">
        <div><small>Before</small><ProductPhoto compact /></div>
        <div><small>After</small><ProductPhoto compact degrade={(95 - quality) / 60} /></div>
        <span>Ready <AppIcon name="check" size={13} /></span>
      </div>
    );
  }
  if (slug === "pdf") {
    return <div className="mini-category-preview mini-pdf-preview"><aside><i /><i /><i /></aside><article><strong>Project Proposal</strong><span /><span /><span /><span /><span /><span /><span /><footer><AppIcon name="text-field-focus-bold-duotone" size={15} /><AppIcon name="magic" size={15} /><AppIcon name="fileCheck" size={15} /></footer></article></div>;
  }
  if (slug === "video") {
    return <div className="mini-category-preview mini-video-preview"><ProductPhoto src={SAMPLE_VIDEO_FRAME} /><span className="mini-play-icon" aria-hidden="true"><AppIcon name="video-frame-play-horizontal-bold-duotone" size={22} /></span><footer><span /><i /><i /></footer></div>;
  }
  if (slug === "career") {
    return <div className="mini-category-preview mini-career-preview"><div><span>86</span><small>ATS score</small></div><article><b /><b /><b /><b /><b /></article><footer><small><AppIcon name="check" size={12} /> Skills match</small><small><AppIcon name="check" size={12} /> Experience</small></footer></div>;
  }
  return <div className="mini-category-preview mini-art-preview"><CategoryArt slug={slug} name={name} /></div>;
}

function SearchIcon({ size = 18 }: { size?: number }) {
  return <span className="search-affordance" aria-hidden="true"><AppIcon name="searchBar" size={size} /></span>;
}

/* Samples a handful of real colours out of the loaded photograph so the colour
   picker preview reports the actual image rather than invented swatches. */
function useSampledColors(src: string) {
  const [swatches, setSwatches] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.src = src;
    const read = () => {
      if (cancelled) return;
      const size = 32;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0, size, size);
      const points: Array<[number, number]> = [
        [size * 0.5, size * 0.12],
        [size * 0.2, size * 0.4],
        [size * 0.75, size * 0.45],
        [size * 0.35, size * 0.75],
        [size * 0.8, size * 0.85],
      ];
      const hex = points.map(([x, y]) => {
        const [r, g, b] = context.getImageData(Math.round(x), Math.round(y), 1, 1).data;
        return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
      });
      setSwatches(hex);
    };
    if (image.complete) read();
    else image.addEventListener("load", read, { once: true });
    return () => {
      cancelled = true;
    };
  }, [src]);

  return swatches;
}

function HeroWorkspace({ quality, setQuality }: { quality: number; setQuality: (value: number) => void }) {
  const [finderQuery, setFinderQuery] = useState("image");
  const [activeSlug, setActiveSlug] = useState("compress-image");
  const [scale, setScale] = useState(50);
  const [format, setFormat] = useState("webp");
  const [ratio, setRatio] = useState("square");
  const [pickedColor, setPickedColor] = useState(0);
  const swatches = useSampledColors(SAMPLE_PHOTO);

  const matches = useMemo(() => {
    const query = finderQuery.trim().toLowerCase();
    if (!query) return finderTools;
    return finderTools.filter((tool) => `${tool.title} ${tool.description}`.toLowerCase().includes(query));
  }, [finderQuery]);

  const active = finderTools.find((tool) => tool.slug === activeSlug) ?? finderTools[0];
  const isBlur = active.slug === "blur-image";
  const isRotate = active.slug === "rotate-image";
  const isUpscale = active.slug === "image-upscaler";

  const savings = Math.min(82, Math.max(18, Math.round((100 - quality) * 2.3)));
  const compressedMb = SOURCE_MB * (1 - savings / 100);
  const scaledWidth = Math.round((SOURCE_WIDTH * scale) / 100);
  const scaledHeight = Math.round((SOURCE_HEIGHT * scale) / 100);
  const scaledMb = Math.max(0.1, SOURCE_MB * (scale / 100) ** 2);
  const activeFormat = formatOptions.find((option) => option.id === format) ?? formatOptions[0];
  const activeRatio = cropRatios.find((option) => option.id === ratio) ?? cropRatios[0];
  const cropWidth = activeRatio.ratio >= SOURCE_WIDTH / SOURCE_HEIGHT ? SOURCE_WIDTH : Math.round(SOURCE_HEIGHT * activeRatio.ratio);
  const cropHeight = activeRatio.ratio >= SOURCE_WIDTH / SOURCE_HEIGHT ? Math.round(SOURCE_WIDTH / activeRatio.ratio) : SOURCE_HEIGHT;

  const reset = () => {
    setQuality(70);
    setScale(50);
    setFormat("webp");
    setRatio("square");
    setPickedColor(0);
  };

  return (
    <div className="clean-hero-workspace" aria-label={`Interactive ${active.title} demonstration`}>
      <aside className="hero-workspace-finder">
        <label>
          <SearchIcon size={16} />
          <input
            aria-label="Search the preview tool list"
            value={finderQuery}
            placeholder="Search tools"
            onChange={(event) => setFinderQuery(event.target.value)}
          />
        </label>
        <small>{matches.length === finderTools.length ? `Found ${matches.length} results` : `${matches.length} of ${finderTools.length} results`}</small>
        <div className="hero-finder-results">
          <AnimatePresence initial={false} mode="popLayout">
            {matches.slice(0, 5).map((tool) => (
              <motion.button
                layout
                type="button"
                key={tool.slug}
                aria-label={`Preview ${tool.title}`}
                aria-pressed={tool.slug === activeSlug}
                className={tool.slug === activeSlug ? "selected" : undefined}
                onClick={() => setActiveSlug(tool.slug)}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.2, ease }}
              >
                <AppIcon name={tool.icon} size={17} />
                <b>{tool.title}<small>{tool.description}</small></b>
              </motion.button>
            ))}
          </AnimatePresence>
          {matches.length === 0 ? <em className="hero-finder-empty">No match. Try “resize” or “crop”.</em> : null}
        </div>
        <Link href="/tools/image">View all image tools <AppIcon name="arrowRight" size={14} /></Link>
      </aside>

      <div className="hero-workspace-tool">
        <header>
          <div><span className="clean-tool-icon"><AppIcon name={active.icon} size={18} /></span><span><strong>{active.title}</strong><small>{active.description}</small></span></div>
          <button type="button" onClick={reset}><AppIcon name="restart" size={15} /> Reset</button>
        </header>
        <div className="hero-file-summary"><ProductPhoto compact /><span><strong>landscape-photo.jpg</strong><small>JPG · {SOURCE_MB} MB · {SOURCE_WIDTH} × {SOURCE_HEIGHT}</small></span><em>Ready <AppIcon name="check" size={13} /></em></div>

        {active.kind === "quality" ? (
          <>
            <div className="hero-quality-control">
              <label htmlFor="hero-quality">{isBlur ? "Blur strength" : "Quality"} <strong>{isBlur ? 100 - quality : quality}%</strong></label>
              <input id="hero-quality" type="range" min="35" max="95" value={quality} onChange={(event) => setQuality(Number(event.target.value))} />
              <small>{isBlur ? (quality <= 55 ? "Heavy blur, detail fully hidden." : "Light blur, shapes still readable.") : quality >= 85 ? "Near-original detail, larger file." : quality >= 60 ? "Balanced quality and file size." : "Smallest file, visible softening."}</small>
            </div>
            <div className="hero-result-preview">
              <div><small>Before</small><ProductPhoto /><span>{SOURCE_MB} MB</span></div>
              <div><small>After</small><ProductPhoto degrade={(95 - quality) / (isBlur ? 18 : 60)} /><span>{compressedMb.toFixed(1)} MB</span></div>
              <aside><small>{isBlur ? "Blur applied" : "Your savings"}</small><strong>{isBlur ? `${100 - quality}%` : `${savings}%`}</strong><span>{isBlur ? "Detail removed" : `${(SOURCE_MB - compressedMb).toFixed(1)} MB smaller`}</span></aside>
            </div>
          </>
        ) : null}

        {active.kind === "resize" ? (
          <>
            <div className="hero-quality-control">
              <label htmlFor="hero-scale">{isUpscale ? "Upscale to" : "Scale"} <strong>{scale}%</strong></label>
              <input id="hero-scale" type="range" min="10" max={isUpscale ? "200" : "100"} step="5" value={scale} onChange={(event) => setScale(Number(event.target.value))} />
              <small>{scaledWidth} × {scaledHeight} px output.</small>
            </div>
            <div className="hero-result-preview">
              <div><small>Original</small><ProductPhoto /><span>{SOURCE_WIDTH} × {SOURCE_HEIGHT}</span></div>
              <div><small>Resized</small><span className="hero-resize-frame" style={{ "--hero-resize-scale": Math.min(1, scale / 100) } as CSSProperties}><ProductPhoto /></span><span>{scaledWidth} × {scaledHeight}</span></div>
              <aside><small>Estimated size</small><strong>{scaledMb.toFixed(1)}</strong><span>MB as JPG</span></aside>
            </div>
          </>
        ) : null}

        {active.kind === "format" ? (
          <>
            <div className="hero-option-control">
              <span className="hero-control-label">Output format</span>
              <div className="hero-option-row">
                {formatOptions.map((option) => (
                  <button type="button" key={option.id} aria-pressed={format === option.id} className={format === option.id ? "active" : undefined} onClick={() => setFormat(option.id)}>{option.label}</button>
                ))}
              </div>
              <small>{activeFormat.note}</small>
            </div>
            <div className="hero-result-preview">
              <div><small>Source JPG</small><ProductPhoto /><span>{SOURCE_MB} MB</span></div>
              <div><small>{activeFormat.label} output</small><ProductPhoto /><span>{activeFormat.mb} MB</span></div>
              <aside><small>Size change</small><strong>{Math.abs(Math.round((1 - activeFormat.mb / SOURCE_MB) * 100))}%</strong><span>{activeFormat.mb < SOURCE_MB ? "smaller" : "larger"}</span></aside>
            </div>
          </>
        ) : null}

        {active.kind === "crop" ? (
          <>
            <div className="hero-option-control">
              <span className="hero-control-label">{isRotate ? "Straighten" : "Aspect ratio"}</span>
              <div className="hero-option-row">
                {cropRatios.map((option) => (
                  <button type="button" key={option.id} aria-pressed={ratio === option.id} className={ratio === option.id ? "active" : undefined} onClick={() => setRatio(option.id)}>{option.label}</button>
                ))}
              </div>
              <small>{cropWidth} × {cropHeight} px after {isRotate ? "straightening" : "cropping"}.</small>
            </div>
            <div className="hero-result-preview">
              <div><small>Source</small><ProductPhoto /><span>{SOURCE_WIDTH} × {SOURCE_HEIGHT}</span></div>
              <div><small>Result</small><span className="hero-crop-frame" style={{ "--hero-crop-ratio": activeRatio.ratio } as CSSProperties}><ProductPhoto /></span><span>{cropWidth} × {cropHeight}</span></div>
              <aside><small>Area kept</small><strong>{Math.round(((cropWidth * cropHeight) / (SOURCE_WIDTH * SOURCE_HEIGHT)) * 100)}%</strong><span>of the original</span></aside>
            </div>
          </>
        ) : null}

        {active.kind === "color" ? (
          <>
            <div className="hero-option-control">
              <span className="hero-control-label">Sampled from the photo</span>
              <div className="hero-swatch-row">
                {(swatches.length ? swatches : ["#8a8f7a", "#5c6a55", "#9fb08c", "#3f4a3c", "#c3cbb8"]).map((hex, index) => (
                  <button
                    type="button"
                    key={`${hex}-${index}`}
                    aria-label={`Select colour ${hex}`}
                    aria-pressed={pickedColor === index}
                    className={pickedColor === index ? "active" : undefined}
                    style={{ background: hex }}
                    onClick={() => setPickedColor(index)}
                  />
                ))}
              </div>
              <small>Click a swatch to read its value.</small>
            </div>
            <div className="hero-result-preview">
              <div><small>Source</small><ProductPhoto /><span>{SOURCE_WIDTH} × {SOURCE_HEIGHT}</span></div>
              <div><small>Picked</small><span className="hero-color-chip" style={{ background: (swatches.length ? swatches : ["#8a8f7a", "#5c6a55", "#9fb08c", "#3f4a3c", "#c3cbb8"])[pickedColor] }} /><span>{(swatches.length ? swatches : ["#8a8f7a", "#5c6a55", "#9fb08c", "#3f4a3c", "#c3cbb8"])[pickedColor]}</span></div>
              <aside><small>Copy as</small><strong className="hero-color-value">HEX</strong><span>{(swatches.length ? swatches : ["#8a8f7a"])[pickedColor] ?? "#8a8f7a"}</span></aside>
            </div>
          </>
        ) : null}

        <footer><span><AppIcon name="shield" size={15} /> Preview updates locally</span><Link href={`/tools/image/${active.slug}`}><AppIcon name="download" size={16} /> Open {active.title}</Link></footer>
      </div>
    </div>
  );
}

function ImageWorkbench({ quality, split, setQuality, setSplit }: { quality: number; split: number; setQuality: (value: number) => void; setSplit: (value: number) => void }) {
  const savings = Math.min(82, Math.max(18, Math.round((100 - quality) * 2.3)));
  const reduceMotion = useReducedMotion();
  const previewRef = useRef<HTMLDivElement>(null);
  const inView = useInView(previewRef, { once: true, amount: 0.5 });
  const swept = useRef(false);

  /* Sweep the comparison handle once, so the control explains itself before anyone touches it. */
  useEffect(() => {
    if (!inView || reduceMotion || swept.current) return;
    swept.current = true;
    const keyframes = [50, 62, 74, 80, 72, 58, 44, 32, 26, 34, 44, 50];
    let step = 0;
    const timer = setInterval(() => {
      setSplit(keyframes[step]);
      step += 1;
      if (step >= keyframes.length) clearInterval(timer);
    }, 110);
    return () => clearInterval(timer);
  }, [inView, reduceMotion, setSplit]);

  return (
    <div className="showcase-workbench image-showcase-workbench">
      <aside>
        <header><span className="clean-tool-icon"><AppIcon name="gallery-wide-bold-duotone" size={18} /></span><div><strong>Image Compressor</strong><small>Reduce file size while keeping quality.</small></div></header>
        <div className="showcase-file"><ProductPhoto compact /><span><b>landscape-photo.jpg</b><small>JPG · 4.7 MB · 4032 × 3024</small></span><em>Ready</em></div>
        <label className="showcase-range">Quality <strong>{quality}%</strong><input type="range" min="35" max="95" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></label>
        <div className="showcase-field-row"><label>Target size <span>{(4.7 * (1 - savings / 100)).toFixed(1)} MB</span></label><label>Output format <span>JPG <AppIcon name="arrowDown" size={13} /></span></label></div>
        <small className="showcase-label">Presets</small>
        <div className="showcase-presets"><button className={quality === 70 ? "active" : undefined} type="button" onClick={() => setQuality(70)}>Balanced</button><button className={quality === 48 ? "active" : undefined} type="button" onClick={() => setQuality(48)}>Smaller file</button><button className={quality === 88 ? "active" : undefined} type="button" onClick={() => setQuality(88)}>High quality</button></div>
        <label className="showcase-toggle"><span><b>Include metadata</b><small>Keep EXIF and color information.</small></span><input type="checkbox" /><i /></label>
      </aside>
      <div className="showcase-preview-column">
        <div className="compare-preview" ref={previewRef} style={{ "--compare-split": `${split}%` } as CSSProperties}>
          <ProductPhoto alt="Original photograph" />
          <div className="compare-after"><ProductPhoto degrade={(95 - quality) / 40} alt="Compressed photograph" /></div>
          <span className="compare-line"><i><AppIcon name="arrowLeft" size={13} /><AppIcon name="arrowRight" size={13} /></i></span>
          <input aria-label="Move before and after comparison" type="range" min="12" max="88" value={split} onChange={(event) => setSplit(Number(event.target.value))} />
          <small className="before-label">Before</small><small className="after-label">After</small>
        </div>
        <div className="showcase-result-bar"><span><small>Original</small><b>4.7 MB · 4032 × 3024</b></span><span><small>Compressed</small><b>{(4.7 * (1 - savings / 100)).toFixed(1)} MB · 4032 × 3024</b></span><aside><small>Your savings</small><strong>{savings}%</strong><em>{quality >= 78 ? "Looks great" : quality >= 55 ? "Good balance" : "Soft detail"}</em></aside></div>
        <footer><button type="button" onClick={() => { setQuality(70); setSplit(50); }}><AppIcon name="restart" size={16} /> Reset</button><button type="button" onClick={() => setSplit(split === 50 ? 68 : 50)}><AppIcon name="window" size={16} /> Preview</button><Link href="/tools/image/compress-image"><AppIcon name="download" size={16} /> Download compressed</Link></footer>
      </div>
    </div>
  );
}

function PdfWorkbench() {
  return <div className="showcase-workbench alternate-workbench"><aside className="alternate-copy"><span className="clean-tool-icon"><AppIcon name="document-text-bold-duotone" size={20} /></span><small>PDF ANNOTATOR</small><h3>Mark up the page, not your patience.</h3><p>Select pages, add text, highlight details, leave comments, and place a signature with a visible undo history.</p><div><span className="preview-chip active">Select</span><span className="preview-chip">Text</span><span className="preview-chip">Highlight</span><span className="preview-chip">Comment</span></div><Link href="/tools/pdf/pdf-annotator">Open PDF Annotator <AppIcon name="arrowRight" size={15} /></Link></aside><div className="large-pdf-preview"><nav><i /><i /><i /></nav><article><header>Project Proposal</header><h4>Executive Summary</h4><p><mark>This proposal outlines the strategy, deliverables, quality, and measurable results.</mark></p><p>The project is structured around clear outcomes and practical review.</p><figure className="pdf-inline-figure"><ProductPhoto src={SAMPLE_PHOTO_ALT} alt="Figure inside the sample document" /><figcaption>Fig 1 — Site survey photograph</figcaption></figure><span className="pdf-comment">Clarify this result</span><footer><AppIcon name="text-field-focus-bold-duotone" size={18} /><AppIcon name="magic" size={18} /><AppIcon name="fileCheck" size={18} /></footer></article></div></div>;
}

function VideoWorkbench() {
  const [playhead, setPlayhead] = useState(8.4);
  const reduceMotion = useReducedMotion();
  const [playing, setPlaying] = useState(true);

  /* A slow moving playhead reads as a real editor rather than a static picture. */
  useEffect(() => {
    if (!playing || reduceMotion) return;
    const timer = setInterval(() => setPlayhead((value) => (value >= 24.6 ? 5.2 : Number((value + 0.2).toFixed(1)))), 140);
    return () => clearInterval(timer);
  }, [playing, reduceMotion]);

  const clamp = (value: number) => Math.min(100, Math.max(0, value));
  const playheadPercent = clamp((playhead / 24.6) * 100);
  const format = (value: number) => `00:${String(Math.floor(value)).padStart(2, "0")}.${Math.round((value % 1) * 10)}`;

  return <div className="showcase-workbench alternate-workbench"><aside className="alternate-copy"><span className="clean-tool-icon"><AppIcon name="video-frame-play-horizontal-bold-duotone" size={20} /></span><small>VIDEO TRIMMER</small><h3>Choose the exact moment.</h3><p>Scrub frames, drag in and out points, type precise timestamps, preview the cut, then export the selected clip.</p><div><span className="preview-chip active">00:05.20</span><span className="preview-chip">00:15.80</span><span className="preview-chip">10.6 sec</span></div><Link href="/tools/video/trim-video">Open Video Trimmer <AppIcon name="arrowRight" size={15} /></Link></aside><div className="large-video-preview"><ProductPhoto src={SAMPLE_VIDEO_FRAME} alt="Video frame preview" /><button className="large-video-play" type="button" aria-label={playing ? "Pause preview" : "Play preview"} onClick={() => setPlaying((value) => !value)}><AppIcon name={playing ? "pause-circle-bold-duotone" : "play-circle-bold-duotone"} size={28} /></button><div className="video-time"><span>{format(playhead)} / 00:24.6</span><AppIcon name="music-notes-bold-duotone" size={16} /></div><div className="video-timeline">{Array.from({ length: 8 }, (_, index) => <i key={index}><ProductPhoto compact src={index % 2 === 0 ? SAMPLE_VIDEO_FRAME : SAMPLE_PHOTO_ALT} /></i>)}<span className="trim-selection"><b /><b /></span><span className="video-playhead" style={{ left: `${playheadPercent}%` }} aria-hidden="true" /></div><footer><span>00:00</span><span>00:05</span><span>00:10</span><span>00:15</span><span>00:20</span><span>00:25</span></footer></div></div>;
}

function CareerWorkbench() {
  const scoreRef = useCountUp(86);
  return <div className="showcase-workbench alternate-workbench"><aside className="alternate-copy"><span className="clean-tool-icon"><AppIcon name="handshake" size={20} /></span><small>ATS RESUME CHECKER</small><h3>Know what is working before you apply.</h3><p>Compare your resume with the job description, review section coverage, and see matched and missing keywords without false guarantees.</p><div><span className="preview-chip active">Resume</span><span className="preview-chip">Job description</span><span className="preview-chip">Match report</span></div><Link href="/tools/career/ats-resume-checker">Open ATS Checker <AppIcon name="arrowRight" size={15} /></Link></aside><div className="large-career-preview"><article><header><b>Jane Doe</b><small>Product Manager</small></header><section><h4>Summary</h4><p>Product manager with experience leading customer-focused launches.</p><h4>Experience</h4><p>Senior Product Manager · 2021—Present</p><ul><li>Led product roadmap and cross-functional delivery.</li><li>Improved activation through user research.</li></ul></section></article><aside><div className="ats-score"><strong ref={scoreRef as React.RefObject<HTMLElement>}>86</strong><small>ATS score</small></div><h4>Matched keywords</h4><div className="matched-terms"><span>Roadmap</span><span>User research</span><span>Product strategy</span></div><h4>Review next</h4><div className="missing-terms"><span>Stakeholder management</span><span>Agile</span></div></aside></div></div>;
}

export function HomeExperience({ categories, toolCount }: HomeExperienceProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>("image");
  const [quality, setQuality] = useState(70);
  const [compareSplit, setCompareSplit] = useState(50);
  const [openFaq, setOpenFaq] = useState(0);
  const reduceMotion = useReducedMotion();

  const visibleCategories = useMemo(() => {
    const definition = filterDefinitions.find((filter) => filter.id === categoryFilter);
    const list = definition?.slugs ? categories.filter((category) => definition.slugs?.includes(category.slug)) : categories;
    /* Featured cards span 7 of the 28 grid columns and compact ones span 4, so
       grouping the four featured cards first fills both rows exactly instead of
       leaving Career Studio orphaned on a row of its own. */
    return [...list].sort(
      (a, b) => Number(featuredCategories.includes(b.slug)) - Number(featuredCategories.includes(a.slug)),
    );
  }, [categories, categoryFilter]);

  return (
    <div className="clean-home">
      <section className="clean-hero page-shell" aria-labelledby="clean-home-title">
        <motion.div className="clean-hero-copy" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.48 }}>
          <span className="clean-kicker">{toolCount} purpose-built tools</span>
          <h1 id="clean-home-title">Useful tools.<br />Every task, one place.</h1>
          <p>Work with images, PDFs, video, audio, code, documents, content, calculations, and careers—right in your browser.</p>
          <form className="clean-hero-search" action="/all-tools">
            <SearchIcon size={20} />
            <label className="sr-only" htmlFor="clean-hero-search">Search all tools</label>
            <input id="clean-hero-search" name="q" placeholder="What do you need to do?" />
            <button type="submit">Search</button>
          </form>
          <span className="popular-label">Popular right now</span>
          <div className="clean-popular-tools">
            {popularTools.map((tool) => <Link href={tool.href} key={tool.href}><span><AppIcon name={tool.icon} size={21} /></span>{tool.label}</Link>)}
            <Link href="/all-tools"><span><AppIcon name="widget" size={21} /></span>All tools</Link>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.54, delay: 0.08 }}>
          <HeroWorkspace quality={quality} setQuality={setQuality} />
        </motion.div>
      </section>

      <motion.div className="clean-proof-row page-shell" {...staggerParent}>
        {[
          ["global", "Browser-first", "Runs locally where supported"],
          ["userCheck", "No account", "Open any tool immediately"],
          ["download", "Real downloads", "Correct formats and filenames"],
          ["window", "Clear previews", "See the result before export"],
        ].map(([icon, title, text]) => <motion.span key={title} {...staggerChild}><i><AppIcon name={icon} size={20} /></i><b>{title}<small>{text}</small></b></motion.span>)}
      </motion.div>

      <motion.section className="clean-category-section page-shell" {...sectionMotion} aria-labelledby="clean-category-title">
        <div className="clean-section-heading"><div><span className="clean-kicker">11 focused studios</span><h2 id="clean-category-title">Find the right workspace.</h2></div><p>From everyday tasks to specialized workflows, browse studios built around the result you need.</p><Link href="/all-tools">View all {toolCount} tools <AppIcon name="arrowRight" size={16} /></Link></div>
        <div className="clean-category-filters" role="tablist" aria-label="Filter tool studios">
          {filterDefinitions.map((filter) => (
            <button type="button" role="tab" aria-selected={categoryFilter === filter.id} className={categoryFilter === filter.id ? "active" : undefined} onClick={() => setCategoryFilter(filter.id)} key={filter.id}>
              {categoryFilter === filter.id ? <motion.span className="tab-indicator" layoutId="category-filter-pill" transition={{ duration: 0.28, ease }} /> : null}
              <AppIcon name={filter.icon} size={17} />{filter.label}
            </button>
          ))}
        </div>
        <motion.div layout className="clean-category-grid">
          <AnimatePresence mode="popLayout">
            {visibleCategories.map((category) => {
              const featured = featuredCategories.includes(category.slug);
              return <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .98 }} whileHover={reduceMotion ? undefined : { y: -5 }} transition={{ duration: 0.3, ease }} className={featured ? "clean-category-card featured" : "clean-category-card compact"} key={category.slug}><Link href={`/tools/${category.slug}`}><header><span><CategoryIcon name={category.icon} size={22} /></span><div><h3>{category.name}</h3><small>{category.count} tools</small></div></header><MiniCategoryPreview slug={category.slug} name={category.name} quality={quality} /><p>{category.description}</p><footer>{featured ? `Explore ${category.shortName.toLowerCase()} tools` : "Open studio"}<AppIcon name="arrowRight" size={16} /></footer></Link></motion.div>;
            })}
          </AnimatePresence>
        </motion.div>
      </motion.section>

      <motion.section className="clean-workbench-section page-shell" {...sectionMotion} aria-labelledby="clean-workbench-title">
        <div className="clean-section-heading workbench-heading"><div><span className="clean-kicker">Real workbenches</span><h2 id="clean-workbench-title">Built around the job.</h2></div><p>Every tool gets the controls, preview, guidance, and result state its task actually needs.</p></div>
        <div className="clean-workbench-tabs" role="tablist" aria-label="Featured workbench previews">
          {workbenchTabs.map((tab) => (
            <button type="button" role="tab" aria-selected={workbenchTab === tab.id} className={workbenchTab === tab.id ? "active" : undefined} onClick={() => setWorkbenchTab(tab.id)} key={tab.id}>
              {workbenchTab === tab.id ? <motion.span className="tab-indicator" layoutId="workbench-tab-pill" transition={{ duration: 0.28, ease }} /> : null}
              <AppIcon name={tab.icon} size={18} />{tab.label}
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={workbenchTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .22 }}>
            {workbenchTab === "image" ? <ImageWorkbench quality={quality} split={compareSplit} setQuality={setQuality} setSplit={setCompareSplit} /> : null}
            {workbenchTab === "pdf" ? <PdfWorkbench /> : null}
            {workbenchTab === "video" ? <VideoWorkbench /> : null}
            {workbenchTab === "career" ? <CareerWorkbench /> : null}
          </motion.div>
        </AnimatePresence>
      </motion.section>

      <motion.section className="clean-guidance-section page-shell" {...sectionMotion} aria-labelledby="clean-guidance-title">
        <div className="clean-centered-heading"><span className="clean-kicker">Simple by design</span><h2 id="clean-guidance-title">From task to result in three clear steps.</h2><p>Find the right tool, shape your result, and leave with something useful.</p></div>
        <motion.div className="clean-steps-grid" {...staggerParent}>
          <motion.article {...staggerChild}><span className="clean-step-number">01</span><header><i><AppIcon name="searchBar" size={20} /></i><h3>Find the right tool</h3></header><p>Search or browse workspaces built for your task.</p><div className="step-search-demo"><span><SearchIcon size={15} /> Compress image</span><small>1 result</small><b><AppIcon name="gallery-wide-bold-duotone" size={18} /> Image Compressor <AppIcon name="arrowRight" size={14} /></b></div></motion.article>
          <motion.article {...staggerChild}><span className="clean-step-number">02</span><header><i><AppIcon name="slider" size={20} /></i><h3>Shape the result</h3></header><p>Adjust settings and preview changes in real time.</p><div className="step-settings-demo"><label>Quality <b>{quality}%</b><span><i style={{ width: `${((quality - 35) / 60) * 100}%` }} /></span></label><div><label>Output format <b>JPG</b></label><ProductPhoto compact degrade={(95 - quality) / 60} /></div></div></motion.article>
          <motion.article {...staggerChild}><span className="clean-step-number">03</span><header><i><AppIcon name="download" size={20} /></i><h3>Download or copy</h3></header><p>Use the result immediately. No account required.</p><div className="step-result-demo"><ProductPhoto compact degrade={(95 - quality) / 60} /><span><b>landscape-compressed.jpg</b><small>JPG · {(4.7 * (1 - Math.min(82, Math.max(18, Math.round((100 - quality) * 2.3))) / 100)).toFixed(1)} MB</small></span><em>Complete</em><Link href="/tools/image/compress-image"><AppIcon name="download" size={16} /> Open download flow</Link></div></motion.article>
        </motion.div>

        <div className="clean-privacy-layout">
          <div className="clean-privacy-table" role="table" aria-label="Where data is processed by tool type">
            <div className="privacy-table-row head" role="row"><strong>Tool input</strong><strong>Browser-first support</strong><strong>Temporary processing</strong><strong>Honest note</strong></div>
            {[
              ["gallery-wide-bold-duotone", "Images", "Most tools", "Large or specialist jobs", "No personal file library"],
              ["document-text-bold-duotone", "PDF", "Many tools", "OCR and complex conversion", "Limits shown per tool"],
              ["music-notes-bold-duotone", "Audio", "Some tools", "Conversion and export", "Codec support varies"],
              ["video-frame-play-horizontal-bold-duotone", "Video", "Some tools", "Trimming and transcoding", "Large files need patience"],
              ["documents-bold-duotone", "Documents", "Many tools", "OCR and office conversion", "Layout support varies"],
              ["global", "URLs", "Metadata and previews", "Remote source checks", "Source permissions apply"],
            ].map(([icon, input, browser, temporary, note]) => <div className="privacy-table-row" role="row" key={input}><strong><AppIcon name={icon} size={17} />{input}</strong><span><AppIcon name="check" size={15} />{browser}</span><span><AppIcon name="warning" size={15} />{temporary}</span><span>{note}</span></div>)}
          </div>
          <aside className="clean-control-card"><span className="clean-tool-icon"><AppIcon name="shield" size={22} /></span><h3>You stay in control</h3><p>Privacy language should explain what happens, not hide behind a badge.</p><div><span><AppIcon name="window" size={18} /><b>Browser-first when supported<small>Your device does the work for many tools.</small></b></span><span><AppIcon name="userCheck" size={18} /><b>No account required<small>Start without creating a profile.</small></b></span><span><AppIcon name="question" size={18} /><b>Honest processing notes<small>Each workspace explains its own limits.</small></b></span></div><Link href="/privacy">Read our privacy approach <AppIcon name="arrowRight" size={15} /></Link></aside>
        </div>

        <motion.div className="clean-product-proof" {...staggerParent}>
          {[
            ["window", "Interactive previews", "See changes before export."],
            ["download", "Clear result downloads", "Correct filename and format."],
            ["userCheck", "No account required", "Use tools immediately."],
            ["warning", "Honest limitations", "Know browser and format limits."],
          ].map(([icon, title, text]) => <motion.span key={title} {...staggerChild}><i><AppIcon name={icon} size={21} /></i><b>{title}<small>{text}</small></b></motion.span>)}
        </motion.div>
      </motion.section>

      <motion.section className="clean-closing-section page-shell" {...sectionMotion} aria-labelledby="clean-faq-title">
        <div className="clean-faq-layout"><div><span className="clean-kicker">Common questions</span><h2 id="clean-faq-title">Clear answers before you start.</h2><p>Everything useful to know about privacy, formats, accounts, and browser limits.</p><Link href="/faq">View all FAQs <AppIcon name="arrowRight" size={16} /></Link></div><div className="clean-faq-list">{faqItems.map((item, index) => <div className={openFaq === index ? "open" : undefined} key={item.question}><button type="button" aria-expanded={openFaq === index} onClick={() => setOpenFaq(openFaq === index ? -1 : index)}>{item.question}<AppIcon name={openFaq === index ? "close" : "add"} size={18} /></button><AnimatePresence initial={false}>{openFaq === index ? <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>{item.answer}</motion.p> : null}</AnimatePresence></div>)}</div></div>

        <div className="clean-final-search">
          <div><h2>What do you need to do?</h2><p>Describe the task in plain language and we’ll find the right tool.</p><form action="/all-tools"><SearchIcon size={18} /><label className="sr-only" htmlFor="final-clean-search">Search tools</label><input id="final-clean-search" name="q" placeholder="Search tools, tasks, or formats…" /><button type="submit">Find my tool</button></form><Link href="/all-tools">Browse all {toolCount} tools <AppIcon name="arrowRight" size={15} /></Link></div><aside><strong>Popular searches</strong>{popularTools.slice(0, 3).map((tool) => <Link href={tool.href} key={tool.href}><span><AppIcon name={tool.icon} size={17} /></span><b>{tool.label}<small>{tool.label === "Image Compressor" ? "JPG, PNG, WebP" : tool.label === "PDF to Word" ? "Convert and edit" : "Validate and format"}</small></b><AppIcon name="arrowRight" size={14} /></Link>)}</aside>
        </div>
      </motion.section>
    </div>
  );
}
