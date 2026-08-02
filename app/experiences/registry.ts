import type { ToolDefinition } from "../data/tools";
import { tools } from "../data/tools";

export type ExperienceStatus = "benchmark" | "ready" | "planned";

export type ExperienceKind =
  | "image-compressor"
  | "pdf-annotator"
  | "video-compressor"
  | "video-converter"
  | "video-trimmer"
  | "video-to-gif"
  | "video-to-audio"
  | "mp4-audio-inspector"
  | "mute-video"
  | "whatsapp-video-compressor"
  | "video-speed-changer"
  | "video-thumbnail-generator"
  | "video-metadata-inspector"
  | "youtube-thumbnail"
  | "youtube-video-preview"
  | "youtube-timestamp-link"
  | "youtube-video-downloader"
  | "instagram-video-downloader"
  | "tiktok-video-downloader"
  | "facebook-video-downloader"
  | "x-video-downloader"
  | "vimeo-video-downloader"
  | "direct-video-downloader"
  | "stream-video-downloader"
  | "audio-compressor"
  | "audio-converter"
  | "audio-trimmer"
  | "audio-speed-changer"
  | "audio-volume-booster"
  | "audio-reverser"
  | "audio-fade-editor"
  | "ringtone-maker"
  | "excel-to-csv"
  | "csv-to-excel"
  | "txt-to-pdf"
  | "merge-word-documents"
  | "word-counter"
  | "csv-to-json"
  | "json-to-csv"
  | "markdown-to-html"
  | "html-to-text"
  | "text-to-word"
  | "csv-row-sorter"
  | "remove-empty-rows"
  | "word-frequency"
  | "invoice-generator"
  | "json-formatter"
  | "base64-encoder"
  | "url-encoder"
  | "qr-generator"
  | "html-minifier"
  | "css-minifier"
  | "color-converter"
  | "lorem-generator"
  | "csv-viewer"
  | "duplicate-line-remover"
  | "jwt-decoder"
  | "sha256-generator"
  | "xml-formatter"
  | "sql-formatter"
  | "slug-generator"
  | "uuid-generator"
  | "unix-timestamp-converter"
  | "regex-tester"
  | "utm-builder"
  | "case-converter"
  | "line-break-remover"
  | "line-sorter"
  | "text-reverser"
  | "find-and-replace"
  | "email-extractor"
  | "url-extractor"
  | "keyword-density"
  | "emoji-remover"
  | "character-frequency"
  | "text-diff"
  | "age-calculator"
  | "percentage-calculator"
  | "unit-converter"
  | "password-generator"
  | "bmi-calculator"
  | "loan-calculator"
  | "compound-interest-calculator"
  | "tip-calculator"
  | "discount-calculator"
  | "vat-calculator"
  | "fuel-cost-calculator"
  | "calorie-calculator"
  | "pace-calculator"
  | "sleep-calculator"
  | "time-duration-calculator"
  | "invoice-total-calculator"
  | "tweet-counter"
  | "linkedin-post-formatter"
  | "social-post-formatter"
  | "hashtag-generator"
  | "youtube-title-generator"
  | "instagram-caption-generator"
  | "social-bio-generator"
  | "whatsapp-link-generator"
  | "viral-hook-generator"
  | "username-generator"
  | "instagram-embed-generator"
  | "instagram-link-cleaner"
  | "tiktok-embed-generator"
  | "x-post-embed-generator"
  | "facebook-post-embed-generator"
  | "social-share-link-generator"
  | "zip-extractor"
  | "zip-creator"
  | "zip-inspector"
  | "resume-builder"
  | "cv-builder"
  | "ats-resume-checker"
  | "ats-resume-templates"
  | "job-description-matcher"
  | "cover-letter-builder"
  | "achievement-bullet-generator"
  | "linkedin-profile-optimizer"
  | "interview-prep-studio"
  | "jpg-to-png"
  | "png-to-jpg"
  | "image-to-webp"
  | "heic-to-jpg"
  | "image-resizer"
  | "photo-cropper"
  | "image-to-pdf"
  | "gif-maker"
  | "image-ocr"
  | "metadata-cleaner"
  | "watermark-editor"
  | "photo-collage"
  | "passport-photo"
  | "favicon-generator"
  | "social-resizer"
  | "image-rotator"
  | "image-flipper"
  | "blur-editor"
  | "pixelate-editor"
  | "grayscale-editor"
  | "sepia-editor"
  | "corner-rounder"
  | "image-upscaler"
  | "color-picker"
  | "pdf-compressor"
  | "pdf-to-word"
  | "pdf-to-jpg"
  | "pdf-to-excel"
  | "word-to-pdf"
  | "jpg-to-pdf"
  | "merge-pdf"
  | "split-pdf"
  | "delete-pdf-pages"
  | "password-protect-pdf"
  | "remove-pdf-password"
  | "sign-pdf"
  | "pdf-ocr"
  | "ppt-to-pdf"
  | "rotate-pdf"
  | "add-pdf-page-numbers"
  | "reverse-pdf-pages"
  | "pdf-metadata-cleaner"
  | "flatten-pdf-forms"
  | "webpage-to-pdf";

export type ToolExperienceDefinition = Pick<
  ToolDefinition,
  "experienceId" | "processorId" | "artwork" | "output" | "capabilities"
> & {
  route: `/tools/${string}/${string}`;
  category: string;
  slug: string;
  status: ExperienceStatus;
  experienceKind?: ExperienceKind;
};

const benchmarkKinds: Record<string, ExperienceKind> = {
  "image/compress-image": "image-compressor",
  "pdf/pdf-annotator": "pdf-annotator",
  "video/trim-video": "video-trimmer",
  "audio/compress-audio": "audio-compressor",
};

const readyKinds: Record<string, ExperienceKind> = {
  "image/jpg-to-png": "jpg-to-png",
  "image/png-to-jpg": "png-to-jpg",
  "image/image-to-webp": "image-to-webp",
  "image/heic-to-jpg": "heic-to-jpg",
  "image/resize-image": "image-resizer",
  "image/crop-image": "photo-cropper",
  "image/image-to-pdf": "image-to-pdf",
  "image/gif-maker": "gif-maker",
  "image/image-to-text": "image-ocr",
  "image/remove-metadata": "metadata-cleaner",
  "image/add-watermark": "watermark-editor",
  "image/photo-collage": "photo-collage",
  "image/passport-photo": "passport-photo",
  "image/favicon-generator": "favicon-generator",
  "image/social-media-resizer": "social-resizer",
  "image/rotate-image": "image-rotator",
  "image/flip-image": "image-flipper",
  "image/blur-image": "blur-editor",
  "image/pixelate-image": "pixelate-editor",
  "image/grayscale-image": "grayscale-editor",
  "image/sepia-image": "sepia-editor",
  "image/round-image-corners": "corner-rounder",
  "image/image-upscaler": "image-upscaler",
  "image/image-color-picker": "color-picker",
  "pdf/compress-pdf": "pdf-compressor",
  "pdf/pdf-to-word": "pdf-to-word",
  "pdf/pdf-to-jpg": "pdf-to-jpg",
  "pdf/pdf-to-excel": "pdf-to-excel",
  "pdf/word-to-pdf": "word-to-pdf",
  "pdf/jpg-to-pdf": "jpg-to-pdf",
  "pdf/merge-pdf": "merge-pdf",
  "pdf/split-pdf": "split-pdf",
  "pdf/delete-pdf-pages": "delete-pdf-pages",
  "pdf/password-protect-pdf": "password-protect-pdf",
  "pdf/remove-pdf-password": "remove-pdf-password",
  "pdf/sign-pdf": "sign-pdf",
  "pdf/pdf-ocr": "pdf-ocr",
  "pdf/ppt-to-pdf": "ppt-to-pdf",
  "pdf/rotate-pdf": "rotate-pdf",
  "pdf/add-pdf-page-numbers": "add-pdf-page-numbers",
  "pdf/reverse-pdf-pages": "reverse-pdf-pages",
  "pdf/clean-pdf-metadata": "pdf-metadata-cleaner",
  "pdf/flatten-pdf": "flatten-pdf-forms",
  "pdf/webpage-to-pdf": "webpage-to-pdf",
  "video/compress-video": "video-compressor",
  "video/convert-video": "video-converter",
  "video/video-to-gif": "video-to-gif",
  "video/video-to-mp3": "video-to-audio",
  "video/mp4-to-mp3": "mp4-audio-inspector",
  "video/mute-video": "mute-video",
  "video/whatsapp-compressor": "whatsapp-video-compressor",
  "video/video-speed-changer": "video-speed-changer",
  "video/video-thumbnail-generator": "video-thumbnail-generator",
  "video/video-metadata-inspector": "video-metadata-inspector",
  "video/youtube-thumbnail": "youtube-thumbnail",
  "video/youtube-video-preview": "youtube-video-preview",
  "video/youtube-timestamp-link": "youtube-timestamp-link",
  "video/youtube-video-downloader": "youtube-video-downloader",
  "video/instagram-video-downloader": "instagram-video-downloader",
  "video/tiktok-video-downloader": "tiktok-video-downloader",
  "video/facebook-video-downloader": "facebook-video-downloader",
  "video/x-video-downloader": "x-video-downloader",
  "video/vimeo-video-downloader": "vimeo-video-downloader",
  "video/direct-video-downloader": "direct-video-downloader",
  "video/stream-video-downloader": "stream-video-downloader",
  "audio/convert-audio": "audio-converter",
  "audio/trim-audio": "audio-trimmer",
  "audio/audio-speed": "audio-speed-changer",
  "audio/audio-volume-booster": "audio-volume-booster",
  "audio/reverse-audio": "audio-reverser",
  "audio/fade-audio": "audio-fade-editor",
  "audio/ringtone-maker": "ringtone-maker",
  "document/excel-to-csv": "excel-to-csv",
  "document/csv-to-excel": "csv-to-excel",
  "document/txt-to-pdf": "txt-to-pdf",
  "document/merge-word": "merge-word-documents",
  "document/word-counter": "word-counter",
  "document/csv-to-json": "csv-to-json",
  "document/json-to-csv": "json-to-csv",
  "document/markdown-to-html": "markdown-to-html",
  "document/html-to-text": "html-to-text",
  "document/text-to-word": "text-to-word",
  "document/sort-csv": "csv-row-sorter",
  "document/remove-empty-rows": "remove-empty-rows",
  "document/word-frequency": "word-frequency",
  "document/invoice-generator": "invoice-generator",
  "developer/json-formatter": "json-formatter",
  "developer/base64-encoder": "base64-encoder",
  "developer/url-encoder": "url-encoder",
  "developer/qr-generator": "qr-generator",
  "developer/html-minifier": "html-minifier",
  "developer/css-minifier": "css-minifier",
  "developer/color-converter": "color-converter",
  "developer/lorem-generator": "lorem-generator",
  "developer/csv-viewer": "csv-viewer",
  "developer/duplicate-line-remover": "duplicate-line-remover",
  "developer/jwt-decoder": "jwt-decoder",
  "developer/sha256-generator": "sha256-generator",
  "developer/xml-formatter": "xml-formatter",
  "developer/sql-formatter": "sql-formatter",
  "developer/slug-generator": "slug-generator",
  "developer/uuid-generator": "uuid-generator",
  "developer/unix-timestamp-converter": "unix-timestamp-converter",
  "developer/regex-tester": "regex-tester",
  "developer/utm-builder": "utm-builder",
  "text/case-converter": "case-converter",
  "text/remove-line-breaks": "line-break-remover",
  "text/sort-lines": "line-sorter",
  "text/reverse-text": "text-reverser",
  "text/find-and-replace": "find-and-replace",
  "text/extract-emails": "email-extractor",
  "text/extract-urls": "url-extractor",
  "text/keyword-density": "keyword-density",
  "text/remove-emojis": "emoji-remover",
  "text/character-frequency": "character-frequency",
  "text/text-diff": "text-diff",
  "calculators/age-calculator": "age-calculator",
  "calculators/percentage-calculator": "percentage-calculator",
  "calculators/unit-converter": "unit-converter",
  "calculators/password-generator": "password-generator",
  "calculators/bmi-calculator": "bmi-calculator",
  "calculators/loan-calculator": "loan-calculator",
  "calculators/compound-interest-calculator": "compound-interest-calculator",
  "calculators/tip-calculator": "tip-calculator",
  "calculators/discount-calculator": "discount-calculator",
  "calculators/vat-calculator": "vat-calculator",
  "calculators/fuel-cost-calculator": "fuel-cost-calculator",
  "calculators/calorie-calculator": "calorie-calculator",
  "calculators/pace-calculator": "pace-calculator",
  "calculators/sleep-calculator": "sleep-calculator",
  "calculators/time-duration-calculator": "time-duration-calculator",
  "calculators/invoice-total-calculator": "invoice-total-calculator",
  "social/tweet-counter": "tweet-counter",
  "social/linkedin-post-formatter": "linkedin-post-formatter",
  "social/social-post-formatter": "social-post-formatter",
  "social/hashtag-generator": "hashtag-generator",
  "social/youtube-title-generator": "youtube-title-generator",
  "social/instagram-caption-generator": "instagram-caption-generator",
  "social/social-bio-generator": "social-bio-generator",
  "social/whatsapp-link-generator": "whatsapp-link-generator",
  "social/viral-hook-generator": "viral-hook-generator",
  "social/username-generator": "username-generator",
  "social/instagram-embed-generator": "instagram-embed-generator",
  "social/instagram-link-cleaner": "instagram-link-cleaner",
  "social/tiktok-embed-generator": "tiktok-embed-generator",
  "social/x-post-embed-generator": "x-post-embed-generator",
  "social/facebook-post-embed-generator": "facebook-post-embed-generator",
  "social/social-share-link-generator": "social-share-link-generator",
  "archive/zip-extractor": "zip-extractor",
  "archive/zip-creator": "zip-creator",
  "archive/zip-inspector": "zip-inspector",
  "career/resume-builder": "resume-builder",
  "career/cv-builder": "cv-builder",
  "career/ats-resume-checker": "ats-resume-checker",
  "career/ats-resume-templates": "ats-resume-templates",
  "career/job-description-matcher": "job-description-matcher",
  "career/cover-letter-builder": "cover-letter-builder",
  "career/achievement-bullet-generator": "achievement-bullet-generator",
  "career/linkedin-profile-optimizer": "linkedin-profile-optimizer",
  "career/interview-prep-studio": "interview-prep-studio",
};

const entries: ToolExperienceDefinition[] = tools.map((tool) => {
  const benchmarkKind = benchmarkKinds[tool.experienceId];
  const readyKind = readyKinds[tool.experienceId];
  const experienceKind = benchmarkKind ?? readyKind;
  return {
    experienceId: tool.experienceId,
    processorId: tool.processorId,
    artwork: tool.artwork,
    output: tool.output,
    capabilities: tool.capabilities,
    route: `/tools/${tool.category}/${tool.slug}`,
    category: tool.category,
    slug: tool.slug,
    status: benchmarkKind ? "benchmark" : readyKind ? "ready" : "planned",
    ...(experienceKind ? { experienceKind } : {}),
  };
});

export const experienceRegistry = new Map(
  entries.map((entry) => [entry.experienceId, entry]),
);

if (experienceRegistry.size !== tools.length) {
  throw new Error(
    `Experience registry mismatch: ${experienceRegistry.size} entries for ${tools.length} tool routes.`,
  );
}

const incompleteExperiences = entries.filter(
  (entry) => entry.status === "planned" || !entry.experienceKind,
);
if (incompleteExperiences.length) {
  throw new Error(
    `Purpose-built experience gate failed for: ${incompleteExperiences
      .map((entry) => entry.experienceId)
      .join(", ")}`,
  );
}

export function getToolExperience(
  tool: ToolDefinition,
): ToolExperienceDefinition {
  const experience = experienceRegistry.get(tool.experienceId);
  if (!experience)
    throw new Error(
      `Missing purpose-built experience for ${tool.experienceId}.`,
    );
  return experience;
}

export function getExperienceRegistrySummary() {
  const values = [...experienceRegistry.values()];
  return {
    total: values.length,
    benchmark: values.filter((entry) => entry.status === "benchmark").length,
    ready: values.filter((entry) => entry.status === "ready").length,
    planned: values.filter((entry) => entry.status === "planned").length,
    processorReady: values.filter((entry) => entry.capabilities.processorReady)
      .length,
  };
}
