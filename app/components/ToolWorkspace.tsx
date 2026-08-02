/* Dynamic local Blob URLs and remote thumbnail previews require native img elements. */
/* eslint-disable @next/next/no-img-element */
"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  type CSSProperties,
  DragEvent,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ToolCategory, ToolDefinition, ToolField } from "../data/tools";
import { getToolIcon } from "../data/tools";
import { getToolExperience } from "../experiences/registry";
import {
  downloadResult,
  generateQrResult,
  processLocalFiles,
  type ProcessOptions,
  type ProcessResult,
} from "../lib/clientProcessors";
import { processOperation } from "../lib/processOperation";
import {
  createRemoteMediaDownload,
  engineIsConfigured,
  loadRemoteMediaFormats,
  processEngineFiles,
  processWebpagePdf,
  type RemoteMediaCatalog,
} from "../lib/engineApi";
import { getYoutubeId } from "../lib/socialUrls";
import {
  mergeCareerProfileValues,
  profileFromCareerValues,
  readCareerProfile,
  saveCareerProfile,
  subscribeCareerProfile,
} from "../lib/careerProfileStore";
import { AppIcon } from "./AppIcon";
import { MotionState } from "./MotionSystem";

const BenchmarkSettings = lazy(() =>
  import("../experiences/BenchmarkExperience").then((module) => ({
    default: module.BenchmarkSettings,
  })),
);
const BenchmarkPreview = lazy(() =>
  import("../experiences/BenchmarkExperience").then((module) => ({
    default: module.BenchmarkPreview,
  })),
);

type WorkspaceState = "input" | "ready" | "processing" | "result";
export type Values = Record<string, string | number | boolean>;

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

const remotePlatformDownloadOperations = new Set([
  "youtube-download",
  "instagram-download",
  "tiktok-download",
  "facebook-download",
  "x-download",
  "vimeo-download",
  "stream-download",
]);

const engineBackedFileOperations = new Set([
  "pdf-optimize",
  "pdf-to-word",
  "pdf-to-csv",
  "document-to-pdf",
  "protect-pdf",
  "unlock-pdf",
  "pdf-to-text",
  "merge-text-docs",
  "video-compress",
  "video-convert",
  "video-trim",
  "video-to-gif",
  "media-to-audio",
  "video-mute",
  "video-speed",
  "audio-compress",
  "audio-convert",
  "audio-trim",
  "audio-speed",
  "audio-volume",
  "audio-reverse",
  "audio-fade",
  "audio-ringtone",
  "image-to-text",
  "upscale-image",
]);

function shouldUseEngineForFiles(tool: ToolDefinition, files: File[]) {
  if (!engineIsConfigured()) return false;
  if (engineBackedFileOperations.has(tool.operation)) {
    if (tool.operation === "document-to-pdf")
      return ["word-to-pdf", "ppt-to-pdf"].includes(tool.slug);
    return true;
  }
  return (
    tool.slug === "heic-to-jpg" &&
    files.some((file) => /\.(heic|heif)$/i.test(file.name))
  );
}

function isMediaDownloadOperation(operation: string) {
  return mediaDownloadOperations.has(operation);
}

/* Production is a static Hostinger export, so its small server-side workflows
   live in one PHP gateway. During vinext development the public PHP file is served
   as source rather than executed; in that local-only case fall back to the matching
   route handler so the existing preview workflow remains usable. */
async function runtimeApiFetch(
  action: "youtube-thumbnail" | "youtube-preview" | "media-resolver",
  init?: RequestInit,
  parameters?: Record<string, string>,
) {
  const query = new URLSearchParams({ action, ...(parameters ?? {}) });
  const phpResponse = await fetch(`/api/hostinger.php?${query}`, init);
  const contentType = phpResponse.headers.get("content-type") ?? "";
  const expectedResponse =
    contentType.includes("application/json") ||
    (action === "youtube-thumbnail" && contentType.startsWith("image/"));
  const localPreview =
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname);
  if (expectedResponse || !localPreview) return phpResponse;

  const legacyQuery = new URLSearchParams(parameters ?? {}).toString();
  return fetch(`/api/${action}${legacyQuery ? `?${legacyQuery}` : ""}`, init);
}

const examples: Record<string, string> = {
  "json-format":
    '{"name":"Nextgen DLM","private":true,"tools":["image","pdf","social"]}',
  base64: "Useful browser tools",
  "url-encode": "https://example.com/search?q=private file tools",
  "html-minify":
    "<main>\n  <h1>Useful tools</h1>\n  <p>Files stay under your control.</p>\n</main>",
  "css-minify":
    ".tool-card {\n  display: grid;\n  gap: 16px;\n  color: #0b1735;\n}",
  "color-convert": "#0AA36C",
  "csv-view":
    "Tool,Category,Private\nCompress Image,Image,Yes\nLoan Calculator,Calculator,Yes",
  "dedupe-lines": "image\npdf\nvideo\nimage\naudio\npdf",
  "case-convert": "useful tools for every everyday task.",
  "word-counter":
    "Paste or type your content here to count words, characters, sentences, and reading time.",
  "csv-to-json":
    "Name,Category,Free\nImage Compressor,Image,Yes\nTip Calculator,Calculator,Yes",
  "json-to-csv":
    '[{"name":"Image Compressor","category":"Image"},{"name":"Tip Calculator","category":"Calculator"}]',
  "markdown-to-html":
    "# Better tools\n\nTurn **busy work** into useful results.\n\n- Private\n- Fast\n- Clear",
  "html-to-text":
    "<article><h1>Useful tools</h1><p>Clean browser-first workflows.</p></article>",
  "text-to-doc":
    "Useful Tools\n\nA clear document created directly from plain text.",
  "sort-csv": "Name,Score\nSam,82\nAlex,95\nJordan,88",
  "remove-empty-rows": "Name,Score\n\nSam,82\n,\nAlex,95",
  "word-frequency":
    "Useful tools save time. The most useful tools make repeated tasks simpler and faster.",
  "jwt-decode":
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEyMyIsInJvbGUiOiJlZGl0b3IifQ.signature",
  sha256: "Hash this useful text",
  "xml-format":
    "<tools><tool><name>Image Compressor</name><free>true</free></tool></tools>",
  "sql-format":
    "select name, category from tools where free = true order by name",
  slug: "Useful Free Browser Tools for Everyone",
  "remove-line-breaks":
    "This paragraph was\nwrapped across several\nshort lines.",
  "sort-lines": "Zebra\nApple\nMango\nBanana",
  "reverse-text": "Nextgen DLM",
  "find-replace": "Replace old habits with old workflows that work better.",
  "extract-emails":
    "Contact hello@example.com or support@nextgen.test for help.",
  "extract-urls":
    "Useful links: https://example.com/tools and https://example.com/privacy.",
  "keyword-density":
    "Browser tools make file tools and text tools useful for everyday browser tasks.",
  "remove-emojis": "Useful tools ✨ make work faster ðŸš€ and clearer ✅.",
  "character-frequency": "Useful browser tools",
  "text-diff": "A useful tool library\nwith clear results.",
  "tweet-counter":
    "A useful browser tool should solve one task clearly, quickly, and privately.",
  "linkedin-format":
    "Good tools remove friction. They make the next action obvious. That is the standard we are building toward.",
  "social-format": "A better workflow starts with the right small tool.",
};

/* `keywordAlignment` -> "Keyword alignment". Sentence case, so the stylesheet does
   not need text-transform: capitalize, which was rendering "Evidence And Impact". */
function humanizeScoreKey(key: string) {
  const spaced = key.replace(/([A-Z])/g, " $1").trim().toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function defaultValues(tool: ToolDefinition): Values {
  const today = new Date();
  const birthday = new Date(
    today.getFullYear() - 30,
    today.getMonth(),
    Math.max(1, today.getDate() - 9),
  );
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const fieldDefaults = Object.fromEntries(
    (tool.fields ?? []).map((field) => [field.name, field.defaultValue ?? ""]),
  );
  const base: Values = {
    input: examples[tool.operation] ?? "",
    decode: false,
    minified: false,
    mediaRightsConfirmed: false,
    mediaFormatId: "preset:best",
    mediaOutputFormat: "mp4",
    ...fieldDefaults,
  };
  if (tool.operation === "age")
    return {
      ...base,
      birthDate: iso(birthday),
      targetDate: iso(today),
      ageMilestone: 10000,
      ageTimeline: "life",
    };
  if (tool.operation === "percentage")
    return {
      ...base,
      value: 250,
      percent: 18,
      comparisonValue: 310,
      percentageMode: "of",
    };
  if (tool.operation === "unit")
    return {
      ...base,
      value: 1,
      from: "m",
      to: "ft",
      unitCategory: "length",
      unitPrecision: 4,
      unitHistory: true,
    };
  if (tool.operation === "password")
    return {
      ...base,
      length: 20,
      passwordUppercase: true,
      passwordLowercase: true,
      passwordNumbers: true,
      passwordSymbols: true,
      passwordPronounceable: false,
      passwordExcludeAmbiguous: true,
    };
  if (tool.operation === "bmi")
    return { ...base, bmiUnits: "metric", bmiShowHealthyRange: true };
  if (tool.operation === "loan")
    return { ...base, extraPayment: 100, loanView: "balance" };
  if (tool.operation === "compound-interest")
    return {
      ...base,
      contributionFrequency: "monthly",
      compoundingFrequency: 12,
      contributionTiming: "end",
    };
  if (tool.operation === "tip")
    return { ...base, tipRoundMode: "none", tipPreset: 15 };
  if (tool.operation === "discount")
    return { ...base, secondDiscount: 10, salesTax: 8 };
  if (tool.operation === "vat")
    return { ...base, vatCurrency: "USD", vatPrecision: 2 };
  if (tool.operation === "fuel-cost")
    return {
      ...base,
      distanceUnit: "km",
      efficiencyUnit: "l100km",
      passengers: 2,
      roundTrip: false,
    };
  if (tool.operation === "calories")
    return {
      ...base,
      calorieGoal: "maintain",
      proteinPercent: 30,
      fatPercent: 30,
    };
  if (tool.operation === "pace")
    return { ...base, paceUnit: "km", lapDistance: 1, lapCount: 5 };
  if (tool.operation === "sleep")
    return {
      ...base,
      sleepMode: "wake",
      bedtime: "23:00",
      sleepLatency: 15,
      sleepCycles: 5,
    };
  if (tool.operation === "time-duration")
    return { ...base, breakMinutes: 30, allowOvernight: true };
  if (tool.operation === "invoice-total")
    return {
      ...base,
      invoiceCurrency: "USD",
      shipping: 0,
      calculationOrder: "discount-first",
    };
  if (tool.operation === "tweet-counter")
    return {
      ...base,
      xWeightedCount: true,
      xThreadSplit: true,
      xThreadNumbering: true,
      xLinkWeight: 23,
    };
  if (tool.operation === "linkedin-format")
    return {
      ...base,
      linkedinPreview: "desktop",
      linkedinHookLines: 3,
      linkedinAddCta: true,
      linkedinCta: "What would you add?",
    };
  if (tool.operation === "social-format")
    return {
      ...base,
      socialPreview: "mobile",
      socialHashtagPlacement: "end",
      socialRespectLimit: true,
    };
  if (tool.operation === "hashtag-generator")
    return {
      ...base,
      hashtagStrategy: "mixed",
      hashtagGroup: true,
      hashtagMinScore: 60,
    };
  if (tool.operation === "youtube-titles")
    return {
      ...base,
      titlePattern: "balanced",
      titleMaxLength: 70,
      titleCount: 8,
    };
  if (tool.operation === "instagram-captions")
    return {
      ...base,
      captionHook: "question",
      captionCta: "comment",
      captionHashtagPlacement: "end",
      captionAltText: true,
    };
  if (tool.operation === "social-bio")
    return {
      ...base,
      bioPlatform: "instagram",
      bioIncludeCta: true,
      bioCta: "Explore the latest work",
    };
  if (tool.operation === "whatsapp-link")
    return {
      ...base,
      whatsappQr: true,
      whatsappQrSize: 640,
      whatsappOpenMode: "app",
    };
  if (tool.operation === "viral-hooks")
    return {
      ...base,
      hookTone: "direct",
      hookCount: 8,
      hookIncludeCta: false,
    };
  if (tool.operation === "username-generator")
    return {
      ...base,
      usernameSeparator: "none",
      usernameMaxLength: 20,
      usernameIncludeNumbers: false,
      usernameCount: 12,
    };
  if (["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(tool.operation))
    return {
      ...base,
      embedTheme: "light",
      embedWidth: tool.operation === "tiktok-embed" ? 360 : 500,
      embedShowCaption: true,
      embedResponsive: true,
    };
  if (tool.operation === "instagram-link-clean")
    return {
      ...base,
      linkRemoveTracking: true,
      linkKeepFragment: false,
      linkShowDiff: true,
    };
  if (tool.operation === "social-share-link")
    return {
      ...base,
      sharePreview: "dialog",
      shareIncludeMessage: true,
      shareOpenNewTab: true,
    };
  if (["resume-build", "resume-template"].includes(tool.operation))
    return {
      ...base,
      careerTemplate:
        tool.operation === "resume-template" ? "technical" : "modern",
      careerAccent: "#176BFF",
      careerDensity: "balanced",
      careerPageLength: 1,
      careerShowSummary: true,
      careerShowProjects: false,
    };
  if (tool.operation === "cv-build")
    return {
      ...base,
      careerTemplate: "academic",
      careerAccent: "#176BFF",
      careerDensity: "comfortable",
      careerPageLength: 2,
      careerShowSummary: true,
      careerShowProjects: true,
    };
  if (tool.operation === "ats-check")
    return {
      ...base,
      atsStrictness: "balanced",
      atsTargetScore: 80,
      atsIgnoreCommon: true,
      atsShowEvidence: true,
    };
  if (tool.operation === "job-match")
    return {
      ...base,
      matchSeniority: "auto",
      matchIncludeTransferable: true,
      matchShowPhrases: true,
    };
  if (tool.operation === "cover-letter-build")
    return {
      ...base,
      coverTone: "confident",
      coverLength: "concise",
      coverOpening: "company",
      coverIncludeAddress: false,
    };
  if (tool.operation === "achievement-bullets")
    return {
      ...base,
      bulletStyle: "impact-first",
      bulletCount: 6,
      bulletKeepMetrics: true,
      bulletVerbStrength: "strong",
    };
  if (tool.operation === "linkedin-optimize")
    return {
      ...base,
      linkedinHeadlineStyle: "value",
      linkedinAboutTone: "credible",
      linkedinKeywordLevel: "balanced",
      linkedinIncludeCta: true,
    };
  if (tool.operation === "interview-prep")
    return {
      ...base,
      interviewType: "mixed",
      interviewDifficulty: "mid-senior",
      interviewQuestionCount: 10,
      interviewIncludeStar: true,
      interviewIncludeQuestions: true,
    };
  if (tool.operation === "json-format")
    return {
      ...base,
      jsonIndent: 2,
      jsonSortKeys: false,
      jsonView: "code",
    };
  if (tool.operation === "base64")
    return { ...base, base64UrlSafe: false, base64Padding: true };
  if (tool.operation === "url-encode")
    return { ...base, urlEncodeMode: "component" };
  if (tool.operation === "qr")
    return {
      ...base,
      qrSize: 900,
      qrMargin: 3,
      qrCorrection: "M",
      qrDark: "#0b1735",
      qrLight: "#ffffff",
      qrFormat: "png",
    };
  if (tool.operation === "html-minify")
    return {
      ...base,
      minifyRemoveComments: true,
      minifyCollapseWhitespace: true,
    };
  if (tool.operation === "css-minify")
    return {
      ...base,
      minifyRemoveComments: true,
      cssRemoveLastSemicolon: true,
    };
  if (tool.operation === "color-convert")
    return {
      ...base,
      colorModel: "all",
      contrastBackground: "#ffffff",
    };
  if (tool.operation === "lorem")
    return { ...base, loremMode: "paragraphs", loremHtml: false };
  if (tool.operation === "csv-view")
    return {
      ...base,
      csvSearch: "",
      csvSortColumn: 1,
      csvRowLimit: 50,
      csvHeader: true,
    };
  if (tool.operation === "dedupe-lines")
    return {
      ...base,
      dedupeCaseSensitive: false,
      dedupeTrim: true,
      dedupeRemoveEmpty: true,
    };
  if (tool.operation === "jwt-decode")
    return { ...base, jwtTimeMode: "local", jwtView: "panels" };
  if (tool.operation === "sha256")
    return { ...base, hashUppercase: false, hashCompare: "" };
  if (tool.operation === "xml-format")
    return { ...base, xmlIndent: 2, xmlPath: "" };
  if (tool.operation === "sql-format")
    return {
      ...base,
      sqlDialect: "standard",
      sqlKeywordCase: "upper",
      sqlIndent: 2,
    };
  if (tool.operation === "slug")
    return {
      ...base,
      slugSeparator: "-",
      slugMaxLength: 72,
      slugStopwords: "a,an,the,and,or,for,of,to",
    };
  if (tool.operation === "uuid")
    return {
      ...base,
      uuidVersion: "v4",
      uuidUppercase: false,
      uuidHyphens: true,
    };
  if (tool.operation === "timestamp")
    return { ...base, timestampUnit: "auto", timestampZone: "local" };
  if (tool.operation === "regex-test")
    return { ...base, replacement: "[$&]", regexShowGroups: true };
  if (tool.operation === "utm-builder")
    return { ...base, term: "", content: "", utmPreset: "custom" };
  if (tool.operation === "case-convert")
    return {
      ...base,
      style: "title",
      caseSeparator: "space",
      preserveAcronyms: true,
    };
  if (tool.operation === "remove-line-breaks")
    return {
      ...base,
      preserveParagraphs: true,
      joinWith: "space",
      collapseWhitespace: true,
    };
  if (tool.operation === "sort-lines")
    return {
      ...base,
      textSortDirection: "ascending",
      textSortMode: "natural",
      textSortDedupe: false,
      textSortCaseSensitive: false,
    };
  if (tool.operation === "reverse-text")
    return { ...base, reverseMode: "characters", reverseEachLine: false };
  if (tool.operation === "find-replace")
    return {
      ...base,
      findRegex: false,
      findCaseSensitive: false,
      findWholeWord: false,
    };
  if (tool.operation === "extract-emails")
    return {
      ...base,
      emailDedupe: true,
      emailLowercase: true,
      emailGroupDomains: true,
    };
  if (tool.operation === "extract-urls")
    return {
      ...base,
      urlDedupe: true,
      urlNormalize: true,
      urlRemoveTracking: true,
    };
  if (tool.operation === "keyword-density")
    return {
      ...base,
      densityPhraseSize: 1,
      densityStopwords: "a,an,the,and,or,for,of,to,in,is",
      densityThreshold: 1,
    };
  if (tool.operation === "remove-emojis")
    return {
      ...base,
      emojiPreserveSymbols: true,
      emojiCollapseSpaces: true,
    };
  if (tool.operation === "character-frequency")
    return {
      ...base,
      characterIgnoreWhitespace: true,
      characterCaseSensitive: false,
      characterTopCount: 24,
      characterCategory: "all",
    };
  if (tool.operation === "text-diff")
    return {
      ...base,
      diffView: "side-by-side",
      diffGranularity: "lines",
      diffIgnoreWhitespace: false,
      diffIgnoreCase: false,
    };
  if (tool.operation === "word-counter")
    return {
      ...base,
      counterReadingSpeed: 225,
      counterExcludeNumbers: false,
    };
  if (tool.operation === "csv-to-json")
    return { ...base, inferTypes: true, nestKeys: false };
  if (tool.operation === "json-to-csv")
    return { ...base, flattenJson: true, jsonDelimiter: "," };
  if (tool.operation === "markdown-to-html")
    return {
      ...base,
      markdownTheme: "clean",
      markdownFullDocument: true,
      markdownSanitize: true,
    };
  if (tool.operation === "html-to-text")
    return { ...base, preserveLinks: true, blockSpacing: "balanced" };
  if (tool.operation === "text-to-doc")
    return {
      ...base,
      documentTitle: "Nextgen document",
      wordHeadingStyle: "modern",
      wordPageSize: "A4",
    };
  if (tool.operation === "sort-csv")
    return {
      ...base,
      sortDirection: "ascending",
      sortMode: "natural",
      sortDedupe: false,
    };
  if (tool.operation === "remove-empty-rows")
    return {
      ...base,
      removeWhitespaceOnly: true,
      trimCells: false,
    };
  if (tool.operation === "word-frequency")
    return {
      ...base,
      frequencyNgram: 1,
      frequencyStopwords: "tool,tools,browser,the,and,for,with",
    };
  if (tool.operation === "invoice")
    return {
      ...base,
      business: "Nextgen Studio",
      client: "Sample Client",
      invoiceNumber: "INV-1042",
      currency: "USD",
      brandColor: "#0aa36c",
      item1Description: "Design and development services",
      item1Quantity: 1,
      item1Rate: 1250,
      item2Description: "Content production",
      item2Quantity: 2,
      item2Rate: 180,
      item3Description: "",
      item3Quantity: 1,
      item3Rate: 0,
      taxRate: 8,
      discountRate: 5,
      amountPaid: 500,
      invoiceNotes: "Thank you for your business.",
      dueDate: iso(new Date(today.getTime() + 14 * 86_400_000)),
    };
  if (tool.operation === "youtube-thumbnail")
    return {
      ...base,
      input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      thumbnailResolution: "maxresdefault",
    };
  if (tool.operation === "youtube-video-preview")
    return {
      ...base,
      input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      youtubePreviewLayout: "desktop",
    };
  if (tool.operation === "youtube-timestamp-link")
    return {
      ...base,
      chapters: "Intro | 0:00\nKey point | 1:30\nSummary | 3:00",
    };
  if (tool.operation === "youtube-download")
    return {
      ...base,
      input: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      youtubeRightsConfirmed: false,
    };
  if (tool.operation === "instagram-download")
    return {
      ...base,
      input: "https://www.instagram.com/reel/C8example/",
      instagramFrame: "reel",
    };
  if (tool.operation === "tiktok-download")
    return {
      ...base,
      input: "https://www.tiktok.com/@tiktok/video/7106594312292453675",
      tiktokView: "phone",
    };
  if (tool.operation === "facebook-download")
    return {
      ...base,
      input: "https://www.facebook.com/Meta/posts/10100000000000000",
      facebookPrivacy: "public",
    };
  if (tool.operation === "x-download")
    return {
      ...base,
      input: "https://x.com/X/status/1796224003395506513?s=20",
      xCleanTracking: true,
    };
  if (tool.operation === "vimeo-download")
    return {
      ...base,
      input: "https://vimeo.com/76979871",
      vimeoCheck: "owner",
    };
  if (tool.operation === "direct-media-download")
    return {
      ...base,
      input: "https://cdn.example.com/media/sample.mp4",
      directHeaderMode: "all",
    };
  if (tool.operation === "stream-download")
    return {
      ...base,
      input: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      inspectRenditions: true,
      inspectAudio: true,
      inspectSubtitles: true,
    };
  if (tool.operation === "webpage-to-pdf")
    return {
      ...base,
      input: "https://example.com",
      pageSize: "A4",
      pageOrientation: "portrait",
      printBackground: true,
      printHeaders: false,
      printMargins: "default",
    };
  return base;
}

function fileKey(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}
function formatBytes(bytes: number) {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

type ProcessingView = {
  elapsedLabel: string;
  progress: number;
  stage: string;
  detail: string;
  tip: string;
  steps: Array<{ label: string; status: "done" | "active" | "waiting" }>;
};

function formatElapsed(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function processingTips(tool: ToolDefinition) {
  const common = [
    "Keep this tab open while your device finishes the job.",
    "The moving activity line means the browser is still working.",
    "You can cancel safely; your original file is never changed.",
  ];
  if (tool.operation === "word-to-pdf")
    return [
      "The first conversion is the slowest; the private office engine is cached for later runs.",
      "Large images and uncommon fonts can add extra preparation time.",
      "Your DOCX stays on this device for the entire conversion.",
      "Keeping this tab visible can help browsers finish heavy work sooner.",
    ];
  if (tool.category === "pdf")
    return [
      "PDF pages are inspected locally before the new document is packaged.",
      "Scanned and image-heavy PDFs naturally take longer than text PDFs.",
      ...common,
    ];
  if (tool.category === "video" || tool.category === "audio")
    return [
      "Longer media means more frames or samples for your browser to process.",
      "Your selected quality setting affects both processing time and output size.",
      ...common,
    ];
  if (tool.category === "image")
    return [
      "High-resolution images need a little more canvas work.",
      "The result is being encoded with your chosen quality settings.",
      ...common,
    ];
  return common;
}

function useProcessingView(
  state: WorkspaceState,
  reportedProgress: number,
  tool: ToolDefinition,
): ProcessingView {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (state !== "processing") {
      setElapsed(0);
      return;
    }
    const startedAt = Date.now();
    setElapsed(0);
    const timer = window.setInterval(
      () => setElapsed(Date.now() - startedAt),
      250,
    );
    return () => window.clearInterval(timer);
  }, [state]);

  return useMemo(() => {
    const elapsedSeconds = elapsed / 1000;
    const actual = Math.max(0, Math.min(100, reportedProgress));
    const isWord = tool.operation === "word-to-pdf";
    let estimated = actual;
    let stage = "Checking your input";
    let detail = "Making sure everything is ready before processing begins.";
    let activeStep = 0;

    if (isWord) {
      if (actual < 32) {
        estimated = Math.min(31, Math.max(actual, 8 + elapsedSeconds * 0.28));
        if (elapsedSeconds < 8) {
          stage = "Securing the private workspace";
          detail = "Preparing an isolated document session in this tab.";
        } else if (elapsedSeconds < 42) {
          stage = "Loading the local office engine";
          detail = "Downloading and unpacking LibreOffice for this browser.";
        } else if (elapsedSeconds < 95) {
          stage = "Compiling the document engine";
          detail = "The large first-run engine is being prepared on your device.";
        } else {
          stage = "Still working — the engine is responsive";
          detail = "First-time preparation can take a few minutes on slower connections.";
        }
      } else if (actual < 42) {
        estimated = Math.max(actual, 36);
        stage = "Opening your Word document";
        detail = "LibreOffice is reading fonts, styles, sections, tables, and images.";
        activeStep = 1;
      } else if (actual < 96) {
        estimated = Math.min(95, Math.max(actual, 44 + elapsedSeconds * 0.16));
        stage = "Converting the document pages";
        detail = "Reproducing the Word layout in the new PDF.";
        activeStep = 1;
      } else {
        estimated = Math.max(actual, 97);
        stage = "Packaging your PDF";
        detail = "Checking the output and preparing the download.";
        activeStep = 2;
      }
    } else {
      estimated = Math.min(
        actual >= 96 ? 100 : 94,
        Math.max(actual, 4 + elapsedSeconds * 1.2),
      );
      if (actual >= 88 || estimated >= 82) {
        stage = "Packaging your result";
        detail = "Finishing the output and checking that it can be downloaded.";
        activeStep = 2;
      } else if (actual >= 24 || estimated >= 25) {
        stage = `Running ${tool.title}`;
        detail = "Your selected settings are being applied in the browser.";
        activeStep = 1;
      }
    }

    const tips = processingTips(tool);
    const tipIndex = Math.floor(elapsedSeconds / 7) % tips.length;
    const labels = ["Input checked", "Processing content", "Creating result"];
    return {
      elapsedLabel: formatElapsed(elapsed),
      progress: Math.max(1, Math.min(99, estimated)),
      stage,
      detail,
      tip: tips[tipIndex],
      steps: labels.map((label, index) => ({
        label,
        status:
          index < activeStep
            ? "done"
            : index === activeStep
              ? "active"
              : "waiting",
      })),
    };
  }, [elapsed, reportedProgress, tool]);
}

function InteractiveProcessingState({
  view,
  tool,
  variant = "full",
  onCancel,
}: {
  view: ProcessingView;
  tool: ToolDefinition;
  variant?: "full" | "compact";
  onCancel?: () => void;
}) {
  return (
    <div
      className={`interactive-processing ${variant}`}
      aria-live="polite"
      data-processing-operation={tool.operation}
    >
      <div className="processing-motion-scene" aria-hidden="true">
        <span className="processing-ring ring-one" />
        <span className="processing-ring ring-two" />
        <i className="processing-spark spark-one" />
        <i className="processing-spark spark-two" />
        <span className="processing-core">
          <AppIcon name={getToolIcon(tool)} size={variant === "compact" ? 25 : 32} />
        </span>
        <strong>{Math.round(view.progress)}%</strong>
      </div>
      <div className="processing-live-copy">
        <div className="processing-live-kicker">
          <span><i /> Browser activity</span>
          <time><AppIcon name="clock-circle-bold-duotone" size={15} /> {view.elapsedLabel}</time>
        </div>
        <h2>{view.stage}</h2>
        <p>{view.detail}</p>
        <div
          className="processing-live-meter"
          role="progressbar"
          aria-label="Estimated processing progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(view.progress)}
        >
          <span style={{ width: `${view.progress}%` }}><i /></span>
        </div>
        <div className="processing-live-meta">
          <span>Estimated progress</span>
          <strong>{Math.round(view.progress)}%</strong>
        </div>
        {variant === "full" ? (
          <div className="processing-step-row">
            {view.steps.map((step, index) => (
              <span className={step.status} key={step.label}>
                <i>{step.status === "done" ? <AppIcon name="check" size={14} /> : index + 1}</i>
                {step.label}
              </span>
            ))}
          </div>
        ) : null}
        <aside className="processing-fun-tip">
          <AppIcon name="magic" size={17} />
          <span><strong>While you wait</strong>{view.tip}</span>
        </aside>
        {onCancel ? (
          <button className="cancel-processing-button" type="button" onClick={onCancel}>
            <AppIcon name="close" /> Cancel safely
          </button>
        ) : null}
      </div>
    </div>
  );
}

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
    for (let index = 0; index < value.length; index += 1)
      view.setUint8(offset + index, value.charCodeAt(index));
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
    const pulse = 0.55 + 0.45 * Math.sin(Math.PI * 2 * 0.82 * time);
    const fade = Math.min(1, time * 4, (durationSeconds - time) * 4);
    const sample =
      Math.sin(Math.PI * 2 * 220 * time) * 0.5 +
      Math.sin(Math.PI * 2 * 330 * time) * 0.24 +
      Math.sin(Math.PI * 2 * 440 * time) * 0.12;
    view.setInt16(
      44 + index * 2,
      Math.max(-1, Math.min(1, sample * pulse * fade)) * 0x7fff,
      true,
    );
  }

  return new File([buffer], "nextgen-audio-demo.wav", {
    type: "audio/wav",
    lastModified: Date.now(),
  });
}

async function createDemoImageFile() {
  const response = await fetch("/tool-universe.png");
  if (!response.ok) throw new Error("The sample image could not be loaded.");
  const blob = await response.blob();
  return new File([blob], "nextgen-image-demo.png", {
    type: blob.type || "image/png",
    lastModified: Date.now(),
  });
}

async function createDemoPdfFile() {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  [
    "Browser-first workflow",
    "Clear visual output",
    "Private local processing",
  ].forEach((title, index) => {
    const page = pdf.addPage([612, 792]);
    page.drawRectangle({
      x: 0,
      y: 718,
      width: 612,
      height: 74,
      color: rgb(0.39, 0.2, 0.9),
    });
    page.drawText(`NEXTGEN DLM  /  SAMPLE ${index + 1}`, {
      x: 48,
      y: 752,
      size: 11,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(title, {
      x: 48,
      y: 650,
      size: 28,
      font: bold,
      color: rgb(0.05, 0.09, 0.2),
    });
    page.drawText(
      "A polished sample document for previewing this tool safely in your browser.",
      { x: 48, y: 610, size: 13, font, color: rgb(0.28, 0.33, 0.44) },
    );
    for (let line = 0; line < 7; line += 1)
      page.drawRectangle({
        x: 48,
        y: 548 - line * 34,
        width: line % 3 === 2 ? 320 : 500,
        height: 9,
        color: rgb(0.86, 0.88, 0.93),
      });
  });
  const pdfBytes = Uint8Array.from(await pdf.save());
  return new File([pdfBytes.buffer], "nextgen-document-demo.pdf", {
    type: "application/pdf",
    lastModified: Date.now(),
  });
}

const DEMO_PDF_PASSWORD = "Nextgen123!";

async function createDemoScannedPdfFile() {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1600;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The scanned PDF sample could not be created.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#17213d";
  context.font = "700 58px Arial";
  context.fillText("Nextgen DLM scanned document", 90, 150);
  context.font = "32px Arial";
  [
    "This page is stored as an image inside a PDF.",
    "Local OCR turns these pixels into searchable text.",
    "No document content is uploaded to a server.",
    "Browser-first PDF tools should be useful and honest.",
  ].forEach((line, index) => context.fillText(line, 90, 270 + index * 78));
  const image = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Sample image failed."))),
      "image/png",
    ),
  );
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const embedded = await pdf.embedPng(await image.arrayBuffer());
  const page = pdf.addPage([600, 800]);
  page.drawImage(embedded, { x: 0, y: 0, width: 600, height: 800 });
  return new File([Uint8Array.from(await pdf.save()).buffer], "scanned-demo.pdf", {
    type: "application/pdf",
    lastModified: Date.now(),
  });
}

async function createDemoFormPdfFile() {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("Completed browser form", {
    x: 48,
    y: 720,
    size: 24,
    font,
    color: rgb(0.05, 0.09, 0.2),
  });
  const field = pdf.getForm().createTextField("project_name");
  field.setText("Nextgen DLM PDF suite");
  field.addToPage(page, { x: 48, y: 630, width: 360, height: 36 });
  const approved = pdf.getForm().createCheckBox("approved");
  approved.addToPage(page, { x: 48, y: 570, width: 22, height: 22 });
  approved.check();
  return new File([Uint8Array.from(await pdf.save()).buffer], "form-demo.pdf", {
    type: "application/pdf",
    lastModified: Date.now(),
  });
}

async function createDemoProtectedPdfFile() {
  const source = await createDemoPdfFile();
  const { PDF } = await import("@libpdf/core");
  const pdf = await PDF.load(new Uint8Array(await source.arrayBuffer()));
  pdf.setProtection({
    userPassword: DEMO_PDF_PASSWORD,
    algorithm: "AES-256",
    encryptMetadata: true,
    permissions: { print: true, accessibility: true },
  });
  const bytes = await pdf.save({ compressStreams: true });
  return new File([Uint8Array.from(bytes).buffer], "protected-demo.pdf", {
    type: "application/pdf",
    lastModified: Date.now(),
  });
}

async function createDemoOfficeFile(kind: "docx" | "pptx") {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  if (kind === "docx") {
    zip.file(
      "[Content_Types].xml",
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    );
    zip.file(
      "_rels/.rels",
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    );
    zip.file(
      "word/document.xml",
      '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Nextgen DLM browser-first Word sample</w:t></w:r></w:p><w:p><w:r><w:t>This genuine DOCX is converted by the local LibreOffice layout engine without uploading the file.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Feature</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Status</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Headings and tables</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Preserved</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>',
    );
    zip.file(
      "word/styles.xml",
      '<?xml version="1.0"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>',
    );
    zip.file(
      "word/_rels/document.xml.rels",
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    );
  } else {
    zip.file(
      "ppt/presentation.xml",
      '<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldSz cx="12192000" cy="6858000"/></p:presentation>',
    );
    zip.file(
      "ppt/slides/slide1.xml",
      '<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:cSld><p:spTree><p:sp><p:spPr><a:xfrm><a:off x="800000" y="650000"/><a:ext cx="7200000" cy="1000000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:rPr sz="3000"/><a:t>Nextgen DLM presentation sample</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:spPr><a:xfrm><a:off x="850000" y="1900000"/><a:ext cx="6500000" cy="900000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:rPr sz="1800"/><a:t>Slide dimensions, text placement, and supported images are preserved.</a:t></a:r></a:p></p:txBody></p:sp><p:pic><p:blipFill><a:blip r:embed="rIdImage1"/></p:blipFill><p:spPr><a:xfrm><a:off x="8200000" y="1000000"/><a:ext cx="3000000" cy="3000000"/></a:xfrm></p:spPr></p:pic></p:spTree></p:cSld></p:sld>',
    );
    zip.file(
      "ppt/slides/_rels/slide1.xml.rels",
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImage1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/sample.png"/></Relationships>',
    );
    const imageResponse = await fetch("/tool-universe.png");
    if (imageResponse.ok)
      zip.file("ppt/media/sample.png", await imageResponse.arrayBuffer());
  }
  const blob = await zip.generateAsync({ type: "blob" });
  return new File([blob], `nextgen-demo.${kind}`, {
    type:
      kind === "docx"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    lastModified: Date.now(),
  });
}

function createDemoDocumentFiles(operation: string) {
  if (operation === "merge-text-docs")
    return [
      new File(
        ["Project overview\n\nA clear first chapter for the merged document."],
        "project-overview.txt",
        { type: "text/plain" },
      ),
      new File(
        [
          "Implementation notes\n\nA useful second chapter with the next actions.",
        ],
        "implementation-notes.txt",
        { type: "text/plain" },
      ),
    ];
  const table =
    "Name,Category,Private\nImage Compressor,Image,Yes\nJSON Formatter,Developer,Yes\nAge Calculator,Calculator,Yes";
  if (["table-to-csv", "csv-to-excel"].includes(operation))
    return [new File([table], "nextgen-tools-demo.csv", { type: "text/csv" })];
  return [
    new File(
      [
        "Nextgen DLM\n\nA clean browser-first document created without uploading your content.",
      ],
      "nextgen-document-demo.txt",
      { type: "text/plain" },
    ),
  ];
}

async function createDemoArchiveFiles(operation: string) {
  if (operation === "zip-create")
    return createDemoDocumentFiles("merge-text-docs");
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  zip.file("project/readme.txt", "A private browser-first archive demo.");
  zip.file(
    "project/data/tools.csv",
    "Tool,Category\nImage Compressor,Image\nJSON Formatter,Developer",
  );
  zip.file(
    "project/notes/next-steps.txt",
    "Inspect, preview, and extract locally.",
  );
  const blob = await zip.generateAsync({ type: "blob" });
  return [
    new File([blob], "nextgen-archive-demo.zip", {
      type: "application/zip",
      lastModified: Date.now(),
    }),
  ];
}

async function createDemoVideoFile() {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const context = canvas.getContext("2d");
  if (!context || !canvas.captureStream || typeof MediaRecorder === "undefined")
    throw new Error("This browser cannot create the sample video.");
  const stream = canvas.captureStream(24);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 1_600_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const completed = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () =>
      reject(new Error("The sample video could not be recorded."));
  });
  const startedAt = Date.now();
  const drawFrame = () => {
    const elapsed = (Date.now() - startedAt) / 1000;
    const gradient = context.createLinearGradient(
      0,
      0,
      canvas.width,
      canvas.height,
    );
    gradient.addColorStop(0, "#11183d");
    gradient.addColorStop(0.55, "#6e36df");
    gradient.addColorStop(1, "#ff3f7f");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < 7; index += 1) {
      const x = ((elapsed * 120 + index * 170) % 1250) - 150;
      const y = 88 + (index % 3) * 130;
      context.fillStyle = `rgba(255,255,255,${0.08 + index * 0.018})`;
      context.beginPath();
      context.arc(x, y, 54 + index * 5, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = "rgba(7,12,35,.44)";
    context.fillRect(75, 345, 810, 128);
    context.fillStyle = "#ffffff";
    context.font = "700 46px sans-serif";
    context.fillText("NEXTGEN VIDEO STUDIO", 112, 405);
    context.font = "500 24px sans-serif";
    context.fillStyle = "#e4ddff";
    context.fillText("Private browser-first processing demo", 114, 445);
    if (Date.now() - startedAt < 3200) requestAnimationFrame(drawFrame);
    else recorder.stop();
  };
  recorder.start(200);
  drawFrame();
  await completed;
  stream.getTracks().forEach((track) => track.stop());
  const blob = new Blob(chunks, { type: mimeType });
  return new File([blob], "nextgen-video-demo.webm", {
    type: mimeType,
    lastModified: Date.now(),
  });
}

async function createDemoFilesForTool(tool: ToolDefinition) {
  if (tool.category === "pdf") {
    if (tool.operation === "image-to-pdf") return [await createDemoImageFile()];
    if (tool.operation === "document-to-pdf")
      return [
        await createDemoOfficeFile(tool.slug === "ppt-to-pdf" ? "pptx" : "docx"),
      ];
    if (tool.operation === "merge-pdf")
      return Promise.all([createDemoPdfFile(), createDemoPdfFile()]);
    if (tool.operation === "unlock-pdf") return [await createDemoProtectedPdfFile()];
    if (tool.operation === "flatten-pdf") return [await createDemoFormPdfFile()];
    if (["pdf-optimize", "pdf-to-text"].includes(tool.operation))
      return [await createDemoScannedPdfFile()];
    return [await createDemoPdfFile()];
  }
  if (tool.category === "document")
    return createDemoDocumentFiles(tool.operation);
  if (tool.category === "archive")
    return createDemoArchiveFiles(tool.operation);
  return [];
}

function demoInputLabel(tool: ToolDefinition, category: ToolCategory) {
  if (tool.operation === "image-to-pdf") return "image";
  if (tool.operation === "document-to-pdf")
    return tool.slug === "ppt-to-pdf" ? "presentation" : "Word document";
  return category.shortName.toLowerCase();
}

function previewTitle(category: string) {
  return (
    (
      {
        image: "Live image preview",
        pdf: "Document preview",
        video: "Video preview",
        audio: "Waveform preview",
        document: "Document preview",
        archive: "Archive contents",
        career: "Live career preview",
      } as Record<string, string>
    )[category] ?? "Live preview"
  );
}

function settingsPanelTitle(tool: ToolDefinition, state: WorkspaceState) {
  if (state === "result") return "Output summary";
  if (tool.operation === "audio-compress") return "Compression Settings";
  return (
    (
      {
        image: "Image Settings",
        pdf: "PDF Settings",
        video: "Export Settings",
        audio: "Audio Settings",
        document: "Output Settings",
        archive: "Archive Options",
        career: "Career workspace",
      } as Record<string, string>
    )[tool.category] ?? "Tool controls"
  );
}

function previewPanelTitle(tool: ToolDefinition, state: WorkspaceState) {
  if (state === "result") return "Finished result";
  if (tool.operation === "audio-compress") return "Audio Preview";
  return previewTitle(tool.category);
}

async function createTextDocx(values: Values): Promise<ProcessResult> {
  const JSZip = (await import("jszip")).default;
  const escapeXml = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[character]!,
    );
  const input = String(values.input || "").trim();
  if (!input) throw new Error("Add text before creating the Word file.");
  const title = String(values.documentTitle || "Nextgen document").trim();
  const modern = values.wordHeadingStyle !== "classic";
  const pageSize =
    values.wordPageSize === "Letter" ? [12240, 15840] : [11906, 16838];
  const paragraphs = [
    `<w:p><w:pPr><w:spacing w:after="360"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="${modern ? "0AA36C" : "0B1735"}"/><w:sz w:val="40"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r></w:p>`,
    ...input
      .replace(/\r/g, "")
      .split("\n")
      .map((line) =>
        line
          ? `<w:p><w:pPr><w:spacing w:after="140"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
          : "<w:p/>",
      ),
  ];
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.join("")}<w:sectPr><w:pgSz w:w="${pageSize[0]}" w:h="${pageSize[1]}"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
  );
  const blob = await zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
  });
  return {
    blob,
    fileName: `${title.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "text-document"}.docx`,
    text: input,
    message: "Your real DOCX document is ready.",
    details: [
      `${input.split(/\s+/).filter(Boolean).length} words`,
      String(values.wordPageSize || "A4"),
      modern ? "Modern heading" : "Classic heading",
    ],
  };
}

function careerLines(value: unknown) {
  return String(value || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function careerDocumentPlainText(
  values: Values,
  operation: string,
) {
  const name = String(values.fullName || "Your Name").trim();
  const role = String(values.targetRole || "Professional").trim();
  if (operation === "cover-letter-build") {
    const company = String(values.company || "the company").trim();
    const manager = String(values.hiringManager || "Hiring Team").trim();
    const achievements = careerLines(values.achievements);
    const evidence = achievements.length
      ? achievements.join("; ")
      : "relevant experience that matches the role";
    const opening =
      values.coverOpening === "impact"
        ? `I am applying for the ${role} position after building a record of ${evidence}.`
        : `I am excited to apply for the ${role} position at ${company}.`;
    const body = `Your need for ${String(values.jobDescription || "a thoughtful, results-focused teammate").trim()} strongly matches my background. ${evidence}. I would bring the same evidence-led approach, clear communication, and ownership to ${company}.`;
    const close =
      values.coverTone === "warm"
        ? `I would welcome the opportunity to learn more about the team and discuss how I can contribute.`
        : `I would value the opportunity to discuss how my experience can support your priorities.`;
    return [
      name,
      String(values.email || ""),
      "",
      String(manager),
      company,
      "",
      `Re: ${role}`,
      "",
      `Dear ${manager},`,
      "",
      opening,
      "",
      body,
      "",
      close,
      "",
      "Sincerely,",
      name,
    ].join("\n");
  }
  const isCv = operation === "cv-build";
  const sections: Array<[string, string[]]> = [
    ["PROFESSIONAL PROFILE", careerLines(values.summary)],
    ["CORE SKILLS", String(values.skills || "").split(/[,\n]/).map((item) => item.trim()).filter(Boolean)],
    [isCv ? "APPOINTMENTS & EXPERIENCE" : "EXPERIENCE", careerLines(values.experience)],
    ["EDUCATION", careerLines(values.education)],
  ];
  if (isCv || values.careerShowProjects)
    sections.push([isCv ? "RESEARCH & PROJECTS" : "SELECTED PROJECTS", careerLines(values.research || values.projects)]);
  if (isCv)
    sections.push(["PUBLICATIONS & PRESENTATIONS", careerLines(values.publications)]);
  return [
    name,
    role,
    [values.email, values.phone, values.location].filter(Boolean).join(" · "),
    "",
    ...sections.flatMap(([title, lines]) =>
      lines.length ? [title, ...lines.map((line) => `• ${line}`), ""] : [],
    ),
  ].join("\n").trim();
}

export async function createCareerDocx(
  values: Values,
  operation: string,
): Promise<ProcessResult> {
  const JSZip = (await import("jszip")).default;
  const escapeXml = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[character]!,
    );
  const plainText = careerDocumentPlainText(values, operation);
  const lines = plainText.split("\n");
  const fullName = String(values.fullName || "").trim();
  if (!fullName) throw new Error("Add your name before creating the document.");
  const template = String(values.careerTemplate || "modern");
  const accent = String(values.careerAccent || "#176BFF")
    .replace("#", "")
    .toUpperCase();
  const safeAccent = /^[0-9A-F]{6}$/.test(accent) ? accent : "176BFF";
  const density = String(values.careerDensity || "balanced");
  const bodySize = density === "compact" ? 19 : density === "comfortable" ? 22 : 20;
  const after = density === "compact" ? 70 : density === "comfortable" ? 145 : 105;
  const headings = new Set([
    "PROFESSIONAL PROFILE",
    "CORE SKILLS",
    "EXPERIENCE",
    "APPOINTMENTS & EXPERIENCE",
    "EDUCATION",
    "SELECTED PROJECTS",
    "RESEARCH & PROJECTS",
    "PUBLICATIONS & PRESENTATIONS",
  ]);
  const paragraphs = lines.map((line, index) => {
    const escaped = escapeXml(line.replace(/^•\s*/, ""));
    if (!line) return "<w:p/>";
    if (index === 0)
      return `<w:p><w:pPr><w:spacing w:after="80"/><w:jc w:val="${template === "executive" ? "center" : "left"}"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="${template === "classic" ? "111827" : safeAccent}"/><w:sz w:val="42"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`;
    if (index === 1)
      return `<w:p><w:pPr><w:spacing w:after="70"/><w:jc w:val="${template === "executive" ? "center" : "left"}"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="4B5563"/><w:sz w:val="24"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`;
    if (index === 2)
      return `<w:p><w:pPr><w:spacing w:after="260"/><w:jc w:val="${template === "executive" ? "center" : "left"}"/></w:pPr><w:r><w:rPr><w:color w:val="6B7280"/><w:sz w:val="18"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`;
    if (headings.has(line))
      return `<w:p><w:pPr><w:spacing w:before="180" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${safeAccent}"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="${safeAccent}"/><w:sz w:val="22"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`;
    const bullet = line.startsWith("•");
    return `<w:p><w:pPr><w:spacing w:after="${after}"/>${bullet ? '<w:ind w:left="360" w:hanging="220"/>' : ""}</w:pPr><w:r><w:rPr><w:sz w:val="${bodySize}"/></w:rPr><w:t xml:space="preserve">${bullet ? `• ${escaped}` : escaped}</w:t></w:r></w:p>`;
  });
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="900" w:bottom="720" w:left="900"/></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
  );
  const blob = await zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
  });
  const documentType =
    operation === "cover-letter-build"
      ? "cover-letter"
      : operation === "cv-build"
        ? "cv"
        : "resume";
  /* The slug above is for the filename. Prose needs its own label, otherwise the
     CV builder announces "Your editable cv is ready." */
  const documentLabel =
    operation === "cover-letter-build"
      ? "cover letter"
      : operation === "cv-build"
        ? "CV"
        : "resume";
  return {
    blob,
    fileName: `${fullName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}-${documentType}.docx`,
    text: plainText,
    message: `Your editable ${documentLabel} is ready.`,
    details: [
      `${plainText.split(/\s+/).filter(Boolean).length} words`,
      `${template} template`,
      "ATS-readable single-column structure",
      "Editable DOCX export",
    ],
    data: {
      documentType,
      template,
      density,
      accent: `#${safeAccent}`,
      sections: lines.filter((line) => headings.has(line)),
      atsSafe: true,
    },
  };
}

async function createInvoice(values: Values): Promise<ProcessResult> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const colorMatch = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(
    String(values.brandColor || "#0aa36c"),
  );
  const accent = colorMatch
    ? rgb(
        parseInt(colorMatch[1], 16) / 255,
        parseInt(colorMatch[2], 16) / 255,
        parseInt(colorMatch[3], 16) / 255,
      )
    : rgb(0.04, 0.64, 0.42);
  const ink = rgb(0.04, 0.09, 0.2);
  const muted = rgb(0.34, 0.4, 0.5);
  const items = [1, 2, 3]
    .map((index) => ({
      description: String(values[`item${index}Description`] || "").trim(),
      quantity: Math.max(0, Number(values[`item${index}Quantity`] || 0)),
      rate: Math.max(0, Number(values[`item${index}Rate`] || 0)),
    }))
    .filter((item) => item.description && item.quantity > 0);
  if (!items.length) throw new Error("Add at least one invoice line item.");
  const subtotal = items.reduce(
    (total, item) => total + item.quantity * item.rate,
    0,
  );
  const discount = subtotal * (Number(values.discountRate || 0) / 100);
  const taxable = Math.max(0, subtotal - discount);
  const tax = taxable * (Number(values.taxRate || 0) / 100);
  const total = taxable + tax;
  const paid = Math.max(0, Number(values.amountPaid || 0));
  const balance = Math.max(0, total - paid);
  const currency = String(values.currency || "USD");
  const money = (value: number) => `${currency} ${value.toFixed(2)}`;

  page.drawRectangle({ x: 0, y: 776, width: 595, height: 66, color: accent });
  page.drawText("INVOICE", {
    x: 44,
    y: 799,
    size: 25,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(String(values.invoiceNumber || "INVOICE"), {
    x: 420,
    y: 802,
    size: 11,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(String(values.business || "Your business").slice(0, 45), {
    x: 44,
    y: 735,
    size: 20,
    font: bold,
    color: ink,
  });
  page.drawText(`Bill to: ${String(values.client || "Client").slice(0, 48)}`, {
    x: 44,
    y: 690,
    size: 12,
    font: bold,
    color: ink,
  });
  page.drawText(`Due: ${String(values.dueDate || "")}`, {
    x: 400,
    y: 690,
    size: 10,
    font,
    color: muted,
  });
  page.drawRectangle({
    x: 44,
    y: 640,
    width: 507,
    height: 28,
    color: rgb(0.94, 0.97, 0.96),
  });
  ["Description", "Qty", "Rate", "Amount"].forEach((label, index) =>
    page.drawText(label, {
      x: [54, 365, 415, 485][index],
      y: 650,
      size: 9,
      font: bold,
      color: ink,
    }),
  );
  items.forEach((item, index) => {
    const y = 608 - index * 44;
    page.drawText(item.description.slice(0, 48), {
      x: 54,
      y,
      size: 10,
      font,
      color: ink,
    });
    page.drawText(String(item.quantity), {
      x: 370,
      y,
      size: 10,
      font,
      color: ink,
    });
    page.drawText(item.rate.toFixed(2), {
      x: 415,
      y,
      size: 10,
      font,
      color: ink,
    });
    page.drawText((item.quantity * item.rate).toFixed(2), {
      x: 485,
      y,
      size: 10,
      font: bold,
      color: ink,
    });
    page.drawLine({
      start: { x: 44, y: y - 14 },
      end: { x: 551, y: y - 14 },
      thickness: 0.6,
      color: rgb(0.86, 0.9, 0.89),
    });
  });
  const totals = [
    ["Subtotal", subtotal],
    [`Discount (${Number(values.discountRate || 0)}%)`, -discount],
    [`Tax (${Number(values.taxRate || 0)}%)`, tax],
    ["Total", total],
    ["Paid", -paid],
    ["Balance due", balance],
  ] as const;
  totals.forEach(([label, value], index) => {
    const y = 420 - index * 27;
    page.drawText(label, {
      x: 365,
      y,
      size: index >= 3 ? 11 : 9,
      font: index >= 3 ? bold : font,
      color: index === 5 ? accent : ink,
    });
    page.drawText(money(value), {
      x: 455,
      y,
      size: index >= 3 ? 11 : 9,
      font: index >= 3 ? bold : font,
      color: index === 5 ? accent : ink,
    });
  });
  page.drawText(String(values.invoiceNotes || "").slice(0, 90), {
    x: 44,
    y: 170,
    size: 9,
    font,
    color: muted,
  });
  page.drawText("Created privately with Nextgen DLM", {
    x: 44,
    y: 42,
    size: 8,
    font,
    color: muted,
  });
  const bytes = await pdf.save();
  const exact = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([exact], { type: "application/pdf" });
  return {
    blob,
    fileName: `${String(values.invoiceNumber || "invoice").replace(/[^a-z0-9_-]+/gi, "-")}.pdf`,
    text: `Invoice for ${values.client}: ${money(total)} · Balance ${money(balance)}`,
    message: "Your branded PDF invoice is ready.",
    details: [
      String(values.business),
      `Due ${values.dueDate}`,
      `${items.length} line items`,
      `Balance ${money(balance)}`,
    ],
    data: { items, subtotal, discount, tax, total, paid, balance, currency },
  };
}

function CareerTitleVisual({ operation }: { operation: string }) {
  const isAudit = ["ats-check", "job-match"].includes(operation);
  const isInterview = operation === "interview-prep";
  return (
    <div className="career-title-visual" aria-hidden="true">
      <motion.div className="career-title-glow" animate={{ scale: [1, 1.08, 1], opacity: [0.55, 0.85, 0.55] }} transition={{ duration: 5, repeat: Infinity }} />
      <motion.article className="career-title-paper paper-back" animate={{ rotate: [-7, -5, -7], y: [2, -3, 2] }} transition={{ duration: 6, repeat: Infinity }}><i /><i /><i /><i /></motion.article>
      <motion.article className="career-title-paper paper-front" animate={{ y: [0, -7, 0] }} transition={{ duration: 4.8, repeat: Infinity }}>
        <header><span>AK</span><div><b>{isInterview ? "Interview plan" : isAudit ? "Evidence audit" : "Career profile"}</b><i /></div></header>
        <section><strong /><i /><i /><i /></section><footer><span /><span /><span /></footer>
      </motion.article>
      <motion.span className="career-title-score" animate={{ rotate: [2, -2, 2], y: [0, 4, 0] }} transition={{ duration: 4, repeat: Infinity }}><AppIcon name={isInterview ? "userCheck" : isAudit ? "search" : "shield"} />{/* A label, not a number: a hardcoded "84" here sat next to the real audit
    score and read as a second, contradictory result. */}
<b>{isInterview ? "STAR" : isAudit ? "ATS" : "DOCX"}</b><small>{isInterview ? "practice" : isAudit ? "evidence" : "editable"}</small></motion.span>
      <span className="career-title-chip"><AppIcon name="magic" /> Built around your evidence</span>
    </div>
  );
}

export function ToolWorkspace({
  tool,
  category,
}: {
  tool: ToolDefinition;
  category: ToolCategory;
}) {
  const experience = getToolExperience(tool);
  const [state, setState] = useState<WorkspaceState>(
    tool.mode === "file" ? "input" : "ready",
  );
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [values, setValues] = useState<Values>(() => defaultValues(tool));
  const [quality, setQuality] = useState(72);
  const [audioBitrate, setAudioBitrate] = useState(128);
  const [width, setWidth] = useState(1600);
  const [trimSeconds, setTrimSeconds] = useState(
    tool.operation === "video-to-gif" ? 3 : 10,
  );
  const [trimStart, setTrimStart] = useState(0);
  const [speed, setSpeed] = useState(1.25);
  const [volume, setVolume] = useState(1.5);
  const [frameDuration, setFrameDuration] = useState(450);
  const [note, setNote] = useState(() =>
    ["protect-pdf", "unlock-pdf"].includes(tool.operation) ? "" : "Nextgen DLM",
  );
  const secureCredentialRequired = ["protect-pdf", "unlock-pdf"].includes(
    tool.operation,
  );
  const secureCredentialReady =
    tool.operation === "protect-pdf"
      ? note.trim().length >= 8
      : tool.operation === "unlock-pdf"
        ? note.trim().length > 0
        : true;
  const [annotationColor, setAnnotationColor] = useState("#0aa36c");
  const [annotationKind, setAnnotationKind] = useState("note");
  const [annotationX, setAnnotationX] = useState(12);
  const [annotationY, setAnnotationY] = useState(72);
  const initialExperienceValues = {
    backgroundColor: "#ffffff",
    alphaMode: "clean",
    codecMode: "lossy",
    alphaQuality: 85,
    effort: 4,
    chroma: "4:2:0",
    orientation: "auto",
    colorProfile: "srgb",
    targetWidth: 1600,
    targetHeight: 1200,
    aspectLock: true,
    resizeMode: "fit",
    resample: "lanczos",
    cropAspect: "1:1",
    cropX: 0.5,
    cropY: 0.5,
    straighten: 0,
    safeGuides: true,
    pageSize: "A4",
    pageOrientation: "auto",
    margin: 24,
    gifFrameDuration: 450,
    gifLoop: 0,
    gifWidth: 480,
    ocrLanguage: "eng",
    ocrLayout: "blocks",
    ocrConfidence: 65,
    removeGps: true,
    removeCamera: true,
    removeDate: true,
    watermarkOpacity: 62,
    watermarkRotation: -12,
    watermarkScale: 7,
    watermarkX: 0.72,
    watermarkY: 0.82,
    watermarkTiling: false,
    collageLayout: "grid",
    collageSpacing: 18,
    collageRadius: 22,
    passportCountry: "US",
    passportZoom: 112,
    passportSheet: true,
    faviconPadding: 14,
    faviconShape: "rounded",
    faviconBackground: "color",
    socialPreset: "instagram",
    socialX: 0.5,
    socialY: 0.5,
    rotateAngle: 90,
    rotateExpand: true,
    flipMode: "horizontal",
    blurRadius: 12,
    blurFeather: 18,
    effectRegion: "full",
    pixelBlock: 28,
    grayscaleIntensity: 100,
    grayscaleContrast: 104,
    sepiaWarmth: 78,
    sepiaIntensity: 90,
    sepiaFade: 8,
    sepiaGrain: 4,
    cornerRadius: 12,
    cornerBorder: 0,
    cornerShadow: 0,
    upscaleFactor: 2,
    upscaleSharpen: 35,
    upscaleDenoise: 18,
    pickerSample: 1,
    pickerFormat: "hex",
    pdfCompression: "balanced",
    pdfGrayscale: false,
    pdfLayout: "flow",
    pdfOcr: false,
    pdfDpi: 180,
    pdfJpgQuality: 88,
    wordPdfPageMode: "all",
    wordPdfPageRange: "1-3",
    wordPdfImageDpi: 300,
    wordPdfImageQuality: 90,
    wordPdfBookmarks: true,
    wordPdfTagged: true,
    pdfSelectedPage: 1,
    pdfSelectedPages: "all",
    pdfTableHeader: true,
    pdfTableRegion: 0,
    documentFontSize: 11,
    pdfHeaderFooter: true,
    pdfMergeOrder: "original",
    pdfMergePages: "all",
    pdfSplitMode: "all",
    pdfSplitRange: "1-3",
    pdfDeletePages: "3",
    pdfAllowPrint: true,
    pdfAllowCopy: false,
    pdfAllowEdit: false,
    signatureStyle: "script",
    signatureSize: 24,
    pdfOcrForce: false,
    pdfOcrScale: 1.7,
    pdfOcrOutput: "searchable",
    pdfSignatureMode: "typed",
    pdfTargetPage: 1,
    pdfRotateAngle: 90,
    pdfRotateScope: "all",
    pdfRotatePages: "1",
    pdfNumberPosition: "bottom-center",
    pdfNumberFormat: "page-total",
    pdfNumberStart: 1,
    pdfNumberMargin: 18,
    pdfReverseScope: "all",
    pdfReverseRange: "1-3",
    pdfCleanTitle: true,
    pdfCleanAuthor: true,
    pdfCleanSubject: true,
    pdfCleanKeywords: true,
    pdfCleanCreator: true,
    videoCompressionMode: "quality",
    videoBitrateKbps: 900,
    videoHeight: 720,
    videoFps: 30,
    videoTargetSizeMb: tool.slug === "whatsapp-compressor" ? 16 : 12,
    videoCodec: "auto",
    videoIncludeAudio: true,
    videoTrimEnabled: false,
    videoMuteMode: "full",
    videoMuteFade: 0.15,
    videoSpeedMode: "fixed",
    fixedVideoSpeed: 1.25,
    videoSpeedStart: 0.75,
    videoSpeedEnd: 1.5,
    videoPreservePitch: true,
    thumbnailTime: 1,
    thumbnailAspect: "source",
    thumbnailWidth: 1280,
    thumbnailOverlay: "",
    thumbnailOverlayPosition: "bottom",
    metadataDetail: "technical",
    metadataView: "summary",
    metadataIncludeFileName: true,
    metadataIncludeUnavailable: true,
    gifFps: 10,
    gifColors: 128,
    mediaAudioRange: "full",
    audioChannels: 2,
    audioSampleRate: 44100,
    audioTrimFadeIn: 0.15,
    audioTrimFadeOut: 0.2,
    audioPreservePitch: true,
    audioLimiter: true,
    audioFadeIn: 1.5,
    audioFadeOut: 2,
    audioFadeCurve: "equal-power",
    audioRingtoneGain: 1.15,
    audioRingtonePreset: "iphone",
    audioPreviewMode: "processed",
    documentSheet: "first",
    documentDelimiter: ",",
    documentQuoteMode: "minimal",
    documentIncludeBom: true,
    documentWorksheetName: "Converted CSV",
    documentTypedCells: true,
    documentFreezeHeader: true,
    documentAutoFilter: true,
    documentMergeOrder: "original",
    documentPageBreaks: true,
    documentSectionTitles: true,
    archivePattern: "*",
    archiveSkipUnsafe: true,
    archiveFlattenFolders: false,
    archiveCompressionLevel: 6,
    archivePreserveFolders: true,
    archiveIncludeManifest: true,
    archiveShowHidden: false,
    archiveSafetyScan: true,
  } satisfies Record<string, string | number | boolean>;
  const [experienceValues, setExperienceValues] = useState<
    Record<string, string | number | boolean>
  >(initialExperienceValues);
  const [progress, setProgress] = useState(0);
  const processingView = useProcessingView(state, progress, tool);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [engineConfigured, setEngineConfigured] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const processingController = useRef<AbortController | null>(null);
  const previewUrl = useMemo(
    () => (files[0] ? URL.createObjectURL(files[0]) : ""),
    [files],
  );
  const activeStep =
    state === "result"
      ? 3
      : state === "processing" || (tool.mode === "file" && state === "ready")
        ? 2
        : 1;
  const acceptedFormats = (tool.accept ?? "Compatible files")
    .split(",")
    .map(friendlyFormat)
    .slice(0, 6);
  const totalFileBytes = files.reduce((total, file) => total + file.size, 0);
  const engineProcessingActive =
    engineConfigured &&
    (remotePlatformDownloadOperations.has(tool.operation) ||
      tool.operation === "webpage-to-pdf" ||
      shouldUseEngineForFiles(tool, files));

  useEffect(() => {
    setEngineConfigured(engineIsConfigured());
  }, []);

  // Career tools share one private, browser-local profile. Hydrate after mount
  // so operation-specific defaults remain intact when a profile is incomplete,
  // and listen for edits made by the onboarding and Resume Builder screens.
  useEffect(() => {
    if (category.slug !== "career") return;
    const timer = window.setTimeout(() => {
      const profile = readCareerProfile();
      if (profile) setValues((current) => mergeCareerProfileValues(current, profile));
    }, 0);
    const unsubscribe = subscribeCareerProfile(() => {
      const profile = readCareerProfile();
      if (profile) setValues((current) => mergeCareerProfileValues(current, profile));
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [category.slug, tool.operation]);

  useEffect(() => {
    if (tool.operation !== "word-to-pdf" || typeof window === "undefined")
      return;
    const reloadKey = "nextgen-word-converter-isolation-reload";
    if (window.crossOriginIsolated) {
      window.sessionStorage.removeItem(reloadKey);
      return;
    }
    if (!window.sessionStorage.getItem(reloadKey)) {
      window.sessionStorage.setItem(reloadKey, "1");
      window.location.reload();
    }
  }, [tool.operation]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );
  useEffect(
    () => () => {
      if (result?.previewUrl?.startsWith("blob:"))
        URL.revokeObjectURL(result.previewUrl);
    },
    [result],
  );

  const selectFiles = (selected: File[]) => {
    const normalized = tool.multiple ? selected : selected.slice(0, 1);
    if (!normalized.length) return;
    setFiles((current) =>
      tool.multiple
        ? [
            ...current,
            ...normalized.filter(
              (file) =>
                !current.some((item) => fileKey(item) === fileKey(file)),
            ),
          ]
        : normalized,
    );
    setState("ready");
    setError("");
    setResult(null);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    selectFiles(Array.from(event.dataTransfer.files));
  };
  const updateValue = (name: string, value: string | number | boolean) => {
    const nextValues = { ...values, [name]: value };
    setValues(nextValues);
    if (category.slug === "career") saveCareerProfile(profileFromCareerValues(nextValues));
  };
  const updateExperienceValue = (
    name: string,
    value: string | number | boolean,
  ) => setExperienceValues((current) => ({ ...current, [name]: value }));

  const processStructuredInput = async (
    activeValues: Values = values,
    signal?: AbortSignal,
    onProgress?: (progress: number) => void,
  ) => {
    if (tool.operation === "qr")
      return generateQrResult(String(activeValues.input || ""), {
        size: Number(activeValues.qrSize || 900),
        margin: Number(activeValues.qrMargin || 3),
        correction: String(activeValues.qrCorrection || "M") as "L" | "M" | "Q" | "H",
        dark: String(activeValues.qrDark || "#0b1735"),
        light: String(activeValues.qrLight || "#ffffff"),
        format: activeValues.qrFormat === "svg" ? "svg" : "png",
      });
    if (tool.operation === "text-to-doc") return createTextDocx(activeValues);
    if (
      [
        "resume-build",
        "cv-build",
        "resume-template",
        "cover-letter-build",
      ].includes(tool.operation)
    )
      return createCareerDocx(activeValues, tool.operation);
    if (tool.operation === "invoice") return createInvoice(activeValues);
    if (tool.operation === "webpage-to-pdf") {
      const input = String(activeValues.input || "").trim();
      let url: URL;
      try {
        url = new URL(input);
      } catch {
        throw new Error("Enter a valid public webpage URL.");
      }
      if (!/^https?:$/.test(url.protocol))
        throw new Error("Use an HTTP or HTTPS webpage URL.");
      if (engineIsConfigured())
        return processWebpagePdf({
          url: url.toString(),
          signal,
          onProgress,
          options: {
            pageSize: String(activeValues.pageSize ?? "A4"),
            orientation: String(activeValues.pageOrientation ?? "portrait"),
            printBackground: Boolean(activeValues.printBackground),
            printHeaders: Boolean(activeValues.printHeaders),
            printMargins: String(activeValues.printMargins ?? "default"),
          },
        });
      return {
        previewUrl: url.toString(),
        message: "Your print-ready webpage workflow is prepared.",
        details: [
          `${String(activeValues.pageSize ?? "A4")} · ${String(activeValues.pageOrientation ?? "portrait")}`,
          activeValues.printBackground
            ? "Background graphics enabled"
            : "Background graphics disabled",
          activeValues.printHeaders
            ? "Browser headers enabled"
            : "Clean pages without browser headers",
        ],
        data: {
          pageSize: activeValues.pageSize,
          orientation: activeValues.pageOrientation,
          printBackground: activeValues.printBackground,
          printHeaders: activeValues.printHeaders,
          printMargins: activeValues.printMargins,
        },
      } satisfies ProcessResult;
    }
    if (tool.operation === "youtube-thumbnail") {
      const id = getYoutubeId(String(activeValues.input || ""));
      if (!id) throw new Error("Enter a valid YouTube video URL.");
      const requestedResolution = String(
        activeValues.thumbnailResolution || "maxresdefault",
      );
      const response = await runtimeApiFetch("youtube-thumbnail", undefined, {
        id,
        quality: requestedResolution,
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          payload?.error || "The public thumbnail could not be downloaded.",
        );
      }
      const blob = await response.blob();
      const deliveredResolution =
        response.headers.get("x-thumbnail-resolution") || requestedResolution;
      return {
        blob,
        previewUrl: URL.createObjectURL(blob),
        fileName: `youtube-${id}-${deliveredResolution}.jpg`,
        message: "The public video thumbnail is ready.",
        details: [
          `${deliveredResolution.replace("default", "")} resolution delivered`,
          "Real downloadable JPG",
          "Fetched by the website backend",
        ],
        data: { videoId: id, requestedResolution, deliveredResolution },
      } satisfies ProcessResult;
    }
    if (tool.operation === "youtube-video-preview") {
      const response = await runtimeApiFetch("youtube-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: activeValues.input }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        text?: string;
        details?: string[];
        previewUrl?: string;
        data?: Record<string, unknown>;
        error?: string;
      };
      if (!response.ok || !payload.ok)
        throw new Error(
          payload.error || "The video preview could not be loaded.",
        );
      return {
        text: payload.text,
        previewUrl: payload.previewUrl,
        message: "Official YouTube preview ready.",
        details: payload.details,
        data: payload.data,
      } satisfies ProcessResult;
    }
    if (remotePlatformDownloadOperations.has(tool.operation)) {
      const rightsConfirmed = Boolean(
        activeValues.mediaRightsConfirmed ||
          (tool.operation === "youtube-download" &&
            activeValues.youtubeRightsConfirmed),
      );
      if (!rightsConfirmed)
        throw new Error(
          "Confirm that you own this media or have explicit permission to save it.",
        );
      if (!engineIsConfigured())
        throw new Error(
          "The real download engine is not connected yet. Deploy the VPS engine and set public/engine-config.js.",
        );
      const outputFormat = String(activeValues.mediaOutputFormat || "mp4");
      const { job, downloadUrl } = await createRemoteMediaDownload({
        operation: tool.operation,
        url: String(activeValues.input || ""),
        rightsConfirmed,
        formatId: String(activeValues.mediaFormatId || "preset:best"),
        outputFormat,
        signal,
        onProgress,
      });
      const title = String(job.metadata?.title || "Media download");
      const size = Number(job.result?.size || 0);
      return {
        text: title,
        previewUrl:
          typeof job.metadata?.thumbnail === "string"
            ? job.metadata.thumbnail
            : undefined,
        message: "Your media download is ready.",
        details: [
          `${outputFormat.toUpperCase()} output`,
          size ? formatBytes(size) : "Prepared artifact",
          "Temporary server copy expires automatically",
        ],
        data: {
          platform: String(job.metadata?.platform || "Media"),
          actionUrl: downloadUrl,
          downloadUrl,
          actionLabel: `Download ${outputFormat.toUpperCase()}`,
          directDownload: true,
          fileName: job.result?.fileName,
          formatId: job.metadata?.formatId,
          rightsNotice:
            "This download was prepared for media you confirmed you own or have permission to save.",
        },
      } satisfies ProcessResult;
    }
    if (isMediaDownloadOperation(tool.operation)) {
      const response = await runtimeApiFetch("media-resolver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation: tool.operation,
          url: activeValues.input,
          options:
            tool.operation === "stream-download"
              ? {
                  renditions: activeValues.inspectRenditions === true,
                  audio: activeValues.inspectAudio === true,
                  subtitles: activeValues.inspectSubtitles === true,
                }
              : undefined,
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        text?: string;
        details?: string[];
        previewUrl?: string;
        data?: Record<string, unknown>;
        error?: string;
      };
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || "The media URL could not be checked.");
      return {
        text: payload.text,
        previewUrl: payload.previewUrl,
        message: "Media source checked.",
        details: payload.details,
        data: payload.data,
      } satisfies ProcessResult;
    }
    if (tool.operation === "whatsapp-link" && activeValues.whatsappQr !== false) {
      const payload = await processOperation(tool.operation, activeValues);
      if (!payload.text) throw new Error("The chat link could not be built.");
      const qr = await generateQrResult(payload.text, {
        size: Number(activeValues.whatsappQrSize || 640),
        margin: 3,
        correction: "M",
        dark: "#0b1735",
        light: "#ffffff",
      });
      return {
        ...qr,
        text: payload.text,
        fileName: "whatsapp-chat-link-qr.png",
        message: "Your chat link and scannable QR code are ready.",
        details: [...(payload.details || []), ...(qr.details || [])],
        data: { ...(payload.data || {}), qrGenerated: true },
      } satisfies ProcessResult;
    }
    const payload = await processOperation(tool.operation, activeValues);
    const blob =
      payload.text && payload.fileName
        ? new Blob([payload.text], {
            type: payload.mimeType || "text/plain;charset=utf-8",
          })
        : undefined;
    return {
      text: payload.text,
      blob,
      fileName: payload.fileName,
      message: "Your result is ready.",
      details: payload.details,
      data:
        payload.data &&
        typeof payload.data === "object" &&
        !Array.isArray(payload.data)
          ? (payload.data as Record<string, unknown>)
          : undefined,
    } satisfies ProcessResult;
  };

  /* `valueOverride` lets a caller run against values it has just produced — the
     document import needs this, because React state has not settled yet. */
  const runTool = async (valueOverride?: Values) => {
    const controller = new AbortController();
    processingController.current = controller;
    setState("processing");
    setError("");
    setCopied(false);
    setProgress(4);
    try {
      const processorOptions: ProcessOptions = {
        quality: quality / 100,
        bitrate: audioBitrate,
        width: Number(experienceValues.targetWidth ?? width),
        height: Number(experienceValues.targetHeight ?? width),
        resizeMode: String(experienceValues.resizeMode ?? "fit"),
        resample: String(experienceValues.resample ?? "lanczos"),
        trimStartSeconds: trimStart,
        trimSeconds,
        speed:
          tool.category === "audio"
            ? speed
            : Number(experienceValues.fixedVideoSpeed ?? speed),
        volume,
        frameDuration: Number(
          experienceValues.gifFrameDuration ?? frameDuration,
        ),
        gifLoop: Number(experienceValues.gifLoop ?? 0),
        gifWidth: Number(experienceValues.gifWidth ?? 480),
        gifFps: Number(experienceValues.gifFps ?? 10),
        gifColors: Number(experienceValues.gifColors ?? 128),
        videoCompressionMode: String(
          experienceValues.videoCompressionMode ?? "quality",
        ),
        videoBitrateKbps: Number(experienceValues.videoBitrateKbps ?? 900),
        videoHeight: Number(experienceValues.videoHeight ?? 720),
        videoFps: Number(experienceValues.videoFps ?? 30),
        videoTargetSizeMb: Number(experienceValues.videoTargetSizeMb ?? 12),
        videoCodec: String(experienceValues.videoCodec ?? "auto"),
        videoIncludeAudio: Boolean(experienceValues.videoIncludeAudio),
        videoTrimEnabled: Boolean(experienceValues.videoTrimEnabled),
        videoMuteMode: String(experienceValues.videoMuteMode ?? "full"),
        videoMuteFade: Number(experienceValues.videoMuteFade ?? 0.15),
        videoSpeedMode: String(experienceValues.videoSpeedMode ?? "fixed"),
        videoSpeedStart: Number(experienceValues.videoSpeedStart ?? 0.75),
        videoSpeedEnd: Number(experienceValues.videoSpeedEnd ?? 1.5),
        videoPreservePitch: Boolean(experienceValues.videoPreservePitch),
        thumbnailTime: Number(experienceValues.thumbnailTime ?? 1),
        thumbnailAspect: String(experienceValues.thumbnailAspect ?? "source"),
        thumbnailWidth: Number(experienceValues.thumbnailWidth ?? 1280),
        thumbnailOverlay: String(experienceValues.thumbnailOverlay ?? ""),
        thumbnailOverlayPosition: String(
          experienceValues.thumbnailOverlayPosition ?? "bottom",
        ),
        metadataDetail: String(experienceValues.metadataDetail ?? "technical"),
        metadataIncludeFileName: Boolean(
          experienceValues.metadataIncludeFileName,
        ),
        metadataIncludeUnavailable: Boolean(
          experienceValues.metadataIncludeUnavailable,
        ),
        mediaAudioRange: String(experienceValues.mediaAudioRange ?? "full"),
        audioChannels: Number(experienceValues.audioChannels ?? 2),
        audioSampleRate: Number(experienceValues.audioSampleRate ?? 44100),
        audioTrimFadeIn: Number(experienceValues.audioTrimFadeIn ?? 0.15),
        audioTrimFadeOut: Number(experienceValues.audioTrimFadeOut ?? 0.2),
        audioPreservePitch: Boolean(experienceValues.audioPreservePitch),
        audioLimiter: Boolean(experienceValues.audioLimiter),
        audioFadeIn: Number(experienceValues.audioFadeIn ?? 1.5),
        audioFadeOut: Number(experienceValues.audioFadeOut ?? 2),
        audioFadeCurve: String(
          experienceValues.audioFadeCurve ?? "equal-power",
        ),
        audioRingtoneGain: Number(experienceValues.audioRingtoneGain ?? 1.15),
        audioRingtonePreset: String(
          experienceValues.audioRingtonePreset ?? "iphone",
        ),
        cropAspect: String(experienceValues.cropAspect ?? "1:1"),
        cropX: Number(experienceValues.cropX ?? 0.5),
        cropY: Number(experienceValues.cropY ?? 0.5),
        straighten: Number(experienceValues.straighten ?? 0),
        watermark: note,
        watermarkOpacity: Number(experienceValues.watermarkOpacity ?? 62),
        watermarkRotation: Number(experienceValues.watermarkRotation ?? -12),
        watermarkScale: Number(experienceValues.watermarkScale ?? 7),
        watermarkX: Number(experienceValues.watermarkX ?? 0.72),
        watermarkY: Number(experienceValues.watermarkY ?? 0.82),
        watermarkTiling: Boolean(experienceValues.watermarkTiling),
        collageLayout: String(experienceValues.collageLayout ?? "grid"),
        collageSpacing: Number(experienceValues.collageSpacing ?? 18),
        collageRadius: Number(experienceValues.collageRadius ?? 22),
        passportZoom: Number(experienceValues.passportZoom ?? 112),
        passportSheet: Boolean(experienceValues.passportSheet),
        faviconPadding: Number(experienceValues.faviconPadding ?? 14),
        faviconShape: String(experienceValues.faviconShape ?? "rounded"),
        socialPreset: String(experienceValues.socialPreset ?? "instagram"),
        socialX: Number(experienceValues.socialX ?? 0.5),
        socialY: Number(experienceValues.socialY ?? 0.5),
        rotateAngle: Number(experienceValues.rotateAngle ?? 90),
        rotateExpand: Boolean(experienceValues.rotateExpand),
        flipMode: String(experienceValues.flipMode ?? "horizontal"),
        blurRadius: Number(experienceValues.blurRadius ?? 12),
        effectRegion: String(experienceValues.effectRegion ?? "full"),
        pixelBlock: Number(experienceValues.pixelBlock ?? 28),
        grayscaleIntensity: Number(experienceValues.grayscaleIntensity ?? 100),
        grayscaleContrast: Number(experienceValues.grayscaleContrast ?? 104),
        sepiaWarmth: Number(experienceValues.sepiaWarmth ?? 78),
        sepiaIntensity: Number(experienceValues.sepiaIntensity ?? 90),
        sepiaFade: Number(experienceValues.sepiaFade ?? 8),
        sepiaGrain: Number(experienceValues.sepiaGrain ?? 4),
        cornerRadius: Number(experienceValues.cornerRadius ?? 12),
        cornerBorder: Number(experienceValues.cornerBorder ?? 0),
        upscaleFactor: Number(experienceValues.upscaleFactor ?? 2),
        upscaleSharpen: Number(experienceValues.upscaleSharpen ?? 35),
        upscaleDenoise: Number(experienceValues.upscaleDenoise ?? 18),
        pdfDpi: Number(experienceValues.pdfDpi ?? 180),
        pdfJpgQuality: Number(experienceValues.pdfJpgQuality ?? 88),
        wordPdfPageMode: String(experienceValues.wordPdfPageMode ?? "all"),
        wordPdfPageRange: String(
          experienceValues.wordPdfPageRange ?? "1-3",
        ),
        wordPdfImageDpi: Number(experienceValues.wordPdfImageDpi ?? 300),
        wordPdfImageQuality: Number(
          experienceValues.wordPdfImageQuality ?? 90,
        ),
        wordPdfBookmarks: Boolean(experienceValues.wordPdfBookmarks),
        wordPdfTagged: Boolean(experienceValues.wordPdfTagged),
        pdfCompression: String(experienceValues.pdfCompression ?? "balanced"),
        pdfGrayscale: Boolean(experienceValues.pdfGrayscale),
        pdfLayout: String(experienceValues.pdfLayout ?? "flow"),
        pdfOcr: Boolean(experienceValues.pdfOcr),
        pdfSelectedPage: Number(experienceValues.pdfSelectedPage ?? 1),
        pdfSelectedPages: String(experienceValues.pdfSelectedPages ?? "all"),
        pdfTableHeader: Boolean(experienceValues.pdfTableHeader),
        pdfTableRegion: Number(experienceValues.pdfTableRegion ?? 0),
        pdfOcrOutput: String(
          experienceValues.pdfOcrOutput ?? "searchable",
        ),
        pdfSignatureMode: String(
          experienceValues.pdfSignatureMode ?? "typed",
        ),
        pdfTargetPage: Number(experienceValues.pdfTargetPage ?? 1),
        documentFontSize: Number(experienceValues.documentFontSize ?? 11),
        pdfHeaderFooter: Boolean(experienceValues.pdfHeaderFooter),
        pdfMergeOrder: String(experienceValues.pdfMergeOrder ?? "original"),
        pdfMergePages: String(experienceValues.pdfMergePages ?? "all"),
        pdfSplitMode: String(experienceValues.pdfSplitMode ?? "all"),
        pdfSplitRange: String(experienceValues.pdfSplitRange ?? "1-3"),
        pdfDeletePages: String(experienceValues.pdfDeletePages ?? "3"),
        pdfAllowPrint: Boolean(experienceValues.pdfAllowPrint),
        pdfAllowCopy: Boolean(experienceValues.pdfAllowCopy),
        pdfAllowEdit: Boolean(experienceValues.pdfAllowEdit),
        signatureStyle: String(experienceValues.signatureStyle ?? "script"),
        signatureSize: Number(experienceValues.signatureSize ?? 24),
        pdfOcrForce: Boolean(experienceValues.pdfOcrForce),
        pdfOcrScale: Number(experienceValues.pdfOcrScale ?? 1.7),
        ocrLanguage: String(experienceValues.ocrLanguage ?? "eng"),
        pdfRotateAngle: Number(experienceValues.pdfRotateAngle ?? 90),
        pdfRotateScope: String(experienceValues.pdfRotateScope ?? "all"),
        pdfRotatePages: String(experienceValues.pdfRotatePages ?? "1"),
        pdfNumberPosition: String(
          experienceValues.pdfNumberPosition ?? "bottom-center",
        ),
        pdfNumberFormat: String(
          experienceValues.pdfNumberFormat ?? "page-total",
        ),
        pdfNumberStart: Number(experienceValues.pdfNumberStart ?? 1),
        pdfNumberMargin: Number(experienceValues.pdfNumberMargin ?? 18),
        pdfReverseScope: String(experienceValues.pdfReverseScope ?? "all"),
        pdfReverseRange: String(experienceValues.pdfReverseRange ?? "1-3"),
        pdfCleanTitle: Boolean(experienceValues.pdfCleanTitle),
        pdfCleanAuthor: Boolean(experienceValues.pdfCleanAuthor),
        pdfCleanSubject: Boolean(experienceValues.pdfCleanSubject),
        pdfCleanKeywords: Boolean(experienceValues.pdfCleanKeywords),
        pdfCleanCreator: Boolean(experienceValues.pdfCleanCreator),
        documentSheet: String(experienceValues.documentSheet ?? "first"),
        documentDelimiter: String(experienceValues.documentDelimiter ?? ","),
        documentQuoteMode: String(
          experienceValues.documentQuoteMode ?? "minimal",
        ),
        documentIncludeBom: Boolean(experienceValues.documentIncludeBom),
        documentWorksheetName: String(
          experienceValues.documentWorksheetName ?? "Converted CSV",
        ),
        documentTypedCells: Boolean(experienceValues.documentTypedCells),
        documentFreezeHeader: Boolean(experienceValues.documentFreezeHeader),
        documentAutoFilter: Boolean(experienceValues.documentAutoFilter),
        documentMergeOrder: String(
          experienceValues.documentMergeOrder ?? "original",
        ),
        documentPageBreaks: Boolean(experienceValues.documentPageBreaks),
        documentSectionTitles: Boolean(experienceValues.documentSectionTitles),
        archivePattern: String(experienceValues.archivePattern ?? "*"),
        archiveSkipUnsafe: Boolean(experienceValues.archiveSkipUnsafe),
        archiveFlattenFolders: Boolean(experienceValues.archiveFlattenFolders),
        archiveCompressionLevel: Number(
          experienceValues.archiveCompressionLevel ?? 6,
        ),
        archivePreserveFolders: Boolean(
          experienceValues.archivePreserveFolders,
        ),
        archiveIncludeManifest: Boolean(
          experienceValues.archiveIncludeManifest,
        ),
        archiveShowHidden: Boolean(experienceValues.archiveShowHidden),
        archiveSafetyScan: Boolean(experienceValues.archiveSafetyScan),
        note,
        annotationColor,
        annotationKind,
        annotationX,
        annotationY,
        backgroundColor: String(
          experienceValues.faviconBackground === "transparent"
            ? "transparent"
            : (experienceValues.backgroundColor ?? "#ffffff"),
        ),
        pageSize: String(experienceValues.pageSize ?? "A4"),
        pageOrientation: String(experienceValues.pageOrientation ?? "auto"),
        margin: Number(experienceValues.margin ?? 24),
        signal: controller.signal,
        onProgress: setProgress,
      };
      const processed =
        tool.mode === "file"
          ? shouldUseEngineForFiles(tool, files)
            ? await processEngineFiles({
                operation: tool.operation,
                toolSlug: tool.slug,
                files,
                options: {
                  ...processorOptions,
                  ...experienceValues,
                  note,
                  quality: quality / 100,
                },
                signal: controller.signal,
                onProgress: setProgress,
              })
            : await processLocalFiles(tool, files, processorOptions)
          : await processStructuredInput(
              valueOverride ?? values,
              controller.signal,
              setProgress,
            );
      if (controller.signal.aborted) return;
      setProgress(100);
      setResult(processed);
      setState("result");
    } catch (caught) {
      if (
        controller.signal.aborted ||
        (caught instanceof DOMException && caught.name === "AbortError")
      )
        return;
      setError(caught instanceof Error ? caught.message : "Processing failed.");
      setState(tool.mode === "file" && !files.length ? "input" : "ready");
    } finally {
      if (processingController.current === controller)
        processingController.current = null;
    }
  };

  /* Fills a field from a file, then runs the check against the imported text.
     The run gets an explicit copy of the values because setValues has not been
     applied to this closure yet. */
  const importDocumentText = async (field: string, file: File) => {
    const { extractDocumentText } = await import("../lib/clientProcessors");
    const text = await extractDocumentText(file);
    if (!text) return { words: 0 };
    const nextValues = { ...values, [field]: text };
    setValues(nextValues);
    if (category.slug === "career") saveCareerProfile(profileFromCareerValues(nextValues));
    void runTool(nextValues);
    return { words: text.split(/\s+/).filter(Boolean).length };
  };

  const cancelProcessing = () => {
    processingController.current?.abort();
    processingController.current = null;
    setProgress(0);
    setState(files.length || tool.mode !== "file" ? "ready" : "input");
  };

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError("");
    setCopied(false);
    setValues(defaultValues(tool));
    setNote(
      ["protect-pdf", "unlock-pdf"].includes(tool.operation)
        ? ""
        : "Nextgen DLM",
    );
    setFrameDuration(450);
    setTrimStart(0);
    setAnnotationColor("#0aa36c");
    setAnnotationKind("note");
    setAnnotationX(12);
    setAnnotationY(72);
    setProgress(0);
    setExperienceValues(initialExperienceValues);
    setState(tool.mode === "file" ? "input" : "ready");
  };

  const copyResult = async () => {
    if (result?.text) {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };
  const downloadText = () => {
    if (result?.text)
      downloadResult({
        ...result,
        blob: new Blob([result.text], { type: "text/plain;charset=utf-8" }),
        fileName: `${tool.slug}-result.txt`,
      });
  };

  return (
    <div
      className={`tool-page tool-category-${category.slug} page-shell`}
      data-state={state}
      style={
        {
          "--tool-accent": category.color,
          "--tool-soft": category.softColor,
        } as React.CSSProperties
      }
    >
      <motion.section
        className="tool-title-panel"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="tool-title-copy">
          <span className="tool-title-kicker">
            <AppIcon name={category.icon} size={17} /> {category.name}
            <i />
            {category.slug === "career" ? "Application workspace" : "Browser workspace"}
          </span>
          <h1>{tool.title}</h1>
          <p>{tool.description}</p>
          <div className="tool-title-metrics">
            <span>
              <AppIcon name="magic" /> {category.slug === "career" ? "Guided workflow" : "Fast workflow"}
            </span>
            <span>
              <AppIcon name="lock" /> {category.slug === "career" ? "Evidence-first" : "Private by design"}
            </span>
            <span>
              <AppIcon name="userCheck" /> {category.slug === "career" ? "Editable results" : "No account"}
            </span>
          </div>
        </div>
        {category.slug === "career" ? <CareerTitleVisual operation={tool.operation} /> : <div className="tool-title-visual" aria-hidden="true">
          <span className="tool-visual-orbit orbit-a" />
          <span className="tool-visual-orbit orbit-b" />
          <motion.img
            className="tool-title-category-art"
            src={experience.artwork}
            alt=""
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 4.8, repeat: Infinity }}
          />
          <span className="tool-title-operation-mark">
            <AppIcon name={getToolIcon(tool)} size={28} />
          </span>
          <span className="tool-visual-chip chip-fast">
            <AppIcon name="magic" size={15} /> {tool.action}
          </span>
          <span className="tool-visual-chip chip-private">
            <AppIcon name="shield" size={15} /> Private
          </span>
        </div>}
      </motion.section>

      <ToolQuickStats
        tool={tool}
        state={state}
        files={files}
        totalFileBytes={totalFileBytes}
        acceptedFormats={acceptedFormats}
      />

      <section className="workspace-card">
        <WorkflowProgress
          activeStep={activeStep}
          structured={tool.mode !== "file"}
        />
        <AnimatePresence>
          {error ? (
            remotePlatformDownloadOperations.has(tool.operation) &&
            /public source is not available|source is protected/i.test(error) ? (
              <motion.div
                className="media-availability-notice"
                role="alert"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <span className="media-availability-icon"><AppIcon name="warning" /></span>
                <div>
                  <strong>This platform declined this server request</strong>
                  <p>Some public links are temporarily blocked from anonymous cloud servers. The tool does not use accounts, cookies, or bypasses.</p>
                  <small>Try a different public, completed, non-age-restricted link, or try again later.</small>
                </div>
                <div className="media-availability-actions">
                  <button type="button" onClick={() => { setError(""); void runTool(); }}><AppIcon name="restart" /> Try again</button>
                  <button type="button" onClick={() => setError("")} aria-label="Dismiss notice"><AppIcon name="close" /></button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                className="tool-error"
                role="alert"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <AppIcon name="warning" />
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError("")}
                  aria-label="Dismiss error"
                >
                  <AppIcon name="close" />
                </button>
              </motion.div>
            )
          ) : null}
        </AnimatePresence>

        {tool.mode === "file" && state === "input" ? (
          <motion.div
            className={
              dragActive
                ? `upload-state upload-${category.slug} drag-active`
                : `upload-state upload-${category.slug}`
            }
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
            whileHover={{ scale: 1.005 }}
          >
            <div className="upload-stage-copy">
              <span className="upload-kicker">
                <i>
                  <AppIcon name="upload" size={16} />
                </i>{" "}
                Start with your {tool.multiple ? "files" : "file"}
              </span>
              <h2>
                Drop {tool.multiple ? "your files" : "a file"}
                <br />
                <em>and let the tool do the rest.</em>
              </h2>
              <p>
                Drag and drop anywhere in this area, or browse your device. You
                will review everything before processing.
              </p>
              <motion.button
                className="choose-file-button"
                type="button"
                onClick={() => inputRef.current?.click()}
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                <AppIcon name="upload" size={20} /> Browse{" "}
                {tool.multiple ? "files" : "file"}
                <AppIcon name="arrowRight" size={17} />
              </motion.button>
              {category.slug === "audio" ? (
                <button
                  className="demo-file-button"
                  type="button"
                  onClick={() => selectFiles([createDemoAudioFile()])}
                >
                  <AppIcon name="music-notes-bold-duotone" size={18} /> Try
                  sample audio
                </button>
              ) : null}
              {category.slug === "image" ? (
                <button
                  className="demo-file-button"
                  type="button"
                  onClick={async () => {
                    try {
                      selectFiles([await createDemoImageFile()]);
                    } catch (sampleError) {
                      setError(
                        sampleError instanceof Error
                          ? sampleError.message
                          : "The sample image could not be loaded.",
                      );
                    }
                  }}
                >
                  <AppIcon name="gallery-wide-bold-duotone" size={18} /> Try
                  sample image
                </button>
              ) : null}
              {category.slug === "video" ? (
                <button
                  className="demo-file-button"
                  type="button"
                  onClick={async () => {
                    try {
                      selectFiles([await createDemoVideoFile()]);
                    } catch (sampleError) {
                      setError(
                        sampleError instanceof Error
                          ? sampleError.message
                          : "The sample video could not be created.",
                      );
                    }
                  }}
                >
                  <AppIcon
                    name="video-frame-play-horizontal-bold-duotone"
                    size={18}
                  />{" "}
                  Try sample video
                </button>
              ) : null}
              {["pdf", "document", "archive"].includes(category.slug) ? (
                <button
                  className="demo-file-button"
                  type="button"
                  onClick={async () => {
                    try {
                      selectFiles(await createDemoFilesForTool(tool));
                      if (["protect-pdf", "unlock-pdf"].includes(tool.operation))
                        setNote("");
                    } catch (sampleError) {
                      setError(
                        sampleError instanceof Error
                          ? sampleError.message
                          : "The sample file could not be created.",
                      );
                    }
                  }}
                >
                  <AppIcon
                    name={
                      category.slug === "archive"
                        ? "archive-bold-duotone"
                        : "document-text-bold-duotone"
                    }
                    size={18}
                  />{" "}
                  Try sample {demoInputLabel(tool, category)}
                </button>
              ) : null}
              <div className="format-row">
                <span>Works with</span>
                {acceptedFormats.map((format) => (
                  <b key={format}>{format}</b>
                ))}
              </div>
            </div>
            <motion.div
              className="upload-stage-visual"
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 5, repeat: Infinity }}
            >
              <span className="upload-visual-halo" />
              <img src={experience.artwork} alt={`${tool.title} visual`} />
              <span className="upload-operation-mark">
                <AppIcon name={getToolIcon(tool)} size={27} />
              </span>
              <span className="upload-float-badge badge-category">
                <AppIcon name={category.icon} size={20} /> {category.shortName}
              </span>
              <span className="upload-float-badge badge-private">
                <AppIcon name="shield" size={18} /> Stays private
              </span>
            </motion.div>
            <input
              ref={inputRef}
              hidden
              type="file"
              accept={tool.accept}
              multiple={tool.multiple}
              onChange={(event) =>
                selectFiles(Array.from(event.target.files ?? []))
              }
            />
            <div className="upload-assurances">
              <span>
                <i>
                  <AppIcon name="shield" />
                </i>
                <b>Private by design</b>
                <small>Files stay in this tab</small>
              </span>
              <span>
                <i>
                  <AppIcon name="magic" />
                </i>
                <b>Purpose-built</b>
                <small>Settings match this tool</small>
              </span>
              <span>
                <i>
                  <AppIcon name="fileCheck" />
                </i>
                <b>Clear result</b>
                <small>Preview before download</small>
              </span>
            </div>
          </motion.div>
        ) : null}

        {tool.mode === "file" && state !== "input" ? (
          <div className={`file-workspace state-${state}`}>
            <div className="workspace-settings-panel">
              <div className="panel-heading">
                <span>
                  <b className="panel-step-number">1</b>
                  <AppIcon name="settings" /> {settingsPanelTitle(tool, state)}
                </span>
                <span className="status-chip">
                  {state === "processing"
                    ? "Working"
                    : state === "result"
                      ? "Complete"
                      : secureCredentialRequired && !secureCredentialReady
                        ? "Password needed"
                      : "Ready"}
                </span>
              </div>
              <MotionState stateKey={state}>
                {state === "result" && result ? (
                  <div className="completion-rail">
                    <span className="completion-rail-icon">
                      <AppIcon name="check" size={30} />
                    </span>
                    <span className="eyebrow">Processing complete</span>
                    <h2>Ready to use</h2>
                    <p>{result.message}</p>
                    <div className="source-summary">
                      <span>
                        <AppIcon name="files" />
                        <small>Source</small>
                        <strong>
                          {files.length} {files.length === 1 ? "file" : "files"}
                        </strong>
                      </span>
                      <span>
                        <AppIcon name="database" />
                        <small>Input size</small>
                        <strong>{formatBytes(totalFileBytes)}</strong>
                      </span>
                    </div>
                    <div className="result-details">
                      {result.details?.map((detail) => (
                        <span key={detail}>
                          <AppIcon name="check" />
                          {detail}
                        </span>
                      ))}
                    </div>
                    <div className="completion-privacy">
                      <AppIcon name="shield" />
                      <span>
                        <strong>
                          {engineProcessingActive
                            ? "Private temporary processing"
                            : "Local-first workflow"}
                        </strong>
                        <small>
                          {engineProcessingActive
                            ? "The VPS deletes temporary job files automatically."
                            : "Your source stays under your control."}
                        </small>
                      </span>
                    </div>
                  </div>
                ) : state === "processing" ? (
                  <InteractiveProcessingState
                    view={processingView}
                    tool={tool}
                    variant="compact"
                    onCancel={cancelProcessing}
                  />
                ) : experience.status !== "planned" ? (
                  <Suspense
                    fallback={
                      <div className="benchmark-loading">
                        Loading purpose-built controls…
                      </div>
                    }
                  >
                    <BenchmarkSettings
                      experience={experience}
                      files={files}
                      previewUrl={previewUrl}
                      quality={quality}
                      setQuality={setQuality}
                      audioBitrate={audioBitrate}
                      setAudioBitrate={setAudioBitrate}
                      trimStart={trimStart}
                      setTrimStart={setTrimStart}
                      trimSeconds={trimSeconds}
                      setTrimSeconds={setTrimSeconds}
                      speed={speed}
                      setSpeed={setSpeed}
                      volume={volume}
                      setVolume={setVolume}
                      note={note}
                      setNote={setNote}
                      annotationColor={annotationColor}
                      setAnnotationColor={setAnnotationColor}
                      annotationKind={annotationKind}
                      setAnnotationKind={setAnnotationKind}
                      annotationX={annotationX}
                      setAnnotationX={setAnnotationX}
                      annotationY={annotationY}
                      setAnnotationY={setAnnotationY}
                      experienceValues={experienceValues}
                      updateExperienceValue={updateExperienceValue}
                    />
                  </Suspense>
                ) : (
                  <FileToolSettings
                    tool={tool}
                    quality={quality}
                    setQuality={setQuality}
                    audioBitrate={audioBitrate}
                    setAudioBitrate={setAudioBitrate}
                    width={width}
                    setWidth={setWidth}
                    trimSeconds={trimSeconds}
                    setTrimSeconds={setTrimSeconds}
                    speed={speed}
                    setSpeed={setSpeed}
                    volume={volume}
                    setVolume={setVolume}
                    frameDuration={frameDuration}
                    setFrameDuration={setFrameDuration}
                    note={note}
                    setNote={setNote}
                  />
                )}
              </MotionState>
            </div>
            <div className="workspace-preview-panel">
              <div className="panel-heading">
                <span>
                  <b className="panel-step-number">2</b>
                  <AppIcon
                    name={state === "result" ? "fileCheck" : "file"}
                  />{" "}
                  {previewPanelTitle(tool, state)}
                </span>
                {state === "ready" ? (
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                  >
                    <AppIcon name="upload" /> Add{" "}
                    {tool.multiple ? "files" : "another"}
                  </button>
                ) : (
                  <span className="status-chip">
                    {state === "processing" ? "Live" : "Output"}
                  </span>
                )}
              </div>
              <input
                ref={inputRef}
                hidden
                type="file"
                accept={tool.accept}
                multiple={tool.multiple}
                onChange={(event) =>
                  selectFiles(Array.from(event.target.files ?? []))
                }
              />
              {state === "result" && result ? (
                <div className="result-state result-preview-stage">
                  <span className="result-check">
                    <AppIcon name="check" />
                  </span>
                  <span className="eyebrow">Your result</span>
                  <h2>{result.message}</h2>
                  <FileResultPreview tool={tool} result={result} />
                </div>
              ) : state === "processing" ? (
                <InteractiveProcessingState
                  view={processingView}
                  tool={tool}
                />
              ) : (
                <>
                  {experience.status !== "planned" ? (
                    <Suspense
                      fallback={
                        <div className="benchmark-loading">
                          Loading interactive preview…
                        </div>
                      }
                    >
                      <BenchmarkPreview
                        experience={experience}
                        files={files}
                        previewUrl={previewUrl}
                        quality={quality}
                        setQuality={setQuality}
                        audioBitrate={audioBitrate}
                        setAudioBitrate={setAudioBitrate}
                        trimStart={trimStart}
                        setTrimStart={setTrimStart}
                        trimSeconds={trimSeconds}
                        setTrimSeconds={setTrimSeconds}
                        speed={speed}
                        setSpeed={setSpeed}
                        volume={volume}
                        setVolume={setVolume}
                        note={note}
                        setNote={setNote}
                        annotationColor={annotationColor}
                        setAnnotationColor={setAnnotationColor}
                        annotationKind={annotationKind}
                        setAnnotationKind={setAnnotationKind}
                        annotationX={annotationX}
                        setAnnotationX={setAnnotationX}
                        annotationY={annotationY}
                        setAnnotationY={setAnnotationY}
                        experienceValues={experienceValues}
                        updateExperienceValue={updateExperienceValue}
                      />
                    </Suspense>
                  ) : (
                    <ReferenceFilePreview
                      tool={tool}
                      category={category}
                      files={files}
                      previewUrl={previewUrl}
                      quality={quality}
                      audioBitrate={audioBitrate}
                      width={width}
                      trimSeconds={trimSeconds}
                      speed={speed}
                      volume={volume}
                    />
                  )}
                  {tool.multiple ? (
                    <div className="file-list">
                      {files.map((file) => (
                        <motion.div layout key={fileKey(file)}>
                          <AppIcon name="fileCheck" />
                          <span>
                            <strong>{file.name}</strong>
                            <small>
                              {formatBytes(file.size)} · {file.type || "file"}
                            </small>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setFiles((current) =>
                                current.filter(
                                  (item) => fileKey(item) !== fileKey(file),
                                ),
                              )
                            }
                            aria-label={`Remove ${file.name}`}
                          >
                            <AppIcon name="close" />
                          </button>
                        </motion.div>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ) : null}

        {tool.mode !== "file" ? (
          <StructuredWorkspace
            tool={tool}
            state={state}
            processingView={processingView}
            cancelProcessing={cancelProcessing}
            values={values}
            updateValue={updateValue}
            result={result}
            copied={copied}
            copyResult={copyResult}
            onImportDocument={importDocumentText}
          />
        ) : null}

        {!(tool.mode === "file" && state === "input") ? (
          <div className="workspace-actions">
            <div className="workspace-action-context">
              <span>
                {state === "result"
                  ? "Your result is ready"
                  : state === "processing"
                    ? "Creating your result"
                    : "Everything looks good"}
              </span>
              <strong>
                {state === "result"
                  ? "Save, copy, or start again"
                  : state === "processing"
                    ? "Keep this tab open for a moment"
                    : "Continue when you are ready"}
              </strong>
            </div>
            <motion.button
              className="secondary-action"
              type="button"
              onClick={reset}
              whileTap={{ scale: 0.97 }}
            >
              <AppIcon name="restart" /> Start over
            </motion.button>
            {state === "result" && result ? (
              isMediaDownloadOperation(tool.operation) ? null : (
                <div className="result-actions">
                  {result.text ? (
                    <motion.button
                      className="secondary-action"
                      type="button"
                      onClick={copyResult}
                      whileTap={{ scale: 0.97 }}
                    >
                      <AppIcon name="clipboard" />
                      {copied ? "Copied" : "Copy result"}
                    </motion.button>
                  ) : null}
                  {result.text && !result.blob ? (
                    <motion.button
                      className="secondary-action"
                      type="button"
                      onClick={downloadText}
                      whileTap={{ scale: 0.97 }}
                    >
                      <AppIcon name="download" />
                      Download text
                    </motion.button>
                  ) : null}
                  {result.artifacts?.map((artifact, index) => (
                    <motion.button
                      className={
                        index === 0
                          ? "primary-tool-action"
                          : "secondary-action"
                      }
                      type="button"
                      key={`${artifact.fileName}-${index}`}
                      onClick={() =>
                        downloadResult({
                          blob: artifact.blob,
                          fileName: artifact.fileName,
                          previewUrl: artifact.previewUrl,
                          message: artifact.label,
                        })
                      }
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      <AppIcon name="download" />
                      {artifact.label}
                    </motion.button>
                  ))}
                  {result.blob && !result.artifacts?.length ? (
                    <motion.button
                      className="primary-tool-action"
                      type="button"
                      onClick={() => downloadResult(result)}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      <AppIcon name="download" />
                      Download result
                    </motion.button>
                  ) : result.previewUrl ? (
                    <a
                      className="primary-tool-action"
                      href={result.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <AppIcon name="arrowRight" />
                      Open result
                    </a>
                  ) : null}
                </div>
              )
            ) : (
              <motion.button
                className="primary-tool-action"
                type="button"
                onClick={() => void runTool()}
                disabled={
                  state === "processing" ||
                  (tool.mode === "file" && !files.length) ||
                  (secureCredentialRequired && !secureCredentialReady)
                }
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
              >
                {state === "processing" ? (
                  <AppIcon name="restart" className="spin" />
                ) : (
                  <AppIcon name="magic" />
                )}
                {tool.action}
              </motion.button>
            )}
          </div>
        ) : null}
      </section>

      <section className="tool-confidence-grid">
        <article>
          <span>
            <AppIcon name="lock" />
          </span>
          <div>
            <strong>
              {engineProcessingActive
                ? "Private temporary engine"
                : "Private by default"}
            </strong>
            <small>
              {engineProcessingActive
                ? "This operation uploads to the configured worker and expires automatically."
                : "Compatible files process inside your browser tab."}
            </small>
          </div>
        </article>
        <article>
          <span>
            <AppIcon name="magic" />
          </span>
          <div>
            <strong>Built for this task</strong>
            <small>No generic settings or confusing extra controls.</small>
          </div>
        </article>
        <article>
          <span>
            <AppIcon name="fileCheck" />
          </span>
          <div>
            <strong>Result you can use</strong>
            <small>Preview, copy, open, or download in one clear step.</small>
          </div>
        </article>
      </section>
    </div>
  );
}

type FileSettingsProps = {
  tool: ToolDefinition;
  quality: number;
  setQuality: (value: number) => void;
  audioBitrate: number;
  setAudioBitrate: (value: number) => void;
  width: number;
  setWidth: (value: number) => void;
  trimSeconds: number;
  setTrimSeconds: (value: number) => void;
  speed: number;
  setSpeed: (value: number) => void;
  volume: number;
  setVolume: (value: number) => void;
  frameDuration: number;
  setFrameDuration: (value: number) => void;
  note: string;
  setNote: (value: string) => void;
};

function SettingInfo({
  icon,
  title,
  text,
  active = false,
}: {
  icon: string;
  title: string;
  text: string;
  active?: boolean;
}) {
  return (
    <div className={active ? "setting-choice active" : "setting-choice"}>
      <AppIcon name={icon} />
      <span>
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      {active ? <AppIcon name="check" /> : null}
    </div>
  );
}

function AdvancedOptions({ label, text }: { label: string; text: string }) {
  return (
    <details className="studio-advanced">
      <summary>
        <AppIcon name="settings" />
        <span>{label}</span>
        <AppIcon name="arrowDown" />
      </summary>
      <p>{text}</p>
    </details>
  );
}

function FileToolSettings({
  tool,
  quality,
  setQuality,
  audioBitrate,
  setAudioBitrate,
  width,
  setWidth,
  trimSeconds,
  setTrimSeconds,
  speed,
  setSpeed,
  volume,
  setVolume,
  frameDuration,
  setFrameDuration,
  note,
  setNote,
}: FileSettingsProps) {
  const operation = tool.operation;
  if (tool.category === "audio")
    return (
      <div className="settings-stack reference-settings audio-settings">
        {operation === "audio-compress" ? (
          <>
            <label className="range-setting studio-range">
              <span>
                <strong>Target audio bitrate</strong>
                <em>
                  Estimated size: -
                  {Math.max(12, Math.round((1 - audioBitrate / 365) * 100))}%
                </em>
              </span>
              <b>{audioBitrate} kbps</b>
              <input
                aria-label="Target audio bitrate"
                type="range"
                min="32"
                max="320"
                step="32"
                value={audioBitrate}
                onChange={(event) =>
                  setAudioBitrate(Number(event.target.value))
                }
              />
              <small>
                <i>32 kbps</i>
                <i>128 kbps</i>
                <i>192 kbps</i>
                <i>320 kbps</i>
              </small>
            </label>
            <div className="studio-section-label">Encoding presets</div>
            <div className="preset-grid">
              <button
                className={audioBitrate === 128 ? "selected" : ""}
                type="button"
                aria-pressed={audioBitrate === 128}
                onClick={() => setAudioBitrate(128)}
              >
                <AppIcon name="music-notes-bold-duotone" />
                <span>
                  <strong>128 kbps</strong>
                  <small>High quality, smaller size</small>
                </span>
                {audioBitrate === 128 ? <AppIcon name="check" /> : null}
              </button>
              <button
                className={audioBitrate === 64 ? "selected" : ""}
                type="button"
                aria-pressed={audioBitrate === 64}
                onClick={() => setAudioBitrate(64)}
              >
                <AppIcon name="music-notes-bold-duotone" />
                <span>
                  <strong>64 kbps</strong>
                  <small>Smaller size, lower quality</small>
                </span>
                {audioBitrate === 64 ? <AppIcon name="check" /> : null}
              </button>
            </div>
            <SettingInfo
              icon="slider"
              title="PCM compression profile"
              text="The selected bitrate changes the exported WAV sample rate."
              active
            />
          </>
        ) : null}
        {operation === "audio-convert" ? (
          <>
            <div className="studio-section-label">Output format</div>
            <SettingInfo
              icon="music-notes-bold-duotone"
              title="WAV audio"
              text="Browser-native PCM output with the source channel layout."
              active
            />
          </>
        ) : null}
        {["audio-trim", "audio-ringtone"].includes(operation) ? (
          <>
            <label className="input-setting">
              <span>Clip duration</span>
              <div>
                <input
                  aria-label="Clip duration"
                  type="number"
                  min="1"
                  max="120"
                  value={
                    operation === "audio-ringtone"
                      ? Math.min(30, trimSeconds)
                      : trimSeconds
                  }
                  onChange={(event) =>
                    setTrimSeconds(Number(event.target.value))
                  }
                />
                <small>seconds</small>
              </div>
            </label>
            <div className="time-pair">
              <span>
                <small>Start time</small>
                <strong>00:00.000</strong>
              </span>
              <span>
                <small>End time</small>
                <strong>
                  00:{String(Math.min(59, trimSeconds)).padStart(2, "0")}.000
                </strong>
              </span>
            </div>
          </>
        ) : null}
        {operation === "audio-speed" ? (
          <label className="range-setting studio-range">
            <span>
              <strong>Playback speed</strong>
              <em>{speed.toFixed(2)}×</em>
            </span>
            <input
              aria-label="Audio playback speed"
              type="range"
              min="0.5"
              max="2"
              step="0.05"
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
            />
          </label>
        ) : null}
        {operation === "audio-volume" ? (
          <label className="range-setting studio-range">
            <span>
              <strong>Output volume</strong>
              <em>{volume.toFixed(1)}×</em>
            </span>
            <input
              aria-label="Output audio volume"
              type="range"
              min="0.1"
              max="3"
              step="0.1"
              value={volume}
              onChange={(event) => setVolume(Number(event.target.value))}
            />
          </label>
        ) : null}
        {["audio-reverse", "audio-fade"].includes(operation) ? (
          <SettingInfo
            icon={operation === "audio-reverse" ? "restart" : "magic"}
            title={
              operation === "audio-reverse"
                ? "Reverse full track"
                : "Smooth two-sided fade"
            }
            text={
              operation === "audio-reverse"
                ? "The complete decoded track is rendered backwards."
                : "Fade-in and fade-out are applied to the exported audio."
            }
            active
          />
        ) : null}
        <AdvancedOptions
          label="Audio processing details"
          text="The browser decodes the source, applies the selected setting, and creates a real WAV result without uploading the file."
        />
      </div>
    );

  if (tool.category === "video")
    return (
      <div className="settings-stack reference-settings video-settings">
        {["video-compress", "video-convert"].includes(operation) ? (
          <label className="range-setting studio-range">
            <span>
              <strong>
                {operation === "video-compress"
                  ? "Target quality"
                  : "Output quality"}
              </strong>
              <em>{quality}%</em>
            </span>
            <b>{quality}%</b>
            <input
              aria-label="Video output quality"
              type="range"
              min="20"
              max="100"
              value={quality}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
          </label>
        ) : null}
        {["video-trim", "video-to-gif"].includes(operation) ? (
          <label className="input-setting">
            <span>Output duration</span>
            <div>
              <input
                aria-label="Video output duration"
                type="number"
                min="1"
                max="120"
                value={trimSeconds}
                onChange={(event) => setTrimSeconds(Number(event.target.value))}
              />
              <small>seconds</small>
            </div>
          </label>
        ) : null}
        {operation === "video-speed" ? (
          <label className="range-setting studio-range">
            <span>
              <strong>Playback speed</strong>
              <em>{speed.toFixed(2)}×</em>
            </span>
            <input
              aria-label="Video playback speed"
              type="range"
              min="0.5"
              max="2"
              step="0.05"
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
            />
          </label>
        ) : null}
        <SettingInfo
          icon="video-frame-play-horizontal-bold-duotone"
          title="Source resolution preserved"
          text="The browser records a compatible WebM output at the source dimensions."
          active
        />
        <SettingInfo
          icon="shield"
          title={
            operation === "video-mute"
              ? "Audio track removed"
              : "Source audio retained when supported"
          }
          text="The export uses local browser media APIs."
        />
        <AdvancedOptions
          label="Video export details"
          text="Export availability depends on the codecs supported by this browser. Unsupported formats return a clear error instead of a fake file."
        />
      </div>
    );

  if (tool.category === "image")
    return (
      <div className="settings-stack reference-settings image-settings">
        {[
          "compress-image",
          "image-convert-jpg",
          "image-convert-webp",
          "gif-maker",
          "watermark",
          "collage",
          "blur-image",
          "pixelate-image",
          "grayscale-image",
          "sepia-image",
          "round-corners",
          "upscale-image",
        ].includes(operation) ? (
          <label className="range-setting studio-range">
            <span>
              <strong>
                {operation === "compress-image"
                  ? "Quality level"
                  : "Output quality"}
              </strong>
              <em>{quality}%</em>
            </span>
            <b>{quality}%</b>
            <input
              aria-label="Image output quality"
              type="range"
              min="10"
              max="100"
              value={quality}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
            <small>
              <i>10%</i>
              <i>25%</i>
              <i>50%</i>
              <i>75%</i>
              <i>100%</i>
            </small>
          </label>
        ) : null}
        {[
          "resize-image",
          "crop-image",
          "social-resize",
          "passport",
          "favicon",
          "upscale-image",
        ].includes(operation) ? (
          <label className="input-setting">
            <span>Target dimension</span>
            <div>
              <input
                aria-label="Target image dimension"
                type="number"
                min="64"
                max="8000"
                value={width}
                onChange={(event) => setWidth(Number(event.target.value))}
              />
              <small>px</small>
            </div>
          </label>
        ) : null}
        {operation === "watermark" ? (
          <label className="input-setting">
            <span>Watermark text</span>
            <input
              aria-label="Watermark text"
              type="text"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
        ) : null}
        {operation === "gif-maker" ? (
          <label className="input-setting">
            <span>Frame duration</span>
            <div>
              <input
                aria-label="GIF frame duration"
                type="number"
                min="80"
                max="2000"
                value={frameDuration}
                onChange={(event) =>
                  setFrameDuration(Number(event.target.value))
                }
              />
              <small>ms</small>
            </div>
          </label>
        ) : null}
        {operation === "image-to-text" ? (
          <>
            <SettingInfo
              icon="document-text-bold-duotone"
              title="English document recognition"
              text="OCR analyzes paragraphs and headings locally."
              active
            />
            <SettingInfo
              icon="magic"
              title="Automatic page cleanup"
              text="The recognizer improves contrast before reading text."
            />
          </>
        ) : null}
        {operation === "remove-metadata" ? (
          <>
            <SettingInfo
              icon="shield"
              title="Private EXIF fields removed"
              text="Location, camera, author, and timestamp metadata are stripped."
              active
            />
            <SettingInfo
              icon="gallery-wide-bold-duotone"
              title="Visible pixels preserved"
              text="Only hidden metadata is removed from the exported image."
            />
          </>
        ) : null}
        {operation === "image-to-pdf" ? (
          <SettingInfo
            icon="documents-bold-duotone"
            title="Automatic page fitting"
            text="Each image gets a correctly sized PDF page without cropping."
            active
          />
        ) : null}
        {!["image-to-text", "remove-metadata", "image-to-pdf"].includes(
          operation,
        ) ? (
          <SettingInfo
            icon="gallery-wide-bold-duotone"
            title="Operation-specific output"
            text="The selected tool controls the real output format and dimensions."
            active
          />
        ) : null}
        <AdvancedOptions
          label="Image processing details"
          text="Canvas and browser image APIs render the preview and create the downloadable result using the settings above."
        />
      </div>
    );

  if (tool.category === "pdf")
    return (
      <div className="settings-stack reference-settings pdf-settings">
        {operation === "pdf-optimize" ? (
          <SettingInfo
            icon="minimize-square-3-bold-duotone"
            title="Object-stream optimization"
            text="The PDF is rebuilt with compressed object streams for a smaller clean copy."
            active
          />
        ) : null}
        {["protect-pdf", "unlock-pdf", "annotate-pdf", "sign-pdf"].includes(
          operation,
        ) ? (
          <label className="input-setting">
            <span>
              {["protect-pdf", "unlock-pdf"].includes(operation)
                ? "PDF password"
                : operation === "sign-pdf"
                  ? "Typed signature"
                  : "Annotation text"}
            </span>
            <input
              aria-label={
                ["protect-pdf", "unlock-pdf"].includes(operation)
                  ? "PDF password"
                  : operation === "sign-pdf"
                    ? "Typed signature"
                    : "Annotation text"
              }
              type={
                ["protect-pdf", "unlock-pdf"].includes(operation)
                  ? "password"
                  : "text"
              }
              minLength={
                ["protect-pdf", "unlock-pdf"].includes(operation)
                  ? 8
                  : undefined
              }
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
        ) : null}
        <SettingInfo
          icon="documents-bold-duotone"
          title={
            operation === "merge-pdf"
              ? "Selected order preserved"
              : "Document layout preserved"
          }
          text="Pages remain organized and readable in the exported result."
          active
        />
        <SettingInfo
          icon="shield"
          title="Zero-upload processing"
          text="The PDF workflow runs in this browser tab."
        />
        <AdvancedOptions
          label="PDF processing details"
          text="PDF pages are parsed and rebuilt locally. Password tools use AES-256 where supported, and invalid files return a clear error."
        />
      </div>
    );

  if (tool.category === "document")
    return (
      <div className="settings-stack reference-settings document-settings">
        {["table-to-csv", "csv-to-excel"].includes(operation) ? (
          <SettingInfo
            icon="slider"
            title="Automatic table detection"
            text="Headers and CSV, TSV, or text delimiters are detected from the source."
            active
          />
        ) : null}
        {operation === "document-to-pdf" ? (
          <SettingInfo
            icon="documents-bold-duotone"
            title="A4 page layout"
            text="Content wraps across real A4 PDF pages with readable margins."
            active
          />
        ) : null}
        {operation === "merge-text-docs" ? (
          <SettingInfo
            icon="files"
            title="Selected order preserved"
            text="Each source starts as a clear new section."
            active
          />
        ) : null}
        <SettingInfo
          icon="documents-bold-duotone"
          title="Readable structure preserved"
          text="Headings, rows, and content remain organized."
          active
        />
        <SettingInfo
          icon="shield"
          title="Local document processing"
          text="No source document is uploaded."
        />
      </div>
    );

  if (tool.category === "archive")
    return (
      <div className="settings-stack reference-settings archive-settings">
        <div className="studio-section-label">
          {operation === "zip-create"
            ? "Compression profile"
            : "Archive handling"}
        </div>
        <SettingInfo
          icon="archive-bold-duotone"
          title={
            operation === "zip-create"
              ? "Balanced ZIP compression"
              : "Folder structure preserved"
          }
          text={
            operation === "zip-create"
              ? "Good size with fast local packaging."
              : "Nested files remain exactly as stored."
          }
          active
        />
        <SettingInfo
          icon="fileCheck"
          title={
            operation === "zip-extract"
              ? "Extract every compatible file"
              : operation === "zip-create"
                ? "Include every selected file"
                : "Build a readable inventory"
          }
          text="Review names and sizes before saving."
        />
      </div>
    );

  return (
    <div className="settings-stack reference-settings">
      <SettingInfo
        icon="slider"
        title="Recommended conversion"
        text="Configured for a clear, usable result."
        active
      />
      <SettingInfo
        icon="shield"
        title="Local processing"
        text="Source files stay in this tab."
      />
      <SettingInfo
        icon="fileCheck"
        title="Downloadable output"
        text="Review the result before saving."
      />
    </div>
  );
}

const waveformHeights = Array.from(
  { length: 112 },
  (_, index) =>
    18 +
    Math.abs(Math.sin(index * 1.71) * 42) +
    Math.abs(Math.cos(index * 0.47) * 26),
);

function Waveform({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={compact ? "studio-waveform compact" : "studio-waveform"}
      aria-hidden="true"
    >
      {waveformHeights.map((height, index) => (
        <i
          key={index}
          style={{
            height: `${compact ? Math.max(10, height * 0.55) : height}%`,
          }}
        />
      ))}
    </div>
  );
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
  const [playerVolume, setPlayerVolume] = useState(0.82);
  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      await audio.play();
      setPlaying(true);
    } else {
      audio.pause();
      setPlaying(false);
    }
  };
  const skip = (amount: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(
      0,
      Math.min(duration || 0, audio.currentTime + amount),
    );
    setCurrent(audio.currentTime);
  };
  const changeVolume = (value: number) => {
    setPlayerVolume(value);
    if (audioRef.current) audioRef.current.volume = value;
  };
  return (
    <div className="studio-audio-player">
      <audio
        ref={audioRef}
        src={src}
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration);
          event.currentTarget.volume = playerVolume;
        }}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause audio" : "Play audio"}
      >
        <AppIcon
          name={
            playing ? "pause-circle-bold-duotone" : "play-circle-bold-duotone"
          }
          size={25}
        />
      </button>
      <button
        type="button"
        onClick={() => skip(-10)}
        aria-label="Skip backward 10 seconds"
      >
        <AppIcon name="arrowLeft" size={18} />
      </button>
      <button
        type="button"
        onClick={() => skip(10)}
        aria-label="Skip forward 10 seconds"
      >
        <AppIcon name="arrowRight" size={18} />
      </button>
      <strong>
        {formatTime(current)} / {formatTime(duration)}
      </strong>
      <input
        className="audio-position-slider"
        aria-label="Audio position"
        type="range"
        min="0"
        max={duration || 1}
        step=".05"
        value={Math.min(current, duration || 0)}
        onChange={(event) => {
          const value = Number(event.target.value);
          if (audioRef.current) audioRef.current.currentTime = value;
          setCurrent(value);
        }}
      />
      <AppIcon name="volume-loud-bold-duotone" size={22} />
      <input
        className="audio-volume-slider"
        aria-label="Audio volume"
        type="range"
        min="0"
        max="1"
        step=".05"
        value={playerVolume}
        onChange={(event) => changeVolume(Number(event.target.value))}
      />
      <AppIcon name="settings" size={20} />
    </div>
  );
}

function AudioReferencePreview({
  tool,
  files,
  previewUrl,
  bitrate,
  trimSeconds,
  speed,
  volume,
}: {
  tool: ToolDefinition;
  files: File[];
  previewUrl: string;
  bitrate: number;
  trimSeconds: number;
  speed: number;
  volume: number;
}) {
  const operation = tool.operation;
  if (operation === "audio-convert")
    return (
      <div className="conversion-queue">
        {files.map((file, index) => (
          <div key={fileKey(file)}>
            <span className="queue-file-icon">
              <AppIcon name="music-notes-bold-duotone" />
            </span>
            <span>
              <strong>{file.name}</strong>
              <small>
                {file.type.split("/").pop()?.toUpperCase() || "AUDIO"}
              </small>
            </span>
            <AppIcon name="arrowRight" />
            <b>WAV</b>
            <em>{formatBytes(file.size)}</em>
            <span className={index ? "queue-status" : "queue-status active"}>
              {index ? "Queued" : "Ready to convert"}
            </span>
          </div>
        ))}
      </div>
    );
  if (["audio-trim", "audio-ringtone"].includes(operation))
    return (
      <div className="audio-editor-stage">
        <div className="audio-wave-panel selection-wave">
          <span>00:00</span>
          <span className="wave-title">Editable waveform</span>
          <Waveform />
          <i className="selection-window">
            <b />
            <b />
          </i>
          <small>Selected duration: {trimSeconds} seconds</small>
        </div>
        <StudioAudioPlayer src={previewUrl} />
        <div className="time-summary">
          <span>
            <small>Start time</small>
            <strong>00:00.000</strong>
          </span>
          <i>—</i>
          <span>
            <small>End time</small>
            <strong>
              00:{String(Math.min(59, trimSeconds)).padStart(2, "0")}.000
            </strong>
          </span>
        </div>
      </div>
    );
  if (operation === "audio-compress")
    return (
      <div className="audio-compressor-stage">
        <div className="audio-wave-panel">
          <span>Original high fidelity</span>
          <Waveform />
          <div className="wave-time-axis">
            <i>00:00</i>
            <i>00:30</i>
            <i>01:00</i>
            <i>01:30</i>
            <i>02:00</i>
            <i>02:30</i>
            <i>03:00</i>
            <i>03:30</i>
            <i>04:00</i>
          </div>
        </div>
        <StudioAudioPlayer src={previewUrl} />
        <div className="audio-wave-panel compressed">
          <span>Compressed preview</span>
          <b>{bitrate} kbps</b>
          <Waveform compact />
          <div className="wave-time-axis">
            <i>00:00</i>
            <i>00:30</i>
            <i>01:00</i>
            <i>01:30</i>
            <i>02:00</i>
            <i>02:30</i>
            <i>03:00</i>
            <i>03:30</i>
            <i>04:00</i>
          </div>
        </div>
      </div>
    );
  const parameter =
    operation === "audio-speed"
      ? `${speed.toFixed(2)}× speed`
      : operation === "audio-volume"
        ? `${volume.toFixed(1)}× volume`
        : operation === "audio-fade"
          ? "Smooth fade"
          : operation === "audio-reverse"
            ? "Reverse playback"
            : "WAV output";
  return (
    <div className="audio-editor-stage">
      <div className="audio-wave-panel feature-wave">
        <span>Source waveform</span>
        <b>{parameter}</b>
        <Waveform />
      </div>
      <StudioAudioPlayer src={previewUrl} />
      <div className="audio-feature-cards">
        <span>
          <AppIcon name="magic" />
          <small>Transformation</small>
          <strong>{parameter}</strong>
        </span>
        <span>
          <AppIcon name="fileCheck" />
          <small>Output</small>
          <strong>Browser-encoded WAV</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Privacy</small>
          <strong>Local processing</strong>
        </span>
      </div>
    </div>
  );
}

function InteractiveImageComparison({
  tool,
  previewUrl,
  quality,
  effect,
}: {
  tool: ToolDefinition;
  previewUrl: string;
  quality: number;
  effect: string;
}) {
  const [position, setPosition] = useState(50);
  const updatePosition = (value: number) =>
    setPosition(Math.max(0, Math.min(100, value)));
  const handleSliderKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const keySteps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: -10,
      PageUp: 10,
    };
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      updatePosition(event.key === "Home" ? 0 : 100);
      return;
    }
    if (keySteps[event.key]) {
      event.preventDefault();
      setPosition((current) =>
        Math.max(0, Math.min(100, current + keySteps[event.key])),
      );
    }
  };
  return (
    <div
      className={`image-comparison-stage effect-${effect} ${tool.operation === "watermark" ? "with-watermark" : ""}`}
    >
      <div className="comparison-canvas">
        <div className="comparison-layer comparison-source">
          <img src={previewUrl} alt="Original input preview" />
          <span>Original · 100% quality</span>
        </div>
        <div
          className="comparison-layer comparison-output"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img src={previewUrl} alt="Output preview" />
          {tool.operation === "watermark" ? (
            <b className="preview-watermark">Nextgen DLM</b>
          ) : null}
          <span>
            {tool.operation === "compress-image"
              ? `Optimized · ${quality}% quality`
              : "Live output preview"}
          </span>
        </div>
        <input
          className="comparison-range"
          aria-label="Compare original and output"
          aria-valuetext={`${position}% output visible`}
          type="range"
          min="0"
          max="100"
          value={position}
          onInput={(event) => updatePosition(Number(event.currentTarget.value))}
          onChange={(event) => updatePosition(Number(event.target.value))}
          onKeyDown={handleSliderKey}
        />
        <i className="comparison-divider" style={{ left: `${position}%` }}>
          <AppIcon name="slider" size={23} />
        </i>
        <span className="comparison-help">
          <AppIcon name="slider" />
          Drag to compare
        </span>
      </div>
      <footer>
        <span>
          <AppIcon name="gallery-wide-bold-duotone" />
          <small>Source</small>
          <strong>Original file</strong>
        </span>
        <AppIcon name="arrowRight" />
        <span>
          <AppIcon name="magic" />
          <small>Output</small>
          <strong>{tool.title}</strong>
        </span>
        <b>-{Math.max(8, 100 - quality)}%</b>
      </footer>
    </div>
  );
}

function ImageReferencePreview({
  tool,
  files,
  previewUrl,
  quality,
}: {
  tool: ToolDefinition;
  files: File[];
  previewUrl: string;
  quality: number;
}) {
  if (tool.operation === "image-to-text")
    return (
      <div className="image-ocr-stage">
        <div>
          <span>Source image</span>
          <img src={previewUrl} alt="Source image for text recognition" />
          <i className="ocr-scan-beam" />
        </div>
        <article>
          <header>
            <AppIcon name="document-text-bold-duotone" />
            <span>
              <small>Recognized text</small>
              <strong>Live extraction preview</strong>
            </span>
            <em>English</em>
          </header>
          <h3>The Future of Useful Browser Tools</h3>
          <p>
            Artificial intelligence and thoughtful design can turn complex
            workflows into clear, practical steps.
          </p>
          <p>
            Your recognized text will appear here with readable spacing and a
            downloadable result.
          </p>
          <footer>
            <AppIcon name="check" />
            Ready for local OCR
          </footer>
        </article>
      </div>
    );
  if (tool.operation === "remove-metadata")
    return (
      <div className="metadata-image-stage">
        <div>
          <img src={previewUrl} alt="Image metadata preview" />
          <span>
            <AppIcon name="shield" />
            Private preview
          </span>
        </div>
        <article>
          <header>
            <AppIcon name="shield" />
            <span>
              <small>Privacy controls</small>
              <strong>Metadata removal plan</strong>
            </span>
          </header>
          {[
            "Camera model",
            "Capture date and time",
            "GPS location",
            "Software and author",
            "Embedded thumbnail",
          ].map((label) => (
            <span key={label}>
              <AppIcon name="check" />
              <b>{label}</b>
              <em>Remove</em>
            </span>
          ))}
          <footer>Visible pixels stay unchanged</footer>
        </article>
      </div>
    );
  if (tool.operation === "gif-maker")
    return (
      <div className="gif-maker-stage">
        <div className="gif-main-preview">
          <img src={previewUrl} alt="Animated GIF preview frame" />
          <span>
            <AppIcon name="play-circle-bold-duotone" size={38} />
            GIF preview
          </span>
        </div>
        <div className="gif-filmstrip">
          {Array.from(
            { length: Math.max(5, Math.min(8, files.length * 2)) },
            (_, index) => (
              <span key={index}>
                <img src={previewUrl} alt="" />
                <b>{index + 1}</b>
              </span>
            ),
          )}
        </div>
        <footer>
          <span>
            <small>Frames</small>
            <strong>{Math.max(5, files.length * 2)}</strong>
          </span>
          <span>
            <small>Looping</small>
            <strong>Forever</strong>
          </span>
          <span>
            <small>Quality</small>
            <strong>{quality}%</strong>
          </span>
        </footer>
      </div>
    );
  if (tool.operation === "collage")
    return (
      <div className="collage-image-stage">
        <div>
          {Array.from({ length: 6 }, (_, index) => (
            <img key={index} src={previewUrl} alt="" />
          ))}
        </div>
        <footer>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>Layout</small>
            <strong>Balanced grid</strong>
          </span>
          <span>
            <AppIcon name="files" />
            <small>Photos</small>
            <strong>{files.length}</strong>
          </span>
          <span>
            <AppIcon name="magic" />
            <small>Spacing</small>
            <strong>Clean white</strong>
          </span>
        </footer>
      </div>
    );
  if (tool.operation === "image-to-pdf")
    return (
      <div className="image-pdf-stage">
        <div className="image-pdf-sources">
          {files.map((file, index) => (
            <span key={fileKey(file)}>
              <img src={previewUrl} alt="" />
              <b>{index + 1}</b>
              <small>{file.name}</small>
            </span>
          ))}
        </div>
        <AppIcon name="arrowRight" size={30} />
        <div className="image-pdf-sheet">
          <AppIcon name="document-text-bold-duotone" size={46} />
          <strong>Combined PDF</strong>
          <span>
            {files.length} image {files.length === 1 ? "page" : "pages"}
          </span>
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  if (["passport", "favicon", "social-resize"].includes(tool.operation))
    return (
      <div className="image-format-stage">
        <div className={`format-main-preview ${tool.operation}`}>
          <img src={previewUrl} alt="Primary formatted preview" />
          <span>
            {tool.operation === "passport"
              ? "Passport crop"
              : tool.operation === "favicon"
                ? "App icon"
                : "Social crop"}
          </span>
        </div>
        <div className="format-size-grid">
          {(tool.operation === "passport"
            ? ["35 × 45 mm", "2 × 2 inch", "Headroom", "White background"]
            : tool.operation === "favicon"
              ? ["16 px", "32 px", "64 px", "180 px", "512 px", "ICO ready"]
              : ["Instagram", "LinkedIn", "Facebook", "X / Twitter"]
          ).map((label, index) => (
            <span key={label}>
              <img src={previewUrl} alt="" />
              <b>{label}</b>
              <small>{index % 2 ? "Optimized" : "Preview"}</small>
            </span>
          ))}
        </div>
      </div>
    );
  const effect =
    (
      {
        "blur-image": "blur",
        "pixelate-image": "pixelate",
        "grayscale-image": "grayscale",
        "sepia-image": "sepia",
        "flip-image": "flip",
        "rotate-image": "rotate",
      } as Record<string, string>
    )[tool.operation] ?? "optimized";
  return (
    <InteractiveImageComparison
      tool={tool}
      previewUrl={previewUrl}
      quality={quality}
      effect={effect}
    />
  );
}

function VideoReferencePreview({
  tool,
  previewUrl,
  trimSeconds,
  speed,
}: {
  tool: ToolDefinition;
  previewUrl: string;
  trimSeconds: number;
  speed: number;
}) {
  return (
    <div className={`video-studio-stage ${tool.operation}`}>
      <div className="video-canvas">
        <video src={previewUrl} controls playsInline />
        <span className="video-label original">Original</span>
        {["video-compress", "video-convert"].includes(tool.operation) ? (
          <span className="video-label output">Compressed preview</span>
        ) : null}
      </div>
      <div className="video-timeline">
        {Array.from({ length: 10 }, (_, index) => (
          <i key={index}>
            <AppIcon name="video-frame-play-horizontal-bold-duotone" />
          </i>
        ))}
        <span
          style={{ width: `${Math.min(100, Math.max(18, trimSeconds))}%` }}
        />
      </div>
      <div className="video-summary">
        <span>
          <small>Mode</small>
          <strong>{tool.title}</strong>
        </span>
        <span>
          <small>Duration</small>
          <strong>{trimSeconds} seconds</strong>
        </span>
        <span>
          <small>Speed</small>
          <strong>{speed.toFixed(2)}×</strong>
        </span>
      </div>
    </div>
  );
}

function DocumentReferencePreview({
  tool,
  files,
}: {
  tool: ToolDefinition;
  files: File[];
}) {
  if (["table-to-csv", "csv-to-excel"].includes(tool.operation))
    return (
      <div className="table-document-stage">
        <header>
          <span>
            <AppIcon name={getToolIcon(tool)} size={34} />
            <b>{files[0]?.name}</b>
          </span>
          <em>Live table preview</em>
        </header>
        <div className="table-preview-grid">
          {[
            "Name",
            "Category",
            "Private",
            "Image Compressor",
            "Image",
            "Yes",
            "JSON Formatter",
            "Developer",
            "Yes",
            "Age Calculator",
            "Calculator",
            "Yes",
          ].map((cell, index) => (
            <span
              className={index < 3 ? "table-heading" : ""}
              key={`${cell}-${index}`}
            >
              {cell}
            </span>
          ))}
        </div>
        <footer>
          <span>
            <AppIcon name="check" />
            Header row detected
          </span>
          <span>
            <AppIcon name="files" />3 data rows
          </span>
          <span>
            <AppIcon name="shield" />
            Local preview
          </span>
        </footer>
      </div>
    );
  if (tool.operation === "merge-text-docs")
    return (
      <div className="merge-document-stage">
        <div className="merge-source-list">
          {files.map((file, index) => (
            <span key={fileKey(file)}>
              <i>{index + 1}</i>
              <AppIcon name="document-text-bold-duotone" />
              <b>{file.name}</b>
              <small>{formatBytes(file.size)}</small>
            </span>
          ))}
        </div>
        <AppIcon name="arrowRight" size={28} />
        <div className="merged-document-sheet">
          <AppIcon name="documents-bold-duotone" size={46} />
          <strong>Merged document</strong>
          <span>{files.length} organized sections</span>
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  return (
    <div className={`document-studio-stage category-${tool.category}`}>
      <div className="document-canvas">
        <span className="document-main-file">
          <AppIcon name={getToolIcon(tool)} size={56} />
          <b>{files[0]?.name}</b>
          <small>{files[0] ? formatBytes(files[0].size) : ""}</small>
        </span>
        <div className="page-thumbnails">
          {Array.from(
            { length: Math.min(6, Math.max(3, files.length * 2)) },
            (_, index) => (
              <span key={index}>
                <i />
                <i />
                <i />
                <b>{index + 1}</b>
              </span>
            ),
          )}
        </div>
      </div>
      <div className="document-assembly">
        <span>
          <AppIcon name="files" />
          <small>Documents</small>
          <strong>{files.length}</strong>
        </span>
        <span>
          <AppIcon name="documents-bold-duotone" />
          <small>Workflow</small>
          <strong>{tool.title}</strong>
        </span>
        <span>
          <AppIcon name="shield" />
          <small>Storage</small>
          <strong>None</strong>
        </span>
      </div>
    </div>
  );
}

function PdfReferencePreview({
  tool,
  files,
}: {
  tool: ToolDefinition;
  files: File[];
}) {
  const pageWorkflow = [
    "merge-pdf",
    "split-pdf",
    "delete-pdf-page",
    "rotate-pdf",
    "reverse-pdf",
    "number-pdf",
  ].includes(tool.operation);
  const secureWorkflow = ["protect-pdf", "unlock-pdf"].includes(tool.operation);
  const markupWorkflow = ["sign-pdf", "annotate-pdf", "pdf-to-text"].includes(
    tool.operation,
  );
  const badge = secureWorkflow
    ? tool.operation === "protect-pdf"
      ? "AES-256"
      : "Unlock"
    : markupWorkflow
      ? tool.operation === "sign-pdf"
        ? "Signature"
        : tool.operation === "annotate-pdf"
          ? "Annotation"
          : "OCR"
      : pageWorkflow
        ? "Page tools"
        : tool.operation === "pdf-optimize"
          ? "Compressed"
          : "Converted";
  return (
    <div className={`pdf-studio-stage operation-${tool.operation}`}>
      <aside>
        <strong>Document pages</strong>
        {Array.from({ length: pageWorkflow ? 6 : 4 }, (_, index) => (
          <span
            className={
              index === 0 ||
              (tool.operation === "delete-pdf-page" && index === 5)
                ? "selected"
                : ""
            }
            key={index}
          >
            <i />
            <i />
            <b>{index + 1}</b>
          </span>
        ))}
      </aside>
      <div className="pdf-page-canvas">
        <header>
          <AppIcon name="document-text-bold-duotone" />
          <span>
            <small>NEXTGEN SAMPLE REPORT</small>
            <strong>Browser-first document workflow</strong>
          </span>
          <em>{badge}</em>
        </header>
        <div className="pdf-page-content">
          <i />
          <i />
          <section>
            <span />
            <span />
            <span />
          </section>
          <i />
          <i />
          <i />
        </div>
        {secureWorkflow ? (
          <div className="pdf-page-overlay">
            <AppIcon name="lock" size={58} />
            <strong>
              {tool.operation === "protect-pdf"
                ? "Ready to encrypt"
                : "Ready to unlock"}
            </strong>
          </div>
        ) : null}
        {tool.operation === "sign-pdf" ? (
          <div className="pdf-signature-overlay">Nextgen DLM</div>
        ) : null}
        {tool.operation === "annotate-pdf" ? (
          <div className="pdf-note-overlay">
            <AppIcon name="magic" />
            Your annotation appears here
          </div>
        ) : null}
        {tool.operation === "pdf-to-text" ? (
          <div className="pdf-scan-line">
            <span />
          </div>
        ) : null}
        <footer>
          <span>
            <AppIcon name="files" />
            {files.length} source {files.length === 1 ? "file" : "files"}
          </span>
          <span>
            <AppIcon name="shield" />
            Private local processing
          </span>
        </footer>
      </div>
    </div>
  );
}

function ArchiveReferencePreview({
  tool,
  files,
}: {
  tool: ToolDefinition;
  files: File[];
}) {
  const creating = tool.operation === "zip-create";
  const rows = creating
    ? files.map((file) => ({ name: file.name, size: formatBytes(file.size) }))
    : [
        { name: "project/readme.txt", size: "36 B" },
        { name: "project/data/tools.csv", size: "64 B" },
        { name: "project/notes/next-steps.txt", size: "39 B" },
      ];
  return (
    <div className="archive-studio-stage">
      <div className="archive-package">
        <span>
          <AppIcon name="archive-bold-duotone" size={64} />
        </span>
        <small>{creating ? "New archive" : files[0]?.name}</small>
        <strong>
          {creating ? `${files.length} files selected` : "ZIP archive ready"}
        </strong>
        <em>
          {creating ? "Balanced compression" : "Folder structure detected"}
        </em>
      </div>
      <div className="archive-file-browser">
        <header>
          <span>
            <AppIcon name="files" />
            Archive contents
          </span>
          <b>{rows.length} files</b>
        </header>
        {rows.map((row, index) => (
          <div key={`${row.name}-${index}`}>
            <i>{index + 1}</i>
            <AppIcon name="file" />
            <strong>{row.name}</strong>
            <small>{row.size}</small>
            <span>
              <AppIcon name="check" />
            </span>
          </div>
        ))}
        <footer>
          <AppIcon name="shield" />
          Inspected locally · nothing uploaded
        </footer>
      </div>
    </div>
  );
}

function ReferenceFilePreview({
  tool,
  files,
  previewUrl,
  quality,
  audioBitrate,
  trimSeconds,
  speed,
  volume,
}: {
  tool: ToolDefinition;
  category: ToolCategory;
  files: File[];
  previewUrl: string;
  quality: number;
  audioBitrate: number;
  width: number;
  trimSeconds: number;
  speed: number;
  volume: number;
}) {
  if (tool.category === "audio")
    return (
      <AudioReferencePreview
        tool={tool}
        files={files}
        previewUrl={previewUrl}
        bitrate={audioBitrate}
        trimSeconds={trimSeconds}
        speed={speed}
        volume={volume}
      />
    );
  if (tool.category === "image")
    return (
      <ImageReferencePreview
        tool={tool}
        files={files}
        previewUrl={previewUrl}
        quality={quality}
      />
    );
  if (tool.category === "video")
    return (
      <VideoReferencePreview
        tool={tool}
        previewUrl={previewUrl}
        trimSeconds={trimSeconds}
        speed={speed}
      />
    );
  if (tool.category === "pdf")
    return <PdfReferencePreview tool={tool} files={files} />;
  if (tool.category === "archive")
    return <ArchiveReferencePreview tool={tool} files={files} />;
  return <DocumentReferencePreview tool={tool} files={files} />;
}

function ArchiveResultPreview({
  tool,
  result,
}: {
  tool: ToolDefinition;
  result: ProcessResult;
}) {
  const data = result.data || {};
  const items = result.items || [];
  if (tool.operation === "zip-create") {
    const level = Number(data.compressionLevel ?? 6);
    const inputSize = Number(data.totalInputSize ?? 0);
    const outputSize = Number(data.outputSize ?? result.blob?.size ?? 0);
    return (
      <div className="archive-result-workbench archive-created-result">
        <header>
          <span><AppIcon name="archive" size={38} /><small>Package complete</small><strong>{result.fileName}</strong></span>
          <em>ZIP · L{level}</em>
        </header>
        <div className="archive-result-metrics">
          <span><AppIcon name="files" /><small>Source queue</small><strong>{items.length} files</strong></span>
          <span><AppIcon name="database" /><small>Input</small><strong>{formatBytes(inputSize)}</strong></span>
          <span><AppIcon name="minimize-square-3-bold-duotone" /><small>Archive</small><strong>{formatBytes(outputSize)}</strong></span>
        </div>
        <div className="archive-manifest-result">
          <AppIcon name="bill-list-bold-duotone" />
          <span><strong>{data.manifestIncluded === false ? "Manifest omitted" : "Manifest included"}</strong><small>{data.preserveFolders === false ? "Flat archive paths" : "Relative folder paths preserved"}</small></span>
          <AppIcon name={data.manifestIncluded === false ? "close" : "check"} />
        </div>
        <div className="archive-result-file-list">
          {items.slice(0, 8).map((item, index) => <span key={`${item.name}-${index}`}><i>{index + 1}</i><AppIcon name="file" /><b>{item.name}</b><small>{formatBytes(item.size)}</small></span>)}
        </div>
      </div>
    );
  }
  if (tool.operation === "zip-extract") {
    const warnings = Array.isArray(data.suspiciousPaths)
      ? (data.suspiciousPaths as string[])
      : [];
    return (
      <div className="archive-result-workbench archive-extracted-result">
        <header>
          <span><AppIcon name="download" size={38} /><small>Extraction package</small><strong>{items.length} selected files</strong></span>
          <em>Safe output</em>
        </header>
        <div className="archive-extraction-summary">
          <span className="archive-result-shield"><AppIcon name="shield" size={46} /></span>
          <span><small>Path safety</small><strong>{warnings.length ? `${warnings.length} unsafe entries excluded` : "All selected paths are safe"}</strong><p>{String(data.pattern || "*")} · {result.blob ? formatBytes(result.blob.size) : "ready"}</p></span>
        </div>
        <div className="archive-result-file-list selectable">
          {items.slice(0, 10).map((item, index) => <span key={`${item.name}-${index}`}><AppIcon name="check" /><AppIcon name="file" /><b>{item.name}</b><small>{formatBytes(item.size)}</small></span>)}
        </div>
      </div>
    );
  }
  const entries = Array.isArray(data.entries)
    ? (data.entries as Array<{ name: string; size: number; directory: boolean; type: string; suspicious: boolean }>)
    : [];
  const types =
    data.types && typeof data.types === "object"
      ? (data.types as Record<string, { count: number; size: number }>)
      : {};
  const warnings = Array.isArray(data.suspiciousPaths)
    ? (data.suspiciousPaths as string[])
    : [];
  return (
    <div className="archive-result-workbench archive-inspected-result">
      <header>
        <span><AppIcon name="search" size={38} /><small>Read-only inventory</small><strong>{Number(data.totalFiles || items.length)} files · {Number(data.totalFolders || 0)} folders</strong></span>
        <em>JSON ready</em>
      </header>
      <div className="archive-inspection-result-grid">
        <section className="archive-result-tree">
          <div className="archive-panel-title"><span>Archive tree</span><b>{formatBytes(Number(data.unpackedSize || 0))} unpacked</b></div>
          {entries.slice(0, 9).map((entry, index) => <article className={entry.suspicious ? "suspicious" : ""} key={`${entry.name}-${index}`}><i style={{ marginLeft: `${Math.min(3, entry.name.split("/").length - 1) * 12}px` }} /><AppIcon name={entry.directory ? "files" : "file"} /><span><strong>{entry.name}</strong><small>{entry.directory ? "Folder" : `${String(entry.type || "file").toUpperCase()} · ${formatBytes(entry.size)}`}</small></span>{entry.suspicious ? <AppIcon name="warning" /> : null}</article>)}
        </section>
        <aside className="archive-result-analysis">
          <div className="archive-result-type-ring"><span><strong>{Object.keys(types).length}</strong><small>types</small></span></div>
          <div className="archive-result-type-bars">
            {Object.entries(types).slice(0, 5).map(([type, summary]) => <span key={type}><b>{type.toUpperCase()}</b><i style={{ width: `${Math.max(12, (summary.count / Math.max(1, items.length)) * 100)}%` }} /><em>{summary.count}</em></span>)}
          </div>
          <div className={warnings.length ? "archive-result-warning" : "archive-result-safe"}><AppIcon name={warnings.length ? "warning" : "shield"} /><span><strong>{warnings.length ? `${warnings.length} suspicious path${warnings.length === 1 ? "" : "s"}` : "No suspicious paths"}</strong><small>{warnings.length ? "Review before extraction" : "Safety scan passed"}</small></span></div>
        </aside>
      </div>
    </div>
  );
}

function FileResultPreview({
  tool,
  result,
}: {
  tool: ToolDefinition;
  result: ProcessResult;
}) {
  const generatedUrl = useMemo(
    () =>
      result.previewUrl ||
      (result.blob ? URL.createObjectURL(result.blob) : ""),
    [result.blob, result.previewUrl],
  );
  useEffect(
    () => () => {
      if (generatedUrl && !result.previewUrl) URL.revokeObjectURL(generatedUrl);
    },
    [generatedUrl, result.previewUrl],
  );
  const mimeType = result.blob?.type ?? "";

  if (tool.category === "archive")
    return <ArchiveResultPreview tool={tool} result={result} />;

  if (mimeType.startsWith("image/") && generatedUrl)
    return (
      <div className="media-result-canvas">
        <img
          className="result-image"
          src={generatedUrl}
          alt="Processed result preview"
        />
        <span>
          <AppIcon name="check" />
          Output rendered successfully
        </span>
      </div>
    );
  if (mimeType.includes("json") && result.text)
    return (
      <div className="metadata-result-json">
        <header>
          <AppIcon name="fileCheck" />
          <span>
            <small>Export report</small>
            <strong>{result.fileName}</strong>
          </span>
        </header>
        <pre>{result.text}</pre>
      </div>
    );
  if (
    (tool.category === "audio" || mimeType.startsWith("audio/")) &&
    generatedUrl
  )
    return (
      <div className="audio-result-studio">
        <div className="audio-wave-panel compressed">
          <span>
            {tool.operation === "media-to-audio"
              ? "Extracted track"
              : "Compressed output"}
          </span>
          <b>Ready</b>
          <Waveform compact />
          <div className="wave-time-axis">
            <i>00:00</i>
            <i>00:30</i>
            <i>01:00</i>
            <i>01:30</i>
            <i>02:00</i>
            <i>02:30</i>
            <i>03:00</i>
            <i>03:30</i>
            <i>04:00</i>
          </div>
        </div>
        <StudioAudioPlayer src={generatedUrl} />
        <div className="result-format-strip">
          <span>
            <AppIcon name="music-notes-bold-duotone" />
            <small>Format</small>
            <strong>PCM WAV audio</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Privacy</small>
            <strong>Processed locally</strong>
          </span>
          <span>
            <AppIcon name="download" />
            <small>Next step</small>
            <strong>Download below</strong>
          </span>
        </div>
      </div>
    );
  if (tool.category === "video" && generatedUrl)
    return (
      <div className="video-result-studio">
        <video src={generatedUrl} controls playsInline />
        <div className="result-format-strip">
          <span>
            <AppIcon name="video-frame-play-horizontal-bold-duotone" />
            <small>Preview</small>
            <strong>Finished video</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Privacy</small>
            <strong>Processed locally</strong>
          </span>
        </div>
      </div>
    );
  if (result.items?.length)
    return (
      <div className="archive-result-studio">
        <div className="archive-result-heading">
          <AppIcon name="archive-bold-duotone" size={38} />
          <span>
            <small>Archive prepared</small>
            <strong>{result.items.length} files ready</strong>
          </span>
        </div>
        <div className="result-items">
          {result.items.slice(0, 10).map((item) => (
            <span key={item.name}>
              <AppIcon name="file" />
              <b>{item.name}</b>
              <small>{formatBytes(item.size)}</small>
            </span>
          ))}
        </div>
      </div>
    );
  if (["pdf", "document"].includes(tool.category))
    return (
      <div className="document-result-studio">
        <div className="document-result-sheet" aria-label="Finished document result">
          <span className="document-result-mark">
            <AppIcon
              name={
                tool.category === "pdf"
                  ? "document-text-bold-duotone"
                  : "documents-bold-duotone"
              }
              size={44}
            />
          </span>
          <span className="document-result-copy">
            <small>Finished document</small>
            <strong>{result.fileName || `${tool.slug}-result`}</strong>
            <em>Ready to download below</em>
          </span>
        </div>
        <div className="result-format-strip">
          <span>
            <AppIcon name="fileCheck" />
            <small>Status</small>
            <strong>Ready to save</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Privacy</small>
            <strong>Processed locally</strong>
          </span>
        </div>
      </div>
    );
  if (result.text)
    return <pre className="result-text-preview">{result.text}</pre>;
  return (
    <div className="finished-result-art">
      <AppIcon name={getToolIcon(tool)} size={68} />
      <i>
        <AppIcon name="check" size={22} />
      </i>
    </div>
  );
}

function ToolQuickStats({
  tool,
  state,
  files,
  totalFileBytes,
  acceptedFormats,
}: {
  tool: ToolDefinition;
  state: WorkspaceState;
  files: File[];
  totalFileBytes: number;
  acceptedFormats: string[];
}) {
  const inputValue =
    tool.mode === "file"
      ? files.length
        ? `${files.length} ${files.length === 1 ? "file" : "files"} · ${formatBytes(totalFileBytes)}`
        : acceptedFormats.slice(0, 3).join(" · ")
      : tool.mode === "url"
        ? "Public URL"
        : tool.mode === "text"
          ? "Text or code"
          : "Guided details";
  const statusValue =
    state === "result"
      ? "Result ready"
      : state === "processing"
        ? "Working now"
        : state === "ready"
          ? "Ready to run"
          : "Waiting for input";
  const outputValue =
    tool.mode === "file" ? "Preview + download" : "Preview + copy";
  return (
    <section className="tool-quick-stats" aria-label="Tool workspace summary">
      <article>
        <span>
          <AppIcon name="file" />
        </span>
        <div>
          <small>Input</small>
          <strong>{inputValue}</strong>
        </div>
      </article>
      <article>
        <span>
          <AppIcon name="magic" />
        </span>
        <div>
          <small>Status</small>
          <strong>{statusValue}</strong>
        </div>
      </article>
      <article>
        <span>
          <AppIcon name="shield" />
        </span>
        <div>
          <small>Processing</small>
          <strong>Private by design</strong>
        </div>
      </article>
      <article>
        <span>
          <AppIcon name="download" />
        </span>
        <div>
          <small>Output</small>
          <strong>{outputValue}</strong>
        </div>
      </article>
    </section>
  );
}

function WorkflowProgress({
  activeStep,
  structured,
}: {
  activeStep: number;
  structured: boolean;
}) {
  const steps = [
    {
      icon: structured ? "settings" : "upload",
      title: structured ? "Add details" : "Add file",
      text: structured ? "Enter your input" : "Choose from device",
    },
    { icon: "magic", title: "Process", text: "Apply the tool" },
    { icon: "fileCheck", title: "Use result", text: "Preview and save" },
  ];
  return (
    <div className="workflow-progress" aria-label={`Step ${activeStep} of 3`}>
      {steps.map((step, index) => {
        const number = index + 1;
        const status =
          number < activeStep
            ? "complete"
            : number === activeStep
              ? "active"
              : "upcoming";
        return (
          <div className={`workflow-step ${status}`} key={step.title}>
            <span className="workflow-step-icon">
              {number < activeStep ? (
                <AppIcon name="check" size={19} />
              ) : (
                <AppIcon name={step.icon} size={19} />
              )}
            </span>
            <span>
              <strong>
                {number}. {step.title}
              </strong>
              <small>{step.text}</small>
            </span>
            {index < steps.length - 1 ? (
              <i>
                <b />
              </i>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/* Which textarea fields can be filled from a file, and what to call them. */
const importableFields: Record<string, { label: string; hint: string }> = {
  resumeText: { label: "Upload your resume", hint: "PDF, DOCX or TXT" },
  jobDescription: { label: "Upload the job ad", hint: "PDF, DOCX or TXT" },
};

function DocumentImport({
  fields,
  onImport,
}: {
  fields: ToolField[];
  onImport: (field: string, file: File) => Promise<{ words: number }>;
}) {
  const targets = fields.filter((field) => importableFields[field.name]);
  const [busyField, setBusyField] = useState("");
  const [status, setStatus] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);

  if (!targets.length) return null;

  const handleFile = async (field: string, file: File | undefined) => {
    if (!file) return;
    setBusyField(field);
    setStatus(null);
    try {
      const { words } = await onImport(field, file);
      setStatus(
        words
          ? { tone: "ok", text: `Read ${words.toLocaleString()} words from ${file.name}. Checking now…` }
          : {
              tone: "warn",
              text: `${file.name} has no text layer, so there is nothing to read. Scanned or photographed pages need OCR first — or paste the text below.`,
            },
      );
    } catch (caught) {
      setStatus({
        tone: "warn",
        text: caught instanceof Error ? caught.message : "That file could not be read.",
      });
    } finally {
      setBusyField("");
    }
  };

  return (
    <div className="document-import">
      <div className="document-import-row">
        {targets.map((field) => {
          const meta = importableFields[field.name];
          return (
            <label className="document-import-drop" key={field.name}>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv"
                onChange={(event) => {
                  void handleFile(field.name, event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <span className="document-import-icon">
                <AppIcon name={busyField === field.name ? "restart" : "upload"} size={20} />
              </span>
              <span className="document-import-text">
                <b>{busyField === field.name ? "Reading file…" : meta.label}</b>
                <small>{meta.hint}</small>
              </span>
            </label>
          );
        })}
      </div>
      {status ? (
        <p className={`document-import-status ${status.tone}`} role="status">
          <AppIcon name={status.tone === "ok" ? "check" : "warning"} size={15} />
          {status.text}
        </p>
      ) : (
        <p className="document-import-hint">
          Upload a file and the check runs on its own — or type into the fields below instead.
        </p>
      )}
    </div>
  );
}

function GenericFields({
  fields,
  values,
  updateValue,
}: {
  fields: ToolField[];
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  return (
    <div className="dynamic-fields">
      {fields.map((field) => {
        const value = values[field.name] ?? field.defaultValue ?? "";
        if (field.type === "textarea")
          return (
            <label className="large-field field-wide" key={field.name}>
              <span>{field.label}</span>
              <textarea
                value={String(value)}
                placeholder={field.placeholder}
                onChange={(event) =>
                  updateValue(field.name, event.target.value)
                }
              />
            </label>
          );
        if (field.type === "select")
          return (
            <label className="large-field" key={field.name}>
              <span>{field.label}</span>
              <ToolSelect
                value={String(value)}
                options={field.options ?? []}
                onChange={(nextValue) => updateValue(field.name, nextValue)}
              />
            </label>
          );
        if (field.type === "range")
          return (
            <label className="large-field field-wide" key={field.name}>
              <span>
                {field.label}: {String(value)}
              </span>
              <input
                type="range"
                value={Number(value)}
                min={field.min}
                max={field.max}
                step={field.step}
                onChange={(event) =>
                  updateValue(field.name, Number(event.target.value))
                }
              />
            </label>
          );
        const numeric = field.type === "number";
        return (
          <label className="large-field" key={field.name}>
            <span>{field.label}</span>
            <input
              type={field.type}
              value={numeric ? Number(value) : String(value)}
              placeholder={field.placeholder}
              min={field.min}
              max={field.max}
              step={field.step}
              onChange={(event) =>
                updateValue(
                  field.name,
                  numeric ? Number(event.target.value) : event.target.value,
                )
              }
            />
          </label>
        );
      })}
    </div>
  );
}

/** A predictable dropdown that stays inside the workspace panel. Native selects
 * render their menus outside of our component and are impossible to make
 * consistent across the browsers our tools support. */
function ToolSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: NonNullable<ToolField["options"]>;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const items = options.map((option) =>
    typeof option === "string"
      ? { label: titleLabel(option), value: option }
      : option,
  );
  const active = items.find((item) => item.value === value) ?? items[0];
  return (
    <div className="tool-select" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button
        type="button"
        className="tool-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{active?.label ?? "Choose an option"}</span>
        <AppIcon name="arrowDown" size={16} />
      </button>
      {open ? (
        <div className="tool-select-menu" role="listbox" aria-label="Select an option">
          {items.map((item) => (
            <button
              type="button"
              role="option"
              aria-selected={item.value === value}
              className={item.value === value ? "selected" : undefined}
              key={item.value}
              onClick={() => {
                onChange(item.value);
                setOpen(false);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function titleLabel(value: string) {
  return value
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function urlFieldLabel(operation: string) {
  if (["youtube-thumbnail", "youtube-video-preview"].includes(operation))
    return "YouTube video, Short, or live URL";
  if (operation === "youtube-download")
    return "Public YouTube video, Short, or live URL";
  if (operation === "instagram-download")
    return "Public Instagram post or reel URL";
  if (operation === "tiktok-download") return "Public TikTok video URL";
  if (operation === "facebook-download")
    return "Public Facebook video or post URL";
  if (operation === "x-download") return "Public X video post URL";
  if (operation === "vimeo-download") return "Public Vimeo video URL";
  if (operation === "direct-media-download")
    return "Direct HTTPS media file URL";
  if (operation === "stream-download")
    return "Direct HTTPS video or HLS playlist URL";
  return "Webpage URL";
}

function MediaSourceOptions({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  if (operation === "instagram-download")
    return (
      <div className="platform-source-options instagram-source-options">
        <span>Preview format</span>
        <div>
          {[
            ["reel", "smartphone-2-bold-duotone", "Reel", "9:16"],
            ["post", "gallery-wide-bold-duotone", "Post", "4:5"],
          ].map(([value, icon, label, ratio]) => (
            <button
              type="button"
              key={value}
              className={values.instagramFrame === value ? "selected" : ""}
              aria-pressed={values.instagramFrame === value}
              onClick={() => updateValue("instagramFrame", value)}
            >
              <AppIcon name={icon} />
              <strong>{label}</strong>
              <small>{ratio} canvas</small>
            </button>
          ))}
        </div>
      </div>
    );
  if (operation === "tiktok-download")
    return (
      <div className="platform-source-options tiktok-source-options">
        <span>Inspection view</span>
        <div>
          {[
            ["phone", "smartphone-2-bold-duotone", "Phone", "Vertical source"],
            ["details", "bill-list-bold-duotone", "Details", "URL + status"],
          ].map(([value, icon, label, help]) => (
            <button
              type="button"
              key={value}
              className={values.tiktokView === value ? "selected" : ""}
              aria-pressed={values.tiktokView === value}
              onClick={() => updateValue("tiktokView", value)}
            >
              <AppIcon name={icon} />
              <strong>{label}</strong>
              <small>{help}</small>
            </button>
          ))}
        </div>
      </div>
    );
  if (operation === "facebook-download")
    return (
      <div className="facebook-privacy-check">
        <AppIcon name="global" />
        <span>
          <strong>Public-post validation</strong>
          <small>
            Friends-only, group-only, deleted, or login-gated videos cannot be
            inspected here.
          </small>
        </span>
        <em>Public only</em>
      </div>
    );
  if (operation === "x-download")
    return (
      <label className="source-toggle-card">
        <input
          type="checkbox"
          checked={values.xCleanTracking !== false}
          onChange={(event) =>
            updateValue("xCleanTracking", event.target.checked)
          }
        />
        <AppIcon name="slider" />
        <span>
          <strong>Remove tracking parameters</strong>
          <small>Keep only the canonical public post URL.</small>
        </span>
      </label>
    );
  if (operation === "vimeo-download")
    return (
      <div className="vimeo-owner-check">
        <span>
          <AppIcon name="userCheck" />
          <small>Owner setting</small>
          <strong>Download permission</strong>
        </span>
        <i />
        <span>
          <AppIcon name="download" />
          <small>Available only if</small>
          <strong>Creator enables it</strong>
        </span>
      </div>
    );
  if (operation === "direct-media-download")
    return (
      <div className="direct-header-options">
        <span>Remote checks</span>
        <div>
          {[
            ["mime", "file", "MIME"],
            ["size", "database", "Size"],
            ["name", "text-field-focus-bold-duotone", "Filename"],
            ["network", "shield", "Network"],
          ].map(([value, icon, label]) => (
            <span key={value}>
              <AppIcon name={icon} />
              <strong>{label}</strong>
              <AppIcon name="check" />
            </span>
          ))}
        </div>
        <small>
          HTTPS only · redirects and private-network targets are blocked.
        </small>
      </div>
    );
  if (operation === "stream-download")
    return (
      <fieldset className="stream-inspection-options">
        <legend>Manifest inspection</legend>
        {[
          ["inspectRenditions", "window", "Video renditions"],
          ["inspectAudio", "music-notes-bold-duotone", "Audio groups"],
          ["inspectSubtitles", "documents-bold-duotone", "Subtitle tracks"],
        ].map(([name, icon, label]) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={values[name] !== false}
              onChange={(event) => updateValue(name, event.target.checked)}
            />
            <AppIcon name={icon} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
    );
  return null;
}

function DocumentStructuredOptions({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  if (operation === "word-counter")
    return (
      <div className="document-structured-options counter-options">
        <label className="large-field">
          <span>
            Reading speed: {Number(values.counterReadingSpeed || 225)} wpm
          </span>
          <input
            type="range"
            min="120"
            max="350"
            step="5"
            value={Number(values.counterReadingSpeed || 225)}
            onChange={(event) =>
              updateValue("counterReadingSpeed", Number(event.target.value))
            }
          />
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.counterExcludeNumbers)}
            onChange={(event) =>
              updateValue("counterExcludeNumbers", event.target.checked)
            }
          />
          <span>Exclude standalone numbers from word count</span>
        </label>
      </div>
    );
  if (operation === "csv-to-json")
    return (
      <div className="document-structured-options mapping-options">
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.inferTypes !== false}
            onChange={(event) =>
              updateValue("inferTypes", event.target.checked)
            }
          />
          <span>Infer numbers, booleans, and null values</span>
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.nestKeys)}
            onChange={(event) => updateValue("nestKeys", event.target.checked)}
          />
          <span>Turn dotted headers into nested objects</span>
        </label>
      </div>
    );
  if (operation === "json-to-csv")
    return (
      <div className="document-structured-options mapping-options">
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.flattenJson !== false}
            onChange={(event) =>
              updateValue("flattenJson", event.target.checked)
            }
          />
          <span>Flatten nested objects using dotted column names</span>
        </label>
        <label className="large-field">
          <span>Output delimiter</span>
          <select
            value={String(values.jsonDelimiter || ",")}
            onChange={(event) =>
              updateValue("jsonDelimiter", event.target.value)
            }
          >
            <option value=",">Comma</option>
            <option value=";">Semicolon</option>
            <option value="\t">Tab</option>
          </select>
        </label>
      </div>
    );
  if (operation === "markdown-to-html")
    return (
      <div className="document-structured-options markdown-options">
        <div className="field-row">
          <label className="large-field">
            <span>Preview theme</span>
            <select
              value={String(values.markdownTheme || "clean")}
              onChange={(event) =>
                updateValue("markdownTheme", event.target.value)
              }
            >
              <option value="clean">Clean</option>
              <option value="editorial">Editorial</option>
              <option value="dark">Dark code</option>
            </select>
          </label>
          <label className="large-field">
            <span>Output</span>
            <select
              value={
                values.markdownFullDocument === false ? "fragment" : "document"
              }
              onChange={(event) =>
                updateValue(
                  "markdownFullDocument",
                  event.target.value === "document",
                )
              }
            >
              <option value="document">Complete HTML document</option>
              <option value="fragment">HTML fragment</option>
            </select>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.markdownSanitize !== false}
            onChange={(event) =>
              updateValue("markdownSanitize", event.target.checked)
            }
          />
          <span>Escape raw HTML for a safe result</span>
        </label>
      </div>
    );
  if (operation === "html-to-text")
    return (
      <div className="document-structured-options html-text-options">
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.preserveLinks !== false}
            onChange={(event) =>
              updateValue("preserveLinks", event.target.checked)
            }
          />
          <span>Keep link destinations in parentheses</span>
        </label>
        <label className="large-field">
          <span>Block spacing</span>
          <select
            value={String(values.blockSpacing || "balanced")}
            onChange={(event) =>
              updateValue("blockSpacing", event.target.value)
            }
          >
            <option value="balanced">Balanced paragraphs</option>
            <option value="compact">Compact lines</option>
            <option value="roomy">Roomy sections</option>
          </select>
        </label>
      </div>
    );
  if (operation === "text-to-doc")
    return (
      <div className="document-structured-options text-word-options">
        <label className="large-field">
          <span>Document title</span>
          <input
            value={String(values.documentTitle || "")}
            onChange={(event) =>
              updateValue("documentTitle", event.target.value)
            }
          />
        </label>
        <div className="field-row">
          <label className="large-field">
            <span>Heading treatment</span>
            <select
              value={String(values.wordHeadingStyle || "modern")}
              onChange={(event) =>
                updateValue("wordHeadingStyle", event.target.value)
              }
            >
              <option value="modern">Modern accent</option>
              <option value="classic">Classic ink</option>
            </select>
          </label>
          <label className="large-field">
            <span>Paper size</span>
            <select
              value={String(values.wordPageSize || "A4")}
              onChange={(event) =>
                updateValue("wordPageSize", event.target.value)
              }
            >
              <option value="A4">A4</option>
              <option value="Letter">US Letter</option>
            </select>
          </label>
        </div>
      </div>
    );
  if (operation === "sort-csv")
    return (
      <div className="document-structured-options csv-sort-options">
        <div className="field-row">
          <label className="large-field">
            <span>Sort direction</span>
            <select
              value={String(values.sortDirection || "ascending")}
              onChange={(event) =>
                updateValue("sortDirection", event.target.value)
              }
            >
              <option value="ascending">Ascending</option>
              <option value="descending">Descending</option>
            </select>
          </label>
          <label className="large-field">
            <span>Comparison</span>
            <select
              value={String(values.sortMode || "natural")}
              onChange={(event) => updateValue("sortMode", event.target.value)}
            >
              <option value="natural">Natural</option>
              <option value="text">Text</option>
              <option value="numeric">Numeric</option>
            </select>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.sortDedupe)}
            onChange={(event) =>
              updateValue("sortDedupe", event.target.checked)
            }
          />
          <span>Remove duplicate rows after sorting</span>
        </label>
      </div>
    );
  if (operation === "remove-empty-rows")
    return (
      <div className="document-structured-options empty-row-options">
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.removeWhitespaceOnly !== false}
            onChange={(event) =>
              updateValue("removeWhitespaceOnly", event.target.checked)
            }
          />
          <span>Treat whitespace-only rows as empty</span>
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.trimCells)}
            onChange={(event) => updateValue("trimCells", event.target.checked)}
          />
          <span>Trim surrounding whitespace in kept cells</span>
        </label>
      </div>
    );
  if (operation === "word-frequency")
    return (
      <div className="document-structured-options frequency-options">
        <label className="large-field">
          <span>Phrase size</span>
          <select
            value={Number(values.frequencyNgram || 1)}
            onChange={(event) =>
              updateValue("frequencyNgram", Number(event.target.value))
            }
          >
            <option value="1">Single words</option>
            <option value="2">Two-word phrases</option>
            <option value="3">Three-word phrases</option>
          </select>
        </label>
        <label className="large-field">
          <span>Stopwords · comma separated</span>
          <input
            value={String(values.frequencyStopwords || "")}
            onChange={(event) =>
              updateValue("frequencyStopwords", event.target.value)
            }
          />
        </label>
      </div>
    );
  return null;
}

function DeveloperStructuredOptions({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  if (operation === "json-format")
    return (
      <div className="developer-structured-options json-options">
        <div className="field-row">
          <label className="large-field">
            <span>Editor view</span>
            <select
              value={String(values.jsonView || "code")}
              onChange={(event) => updateValue("jsonView", event.target.value)}
            >
              <option value="code">Formatted code</option>
              <option value="tree">Collapsible tree</option>
            </select>
          </label>
          <label className="large-field">
            <span>Indentation</span>
            <select
              value={Number(values.jsonIndent || 2)}
              onChange={(event) =>
                updateValue("jsonIndent", Number(event.target.value))
              }
            >
              <option value="2">2 spaces</option>
              <option value="4">4 spaces</option>
              <option value="8">8 spaces</option>
            </select>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.jsonSortKeys)}
            onChange={(event) =>
              updateValue("jsonSortKeys", event.target.checked)
            }
          />
          <span>Sort object keys alphabetically</span>
        </label>
      </div>
    );
  if (operation === "base64")
    return (
      <div className="developer-structured-options base64-options">
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.base64UrlSafe)}
            onChange={(event) =>
              updateValue("base64UrlSafe", event.target.checked)
            }
          />
          <span>URL-safe alphabet (- and _)</span>
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.base64Padding !== false}
            onChange={(event) =>
              updateValue("base64Padding", event.target.checked)
            }
          />
          <span>Keep trailing padding characters</span>
        </label>
      </div>
    );
  if (operation === "url-encode")
    return (
      <div className="developer-structured-options url-options">
        <label className="large-field">
          <span>Encoding scope</span>
          <select
            value={String(values.urlEncodeMode || "component")}
            onChange={(event) =>
              updateValue("urlEncodeMode", event.target.value)
            }
          >
            <option value="component">Query value / component</option>
            <option value="full">Complete URL</option>
          </select>
        </label>
      </div>
    );
  if (operation === "qr")
    return (
      <div className="developer-structured-options qr-options">
        <div className="field-row">
          <label className="large-field">
            <span>Export size</span>
            <select
              value={Number(values.qrSize || 900)}
              onChange={(event) =>
                updateValue("qrSize", Number(event.target.value))
              }
            >
              <option value="512">512 px</option>
              <option value="900">900 px</option>
              <option value="1200">1200 px</option>
            </select>
          </label>
          <label className="large-field">
            <span>Error correction</span>
            <select
              value={String(values.qrCorrection || "M")}
              onChange={(event) =>
                updateValue("qrCorrection", event.target.value)
              }
            >
              <option value="L">Low (7%)</option>
              <option value="M">Medium (15%)</option>
              <option value="Q">Quartile (25%)</option>
              <option value="H">High (30%)</option>
            </select>
          </label>
        </div>
        <div className="qr-color-row">
          <label>
            <span>Foreground</span>
            <input
              type="color"
              value={String(values.qrDark || "#0b1735")}
              onChange={(event) => updateValue("qrDark", event.target.value)}
            />
          </label>
          <label>
            <span>Background</span>
            <input
              type="color"
              value={String(values.qrLight || "#ffffff")}
              onChange={(event) => updateValue("qrLight", event.target.value)}
            />
          </label>
          <label className="large-field">
            <span>Format</span>
            <select
              value={String(values.qrFormat || "png")}
              onChange={(event) => updateValue("qrFormat", event.target.value)}
            >
              <option value="png">PNG</option>
              <option value="svg">SVG</option>
            </select>
          </label>
        </div>
        <label className="large-field">
          <span>Quiet zone: {Number(values.qrMargin || 3)} modules</span>
          <input
            type="range"
            min="1"
            max="8"
            value={Number(values.qrMargin || 3)}
            onChange={(event) =>
              updateValue("qrMargin", Number(event.target.value))
            }
          />
        </label>
      </div>
    );
  if (["html-minify", "css-minify"].includes(operation))
    return (
      <div className="developer-structured-options minifier-options">
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.minifyRemoveComments !== false}
            onChange={(event) =>
              updateValue("minifyRemoveComments", event.target.checked)
            }
          />
          <span>Remove comments</span>
        </label>
        {operation === "html-minify" ? (
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={values.minifyCollapseWhitespace !== false}
              onChange={(event) =>
                updateValue("minifyCollapseWhitespace", event.target.checked)
              }
            />
            <span>Collapse whitespace between elements</span>
          </label>
        ) : (
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={values.cssRemoveLastSemicolon !== false}
              onChange={(event) =>
                updateValue("cssRemoveLastSemicolon", event.target.checked)
              }
            />
            <span>Remove final semicolon in each block</span>
          </label>
        )}
      </div>
    );
  if (operation === "color-convert")
    return (
      <div className="developer-structured-options color-converter-options">
        <div className="field-row">
          <label className="large-field">
            <span>Value set</span>
            <select
              value={String(values.colorModel || "all")}
              onChange={(event) =>
                updateValue("colorModel", event.target.value)
              }
            >
              <option value="all">All color models</option>
              <option value="rgb">RGB focused</option>
              <option value="hsl">HSL focused</option>
            </select>
          </label>
          <label className="contrast-color-field">
            <span>Contrast background</span>
            <input
              type="color"
              value={String(values.contrastBackground || "#ffffff")}
              onChange={(event) =>
                updateValue("contrastBackground", event.target.value)
              }
            />
          </label>
        </div>
      </div>
    );
  if (operation === "lorem")
    return (
      <div className="developer-structured-options lorem-options">
        <label className="large-field">
          <span>Content unit</span>
          <select
            value={String(values.loremMode || "paragraphs")}
            onChange={(event) => updateValue("loremMode", event.target.value)}
          >
            <option value="paragraphs">Paragraphs</option>
            <option value="sentences">Sentences</option>
            <option value="words">Words</option>
          </select>
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.loremHtml)}
            onChange={(event) => updateValue("loremHtml", event.target.checked)}
          />
          <span>Wrap output in semantic HTML</span>
        </label>
      </div>
    );
  if (operation === "csv-view")
    return (
      <div className="developer-structured-options csv-view-options">
        <div className="field-row">
          <label className="large-field">
            <span>Search rows</span>
            <input
              value={String(values.csvSearch || "")}
              placeholder="Filter table…"
              onChange={(event) => updateValue("csvSearch", event.target.value)}
            />
          </label>
          <label className="large-field">
            <span>Sort column</span>
            <input
              type="number"
              min="1"
              value={Number(values.csvSortColumn || 1)}
              onChange={(event) =>
                updateValue("csvSortColumn", Number(event.target.value))
              }
            />
          </label>
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Row limit</span>
            <select
              value={Number(values.csvRowLimit || 50)}
              onChange={(event) =>
                updateValue("csvRowLimit", Number(event.target.value))
              }
            >
              <option value="10">10 rows</option>
              <option value="25">25 rows</option>
              <option value="50">50 rows</option>
              <option value="100">100 rows</option>
            </select>
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={values.csvHeader !== false}
              onChange={(event) =>
                updateValue("csvHeader", event.target.checked)
              }
            />
            <span>First row is a header</span>
          </label>
        </div>
      </div>
    );
  if (operation === "dedupe-lines")
    return (
      <div className="developer-structured-options dedupe-options">
        {[
          ["dedupeCaseSensitive", "Case-sensitive matching"],
          ["dedupeTrim", "Trim lines before comparison"],
          ["dedupeRemoveEmpty", "Remove empty lines"],
        ].map(([name, label]) => (
          <label className="toggle-field" key={name}>
            <input
              type="checkbox"
              checked={
                name === "dedupeCaseSensitive"
                  ? Boolean(values[name])
                  : values[name] !== false
              }
              onChange={(event) => updateValue(name, event.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    );
  if (operation === "jwt-decode")
    return (
      <div className="developer-structured-options jwt-options">
        <div className="field-row">
          <label className="large-field">
            <span>Decoded view</span>
            <select
              value={String(values.jwtView || "panels")}
              onChange={(event) => updateValue("jwtView", event.target.value)}
            >
              <option value="panels">Header / payload panels</option>
              <option value="json">Combined JSON</option>
            </select>
          </label>
          <label className="large-field">
            <span>Timestamp display</span>
            <select
              value={String(values.jwtTimeMode || "local")}
              onChange={(event) =>
                updateValue("jwtTimeMode", event.target.value)
              }
            >
              <option value="local">Local time</option>
              <option value="utc">UTC</option>
            </select>
          </label>
        </div>
      </div>
    );
  if (operation === "sha256")
    return (
      <div className="developer-structured-options sha-options">
        <label className="large-field">
          <span>Compare checksum (optional)</span>
          <input
            value={String(values.hashCompare || "")}
            placeholder="Paste a known SHA-256 hash"
            onChange={(event) => updateValue("hashCompare", event.target.value)}
          />
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.hashUppercase)}
            onChange={(event) =>
              updateValue("hashUppercase", event.target.checked)
            }
          />
          <span>Use uppercase hexadecimal</span>
        </label>
      </div>
    );
  if (operation === "xml-format")
    return (
      <div className="developer-structured-options xml-options">
        <div className="field-row">
          <label className="large-field">
            <span>Indentation</span>
            <select
              value={String(values.xmlIndent || 2)}
              onChange={(event) => updateValue("xmlIndent", event.target.value)}
            >
              <option value="2">2 spaces</option>
              <option value="4">4 spaces</option>
              <option value="tab">Tab</option>
            </select>
          </label>
          <label className="large-field">
            <span>Path inspector</span>
            <input
              value={String(values.xmlPath || "")}
              placeholder="tools/tool/name"
              onChange={(event) => updateValue("xmlPath", event.target.value)}
            />
          </label>
        </div>
      </div>
    );
  if (operation === "sql-format")
    return (
      <div className="developer-structured-options sql-options">
        <div className="field-row developer-three-fields">
          <label className="large-field">
            <span>Dialect</span>
            <select
              value={String(values.sqlDialect || "standard")}
              onChange={(event) =>
                updateValue("sqlDialect", event.target.value)
              }
            >
              <option value="standard">Standard SQL</option>
              <option value="postgresql">PostgreSQL</option>
              <option value="mysql">MySQL</option>
              <option value="sqlite">SQLite</option>
            </select>
          </label>
          <label className="large-field">
            <span>Keywords</span>
            <select
              value={String(values.sqlKeywordCase || "upper")}
              onChange={(event) =>
                updateValue("sqlKeywordCase", event.target.value)
              }
            >
              <option value="upper">UPPERCASE</option>
              <option value="lower">lowercase</option>
            </select>
          </label>
          <label className="large-field">
            <span>Indent</span>
            <select
              value={Number(values.sqlIndent || 2)}
              onChange={(event) =>
                updateValue("sqlIndent", Number(event.target.value))
              }
            >
              <option value="2">2 spaces</option>
              <option value="4">4 spaces</option>
            </select>
          </label>
        </div>
      </div>
    );
  if (operation === "slug")
    return (
      <div className="developer-structured-options slug-options">
        <div className="field-row">
          <label className="large-field">
            <span>Separator</span>
            <select
              value={String(values.slugSeparator || "-")}
              onChange={(event) =>
                updateValue("slugSeparator", event.target.value)
              }
            >
              <option value="-">Hyphen (-)</option>
              <option value="_">Underscore (_)</option>
              <option value=".">Dot (.)</option>
            </select>
          </label>
          <label className="large-field">
            <span>Maximum length: {Number(values.slugMaxLength || 72)}</span>
            <input
              type="range"
              min="24"
              max="120"
              value={Number(values.slugMaxLength || 72)}
              onChange={(event) =>
                updateValue("slugMaxLength", Number(event.target.value))
              }
            />
          </label>
        </div>
        <label className="large-field">
          <span>Stopwords</span>
          <input
            value={String(values.slugStopwords || "")}
            onChange={(event) =>
              updateValue("slugStopwords", event.target.value)
            }
          />
        </label>
      </div>
    );
  if (operation === "uuid")
    return (
      <div className="developer-structured-options uuid-options">
        <div className="uuid-version-picker">
          {["v4", "v7"].map((version) => (
            <button
              type="button"
              key={version}
              className={values.uuidVersion === version ? "selected" : ""}
              onClick={() => updateValue("uuidVersion", version)}
            >
              <AppIcon
                name={version === "v7" ? "clock-circle-bold-duotone" : "shield"}
              />
              <strong>UUID {version.toUpperCase()}</strong>
              <small>{version === "v7" ? "Time ordered" : "Random"}</small>
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={Boolean(values.uuidUppercase)}
              onChange={(event) =>
                updateValue("uuidUppercase", event.target.checked)
              }
            />
            <span>Uppercase</span>
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={values.uuidHyphens !== false}
              onChange={(event) =>
                updateValue("uuidHyphens", event.target.checked)
              }
            />
            <span>Keep hyphens</span>
          </label>
        </div>
      </div>
    );
  if (operation === "timestamp")
    return (
      <div className="developer-structured-options timestamp-options">
        <div className="field-row">
          <label className="large-field">
            <span>Input unit</span>
            <select
              value={String(values.timestampUnit || "auto")}
              onChange={(event) =>
                updateValue("timestampUnit", event.target.value)
              }
            >
              <option value="auto">Auto detect</option>
              <option value="seconds">Seconds</option>
              <option value="milliseconds">Milliseconds</option>
            </select>
          </label>
          <label className="large-field">
            <span>Primary timezone</span>
            <select
              value={String(values.timestampZone || "local")}
              onChange={(event) =>
                updateValue("timestampZone", event.target.value)
              }
            >
              <option value="local">Local time</option>
              <option value="utc">UTC</option>
            </select>
          </label>
        </div>
      </div>
    );
  if (operation === "regex-test")
    return (
      <div className="developer-structured-options regex-options">
        <label className="large-field">
          <span>Replacement preview</span>
          <input
            value={String(values.replacement || "")}
            placeholder="[$&]"
            onChange={(event) => updateValue("replacement", event.target.value)}
          />
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.regexShowGroups !== false}
            onChange={(event) =>
              updateValue("regexShowGroups", event.target.checked)
            }
          />
          <span>Show capture groups for every match</span>
        </label>
      </div>
    );
  if (operation === "utm-builder")
    return (
      <div className="developer-structured-options utm-options">
        <div className="utm-preset-row">
          {["custom", "social", "email", "paid"].map((preset) => (
            <button
              type="button"
              key={preset}
              className={values.utmPreset === preset ? "selected" : ""}
              onClick={() => updateValue("utmPreset", preset)}
            >
              {preset}
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Campaign term</span>
            <input
              value={String(values.term || "")}
              placeholder="running+shoes"
              onChange={(event) => updateValue("term", event.target.value)}
            />
          </label>
          <label className="large-field">
            <span>Content variant</span>
            <input
              value={String(values.content || "")}
              placeholder="hero-button"
              onChange={(event) => updateValue("content", event.target.value)}
            />
          </label>
        </div>
      </div>
    );
  return null;
}

function TextStructuredOptions({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  if (operation === "case-convert")
    return (
      <div className="text-structured-options case-options">
        <div className="case-style-picker">
          {[
            ["title", "Title Case", "Aa"],
            ["sentence", "Sentence case", "A."],
            ["upper", "UPPER CASE", "AA"],
            ["lower", "lower case", "aa"],
          ].map(([value, label, glyph]) => (
            <button
              type="button"
              key={value}
              className={values.style === value ? "selected" : ""}
              onClick={() => updateValue("style", value)}
            >
              <b>{glyph}</b>
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Word separator</span>
            <select
              value={String(values.caseSeparator || "space")}
              onChange={(event) =>
                updateValue("caseSeparator", event.target.value)
              }
            >
              <option value="space">Regular spaces</option>
              <option value="hyphen">Hyphens</option>
              <option value="underscore">Underscores</option>
            </select>
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={values.preserveAcronyms !== false}
              onChange={(event) =>
                updateValue("preserveAcronyms", event.target.checked)
              }
            />
            <span>Preserve acronyms such as API</span>
          </label>
        </div>
      </div>
    );
  if (operation === "remove-line-breaks")
    return (
      <div className="text-structured-options line-break-options">
        <div className="field-row">
          <label className="large-field">
            <span>Join wrapped lines with</span>
            <select
              value={String(values.joinWith || "space")}
              onChange={(event) => updateValue("joinWith", event.target.value)}
            >
              <option value="space">A single space</option>
              <option value="nothing">No separator</option>
            </select>
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={values.preserveParagraphs !== false}
              onChange={(event) =>
                updateValue("preserveParagraphs", event.target.checked)
              }
            />
            <span>Preserve blank-line paragraphs</span>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.collapseWhitespace !== false}
            onChange={(event) =>
              updateValue("collapseWhitespace", event.target.checked)
            }
          />
          <span>Collapse repeated spaces and tabs</span>
        </label>
      </div>
    );
  if (operation === "sort-lines")
    return (
      <div className="text-structured-options line-sort-options">
        <div className="field-row text-three-fields">
          <label className="large-field">
            <span>Direction</span>
            <select
              value={String(values.textSortDirection || "ascending")}
              onChange={(event) =>
                updateValue("textSortDirection", event.target.value)
              }
            >
              <option value="ascending">Ascending</option>
              <option value="descending">Descending</option>
            </select>
          </label>
          <label className="large-field">
            <span>Comparison</span>
            <select
              value={String(values.textSortMode || "natural")}
              onChange={(event) =>
                updateValue("textSortMode", event.target.value)
              }
            >
              <option value="natural">Natural</option>
              <option value="text">Alphabetical</option>
              <option value="numeric">Numeric</option>
            </select>
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={Boolean(values.textSortDedupe)}
              onChange={(event) =>
                updateValue("textSortDedupe", event.target.checked)
              }
            />
            <span>Deduplicate</span>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.textSortCaseSensitive)}
            onChange={(event) =>
              updateValue("textSortCaseSensitive", event.target.checked)
            }
          />
          <span>Use case-sensitive ordering</span>
        </label>
      </div>
    );
  if (operation === "reverse-text")
    return (
      <div className="text-structured-options reverse-options">
        <div className="reverse-mode-picker">
          {[
            ["characters", "Characters", "↔"],
            ["words", "Words", "W"],
            ["lines", "Lines", "↕"],
          ].map(([value, label, glyph]) => (
            <button
              type="button"
              key={value}
              className={values.reverseMode === value ? "selected" : ""}
              onClick={() => updateValue("reverseMode", value)}
            >
              <b>{glyph}</b>
              <span>{label}</span>
            </button>
          ))}
        </div>
        {values.reverseMode !== "lines" ? (
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={Boolean(values.reverseEachLine)}
              onChange={(event) =>
                updateValue("reverseEachLine", event.target.checked)
              }
            />
            <span>Reverse each line independently</span>
          </label>
        ) : null}
      </div>
    );
  if (operation === "find-replace")
    return (
      <div className="text-structured-options find-options">
        <div className="find-rule-row">
          {[
            ["findRegex", "Regex"],
            ["findCaseSensitive", "Match case"],
            ["findWholeWord", "Whole word"],
          ].map(([name, label]) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={Boolean(values[name])}
                onChange={(event) => updateValue(name, event.target.checked)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
    );
  if (operation === "extract-emails")
    return (
      <div className="text-structured-options extractor-options">
        {[
          ["emailDedupe", "Remove duplicate addresses"],
          ["emailLowercase", "Normalize addresses to lowercase"],
          ["emailGroupDomains", "Group results by domain"],
        ].map(([name, label]) => (
          <label className="toggle-field" key={name}>
            <input
              type="checkbox"
              checked={values[name] !== false}
              onChange={(event) => updateValue(name, event.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    );
  if (operation === "extract-urls")
    return (
      <div className="text-structured-options extractor-options">
        {[
          ["urlDedupe", "Remove duplicate links"],
          ["urlNormalize", "Normalize hostnames and fragments"],
          ["urlRemoveTracking", "Remove UTM and click tracking"],
        ].map(([name, label]) => (
          <label className="toggle-field" key={name}>
            <input
              type="checkbox"
              checked={values[name] !== false}
              onChange={(event) => updateValue(name, event.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    );
  if (operation === "keyword-density")
    return (
      <div className="text-structured-options density-options">
        <div className="field-row">
          <label className="large-field">
            <span>Phrase length</span>
            <select
              value={Number(values.densityPhraseSize || 1)}
              onChange={(event) =>
                updateValue("densityPhraseSize", Number(event.target.value))
              }
            >
              <option value="1">Single words</option>
              <option value="2">Two-word phrases</option>
              <option value="3">Three-word phrases</option>
            </select>
          </label>
          <label className="large-field">
            <span>
              Minimum density: {Number(values.densityThreshold || 0)}%
            </span>
            <input
              type="range"
              min="0"
              max="10"
              step="0.5"
              value={Number(values.densityThreshold || 0)}
              onChange={(event) =>
                updateValue("densityThreshold", Number(event.target.value))
              }
            />
          </label>
        </div>
        <label className="large-field">
          <span>Additional stopwords</span>
          <input
            value={String(values.densityStopwords || "")}
            onChange={(event) =>
              updateValue("densityStopwords", event.target.value)
            }
          />
        </label>
      </div>
    );
  if (operation === "remove-emojis")
    return (
      <div className="text-structured-options emoji-options">
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.emojiPreserveSymbols !== false}
            onChange={(event) =>
              updateValue("emojiPreserveSymbols", event.target.checked)
            }
          />
          <span>Preserve math, currency, and technical symbols</span>
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.emojiCollapseSpaces !== false}
            onChange={(event) =>
              updateValue("emojiCollapseSpaces", event.target.checked)
            }
          />
          <span>Clean empty spaces left by removed emoji</span>
        </label>
      </div>
    );
  if (operation === "character-frequency")
    return (
      <div className="text-structured-options character-options">
        <div className="field-row text-three-fields">
          <label className="large-field">
            <span>Unicode category</span>
            <select
              value={String(values.characterCategory || "all")}
              onChange={(event) =>
                updateValue("characterCategory", event.target.value)
              }
            >
              <option value="all">All characters</option>
              <option value="letters">Letters</option>
              <option value="numbers">Numbers</option>
              <option value="symbols">Symbols</option>
            </select>
          </label>
          <label className="large-field">
            <span>Top results: {Number(values.characterTopCount || 24)}</span>
            <input
              type="range"
              min="5"
              max="60"
              value={Number(values.characterTopCount || 24)}
              onChange={(event) =>
                updateValue("characterTopCount", Number(event.target.value))
              }
            />
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={Boolean(values.characterCaseSensitive)}
              onChange={(event) =>
                updateValue("characterCaseSensitive", event.target.checked)
              }
            />
            <span>Match case</span>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.characterIgnoreWhitespace !== false}
            onChange={(event) =>
              updateValue("characterIgnoreWhitespace", event.target.checked)
            }
          />
          <span>Ignore spaces, tabs, and line breaks</span>
        </label>
      </div>
    );
  if (operation === "text-diff")
    return (
      <div className="text-structured-options diff-options">
        <div className="diff-view-picker">
          {[
            ["side-by-side", "Side by side"],
            ["unified", "Unified"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={values.diffView === value ? "selected" : ""}
              onClick={() => updateValue("diffView", value)}
            >
              <AppIcon
                name={
                  value === "unified" ? "document-text-bold-duotone" : "window"
                }
              />
              {label}
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Comparison unit</span>
            <select
              value={String(values.diffGranularity || "lines")}
              onChange={(event) =>
                updateValue("diffGranularity", event.target.value)
              }
            >
              <option value="lines">Lines</option>
              <option value="words">Words</option>
            </select>
          </label>
          <div className="diff-ignore-rules">
            {[
              ["diffIgnoreWhitespace", "Ignore whitespace"],
              ["diffIgnoreCase", "Ignore case"],
            ].map(([name, label]) => (
              <label className="toggle-field" key={name}>
                <input
                  type="checkbox"
                  checked={Boolean(values[name])}
                  onChange={(event) => updateValue(name, event.target.checked)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    );
  return null;
}

function calculatorUnitOptions(category: string) {
  if (category === "weight") return ["mg", "g", "kg", "oz", "lb"];
  if (category === "temperature") return ["c", "f", "k"];
  if (category === "volume") return ["ml", "l", "cup", "pt", "gal"];
  return ["mm", "cm", "m", "km", "in", "ft", "yd", "mi"];
}

function CalculatorStructuredOptions({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  if (operation === "age")
    return (
      <div className="calculator-structured-options age-options">
        <div className="calculator-mode-picker">
          {["life", "year", "month"].map((mode) => (
            <button
              type="button"
              key={mode}
              className={values.ageTimeline === mode ? "selected" : ""}
              onClick={() => updateValue("ageTimeline", mode)}
            >
              <AppIcon
                name={
                  mode === "life"
                    ? "calendar-bold-duotone"
                    : mode === "year"
                      ? "clock-circle-bold-duotone"
                      : "chart-square-bold-duotone"
                }
              />
              <span>{mode === "life" ? "Life timeline" : `${mode} view`}</span>
            </button>
          ))}
        </div>
        <label className="large-field">
          <span>Track milestone: {Number(values.ageMilestone || 10000).toLocaleString()} days</span>
          <input
            type="range"
            min="1000"
            max="30000"
            step="1000"
            value={Number(values.ageMilestone || 10000)}
            onChange={(event) =>
              updateValue("ageMilestone", Number(event.target.value))
            }
          />
        </label>
      </div>
    );
  if (operation === "percentage")
    return (
      <div className="calculator-structured-options percentage-options">
        <div className="calculator-mode-picker percentage-mode-picker">
          {[
            ["of", "% of value", "chart-square-bold-duotone"],
            ["change", "% change", "arrowRight"],
            ["reverse", "Reverse %", "restart"],
          ].map(([mode, label, icon]) => (
            <button
              type="button"
              key={mode}
              className={values.percentageMode === mode ? "selected" : ""}
              onClick={() => updateValue("percentageMode", mode)}
            >
              <AppIcon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        {values.percentageMode === "change" ? (
          <label className="large-field">
            <span>New value</span>
            <input
              type="number"
              value={Number(values.comparisonValue || 0)}
              onChange={(event) =>
                updateValue("comparisonValue", Number(event.target.value))
              }
            />
          </label>
        ) : null}
      </div>
    );
  if (operation === "unit")
    return (
      <div className="calculator-structured-options unit-options">
        <div className="calculator-mode-picker unit-category-picker">
          {[
            ["length", "Length", "slider"],
            ["weight", "Weight", "database"],
            ["temperature", "Temperature", "magic"],
            ["volume", "Volume", "files"],
          ].map(([category, label, icon]) => (
            <button
              type="button"
              key={category}
              className={values.unitCategory === category ? "selected" : ""}
              onClick={() => {
                const units = calculatorUnitOptions(category);
                updateValue("unitCategory", category);
                updateValue("from", units[0]);
                updateValue("to", units[1]);
              }}
            >
              <AppIcon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Precision: {Number(values.unitPrecision || 4)} decimals</span>
            <input
              type="range"
              min="0"
              max="10"
              value={Number(values.unitPrecision || 4)}
              onChange={(event) =>
                updateValue("unitPrecision", Number(event.target.value))
              }
            />
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={values.unitHistory !== false}
              onChange={(event) =>
                updateValue("unitHistory", event.target.checked)
              }
            />
            <span>Show local conversion history</span>
          </label>
        </div>
      </div>
    );
  if (operation === "password")
    return (
      <div className="calculator-structured-options password-options">
        <div className="password-character-grid">
          {[
            ["passwordUppercase", "A–Z"],
            ["passwordLowercase", "a–z"],
            ["passwordNumbers", "0–9"],
            ["passwordSymbols", "!@#"],
          ].map(([name, label]) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={values[name] !== false}
                onChange={(event) => updateValue(name, event.target.checked)}
              />
              <b>{label}</b>
            </label>
          ))}
        </div>
        <div className="field-row">
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={Boolean(values.passwordPronounceable)}
              onChange={(event) =>
                updateValue("passwordPronounceable", event.target.checked)
              }
            />
            <span>Pronounceable pattern</span>
          </label>
          <label className="toggle-field compact-toggle">
            <input
              type="checkbox"
              checked={values.passwordExcludeAmbiguous !== false}
              onChange={(event) =>
                updateValue("passwordExcludeAmbiguous", event.target.checked)
              }
            />
            <span>Exclude O, 0, l, 1</span>
          </label>
        </div>
      </div>
    );
  if (operation === "bmi")
    return (
      <div className="calculator-structured-options bmi-options">
        <div className="calculator-mode-picker">
          {["metric", "imperial"].map((unit) => (
            <button
              type="button"
              key={unit}
              className={values.bmiUnits === unit ? "selected" : ""}
              onClick={() => updateValue("bmiUnits", unit)}
            >
              <AppIcon name="slider" />
              <span>{unit === "metric" ? "kg · cm" : "lb · in"}</span>
            </button>
          ))}
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.bmiShowHealthyRange !== false}
            onChange={(event) =>
              updateValue("bmiShowHealthyRange", event.target.checked)
            }
          />
          <span>Show estimated healthy weight range</span>
        </label>
      </div>
    );
  if (operation === "loan")
    return (
      <div className="calculator-structured-options loan-options">
        <label className="large-field">
          <span>Optional extra monthly payment</span>
          <input
            type="number"
            min="0"
            step="10"
            value={Number(values.extraPayment || 0)}
            onChange={(event) =>
              updateValue("extraPayment", Number(event.target.value))
            }
          />
        </label>
        <div className="calculator-mode-picker">
          {["balance", "interest", "schedule"].map((view) => (
            <button
              type="button"
              key={view}
              className={values.loanView === view ? "selected" : ""}
              onClick={() => updateValue("loanView", view)}
            >
              <AppIcon name={view === "schedule" ? "calendar-bold-duotone" : "chart-square-bold-duotone"} />
              <span>{view}</span>
            </button>
          ))}
        </div>
      </div>
    );
  if (operation === "compound-interest")
    return (
      <div className="calculator-structured-options compound-options">
        <div className="field-row">
          <label className="large-field">
            <span>Contribution frequency</span>
            <select
              value={String(values.contributionFrequency || "monthly")}
              onChange={(event) =>
                updateValue("contributionFrequency", event.target.value)
              }
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
          <label className="large-field">
            <span>Compounding</span>
            <select
              value={Number(values.compoundingFrequency || 12)}
              onChange={(event) =>
                updateValue("compoundingFrequency", Number(event.target.value))
              }
            >
              <option value="12">Monthly</option>
              <option value="4">Quarterly</option>
              <option value="1">Annually</option>
            </select>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.contributionTiming === "beginning"}
            onChange={(event) =>
              updateValue(
                "contributionTiming",
                event.target.checked ? "beginning" : "end",
              )
            }
          />
          <span>Contribute at the beginning of each period</span>
        </label>
      </div>
    );
  if (operation === "tip")
    return (
      <div className="calculator-structured-options tip-options">
        <div className="tip-preset-row">
          {[10, 15, 18, 20, 25].map((percent) => (
            <button
              type="button"
              key={percent}
              className={Number(values.tipPercent) === percent ? "selected" : ""}
              onClick={() => updateValue("tipPercent", percent)}
            >
              {percent}%
            </button>
          ))}
        </div>
        <label className="large-field">
          <span>Rounding</span>
          <select
            value={String(values.tipRoundMode || "none")}
            onChange={(event) => updateValue("tipRoundMode", event.target.value)}
          >
            <option value="none">Exact total</option>
            <option value="up">Round each share up</option>
            <option value="nearest">Round each share to nearest whole</option>
          </select>
        </label>
      </div>
    );
  if (operation === "discount")
    return (
      <div className="calculator-structured-options discount-options">
        <div className="field-row">
          <label className="large-field">
            <span>Second discount (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={Number(values.secondDiscount || 0)}
              onChange={(event) =>
                updateValue("secondDiscount", Number(event.target.value))
              }
            />
          </label>
          <label className="large-field">
            <span>Sales tax (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={Number(values.salesTax || 0)}
              onChange={(event) =>
                updateValue("salesTax", Number(event.target.value))
              }
            />
          </label>
        </div>
      </div>
    );
  if (operation === "vat")
    return (
      <div className="calculator-structured-options vat-options">
        <div className="vat-rate-row">
          {[5, 10, 15, 20, 25].map((rate) => (
            <button
              type="button"
              key={rate}
              className={Number(values.rate) === rate ? "selected" : ""}
              onClick={() => updateValue("rate", rate)}
            >
              {rate}%
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Currency</span>
            <select
              value={String(values.vatCurrency || "USD")}
              onChange={(event) => updateValue("vatCurrency", event.target.value)}
            >
              {['USD', 'EUR', 'GBP', 'PKR', 'AED'].map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <label className="large-field">
            <span>Decimal places</span>
            <select
              value={Number(values.vatPrecision || 2)}
              onChange={(event) => updateValue("vatPrecision", Number(event.target.value))}
            >
              <option value="0">0</option>
              <option value="2">2</option>
              <option value="4">4</option>
            </select>
          </label>
        </div>
      </div>
    );
  if (operation === "fuel-cost")
    return (
      <div className="calculator-structured-options fuel-options">
        <div className="field-row">
          <label className="large-field">
            <span>Passengers</span>
            <input
              type="number"
              min="1"
              max="20"
              value={Number(values.passengers || 1)}
              onChange={(event) => updateValue("passengers", Number(event.target.value))}
            />
          </label>
          <label className="large-field">
            <span>Efficiency units</span>
            <select
              value={String(values.efficiencyUnit || "l100km")}
              onChange={(event) => updateValue("efficiencyUnit", event.target.value)}
            >
              <option value="l100km">L / 100 km</option>
              <option value="kmpl">km / L</option>
              <option value="mpg">US MPG</option>
            </select>
          </label>
        </div>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={Boolean(values.roundTrip)}
            onChange={(event) => updateValue("roundTrip", event.target.checked)}
          />
          <span>Calculate a round trip</span>
        </label>
      </div>
    );
  if (operation === "calories")
    return (
      <div className="calculator-structured-options calorie-options">
        <div className="calculator-mode-picker">
          {[
            ["lose", "Lose", "arrowRight"],
            ["maintain", "Maintain", "shield"],
            ["gain", "Gain", "chart-square-bold-duotone"],
          ].map(([goal, label, icon]) => (
            <button
              type="button"
              key={goal}
              className={values.calorieGoal === goal ? "selected" : ""}
              onClick={() => updateValue("calorieGoal", goal)}
            >
              <AppIcon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Protein: {Number(values.proteinPercent || 30)}%</span>
            <input
              type="range"
              min="15"
              max="45"
              value={Number(values.proteinPercent || 30)}
              onChange={(event) => updateValue("proteinPercent", Number(event.target.value))}
            />
          </label>
          <label className="large-field">
            <span>Fat: {Number(values.fatPercent || 30)}%</span>
            <input
              type="range"
              min="15"
              max="45"
              value={Number(values.fatPercent || 30)}
              onChange={(event) => updateValue("fatPercent", Number(event.target.value))}
            />
          </label>
        </div>
      </div>
    );
  if (operation === "pace")
    return (
      <div className="calculator-structured-options pace-options">
        <div className="distance-preset-row">
          {[
            [5, "5K"],
            [10, "10K"],
            [21.0975, "Half"],
            [42.195, "Marathon"],
          ].map(([distance, label]) => (
            <button
              type="button"
              key={label}
              className={Number(values.distance) === distance ? "selected" : ""}
              onClick={() => updateValue("distance", Number(distance))}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field">
            <span>Display unit</span>
            <select
              value={String(values.paceUnit || "km")}
              onChange={(event) => updateValue("paceUnit", event.target.value)}
            >
              <option value="km">Minutes per km</option>
              <option value="mi">Minutes per mile</option>
            </select>
          </label>
          <label className="large-field">
            <span>Lap distance (km)</span>
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={Number(values.lapDistance || 1)}
              onChange={(event) => updateValue("lapDistance", Number(event.target.value))}
            />
          </label>
        </div>
      </div>
    );
  if (operation === "sleep")
    return (
      <div className="calculator-structured-options sleep-options">
        <div className="calculator-mode-picker">
          {["wake", "bed"].map((mode) => (
            <button
              type="button"
              key={mode}
              className={values.sleepMode === mode ? "selected" : ""}
              onClick={() => updateValue("sleepMode", mode)}
            >
              <AppIcon name={mode === "wake" ? "clock-circle-bold-duotone" : "calendar-bold-duotone"} />
              <span>{mode === "wake" ? "Choose wake time" : "Choose bedtime"}</span>
            </button>
          ))}
        </div>
        {values.sleepMode === "bed" ? (
          <label className="large-field">
            <span>Bedtime</span>
            <input
              type="time"
              value={String(values.bedtime || "23:00")}
              onChange={(event) => updateValue("bedtime", event.target.value)}
            />
          </label>
        ) : null}
        <div className="field-row">
          <label className="large-field">
            <span>Sleep latency: {Number(values.sleepLatency || 15)} min</span>
            <input
              type="range"
              min="0"
              max="60"
              step="5"
              value={Number(values.sleepLatency || 15)}
              onChange={(event) => updateValue("sleepLatency", Number(event.target.value))}
            />
          </label>
          <label className="large-field">
            <span>Preferred cycles</span>
            <select
              value={Number(values.sleepCycles || 5)}
              onChange={(event) => updateValue("sleepCycles", Number(event.target.value))}
            >
              {[3, 4, 5, 6].map((cycles) => (
                <option key={cycles} value={cycles}>{cycles} cycles</option>
              ))}
            </select>
          </label>
        </div>
      </div>
    );
  if (operation === "time-duration")
    return (
      <div className="calculator-structured-options duration-options">
        <label className="large-field">
          <span>Break to subtract (minutes)</span>
          <input
            type="number"
            min="0"
            max="1440"
            value={Number(values.breakMinutes || 0)}
            onChange={(event) => updateValue("breakMinutes", Number(event.target.value))}
          />
        </label>
        <label className="toggle-field">
          <input
            type="checkbox"
            checked={values.allowOvernight !== false}
            onChange={(event) => updateValue("allowOvernight", event.target.checked)}
          />
          <span>Allow the end time to fall on the next day</span>
        </label>
      </div>
    );
  if (operation === "invoice-total")
    return (
      <div className="calculator-structured-options invoice-total-options">
        <div className="field-row">
          <label className="large-field">
            <span>Currency</span>
            <select
              value={String(values.invoiceCurrency || "USD")}
              onChange={(event) => updateValue("invoiceCurrency", event.target.value)}
            >
              {['USD', 'EUR', 'GBP', 'PKR', 'AED'].map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </label>
          <label className="large-field">
            <span>Shipping / fees</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={Number(values.shipping || 0)}
              onChange={(event) => updateValue("shipping", Number(event.target.value))}
            />
          </label>
        </div>
        <label className="large-field">
          <span>Calculation order</span>
          <select
            value={String(values.calculationOrder || "discount-first")}
            onChange={(event) => updateValue("calculationOrder", event.target.value)}
          >
            <option value="discount-first">Discount, then tax</option>
            <option value="tax-first">Tax, then discount</option>
          </select>
        </label>
      </div>
    );
  return null;
}

function SocialStructuredOptions({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  if (operation === "tweet-counter")
    return (
      <div className="social-structured-options x-counter-options">
        <div className="social-option-pills">
          {[
            ["xWeightedCount", "Weighted count"],
            ["xThreadSplit", "Split thread"],
            ["xThreadNumbering", "Number posts"],
          ].map(([name, label]) => (
            <label key={name}>
              <input type="checkbox" checked={values[name] !== false} onChange={(event) => updateValue(name, event.target.checked)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <label className="large-field">
          <span>Public-link weight: {Number(values.xLinkWeight || 23)} characters</span>
          <input type="range" min="20" max="30" value={Number(values.xLinkWeight || 23)} onChange={(event) => updateValue("xLinkWeight", Number(event.target.value))} />
        </label>
      </div>
    );
  if (operation === "linkedin-format")
    return (
      <div className="social-structured-options linkedin-options">
        <div className="social-preview-picker">
          {["desktop", "mobile"].map((view) => (
            <button type="button" key={view} className={values.linkedinPreview === view ? "selected" : ""} onClick={() => updateValue("linkedinPreview", view)}>
              <AppIcon name={view === "mobile" ? "smartphone-bold-duotone" : "monitor-bold-duotone"} />
              {view}
            </button>
          ))}
        </div>
        <label className="large-field">
          <span>Hook fold after {Number(values.linkedinHookLines || 3)} lines</span>
          <input type="range" min="1" max="5" value={Number(values.linkedinHookLines || 3)} onChange={(event) => updateValue("linkedinHookLines", Number(event.target.value))} />
        </label>
        <label className="toggle-field"><input type="checkbox" checked={values.linkedinAddCta !== false} onChange={(event) => updateValue("linkedinAddCta", event.target.checked)} /><span>Add a closing conversation prompt</span></label>
        {values.linkedinAddCta !== false ? <label className="large-field"><span>Closing prompt</span><input value={String(values.linkedinCta || "")} onChange={(event) => updateValue("linkedinCta", event.target.value)} /></label> : null}
      </div>
    );
  if (operation === "social-format")
    return (
      <div className="social-structured-options social-format-options">
        <div className="social-preview-picker platform-preview-picker">
          {["mobile", "desktop", "compact"].map((view) => (
            <button type="button" key={view} className={values.socialPreview === view ? "selected" : ""} onClick={() => updateValue("socialPreview", view)}>{view}</button>
          ))}
        </div>
        <div className="field-row">
          <label className="large-field"><span>Hashtag placement</span><select value={String(values.socialHashtagPlacement || "end")} onChange={(event) => updateValue("socialHashtagPlacement", event.target.value)}><option value="end">At the end</option><option value="first-comment">First comment</option><option value="none">No generated hashtags</option></select></label>
          <label className="toggle-field compact-toggle"><input type="checkbox" checked={values.socialRespectLimit !== false} onChange={(event) => updateValue("socialRespectLimit", event.target.checked)} /><span>Respect platform limit</span></label>
        </div>
      </div>
    );
  if (operation === "hashtag-generator")
    return (
      <div className="social-structured-options hashtag-options">
        <div className="social-preview-picker">{["broad", "mixed", "niche"].map((strategy) => <button type="button" key={strategy} className={values.hashtagStrategy === strategy ? "selected" : ""} onClick={() => updateValue("hashtagStrategy", strategy)}>{strategy}</button>)}</div>
        <label className="large-field"><span>Minimum relevance: {Number(values.hashtagMinScore || 60)}%</span><input type="range" min="30" max="90" value={Number(values.hashtagMinScore || 60)} onChange={(event) => updateValue("hashtagMinScore", Number(event.target.value))} /></label>
        <label className="toggle-field"><input type="checkbox" checked={values.hashtagGroup !== false} onChange={(event) => updateValue("hashtagGroup", event.target.checked)} /><span>Group hashtags by broad, focused, and niche intent</span></label>
      </div>
    );
  if (operation === "youtube-titles")
    return (
      <div className="social-structured-options title-options">
        <div className="social-preview-picker">{["search", "balanced", "curiosity"].map((pattern) => <button type="button" key={pattern} className={values.titlePattern === pattern ? "selected" : ""} onClick={() => updateValue("titlePattern", pattern)}>{pattern}</button>)}</div>
        <div className="field-row">
          <label className="large-field"><span>Maximum title length: {Number(values.titleMaxLength || 70)}</span><input type="range" min="40" max="100" value={Number(values.titleMaxLength || 70)} onChange={(event) => updateValue("titleMaxLength", Number(event.target.value))} /></label>
          <label className="large-field"><span>Options</span><select value={Number(values.titleCount || 8)} onChange={(event) => updateValue("titleCount", Number(event.target.value))}>{[4, 6, 8, 10].map((count) => <option key={count} value={count}>{count} titles</option>)}</select></label>
        </div>
      </div>
    );
  if (operation === "instagram-captions")
    return (
      <div className="social-structured-options caption-options">
        <div className="field-row">
          <label className="large-field"><span>Hook style</span><select value={String(values.captionHook || "question")} onChange={(event) => updateValue("captionHook", event.target.value)}><option value="question">Question</option><option value="statement">Bold statement</option><option value="story">Micro story</option></select></label>
          <label className="large-field"><span>Call to action</span><select value={String(values.captionCta || "comment")} onChange={(event) => updateValue("captionCta", event.target.value)}><option value="comment">Invite comments</option><option value="save">Prompt saves</option><option value="share">Prompt shares</option></select></label>
        </div>
        <label className="large-field"><span>Hashtags</span><select value={String(values.captionHashtagPlacement || "end")} onChange={(event) => updateValue("captionHashtagPlacement", event.target.value)}><option value="end">At caption end</option><option value="first-comment">Move to first comment</option><option value="none">None</option></select></label>
        <label className="toggle-field"><input type="checkbox" checked={values.captionAltText !== false} onChange={(event) => updateValue("captionAltText", event.target.checked)} /><span>Prepare an accessible alt-text suggestion</span></label>
      </div>
    );
  if (operation === "social-bio")
    return (
      <div className="social-structured-options bio-options">
        <div className="social-preview-picker">{["instagram", "x", "linkedin"].map((platform) => <button type="button" key={platform} className={values.bioPlatform === platform ? "selected" : ""} onClick={() => updateValue("bioPlatform", platform)}>{platform}</button>)}</div>
        <label className="toggle-field"><input type="checkbox" checked={values.bioIncludeCta !== false} onChange={(event) => updateValue("bioIncludeCta", event.target.checked)} /><span>Include a concise call to action</span></label>
        {values.bioIncludeCta !== false ? <label className="large-field"><span>Call to action</span><input value={String(values.bioCta || "")} onChange={(event) => updateValue("bioCta", event.target.value)} /></label> : null}
      </div>
    );
  if (operation === "whatsapp-link")
    return (
      <div className="social-structured-options whatsapp-options">
        <div className="field-row">
          <label className="large-field"><span>Open mode</span><select value={String(values.whatsappOpenMode || "app")} onChange={(event) => updateValue("whatsappOpenMode", event.target.value)}><option value="app">App-first link</option><option value="web">Web-first link</option></select></label>
          <label className="large-field"><span>QR size: {Number(values.whatsappQrSize || 640)}px</span><input type="range" min="256" max="1024" step="64" value={Number(values.whatsappQrSize || 640)} onChange={(event) => updateValue("whatsappQrSize", Number(event.target.value))} /></label>
        </div>
        <label className="toggle-field"><input type="checkbox" checked={values.whatsappQr !== false} onChange={(event) => updateValue("whatsappQr", event.target.checked)} /><span>Create a scannable QR code for the chat link</span></label>
      </div>
    );
  if (operation === "viral-hooks")
    return (
      <div className="social-structured-options hook-options">
        <div className="social-preview-picker">{["direct", "warm", "bold"].map((tone) => <button type="button" key={tone} className={values.hookTone === tone ? "selected" : ""} onClick={() => updateValue("hookTone", tone)}>{tone}</button>)}</div>
        <div className="field-row"><label className="large-field"><span>Hook cards</span><select value={Number(values.hookCount || 8)} onChange={(event) => updateValue("hookCount", Number(event.target.value))}>{[4, 6, 8, 10].map((count) => <option key={count} value={count}>{count} hooks</option>)}</select></label><label className="toggle-field compact-toggle"><input type="checkbox" checked={Boolean(values.hookIncludeCta)} onChange={(event) => updateValue("hookIncludeCta", event.target.checked)} /><span>Add next-step prompt</span></label></div>
      </div>
    );
  if (operation === "username-generator")
    return (
      <div className="social-structured-options username-options">
        <div className="field-row">
          <label className="large-field"><span>Separator</span><select value={String(values.usernameSeparator || "none")} onChange={(event) => updateValue("usernameSeparator", event.target.value)}><option value="none">No separator</option><option value="dot">Dot</option><option value="underscore">Underscore</option></select></label>
          <label className="large-field"><span>Maximum length: {Number(values.usernameMaxLength || 20)}</span><input type="range" min="8" max="30" value={Number(values.usernameMaxLength || 20)} onChange={(event) => updateValue("usernameMaxLength", Number(event.target.value))} /></label>
        </div>
        <div className="field-row"><label className="toggle-field compact-toggle"><input type="checkbox" checked={Boolean(values.usernameIncludeNumbers)} onChange={(event) => updateValue("usernameIncludeNumbers", event.target.checked)} /><span>Allow numeric variants</span></label><label className="large-field"><span>Ideas</span><select value={Number(values.usernameCount || 12)} onChange={(event) => updateValue("usernameCount", Number(event.target.value))}><option value="6">6</option><option value="12">12</option><option value="18">18</option></select></label></div>
      </div>
    );
  if (["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(operation))
    return (
      <div className="social-structured-options embed-options">
        <div className="field-row">
          <label className="large-field"><span>Theme</span><select value={String(values.embedTheme || "light")} onChange={(event) => updateValue("embedTheme", event.target.value)}><option value="light">Light</option><option value="dark">Dark</option><option value="auto">Follow device</option></select></label>
          <label className="large-field"><span>Embed width: {Number(values.embedWidth || 500)}px</span><input type="range" min="280" max="720" step="20" value={Number(values.embedWidth || 500)} onChange={(event) => updateValue("embedWidth", Number(event.target.value))} /></label>
        </div>
        <div className="social-option-pills"><label><input type="checkbox" checked={values.embedShowCaption !== false} onChange={(event) => updateValue("embedShowCaption", event.target.checked)} /><span>Show caption</span></label><label><input type="checkbox" checked={values.embedResponsive !== false} onChange={(event) => updateValue("embedResponsive", event.target.checked)} /><span>Responsive wrapper</span></label></div>
      </div>
    );
  if (operation === "instagram-link-clean")
    return (
      <div className="social-structured-options link-clean-options">
        <div className="social-option-pills">{[["linkRemoveTracking", "Remove tracking"], ["linkKeepFragment", "Keep fragments"], ["linkShowDiff", "Show URL diff"]].map(([name, label]) => <label key={name}><input type="checkbox" checked={name === "linkKeepFragment" ? Boolean(values[name]) : values[name] !== false} onChange={(event) => updateValue(name, event.target.checked)} /><span>{label}</span></label>)}</div>
      </div>
    );
  if (operation === "social-share-link")
    return (
      <div className="social-structured-options share-options">
        <div className="social-preview-picker">{["dialog", "compact", "mobile"].map((view) => <button type="button" key={view} className={values.sharePreview === view ? "selected" : ""} onClick={() => updateValue("sharePreview", view)}>{view}</button>)}</div>
        <div className="social-option-pills"><label><input type="checkbox" checked={values.shareIncludeMessage !== false} onChange={(event) => updateValue("shareIncludeMessage", event.target.checked)} /><span>Include message</span></label><label><input type="checkbox" checked={values.shareOpenNewTab !== false} onChange={(event) => updateValue("shareOpenNewTab", event.target.checked)} /><span>Open in new tab</span></label></div>
      </div>
    );
  return null;
}

function CareerChoiceRow({
  name,
  choices,
  values,
  updateValue,
}: {
  name: string;
  choices: Array<[string, string, string]>;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  return (
    <div className="career-choice-row">
      {choices.map(([value, label, icon]) => (
        <button
          type="button"
          key={value}
          className={values[name] === value ? "selected" : ""}
          aria-pressed={values[name] === value}
          onClick={() => updateValue(name, value)}
        >
          <AppIcon name={icon} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

function CareerStructuredOptions({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  if (["resume-build", "resume-template", "cv-build"].includes(operation))
    return (
      <div className="career-structured-options resume-options">
        <div className="career-option-heading"><span>Design direction</span><small>ATS-safe, single-column foundations</small></div>
        <CareerChoiceRow
          name="careerTemplate"
          values={values}
          updateValue={updateValue}
          choices={[
            ["modern", "Modern", "magic"],
            ["classic", "Classic", "document-text-bold-duotone"],
            [operation === "cv-build" ? "academic" : "technical", operation === "cv-build" ? "Academic" : "Technical", "code-square-bold-duotone"],
            ["executive", "Executive", "case-bold-duotone"],
          ]}
        />
        <div className="field-row career-compact-fields">
          <label className="large-field"><span>Accent</span><input type="color" value={String(values.careerAccent || "#176BFF")} onChange={(event) => updateValue("careerAccent", event.target.value)} /></label>
          <label className="large-field"><span>Content density</span><select value={String(values.careerDensity || "balanced")} onChange={(event) => updateValue("careerDensity", event.target.value)}><option value="compact">Compact</option><option value="balanced">Balanced</option><option value="comfortable">Comfortable</option></select></label>
          <label className="large-field"><span>Target length</span><select value={Number(values.careerPageLength || 1)} onChange={(event) => updateValue("careerPageLength", Number(event.target.value))}><option value="1">1 page</option><option value="2">2 pages</option><option value="3">3 pages</option></select></label>
        </div>
        <div className="career-toggle-strip">
          <label><input type="checkbox" checked={values.careerShowSummary !== false} onChange={(event) => updateValue("careerShowSummary", event.target.checked)} /><span>Profile summary</span></label>
          <label><input type="checkbox" checked={Boolean(values.careerShowProjects)} onChange={(event) => updateValue("careerShowProjects", event.target.checked)} /><span>Projects section</span></label>
        </div>
      </div>
    );
  if (operation === "ats-check")
    return (
      <div className="career-structured-options ats-options">
        <div className="career-option-heading"><span>Audit mode</span><small>Every score shows its evidence</small></div>
        <CareerChoiceRow name="atsStrictness" values={values} updateValue={updateValue} choices={[["supportive", "Supportive", "heart"], ["balanced", "Balanced", "slider"], ["strict", "Strict", "shield"]]} />
        <label className="large-field"><span>Readiness target: {Number(values.atsTargetScore || 80)}</span><input type="range" min="60" max="95" step="5" value={Number(values.atsTargetScore || 80)} onChange={(event) => updateValue("atsTargetScore", Number(event.target.value))} /></label>
        <div className="career-toggle-strip"><label><input type="checkbox" checked={values.atsIgnoreCommon !== false} onChange={(event) => updateValue("atsIgnoreCommon", event.target.checked)} /><span>Ignore common words</span></label><label><input type="checkbox" checked={values.atsShowEvidence !== false} onChange={(event) => updateValue("atsShowEvidence", event.target.checked)} /><span>Show evidence</span></label></div>
      </div>
    );
  if (operation === "job-match")
    return (
      <div className="career-structured-options match-options">
        <div className="field-row"><label className="large-field"><span>Seniority lens</span><select value={String(values.matchSeniority || "auto")} onChange={(event) => updateValue("matchSeniority", event.target.value)}><option value="auto">Detect automatically</option><option value="entry">Entry level</option><option value="mid">Mid level</option><option value="senior">Senior</option><option value="lead">Lead / manager</option></select></label></div>
        <div className="career-toggle-strip"><label><input type="checkbox" checked={values.matchIncludeTransferable !== false} onChange={(event) => updateValue("matchIncludeTransferable", event.target.checked)} /><span>Transferable skills</span></label><label><input type="checkbox" checked={values.matchShowPhrases !== false} onChange={(event) => updateValue("matchShowPhrases", event.target.checked)} /><span>Phrase evidence</span></label></div>
      </div>
    );
  if (operation === "cover-letter-build")
    return (
      <div className="career-structured-options cover-options">
        <div className="career-option-heading"><span>Voice and structure</span><small>Built from your real evidence</small></div>
        <CareerChoiceRow name="coverTone" values={values} updateValue={updateValue} choices={[["confident", "Confident", "magic"], ["warm", "Warm", "heart"], ["formal", "Formal", "documents-bold-duotone"]]} />
        <div className="field-row"><label className="large-field"><span>Length</span><select value={String(values.coverLength || "concise")} onChange={(event) => updateValue("coverLength", event.target.value)}><option value="concise">Concise</option><option value="standard">Standard</option></select></label><label className="large-field"><span>Opening</span><select value={String(values.coverOpening || "company")} onChange={(event) => updateValue("coverOpening", event.target.value)}><option value="company">Company connection</option><option value="impact">Lead with impact</option></select></label></div>
      </div>
    );
  if (operation === "achievement-bullets")
    return (
      <div className="career-structured-options bullet-options">
        <CareerChoiceRow name="bulletStyle" values={values} updateValue={updateValue} choices={[["impact-first", "Impact first", "chart-bold-duotone"], ["action-first", "Action first", "arrowRight"], ["concise", "Concise", "document-text-bold-duotone"]]} />
        <div className="field-row"><label className="large-field"><span>Variants</span><select value={Number(values.bulletCount || 6)} onChange={(event) => updateValue("bulletCount", Number(event.target.value))}>{[3, 4, 6, 8].map((count) => <option key={count} value={count}>{count}</option>)}</select></label><label className="large-field"><span>Verb strength</span><select value={String(values.bulletVerbStrength || "strong")} onChange={(event) => updateValue("bulletVerbStrength", event.target.value)}><option value="natural">Natural</option><option value="strong">Strong</option><option value="executive">Executive</option></select></label></div>
        <label className="toggle-field"><input type="checkbox" checked={values.bulletKeepMetrics !== false} onChange={(event) => updateValue("bulletKeepMetrics", event.target.checked)} /><span>Preserve only metrics I supplied</span></label>
      </div>
    );
  if (operation === "linkedin-optimize")
    return (
      <div className="career-structured-options linkedin-career-options">
        <CareerChoiceRow name="linkedinHeadlineStyle" values={values} updateValue={updateValue} choices={[["value", "Value led", "chart-bold-duotone"], ["role", "Role led", "case-bold-duotone"], ["keyword", "Keyword led", "search"]]} />
        <div className="field-row"><label className="large-field"><span>About tone</span><select value={String(values.linkedinAboutTone || "credible")} onChange={(event) => updateValue("linkedinAboutTone", event.target.value)}><option value="credible">Credible</option><option value="warm">Warm</option><option value="direct">Direct</option></select></label><label className="large-field"><span>Keyword depth</span><select value={String(values.linkedinKeywordLevel || "balanced")} onChange={(event) => updateValue("linkedinKeywordLevel", event.target.value)}><option value="light">Light</option><option value="balanced">Balanced</option><option value="focused">Focused</option></select></label></div>
      </div>
    );
  if (operation === "interview-prep")
    return (
      <div className="career-structured-options interview-options">
        <CareerChoiceRow name="interviewType" values={values} updateValue={updateValue} choices={[["mixed", "Full loop", "case-bold-duotone"], ["behavioral", "Behavioral", "userCheck"], ["role", "Role skills", "settings"]]} />
        <div className="field-row"><label className="large-field"><span>Level</span><select value={String(values.interviewDifficulty || "mid-senior")} onChange={(event) => updateValue("interviewDifficulty", event.target.value)}><option value="entry">Entry</option><option value="mid-senior">Mid / senior</option><option value="leadership">Leadership</option></select></label><label className="large-field"><span>Questions</span><select value={Number(values.interviewQuestionCount || 10)} onChange={(event) => updateValue("interviewQuestionCount", Number(event.target.value))}>{[5, 8, 10, 12].map((count) => <option key={count} value={count}>{count}</option>)}</select></label></div>
        <div className="career-toggle-strip"><label><input type="checkbox" checked={values.interviewIncludeStar !== false} onChange={(event) => updateValue("interviewIncludeStar", event.target.checked)} /><span>STAR coaching</span></label><label><input type="checkbox" checked={values.interviewIncludeQuestions !== false} onChange={(event) => updateValue("interviewIncludeQuestions", event.target.checked)} /><span>Questions to ask</span></label></div>
      </div>
    );
  return null;
}

function InvoiceStudioFields({
  values,
  updateValue,
}: {
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  return (
    <div className="invoice-fields invoice-studio-fields">
      <div className="field-row">
        <label className="large-field">
          <span>Your business</span>
          <input
            value={String(values.business)}
            onChange={(event) => updateValue("business", event.target.value)}
          />
        </label>
        <label className="large-field">
          <span>Invoice number</span>
          <input
            value={String(values.invoiceNumber)}
            onChange={(event) =>
              updateValue("invoiceNumber", event.target.value)
            }
          />
        </label>
      </div>
      <div className="field-row">
        <label className="large-field">
          <span>Client</span>
          <input
            value={String(values.client)}
            onChange={(event) => updateValue("client", event.target.value)}
          />
        </label>
        <label className="large-field">
          <span>Due date</span>
          <input
            type="date"
            value={String(values.dueDate)}
            onChange={(event) => updateValue("dueDate", event.target.value)}
          />
        </label>
      </div>
      <div className="invoice-line-editor">
        <header>
          <span>Line item</span>
          <span>Qty</span>
          <span>Rate</span>
        </header>
        {[1, 2, 3].map((index) => (
          <div key={index}>
            <input
              aria-label={`Line item ${index} description`}
              value={String(values[`item${index}Description`] || "")}
              placeholder={index === 3 ? "Optional item" : "Service or product"}
              onChange={(event) =>
                updateValue(`item${index}Description`, event.target.value)
              }
            />
            <input
              aria-label={`Line item ${index} quantity`}
              type="number"
              min="0"
              step="1"
              value={Number(values[`item${index}Quantity`] || 0)}
              onChange={(event) =>
                updateValue(`item${index}Quantity`, Number(event.target.value))
              }
            />
            <input
              aria-label={`Line item ${index} rate`}
              type="number"
              min="0"
              step="0.01"
              value={Number(values[`item${index}Rate`] || 0)}
              onChange={(event) =>
                updateValue(`item${index}Rate`, Number(event.target.value))
              }
            />
          </div>
        ))}
      </div>
      <div className="field-row invoice-adjustment-grid">
        {[
          ["discountRate", "Discount %"],
          ["taxRate", "Tax %"],
          ["amountPaid", "Amount paid"],
        ].map(([name, label]) => (
          <label className="large-field" key={name}>
            <span>{label}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={Number(values[name] || 0)}
              onChange={(event) =>
                updateValue(name, Number(event.target.value))
              }
            />
          </label>
        ))}
      </div>
      <div className="field-row">
        <label className="large-field">
          <span>Currency</span>
          <select
            value={String(values.currency || "USD")}
            onChange={(event) => updateValue("currency", event.target.value)}
          >
            {["USD", "EUR", "GBP", "PKR", "AED", "CAD", "AUD"].map(
              (currency) => (
                <option key={currency}>{currency}</option>
              ),
            )}
          </select>
        </label>
        <label className="large-field invoice-brand-color">
          <span>Brand color</span>
          <input
            type="color"
            value={String(values.brandColor || "#0aa36c")}
            onChange={(event) => updateValue("brandColor", event.target.value)}
          />
        </label>
      </div>
      <label className="large-field">
        <span>Payment note</span>
        <input
          value={String(values.invoiceNotes || "")}
          onChange={(event) => updateValue("invoiceNotes", event.target.value)}
        />
      </label>
    </div>
  );
}

const commonMediaPresets = [
  ["preset:best", "Best available", "Highest video and audio quality"],
  ["preset:2160", "Up to 4K", "2160p when the source provides it"],
  ["preset:1440", "Up to 1440p", "High-resolution video"],
  ["preset:1080", "Up to 1080p", "Full HD video"],
  ["preset:720", "Up to 720p", "Smaller HD download"],
  ["preset:480", "Up to 480p", "Compact standard definition"],
  ["preset:360", "Up to 360p", "Smallest video preset"],
  ["preset:audio", "Audio only", "Best available audio stream"],
] as const;

const commonMediaOutputs = [
  ["mp4", "MP4", "Most compatible video"],
  ["webm", "WebM", "Efficient web video"],
  ["mkv", "MKV", "Flexible source container"],
  ["original", "Original", "Keep the selected source format"],
  ["mp3", "MP3", "Universal audio"],
  ["m4a", "M4A", "AAC audio container"],
  ["opus", "Opus", "Efficient speech and music"],
  ["wav", "WAV", "Uncompressed audio"],
  ["flac", "FLAC", "Lossless compressed audio"],
  ["aac", "AAC", "Raw AAC audio"],
] as const;

function RemoteMediaFormatPicker({
  operation,
  values,
  updateValue,
}: {
  operation: string;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
}) {
  const [catalog, setCatalog] = useState<RemoteMediaCatalog | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );
  const [formatError, setFormatError] = useState("");
  const [showEveryFormat, setShowEveryFormat] = useState(false);
  const [inspectedUrl, setInspectedUrl] = useState("");
  const [engineConfigured, setEngineConfigured] = useState(false);
  const requestController = useRef<AbortController | null>(null);
  const url = String(values.input || "").trim();
  const rightsConfirmed = Boolean(
    values.mediaRightsConfirmed ||
      (operation === "youtube-download" && values.youtubeRightsConfirmed),
  );
  const selectedFormat = String(values.mediaFormatId || "preset:best");
  const selectedOutput = String(values.mediaOutputFormat || "mp4");

  useEffect(
    () => () => requestController.current?.abort(),
    [],
  );

  useEffect(() => {
    setEngineConfigured(engineIsConfigured());
  }, []);

  useEffect(() => {
    if (inspectedUrl && inspectedUrl !== url) {
      setCatalog(null);
      setStatus("idle");
      setInspectedUrl("");
    }
  }, [inspectedUrl, url]);

  const confirmRights = (checked: boolean) => {
    updateValue("mediaRightsConfirmed", checked);
    if (operation === "youtube-download")
      updateValue("youtubeRightsConfirmed", checked);
  };

  const inspectFormats = async () => {
    if (!rightsConfirmed) {
      setFormatError("Confirm that you own this media or have permission to save it.");
      setStatus("error");
      return;
    }
    if (!url) {
      setFormatError("Enter the public media URL first.");
      setStatus("error");
      return;
    }
    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    setStatus("loading");
    setFormatError("");
    try {
      const next = await loadRemoteMediaFormats({
        operation,
        url,
        rightsConfirmed: true,
        signal: controller.signal,
      });
      setCatalog(next);
      setInspectedUrl(url);
      setStatus("ready");
      if (
        !next.presets.some((preset) => preset.id === selectedFormat) &&
        !next.formats.some((format) => format.id === selectedFormat)
      )
        updateValue("mediaFormatId", next.presets[0]?.id || "preset:best");
    } catch (error) {
      if (controller.signal.aborted) return;
      setFormatError(
        error instanceof Error ? error.message : "The formats could not be loaded.",
      );
      setStatus("error");
    } finally {
      if (requestController.current === controller)
        requestController.current = null;
    }
  };

  const presets = catalog?.presets?.length
    ? catalog.presets.map((preset) => [
        preset.id,
        preset.label,
        preset.description,
      ])
    : commonMediaPresets;

  return (
    <div className="remote-format-picker">
      <div className="remote-engine-heading">
        <span>
          <AppIcon name="download" />
          <span>
            <strong>Real download format</strong>
            <small>yt-dlp discovers the source streams; FFmpeg prepares your chosen file.</small>
          </span>
        </span>
        <em className={engineConfigured ? "online" : "offline"}>
          {engineConfigured ? "Engine configured" : "VPS engine required"}
        </em>
      </div>

      <label className="remote-rights-check">
        <input
          type="checkbox"
          checked={rightsConfirmed}
          onChange={(event) => confirmRights(event.target.checked)}
        />
        <span>
          <strong>I own this media or have explicit permission to save it</strong>
          <small>No cookies, account login, DRM bypass, or private-session access is accepted.</small>
        </span>
      </label>

      <div className="remote-format-section">
        <header>
          <span>
            <strong>Quality or exact source stream</strong>
            <small>Presets merge video and audio. Advanced mode exposes every format ID returned by the source.</small>
          </span>
          <button
            type="button"
            className="format-inspect-button"
            onClick={() => void inspectFormats()}
            disabled={status === "loading" || !engineConfigured}
          >
            <AppIcon name={status === "loading" ? "restart" : "search"} className={status === "loading" ? "spin" : ""} />
            {status === "loading" ? "Reading formats…" : catalog ? "Refresh formats" : "Load all formats"}
          </button>
        </header>
        <div className="remote-preset-grid">
          {presets.map(([id, label, description]) => (
            <button
              key={id}
              type="button"
              className={selectedFormat === id ? "selected" : ""}
              aria-pressed={selectedFormat === id}
              onClick={() => {
                updateValue("mediaFormatId", id);
                if (
                  id === "preset:audio" &&
                  !["mp3", "m4a", "opus", "wav", "flac", "aac"].includes(
                    selectedOutput,
                  )
                )
                  updateValue("mediaOutputFormat", "m4a");
              }}
            >
              <AppIcon name={id === "preset:audio" ? "music-notes-bold-duotone" : "video-frame-play-horizontal-bold-duotone"} />
              <span><strong>{label}</strong><small>{description}</small></span>
            </button>
          ))}
        </div>
        {catalog ? (
          <div className="remote-catalog-summary">
            {catalog.thumbnail ? <img src={catalog.thumbnail} alt="" /> : null}
            <span>
              <strong>{catalog.title}</strong>
              <small>{catalog.uploader || catalog.platform} · {catalog.formatCount} source formats discovered</small>
            </span>
            <button type="button" onClick={() => setShowEveryFormat((current) => !current)}>
              {showEveryFormat ? "Hide source formats" : `Show all ${catalog.formatCount} formats`}
            </button>
          </div>
        ) : null}
        {showEveryFormat && catalog ? (
          <label className="remote-all-formats">
            <span>Exact source format</span>
            <select
              value={catalog.formats.some((format) => format.id === selectedFormat) ? selectedFormat : ""}
              onChange={(event) => event.target.value && updateValue("mediaFormatId", event.target.value)}
            >
              <option value="">Choose one of {catalog.formatCount} source formats</option>
              {catalog.formats.map((format) => (
                <option key={format.id} value={format.id}>
                  {format.label} · ID {format.id} · {format.hasVideo ? "video" : ""}{format.hasVideo && format.hasAudio ? "+" : ""}{format.hasAudio ? "audio" : ""}{format.fileSize ? ` · ${formatBytes(format.fileSize)}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="remote-format-section output-section">
        <header><span><strong>Download as</strong><small>Video containers and audio-only conversions are prepared by FFmpeg.</small></span></header>
        <div className="remote-output-grid">
          {commonMediaOutputs.map(([id, label, description]) => (
            <button
              type="button"
              key={id}
              className={selectedOutput === id ? "selected" : ""}
              aria-pressed={selectedOutput === id}
              onClick={() => updateValue("mediaOutputFormat", id)}
            >
              <strong>{label}</strong>
              <small>{description}</small>
            </button>
          ))}
        </div>
      </div>

      {formatError ? <div className="remote-format-error" role="alert"><AppIcon name="warning" /> {formatError}</div> : null}
      <small className="remote-rights-note">
        Only download media you are legally allowed to keep. Availability depends on the source and its owner’s settings.
      </small>
    </div>
  );
}

function StructuredWorkspace({
  tool,
  state,
  processingView,
  cancelProcessing,
  values,
  updateValue,
  result,
  copied,
  copyResult,
  onImportDocument,
}: {
  tool: ToolDefinition;
  state: WorkspaceState;
  processingView: ProcessingView;
  cancelProcessing: () => void;
  values: Values;
  updateValue: (name: string, value: string | number | boolean) => void;
  result: ProcessResult | null;
  copied: boolean;
  copyResult: () => void;
  onImportDocument: (field: string, file: File) => Promise<{ words: number }>;
}) {
  const operation = tool.operation;
  const isText = tool.mode === "text";
  return (
    <div
      className={`${isText ? "structured-workspace text-workspace" : "structured-workspace"} structured-${tool.category} operation-${operation}`}
    >
      <div className="structured-input-panel">
        <div className="panel-heading">
          <span>
            <b className="panel-step-number">1</b>
            <AppIcon name="settings" />{" "}
            {isText ? "Input" : tool.mode === "url" ? "Web address" : "Details"}
          </span>
          <span className="status-chip">Ready</span>
        </div>
        {isText ? (
          <textarea
            value={String(values.input ?? "")}
            onChange={(event) => updateValue("input", event.target.value)}
            aria-label={`${tool.title} input`}
            spellCheck={false}
          />
        ) : null}
        {tool.mode === "url" ? (
          <label className="large-field">
            <span>{urlFieldLabel(operation)}</span>
            <input
              type="url"
              value={String(values.input ?? "")}
              onChange={(event) => updateValue("input", event.target.value)}
            />
          </label>
        ) : null}
        {remotePlatformDownloadOperations.has(operation) ? (
          <RemoteMediaFormatPicker
            operation={operation}
            values={values}
            updateValue={updateValue}
          />
        ) : null}
        <MediaSourceOptions
          operation={operation}
          values={values}
          updateValue={updateValue}
        />
        <DocumentStructuredOptions
          operation={operation}
          values={values}
          updateValue={updateValue}
        />
        <DeveloperStructuredOptions
          operation={operation}
          values={values}
          updateValue={updateValue}
        />
        <TextStructuredOptions
          operation={operation}
          values={values}
          updateValue={updateValue}
        />
        <CalculatorStructuredOptions
          operation={operation}
          values={values}
          updateValue={updateValue}
        />
        <SocialStructuredOptions
          operation={operation}
          values={values}
          updateValue={updateValue}
        />
        <CareerStructuredOptions
          operation={operation}
          values={values}
          updateValue={updateValue}
        />
        {operation === "youtube-thumbnail" ? (
          <div className="youtube-resolution-picker">
            <span>Requested resolution</span>
            <div>
              {[
                ["maxresdefault", "Max", "1280 × 720"],
                ["sddefault", "SD", "640 × 480"],
                ["hqdefault", "HQ", "480 × 360"],
                ["mqdefault", "MQ", "320 × 180"],
              ].map(([value, label, dimensions]) => (
                <button
                  type="button"
                  key={value}
                  className={
                    values.thumbnailResolution === value ? "selected" : ""
                  }
                  aria-pressed={values.thumbnailResolution === value}
                  onClick={() => updateValue("thumbnailResolution", value)}
                >
                  <i />
                  <strong>{label}</strong>
                  <small>{dimensions}</small>
                </button>
              ))}
            </div>
            <small>
              If the requested size does not exist, the backend returns the next
              honest available resolution.
            </small>
          </div>
        ) : null}
        {operation === "youtube-video-preview" ? (
          <div className="youtube-preview-layout-picker">
            <span>Preview frame</span>
            <div>
              {[
                ["desktop", "Desktop", "16:9 player"],
                ["mobile", "Mobile", "Compact card"],
                ["embed", "Embed", "Responsive frame"],
              ].map(([value, label, help]) => (
                <button
                  type="button"
                  key={value}
                  className={
                    values.youtubePreviewLayout === value ? "selected" : ""
                  }
                  aria-pressed={values.youtubePreviewLayout === value}
                  onClick={() => updateValue("youtubePreviewLayout", value)}
                >
                  <AppIcon
                    name={
                      value === "mobile"
                        ? "smartphone-bold-duotone"
                        : value === "embed"
                          ? "code-square-bold-duotone"
                          : "monitor-bold-duotone"
                    }
                  />
                  <strong>{label}</strong>
                  <small>{help}</small>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {operation === "webpage-to-pdf" ? (
          <div className="webpage-pdf-settings">
            <div className="field-row">
              <label className="large-field">
                <span>Paper size</span>
                <select
                  value={String(values.pageSize ?? "A4")}
                  onChange={(event) =>
                    updateValue("pageSize", event.target.value)
                  }
                >
                  <option value="A4">A4</option>
                  <option value="Letter">US Letter</option>
                </select>
              </label>
              <label className="large-field">
                <span>Orientation</span>
                <select
                  value={String(values.pageOrientation ?? "portrait")}
                  onChange={(event) =>
                    updateValue("pageOrientation", event.target.value)
                  }
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </label>
            </div>
            <label className="large-field">
              <span>Margins</span>
              <select
                value={String(values.printMargins ?? "default")}
                onChange={(event) =>
                  updateValue("printMargins", event.target.value)
                }
              >
                <option value="default">Browser default</option>
                <option value="minimum">Minimum</option>
                <option value="none">None</option>
              </select>
            </label>
            <label className="toggle-field">
              <input
                type="checkbox"
                checked={Boolean(values.printBackground)}
                onChange={(event) =>
                  updateValue("printBackground", event.target.checked)
                }
              />
              <span>Include background graphics</span>
            </label>
            <label className="toggle-field">
              <input
                type="checkbox"
                checked={Boolean(values.printHeaders)}
                onChange={(event) =>
                  updateValue("printHeaders", event.target.checked)
                }
              />
              <span>Include browser headers and footers</span>
            </label>
          </div>
        ) : null}
        {tool.fields?.length ? (
          <DocumentImport fields={tool.fields} onImport={onImportDocument} />
        ) : null}
        {tool.fields?.length ? (
          <GenericFields
            fields={tool.fields}
            values={values}
            updateValue={updateValue}
          />
        ) : null}
        {operation === "youtube-timestamp-link" ? (
          <label className="youtube-chapter-input">
            <span>Optional chapter list · one “Label | time” per line</span>
            <textarea
              value={String(values.chapters ?? "")}
              onChange={(event) => updateValue("chapters", event.target.value)}
              spellCheck={false}
            />
          </label>
        ) : null}
        {operation === "age" ? (
          <>
            <label className="large-field">
              <span>Date of birth</span>
              <input
                type="date"
                value={String(values.birthDate)}
                onChange={(event) =>
                  updateValue("birthDate", event.target.value)
                }
              />
            </label>
            <label className="large-field">
              <span>Calculate as of</span>
              <input
                type="date"
                value={String(values.targetDate)}
                onChange={(event) =>
                  updateValue("targetDate", event.target.value)
                }
              />
            </label>
          </>
        ) : null}
        {operation === "percentage" ? (
          <div className="field-row">
            <label className="large-field">
              <span>Value</span>
              <input
                type="number"
                value={Number(values.value)}
                onChange={(event) =>
                  updateValue("value", Number(event.target.value))
                }
              />
            </label>
            <label className="large-field">
              <span>Percentage</span>
              <input
                type="number"
                value={Number(values.percent)}
                onChange={(event) =>
                  updateValue("percent", Number(event.target.value))
                }
              />
            </label>
          </div>
        ) : null}
        {operation === "unit" ? (
          <>
            <label className="large-field">
              <span>Value</span>
              <input
                type="number"
                value={Number(values.value)}
                onChange={(event) =>
                  updateValue("value", Number(event.target.value))
                }
              />
            </label>
            <div className="field-row">
              <label className="large-field">
                <span>From</span>
                <select
                  value={String(values.from)}
                  onChange={(event) => updateValue("from", event.target.value)}
                >
                  {calculatorUnitOptions(
                    String(values.unitCategory || "length"),
                  ).map((unit) => (
                    <option key={unit}>{unit}</option>
                  ))}
                </select>
              </label>
              <label className="large-field">
                <span>To</span>
                <select
                  value={String(values.to)}
                  onChange={(event) => updateValue("to", event.target.value)}
                >
                  {calculatorUnitOptions(
                    String(values.unitCategory || "length"),
                  ).map((unit) => (
                    <option key={unit}>{unit}</option>
                  ))}
                </select>
              </label>
            </div>
          </>
        ) : null}
        {operation === "password" ? (
          <label className="large-field">
            <span>Password length: {Number(values.length)}</span>
            <input
              type="range"
              min="8"
              max="64"
              value={Number(values.length)}
              onChange={(event) =>
                updateValue("length", Number(event.target.value))
              }
            />
          </label>
        ) : null}
        {operation === "invoice" ? (
          <InvoiceStudioFields values={values} updateValue={updateValue} />
        ) : null}
        {["base64", "url-encode"].includes(operation) ? (
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={Boolean(values.decode)}
              onChange={(event) => updateValue("decode", event.target.checked)}
            />
            <span>Decode input instead of encoding it</span>
          </label>
        ) : null}
        {operation === "json-format" ? (
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={Boolean(values.minified)}
              onChange={(event) =>
                updateValue("minified", event.target.checked)
              }
            />
            <span>Create minified JSON</span>
          </label>
        ) : null}
      </div>
      <div className="structured-output-panel">
        <div className="panel-heading">
          <span>
            <b className="panel-step-number">2</b>
            <AppIcon name="fileCheck" /> Live result
          </span>
          {result?.text ? (
            <button type="button" onClick={copyResult}>
              <AppIcon name="clipboard" />
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}
        </div>
        <MotionState stateKey={state}>
          {state === "processing" ? (
            <InteractiveProcessingState
              view={processingView}
              tool={tool}
              onCancel={cancelProcessing}
            />
          ) : result ? (
            <StructuredReferenceResult tool={tool} result={result} />
          ) : (
            <StructuredEmptyReference tool={tool} values={values} />
          )}
        </MotionState>
      </div>
    </div>
  );
}

function CodeResult({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="code-result-editor">
      <ol>
        {lines.map((_, index) => (
          <li key={index}>{index + 1}</li>
        ))}
      </ol>
      <pre>{text}</pre>
    </div>
  );
}

function DeveloperStructuredResult({
  tool,
  result,
}: {
  tool: ToolDefinition;
  result: ProcessResult;
}) {
  const text = result.text ?? "";
  const details = result.details ?? [];
  const inputOperation = tool.operation;
  if (inputOperation === "json-format") {
    const keys = [...text.matchAll(/^\s*"([^"]+)"\s*:/gm)].map(
      (match) => match[1],
    );
    return (
      <div className="developer-result-workbench json-result-workbench">
        <header>
          <span>
            <AppIcon name="check" /> Valid JSON
          </span>
          <em>{keys.length} visible keys</em>
        </header>
        <div className="json-result-layout">
          <aside>
            <strong>Object tree</strong>
            {keys.slice(0, 8).map((key, index) => (
              <span
                key={`${key}-${index}`}
                style={{ paddingLeft: `${8 + (index % 3) * 10}px` }}
              >
                <i>{index === keys.length - 1 ? "└" : "├"}</i>
                {key}
              </span>
            ))}
          </aside>
          <CodeResult text={text} />
        </div>
        <footer>{details.join(" · ")}</footer>
      </div>
    );
  }
  if (inputOperation === "base64")
    return (
      <div className="developer-result-workbench base64-result-workbench">
        <section>
          <span className="eyebrow">Text / binary source</span>
          <p>{details[0]}</p>
        </section>
        <div className="codec-transfer">
          <i />
          <AppIcon name="arrowRight" />
          <i />
        </div>
        <section className="encoded-pane">
          <span className="eyebrow">Base64 output</span>
          <code>{text}</code>
        </section>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  if (inputOperation === "url-encode") {
    const parts = text.split(/([?&=/#:%]+)/).filter(Boolean);
    return (
      <div className="developer-result-workbench url-result-workbench">
        <div className="browser-address-result">
          <AppIcon name="global" />
          <div>
            {parts.slice(0, 18).map((part, index) => (
              <i key={`${part}-${index}`}>{part}</i>
            ))}
          </div>
          <AppIcon name="check" />
        </div>
        <div className="url-token-legend">
          <span>
            <i /> Path
          </span>
          <span>
            <i /> Query
          </span>
          <span>
            <i /> Encoded byte
          </span>
        </div>
        <code>{text}</code>
        <footer>{details.join(" · ")}</footer>
      </div>
    );
  }
  if (["html-minify", "css-minify"].includes(inputOperation)) {
    const saved = Number(details[0]?.match(/\d+/)?.[0] || 0);
    return (
      <div
        className={`developer-result-workbench minifier-result-workbench ${inputOperation}`}
      >
        <header>
          <span>
            <AppIcon name="magic" />
            <b>{inputOperation === "html-minify" ? "HTML" : "CSS"} compacted</b>
          </span>
          <em>-{saved} chars</em>
        </header>
        <div className="minifier-meter">
          <span style={{ width: `${Math.min(92, Math.max(12, saved))}%` }} />
        </div>
        <CodeResult text={text} />
        <footer>
          {details.slice(1).map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </footer>
      </div>
    );
  }
  if (inputOperation === "color-convert") {
    const data = (result.data || {}) as Record<string, unknown>;
    const hex = String(
      data.hex || text.match(/#[0-9A-Fa-f]{6}/)?.[0] || "#0AA36C",
    );
    const lightness = Number(data.lightness || 52);
    return (
      <div className="developer-result-workbench color-lab-result">
        <div className="color-lab-swatch" style={{ background: hex }}>
          <span style={{ color: lightness > 55 ? "#07122d" : "#fff" }}>Aa</span>
        </div>
        <div className="color-lab-values">
          <span className="eyebrow">Color translated</span>
          <h2>{hex}</h2>
          {details.slice(1, 4).map((detail) => (
            <span key={detail}>
              {detail}
              <AppIcon name="clipboard" />
            </span>
          ))}
        </div>
        <aside>
          <strong>{Number(data.contrast || 0).toFixed(2)}:1</strong>
          <small>Contrast ratio</small>
          <span>{details.at(-1)}</span>
        </aside>
      </div>
    );
  }
  if (inputOperation === "lorem")
    return (
      <div className="developer-result-workbench lorem-result-workbench">
        <nav>
          <AppIcon name="document-text-bold-duotone" />
          <strong>Placeholder copy</strong>
          <em>{details[1]}</em>
        </nav>
        <article>
          {text
            .replace(/<\/?p>/g, "")
            .split(/\n\n|<\/p>\s*<p>/)
            .slice(0, 5)
            .map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
        </article>
        <footer>{details.join(" · ")}</footer>
      </div>
    );
  if (inputOperation === "csv-view") {
    const rows = text
      .split("\n")
      .filter(Boolean)
      .map((row) => row.split(/\s+\|\s+/));
    return (
      <div className="developer-result-workbench csv-viewer-result">
        <header>
          <span>
            <AppIcon name="documents-bold-duotone" /> Data grid
          </span>
          <em>{details[0]}</em>
        </header>
        <div
          className="csv-result-grid"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, rows[0]?.length || 1)}, minmax(110px, 1fr))`,
          }}
        >
          {rows.flatMap((row, rowIndex) =>
            row.map((cell, cellIndex) => (
              <span
                className={rowIndex === 0 ? "heading" : ""}
                key={`${rowIndex}-${cellIndex}`}
              >
                {cell}
              </span>
            )),
          )}
        </div>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (inputOperation === "dedupe-lines") {
    const lines = text.split("\n").filter(Boolean);
    return (
      <div className="developer-result-workbench dedupe-result-workbench">
        <header>
          <span>
            <AppIcon name="filter-bold-duotone" /> Unique line set
          </span>
          <em>{details[0]}</em>
        </header>
        <div className="unique-line-stack">
          {lines.slice(0, 10).map((line, index) => (
            <span key={`${line}-${index}`}>
              <b>{index + 1}</b>
              <i>{line}</i>
              <AppIcon name="check" />
            </span>
          ))}
        </div>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (inputOperation === "jwt-decode") {
    const data = (result.data || {}) as {
      header?: Record<string, unknown>;
      payload?: Record<string, unknown>;
    };
    return (
      <div className="developer-result-workbench jwt-result-workbench">
        <header>
          <span>
            <AppIcon name="shield" /> Decoded token
          </span>
          <em>Signature not verified</em>
        </header>
        <div>
          {(
            [
              ["HEADER", data.header || {}],
              ["PAYLOAD", data.payload || {}],
            ] as const
          ).map(([label, object]) => (
            <section key={label}>
              <b>{label}</b>
              {Object.entries(object)
                .slice(0, 8)
                .map(([key, value]) => (
                  <span key={key}>
                    <i>{key}</i>
                    <code>{String(value)}</code>
                  </span>
                ))}
            </section>
          ))}
          <aside>
            <AppIcon name="shield" />
            <strong>Signature</strong>
            <small>Decoded only</small>
          </aside>
        </div>
        <footer>
          {details.slice(3).join(" · ") ||
            "Treat decoded claims as untrusted data."}
        </footer>
      </div>
    );
  }
  if (inputOperation === "sha256") {
    const matches = (result.data as { matches?: boolean | null } | undefined)
      ?.matches;
    return (
      <div className="developer-result-workbench hash-result-workbench">
        <div className="hash-seal">
          <AppIcon name="shield" size={42} />
          <i>256</i>
        </div>
        <section>
          <span className="eyebrow">SHA-256 fingerprint</span>
          <code>{text}</code>
          <div className="hash-byte-ruler">
            {Array.from({ length: 16 }, (_, index) => (
              <i key={index} />
            ))}
          </div>
        </section>
        <aside
          className={
            matches == null ? "neutral" : matches ? "match" : "mismatch"
          }
        >
          <AppIcon name={matches === false ? "close" : "check"} />
          <strong>
            {matches == null
              ? "Ready to compare"
              : matches
                ? "Checksums match"
                : "Checksums differ"}
          </strong>
          <small>64 hexadecimal characters</small>
        </aside>
      </div>
    );
  }
  if (inputOperation === "xml-format") {
    const tags = [...text.matchAll(/<\/?([^!?\s>/]+)/g)].map(
      (match) => match[1],
    );
    return (
      <div className="developer-result-workbench xml-result-workbench">
        <aside>
          <strong>Element tree</strong>
          {[...new Set(tags)].slice(0, 9).map((tag, index) => (
            <span key={tag} style={{ paddingLeft: `${8 + (index % 4) * 9}px` }}>
              <i>{index % 2 ? "└" : "├"}</i>
              {tag}
            </span>
          ))}
        </aside>
        <section>
          <header>
            <AppIcon name="code-square-bold-duotone" /> XML document
          </header>
          <CodeResult text={text} />
        </section>
        <footer>{details.join(" · ")}</footer>
      </div>
    );
  }
  if (inputOperation === "sql-format")
    return (
      <div className="developer-result-workbench sql-result-workbench">
        <header>
          <span>
            <i />
            <i />
            <i />
            <b>query.sql</b>
          </span>
          <em>{details[2]}</em>
        </header>
        <div className="sql-plan-strip">
          <span>SELECT</span>
          <AppIcon name="arrowRight" />
          <span>FILTER</span>
          <AppIcon name="arrowRight" />
          <span>SORT</span>
        </div>
        <CodeResult text={text} />
        <footer>{details.join(" · ")}</footer>
      </div>
    );
  if (inputOperation === "slug")
    return (
      <div className="developer-result-workbench slug-result-workbench">
        <div className="browser-slug-bar">
          <AppIcon name="shield" />
          <span>
            nextgen.tools/blog/<b>{text}</b>
          </span>
          <AppIcon name="clipboard" />
        </div>
        <div className="slug-score-ring">
          <strong>{Math.max(62, 100 - Math.max(0, text.length - 60))}</strong>
          <small>URL clarity</small>
        </div>
        <section>
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </section>
      </div>
    );
  if (inputOperation === "uuid") {
    const identifiers = text.split("\n").filter(Boolean);
    return (
      <div className="developer-result-workbench uuid-result-workbench">
        <header>
          <span>
            <AppIcon name="shield" /> Identifier mint
          </span>
          <em>{details[0]}</em>
        </header>
        <div>
          {identifiers.slice(0, 8).map((identifier, index) => (
            <span key={identifier}>
              <b>{String(index + 1).padStart(2, "0")}</b>
              <code>{identifier}</code>
              <AppIcon name="clipboard" />
            </span>
          ))}
        </div>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (inputOperation === "timestamp") {
    const data = (result.data || {}) as Record<string, unknown>;
    return (
      <div className="developer-result-workbench timestamp-result-workbench">
        <div className="timestamp-clock">
          <span>
            <i />
            <i />
          </span>
          <strong>
            {new Date(String(data.iso || 0)).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </strong>
          <small>Readable time</small>
        </div>
        <section>
          <span className="eyebrow">Converted timestamp</span>
          <h2>{text}</h2>
          <div>
            {details.slice(0, 2).map((detail) => (
              <span key={detail}>
                <AppIcon name="global" />
                {detail}
              </span>
            ))}
          </div>
        </section>
        <aside>
          <strong>{String(data.seconds || "—")}</strong>
          <small>seconds</small>
          <strong>{String(data.milliseconds || "—")}</strong>
          <small>milliseconds</small>
        </aside>
      </div>
    );
  }
  if (inputOperation === "regex-test") {
    const data = (result.data || {}) as {
      matches?: Array<{ value?: string; index?: number; groups?: string[] }>;
      replaced?: string;
    };
    return (
      <div className="developer-result-workbench regex-result-workbench">
        <header>
          <span>
            <AppIcon name="search" /> Match inspector
          </span>
          <em>{details[0]}</em>
        </header>
        <div className="regex-match-lane">
          {(data.matches || []).slice(0, 8).map((match, index) => (
            <span key={`${match.index}-${index}`}>
              <b>{match.value}</b>
              <small>index {match.index}</small>
              {match.groups?.map((group) => (
                <i key={group}>{group}</i>
              ))}
            </span>
          ))}
        </div>
        <section>
          <span className="eyebrow">Replacement preview</span>
          <p>{data.replaced || "No replacement configured"}</p>
        </section>
        <footer>
          <code>{details[1]}</code>
          <span>{details[2]}</span>
        </footer>
      </div>
    );
  }
  if (inputOperation === "utm-builder") {
    const parameters = Object.entries(
      (result.data || {}) as Record<string, unknown>,
    ).filter(([key]) => key.startsWith("utm_"));
    return (
      <div className="developer-result-workbench utm-result-workbench">
        <div className="utm-link-map">
          <span className="utm-destination">
            <AppIcon name="global" /> Destination
          </span>
          {parameters.map(([key, value]) => (
            <span key={key}>
              <i>{key.replace("utm_", "")}</i>
              <b>{String(value)}</b>
            </span>
          ))}
        </div>
        <div className="utm-final-link">
          <span className="eyebrow">Trackable campaign URL</span>
          <code>{text}</code>
          <AppIcon name="clipboard" />
        </div>
        <footer>{details.join(" · ")}</footer>
      </div>
    );
  }
  return (
    <div className="developer-result-workbench developer-code-result">
      <CodeResult text={text} />
      <footer>{details.join(" · ")}</footer>
    </div>
  );
}

function TextStructuredResult({
  tool,
  result,
}: {
  tool: ToolDefinition;
  result: ProcessResult;
}) {
  const text = result.text ?? "";
  const details = result.details ?? [];
  if (tool.operation === "case-convert") {
    const variants = ((
      result.data as { variants?: Record<string, string> } | undefined
    )?.variants as Record<string, string> | undefined) || {
      upper: text.toUpperCase(),
      lower: text.toLowerCase(),
      title: text,
      sentence: text,
    };
    return (
      <div className="text-result-workbench case-result-workbench">
        <header>
          <span>
            <AppIcon name="magic" /> Case gallery
          </span>
          <em>{details[0]}</em>
        </header>
        <div>
          {Object.entries(variants).map(([label, value], index) => (
            <section className={value === text ? "selected" : ""} key={label}>
              <b>{["AA", "aa", "Aa", "A."][index]}</b>
              <span>
                <small>{label}</small>
                <strong>{value}</strong>
              </span>
              <AppIcon name="clipboard" />
            </section>
          ))}
        </div>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (tool.operation === "remove-line-breaks")
    return (
      <div className="text-result-workbench line-break-result-workbench">
        <header>
          <span>
            <AppIcon name="document-text-bold-duotone" /> Clean paragraph flow
          </span>
          <em>{details[0]}</em>
        </header>
        <article>
          {text.split(/\n\n/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </article>
        <div className="paragraph-ruler">
          {Array.from({ length: 12 }, (_, index) => (
            <i key={index} className={index % 4 === 0 ? "major" : ""} />
          ))}
        </div>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  if (tool.operation === "sort-lines") {
    const lines = text.split("\n");
    return (
      <div className="text-result-workbench sort-lines-result-workbench">
        <header>
          <span>
            <AppIcon name="slider" /> Ordered line stack
          </span>
          <em>{details[2]}</em>
        </header>
        <div>
          {lines.slice(0, 12).map((line, index) => (
            <span key={`${line}-${index}`}>
              <b>{String(index + 1).padStart(2, "0")}</b>
              <i>{line || "Empty line"}</i>
              <AppIcon
                name={details[2] === "Descending" ? "arrowDown" : "arrowUp"}
              />
            </span>
          ))}
        </div>
        <footer>{details.filter((_, index) => index !== 2).join(" · ")}</footer>
      </div>
    );
  }
  if (tool.operation === "reverse-text")
    return (
      <div className="text-result-workbench reverse-result-workbench">
        <div className="reverse-result-card">
          <span className="eyebrow">Reversed output</span>
          <p>{text}</p>
        </div>
        <div className="reverse-axis">
          <i />
          <AppIcon name="refresh" size={34} />
          <i />
        </div>
        <aside>
          <strong>{details[0]}</strong>
          <span>{details[1]}</span>
          <small>{details[2]}</small>
        </aside>
      </div>
    );
  if (tool.operation === "find-replace") {
    const data = (result.data || {}) as {
      matches?: Array<{ value?: string; index?: number }>;
      replacement?: string;
    };
    return (
      <div className="text-result-workbench find-result-workbench">
        <header>
          <span>
            <AppIcon name="search" /> Replacement review
          </span>
          <em>{details[0]}</em>
        </header>
        <div className="replacement-token-flow">
          {(data.matches || []).slice(0, 10).map((match, index) => (
            <span key={`${match.index}-${index}`}>
              <del>{match.value}</del>
              <AppIcon name="arrowRight" />
              <ins>{data.replacement || "∅"}</ins>
              <small>at {match.index}</small>
            </span>
          ))}
        </div>
        <article>{text}</article>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (tool.operation === "extract-emails") {
    const data = (result.data || {}) as {
      emails?: string[];
      domains?: Record<string, number>;
    };
    return (
      <div className="text-result-workbench email-result-workbench">
        <header>
          <span>
            <AppIcon name="letter-bold-duotone" /> Email collection
          </span>
          <em>{details[0]}</em>
        </header>
        <div>
          <section>
            {(data.emails || []).slice(0, 12).map((email) => (
              <span key={email}>
                <AppIcon name="letter-bold-duotone" />
                <b>{email.split("@")[0]}</b>
                <i>@{email.split("@")[1]}</i>
              </span>
            ))}
          </section>
          <aside>
            <strong>Domains</strong>
            {Object.entries(data.domains || {})
              .slice(0, 8)
              .map(([domain, count]) => (
                <span key={domain}>
                  <i>{domain}</i>
                  <b>{count}</b>
                </span>
              ))}
          </aside>
        </div>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (tool.operation === "extract-urls") {
    const data = (result.data || {}) as {
      urls?: string[];
      domains?: Record<string, number>;
    };
    return (
      <div className="text-result-workbench url-extractor-result-workbench">
        <header>
          <span>
            <AppIcon name="global" /> Clean link inventory
          </span>
          <em>{details[0]}</em>
        </header>
        <div>
          {(data.urls || []).slice(0, 10).map((url) => {
            let host = "link";
            try {
              host = new URL(url).hostname;
            } catch {}
            return (
              <span key={url}>
                <i>
                  <AppIcon name="global" />
                </i>
                <b>{host}</b>
                <code>{url}</code>
                <AppIcon name="check" />
              </span>
            );
          })}
        </div>
        <aside>
          {Object.entries(data.domains || {}).map(([domain, count]) => (
            <span key={domain}>
              {domain}
              <b>{count}</b>
            </span>
          ))}
        </aside>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (tool.operation === "keyword-density") {
    const data = (result.data || {}) as {
      ranked?: Array<{ phrase?: string; count?: number; density?: number }>;
      wordCount?: number;
    };
    const ranked = data.ranked || [];
    const max = Math.max(1, ...ranked.map((item) => item.count || 0));
    return (
      <div className="text-result-workbench density-result-workbench">
        <header>
          <span>
            <AppIcon name="chart-square-bold-duotone" /> Keyword distribution
          </span>
          <em>{data.wordCount || 0} words</em>
        </header>
        <div>
          {ranked.slice(0, 12).map((item, index) => (
            <span key={`${item.phrase}-${index}`}>
              <b>{item.phrase}</b>
              <i>
                <em style={{ width: `${((item.count || 0) / max) * 100}%` }} />
              </i>
              <strong>{Number(item.density || 0).toFixed(1)}%</strong>
            </span>
          ))}
        </div>
        <aside>
          {ranked.slice(0, 8).map((item, index) => (
            <i
              key={`${item.phrase}-${index}`}
              style={{
                fontSize: `${0.7 + ((item.count || 0) / max) * 1.2}rem`,
              }}
            >
              {item.phrase}
            </i>
          ))}
        </aside>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (tool.operation === "remove-emojis") {
    const removed =
      (result.data as { removed?: string[] } | undefined)?.removed || [];
    return (
      <div className="text-result-workbench emoji-result-workbench">
        <section>
          <span className="eyebrow">Clean text</span>
          <p>{text}</p>
        </section>
        <div className="emoji-filter-result">
          <AppIcon name="filter-bold-duotone" size={42} />
          <i />
          <span>
            {removed.slice(0, 14).map((emoji, index) => (
              <b key={`${emoji}-${index}`}>{emoji}</b>
            ))}
          </span>
        </div>
        <aside>
          <strong>{removed.length}</strong>
          <small>removed code points</small>
          {details.slice(1).map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </aside>
      </div>
    );
  }
  if (tool.operation === "character-frequency") {
    const ranked =
      (result.data as { ranked?: Array<[string, number]> } | undefined)
        ?.ranked || [];
    const max = Math.max(1, ...ranked.map(([, count]) => count));
    return (
      <div className="text-result-workbench character-result-workbench">
        <header>
          <span>
            <AppIcon name="chart-square-bold-duotone" /> Character heatmap
          </span>
          <em>{details[0]}</em>
        </header>
        <div className="character-heatmap">
          {ranked.slice(0, 30).map(([character, count], index) => (
            <span
              key={`${character}-${index}`}
              style={{ "--heat": count / max } as CSSProperties}
            >
              <b>{character === " " ? "␠" : character}</b>
              <small>{count}</small>
            </span>
          ))}
        </div>
        <div className="character-bars">
          {ranked.slice(0, 10).map(([character, count], index) => (
            <span key={`${character}-${index}`}>
              <b>{character}</b>
              <i style={{ height: `${25 + (count / max) * 75}%` }} />
              <small>{count}</small>
            </span>
          ))}
        </div>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  if (tool.operation === "text-diff") {
    const lines = text.split("\n");
    return (
      <div className="text-result-workbench diff-result-workbench">
        <header>
          <span>
            <AppIcon name="window" /> Difference review
          </span>
          <em>{details[0]}</em>
        </header>
        <div>
          {lines.map((line, index) => (
            <span
              className={
                line.startsWith("+")
                  ? "added"
                  : line.startsWith("-")
                    ? "removed"
                    : "same"
              }
              key={`${line}-${index}`}
            >
              <b>
                {line.startsWith("+") ? "+" : line.startsWith("-") ? "−" : "·"}
              </b>
              <code>{line.slice(2)}</code>
            </span>
          ))}
        </div>
        <aside>
          <span className="added">
            <i />
            Added
          </span>
          <span className="removed">
            <i />
            Removed
          </span>
          <span>
            <i />
            Unchanged
          </span>
        </aside>
        <footer>{details.slice(1).join(" · ")}</footer>
      </div>
    );
  }
  return (
    <div className="text-result-workbench">
      <pre>{text}</pre>
    </div>
  );
}

function DocumentStructuredResult({
  tool,
  result,
}: {
  tool: ToolDefinition;
  result: ProcessResult;
}) {
  const text = result.text ?? "";
  const details = result.details ?? [];
  if (tool.operation === "word-counter")
    return (
      <div className="document-result-workbench word-counter-result-studio">
        <header>
          <span>
            <AppIcon name="document-text-bold-duotone" size={34} />
            <small>Document analysis</small>
            <strong>Writing dashboard</strong>
          </span>
          <em>Complete</em>
        </header>
        <div className="word-stat-grid">
          {details.slice(0, 6).map((detail, index) => {
            const [value, ...label] = detail.split(" ");
            return (
              <span key={`${detail}-${index}`}>
                <AppIcon
                  name={
                    index === 0
                      ? "document-text-bold-duotone"
                      : index === 1
                        ? "chart-square-bold-duotone"
                        : index === 2
                          ? "files"
                          : "clock-circle-bold-duotone"
                  }
                />
                <b>{value}</b>
                <small>{label.join(" ")}</small>
              </span>
            );
          })}
        </div>
        <article>{text}</article>
        <footer>
          <AppIcon name="shield" /> Analyzed locally in your browser
        </footer>
      </div>
    );
  if (tool.operation === "csv-to-json") {
    let data: Record<string, unknown>[] = [];
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) data = parsed;
    } catch {}
    const keys = Object.keys(data[0] || {}).slice(0, 6);
    return (
      <div className="document-result-workbench csv-json-result-studio">
        <header>
          <span>
            <AppIcon name="check" /> Mapping complete
          </span>
          <em>{data.length} objects</em>
        </header>
        <div className="json-object-result-tree">
          {data.slice(0, 4).map((item, index) => (
            <section key={index}>
              <b>{`{ record_${index + 1} }`}</b>
              {keys.map((key) => (
                <span key={key}>
                  <i>{key}</i>
                  <small>{JSON.stringify(item[key])}</small>
                </span>
              ))}
            </section>
          ))}
        </div>
        <footer>
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </footer>
      </div>
    );
  }
  if (
    ["json-to-csv", "sort-csv", "remove-empty-rows"].includes(tool.operation)
  ) {
    const rows = text
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 10)
      .map((line) => line.split(","));
    const columns = Math.max(1, ...rows.map((row) => row.length));
    return (
      <div
        className={`document-result-workbench table-result-studio result-${tool.operation}`}
      >
        <header>
          <span>
            <AppIcon
              name={
                tool.operation === "remove-empty-rows"
                  ? "filter-bold-duotone"
                  : tool.operation === "sort-csv"
                    ? "slider"
                    : "documents-bold-duotone"
              }
            />
            {tool.operation === "remove-empty-rows"
              ? "Clean rows"
              : tool.operation === "sort-csv"
                ? "Sorted table"
                : "Flattened CSV"}
          </span>
          <em>Ready</em>
        </header>
        <div
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(90px,1fr))`,
          }}
        >
          {rows.flatMap((row, rowIndex) =>
            Array.from({ length: columns }, (_, columnIndex) => (
              <span
                className={rowIndex === 0 ? "heading" : ""}
                key={`${rowIndex}-${columnIndex}`}
              >
                {row[columnIndex] ?? ""}
              </span>
            )),
          )}
        </div>
        <footer>
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </footer>
      </div>
    );
  }
  if (tool.operation === "markdown-to-html") {
    const rendered = text
      .replace(/<style[^]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return (
      <div className="document-result-workbench markdown-result-studio">
        <header>
          <span>
            <AppIcon name="code-square-bold-duotone" /> HTML source
          </span>
          <span>
            <AppIcon name="window" /> Rendered content
          </span>
        </header>
        <div>
          <CodeResult text={text} />
          <article>
            <h3>Rendered page</h3>
            <p>{rendered.slice(0, 520)}</p>
          </article>
        </div>
        <footer>
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </footer>
      </div>
    );
  }
  if (tool.operation === "html-to-text")
    return (
      <div className="document-result-workbench html-text-result-studio">
        <header>
          <AppIcon name="filter-bold-duotone" />
          <span>
            <small>DOM cleaned</small>
            <strong>Readable text extracted</strong>
          </span>
          <em>Scripts removed</em>
        </header>
        <article>
          {text.split(/\r?\n/).map((line, index) => (
            <p key={`${line}-${index}`}>{line}</p>
          ))}
        </article>
        <footer>
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </footer>
      </div>
    );
  if (tool.operation === "text-to-doc")
    return (
      <div className="document-result-workbench text-word-result-studio">
        <div className="word-file-badge">
          <AppIcon name="document-text-bold-duotone" size={42} />
          <span>
            <small>Microsoft Word</small>
            <strong>Real DOCX package</strong>
          </span>
          <AppIcon name="check" />
        </div>
        <article>
          <h2>{result.fileName?.replace(/\.docx$/i, "")}</h2>
          {text
            .split(/\r?\n/)
            .slice(0, 12)
            .map((line, index) => (
              <p key={`${line}-${index}`}>{line || " "}</p>
            ))}
          <footer>1</footer>
        </article>
        <footer>
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </footer>
      </div>
    );
  if (tool.operation === "word-frequency") {
    const ranked = text
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 12)
      .map((line) => {
        const match = line.match(/^(.*?):\s*(\d+)$/);
        return [match?.[1] || line, Number(match?.[2] || 1)] as const;
      });
    const max = ranked[0]?.[1] || 1;
    return (
      <div className="document-result-workbench frequency-result-studio">
        <header>
          <span>
            <AppIcon name="chart-square-bold-duotone" /> Frequency ranking
          </span>
          <em>{ranked.length} terms</em>
        </header>
        <div>
          <section>
            {ranked.map(([label, value], index) => (
              <span key={`${label}-${index}`}>
                <b>{index + 1}</b>
                <i>
                  <em>{label}</em>
                  <small
                    style={{ width: `${Math.max(10, (value / max) * 100)}%` }}
                  />
                </i>
                <strong>{value}</strong>
              </span>
            ))}
          </section>
          <aside>
            {ranked.slice(0, 8).map(([label, value]) => (
              <span key={label} style={{ fontSize: `${12 + value * 2}px` }}>
                {label}
              </span>
            ))}
          </aside>
        </div>
        <footer>
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </footer>
      </div>
    );
  }
  const invoiceData = result.data || {};
  return (
    <div className="document-result-workbench invoice-result-studio invoice-pdf-result">
      <header>
        <span>
          <small>PDF INVOICE</small>
          <strong>
            {String(invoiceData.currency || "")}{" "}
            {Number(invoiceData.total || 0).toFixed(2)}
          </strong>
        </span>
        <AppIcon name="bill-list-bold-duotone" size={44} />
      </header>
      <div className="invoice-result-summary">
        <span>
          <small>Subtotal</small>
          <b>{Number(invoiceData.subtotal || 0).toFixed(2)}</b>
        </span>
        <span>
          <small>Tax</small>
          <b>{Number(invoiceData.tax || 0).toFixed(2)}</b>
        </span>
        <span>
          <small>Paid</small>
          <b>{Number(invoiceData.paid || 0).toFixed(2)}</b>
        </span>
        <span className="balance">
          <small>Balance</small>
          <b>{Number(invoiceData.balance || 0).toFixed(2)}</b>
        </span>
      </div>
      <p>{text}</p>
      <footer>
        <span>
          <AppIcon name="shield" /> Prepared locally
        </span>
        <b>PDF READY</b>
      </footer>
    </div>
  );
}

function CalculatorResultDetails({ details }: { details: string[] }) {
  return (
    <div className="calculator-result-details">
      {details.map((detail, index) => (
        <span key={`${detail}-${index}`}>
          <AppIcon name={index === 0 ? "chart-square-bold-duotone" : index === 1 ? "clock-circle-bold-duotone" : "check"} />
          {detail}
        </span>
      ))}
    </div>
  );
}

function CalculatorStructuredResult({
  tool,
  result,
}: {
  tool: ToolDefinition;
  result: ProcessResult;
}) {
  const data = result.data || {};
  const details = result.details || [];
  const text = result.text || "";
  if (tool.operation === "age")
    return (
      <div className="calculator-result-workbench age-result-workbench">
        <header><span className="eyebrow">Exact age calculated</span><strong>{text}</strong></header>
        <div className="age-result-metrics">
          {[['years', 'Years'], ['months', 'Months'], ['days', 'Days']].map(([key, label]) => (
            <span key={key}><AppIcon name="calendar-bold-duotone" /><b>{Number(data[key] || 0)}</b><small>{label}</small></span>
          ))}
        </div>
        <div className="age-milestone-progress"><span><b>{Number(data.totalDays || 0).toLocaleString()}</b> days lived</span><i><b style={{ width: `${Number(data.milestoneProgress || 0)}%` }} /></i><em>{Number(data.milestone || 0).toLocaleString()} day milestone</em></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "percentage")
    return (
      <div className="calculator-result-workbench percentage-result-workbench">
        <header><span className="eyebrow">Formula solved</span><em>{String(data.mode || "of")}</em></header>
        <div className="percentage-result-equation"><span>{Number(data.value || 0).toLocaleString()}</span><i>→</i><strong>{text}</strong></div>
        <div className="percentage-result-scale"><i style={{ width: `${Math.min(100, Math.max(4, Math.abs(Number(data.result || 0))))}%` }} /></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "unit")
    return (
      <div className="calculator-result-workbench unit-result-workbench">
        <header><span className="eyebrow">Synchronized conversion</span><em>{String(data.category || "unit")}</em></header>
        <div className="unit-result-panels"><span><small>Source</small><b>{Number(data.value || 0).toLocaleString()}</b><em>{String(data.from || "")}</em></span><i><AppIcon name="restart" /></i><span className="target"><small>Converted</small><b>{Number(data.result || 0).toLocaleString(undefined, { maximumFractionDigits: Number(data.precision || 4) })}</b><em>{String(data.to || "")}</em></span></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "password")
    return (
      <div className="calculator-result-workbench password-result-workbench">
        <header><AppIcon name="shield" size={38} /><span><small>Security result</small><strong>{String(data.strength || "Strong")}</strong></span><em>{Number(data.entropy || 0)} bits</em></header>
        <code>{text}</code>
        <div className="password-result-meter"><i style={{ width: `${Math.min(100, Number(data.entropy || 0))}%` }} /></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "bmi") {
    const bmi = Number(data.bmi || 0);
    return (
      <div className="calculator-result-workbench bmi-result-workbench">
        <header><span className="eyebrow">BMI screening result</span><em>{String(data.units || "metric")}</em></header>
        <div className="bmi-result-dial" style={{ "--gauge-value": `${Math.min(100, Math.max(0, (bmi - 12) / 28 * 100))}%` } as CSSProperties}><span><small>BMI</small><strong>{bmi.toFixed(1)}</strong><b>{String(data.category || "")}</b></span></div>
        <div className="bmi-result-range"><span>Under</span><span>Healthy</span><span>Over</span><span>High</span></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  }
  if (tool.operation === "loan") {
    const schedule = (Array.isArray(data.schedule) ? data.schedule : []) as Array<{ month?: number; balance?: number }>;
    const maxBalance = Math.max(1, ...schedule.map((item) => Number(item.balance || 0)));
    return (
      <div className="calculator-result-workbench loan-result-workbench">
        <header><span className="eyebrow">Payment plan</span><strong>{text}</strong><em>{Number(data.monthsSaved || 0)} months saved</em></header>
        <div className="loan-result-chart">{schedule.map((item, index) => <span key={`${item.month}-${index}`}><i style={{ height: `${Math.max(4, Number(item.balance || 0) / maxBalance * 100)}%` }} /><small>M{item.month}</small></span>)}</div>
        <div className="loan-saving-callout"><AppIcon name="chart-square-bold-duotone" /><span><small>Interest saved</small><strong>{Number(data.interestSaved || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></span></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  }
  if (tool.operation === "compound-interest") {
    const timeline = (Array.isArray(data.timeline) ? data.timeline : []) as Array<{ year?: number; total?: number; contributed?: number; growth?: number }>;
    const maximum = Math.max(1, ...timeline.map((item) => Number(item.total || 0)));
    return (
      <div className="calculator-result-workbench compound-result-workbench">
        <header><span className="eyebrow">Projected portfolio</span><strong>{text}</strong></header>
        <div className="compound-result-chart">{timeline.slice(-12).map((item) => <span key={item.year}><i className="base" style={{ height: `${Number(item.contributed || 0) / maximum * 100}%` }} /><i className="growth" style={{ height: `${Number(item.growth || 0) / maximum * 100}%` }} /><small>Y{item.year}</small></span>)}</div>
        <footer><span><i className="legend-contribution" />Contributed {Number(data.contributed || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span><span><i className="legend-growth" />Growth {Number(data.growth || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></footer>
        <CalculatorResultDetails details={details} />
      </div>
    );
  }
  if (tool.operation === "tip")
    return (
      <div className="calculator-result-workbench tip-result-workbench">
        <article><header><span><small>Split receipt</small><strong>{Number(data.people || 1)} guests</strong></span><AppIcon name="check" /></header><p><span>Bill</span><b>{Number(data.bill || 0).toFixed(2)}</b></p><p><span>Tip · {Number(data.tipPercent || 0)}%</span><b>{Number(data.tip || 0).toFixed(2)}</b></p><i /><p className="total"><span>Total</span><b>{Number(data.total || 0).toFixed(2)}</b></p><footer><span>Each person</span><strong>{Number(data.perPerson || 0).toFixed(2)}</strong></footer></article>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "discount")
    return (
      <div className="calculator-result-workbench discount-result-workbench">
        <header><span className="eyebrow">Savings unlocked</span><strong>{text}</strong></header>
        <div className="discount-result-tags"><span><small>Original</small><b>{Number(data.price || 0).toFixed(2)}</b></span><i>−{Number(data.rate || 0)}%</i><i>−{Number(data.secondRate || 0)}%</i><span className="sale"><small>Before tax</small><b>{Number(data.discountedPrice || 0).toFixed(2)}</b></span></div>
        <div className="discount-saving-banner"><AppIcon name="check" /><span><small>Total savings</small><strong>{Number(data.savings || 0).toFixed(2)}</strong></span><em>{Number(data.effectiveRate || 0).toFixed(1)}% effective</em></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "vat")
    return (
      <div className="calculator-result-workbench vat-result-workbench">
        <article><header><span className="eyebrow">VAT breakdown</span><em>{String(data.currency || "USD")}</em></header><p><span>Net</span><b>{Number(data.net || 0).toFixed(Number(data.precision || 2))}</b></p><p><span>VAT · {Number(data.rate || 0)}%</span><b>{Number(data.vat || 0).toFixed(Number(data.precision || 2))}</b></p><i /><p className="total"><span>Gross</span><strong>{Number(data.gross || 0).toFixed(Number(data.precision || 2))}</strong></p><footer>{data.add ? "VAT added" : "VAT extracted"}</footer></article>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "fuel-cost")
    return (
      <div className="calculator-result-workbench fuel-result-workbench">
        <header><span className="eyebrow">Trip estimate ready</span><strong>{text}</strong></header>
        <div className="fuel-result-route"><span><AppIcon name="home" /><b>Start</b></span><i /><em>{Number(data.distance || 0).toLocaleString()} km</em><i /><span><AppIcon name="global" /><b>Finish</b></span></div>
        <div className="fuel-result-metrics"><span><small>Liters</small><b>{Number(data.liters || 0).toFixed(2)}</b></span><span><small>Total</small><b>{Number(data.cost || 0).toFixed(2)}</b></span><span><small>Per person</small><b>{Number(data.perPassenger || 0).toFixed(2)}</b></span></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "calories") {
    const macros = (data.macros || {}) as Record<string, unknown>;
    return (
      <div className="calculator-result-workbench calorie-result-workbench">
        <header><span className="eyebrow">Daily target</span><em>{String(data.goal || "maintain")}</em></header>
        <div className="calorie-result-ring" style={{ "--calorie-value": `${Math.min(100, Number(data.target || 0) / 32)}%` } as CSSProperties}><span><strong>{Math.round(Number(data.target || 0)).toLocaleString()}</strong><small>kcal / day</small></span></div>
        <div className="macro-result-grid"><span><b>{Number(macros.protein || 0)}g</b><small>Protein</small></span><span><b>{Number(macros.fat || 0)}g</b><small>Fat</small></span><span><b>{Number(macros.carbs || 0)}g</b><small>Carbs</small></span></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  }
  if (tool.operation === "pace") {
    const splits = (Array.isArray(data.splits) ? data.splits : []) as Array<{ lap?: number; distance?: number; minutes?: number }>;
    return (
      <div className="calculator-result-workbench pace-result-workbench">
        <header><span className="eyebrow">Race pace ready</span><strong>{text}</strong><em>{Number(data.speed || 0).toFixed(2)} km/h</em></header>
        <div className="pace-result-track"><i /><i /><i /><span><AppIcon name="check" /></span></div>
        <div className="split-result-table">{splits.slice(0, 8).map((split) => <span key={split.lap}><b>Lap {split.lap}</b><i style={{ width: `${Math.min(100, 50 + Number(split.lap || 0) * 5)}%` }} /><em>{Number(split.minutes || 0).toFixed(1)}m</em></span>)}</div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  }
  if (tool.operation === "sleep") {
    const recommendations = (Array.isArray(data.recommendations) ? data.recommendations : []) as Array<{ cycles?: number; minutes?: number; time?: string }>;
    return (
      <div className="calculator-result-workbench sleep-result-workbench">
        <header><span className="eyebrow">Sleep windows</span><strong>{data.mode === "bed" ? "Wake-up choices" : "Bedtime choices"}</strong></header>
        <div className="sleep-result-cards">{recommendations.map((item, index) => <span className={index === 1 ? "recommended" : ""} key={`${item.time}-${item.cycles}`}><AppIcon name={index === 1 ? "moon" : "clock-circle-bold-duotone"} /><small>{item.cycles} cycles · {Number(item.minutes || 0) / 60}h</small><strong>{item.time}</strong>{index === 1 ? <em>Recommended</em> : null}</span>)}</div>
        <div className="sleep-result-timeline">{Array.from({ length: Number(data.preferredCycles || 5) }, (_, index) => <i key={index}><b>{index + 1}</b></i>)}</div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  }
  if (tool.operation === "time-duration")
    return (
      <div className="calculator-result-workbench duration-result-workbench">
        <header><span className="eyebrow">Net duration</span><strong>{text}</strong><em>{data.overnight ? "Next day" : "Same day"}</em></header>
        <div className="duration-result-line"><span><small>Start</small><b>{Math.floor(Number(data.start || 0) / 60).toString().padStart(2, "0")}:{(Number(data.start || 0) % 60).toString().padStart(2, "0")}</b></span><i><b style={{ left: `${Math.min(90, Math.max(10, Number(data.breakMinutes || 0) / Math.max(1, Number(data.grossDuration || 1)) * 100))}%` }} /></i><span><small>Finish</small><b>{Math.floor(Number(data.end || 0) % 1440 / 60).toString().padStart(2, "0")}:{(Number(data.end || 0) % 60).toString().padStart(2, "0")}</b></span></div>
        <div className="duration-result-metrics"><span><small>Gross</small><b>{Number(data.grossDuration || 0)} min</b></span><span><small>Break</small><b>−{Number(data.breakMinutes || 0)} min</b></span><span><small>Net</small><b>{Number(data.duration || 0)} min</b></span></div>
        <CalculatorResultDetails details={details} />
      </div>
    );
  if (tool.operation === "invoice-total")
    return (
      <div className="calculator-result-workbench invoice-total-result-workbench">
        <article><header><span><small>Invoice summary</small><strong>{String(data.currency || "USD")}</strong></span><AppIcon name="fileCheck" /></header><p><span>Subtotal</span><b>{Number(data.subtotal || 0).toFixed(2)}</b></p><p><span>Discount</span><b>−{Number(data.discount || 0).toFixed(2)}</b></p><p><span>Tax</span><b>{Number(data.tax || 0).toFixed(2)}</b></p><p><span>Fees</span><b>{Number(data.shipping || 0).toFixed(2)}</b></p><i /><p className="total"><span>Total</span><strong>{Number(data.total || 0).toFixed(2)}</strong></p><footer><span>Paid {Number(data.amountPaid || 0).toFixed(2)}</span><b>{Number(data.balance || 0) < 0 ? `Credit ${Math.abs(Number(data.balance || 0)).toFixed(2)}` : `Due ${Number(data.balance || 0).toFixed(2)}`}</b></footer></article>
        <CalculatorResultDetails details={details} />
      </div>
    );
  return (
    <div className="calculator-result-workbench">
      <strong>{text}</strong>
      <CalculatorResultDetails details={details} />
    </div>
  );
}

function SocialResultDetails({ details }: { details: string[] }) {
  return <div className="social-result-details">{details.map((detail, index) => <span key={`${detail}-${index}`}><AppIcon name={index === 0 ? "check" : index === 1 ? "chart-square-bold-duotone" : "shield"} />{detail}</span>)}</div>;
}

function SocialStructuredResult({ tool, result }: { tool: ToolDefinition; result: ProcessResult }) {
  const data = result.data || {};
  const details = result.details || [];
  const text = result.text || "";
  if (tool.operation === "tweet-counter") {
    const thread = (Array.isArray(data.thread) ? data.thread : [text]) as string[];
    const count = Number(data.weightedCharacters || 0);
    return <div className="social-result-workbench x-counter-result"><header><span className="eyebrow">Weighted X count</span><strong>{count} / 280</strong><em>{Number(data.remaining || 0) >= 0 ? `${data.remaining} left` : `${thread.length} posts`}</em></header><div className="x-result-layout"><article><header><i /><span><b>Your post</b><small>Preview</small></span></header><p>{thread[0]}</p><footer><AppIcon name="heart" /><AppIcon name="send" /><b>{count}</b></footer></article><aside>{thread.slice(0, 4).map((post, index) => <span key={index}><b>{index + 1}</b><p>{post}</p></span>)}</aside></div><SocialResultDetails details={details} /></div>;
  }
  if (tool.operation === "linkedin-format") {
    const paragraphs = (Array.isArray(data.paragraphs) ? data.paragraphs : text.split(/\n\n/)) as string[];
    return <div className="social-result-workbench linkedin-result"><header><span className="eyebrow">LinkedIn post ready</span><em>{String(data.preview || "desktop")}</em></header><article className="linkedin-post-card"><header><i /><span><b>Professional profile</b><small>Now · Public</small></span><AppIcon name="global" /></header>{paragraphs.slice(0, 6).map((paragraph, index) => <p className={index === Number(data.hookLines || 3) ? "after-fold" : ""} key={index}>{paragraph}</p>)}{data.cta ? <strong>{String(data.cta)}</strong> : null}<footer><span><AppIcon name="heart" /> React</span><span><AppIcon name="send" /> Share</span></footer></article><SocialResultDetails details={details} /></div>;
  }
  if (tool.operation === "social-format")
    return <div className={`social-result-workbench multi-platform-result platform-${String(data.platform || "instagram")}`}><header><span className="eyebrow">Platform-formatted post</span><strong>{String(data.platform || "instagram")}</strong><em>{Number(data.limit || 0).toLocaleString()} max</em></header><div className="platform-result-tabs">{["instagram", "linkedin", "x", "facebook"].map((platform) => <span className={data.platform === platform ? "active" : ""} key={platform}>{platform}</span>)}</div><article><header><i /><span><b>Your profile</b><small>Ready to preview</small></span></header>{text.split(/\n/).filter(Boolean).slice(0, 10).map((line, index) => <p key={index}>{line}</p>)}<footer><AppIcon name="heart" /><AppIcon name="send" /><AppIcon name="archive" /></footer></article><SocialResultDetails details={details} /></div>;
  if (tool.operation === "hashtag-generator") {
    const tags = (Array.isArray(data.tags) ? data.tags : []) as Array<{ tag?: string; score?: number; cluster?: string }>;
    return <div className="social-result-workbench hashtag-result"><header><span className="eyebrow">Hashtag relevance map</span><strong>{tags.length} tags</strong><em>{String(data.strategy || "mixed")}</em></header><div className="hashtag-cluster-board">{["broad", "focused", "niche"].map((cluster) => <section key={cluster}><h3>{cluster}</h3>{tags.filter((item) => item.cluster === cluster).map((item, index) => <span key={`${item.tag}-${index}`}><b>{item.tag}</b><i><em style={{ width: `${Number(item.score || 0)}%` }} /></i><small>{item.score}%</small></span>)}</section>)}</div><SocialResultDetails details={details} /></div>;
  }
  if (tool.operation === "youtube-titles") {
    const titles = (Array.isArray(data.titles) ? data.titles : []) as Array<{ title?: string; length?: number; score?: number }>;
    return <div className="social-result-workbench youtube-title-result"><header><span className="eyebrow">Ranked title studio</span><strong>{titles.length} scored options</strong><em>{String(data.pattern || "balanced")}</em></header><div className="title-score-list">{titles.map((item, index) => <article key={`${item.title}-${index}`}><b>{index + 1}</b><span><strong>{item.title}</strong><small>{item.length} characters</small></span><em>{item.score}</em></article>)}</div><SocialResultDetails details={details} /></div>;
  }
  if (tool.operation === "instagram-captions")
    return <div className="social-result-workbench caption-result"><header><span className="eyebrow">Caption anatomy</span><em>{String(data.tone || "friendly")}</em></header><div className="caption-result-layout"><article><header><i /><span><b>Your post</b><small>Caption preview</small></span></header><div className="caption-image-placeholder"><AppIcon name="gallery-wide-bold-duotone" /></div><p><strong>{String(data.hook || "")}</strong></p><p>{String(data.body || "").split(/\n\n/).slice(1).join(" ")}</p><footer>{String(data.tags || "")}</footer></article><aside><span><small>Hook</small><b>{String(data.hookStyle || "question")}</b></span><span><small>CTA</small><b>{String(data.ctaMode || "comment")}</b></span><span><small>Alt text</small><b>{data.altText ? "Prepared" : "Skipped"}</b></span></aside></div><SocialResultDetails details={details} /></div>;
  if (tool.operation === "social-bio") {
    const bios = (Array.isArray(data.bios) ? data.bios : []) as Array<{ bio?: string; length?: number; remaining?: number }>;
    return <div className="social-result-workbench bio-result"><header><span className="eyebrow">Profile bio options</span><strong>{String(data.platform || "instagram")}</strong><em>{Number(data.limit || 0)} max</em></header><div className="bio-result-grid">{bios.map((item, index) => <article key={index}><header><i /><span><b>Profile {index + 1}</b><small>{item.length} characters</small></span></header><p>{item.bio}</p><footer><span>{item.remaining} remaining</span><AppIcon name="check" /></footer></article>)}</div><SocialResultDetails details={details} /></div>;
  }
  if (tool.operation === "whatsapp-link")
    return <div className="social-result-workbench whatsapp-result"><header><span className="eyebrow">Click-to-chat ready</span><strong>{String(data.phoneMasked || "")}</strong><em>{String(data.openMode || "app")}</em></header><div className="whatsapp-result-layout"><div className="chat-phone"><header><i /><span><b>New chat</b><small>{String(data.phoneMasked || "")}</small></span></header><main><p>{String(data.message || "")}</p></main><footer><span /><AppIcon name="send" /></footer></div>{result.previewUrl ? <div className="whatsapp-qr-card"><img src={result.previewUrl} alt="Scannable WhatsApp chat link QR code" /><span>Scan to chat</span></div> : <a href={text} target="_blank" rel="noreferrer"><AppIcon name="arrowRight" />Open chat</a>}</div><SocialResultDetails details={details} /></div>;
  if (tool.operation === "viral-hooks") {
    const hooks = (Array.isArray(data.hooks) ? data.hooks : []) as Array<{ hook?: string; score?: number; framework?: string }>;
    return <div className="social-result-workbench hook-result"><header><span className="eyebrow">Swipeable hook deck</span><strong>{hooks.length} cards</strong><em>{String(data.tone || "direct")}</em></header><div className="hook-card-carousel">{hooks.slice(0, 5).map((item, index) => <article style={{ "--hook-index": index } as CSSProperties} key={index}><span>{item.framework}</span><p>{item.hook}</p><footer><b>{item.score}</b><small>hook score</small></footer></article>)}</div><SocialResultDetails details={details} /></div>;
  }
  if (tool.operation === "username-generator") {
    const usernames = (Array.isArray(data.usernames) ? data.usernames : []) as Array<{ username?: string; length?: number; readability?: string }>;
    return <div className="social-result-workbench username-result"><header><span className="eyebrow">Readable username set</span><strong>{usernames.length} ideas</strong><em>No availability claim</em></header><div className="username-profile-list">{usernames.map((item, index) => <article key={index}><i>{String(item.username || "?").slice(0, 1).toUpperCase()}</i><span><b>@{item.username}</b><small>{item.length} chars · {item.readability} readability</small></span><AppIcon name="copy" /></article>)}</div><SocialResultDetails details={details} /></div>;
  }
  if (["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(tool.operation))
    return <div className={`social-result-workbench embed-result platform-${String(data.platform || "social").toLowerCase()}`}><header><span className="eyebrow">Official embed code ready</span><strong>{String(data.platform || "Social")}</strong><em>{Number(data.width || 500)}px · {String(data.theme || "light")}</em></header><div className="embed-result-layout"><div className="embed-browser-preview"><header><i /><i /><i /><span>{String(data.platform || "Social")} public post</span></header><main><div className="embed-profile-placeholder"><i /><span><b /><small /></span></div><div className="embed-media-placeholder"><AppIcon name={tool.operation === "tiktok-embed" ? "video-frame-play-horizontal-bold-duotone" : "gallery-wide-bold-duotone"} /></div><footer><AppIcon name="heart" /><AppIcon name="send" /></footer></main></div><div className="embed-code-pane"><header><AppIcon name="code-square-bold-duotone" />HTML</header><pre>{text.slice(0, 520)}</pre></div></div><SocialResultDetails details={details} /></div>;
  if (tool.operation === "instagram-link-clean") {
    const removed = (Array.isArray(data.removedParameters) ? data.removedParameters : []) as string[];
    return <div className="social-result-workbench link-clean-result"><header><span className="eyebrow">Canonical link ready</span><strong>{removed.length} trackers removed</strong></header><div className="link-diff-result"><section><small>Original URL</small><code>{String(data.original || "")}</code>{removed.map((parameter) => <span key={parameter}>− {parameter}</span>)}</section><i><AppIcon name="arrowRight" /></i><section className="clean"><small>Clean URL</small><code>{text}</code><span><AppIcon name="check" />Canonical source</span></section></div><SocialResultDetails details={details} /></div>;
  }
  if (tool.operation === "social-share-link")
    return <div className="social-result-workbench share-link-result"><header><span className="eyebrow">Share action ready</span><strong>{String(data.platform || "social")}</strong><em>{String(data.preview || "dialog")}</em></header><div className="share-dialog-result"><header><i /><span><b>Share this page</b><small>{String(data.platform || "social")}</small></span><AppIcon name="close" /></header><p>{String(data.message || "")}</p><code>{String(data.url || "")}</code><a href={text} target={data.openNewTab ? "_blank" : undefined} rel="noreferrer"><AppIcon name="send" />Open share dialog</a></div><SocialResultDetails details={details} /></div>;
  return <div className="social-result-workbench"><strong>{text}</strong><SocialResultDetails details={details} /></div>;
}

function StructuredReferenceResult({
  tool,
  result,
}: {
  tool: ToolDefinition;
  result: ProcessResult;
}) {
  const text = result.text ?? "";
  const details = result.details ?? [];
  if (tool.category === "career")
    return <CareerStructuredResult tool={tool} result={result} />;
  if (tool.category === "calculators")
    return <CalculatorStructuredResult tool={tool} result={result} />;
  if (tool.category === "social")
    return <SocialStructuredResult tool={tool} result={result} />;
  if (tool.category === "document")
    return <DocumentStructuredResult tool={tool} result={result} />;
  if (tool.operation === "webpage-to-pdf" && result.previewUrl)
    return (
      <div className="webpage-pdf-result">
        <div className="webpage-print-preview">
          <header>
            <i />
            <i />
            <i />
            <span>{new URL(result.previewUrl).hostname}</span>
          </header>
          <main>
            <div className="web-hero-placeholder" />
            <i />
            <i />
            <section>
              <span />
              <span />
              <span />
            </section>
          </main>
          <div className="print-page-guides">
            <i />
            <i />
            <i />
          </div>
        </div>
        <div className="webpage-pdf-result-copy">
          <span className="eyebrow">Print workflow ready</span>
          <h2>Open the webpage and save as PDF</h2>
          <p>
            Your selected page setup is summarized below. The browser print
            dialog performs the final PDF export honestly.
          </p>
          <div className="result-details">
            {details.map((detail) => (
              <span key={detail}>
                <AppIcon name="check" />
                {detail}
              </span>
            ))}
          </div>
          <a href={result.previewUrl} target="_blank" rel="noreferrer">
            <AppIcon name="arrowRight" />
            Open print-ready webpage
          </a>
        </div>
      </div>
    );
  if (tool.operation === "qr" && result.previewUrl)
    return (
      <div className="qr-result-studio">
        <div className="qr-frame">
          <img src={result.previewUrl} alt="Generated QR code" />
        </div>
        <span className="eyebrow">Scan-ready result</span>
        <h2>Your QR code is ready</h2>
        <p>Use the crisp code in print or digital layouts.</p>
        <div className="result-details">
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </div>
      </div>
    );
  if (tool.category === "developer")
    return <DeveloperStructuredResult tool={tool} result={result} />;
  if (tool.category === "text")
    return <TextStructuredResult tool={tool} result={result} />;
  if (tool.operation === "youtube-thumbnail" && result.previewUrl)
    return (
      <div className="thumbnail-result-studio">
        <img src={result.previewUrl} alt="YouTube thumbnail" />
        <div>
          <span>
            <AppIcon name="check" />
            Maximum available resolution
          </span>
          <strong>Public thumbnail ready</strong>
        </div>
      </div>
    );
  if (tool.operation === "youtube-video-preview" && result.previewUrl) {
    const watchUrl =
      typeof result.data?.watchUrl === "string"
        ? result.data.watchUrl
        : "https://www.youtube.com";
    return (
      <div className="youtube-preview-studio">
        <div className="youtube-preview-image">
          <img src={result.previewUrl} alt="YouTube video thumbnail" />
          <span>
            <AppIcon
              name="video-frame-play-horizontal-bold-duotone"
              size={34}
            />
          </span>
        </div>
        <div className="youtube-preview-copy">
          <span className="eyebrow">Official public preview</span>
          <h2>{text}</h2>
          <p>{details[0]}</p>
          <div className="result-details">
            {details.slice(1).map((detail) => (
              <span key={detail}>
                <AppIcon name="check" />
                {detail}
              </span>
            ))}
          </div>
          <a href={watchUrl} target="_blank" rel="noreferrer">
            Watch on YouTube <AppIcon name="arrowRight" />
          </a>
        </div>
      </div>
    );
  }
  if (
    tool.operation === "stream-download" &&
    result.data?.manifest &&
    typeof result.data.manifest === "object"
  ) {
    const manifest = result.data.manifest as {
      kind?: string;
      variants?: Array<Record<string, unknown>>;
      audioTracks?: Array<Record<string, unknown>>;
      subtitleTracks?: Array<Record<string, unknown>>;
      segmentCount?: number;
      targetDuration?: number;
      version?: string;
      live?: boolean;
    };
    const variants = Array.isArray(manifest.variants) ? manifest.variants : [];
    const audioTracks = Array.isArray(manifest.audioTracks)
      ? manifest.audioTracks
      : [];
    const subtitleTracks = Array.isArray(manifest.subtitleTracks)
      ? manifest.subtitleTracks
      : [];
    const actionUrl = String(result.data.actionUrl ?? "");
    return (
      <div className="stream-manifest-result">
        <header>
          <span>
            <AppIcon name="document-text-bold-duotone" />
            <span>
              <small>Parsed HLS manifest</small>
              <strong>{text}</strong>
            </span>
          </span>
          <em>{manifest.live ? "Live / event" : "On demand"}</em>
        </header>
        <div className="manifest-result-summary">
          <span>
            <AppIcon name="window" />
            <small>Renditions</small>
            <strong>{variants.length || manifest.segmentCount || 0}</strong>
          </span>
          <span>
            <AppIcon name="music-notes-bold-duotone" />
            <small>Audio groups</small>
            <strong>{audioTracks.length}</strong>
          </span>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Subtitles</small>
            <strong>{subtitleTracks.length}</strong>
          </span>
          <span>
            <AppIcon name="settings" />
            <small>HLS version</small>
            <strong>{manifest.version || "Unknown"}</strong>
          </span>
        </div>
        <div className="manifest-result-tree">
          {(variants.length
            ? variants.slice(0, 5)
            : [
                {
                  resolution: "Media playlist",
                  bandwidth: manifest.targetDuration
                    ? `${manifest.targetDuration}s target`
                    : "Adaptive source",
                  codecs: `${manifest.segmentCount || 0} segments`,
                },
              ]
          ).map((variant, index) => (
            <span key={`${String(variant.resolution)}-${index}`}>
              <i>{index + 1}</i>
              <b>{String(variant.resolution || "Adaptive")}</b>
              <small>
                {typeof variant.bandwidth === "number"
                  ? `${Math.round(variant.bandwidth / 1000)} kbps`
                  : String(variant.bandwidth || "Bandwidth not declared")}
              </small>
              <em>{String(variant.codecs || "Codec not declared")}</em>
            </span>
          ))}
        </div>
        <footer>
          <span>
            <AppIcon name="shield" /> Metadata inspected; segments were not
            copied.
          </span>
          {actionUrl ? (
            <a href={actionUrl} target="_blank" rel="noreferrer">
              Open authorized playlist <AppIcon name="arrowRight" />
            </a>
          ) : null}
        </footer>
      </div>
    );
  }
  if (isMediaDownloadOperation(tool.operation)) {
    const platform =
      typeof result.data?.platform === "string"
        ? result.data.platform
        : "Media";
    const actionUrl =
      typeof result.data?.actionUrl === "string" ? result.data.actionUrl : "";
    const downloadUrl =
      typeof result.data?.downloadUrl === "string"
        ? result.data.downloadUrl
        : "";
    const actionLabel =
      typeof result.data?.actionLabel === "string"
        ? result.data.actionLabel
        : "Open source";
    const rightsNotice =
      typeof result.data?.rightsNotice === "string"
        ? result.data.rightsNotice
        : "Download only media you own or have permission to save.";
    const directDownload = result.data?.directDownload === true;
    return (
      <div className={`media-download-result media-result-${tool.operation}`}>
        <div className="media-download-preview">
          {result.previewUrl ? (
            <img src={result.previewUrl} alt={`${platform} media preview`} />
          ) : (
            <div className="media-download-placeholder">
              <img src={tool.artwork} alt="" />
              <span>
                <AppIcon name={getToolIcon(tool)} size={32} />
              </span>
            </div>
          )}
          <em>
            <AppIcon name={directDownload ? "download" : "check"} />
            {directDownload ? "Direct file ready" : "Source validated"}
          </em>
        </div>
        <div className="media-download-copy">
          <span className="eyebrow">{platform} workflow</span>
          <h2>{text}</h2>
          <p>{rightsNotice}</p>
          <div className="result-details">
            {details.map((detail) => (
              <span key={detail}>
                <AppIcon name="check" />
                {detail}
              </span>
            ))}
          </div>
          {downloadUrl ? (
            <a className="media-primary-action" href={downloadUrl}>
              <AppIcon name="download" />
              {actionLabel}
            </a>
          ) : actionUrl ? (
            <a
              className="media-primary-action"
              href={actionUrl}
              target="_blank"
              rel="noreferrer"
            >
              <AppIcon name="arrowRight" />
              {actionLabel}
            </a>
          ) : null}
          <small>
            <AppIcon name="shield" />
            No account credentials are requested or stored.
          </small>
        </div>
      </div>
    );
  }
  if (
    ["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(
      tool.operation,
    )
  )
    return (
      <div className="embed-result-studio">
        <header>
          <span>
            <AppIcon name={getToolIcon(tool)} size={34} />
            <span>
              <small>Validated public URL</small>
              <strong>
                {String(result.data?.platform ?? "Social")} embed is ready
              </strong>
            </span>
          </span>
          <em>
            <AppIcon name="check" />
            Valid
          </em>
        </header>
        <CodeResult text={text} />
        <div className="result-details">
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </div>
      </div>
    );
  if (
    [
      "instagram-link-clean",
      "social-share-link",
      "youtube-timestamp-link",
    ].includes(tool.operation)
  )
    return (
      <div className="link-result-studio">
        <span className="link-result-icon">
          <AppIcon name="link-circle-bold-duotone" size={42} />
        </span>
        <span className="eyebrow">Clean link ready</span>
        <h2>{tool.title}</h2>
        <a href={text} target="_blank" rel="noreferrer">
          {text}
        </a>
        <div className="result-details">
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </div>
      </div>
    );
  if (tool.category === "social")
    return (
      <div className="social-result-studio">
        <div className="social-profile-row">
          <span>N</span>
          <div>
            <strong>Your formatted content</strong>
            <small>Preview · ready to publish</small>
          </div>
          <AppIcon name="check" />
        </div>
        <div className="social-post-preview">
          {text
            .split("\n")
            .filter(Boolean)
            .slice(0, 12)
            .map((line, index) => (
              <p key={`${line}-${index}`}>{line}</p>
            ))}
        </div>
        <div className="social-metrics">
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="hashtag-square-bold-duotone" />
              {detail}
            </span>
          ))}
        </div>
      </div>
    );
  if (tool.operation === "word-counter")
    return (
      <div className="word-counter-result-studio">
        <header>
          <span>
            <AppIcon name="document-text-bold-duotone" size={34} />
            <small>Document analysis</small>
            <strong>Writing dashboard</strong>
          </span>
          <em>Live result</em>
        </header>
        <div className="word-stat-grid">
          {details.slice(0, 4).map((detail, index) => {
            const [value, ...label] = detail.split(" ");
            return (
              <span key={detail}>
                <AppIcon
                  name={
                    index === 0
                      ? "document-text-bold-duotone"
                      : index === 1
                        ? "chart-square-bold-duotone"
                        : index === 2
                          ? "files"
                          : "clock-circle-bold-duotone"
                  }
                />
                <b>{value}</b>
                <small>{label.join(" ")}</small>
              </span>
            );
          })}
        </div>
        <article>{text}</article>
        <footer>
          <AppIcon name="shield" />
          Analyzed locally in your browser
        </footer>
      </div>
    );
  if (tool.operation === "case-convert") {
    const lower = text.toLowerCase();
    const variants = [
      { label: "UPPER CASE", value: text.toUpperCase() },
      { label: "lower case", value: lower },
      {
        label: "Title Case",
        value: lower.replace(/\b\w/g, (letter) => letter.toUpperCase()),
      },
      {
        label: "Sentence case",
        value: lower.replace(/(^\s*\w|[.!?]\s+\w)/g, (letter) =>
          letter.toUpperCase(),
        ),
      },
    ];
    return (
      <div className="case-result-studio">
        <header>
          <span>
            <AppIcon name="magic" />
            <small>Converted output</small>
            <strong>Four useful case styles</strong>
          </span>
          <em>{text.length} characters</em>
        </header>
        {variants.map((variant) => (
          <div key={variant.label}>
            <span>
              <small>{variant.label}</small>
              <strong>{variant.value}</strong>
            </span>
            <AppIcon name="clipboard" />
          </div>
        ))}
        <footer>
          <AppIcon name="check" />
          Ready to copy or download
        </footer>
      </div>
    );
  }
  if (tool.operation === "csv-view") {
    const rows = text
      .split("\n")
      .filter(Boolean)
      .map((row) => row.split(/\s+\|\s+/));
    return (
      <div className="csv-result-studio">
        <header>
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Structured table</small>
            <strong>CSV Viewer</strong>
          </span>
          <em>{rows.length} rows</em>
        </header>
        <div
          className="csv-result-grid"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, rows[0]?.length ?? 1)}, minmax(110px,1fr))`,
          }}
        >
          {rows.flatMap((row, rowIndex) =>
            row.map((cell, cellIndex) => (
              <span
                className={rowIndex === 0 ? "heading" : ""}
                key={`${rowIndex}-${cellIndex}`}
              >
                {cell}
              </span>
            )),
          )}
        </div>
        <footer>
          <AppIcon name="shield" />
          Table rendered locally
        </footer>
      </div>
    );
  }
  if (tool.operation === "color-convert")
    return (
      <div className="color-result-studio">
        <div
          className="color-swatch"
          style={{
            background: text.match(/#[0-9A-Fa-f]{6}/)?.[0] ?? "#6d3ce7",
          }}
        />
        <span className="eyebrow">Converted color</span>
        <h2>{text}</h2>
        <div className="color-values">
          {details.map((detail) => (
            <span key={detail}>{detail}</span>
          ))}
        </div>
      </div>
    );
  if (
    [
      "json-format",
      "base64",
      "url-encode",
      "html-minify",
      "css-minify",
      "csv-view",
      "jwt-decode",
      "xml-format",
      "sql-format",
      "regex-test",
      "csv-to-json",
      "json-to-csv",
      "markdown-to-html",
    ].includes(tool.operation)
  )
    return (
      <div className="developer-result-studio">
        <div className="validity-banner">
          <AppIcon name="check" />
          Valid {tool.title} output
        </div>
        <CodeResult text={text} />
        <div className="result-details">
          {details.map((detail) => (
            <span key={detail}>
              <AppIcon name="check" />
              {detail}
            </span>
          ))}
        </div>
      </div>
    );
  if (tool.operation === "invoice")
    return (
      <div className="invoice-result-studio">
        <header>
          <span>
            <small>INVOICE</small>
            <strong>Nextgen DLM</strong>
          </span>
          <AppIcon name="bill-list-bold-duotone" size={44} />
        </header>
        <div>
          <small>Summary</small>
          <strong>{text}</strong>
        </div>
        <footer>
          <span>Prepared locally</span>
          <b>READY</b>
        </footer>
      </div>
    );
  return (
    <div className="text-result-studio">
      <span className="result-check">
        <AppIcon name="check" />
      </span>
      <span className="eyebrow">Finished output</span>
      <h2>{result.message}</h2>
      {text ? <pre>{text}</pre> : null}
      <div className="result-details">
        {details.map((detail) => (
          <span key={detail}>
            <AppIcon name="check" />
            {detail}
          </span>
        ))}
      </div>
    </div>
  );
}

function DocumentStructuredEmpty({
  tool,
  values,
}: {
  tool: ToolDefinition;
  values: Values;
}) {
  const input = String(values.input || "");
  const words = input.match(/[\p{L}\p{N}']+/gu) ?? [];
  if (tool.operation === "word-counter") {
    const characters = input.length;
    const sentences = input
      .split(/[.!?]+/)
      .filter((part) => part.trim()).length;
    const readingSeconds = Math.max(
      1,
      Math.round(
        (words.length / Number(values.counterReadingSpeed || 225)) * 60,
      ),
    );
    return (
      <div className="document-live-empty word-counter-live-preview">
        <header>
          <span>
            <AppIcon name="document-text-bold-duotone" /> Live writing analysis
          </span>
          <em>Local</em>
        </header>
        <div className="live-writing-stats">
          {[
            [words.length, "Words"],
            [characters, "Characters"],
            [sentences, "Sentences"],
            [`${readingSeconds}s`, "Read time"],
          ].map(([value, label]) => (
            <span key={label}>
              <b>{value}</b>
              <small>{label}</small>
            </span>
          ))}
        </div>
        <article>
          {input
            .split(/\r?\n/)
            .slice(0, 8)
            .map((line, index) => (
              <p key={`${line}-${index}`}>{line || " "}</p>
            ))}
        </article>
        <footer>
          <AppIcon name="chart-square-bold-duotone" /> Metrics respond to every
          edit
        </footer>
      </div>
    );
  }
  if (tool.operation === "csv-to-json") {
    const rows = input
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 5)
      .map((line) => line.split(","));
    const headers = rows[0] ?? [];
    return (
      <div className="document-live-empty csv-json-mapper-preview">
        <header>
          <span>
            <AppIcon name="documents-bold-duotone" /> CSV mapping
          </span>
          <AppIcon name="arrowRight" />
          <span>
            <AppIcon name="code-square-bold-duotone" /> JSON tree
          </span>
        </header>
        <div className="mapping-preview-grid">
          <div>
            {rows.slice(1).map((row, index) => (
              <span key={index}>
                {row.slice(0, 3).map((cell) => (
                  <i key={cell}>{cell}</i>
                ))}
              </span>
            ))}
          </div>
          <aside>
            {headers.slice(0, 4).map((header, index) => (
              <span key={`${header}-${index}`}>
                <b>{header || `field_${index + 1}`}</b>
                <small>
                  {values.inferTypes !== false &&
                  /^\d+$/.test(rows[1]?.[index] || "")
                    ? "number"
                    : "string"}
                </small>
              </span>
            ))}
          </aside>
        </div>
        <footer>
          {values.nestKeys
            ? "Dotted headers become nested paths"
            : "Flat object fields"}
        </footer>
      </div>
    );
  }
  if (tool.operation === "json-to-csv") {
    let sample: Record<string, unknown>[] = [];
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed))
        sample = parsed
          .filter((item) => item && typeof item === "object")
          .slice(0, 4);
    } catch {}
    const headers = [
      ...new Set(sample.flatMap((item) => Object.keys(item))),
    ].slice(0, 4);
    return (
      <div className="document-live-empty json-csv-flattener-preview">
        <div className="json-tree-card">
          {headers.map((header, index) => (
            <span key={header}>
              <i>{index === headers.length - 1 ? "└" : "├"}</i>
              <b>{header}</b>
              <small>{typeof sample[0]?.[header]}</small>
            </span>
          ))}
        </div>
        <div className="flatten-route">
          <AppIcon name="arrowRight" />
          <small>
            {values.flattenJson === false
              ? "Top-level only"
              : "Flatten nested keys"}
          </small>
        </div>
        <div className="mini-csv-table">
          <header>
            {headers.map((header) => (
              <b key={header}>{header}</b>
            ))}
          </header>
          {sample.slice(0, 3).map((item, index) => (
            <span key={index}>
              {headers.map((header) => (
                <i key={header}>{String(item[header] ?? "")}</i>
              ))}
            </span>
          ))}
        </div>
        <footer>
          {String(values.jsonDelimiter || ",") === "\t"
            ? "Tab-separated output"
            : `${String(values.jsonDelimiter || ",") === ";" ? "Semicolon" : "Comma"}-separated output`}
        </footer>
      </div>
    );
  }
  if (tool.operation === "markdown-to-html") {
    const sourceLines = input.split(/\r?\n/).slice(0, 10);
    return (
      <div
        className={`document-live-empty markdown-split-preview theme-${String(values.markdownTheme || "clean")}`}
      >
        <header>
          <span>
            <AppIcon name="code-square-bold-duotone" /> Markdown
          </span>
          <span>
            <AppIcon name="window" /> Rendered page
          </span>
        </header>
        <div>
          <pre>{sourceLines.join("\n")}</pre>
          <article>
            {sourceLines.map((line, index) =>
              line.startsWith("# ") ? (
                <h2 key={index}>{line.slice(2)}</h2>
              ) : line.startsWith("## ") ? (
                <h3 key={index}>{line.slice(3)}</h3>
              ) : line.startsWith("- ") ? (
                <li key={index}>{line.slice(2)}</li>
              ) : (
                <p key={index}>{line.replace(/[*_`]/g, "")}</p>
              ),
            )}
          </article>
        </div>
        <footer>
          <AppIcon name="shield" />{" "}
          {values.markdownSanitize === false
            ? "Raw HTML allowed"
            : "Raw HTML escaped"}{" "}
          ·{" "}
          {values.markdownFullDocument === false
            ? "Fragment"
            : "Complete document"}
        </footer>
      </div>
    );
  }
  if (tool.operation === "html-to-text") {
    const plain = input
      .replace(/<script[^]*?<\/script>/gi, "")
      .replace(/<style[^]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return (
      <div className="document-live-empty html-text-extractor-preview">
        <div className="mini-browser-dom">
          <header>
            <i />
            <i />
            <i />
          </header>
          <pre>{input.slice(0, 320)}</pre>
        </div>
        <div className="extractor-scanner">
          <AppIcon name="filter-bold-duotone" />
          <i />
        </div>
        <article>
          <span className="eyebrow">Readable text</span>
          <p>{plain.slice(0, 330)}</p>
          <footer>
            {values.preserveLinks === false
              ? "Links removed"
              : "Link destinations preserved"}{" "}
            · {String(values.blockSpacing || "balanced")}
          </footer>
        </article>
      </div>
    );
  }
  if (tool.operation === "text-to-doc")
    return (
      <div className="document-live-empty text-word-page-preview">
        <nav>
          <AppIcon name="document-text-bold-duotone" />
          <b>DOCX</b>
          <span>{String(values.wordPageSize || "A4")}</span>
        </nav>
        <article
          className={
            values.wordHeadingStyle === "classic" ? "classic" : "modern"
          }
        >
          <h2>{String(values.documentTitle || "Nextgen document")}</h2>
          {input
            .split(/\r?\n/)
            .slice(0, 10)
            .map((line, index) => (
              <p key={`${line}-${index}`}>{line || " "}</p>
            ))}
          <footer>1</footer>
        </article>
        <aside>
          <span className="selected">
            <i />
            Page 1
          </span>
          <span>
            <i />
            Page 2
          </span>
        </aside>
      </div>
    );
  if (tool.operation === "sort-csv") {
    const rows = input
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 7)
      .map((line) => line.split(","));
    const selected = Math.max(0, Number(values.column || 1) - 1);
    return (
      <div className="document-live-empty csv-sorter-preview">
        <header>
          <span>
            <AppIcon name="slider" /> Multi-column sort plan
          </span>
          <em>{String(values.sortDirection || "ascending")}</em>
        </header>
        <div
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, rows[0]?.length || 1)},1fr)`,
          }}
        >
          {rows.flatMap((row, rowIndex) =>
            row.map((cell, columnIndex) => (
              <span
                className={`${rowIndex === 0 ? "heading" : ""} ${columnIndex === selected ? "selected-column" : ""}`}
                key={`${rowIndex}-${columnIndex}`}
              >
                {cell}
                {rowIndex === 0 && columnIndex === selected ? (
                  <AppIcon
                    name={
                      values.sortDirection === "descending"
                        ? "arrowDown"
                        : "arrowUp"
                    }
                  />
                ) : null}
              </span>
            )),
          )}
        </div>
        <footer>
          <b>{String(values.sortMode || "natural")}</b> comparison ·{" "}
          {values.sortDedupe ? "duplicates removed" : "duplicates kept"}
        </footer>
      </div>
    );
  }
  if (tool.operation === "remove-empty-rows") {
    const lines = input.replace(/\r/g, "").split("\n").slice(0, 9);
    const emptyCount = lines.filter((line) =>
      values.removeWhitespaceOnly === false ? line === "" : !line.trim(),
    ).length;
    return (
      <div className="document-live-empty empty-row-cleaner-preview">
        <header>
          <span>
            <AppIcon name="documents-bold-duotone" /> Before
          </span>
          <AppIcon name="arrowRight" />
          <span>
            <AppIcon name="check" /> Clean table
          </span>
        </header>
        <div className="row-cleaning-lane">
          <section>
            {lines.map((line, index) => (
              <span className={!line.trim() ? "empty" : ""} key={index}>
                <b>{index + 1}</b>
                <i>{line || "Empty row"}</i>
              </span>
            ))}
          </section>
          <aside>
            <strong>{emptyCount}</strong>
            <small>rows removed</small>
            <AppIcon name="filter-bold-duotone" />
          </aside>
          <section className="clean">
            {lines
              .filter((line) => line.trim())
              .slice(0, 6)
              .map((line, index) => (
                <span key={index}>
                  <b>{index + 1}</b>
                  <i>
                    {values.trimCells
                      ? line
                          .split(",")
                          .map((cell) => cell.trim())
                          .join(",")
                      : line}
                  </i>
                </span>
              ))}
          </section>
        </div>
      </div>
    );
  }
  if (tool.operation === "word-frequency") {
    const stop = new Set(
      String(values.frequencyStopwords || "")
        .toLowerCase()
        .split(",")
        .map((word) => word.trim())
        .filter(Boolean),
    );
    const ngram = Math.max(1, Math.min(3, Number(values.frequencyNgram || 1)));
    const tokens = words
      .map((word) => word.toLowerCase())
      .filter((word) => !stop.has(word));
    const counts = new Map<string, number>();
    for (let index = 0; index <= tokens.length - ngram; index += 1) {
      const phrase = tokens.slice(index, index + ngram).join(" ");
      counts.set(phrase, (counts.get(phrase) || 0) + 1);
    }
    const ranked = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7);
    const max = ranked[0]?.[1] || 1;
    return (
      <div className="document-live-empty word-frequency-preview">
        <header>
          <span>
            <AppIcon name="chart-square-bold-duotone" /> Ranked phrases
          </span>
          <em>{ngram === 1 ? "Words" : `${ngram}-word phrases`}</em>
        </header>
        <div className="frequency-dashboard">
          <section>
            {ranked.map(([word, count], index) => (
              <span key={word}>
                <b>{index + 1}</b>
                <i>
                  <em>{word}</em>
                  <small
                    style={{ width: `${Math.max(12, (count / max) * 100)}%` }}
                  />
                </i>
                <strong>{count}</strong>
              </span>
            ))}
          </section>
          <aside>
            {ranked.slice(0, 6).map(([word, count]) => (
              <span style={{ fontSize: `${12 + count * 3}px` }} key={word}>
                {word}
              </span>
            ))}
          </aside>
        </div>
        <footer>
          <AppIcon name="filter-bold-duotone" /> {stop.size} custom stopwords
          excluded
        </footer>
      </div>
    );
  }
  const items = [1, 2, 3]
    .map((index) => ({
      description: String(values[`item${index}Description`] || ""),
      quantity: Number(values[`item${index}Quantity`] || 0),
      rate: Number(values[`item${index}Rate`] || 0),
    }))
    .filter((item) => item.description);
  const subtotal = items.reduce(
    (total, item) => total + item.quantity * item.rate,
    0,
  );
  const discount = subtotal * (Number(values.discountRate || 0) / 100);
  const tax = (subtotal - discount) * (Number(values.taxRate || 0) / 100);
  const total = subtotal - discount + tax;
  const balance = Math.max(0, total - Number(values.amountPaid || 0));
  return (
    <div
      className="document-live-empty invoice-canvas-preview"
      style={
        {
          "--invoice-accent": String(values.brandColor || "#0aa36c"),
        } as CSSProperties
      }
    >
      <article>
        <header>
          <span>
            <b>{String(values.business || "Your business")}</b>
            <small>{String(values.invoiceNumber || "INVOICE")}</small>
          </span>
          <strong>INVOICE</strong>
        </header>
        <div className="invoice-client-preview">
          <small>Bill to</small>
          <b>{String(values.client || "Client")}</b>
          <em>Due {String(values.dueDate || "")}</em>
        </div>
        <div className="invoice-preview-table">
          <header>
            <span>Description</span>
            <span>Qty</span>
            <span>Rate</span>
            <span>Amount</span>
          </header>
          {items.map((item, index) => (
            <span key={index}>
              <b>{item.description}</b>
              <i>{item.quantity}</i>
              <i>{item.rate.toFixed(2)}</i>
              <strong>{(item.quantity * item.rate).toFixed(2)}</strong>
            </span>
          ))}
        </div>
        <div className="invoice-preview-totals">
          <span>
            <small>Total</small>
            <b>
              {String(values.currency || "USD")} {total.toFixed(2)}
            </b>
          </span>
          <span className="balance">
            <small>Balance</small>
            <b>
              {String(values.currency || "USD")} {balance.toFixed(2)}
            </b>
          </span>
        </div>
        <footer>{String(values.invoiceNotes || "")}</footer>
      </article>
      <aside>
        <span>
          <AppIcon name="bill-list-bold-duotone" />
          <small>Line items</small>
          <b>{items.length}</b>
        </span>
        <span>
          <AppIcon name="calculator-bold-duotone" />
          <small>Tax</small>
          <b>{Number(values.taxRate || 0)}%</b>
        </span>
        <span>
          <AppIcon name="download" />
          <small>Export</small>
          <b>PDF</b>
        </span>
      </aside>
    </div>
  );
}

function TextStructuredEmpty({
  tool,
  values,
}: {
  tool: ToolDefinition;
  values: Values;
}) {
  const operation = tool.operation;
  const input = String(values.input || "");
  if (operation === "case-convert") {
    const lower = input.toLowerCase();
    const variants = [
      ["UPPER CASE", input.toUpperCase(), "AA"],
      ["lower case", lower, "aa"],
      [
        "Title Case",
        lower.replace(/\b\w/g, (letter) => letter.toUpperCase()),
        "Aa",
      ],
      [
        "Sentence case",
        lower.replace(/(^\s*\w|[.!?]\s+\w)/g, (letter) => letter.toUpperCase()),
        "A.",
      ],
    ];
    return (
      <div className="text-live-empty case-live-workbench">
        <header>
          <span>
            <AppIcon name="magic" /> Live case gallery
          </span>
          <em>{input.length} characters</em>
        </header>
        <div>
          {variants.map(([label, value, glyph]) => (
            <section
              className={
                String(values.style || "title")
                  .toLowerCase()
                  .startsWith(String(label).split(" ")[0].toLowerCase())
                  ? "selected"
                  : ""
              }
              key={String(label)}
            >
              <b>{glyph}</b>
              <span>
                <small>{label}</small>
                <strong>{value}</strong>
              </span>
              <i />
            </section>
          ))}
        </div>
        <footer>
          {values.preserveAcronyms === false
            ? "Acronyms normalized"
            : "Acronyms preserved"}{" "}
          · {String(values.caseSeparator || "space")} separator
        </footer>
      </div>
    );
  }
  if (operation === "remove-line-breaks") {
    const lines = input.split(/\r?\n/).slice(0, 10);
    const paragraphs = input.split(/\n\s*\n/).filter((part) => part.trim());
    return (
      <div className="text-live-empty line-break-live-workbench">
        <header>
          <span>
            <AppIcon name="document-text-bold-duotone" /> Wrapped source
          </span>
          <AppIcon name="arrowRight" />
          <span>
            <AppIcon name="magic" /> Flowing paragraphs
          </span>
        </header>
        <div>
          <section>
            {lines.map((line, index) => (
              <span className={!line.trim() ? "paragraph-gap" : ""} key={index}>
                <b>{index + 1}</b>
                <i>{line || "Paragraph break"}</i>
              </span>
            ))}
          </section>
          <aside>
            <div className="join-funnel">
              <i />
              <i />
              <i />
              <AppIcon name="arrowDown" />
            </div>
            <strong>{Math.max(0, lines.length - paragraphs.length)}</strong>
            <small>joins</small>
          </aside>
          <article>
            {paragraphs.slice(0, 4).map((paragraph, index) => (
              <p key={index}>
                {paragraph.replace(
                  /\s*\n\s*/g,
                  values.joinWith === "nothing" ? "" : " ",
                )}
              </p>
            ))}
          </article>
        </div>
        <footer>
          {values.preserveParagraphs === false
            ? "All paragraphs merged"
            : "Paragraphs preserved"}{" "}
          ·{" "}
          {values.collapseWhitespace === false
            ? "spacing preserved"
            : "spacing cleaned"}
        </footer>
      </div>
    );
  }
  if (operation === "sort-lines") {
    const source = input.split(/\r?\n/).filter(Boolean);
    const sorted = [...source].sort((a, b) =>
      a.localeCompare(b, undefined, {
        numeric: values.textSortMode === "natural",
        sensitivity: values.textSortCaseSensitive ? "variant" : "base",
      }),
    );
    if (values.textSortDirection === "descending") sorted.reverse();
    return (
      <div className="text-live-empty sort-lines-live-workbench">
        <header>
          <span>
            <AppIcon name="slider" /> Sort rail
          </span>
          <em>
            {String(values.textSortMode || "natural")} ·{" "}
            {String(values.textSortDirection || "ascending")}
          </em>
        </header>
        <div>
          <section>
            {source.slice(0, 8).map((line, index) => (
              <span
                key={`${line}-${index}`}
                style={{ transform: `translateX(${(index % 3) * 7}px)` }}
              >
                <b>{index + 1}</b>
                <i>{line}</i>
              </span>
            ))}
          </section>
          <div className="sort-gate">
            <AppIcon
              name={
                values.textSortDirection === "descending"
                  ? "arrowDown"
                  : "arrowUp"
              }
            />
            <i />
          </div>
          <section className="sorted">
            {sorted.slice(0, 8).map((line, index) => (
              <span key={`${line}-${index}`}>
                <b>{index + 1}</b>
                <i>{line}</i>
                <AppIcon name="check" />
              </span>
            ))}
          </section>
        </div>
        <footer>
          {values.textSortDedupe
            ? "Duplicates will be removed"
            : "Duplicates kept"}{" "}
          ·{" "}
          {values.textSortCaseSensitive ? "case-sensitive" : "case-insensitive"}
        </footer>
      </div>
    );
  }
  if (operation === "reverse-text") {
    const mode = String(values.reverseMode || "characters");
    const reversed =
      mode === "lines"
        ? input.split(/\r?\n/).reverse().join("\n")
        : mode === "words"
          ? input.split(/(\s+)/).reverse().join("")
          : [...input].reverse().join("");
    return (
      <div className="text-live-empty reverse-live-workbench">
        <section>
          <span className="eyebrow">Original</span>
          <p>{input}</p>
        </section>
        <div className="mirror-axis">
          <i />
          <AppIcon name="refresh" size={38} />
          <b>{mode}</b>
          <i />
        </div>
        <section className="reversed">
          <span className="eyebrow">Reversed</span>
          <p>{reversed}</p>
        </section>
        <footer>
          {values.reverseEachLine && mode !== "lines"
            ? "Each line stays in place"
            : "Whole input order flips"}
        </footer>
      </div>
    );
  }
  if (operation === "find-replace") {
    const find = String(values.find || "");
    let segments: Array<{ text: string; match: boolean }> = [
      { text: input, match: false },
    ];
    try {
      const source = values.findRegex
        ? find
        : find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = values.findWholeWord ? `\\b(?:${source})\\b` : source;
      const expression = new RegExp(
        pattern,
        values.findCaseSensitive ? "g" : "gi",
      );
      segments = [];
      let cursor = 0;
      for (const match of input.matchAll(expression)) {
        const index = match.index || 0;
        if (index > cursor)
          segments.push({ text: input.slice(cursor, index), match: false });
        segments.push({ text: match[0], match: true });
        cursor = index + match[0].length;
        if (!match[0]) break;
      }
      if (cursor < input.length)
        segments.push({ text: input.slice(cursor), match: false });
    } catch {}
    return (
      <div className="text-live-empty find-live-workbench">
        <header>
          <span>
            <AppIcon name="search" /> Match preview
          </span>
          <em>{segments.filter((segment) => segment.match).length} matches</em>
        </header>
        <article>
          {segments.map((segment, index) =>
            segment.match ? (
              <mark key={index}>
                {segment.text}
                <small>{index + 1}</small>
              </mark>
            ) : (
              <span key={index}>{segment.text}</span>
            ),
          )}
        </article>
        <div className="find-replace-flow">
          <span>
            <del>{find || "Find"}</del>
          </span>
          <AppIcon name="arrowRight" />
          <span>
            <ins>{String(values.replace || "Replace")}</ins>
          </span>
        </div>
        <footer>
          {values.findRegex ? "Regex" : "Literal text"} ·{" "}
          {values.findCaseSensitive ? "match case" : "ignore case"} ·{" "}
          {values.findWholeWord ? "whole words" : "partial matches"}
        </footer>
      </div>
    );
  }
  if (operation === "extract-emails") {
    let emails: string[] =
      input.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
    if (values.emailLowercase)
      emails = emails.map((email) => email.toLowerCase());
    if (values.emailDedupe !== false) emails = [...new Set(emails)];
    const grouped = emails.reduce<Record<string, number>>((result, email) => {
      const domain = email.split("@")[1] || "unknown";
      result[domain] = (result[domain] || 0) + 1;
      return result;
    }, {});
    return (
      <div className="text-live-empty email-live-workbench">
        <header>
          <span>
            <AppIcon name="search" /> Address scanner
          </span>
          <em>{emails.length} found</em>
        </header>
        <div>
          <article>
            {input
              .split(/(\s+)/)
              .slice(0, 80)
              .map((token, index) =>
                /@/.test(token) ? (
                  <mark key={index}>{token}</mark>
                ) : (
                  <span key={index}>{token}</span>
                ),
              )}
          </article>
          <div className="email-scan-beam">
            <i />
            <AppIcon name="arrowRight" />
          </div>
          <section>
            {emails.slice(0, 9).map((email) => (
              <span key={email}>
                <AppIcon name="mail" />
                <b>{email.split("@")[0]}</b>
                <i>@{email.split("@")[1]}</i>
              </span>
            ))}
          </section>
        </div>
        <footer>
          {Object.entries(grouped).map(([domain, count]) => (
            <span key={domain}>
              {domain}
              <b>{count}</b>
            </span>
          ))}
        </footer>
      </div>
    );
  }
  if (operation === "extract-urls") {
    const urls = [...new Set(input.match(/https?:\/\/[^\s<>'"]+/gi) || [])];
    return (
      <div className="text-live-empty url-extractor-live-workbench">
        <header>
          <span>
            <AppIcon name="global" /> Link scanner
          </span>
          <em>{urls.length} detected</em>
        </header>
        <div>
          {urls.slice(0, 8).map((url, index) => {
            let host = "website";
            try {
              host = new URL(url).hostname;
            } catch {}
            return (
              <span key={`${url}-${index}`}>
                <i>
                  <AppIcon name="global" />
                </i>
                <b>{host}</b>
                <code>{url}</code>
                <small>
                  {values.urlRemoveTracking
                    ? "tracking clean"
                    : "original query"}
                </small>
              </span>
            );
          })}
        </div>
        <aside>
          <span>
            <AppIcon name="filter-bold-duotone" />
            <b>
              {values.urlDedupe === false ? "Keep repeats" : "Unique links"}
            </b>
          </span>
          <span>
            <AppIcon name="shield" />
            <b>
              {values.urlNormalize === false ? "Original form" : "Normalized"}
            </b>
          </span>
        </aside>
      </div>
    );
  }
  if (operation === "keyword-density") {
    const phraseSize = Number(values.densityPhraseSize || 1);
    const words = input.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
    const counts = new Map<string, number>();
    for (let index = 0; index <= words.length - phraseSize; index += 1) {
      const phrase = words.slice(index, index + phraseSize).join(" ");
      counts.set(phrase, (counts.get(phrase) || 0) + 1);
    }
    const ranked = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12);
    const max = Math.max(1, ...ranked.map(([, count]) => count));
    return (
      <div className="text-live-empty density-live-workbench">
        <header>
          <span>
            <AppIcon name="chart-square-bold-duotone" /> Density dashboard
          </span>
          <em>{words.length} words</em>
        </header>
        <div>
          <section>
            {ranked.map(([phrase, count]) => (
              <span key={phrase}>
                <b>{phrase}</b>
                <i>
                  <em style={{ width: `${(count / max) * 100}%` }} />
                </i>
                <strong>
                  {words.length ? ((count / words.length) * 100).toFixed(1) : 0}
                  %
                </strong>
              </span>
            ))}
          </section>
          <aside>
            {ranked.slice(0, 8).map(([phrase, count]) => (
              <i
                key={phrase}
                style={{ fontSize: `${0.65 + (count / max) * 1.1}rem` }}
              >
                {phrase}
              </i>
            ))}
          </aside>
        </div>
        <footer>
          {phraseSize}-word phrases · {Number(values.densityThreshold || 0)}%
          threshold
        </footer>
      </div>
    );
  }
  if (operation === "remove-emojis") {
    const emojiPattern = /[\p{Extended_Pictographic}\uFE0F\u200D]/gu;
    const removed = input.match(emojiPattern) || [];
    const clean = input
      .replace(emojiPattern, "")
      .replace(values.emojiCollapseSpaces === false ? /$^/ : /[ \t]{2,}/g, " ");
    return (
      <div className="text-live-empty emoji-live-workbench">
        <section>
          <span className="eyebrow">Original text</span>
          <p>{input}</p>
        </section>
        <div className="emoji-filter-stage">
          <span>
            {removed.slice(0, 12).map((emoji, index) => (
              <i key={`${emoji}-${index}`}>{emoji}</i>
            ))}
          </span>
          <div>
            <AppIcon name="filter-bold-duotone" size={46} />
            <b>{removed.length}</b>
          </div>
          <AppIcon name="arrowRight" />
        </div>
        <section className="clean">
          <span className="eyebrow">Clean preview</span>
          <p>{clean}</p>
        </section>
        <footer>
          {values.emojiPreserveSymbols === false
            ? "All symbols removed"
            : "Technical symbols preserved"}
        </footer>
      </div>
    );
  }
  if (operation === "character-frequency") {
    const source = values.characterCaseSensitive ? input : input.toLowerCase();
    const counts = new Map<string, number>();
    [...source]
      .filter(
        (character) =>
          values.characterIgnoreWhitespace === false || !/\s/.test(character),
      )
      .forEach((character) =>
        counts.set(character, (counts.get(character) || 0) + 1),
      );
    const ranked = [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, Number(values.characterTopCount || 24));
    const max = Math.max(1, ...ranked.map(([, count]) => count));
    return (
      <div className="text-live-empty character-live-workbench">
        <header>
          <span>
            <AppIcon name="chart-square-bold-duotone" /> Unicode character map
          </span>
          <em>{counts.size} unique</em>
        </header>
        <div className="character-live-heatmap">
          {ranked.slice(0, 28).map(([character, count], index) => (
            <span
              key={`${character}-${index}`}
              style={{ "--heat": count / max } as CSSProperties}
            >
              <b>{character === " " ? "␠" : character}</b>
              <small>{count}</small>
            </span>
          ))}
        </div>
        <div className="character-live-bars">
          {ranked.slice(0, 10).map(([character, count], index) => (
            <span key={`${character}-${index}`}>
              <b>{character}</b>
              <i style={{ height: `${24 + (count / max) * 76}%` }} />
              <small>{count}</small>
            </span>
          ))}
        </div>
        <footer>
          {String(values.characterCategory || "all")} ·{" "}
          {values.characterCaseSensitive
            ? "case-sensitive"
            : "case-insensitive"}
        </footer>
      </div>
    );
  }
  if (operation === "text-diff") {
    const left = input.split(/\r?\n/);
    const right = String(values.secondText || "").split(/\r?\n/);
    const length = Math.max(left.length, right.length);
    const compare = (value: string) => {
      let normalized = value;
      if (values.diffIgnoreWhitespace)
        normalized = normalized.replace(/\s+/g, " ").trim();
      if (values.diffIgnoreCase) normalized = normalized.toLowerCase();
      return normalized;
    };
    return (
      <div
        className={`text-live-empty diff-live-workbench view-${String(values.diffView || "side-by-side")}`}
      >
        <header>
          <span>
            <AppIcon name="document-text-bold-duotone" /> Original
          </span>
          <em>Live comparison</em>
          <span>
            <AppIcon name="document-text-bold-duotone" /> Revised
          </span>
        </header>
        <div>
          {Array.from({ length }, (_, index) => {
            const same =
              compare(left[index] || "") === compare(right[index] || "");
            return (
              <span className={same ? "same" : "changed"} key={index}>
                <b>{index + 1}</b>
                <i className="left">{left[index] || " "}</i>
                <em>{same ? "=" : "≠"}</em>
                <i className="right">{right[index] || " "}</i>
              </span>
            );
          })}
        </div>
        <aside>
          <span>
            <i className="added" />
            Added
          </span>
          <span>
            <i className="removed" />
            Removed
          </span>
          <span>
            <i />
            Unchanged
          </span>
        </aside>
        <footer>
          {String(values.diffGranularity || "lines")} ·{" "}
          {values.diffIgnoreWhitespace
            ? "ignore whitespace"
            : "compare whitespace"}{" "}
          · {values.diffIgnoreCase ? "ignore case" : "compare case"}
        </footer>
      </div>
    );
  }
  return null;
}

function DeveloperStructuredEmpty({
  tool,
  values,
}: {
  tool: ToolDefinition;
  values: Values;
}) {
  const operation = tool.operation;
  const input = String(values.input || "");
  if (operation === "json-format") {
    let keys: string[] = [];
    try {
      const parsed = JSON.parse(input);
      keys = parsed && typeof parsed === "object" ? Object.keys(parsed) : [];
    } catch {}
    return (
      <div className="developer-live-empty json-live-workbench">
        <header>
          <span>
            <AppIcon name="code-square-bold-duotone" /> JSON inspector
          </span>
          <em>{keys.length ? "Valid structure" : "Waiting for valid JSON"}</em>
        </header>
        <div>
          <aside>
            {keys.slice(0, 8).map((key, index) => (
              <span key={key} style={{ paddingLeft: `${8 + index * 5}px` }}>
                <i>{index === keys.length - 1 ? "└" : "├"}</i>
                {key}
              </span>
            ))}
          </aside>
          <pre>
            {input
              .split("\n")
              .slice(0, 10)
              .map((line, index) => (
                <span key={index}>
                  <i>{index + 1}</i>
                  {line}
                </span>
              ))}
          </pre>
        </div>
        <footer>
          <b>{String(values.jsonView || "code")}</b> view ·{" "}
          {Boolean(values.minified)
            ? "minified"
            : `${Number(values.jsonIndent || 2)}-space indent`}{" "}
          · {values.jsonSortKeys ? "sorted keys" : "source key order"}
        </footer>
      </div>
    );
  }
  if (operation === "base64") {
    const blocks = Math.max(4, Math.min(20, Math.ceil(input.length / 3)));
    return (
      <div className="developer-live-empty base64-live-workbench">
        <section>
          <span className="eyebrow">
            {values.decode ? "Encoded input" : "Plain text"}
          </span>
          <p>{input.slice(0, 180)}</p>
          <small>{input.length} characters</small>
        </section>
        <div className="codec-tunnel">
          <AppIcon name="arrowRight" />
          <span>{values.decode ? "DECODE" : "ENCODE"}</span>
        </div>
        <section className="base64-block-preview">
          <span className="eyebrow">
            {values.decode ? "Decoded text" : "Base64 blocks"}
          </span>
          <div>
            {Array.from({ length: blocks }, (_, index) => (
              <i key={index}>{["Q2", "9k", "ZX", "g="][index % 4]}</i>
            ))}
          </div>
          <small>
            {values.base64UrlSafe ? "URL-safe alphabet" : "Standard alphabet"} ·{" "}
            {values.base64Padding === false ? "no padding" : "padded"}
          </small>
        </section>
      </div>
    );
  }
  if (operation === "url-encode") {
    const tokens = input
      .split(/([?&=/#:%\s]+)/)
      .filter(Boolean)
      .slice(0, 18);
    return (
      <div className="developer-live-empty url-live-workbench">
        <header>
          <i />
          <i />
          <i />
          <span>
            <AppIcon name="shield" /> URL component lab
          </span>
        </header>
        <div className="url-token-canvas">
          {tokens.map((token, index) => (
            <span
              className={
                /%|\s/.test(token)
                  ? "encoded"
                  : /[?&=]/.test(token)
                    ? "query"
                    : "path"
              }
              key={`${token}-${index}`}
            >
              {token}
            </span>
          ))}
        </div>
        <div className="url-flow-strip">
          <span>source</span>
          <AppIcon name="arrowRight" />
          <span>
            {values.urlEncodeMode === "full" ? "full URL" : "component"}
          </span>
          <AppIcon name="arrowRight" />
          <span>{values.decode ? "decoded" : "encoded"}</span>
        </div>
      </div>
    );
  }
  if (operation === "qr") {
    const seed = input
      .split("")
      .reduce((total, character) => total + character.charCodeAt(0), 0);
    return (
      <div className="developer-live-empty qr-live-workbench">
        <div
          className="qr-custom-preview"
          style={{
            background: String(values.qrLight || "#fff"),
            borderColor: String(values.qrLight || "#fff"),
          }}
        >
          {Array.from({ length: 121 }, (_, index) => (
            <i
              key={index}
              style={{
                background:
                  (index * 17 + seed) % 7 < 3
                    ? String(values.qrDark || "#0b1735")
                    : "transparent",
              }}
            />
          ))}
          <b className="finder one" />
          <b className="finder two" />
          <b className="finder three" />
        </div>
        <section>
          <span className="eyebrow">Live QR styling</span>
          <h2>
            {String(values.qrFormat || "png").toUpperCase()} ·{" "}
            {Number(values.qrSize || 900)}px
          </h2>
          <p>{input.slice(0, 110)}</p>
          <div>
            <span>
              Error correction <b>{String(values.qrCorrection || "M")}</b>
            </span>
            <span>
              Quiet zone <b>{Number(values.qrMargin || 3)}</b>
            </span>
          </div>
        </section>
        <footer>
          <AppIcon name="smartphone-bold-duotone" /> Scan preview updates with
          every style control
        </footer>
      </div>
    );
  }
  if (["html-minify", "css-minify"].includes(operation)) {
    const lines = input.split("\n").slice(0, 9);
    const compact = input.replace(/\s+/g, " ").trim();
    const ratio = input.length
      ? Math.round((compact.length / input.length) * 100)
      : 100;
    return (
      <div
        className={`developer-live-empty minifier-live-workbench ${operation}`}
      >
        <header>
          <span>
            <AppIcon name="code-square-bold-duotone" /> Source
          </span>
          <em>{input.length} chars</em>
          <AppIcon name="arrowRight" />
          <span>
            <AppIcon name="magic" /> Compact
          </span>
          <em>{compact.length} chars</em>
        </header>
        <div>
          <pre>
            {lines.map((line, index) => (
              <span key={index}>
                <i>{index + 1}</i>
                {line}
              </span>
            ))}
          </pre>
          <section>
            <div className="compression-orbit">
              <strong>{100 - ratio}%</strong>
              <small>potential saving</small>
            </div>
            <code>{compact.slice(0, 210)}</code>
          </section>
        </div>
        <footer>
          {values.minifyRemoveComments === false
            ? "Comments kept"
            : "Comments removed"}{" "}
          ·{" "}
          {operation === "html-minify"
            ? values.minifyCollapseWhitespace === false
              ? "spacing preserved"
              : "whitespace collapsed"
            : values.cssRemoveLastSemicolon === false
              ? "semicolons kept"
              : "final semicolons removed"}
        </footer>
      </div>
    );
  }
  if (operation === "color-convert") {
    const color = /^#[0-9a-f]{3,6}$/i.test(input.trim())
      ? input.trim()
      : "#0AA36C";
    return (
      <div className="developer-live-empty color-live-workbench">
        <div className="color-wheel-stage">
          <div className="color-wheel" />
          <span style={{ background: color }}>
            <b />
          </span>
        </div>
        <section>
          <span className="eyebrow">Selected color</span>
          <h2>{color.toUpperCase()}</h2>
          <div className="color-channel-bars">
            {[68, 48, 84].map((width, index) => (
              <span key={index}>
                <i style={{ width: `${width}%` }} />
                <b>{["R", "G", "B"][index]}</b>
              </span>
            ))}
          </div>
          <div className="shade-ramp">
            {[18, 32, 48, 64, 78].map((opacity) => (
              <i
                key={opacity}
                style={{ background: color, opacity: opacity / 100 }}
              />
            ))}
          </div>
        </section>
        <aside
          style={{ background: String(values.contrastBackground || "#fff") }}
        >
          <b style={{ color }}>Aa</b>
          <small>Contrast surface</small>
        </aside>
      </div>
    );
  }
  if (operation === "lorem")
    return (
      <div className="developer-live-empty lorem-live-workbench">
        <nav>
          <AppIcon name="document-text-bold-duotone" />
          <strong>Content generator</strong>
          <em>
            {Number(values.count || 3)}{" "}
            {String(values.loremMode || "paragraphs")}
          </em>
        </nav>
        <article className={values.loremHtml ? "html-mode" : ""}>
          <h3>Lorem ipsum layout</h3>
          {Array.from(
            { length: Math.min(5, Math.max(1, Number(values.count || 3))) },
            (_, index) => (
              <p key={index} style={{ width: `${88 - index * 5}%` }}>
                Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer
                posuere erat a ante.
              </p>
            ),
          )}
        </article>
        <aside>
          <span>
            <b>W</b>
            <small>Words</small>
          </span>
          <span>
            <b>¶</b>
            <small>{values.loremHtml ? "HTML" : "Plain"}</small>
          </span>
          <span>
            <b>Aa</b>
            <small>Readable</small>
          </span>
        </aside>
      </div>
    );
  if (operation === "csv-view") {
    const query = String(values.csvSearch || "").toLowerCase();
    const rows = input
      .split("\n")
      .filter(Boolean)
      .map((row) => row.split(","))
      .filter(
        (row, index) =>
          !query ||
          index === 0 ||
          row.some((cell) => cell.toLowerCase().includes(query)),
      )
      .slice(0, 7);
    return (
      <div className="developer-live-empty csv-live-workbench">
        <header>
          <span>
            <AppIcon name="documents-bold-duotone" /> Virtual table
          </span>
          <div>
            <AppIcon name="search" />
            {query || "Search rows"}
          </div>
          <em>{Math.max(0, rows.length - 1)} visible</em>
        </header>
        <div
          className="csv-live-grid"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, rows[0]?.length || 1)}, minmax(80px,1fr))`,
          }}
        >
          {rows.flatMap((row, rowIndex) =>
            row.map((cell, columnIndex) => (
              <span
                className={`${rowIndex === 0 && values.csvHeader !== false ? "heading" : ""} ${columnIndex === Number(values.csvSortColumn || 1) - 1 ? "sorted" : ""}`}
                key={`${rowIndex}-${columnIndex}`}
              >
                {cell}
                {rowIndex === 0 &&
                columnIndex === Number(values.csvSortColumn || 1) - 1 ? (
                  <AppIcon name="arrowDown" />
                ) : null}
              </span>
            )),
          )}
        </div>
        <footer>
          <AppIcon name="slider" /> Row limit {Number(values.csvRowLimit || 50)}{" "}
          · sorted by column {Number(values.csvSortColumn || 1)}
        </footer>
      </div>
    );
  }
  if (operation === "dedupe-lines") {
    const lines = input
      .split("\n")
      .filter((line) => !values.dedupeRemoveEmpty || line.trim());
    const seen = new Set<string>();
    return (
      <div className="developer-live-empty dedupe-live-workbench">
        <header>
          <span>Source lines</span>
          <AppIcon name="filter-bold-duotone" />
          <span>Unique set</span>
        </header>
        <div>
          {lines.slice(0, 9).map((line, index) => {
            const key =
              `${values.dedupeCaseSensitive ? line : line.toLowerCase()}`.trim();
            const duplicate = seen.has(key);
            seen.add(key);
            return (
              <span
                className={duplicate ? "duplicate" : "unique"}
                key={`${line}-${index}`}
              >
                <b>{index + 1}</b>
                <i>{line}</i>
                <em>{duplicate ? "duplicate" : "keep"}</em>
              </span>
            );
          })}
        </div>
        <footer>
          {values.dedupeCaseSensitive ? "Aa ≠ aa" : "Aa = aa"} ·{" "}
          {values.dedupeTrim === false
            ? "spacing matters"
            : "trimmed comparison"}
        </footer>
      </div>
    );
  }
  if (operation === "jwt-decode") {
    const parts = input.split(".");
    return (
      <div className="developer-live-empty jwt-live-workbench">
        <header>
          <span>
            <AppIcon name="shield" /> JWT anatomy
          </span>
          <em>Decode only · never verified</em>
        </header>
        <div className="jwt-segment-strip">
          {["HEADER", "PAYLOAD", "SIGNATURE"].map((label, index) => (
            <span key={label}>
              <b>{label}</b>
              <code>{(parts[index] || "segment").slice(0, 24)}</code>
            </span>
          ))}
        </div>
        <div className="jwt-panel-preview">
          <section>
            <b>alg</b>
            <span>HS256</span>
            <b>typ</b>
            <span>JWT</span>
          </section>
          <section>
            <b>sub</b>
            <span>user-123</span>
            <b>role</b>
            <span>editor</span>
          </section>
          <aside>
            <AppIcon name="shield" />
            <small>Untrusted claims</small>
          </aside>
        </div>
        <footer>
          {String(values.jwtView || "panels")} view ·{" "}
          {String(values.jwtTimeMode || "local")} timestamps
        </footer>
      </div>
    );
  }
  if (operation === "sha256") {
    const fingerprint = Array.from({ length: 16 }, (_, index) =>
      (
        (input.charCodeAt(index % Math.max(1, input.length)) || 17) *
        (index + 7)
      )
        .toString(16)
        .slice(-2)
        .padStart(2, "0"),
    );
    return (
      <div className="developer-live-empty sha-live-workbench">
        <div className="hash-machine">
          <span>
            <AppIcon name="document-text-bold-duotone" /> {input.length} bytes
          </span>
          <i />
          <div>
            <AppIcon name="shield" />
            <b>SHA</b>
            <strong>256</strong>
          </div>
          <i />
          <span>
            <AppIcon name="fileCheck" /> 32 bytes
          </span>
        </div>
        <div className="hash-fingerprint-grid">
          {fingerprint.map((byte, index) => (
            <i key={index}>
              {values.hashUppercase ? byte.toUpperCase() : byte}
            </i>
          ))}
        </div>
        <footer>
          {String(values.hashCompare || "").trim() ? (
            <>
              <AppIcon name="search" /> Comparison checksum loaded
            </>
          ) : (
            <>
              <AppIcon name="shield" /> Add a checksum to verify integrity
            </>
          )}
        </footer>
      </div>
    );
  }
  if (operation === "xml-format") {
    const tags = [...input.matchAll(/<\/?([^!?\s>/]+)/g)].map(
      (match) => match[1],
    );
    return (
      <div className="developer-live-empty xml-live-workbench">
        <aside>
          <header>
            <AppIcon name="documents-bold-duotone" /> XML tree
          </header>
          {[...new Set(tags)].slice(0, 8).map((tag, index) => (
            <span
              key={tag}
              style={{ paddingLeft: `${8 + (index % 4) * 11}px` }}
            >
              <i>{index % 3 === 2 ? "└" : "├"}</i>
              {tag}
            </span>
          ))}
        </aside>
        <section>
          <header>
            <AppIcon name="search" />{" "}
            {String(values.xmlPath || "Path inspector")}
          </header>
          <pre>
            {input
              .replace(/></g, ">\n<")
              .split("\n")
              .slice(0, 10)
              .map((line, index) => (
                <span key={index}>
                  <i>{index + 1}</i>
                  {line}
                </span>
              ))}
          </pre>
        </section>
        <footer>
          {String(values.xmlIndent || 2) === "tab"
            ? "Tab"
            : `${String(values.xmlIndent || 2)}-space`}{" "}
          indentation
        </footer>
      </div>
    );
  }
  if (operation === "sql-format") {
    const clauses =
      input.match(/select|from|where|group by|order by|join|limit/gi) || [];
    return (
      <div className="developer-live-empty sql-live-workbench">
        <header>
          <span>
            <i />
            <i />
            <i />
            <b>query.sql</b>
          </span>
          <em>{String(values.sqlDialect || "standard")}</em>
        </header>
        <div className="sql-clause-map">
          {clauses.slice(0, 6).map((clause, index) => (
            <span key={`${clause}-${index}`}>
              <b>
                {String(values.sqlKeywordCase) === "lower"
                  ? clause.toLowerCase()
                  : clause.toUpperCase()}
              </b>
              {index < clauses.length - 1 ? (
                <AppIcon name="arrowRight" />
              ) : null}
            </span>
          ))}
        </div>
        <pre>
          {input
            .split(/\s+(?=from|where|group by|order by|join|limit)/gi)
            .slice(0, 8)
            .map((line, index) => (
              <span key={index}>
                <i>{index + 1}</i>
                {line}
              </span>
            ))}
        </pre>
        <footer>
          {Number(values.sqlIndent || 2)}-space indent · keyword normalization
          on
        </footer>
      </div>
    );
  }
  if (operation === "slug") {
    const separator = String(values.slugSeparator || "-");
    const stopwords = new Set(
      String(values.slugStopwords || "")
        .split(",")
        .map((word) => word.trim().toLowerCase()),
    );
    const slug =
      input
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .match(/[a-z0-9]+/g)
        ?.filter((word) => !stopwords.has(word))
        .join(separator)
        .slice(0, Number(values.slugMaxLength || 72)) || "your-clean-url";
    return (
      <div className="developer-live-empty slug-live-workbench">
        <div className="browser-slug-preview">
          <header>
            <i />
            <i />
            <i />
            <span>
              <AppIcon name="shield" /> nextgen.tools
            </span>
          </header>
          <main>
            <small>https://nextgen.tools/guides/</small>
            <strong>{slug}</strong>
          </main>
        </div>
        <aside>
          <div className="slug-meter">
            <span
              style={{
                width: `${Math.min(100, Math.max(20, 110 - slug.length))}%`,
              }}
            />
            <b>{slug.length}</b>
          </div>
          <span>characters used</span>
          <p>
            {separator === "-"
              ? "Readable hyphen"
              : separator === "_"
                ? "Technical underscore"
                : "Compact dot"}{" "}
            separator
          </p>
        </aside>
      </div>
    );
  }
  if (operation === "uuid")
    return (
      <div className="developer-live-empty uuid-live-workbench">
        <header>
          <span>
            <AppIcon name="shield" /> UUID mint
          </span>
          <em>
            {String(values.uuidVersion || "v4").toUpperCase()} ·{" "}
            {Number(values.count || 5)} identifiers
          </em>
        </header>
        <div>
          {Array.from(
            { length: Math.min(7, Number(values.count || 5)) },
            (_, index) => (
              <span key={index}>
                <b>{String(index + 1).padStart(2, "0")}</b>
                <code>
                  {values.uuidHyphens === false
                    ? "018fae7b5e7070008d33123456789abc"
                    : "018fae7b-5e70-7000-8d33-123456789abc"}
                </code>
                <i
                  className={values.uuidVersion === "v7" ? "ordered" : "random"}
                />
              </span>
            ),
          )}
        </div>
        <footer>
          {values.uuidUppercase ? "Uppercase" : "Lowercase"} ·{" "}
          {values.uuidHyphens === false ? "compact" : "standard groups"} ·
          browser cryptography
        </footer>
      </div>
    );
  if (operation === "timestamp") {
    const raw = Number(values.timestamp || 0);
    const milliseconds =
      values.timestampUnit === "milliseconds" ||
      (values.timestampUnit === "auto" && raw > 10_000_000_000)
        ? raw
        : raw * 1000;
    const date = new Date(milliseconds);
    const iso = Number.isNaN(date.getTime())
      ? "Invalid timestamp"
      : date.toISOString();
    return (
      <div className="developer-live-empty timestamp-live-workbench">
        <div className="clock-dial">
          <i className="hour" />
          <i className="minute" />
          <b />
          <span>UTC</span>
        </div>
        <section>
          <span className="eyebrow">Unix time translated</span>
          <h2>{iso.replace("T", " · ").replace(".000Z", " UTC")}</h2>
          <div>
            <span>
              <AppIcon name="clock-circle-bold-duotone" />
              <b>{raw}</b>
              <small>{String(values.timestampUnit || "auto")}</small>
            </span>
            <span>
              <AppIcon name="global" />
              <b>{String(values.timestampZone || "local")}</b>
              <small>primary display</small>
            </span>
          </div>
        </section>
        <footer>
          <i />
          <b>1970</b>
          <i className="active" />
          <b>
            {Number.isNaN(date.getUTCFullYear()) ? "—" : date.getUTCFullYear()}
          </b>
          <i />
          <b>now</b>
        </footer>
      </div>
    );
  }
  if (operation === "regex-test") {
    const source = String(values.input || "");
    const pattern = String(values.pattern || "");
    const flags = String(values.flags || "").replace(/[^dgimsuvy]/g, "");
    let pieces: Array<{ text: string; match: boolean }> = [
      { text: source, match: false },
    ];
    try {
      const regex = new RegExp(
        pattern,
        flags.includes("g") ? flags : `${flags}g`,
      );
      let cursor = 0;
      pieces = [];
      for (const match of source.matchAll(regex)) {
        const index = match.index || 0;
        if (index > cursor)
          pieces.push({ text: source.slice(cursor, index), match: false });
        pieces.push({ text: match[0], match: true });
        cursor = index + match[0].length;
        if (!match[0]) break;
      }
      if (cursor < source.length)
        pieces.push({ text: source.slice(cursor), match: false });
    } catch {}
    return (
      <div className="developer-live-empty regex-live-workbench">
        <header>
          <span>
            <b>/</b>
            {pattern}
            <b>/</b>
            <em>{flags}</em>
          </span>
          <small>
            {pieces.filter((piece) => piece.match).length} live matches
          </small>
        </header>
        <article>
          {pieces.map((piece, index) =>
            piece.match ? (
              <mark key={index}>
                {piece.text}
                <i>{index + 1}</i>
              </mark>
            ) : (
              <span key={index}>{piece.text}</span>
            ),
          )}
        </article>
        <div className="regex-replacement-preview">
          <span>Replace</span>
          <code>{String(values.replacement || "No replacement")}</code>
          <AppIcon name="arrowRight" />
          <span>
            {values.regexShowGroups === false
              ? "groups hidden"
              : "capture groups visible"}
          </span>
        </div>
      </div>
    );
  }
  if (operation === "utm-builder") {
    const parameters = [
      ["source", values.source],
      ["medium", values.medium],
      ["campaign", values.campaign],
      ["term", values.term],
      ["content", values.content],
    ].filter(([, value]) => String(value || "").trim());
    return (
      <div className="developer-live-empty utm-live-workbench">
        <div className="utm-map-stage">
          <span className="destination">
            <AppIcon name="global" />
            <b>{String(values.url || "example.com")}</b>
          </span>
          <i className="utm-trunk" />
          {parameters.map(([name, value], index) => (
            <span
              className="utm-node"
              key={String(name)}
              style={{ "--node-index": index } as CSSProperties}
            >
              <i />
              <small>{String(name)}</small>
              <b>{String(value)}</b>
            </span>
          ))}
        </div>
        <aside>
          <span className="eyebrow">Campaign query</span>
          {parameters.map(([name, value]) => (
            <code key={String(name)}>
              utm_{String(name)}={encodeURIComponent(String(value))}
            </code>
          ))}
          <footer>
            <AppIcon name="shield" /> Encoded link preview
          </footer>
        </aside>
      </div>
    );
  }
  return null;
}

function calculatorPreviewNumber(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function calculatorClockMinutes(value: unknown) {
  const [hours, minutes] = String(value || "00:00").split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes)
    ? hours * 60 + minutes
    : 0;
}

function CalculatorStructuredEmpty({
  tool,
  values,
}: {
  tool: ToolDefinition;
  values: Values;
}) {
  const operation = tool.operation;
  const artwork = <img className="calculator-preview-art" src={tool.artwork} alt="" />;
  if (operation === "age") {
    const birth = new Date(`${String(values.birthDate || "1990-01-01")}T00:00:00`);
    const target = new Date(`${String(values.targetDate || "2026-01-01")}T00:00:00`);
    const totalDays = Math.max(0, Math.floor((target.getTime() - birth.getTime()) / 86_400_000) || 0);
    const milestone = calculatorPreviewNumber(values.ageMilestone, 10000);
    const progress = Math.min(100, (totalDays / Math.max(1, milestone)) * 100);
    return (
      <div className="calculator-live-workbench age-timeline-preview">
        {artwork}
        <header><span className="eyebrow">Exact life timeline</span><strong>{totalDays.toLocaleString()} days</strong></header>
        <div className="age-calendar-ribbon">
          {["Born", "1 year", "Today", `${milestone.toLocaleString()} days`].map((label, index) => (
            <span className={index < 3 ? "complete" : "future"} key={label}>
              <i /><b>{label}</b><small>{index < 3 ? "Reached" : "Milestone"}</small>
            </span>
          ))}
          <div><i style={{ width: `${progress}%` }} /></div>
        </div>
        <footer><AppIcon name="calendar-bold-duotone" /> Drag dates to explore any point in time</footer>
      </div>
    );
  }
  if (operation === "percentage") {
    const value = calculatorPreviewNumber(values.value, 250);
    const percent = calculatorPreviewNumber(values.percent, 18);
    const comparison = calculatorPreviewNumber(values.comparisonValue, 310);
    const mode = String(values.percentageMode || "of");
    const result = mode === "change"
      ? value ? ((comparison - value) / Math.abs(value)) * 100 : 0
      : mode === "reverse"
        ? value / (1 + percent / 100)
        : (value * percent) / 100;
    return (
      <div className="calculator-live-workbench percentage-formula-preview">
        {artwork}
        <header><span className="eyebrow">Formula workspace</span><em>{mode}</em></header>
        <div className="percentage-equation">
          <span><small>{mode === "change" ? "Start" : "Value"}</small><b>{value}</b></span>
          <i>{mode === "change" ? "→" : mode === "reverse" ? "÷" : "×"}</i>
          <span><small>{mode === "change" ? "New" : "Percent"}</small><b>{mode === "change" ? comparison : `${percent}%`}</b></span>
          <i>=</i>
          <span className="answer"><small>{mode === "change" ? "Change" : mode === "reverse" ? "Original" : "Result"}</small><b>{Number.isFinite(result) ? result.toLocaleString(undefined, { maximumFractionDigits: 3 }) : "—"}{mode === "change" ? "%" : ""}</b></span>
        </div>
        <div className="percentage-scale"><i style={{ width: `${Math.min(100, Math.max(4, Math.abs(percent)))}%` }} /></div>
      </div>
    );
  }
  if (operation === "unit") {
    const value = calculatorPreviewNumber(values.value, 1);
    const from = String(values.from || "m");
    const to = String(values.to || "ft");
    const category = String(values.unitCategory || "length");
    return (
      <div className="calculator-live-workbench unit-sync-preview">
        {artwork}
        <header><span className="eyebrow">Synchronized converter</span><em>{category}</em></header>
        <div className="unit-sync-panels">
          <section><small>Source</small><strong>{value}</strong><b>{from}</b></section>
          <span><AppIcon name="restart" /><i /><small>Live sync</small></span>
          <section className="target"><small>Target</small><strong>••••</strong><b>{to}</b></section>
        </div>
        {values.unitHistory !== false ? <footer><AppIcon name="clock-circle-bold-duotone" /> This conversion will join local history</footer> : null}
      </div>
    );
  }
  if (operation === "password") {
    const length = calculatorPreviewNumber(values.length, 20);
    const sets = [values.passwordUppercase !== false, values.passwordLowercase !== false, values.passwordNumbers !== false, values.passwordSymbols !== false].filter(Boolean).length;
    const entropy = Math.round(length * Math.log2(Math.max(2, sets * 22)));
    return (
      <div className="calculator-live-workbench password-vault-preview">
        {artwork}
        <header><AppIcon name="shield" size={34} /><span><small>Local password vault</small><strong>{entropy >= 100 ? "Excellent" : entropy >= 70 ? "Strong" : "Fair"}</strong></span><em>{entropy} bits</em></header>
        <div className="password-preview-string">{Array.from({ length: Math.min(28, Math.max(8, length)) }, (_, index) => <i key={index}>{index % 5 === 0 ? "●" : "•"}</i>)}</div>
        <div className="entropy-meter"><i style={{ width: `${Math.min(100, entropy)}%` }} /><span /></div>
        <footer><span>{length} characters</span><span>{sets} active sets</span><span>{values.passwordPronounceable ? "Pronounceable" : "Random"}</span></footer>
      </div>
    );
  }
  if (operation === "bmi") {
    const imperial = values.bmiUnits === "imperial";
    const weight = calculatorPreviewNumber(values.weight, 70) * (imperial ? 0.45359237 : 1);
    const height = calculatorPreviewNumber(values.height, 175) * (imperial ? 0.0254 : 0.01);
    const bmi = height > 0 ? weight / height ** 2 : 0;
    const angle = Math.min(100, Math.max(0, ((bmi - 12) / 28) * 100));
    return (
      <div className="calculator-live-workbench bmi-gauge-preview">
        {artwork}
        <header><span className="eyebrow">Body mass index</span><em>{imperial ? "lb · in" : "kg · cm"}</em></header>
        <div className="bmi-dial" style={{ "--gauge-value": `${angle}%` } as CSSProperties}>
          <span><small>Preview BMI</small><strong>{bmi.toFixed(1)}</strong><b>{bmi < 18.5 ? "Under" : bmi < 25 ? "Healthy" : bmi < 30 ? "Over" : "High"}</b></span>
        </div>
        <div className="bmi-range"><i /><i /><i /><i /></div>
        <footer><AppIcon name="warning" /> General screening estimate, not medical advice</footer>
      </div>
    );
  }
  if (operation === "loan") {
    const principal = calculatorPreviewNumber(values.principal, 25000);
    const years = Math.max(1, calculatorPreviewNumber(values.years, 5));
    const extra = Math.max(0, calculatorPreviewNumber(values.extraPayment));
    return (
      <div className="calculator-live-workbench loan-amortization-preview">
        {artwork}
        <header><span className="eyebrow">Amortization outlook</span><strong>{years} years</strong><em>+{extra.toLocaleString()} extra</em></header>
        <div className="loan-chart">
          {Array.from({ length: 12 }, (_, index) => {
            const remaining = Math.max(5, 100 - ((index + 1) / 12) * (82 + Math.min(15, extra / Math.max(1, principal) * 1000)));
            return <i key={index} style={{ height: `${remaining}%` }} />;
          })}
          <span className="principal-line">Principal balance</span>
          <span className="interest-line">Interest</span>
        </div>
        <footer><span><small>Loan</small><b>{principal.toLocaleString()}</b></span><span><small>View</small><b>{String(values.loanView || "balance")}</b></span></footer>
      </div>
    );
  }
  if (operation === "compound-interest") {
    const principal = calculatorPreviewNumber(values.principal, 5000);
    const contribution = calculatorPreviewNumber(values.monthly, 250);
    const years = Math.max(1, calculatorPreviewNumber(values.years, 10));
    const rate = calculatorPreviewNumber(values.rate, 8) / 100;
    const estimate = principal * (1 + rate) ** years + contribution * 12 * years;
    return (
      <div className="calculator-live-workbench compound-growth-preview">
        {artwork}
        <header><span className="eyebrow">Growth projection</span><strong>{estimate.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></header>
        <div className="compound-stack-chart">
          {Array.from({ length: Math.min(10, years) }, (_, index) => {
            const progress = (index + 1) / Math.min(10, years);
            return <span key={index}><i className="contribution" style={{ height: `${25 + progress * 34}%` }} /><i className="growth" style={{ height: `${Math.max(4, progress * progress * 38)}%` }} /><small>Y{index + 1}</small></span>;
          })}
        </div>
        <footer><span><i className="legend-contribution" /> Contributions</span><span><i className="legend-growth" /> Growth</span><b>{String(values.contributionFrequency || "monthly")}</b></footer>
      </div>
    );
  }
  if (operation === "tip") {
    const bill = calculatorPreviewNumber(values.bill, 80);
    const rate = calculatorPreviewNumber(values.tipPercent, 15);
    const people = Math.max(1, calculatorPreviewNumber(values.people, 2));
    const tip = bill * rate / 100;
    const share = (bill + tip) / people;
    return (
      <div className="calculator-live-workbench tip-receipt-preview">
        {artwork}
        <article>
          <header><AppIcon name="files" /><span><small>Table receipt</small><strong>Split summary</strong></span></header>
          <p><span>Subtotal</span><b>{bill.toFixed(2)}</b></p>
          <p><span>Tip · {rate}%</span><b>{tip.toFixed(2)}</b></p>
          <i />
          <p className="total"><span>Total</span><b>{(bill + tip).toFixed(2)}</b></p>
          <footer><small>{people} people</small><strong>{share.toFixed(2)} each</strong></footer>
        </article>
      </div>
    );
  }
  if (operation === "discount") {
    const price = calculatorPreviewNumber(values.price, 120);
    const first = calculatorPreviewNumber(values.discount, 25);
    const second = calculatorPreviewNumber(values.secondDiscount, 10);
    const discounted = price * (1 - first / 100) * (1 - second / 100);
    return (
      <div className="calculator-live-workbench discount-tag-preview">
        {artwork}
        <header><span className="eyebrow">Stacked savings</span><em>Tax {calculatorPreviewNumber(values.salesTax, 8)}%</em></header>
        <div className="discount-tags">
          <span className="original"><small>Original</small><strong>{price.toFixed(2)}</strong></span>
          <i>−{first}%</i><span><small>After first</small><strong>{(price * (1 - first / 100)).toFixed(2)}</strong></span>
          <i>−{second}%</i><span className="sale"><small>Sale</small><strong>{discounted.toFixed(2)}</strong></span>
        </div>
        <footer><AppIcon name="check" /> Save {(price - discounted).toFixed(2)} before tax</footer>
      </div>
    );
  }
  if (operation === "vat") {
    const amount = calculatorPreviewNumber(values.amount, 100);
    const rate = calculatorPreviewNumber(values.rate, 20);
    const add = values.mode !== "remove";
    const net = add ? amount : amount / (1 + rate / 100);
    const gross = add ? amount * (1 + rate / 100) : amount;
    return (
      <div className="calculator-live-workbench vat-receipt-preview">
        {artwork}
        <article>
          <header><span className="eyebrow">VAT receipt</span><em>{String(values.vatCurrency || "USD")}</em></header>
          <p><span>Net</span><b>{net.toFixed(Number(values.vatPrecision || 2))}</b></p>
          <p><span>VAT · {rate}%</span><b>{(gross - net).toFixed(Number(values.vatPrecision || 2))}</b></p>
          <i />
          <p className="total"><span>Gross</span><strong>{gross.toFixed(Number(values.vatPrecision || 2))}</strong></p>
          <footer>{add ? "VAT added" : "VAT extracted"}</footer>
        </article>
      </div>
    );
  }
  if (operation === "fuel-cost") {
    const distance = calculatorPreviewNumber(values.distance, 320) * (values.roundTrip ? 2 : 1);
    const efficiency = Math.max(0.1, calculatorPreviewNumber(values.efficiency, 7.5));
    const liters = values.efficiencyUnit === "kmpl" ? distance / efficiency : values.efficiencyUnit === "mpg" ? (distance / 1.609344 / efficiency) * 3.78541 : distance * efficiency / 100;
    const cost = liters * calculatorPreviewNumber(values.fuelPrice, 1.7);
    return (
      <div className="calculator-live-workbench fuel-route-preview">
        {artwork}
        <header><span className="eyebrow">Trip cost route</span><strong>{distance.toLocaleString()} km</strong></header>
        <div className="fuel-route-line"><span><AppIcon name="home" /><small>Start</small></span><i /><b><AppIcon name="arrowRight" /></b><i /><span><AppIcon name="global" /><small>Destination</small></span></div>
        <div className="fuel-metrics"><span><small>Fuel</small><b>{liters.toFixed(1)} L</b></span><span><small>Trip</small><b>{cost.toFixed(2)}</b></span><span><small>Each</small><b>{(cost / Math.max(1, calculatorPreviewNumber(values.passengers, 2))).toFixed(2)}</b></span></div>
      </div>
    );
  }
  if (operation === "calories") {
    const weight = calculatorPreviewNumber(values.weight, 70);
    const height = calculatorPreviewNumber(values.height, 175);
    const age = calculatorPreviewNumber(values.age, 30);
    const bmr = 10 * weight + 6.25 * height - 5 * age + (values.gender === "female" ? -161 : 5);
    const maintenance = bmr * calculatorPreviewNumber(values.activity, 1.375);
    const target = maintenance + (values.calorieGoal === "lose" ? -500 : values.calorieGoal === "gain" ? 350 : 0);
    const protein = calculatorPreviewNumber(values.proteinPercent, 30);
    const fat = calculatorPreviewNumber(values.fatPercent, 30);
    return (
      <div className="calculator-live-workbench calorie-dashboard-preview">
        {artwork}
        <header><span className="eyebrow">Daily energy target</span><em>{String(values.calorieGoal || "maintain")}</em></header>
        <div className="calorie-ring" style={{ "--calorie-value": `${Math.min(100, target / 32)}%` } as CSSProperties}><span><small>Preview</small><strong>{Math.round(target).toLocaleString()}</strong><b>kcal / day</b></span></div>
        <div className="macro-bars"><span><i style={{ width: `${protein}%` }} /><b>Protein {protein}%</b></span><span><i style={{ width: `${fat}%` }} /><b>Fat {fat}%</b></span><span><i style={{ width: `${Math.max(0, 100 - protein - fat)}%` }} /><b>Carbs {Math.max(0, 100 - protein - fat)}%</b></span></div>
        <footer><AppIcon name="warning" /> Planning estimate, not medical advice</footer>
      </div>
    );
  }
  if (operation === "pace") {
    const distance = Math.max(0.01, calculatorPreviewNumber(values.distance, 5));
    const minutes = Math.max(0.01, calculatorPreviewNumber(values.minutes, 28));
    const pace = minutes / (values.paceUnit === "mi" ? distance / 1.609344 : distance);
    const paceMinutes = Math.floor(pace);
    const paceSeconds = Math.round((pace - paceMinutes) * 60);
    return (
      <div className="calculator-live-workbench pace-track-preview">
        {artwork}
        <header><span className="eyebrow">Pace and split board</span><strong>{paceMinutes}:{String(paceSeconds).padStart(2, "0")} / {String(values.paceUnit || "km")}</strong></header>
        <div className="running-track"><i /><i /><i /><span><AppIcon name="arrowRight" /></span></div>
        <div className="lap-split-preview">{Array.from({ length: Math.min(5, Math.ceil(distance / Math.max(.1, calculatorPreviewNumber(values.lapDistance, 1)))) }, (_, index) => <span key={index}><b>Lap {index + 1}</b><i style={{ width: `${78 + index * 4}%` }} /><em>{Math.round((minutes / distance) * Math.min(distance, (index + 1) * calculatorPreviewNumber(values.lapDistance, 1)))}m</em></span>)}</div>
      </div>
    );
  }
  if (operation === "sleep") {
    const latency = calculatorPreviewNumber(values.sleepLatency, 15);
    const cycles = calculatorPreviewNumber(values.sleepCycles, 5);
    const source = values.sleepMode === "bed" ? values.bedtime : values.wakeTime;
    return (
      <div className="calculator-live-workbench sleep-cycle-preview">
        {artwork}
        <header><span className="eyebrow">Sleep-cycle timeline</span><strong>{String(source || "23:00")}</strong><em>{values.sleepMode === "bed" ? "Bedtime" : "Wake time"}</em></header>
        <div className="sleep-timeline"><span><AppIcon name="moon" /><small>Settle</small></span>{Array.from({ length: cycles }, (_, index) => <i key={index}><b>{index + 1}</b><small>90m</small></i>)}<span><AppIcon name="clock-circle-bold-duotone" /><small>Wake</small></span></div>
        <footer><span>{cycles * 90 / 60} hours asleep</span><span>+ {latency} min latency</span></footer>
      </div>
    );
  }
  if (operation === "time-duration") {
    const start = calculatorClockMinutes(values.startTime);
    let end = calculatorClockMinutes(values.endTime);
    if (end < start && values.allowOvernight !== false) end += 1440;
    const gross = Math.max(0, end - start);
    const breakMinutes = calculatorPreviewNumber(values.breakMinutes, 0);
    const net = Math.max(0, gross - breakMinutes);
    return (
      <div className="calculator-live-workbench duration-clock-preview">
        {artwork}
        <header><span className="eyebrow">Elapsed-time timeline</span><strong>{Math.floor(net / 60)}h {net % 60}m</strong></header>
        <div className="duration-timeline"><span><small>Start</small><b>{String(values.startTime || "09:00")}</b></span><i><b style={{ left: `${Math.min(88, Math.max(8, breakMinutes / Math.max(1, gross) * 100))}%` }} /></i><span><small>End</small><b>{String(values.endTime || "17:30")}</b></span></div>
        <footer><span>Gross {Math.floor(gross / 60)}h {gross % 60}m</span><span>Break −{breakMinutes}m</span><span>{end >= 1440 ? "Next day" : "Same day"}</span></footer>
      </div>
    );
  }
  if (operation === "invoice-total") {
    const subtotal = calculatorPreviewNumber(values.subtotal, 1250);
    const discount = subtotal * calculatorPreviewNumber(values.discountRate, 5) / 100;
    const taxable = subtotal - discount;
    const tax = taxable * calculatorPreviewNumber(values.taxRate, 8) / 100;
    const shipping = calculatorPreviewNumber(values.shipping, 0);
    const total = taxable + tax + shipping;
    const balance = total - calculatorPreviewNumber(values.amountPaid, 500);
    return (
      <div className="calculator-live-workbench invoice-total-preview">
        {artwork}
        <article>
          <header><span><small>Quick invoice</small><strong>Balance calculator</strong></span><em>{String(values.invoiceCurrency || "USD")}</em></header>
          <p><span>Subtotal</span><b>{subtotal.toFixed(2)}</b></p><p><span>Discount</span><b>−{discount.toFixed(2)}</b></p><p><span>Tax</span><b>{tax.toFixed(2)}</b></p><p><span>Fees</span><b>{shipping.toFixed(2)}</b></p><i /><p className="total"><span>Total</span><strong>{total.toFixed(2)}</strong></p><footer><span>Paid {calculatorPreviewNumber(values.amountPaid, 500).toFixed(2)}</span><b>Due {Math.max(0, balance).toFixed(2)}</b></footer>
        </article>
      </div>
    );
  }
  return null;
}

function SocialStructuredEmpty({ tool, values }: { tool: ToolDefinition; values: Values }) {
  const artwork = <img className="social-preview-art" src={tool.artwork} alt="" />;
  const operation = tool.operation;
  if (operation === "tweet-counter") {
    const input = String(values.input || "");
    const count = [...input].length;
    return <div className="social-live-workbench x-counter-preview">{artwork}<header><span className="eyebrow">Live X post</span><strong>{count} / 280</strong></header><div className="x-counter-layout"><article><header><i /><span><b>Your profile</b><small>@username · now</small></span><AppIcon name="global" /></header><p>{input || "Start writing to see the weighted character count and thread preview."}</p><footer><AppIcon name="heart" /><AppIcon name="send" /><AppIcon name="archive" /></footer></article><div className="x-count-dial" style={{ "--social-progress": `${Math.min(100, count / 2.8)}%` } as CSSProperties}><span><b>{Math.max(0, 280 - count)}</b><small>left</small></span></div></div><footer><span>{values.xThreadSplit !== false ? "Auto thread on" : "Single post"}</span><span>{values.xWeightedCount !== false ? "Weighted count" : "Raw count"}</span></footer></div>;
  }
  if (operation === "linkedin-format")
    return <div className={`social-live-workbench linkedin-preview view-${String(values.linkedinPreview || "desktop")}`}>{artwork}<header><span className="eyebrow">LinkedIn hook preview</span><em>{String(values.linkedinPreview || "desktop")}</em></header><article><header><i /><span><b>Professional profile</b><small>Now · Public</small></span><AppIcon name="global" /></header>{String(values.input || "").split(/(?<=[.!?])\s+/).slice(0, 5).map((line, index) => <p className={index === Number(values.linkedinHookLines || 3) ? "fold-line" : ""} key={index}>{line}</p>)}<b className="see-more">…see more</b><footer><span><AppIcon name="heart" />React</span><span><AppIcon name="send" />Share</span></footer></article></div>;
  if (operation === "social-format")
    return <div className="social-live-workbench platform-format-preview">{artwork}<header><span className="eyebrow">Per-platform preview</span><strong>{String(values.platform || "instagram")}</strong></header><div className="platform-preview-tabs">{["instagram", "linkedin", "x", "facebook"].map((platform) => <span className={values.platform === platform ? "active" : ""} key={platform}>{platform}</span>)}</div><article className={`frame-${String(values.socialPreview || "mobile")}`}><header><i /><span><b>Your profile</b><small>Post preview</small></span></header>{String(values.input || "").split(/\n/).filter(Boolean).slice(0, 6).map((line, index) => <p key={index}>{line}</p>)}<footer><AppIcon name="heart" /><AppIcon name="send" /><AppIcon name="archive" /></footer></article><div className="platform-limit-meter"><i style={{ width: `${Math.min(100, [...String(values.input || "")].length / 2.8)}%` }} /><span>{values.socialRespectLimit !== false ? "Limit guard active" : "Limit guard off"}</span></div></div>;
  if (operation === "hashtag-generator") {
    const topic = String(values.topic || "topic").trim().split(/\s+/).slice(0, 3);
    return <div className="social-live-workbench hashtag-cluster-preview">{artwork}<header><span className="eyebrow">Topic cluster map</span><em>{String(values.hashtagStrategy || "mixed")}</em></header><div className="hashtag-orbit"><span className="center">#</span>{[...topic, "ideas", "community", "tips", "daily"].map((word, index) => <span className={`tag tag-${index}`} key={`${word}-${index}`}>#{word}<small>{Math.max(Number(values.hashtagMinScore || 60), 94 - index * 5)}%</small></span>)}</div><footer><span>Broad</span><span>Focused</span><span>Niche</span></footer></div>;
  }
  if (operation === "youtube-titles")
    return <div className="social-live-workbench youtube-title-preview">{artwork}<header><span className="eyebrow">Title score board</span><strong>{String(values.titlePattern || "balanced")}</strong></header><div className="title-preview-list">{[96, 91, 87, 82].map((score, index) => <article key={score}><b>{index + 1}</b><span><i style={{ width: `${78 - index * 9}%` }} /><i style={{ width: `${46 + index * 5}%` }} /></span><em>{score}</em></article>)}</div><div className="thumbnail-title-fit"><span><AppIcon name="gallery-wide-bold-duotone" /></span><div><i /><i /><small>{Number(values.titleMaxLength || 70)} character fit guide</small></div></div></div>;
  if (operation === "instagram-captions")
    return <div className="social-live-workbench caption-phone-preview">{artwork}<header><span className="eyebrow">Caption anatomy</span><em>{String(values.tone || "friendly")}</em></header><div className="caption-phone"><header><i /><span /><AppIcon name="menu" /></header><main><div className="caption-media"><AppIcon name="gallery-wide-bold-duotone" /></div><p className="hook">{String(values.captionHook || "question")} hook appears above the fold.</p><p /><p /><footer>{values.captionHashtagPlacement === "none" ? "No hashtags" : "#topic #workflow #ideas"}</footer></main></div><aside><span><b>1</b>Hook</span><span><b>2</b>Context</span><span><b>3</b>CTA</span><span><b>4</b>Alt text</span></aside></div>;
  if (operation === "social-bio")
    return <div className="social-live-workbench bio-profile-preview">{artwork}<header><span className="eyebrow">Profile header preview</span><strong>{String(values.bioPlatform || "instagram")}</strong></header><div className="bio-platform-tabs">{["instagram", "x", "linkedin"].map((platform) => <span className={values.bioPlatform === platform ? "active" : ""} key={platform}>{platform}</span>)}</div><article><header><i>{String(values.name || "N").slice(0, 1)}</i><span><b>{String(values.name || "Your name")}</b><small>@profile</small></span></header><p>{String(values.niche || "Your niche")}</p>{values.bioIncludeCta !== false ? <strong>{String(values.bioCta || "Explore the latest work")}</strong> : null}<footer><span><b>0</b><small>posts</small></span><span><b>0</b><small>followers</small></span><span><b>0</b><small>following</small></span></footer></article><div className="bio-limit-ring"><b>{String(values.bioPlatform || "instagram") === "linkedin" ? 220 : String(values.bioPlatform || "instagram") === "x" ? 160 : 150}</b><small>character limit</small></div></div>;
  if (operation === "whatsapp-link")
    return <div className="social-live-workbench whatsapp-link-preview">{artwork}<header><span className="eyebrow">Click-to-chat preview</span><em>{String(values.whatsappOpenMode || "app")}</em></header><div className="whatsapp-preview-layout"><div className="chat-phone"><header><i /><span><b>New chat</b><small>+{String(values.phone || "")}</small></span></header><main><p>{String(values.message || "Your prefilled message appears here.")}</p></main><footer><span /><AppIcon name="send" /></footer></div><div className="qr-preview-grid">{Array.from({ length: 49 }, (_, index) => <i className={(index * 7 + index * index) % 5 < 2 ? "dark" : ""} key={index} />)}<span>{values.whatsappQr !== false ? "QR ready after build" : "QR disabled"}</span></div></div></div>;
  if (operation === "viral-hooks")
    return <div className="social-live-workbench hook-carousel-preview">{artwork}<header><span className="eyebrow">Swipeable hook deck</span><strong>{String(values.style || "curiosity")}</strong><em>{String(values.hookTone || "direct")}</em></header><div className="hook-preview-deck">{["problem", "curiosity", "story", "list"].map((framework, index) => <article style={{ "--hook-index": index } as CSSProperties} key={framework}><span>{framework}</span><i /><i /><i /><footer><b>{94 - index * 4}</b><small>hook score</small></footer></article>)}</div><footer>{Number(values.hookCount || 8)} options · no outcome guarantees</footer></div>;
  if (operation === "username-generator")
    return <div className="social-live-workbench username-filter-preview">{artwork}<header><span className="eyebrow">Username filter</span><em>Availability not claimed</em></header><div className="username-branch-map"><span className="source"><i>{String(values.name || "N").slice(0, 1)}</i><b>{String(values.name || "name")}</b></span><i className="trunk" />{["studio", "daily", "works", "notes"].map((suffix, index) => <span className="branch" style={{ "--branch-index": index } as CSSProperties} key={suffix}><b>@{String(values.name || "name").toLowerCase()}{values.usernameSeparator === "dot" ? "." : values.usernameSeparator === "underscore" ? "_" : ""}{suffix}</b><small>{String(values.name || "name").length + suffix.length} chars</small></span>)}</div><div className="username-filter-meter"><span>Readable</span><i><b style={{ width: `${Math.min(100, Number(values.usernameMaxLength || 20) * 4)}%` }} /></i><span>{Number(values.usernameMaxLength || 20)} max</span></div></div>;
  if (["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(operation)) {
    const platform = operation.split("-")[0];
    return <div className={`social-live-workbench embed-builder-preview platform-${platform}`}>{artwork}<header><span className="eyebrow">Official embed builder</span><strong>{platform}</strong><em>{Number(values.embedWidth || 500)}px</em></header><div className="embed-builder-layout"><div className={`embed-browser-card theme-${String(values.embedTheme || "light")}`}><header><i /><i /><i /><span>Public post</span></header><main><div className="embed-profile-placeholder"><i /><span><b /><small /></span></div><div className="embed-media-placeholder"><AppIcon name={operation === "tiktok-embed" ? "video-frame-play-horizontal-bold-duotone" : "gallery-wide-bold-duotone"} /></div><footer><AppIcon name="heart" /><AppIcon name="send" /></footer></main></div><div className="embed-code-rail"><AppIcon name="code-square-bold-duotone" /><i /><i /><i /><span>{values.embedResponsive !== false ? "Responsive" : "Fixed"}</span></div></div></div>;
  }
  if (operation === "instagram-link-clean") {
    const original = String(values.url || "https://instagram.com/reel/example/?igsh=tracking");
    const clean = original.split(/[?#]/)[0];
    return <div className="social-live-workbench link-clean-preview">{artwork}<header><span className="eyebrow">Tracking cleanup diff</span><em>{values.linkRemoveTracking !== false ? "Clean" : "Preserve"}</em></header><div className="link-clean-flow"><section><small>Original</small><code>{original}</code><span className="removed">?igsh=tracking</span></section><i><AppIcon name="arrowRight" /></i><section className="clean"><small>Canonical</small><code>{clean}</code><span><AppIcon name="check" />Ready to copy</span></section></div></div>;
  }
  if (operation === "social-share-link")
    return <div className="social-live-workbench share-router-preview">{artwork}<header><span className="eyebrow">Share-dialog router</span><strong>{String(values.platform || "x")}</strong><em>{String(values.sharePreview || "dialog")}</em></header><div className="share-router"><span className="source"><AppIcon name="link-circle-bold-duotone" /><b>Encoded URL</b></span><i /><div>{["x", "facebook", "linkedin", "reddit", "whatsapp"].map((platform, index) => <span className={values.platform === platform ? "active" : ""} key={platform} style={{ "--share-index": index } as CSSProperties}><AppIcon name="send" /><b>{platform}</b></span>)}</div></div><div className="share-dialog-mini"><header><i /><span><b>Share page</b><small>{String(values.platform || "x")}</small></span></header><p>{values.shareIncludeMessage !== false ? String(values.message || "Your message") : "URL only"}</p><footer><AppIcon name="send" />Open dialog</footer></div></div>;
  return null;
}

function careerPreviewTokens(value: unknown, limit = 10) {
  const ignored = new Set(["with", "that", "this", "from", "your", "have", "will", "about", "role", "work", "team", "and", "the", "for"]);
  return [...new Set((String(value || "").toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) || []).filter((word) => !ignored.has(word)))].slice(0, limit);
}

function careerLiveMatch(values: Values) {
  const resume = String(values.resumeText || "").toLowerCase();
  const terms = careerPreviewTokens(values.jobDescription, 14);
  const matched = terms.filter((term) => resume.includes(term));
  const missing = terms.filter((term) => !resume.includes(term));
  const score = terms.length ? Math.round((matched.length / terms.length) * 100) : 0;
  return { terms, matched, missing, score };
}

function CareerResumePaper({ values, cv = false }: { values: Values; cv?: boolean }) {
  const skills = String(values.skills || "").split(/[,\n]/).map((item) => item.trim()).filter(Boolean).slice(0, 8);
  const experience = String(values.experience || "").split(/\n/).map((item) => item.trim()).filter(Boolean).slice(0, 4);
  const accent = String(values.careerAccent || "#176BFF");
  return (
    <motion.article
      className={`career-resume-paper template-${String(values.careerTemplate || "modern")} density-${String(values.careerDensity || "balanced")}`}
      style={{ "--career-paper-accent": accent } as CSSProperties}
      layout
      transition={{ type: "spring", stiffness: 260, damping: 28 }}
    >
      <header><h3>{String(values.fullName || "Your name")}</h3><strong>{String(values.targetRole || "Target role")}</strong><p>{[values.email, values.phone, values.location].filter(Boolean).join("  •  ")}</p></header>
      {values.careerShowSummary !== false ? <section><h4>{cv ? "Professional profile" : "Summary"}</h4><p>{String(values.summary || "Add a focused profile that connects your evidence with the role.")}</p></section> : null}
      {skills.length ? <section><h4>Core skills</h4><div className="career-paper-skills">{skills.map((skill) => <span key={skill}>{skill}</span>)}</div></section> : null}
      <section><h4>{cv ? "Appointments & experience" : "Experience"}</h4><ul>{experience.map((item) => <li key={item}>{item}</li>)}</ul></section>
      {cv && String(values.research || "").trim() ? <section><h4>Research & projects</h4><p>{String(values.research).split("\n").slice(0, 2).join("  •  ")}</p></section> : null}
      {Boolean(values.careerShowProjects) && !cv ? <section><h4>Selected projects</h4><p>Project evidence appears here when added.</p></section> : null}
      <section><h4>Education</h4><p>{String(values.education || "Add education or relevant credentials")}</p></section>
      <footer><span>ATS-readable layout</span><span>Page 1 / {Number(values.careerPageLength || 1)}</span></footer>
    </motion.article>
  );
}

function CareerStructuredEmpty({ tool, values }: { tool: ToolDefinition; values: Values }) {
  const operation = tool.operation;
  if (["resume-build", "resume-template", "cv-build"].includes(operation)) {
    const filled = [values.fullName, values.targetRole, values.summary, values.skills, values.experience, values.education].filter((value) => String(value || "").trim()).length;
    const readiness = Math.round((filled / 6) * 100);
    return (
      <div className="career-live-workbench resume-builder-preview">
        <header><span><i className="live-dot" /> Live document</span><div><em>{String(values.careerTemplate || "modern")}</em><strong>{readiness}% complete</strong></div></header>
        <div className="career-document-stage"><div className="career-page-rail"><span className="active">1</span>{Number(values.careerPageLength || 1) > 1 ? <span>2</span> : null}<i /></div><CareerResumePaper values={values} cv={operation === "cv-build"} /><aside><span><AppIcon name="shield" /><b>ATS-safe</b><small>No columns or parsing traps</small></span><span><AppIcon name="documents-bold-duotone" /><b>Editable DOCX</b><small>Real document export</small></span><span><AppIcon name="magic" /><b>Live style</b><small>Controls update this page</small></span></aside></div>
      </div>
    );
  }
  if (operation === "ats-check") {
    const match = careerLiveMatch(values);
    const sections = ["Summary", "Skills", "Experience", "Education"];
    return (
      <div className="career-live-workbench ats-audit-preview">
        <header><span><i className="live-dot" /> Live ATS evidence map</span><em>{String(values.atsStrictness || "balanced")}</em></header>
        <div className="ats-dashboard-grid"><div className="career-score-ring" style={{ "--career-score": `${match.score * 3.6}deg` } as CSSProperties}><span><b>{match.score}</b><small>alignment</small></span></div><section><h3>Target-term coverage</h3><div className="ats-keyword-stream">{match.matched.slice(0, 7).map((term) => <span className="matched" key={term}><AppIcon name="check" />{term}</span>)}{match.missing.slice(0, 5).map((term) => <span className="missing" key={term}><AppIcon name="search" />{term}</span>)}</div><p>Green terms are present. Review amber gaps only when your experience honestly supports them.</p></section></div>
        <div className="ats-section-lanes">{sections.map((section, index) => { const found = String(values.resumeText || "").toLowerCase().includes(section.toLowerCase()); return <span className={found ? "found" : ""} key={section}><i>{index + 1}</i><b>{section}</b><small>{found ? "Detected" : "Review"}</small></span>; })}</div>
      </div>
    );
  }
  if (operation === "job-match") {
    const match = careerLiveMatch(values);
    return (
      <div className="career-live-workbench job-match-preview">
        <header><span><i className="live-dot" /> Evidence alignment</span><strong>{String(values.targetRole || "Target role")}</strong></header>
        <div className="match-flow"><section><span className="eyebrow">Your evidence</span>{match.matched.slice(0, 6).map((term) => <b key={term}>{term}</b>)}</section><div className="match-bridge"><i /><strong>{match.score}%</strong><small>language overlap</small><i /></div><section><span className="eyebrow">Role signals</span>{match.missing.slice(0, 6).map((term) => <b key={term}>{term}</b>)}</section></div>
        <footer><span><AppIcon name="shield" /> No fit guarantee</span><span><AppIcon name="search" /> Traceable keyword evidence</span></footer>
      </div>
    );
  }
  if (operation === "cover-letter-build") {
    const evidence = String(values.achievements || "").split("\n").filter(Boolean);
    return (
      <div className="career-live-workbench cover-letter-preview">
        <header><span><i className="live-dot" /> Live letter anatomy</span><em>{String(values.coverTone || "confident")}</em></header>
        <div className="cover-letter-stage"><article><small>{String(values.fullName || "Your name")} • {String(values.email || "email")}</small><p>Dear {String(values.hiringManager || "Hiring Team")},</p><h3>{values.coverOpening === "impact" ? `I am applying with a record of ${evidence[0] || "relevant impact"}.` : `I am excited to apply for the ${String(values.targetRole || "role")} position at ${String(values.company || "the company")}.`}</h3><p>Your need for {String(values.jobDescription || "a capable teammate").slice(0, 150)}…</p><blockquote>{evidence[0] || "Add a verified achievement to create a stronger evidence paragraph."}</blockquote><p>I would welcome the opportunity to discuss how my experience can support your priorities.</p></article><aside>{["Role-specific opening", "Company context", "Verified evidence", "Clear close"].map((item, index) => <span key={item}><b>{index + 1}</b>{item}</span>)}</aside></div>
      </div>
    );
  }
  if (operation === "achievement-bullets") {
    const duty = String(values.duty || "Your responsibility").replace(/^(Responsible for|Helped with)\s+/i, "");
    return (
      <div className="career-live-workbench achievement-preview">
        <header><span><i className="live-dot" /> Responsibility-to-impact lab</span><em>{Number(values.bulletCount || 6)} variants</em></header>
        <div className="achievement-transform"><article><small>Before</small><p>{String(values.duty || "Add a rough responsibility.")}</p></article><i><AppIcon name="arrowRight" /></i><article className="after"><small>After</small><p><b>Improved</b> {duty.charAt(0).toLowerCase()}{duty.slice(1)}, resulting in <mark>{String(values.metricHint || "[add verified result]")}</mark>.</p></article></div>
        <div className="achievement-formula"><span><b>Action</b>Strong verb</span><i>+</i><span><b>Scope</b>What changed</span><i>+</i><span><b>Evidence</b>Your real result</span></div>
      </div>
    );
  }
  if (operation === "linkedin-optimize") {
    const skills = String(values.skills || "").split(/[,\n]/).filter(Boolean).slice(0, 5);
    return (
      <div className="career-live-workbench linkedin-career-preview">
        <header><span><i className="live-dot" /> Recruiter-view preview</span><em>{String(values.linkedinHeadlineStyle || "value")}</em></header>
        <article><div className="linkedin-cover"><i /></div><div className="linkedin-identity"><span>{String(values.fullName || "N").slice(0, 1)}</span><div><h3>{String(values.fullName || "Your name")}</h3><p>{String(values.targetRole || "Target role")} | {skills.slice(0, 3).join(" | ")}</p><small>Open to relevant conversations</small></div></div><section><h4>About</h4><p>{String(values.about || "Add a concise description of the value you create.")}</p></section><footer>{skills.map((skill) => <span key={skill}>{skill.trim()}</span>)}</footer></article>
        <div className="linkedin-keyword-meter"><span>Headline clarity</span><i><b style={{ width: `${Math.min(96, 55 + skills.length * 8)}%` }} /></i><strong>{Math.min(96, 55 + skills.length * 8)}%</strong></div>
      </div>
    );
  }
  if (operation === "interview-prep") {
    const signals = careerPreviewTokens(values.jobDescription, 5);
    return (
      <div className="career-live-workbench interview-prep-preview">
        <header><span><i className="live-dot" /> Practice room</span><div><em>{String(values.interviewDifficulty || "mid-senior")}</em><strong>{Number(values.interviewQuestionCount || 10)} prompts</strong></div></header>
        <div className="interview-stage"><aside>{signals.map((signal, index) => <span key={signal}><i>{index + 1}</i>{signal}</span>)}</aside><article><span className="question-number">Question 01</span><h3>Walk me through a project that best demonstrates your readiness for a {String(values.targetRole || "target")} role.</h3><div className="star-track">{["Situation", "Task", "Action", "Result"].map((step, index) => <span key={step}><i>{index + 1}</i><b>{step}</b></span>)}</div><footer><span>90 sec target</span><span>Evidence first</span></footer></article><div className="interview-timer"><AppIcon name="clock-circle-bold-duotone" /><b>01:30</b><small>practice timer</small></div></div>
      </div>
    );
  }
  return null;
}

function CareerStructuredResult({ tool, result }: { tool: ToolDefinition; result: ProcessResult }) {
  const data = (result.data || {}) as Record<string, unknown>;
  if (["resume-build", "resume-template", "cv-build", "cover-letter-build"].includes(tool.operation))
    return <div className="career-result career-document-result"><div className="career-result-paper"><span className="eyebrow">Editable document ready</span>{String(result.text || "").split("\n").slice(0, 15).map((line, index) => line ? index === 0 ? <h2 key={index}>{line}</h2> : <p key={index}>{line}</p> : <br key={index} />)}</div><aside><span className="career-result-check"><AppIcon name="check" /></span><h2>{result.message || "Career document ready"}</h2><p>Open the DOCX in Word, Google Docs, or LibreOffice and review every detail before applying.</p><div className="result-details">{(result.details || []).map((detail) => <span key={detail}><AppIcon name="check" />{detail}</span>)}</div></aside></div>;
  if (tool.operation === "ats-check" || tool.operation === "job-match") {
    const score = Number(data.score || data.coverage || 0);
    const components = (data.components || {}) as Record<string, number>;
    const matchData = data.match && typeof data.match === "object" ? data.match as Record<string, unknown> : {};
    const matched = (Array.isArray(data.matched) ? data.matched : Array.isArray(matchData.matched) ? matchData.matched : []) as string[];
    const missing = (Array.isArray(data.missing) ? data.missing : Array.isArray(matchData.missing) ? matchData.missing : []) as string[];
    return <div className="career-result ats-result"><header><div className="career-score-ring" style={{ "--career-score": `${score * 3.6}deg` } as CSSProperties}><span><b>{score}</b><small>guidance</small></span></div><div><span className="eyebrow">Evidence-based result</span><h2>{score >= 80 ? "Strong alignment to refine" : score >= 60 ? "Promising alignment with gaps" : "Build more role evidence"}</h2><p>This score explains its inputs and never claims to reproduce a specific employer system.</p></div></header>{Object.keys(components).length ? <div className="career-score-bars">{Object.entries(components).map(([label, value]) => <span key={label}><small>{humanizeScoreKey(label)}</small><i><b style={{ width: `${value}%` }} /></i><strong>{value}</strong></span>)}</div> : null}<div className="career-term-columns"><section><h3>Matched evidence</h3>{matched.slice(0, 12).map((term: string) => <span key={term}><AppIcon name="check" />{term}</span>)}</section><section><h3>Gaps to verify</h3>{missing.slice(0, 12).map((term: string) => <span key={term}><AppIcon name="search" />{term}</span>)}</section></div></div>;
  }
  if (tool.operation === "achievement-bullets") {
    const bullets = (Array.isArray(data.bullets) ? data.bullets : String(result.text || "").split("\n")) as string[];
    return <div className="career-result bullet-result"><header><span><AppIcon name="magic" /></span><div><span className="eyebrow">Impact-ready options</span><h2>Choose the strongest truthful version</h2></div></header><div>{bullets.map((bullet: string, index: number) => <article key={`${bullet}-${index}`}><b>{String(index + 1).padStart(2, "0")}</b><p>{bullet}</p><span>{data.metricProvided ? "Metric preserved" : "Verify result"}</span></article>)}</div></div>;
  }
  if (tool.operation === "linkedin-optimize")
    return <div className="career-result linkedin-result"><header><span className="eyebrow">Optimized profile kit</span><h2>{String(data.headline || "Headline ready")}</h2></header><article><h3>About</h3>{String(data.about || result.text || "").split("\n").filter(Boolean).map((line) => <p key={line}>{line}</p>)}</article><footer>{(Array.isArray(data.skills) ? data.skills : []).map((skill: string) => <span key={skill}>{skill}</span>)}</footer></div>;
  if (tool.operation === "interview-prep") {
    const questions = (Array.isArray(data.questions) ? data.questions : []) as Array<{ question?: string; theme?: string; starPrompt?: { situation?: string; action?: string; result?: string } }>;
    return <div className="career-result interview-result"><header><span className="eyebrow">Practice plan ready</span><h2>Rehearse evidence, not scripts</h2><p>Use the prompts to structure authentic examples and concise reflection.</p></header><div>{questions.slice(0, 10).map((item, index) => <article key={`${item.question}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><div><small>{item.theme || "Practice"}</small><h3>{item.question}</h3>{item.starPrompt ? <p>STAR: {item.starPrompt.situation} → {item.starPrompt.action} → {item.starPrompt.result}</p> : null}</div></article>)}</div></div>;
  }
  return null;
}

function StructuredEmptyReference({
  tool,
  values,
}: {
  tool: ToolDefinition;
  values: Values;
}) {
  if (tool.category === "career")
    return <CareerStructuredEmpty tool={tool} values={values} />;
  if (tool.category === "calculators")
    return <CalculatorStructuredEmpty tool={tool} values={values} />;
  if (tool.category === "social")
    return <SocialStructuredEmpty tool={tool} values={values} />;
  if (tool.category === "document")
    return <DocumentStructuredEmpty tool={tool} values={values} />;
  if (tool.category === "developer")
    return <DeveloperStructuredEmpty tool={tool} values={values} />;
  if (tool.category === "text")
    return <TextStructuredEmpty tool={tool} values={values} />;
  if (tool.operation === "webpage-to-pdf")
    return (
      <div className="webpage-pdf-empty">
        <div
          className={`webpage-print-canvas ${String(values.pageOrientation ?? "portrait")}`}
        >
          <div className="browser-source-card">
            <header>
              <i />
              <i />
              <i />
              <span>
                {
                  String(values.input || "https://example.com")
                    .replace(/^https?:\/\//, "")
                    .split("/")[0]
                }
              </span>
            </header>
            <main>
              <b />
              <i />
              <i />
              <section>
                <span />
                <span />
                <span />
              </section>
            </main>
          </div>
          <div className="print-engine">
            <AppIcon name="printer-bold-duotone" size={38} />
            <i />
            <AppIcon name="arrowRight" />
          </div>
          <article>
            <header />
            <h3 />
            <p />
            <p />
            <div />
            <footer>{values.printHeaders ? "URL · date" : ""}</footer>
          </article>
        </div>
        <div className="webpage-print-metrics">
          <span>
            <AppIcon name="documents-bold-duotone" />
            <small>Paper</small>
            <strong>{String(values.pageSize ?? "A4")}</strong>
          </span>
          <span>
            <AppIcon name="slider" />
            <small>Orientation</small>
            <strong>{String(values.pageOrientation ?? "portrait")}</strong>
          </span>
          <span>
            <AppIcon name="gallery-wide-bold-duotone" />
            <small>Background</small>
            <strong>{values.printBackground ? "Included" : "Hidden"}</strong>
          </span>
        </div>
      </div>
    );
  if (tool.operation === "youtube-thumbnail") {
    const videoId = getYoutubeId(String(values.input ?? ""));
    const resolution = String(values.thumbnailResolution ?? "maxresdefault");
    const dimensions: Record<string, string> = {
      maxresdefault: "1280 × 720",
      sddefault: "640 × 480",
      hqdefault: "480 × 360",
      mqdefault: "320 × 180",
    };
    return (
      <div className="youtube-thumbnail-workbench">
        <header>
          <span>
            <i className="live-dot" /> Public thumbnail preview
          </span>
          <em>{dimensions[resolution]}</em>
        </header>
        <div className="youtube-thumbnail-canvas">
          {videoId ? (
            <img
              src={`https://i.ytimg.com/vi/${videoId}/${resolution}.jpg`}
              alt="Requested public YouTube thumbnail preview"
            />
          ) : (
            <span>
              <AppIcon name="gallery-wide-bold-duotone" size={50} />
              Add a valid YouTube URL
            </span>
          )}
          <i className="resolution-ruler horizontal" />
          <i className="resolution-ruler vertical" />
          <b>{dimensions[resolution]}</b>
        </div>
        <div className="youtube-resolution-cards">
          {[
            ["MAX", "16:9", resolution === "maxresdefault"],
            ["SD", "4:3", resolution === "sddefault"],
            ["HQ", "4:3", resolution === "hqdefault"],
            ["MQ", "16:9", resolution === "mqdefault"],
          ].map(([label, aspect, selected]) => (
            <span className={selected ? "selected" : ""} key={String(label)}>
              <AppIcon name="gallery-wide-bold-duotone" />
              <small>{aspect}</small>
              <strong>{label}</strong>
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (tool.operation === "youtube-video-preview") {
    const videoId = getYoutubeId(String(values.input ?? ""));
    const layout = String(values.youtubePreviewLayout ?? "desktop");
    return (
      <div className={`youtube-official-workbench layout-${layout}`}>
        <div className="youtube-official-card">
          <div className="youtube-official-image">
            {videoId ? (
              <img
                src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                alt="Public YouTube preview"
              />
            ) : (
              <AppIcon name="video-frame-play-horizontal-bold-duotone" />
            )}
            <span>
              <AppIcon name="play-circle-bold-duotone" size={34} />
            </span>
          </div>
          <div className="youtube-official-copy">
            <i />
            <i />
            <span>
              <b />
              <small />
            </span>
          </div>
        </div>
        <footer>
          <span>
            <AppIcon name="global" />
            <small>Source</small>
            <strong>Official oEmbed</strong>
          </span>
          <span>
            <AppIcon name="window" />
            <small>Layout</small>
            <strong>{layout}</strong>
          </span>
          <span>
            <AppIcon name="shield" />
            <small>Video file</small>
            <strong>Not copied</strong>
          </span>
        </footer>
      </div>
    );
  }
  if (tool.operation === "youtube-timestamp-link") {
    const minutes = Number(values.minutes ?? 0);
    const seconds = Number(values.seconds ?? 0);
    const total = Math.max(0, minutes * 60 + seconds);
    const chapterCount = String(values.chapters ?? "")
      .split(/\r?\n/)
      .filter((line) => line.includes("|")).length;
    return (
      <div className="youtube-timestamp-workbench">
        <header>
          <span>
            <AppIcon name="clock-circle-bold-duotone" /> Exact start link
          </span>
          <em>{formatTime(total)}</em>
        </header>
        <div className="timestamp-video-stage">
          <span>
            <AppIcon name="play-circle-bold-duotone" size={44} />
          </span>
          <div className="timestamp-track">
            <i style={{ width: `${Math.min(100, Math.max(4, total / 4))}%` }} />
            <b style={{ left: `${Math.min(96, Math.max(4, total / 4))}%` }} />
          </div>
          <small>Generated link opens here</small>
        </div>
        <div className="chapter-link-rail">
          {String(values.chapters ?? "")
            .split(/\r?\n/)
            .filter(Boolean)
            .slice(0, 4)
            .map((line, index) => {
              const [label, time] = line.split("|").map((part) => part.trim());
              return (
                <span key={`${line}-${index}`}>
                  <i>{index + 1}</i>
                  <b>{label || "Chapter"}</b>
                  <em>{time || "—"}</em>
                </span>
              );
            })}
        </div>
        <footer>
          <AppIcon name="link-circle-bold-duotone" />
          {chapterCount
            ? `${chapterCount} chapter links will be prepared`
            : "One clean timestamp link will be prepared"}
        </footer>
      </div>
    );
  }
  if (tool.operation === "youtube-download")
    return (
      <div className="youtube-download-workbench">
        <div className="creator-route-map">
          <span>
            <AppIcon name="video-frame-play-horizontal-bold-duotone" />
            <small>Public URL</small>
            <strong>Validate source</strong>
          </span>
          <i />
          <span className={values.youtubeRightsConfirmed ? "active" : ""}>
            <AppIcon name="shield" />
            <small>Permission</small>
            <strong>
              {values.youtubeRightsConfirmed ? "Confirmed" : "Required"}
            </strong>
          </span>
          <i />
          <span>
            <AppIcon name="download" />
            <small>Selected output</small>
            <strong>{String(values.mediaOutputFormat || "mp4").toUpperCase()}</strong>
          </span>
        </div>
        <div className="creator-safety-card">
          <img src={tool.artwork} alt="" />
          <span className="eyebrow">Creator-owned download</span>
          <h2>Real formats, real file</h2>
          <p>
            The private worker discovers every available source stream, merges
            video and audio when needed, and returns the format you selected.
          </p>
        </div>
      </div>
    );
  if (tool.operation === "instagram-download")
    return (
      <div
        className={`instagram-download-workbench frame-${String(values.instagramFrame ?? "reel")}`}
      >
        <div className="instagram-phone-preview">
          <header>
            <span />
            <i />
            <AppIcon name="menu" />
          </header>
          <main>
            <img src={tool.artwork} alt="" />
            <span className="platform-play-control">
              <AppIcon name="play-circle-bold-duotone" />
            </span>
            <aside>
              <AppIcon name="heart" />
              <AppIcon name="send" />
              <AppIcon name="archive" />
            </aside>
          </main>
          <footer>
            <b />
            <span>
              <i />
              <i />
            </span>
          </footer>
        </div>
        <div className="platform-validation-board instagram-validation-board">
          <span className="eyebrow">Public reel workflow</span>
          <h2>Validate the post first</h2>
          <p>
            Private, expired, or login-gated media stays unavailable. A valid
            public URL opens the official Instagram source.
          </p>
          <div>
            <span>
              <AppIcon name="link-circle-bold-duotone" />
              <small>URL shape</small>
              <strong>Post or reel</strong>
            </span>
            <span>
              <AppIcon name="global" />
              <small>Visibility</small>
              <strong>Public only</strong>
            </span>
          </div>
        </div>
      </div>
    );
  if (tool.operation === "tiktok-download")
    return (
      <div
        className={`tiktok-download-workbench view-${String(values.tiktokView ?? "phone")}`}
      >
        <div className="tiktok-phone-preview">
          <div className="tiktok-video-surface">
            <img src={tool.artwork} alt="" />
            <span className="platform-play-control">
              <AppIcon name="play-circle-bold-duotone" />
            </span>
            <aside>
              <i />
              <AppIcon name="heart" />
              <AppIcon name="send" />
              <AppIcon name="music-notes-bold-duotone" />
            </aside>
          </div>
          <footer>
            <span />
            <span />
            <b />
          </footer>
        </div>
        <div className="tiktok-source-route">
          <span>
            <AppIcon name="smartphone-2-bold-duotone" />
            <small>Public video</small>
            <strong>Validate ID</strong>
          </span>
          <i />
          <span>
            <AppIcon name="shield" />
            <small>Availability</small>
            <strong>Platform decides</strong>
          </span>
          <i />
          <span>
            <AppIcon name="arrowRight" />
            <small>Result</small>
            <strong>Official source</strong>
          </span>
        </div>
      </div>
    );
  if (tool.operation === "facebook-download")
    return (
      <div className="facebook-download-workbench">
        <div className="facebook-post-preview">
          <header>
            <i />
            <span>
              <b />
              <small />
            </span>
            <AppIcon name="global" />
          </header>
          <main>
            <img src={tool.artwork} alt="" />
            <span className="platform-play-control">
              <AppIcon name="play-circle-bold-duotone" />
            </span>
          </main>
          <footer>
            <span>
              <AppIcon name="heart" /> Public post
            </span>
            <span>
              <AppIcon name="send" /> Official source
            </span>
          </footer>
        </div>
        <div className="facebook-visibility-lane">
          {[
            ["global", "Public", "Supported", true],
            ["lock", "Friends / group", "Cannot inspect", false],
            ["warning", "Deleted / gated", "Unavailable", false],
          ].map(([icon, label, status, active]) => (
            <span className={active ? "active" : ""} key={String(label)}>
              <AppIcon name={String(icon)} />
              <small>{label}</small>
              <strong>{status}</strong>
            </span>
          ))}
        </div>
      </div>
    );
  if (tool.operation === "x-download") {
    const cleaned = values.xCleanTracking !== false;
    return (
      <div className="x-download-workbench">
        <div className="x-post-preview">
          <header>
            <i />
            <span>
              <b />
              <small />
            </span>
            <AppIcon name="global" />
          </header>
          <p />
          <div>
            <img src={tool.artwork} alt="" />
            <span className="platform-play-control">
              <AppIcon name="play-circle-bold-duotone" />
            </span>
          </div>
          <footer>
            <AppIcon name="heart" />
            <AppIcon name="send" />
            <AppIcon name="archive" />
          </footer>
        </div>
        <div className="tracking-cleaner-rail">
          <header>
            <AppIcon name="slider" />
            <span>
              <small>Canonical URL</small>
              <strong>
                {cleaned ? "Tracking removed" : "Original query kept"}
              </strong>
            </span>
            <em>{cleaned ? "Clean" : "Raw"}</em>
          </header>
          <div>
            <span className="kept">x.com / user / status / id</span>
            <span className={cleaned ? "removed" : "kept"}>?s=20</span>
            <span className={cleaned ? "removed" : "kept"}>utm_source</span>
          </div>
        </div>
      </div>
    );
  }
  if (tool.operation === "vimeo-download")
    return (
      <div className="vimeo-download-workbench">
        <div className="vimeo-player-preview">
          <img src={tool.artwork} alt="" />
          <span className="platform-play-control">
            <AppIcon name="play-circle-bold-duotone" />
          </span>
          <footer>
            <i />
            <b />
            <AppIcon name="settings" />
          </footer>
        </div>
        <div className="vimeo-permission-board">
          <span>
            <AppIcon name="userCheck" />
            <small>Owner setting</small>
            <strong>Checked on Vimeo</strong>
          </span>
          <i />
          <span>
            <AppIcon name="download" />
            <small>Download button</small>
            <strong>Only when enabled</strong>
          </span>
          <p>
            This workbench never invents a media file when the creator has not
            provided an official download.
          </p>
        </div>
      </div>
    );
  if (tool.operation === "direct-media-download") {
    const rawUrl = String(values.input ?? "");
    const fileName =
      rawUrl.split(/[/?#]/).filter(Boolean).pop() || "media-file";
    const extension = fileName.includes(".")
      ? (fileName.split(".").pop()?.toUpperCase() ?? "MEDIA")
      : "MEDIA";
    const headerChecks: Array<[string, string, string]> = [
      ["file", "Filename", fileName],
      ["video-frame-play-horizontal-bold-duotone", "Extension", extension],
      ["database", "Content length", "Verified remotely"],
      ["shield", "Network safety", "Private hosts blocked"],
    ];
    return (
      <div className="direct-download-workbench">
        <div className="direct-header-inspector">
          <header>
            <span>
              <i />
              <i />
              <i />
            </span>
            <b>HTTPS remote header check</b>
            <em>250 MB limit</em>
          </header>
          <div>
            {headerChecks.map(([icon, label, value]) => (
              <span key={label}>
                <AppIcon name={icon} />
                <small>{label}</small>
                <strong>{value}</strong>
                <AppIcon name="check" />
              </span>
            ))}
          </div>
        </div>
        <div className="direct-download-route">
          <img src={tool.artwork} alt="" />
          <span>
            <AppIcon name="global" />
            <b>Remote HTTPS file</b>
          </span>
          <i />
          <span>
            <AppIcon name="shield" />
            <b>Safe proxy stream</b>
          </span>
          <i />
          <span>
            <AppIcon name="download" />
            <b>Real attachment</b>
          </span>
        </div>
      </div>
    );
  }
  if (tool.operation === "stream-download")
    return (
      <div className="stream-download-workbench">
        <div className="manifest-document">
          <header>
            <AppIcon name="document-text-bold-duotone" />
            <span>
              <small>HLS manifest</small>
              <strong>Master playlist tree</strong>
            </span>
            <em>.m3u8</em>
          </header>
          <div>
            {[72, 58, 84, 46, 66, 38].map((width, index) => (
              <i key={index} style={{ width: `${width}%` }} />
            ))}
          </div>
          <footer>
            <AppIcon name="shield" /> Metadata only · no segment copying
          </footer>
        </div>
        <div className="manifest-branch-lines">
          <i />
          <i />
          <i />
        </div>
        <div className="manifest-track-tree">
          <span className={values.inspectRenditions !== false ? "active" : ""}>
            <AppIcon name="window" />
            <small>Video</small>
            <strong>Renditions</strong>
          </span>
          <span className={values.inspectAudio !== false ? "active" : ""}>
            <AppIcon name="music-notes-bold-duotone" />
            <small>Audio</small>
            <strong>Groups</strong>
          </span>
          <span className={values.inspectSubtitles !== false ? "active" : ""}>
            <AppIcon name="documents-bold-duotone" />
            <small>Text</small>
            <strong>Subtitles</strong>
          </span>
        </div>
      </div>
    );
  if (isMediaDownloadOperation(tool.operation))
    return (
      <div className="media-download-empty">
        <div className="media-download-empty-art">
          <img src="/tool-art/video.webp" alt="" />
          <span>
            <AppIcon name={getToolIcon(tool)} size={34} />
          </span>
        </div>
        <span className="eyebrow">Permission-aware media workflow</span>
        <h2>Paste the public media URL</h2>
        <p>
          The tool validates the source first. Direct media files can download
          here; platform pages open the official download or viewing options.
        </p>
        <div>
          <span>
            <AppIcon name="link-circle-bold-duotone" />
            <b>1. Add URL</b>
          </span>
          <span>
            <AppIcon name="shield" />
            <b>2. Check source</b>
          </span>
          <span>
            <AppIcon name="download" />
            <b>3. Use allowed option</b>
          </span>
        </div>
      </div>
    );
  if (
    ["instagram-embed", "tiktok-embed", "x-embed", "facebook-embed"].includes(
      tool.operation,
    )
  )
    return (
      <div className="embed-empty-studio">
        <div className="embed-browser">
          <header>
            <i />
            <i />
            <i />
            <b />
          </header>
          <main>
            <AppIcon name={getToolIcon(tool)} size={46} />
            <span />
            <span />
            <span />
          </main>
        </div>
        <span className="eyebrow">Public content embed</span>
        <h2>Your validated embed code will appear here</h2>
        <p>Only public posts supported by the platform can render.</p>
      </div>
    );
  if (tool.category === "social")
    return (
      <div className="social-empty-studio">
        <div className="phone-preview">
          <header>
            <span>N</span>
            <i />
            <i />
          </header>
          <main>
            <b />
            <b />
            <b />
            <small />
          </main>
          <footer>
            <i />
            <i />
            <i />
          </footer>
        </div>
        <span className="eyebrow">Platform-ready preview</span>
        <h2>See the finished post here</h2>
      </div>
    );
  if (
    tool.category === "developer" ||
    ["csv-to-json", "json-to-csv", "markdown-to-html"].includes(tool.operation)
  )
    return (
      <div className="developer-empty-studio">
        <div className="validity-banner muted">
          <AppIcon name="code-square-bold-duotone" />
          Output workspace
        </div>
        <div className="ghost-code-lines">
          {Array.from({ length: 12 }, (_, index) => (
            <span key={index}>
              <i>{index + 1}</i>
              <b style={{ width: `${38 + ((index * 17) % 48)}%` }} />
            </span>
          ))}
        </div>
        <small>Run {tool.title.toLowerCase()} to populate this editor.</small>
      </div>
    );
  return (
    <div className="empty-result">
      <div className="empty-result-visual">
        <span>
          <AppIcon name={getToolIcon(tool)} size={42} />
        </span>
        <i>
          <AppIcon name="magic" size={19} />
        </i>
        <b>
          <AppIcon name="fileCheck" size={18} />
        </b>
      </div>
      <span className="eyebrow">Live preview</span>
      <h2>Your result will appear here</h2>
      <p>
        {String(values.input ?? "").trim()
          ? "Your input is ready. Run the tool to build the finished output."
          : "Add your content, then run the tool to see the finished result."}
      </p>
    </div>
  );
}
