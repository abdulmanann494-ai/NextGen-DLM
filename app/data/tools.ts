export type ToolMode = "file" | "text" | "calculator" | "url" | "form";

export type ToolCategory = {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  color: string;
  softColor: string;
  icon: string;
};

export type ToolDefinition = {
  slug: string;
  category: string;
  title: string;
  description: string;
  mode: ToolMode;
  operation: string;
  accept?: string;
  multiple?: boolean;
  action: string;
  outputLabel?: string;
  featured?: boolean;
};

export const categories: ToolCategory[] = [
  {
    slug: "image",
    name: "Image Tools",
    shortName: "Image",
    description: "Convert, compress, resize, crop, and edit images locally.",
    color: "#f04f72",
    softColor: "#fff0f4",
    icon: "image",
  },
  {
    slug: "pdf",
    name: "PDF Tools",
    shortName: "PDF",
    description: "Convert, organize, sign, annotate, and optimize PDF files.",
    color: "#ff304b",
    softColor: "#fff0f2",
    icon: "file-text",
  },
  {
    slug: "video",
    name: "Video Tools",
    shortName: "Video",
    description: "Compress, convert, trim, mute, and repurpose video.",
    color: "#8d43ef",
    softColor: "#f6efff",
    icon: "video",
  },
  {
    slug: "audio",
    name: "Audio Tools",
    shortName: "Audio",
    description: "Convert, trim, compress, and change audio playback speed.",
    color: "#14a574",
    softColor: "#edfbf6",
    icon: "audio-lines",
  },
  {
    slug: "document",
    name: "Document Tools",
    shortName: "Document",
    description: "Work with Word, Excel, CSV, text, and invoice files.",
    color: "#3978ef",
    softColor: "#eef4ff",
    icon: "files",
  },
  {
    slug: "developer",
    name: "Developer Tools",
    shortName: "Developer",
    description: "Format, minify, encode, inspect, and clean developer data.",
    color: "#5d42ef",
    softColor: "#f1efff",
    icon: "code-2",
  },
  {
    slug: "text",
    name: "Text Tools",
    shortName: "Text",
    description: "Clean, transform, count, and format text instantly.",
    color: "#8f3fe4",
    softColor: "#f8efff",
    icon: "type",
  },
  {
    slug: "calculators",
    name: "Calculators",
    shortName: "Calculate",
    description: "Fast private calculations, conversions, and generators.",
    color: "#7b2bc3",
    softColor: "#f8efff",
    icon: "calculator",
  },
  {
    slug: "archive",
    name: "Archive Tools",
    shortName: "Archive",
    description: "Inspect and extract archive files without uploading them.",
    color: "#f08b28",
    softColor: "#fff6eb",
    icon: "archive",
  },
];

const imageTools: ToolDefinition[] = [
  ["compress-image", "Image Compressor", "Reduce image file size while preserving visual quality.", "compress-image", "Optimize Image"],
  ["jpg-to-png", "JPG to PNG Converter", "Convert JPG images to crisp PNG files.", "image-convert-png", "Convert to PNG"],
  ["png-to-jpg", "PNG to JPG Converter", "Create compact JPG files from PNG images.", "image-convert-jpg", "Convert to JPG"],
  ["image-to-webp", "Image to WebP", "Convert common image formats to fast WebP.", "image-convert-webp", "Convert to WebP"],
  ["heic-to-jpg", "HEIC to JPG", "Turn compatible HEIC photos into shareable JPG files.", "image-convert-jpg", "Convert to JPG"],
  ["resize-image", "Image Resizer", "Resize an image with consistent dimensions and proportions.", "resize-image", "Resize Image"],
  ["crop-image", "Photo Cropper", "Crop an image to a clean centered composition.", "crop-image", "Crop Image"],
  ["image-to-pdf", "Image to PDF", "Place one or more images into a downloadable PDF.", "image-to-pdf", "Create PDF"],
  ["gif-maker", "GIF Maker", "Combine selected images into an animated-ready file set.", "gif-maker", "Build GIF"],
  ["image-to-text", "Image to Text", "Read available image text using browser recognition support.", "image-to-text", "Extract Text"],
  ["remove-metadata", "Remove Image Metadata", "Re-encode an image to strip embedded metadata.", "remove-metadata", "Remove Metadata"],
  ["add-watermark", "Add Watermark", "Apply a clear text watermark without uploading the image.", "watermark", "Add Watermark"],
  ["photo-collage", "Photo Collage Maker", "Arrange selected photos into a clean grid collage.", "collage", "Create Collage"],
  ["passport-photo", "Passport Photo Maker", "Prepare a centered passport-style photo layout.", "passport", "Create Passport Photo"],
  ["favicon-generator", "Favicon Generator", "Generate a compact square favicon from an image.", "favicon", "Generate Favicon"],
  ["social-media-resizer", "Social Media Resizer", "Create a social-ready square image crop.", "social-resize", "Create Social Image"],
].map(([slug, title, description, operation, action], index) => ({
  slug,
  category: "image",
  title,
  description,
  mode: "file" as const,
  operation,
  accept: "image/*,.heic,.heif",
  multiple: slug === "image-to-pdf" || slug === "gif-maker" || slug === "photo-collage",
  action,
  featured: index < 6,
}));

const pdfTools: ToolDefinition[] = [
  ["compress-pdf", "Compress PDF", "Reduce PDF size while preserving document structure.", "pdf-optimize", "Compress PDF", false],
  ["pdf-to-word", "PDF to Word", "Extract readable PDF content into a Word-compatible document.", "pdf-to-word", "Convert to Word", false],
  ["pdf-to-jpg", "PDF to JPG", "Render the first PDF page as a shareable image preview.", "pdf-to-jpg", "Convert to JPG", false],
  ["pdf-to-excel", "PDF to Excel", "Extract table-like text into a spreadsheet-ready CSV.", "pdf-to-csv", "Convert to Excel", false],
  ["word-to-pdf", "Word to PDF", "Create a clean PDF from text or compatible document content.", "document-to-pdf", "Create PDF", false],
  ["jpg-to-pdf", "JPG to PDF", "Combine one or more images into a single PDF.", "image-to-pdf", "Create PDF", true],
  ["merge-pdf", "Merge PDF", "Combine multiple PDF documents in your selected order.", "merge-pdf", "Merge PDFs", true],
  ["split-pdf", "Split PDF", "Export each page as an individual PDF document.", "split-pdf", "Split PDF", false],
  ["delete-pdf-pages", "Delete PDF Pages", "Remove the last page from a PDF copy.", "delete-pdf-page", "Remove Page", false],
  ["password-protect-pdf", "Password Protect PDF", "Encrypt a PDF with a private AES-256 password in your browser.", "protect-pdf", "Protect PDF", false],
  ["remove-pdf-password", "Remove PDF Password", "Use the correct password to create an unlocked PDF copy.", "unlock-pdf", "Unlock PDF", false],
  ["sign-pdf", "Sign PDF", "Place a typed signature mark on the first PDF page.", "sign-pdf", "Sign PDF", false],
  ["pdf-annotator", "PDF Annotator", "Add a visible note to the first page of a PDF.", "annotate-pdf", "Annotate PDF", false],
  ["pdf-ocr", "PDF OCR", "Extract available document text for copying and search.", "pdf-to-text", "Extract Text", false],
  ["webpage-to-pdf", "Webpage to PDF", "Create a printable document from a public webpage address.", "webpage-to-pdf", "Prepare PDF", false],
  ["ppt-to-pdf", "PPTX to PDF", "Extract readable PPTX slide content into a clean PDF document.", "document-to-pdf", "Create PDF", false],
].map(([slug, title, description, operation, action, multiple], index) => ({
  slug: String(slug),
  category: "pdf",
  title: String(title),
  description: String(description),
  mode: slug === "webpage-to-pdf" ? ("url" as const) : ("file" as const),
  operation: String(operation),
  accept: slug === "word-to-pdf" ? ".txt,.md,.docx" : slug === "jpg-to-pdf" ? "image/*" : slug === "ppt-to-pdf" ? ".pptx,.txt,.md" : ".pdf",
  multiple: Boolean(multiple),
  action: String(action),
  featured: index < 8,
}));

const videoTools: ToolDefinition[] = [
  ["compress-video", "Video Compressor", "Reduce video size using browser-supported recording.", "video-compress", "Compress Video", "video/*"],
  ["convert-video", "Video Converter", "Convert compatible video into a browser-friendly WebM file.", "video-convert", "Convert Video", "video/*"],
  ["trim-video", "Trim Video", "Create a shorter clip from the start of a video.", "video-trim", "Trim Video", "video/*"],
  ["video-to-gif", "Video to GIF", "Create a short animated GIF from a video.", "video-to-gif", "Create GIF", "video/*"],
  ["video-to-mp3", "Video to Audio", "Extract the audio track into a portable WAV file.", "media-to-audio", "Extract Audio", "video/*"],
  ["mp4-to-mp3", "MP4 to Audio", "Extract MP4 audio into a portable WAV file.", "media-to-audio", "Extract Audio", "video/mp4,.mp4"],
  ["mute-video", "Mute Video", "Create a new video copy without its audio track.", "video-mute", "Mute Video", "video/*"],
  ["youtube-thumbnail", "YouTube Thumbnail", "Preview and download the public thumbnail for a YouTube video.", "youtube-thumbnail", "Get Thumbnail", ""],
  ["whatsapp-compressor", "WhatsApp Video Compressor", "Prepare a smaller video for convenient sharing.", "video-compress", "Compress for WhatsApp", "video/*"],
].map(([slug, title, description, operation, action, accept], index) => ({
  slug,
  category: "video",
  title,
  description,
  mode: slug === "youtube-thumbnail" ? ("url" as const) : ("file" as const),
  operation,
  accept,
  action,
  featured: index < 5,
}));

const audioTools: ToolDefinition[] = [
  ["compress-audio", "Audio Compressor", "Create a compact 22 kHz mono WAV copy in your browser.", "audio-compress", "Compress Audio"],
  ["convert-audio", "Audio Converter", "Convert compatible audio to a portable WAV file.", "audio-convert", "Convert Audio"],
  ["trim-audio", "Trim Audio", "Export a shorter section from the start of an audio file.", "audio-trim", "Trim Audio"],
  ["audio-speed", "Audio Speed Changer", "Create a faster or slower audio version.", "audio-speed", "Change Speed"],
].map(([slug, title, description, operation, action], index) => ({
  slug,
  category: "audio",
  title,
  description,
  mode: "file" as const,
  operation,
  accept: "audio/*",
  action,
  featured: index < 3,
}));

const documentTools: ToolDefinition[] = [
  ["excel-to-csv", "Excel to CSV", "Convert XLSX, CSV, TSV, or text tables into CSV output.", "table-to-csv", "Convert to CSV", ".csv,.tsv,.txt,.xlsx", "file"],
  ["csv-to-excel", "CSV to Excel", "Turn CSV data into a real XLSX spreadsheet file.", "csv-to-excel", "Convert to Excel", ".csv,.txt", "file"],
  ["txt-to-pdf", "TXT to PDF", "Create a polished PDF from plain text content.", "document-to-pdf", "Create PDF", ".txt,.md", "file"],
  ["word-counter", "Word Counter", "Count words, characters, sentences, and reading time.", "word-counter", "Count Words", "", "text"],
  ["merge-word", "Merge Word Documents", "Combine compatible text documents into one file.", "merge-text-docs", "Merge Documents", ".txt,.md,.docx", "file"],
  ["invoice-generator", "Invoice Generator", "Create a clean downloadable invoice from your details.", "invoice", "Create Invoice", "", "form"],
].map(([slug, title, description, operation, action, accept, mode], index) => ({
  slug,
  category: "document",
  title,
  description,
  mode: mode as ToolMode,
  operation,
  accept,
  multiple: slug === "merge-word",
  action,
  featured: index < 4,
}));

const developerTools: ToolDefinition[] = [
  ["json-formatter", "JSON Formatter", "Format, validate, and minify JSON data instantly.", "json-format", "Format JSON"],
  ["base64-encoder", "Base64 Encoder", "Encode or decode Base64 text safely in your browser.", "base64", "Encode Base64"],
  ["url-encoder", "URL Encoder", "Encode or decode URL text and query values.", "url-encode", "Encode URL"],
  ["qr-generator", "QR Code Generator", "Create a scannable QR-style code for text or links.", "qr", "Generate Code"],
  ["html-minifier", "HTML Minifier", "Remove avoidable spacing from HTML markup.", "html-minify", "Minify HTML"],
  ["css-minifier", "CSS Minifier", "Compact CSS while keeping its declarations readable.", "css-minify", "Minify CSS"],
  ["color-converter", "Color Converter", "Convert HEX colors into RGB values.", "color-convert", "Convert Color"],
  ["lorem-generator", "Lorem Ipsum Generator", "Generate clean placeholder copy for layouts.", "lorem", "Generate Text"],
  ["csv-viewer", "CSV Viewer", "Turn CSV data into a readable table preview.", "csv-view", "View CSV"],
  ["duplicate-line-remover", "Duplicate Line Remover", "Remove repeated lines while preserving their order.", "dedupe-lines", "Remove Duplicates"],
].map(([slug, title, description, operation, action], index) => ({
  slug,
  category: "developer",
  title,
  description,
  mode: "text" as const,
  operation,
  action,
  featured: index < 5,
}));

const textTools: ToolDefinition[] = [
  {
    slug: "case-converter",
    category: "text",
    title: "Case Converter",
    description: "Transform text between sentence, title, upper, and lower case.",
    mode: "text",
    operation: "case-convert",
    action: "Convert Case",
    featured: true,
  },
];

const calculatorTools: ToolDefinition[] = [
  ["age-calculator", "Age Calculator", "Calculate exact age and time until the next birthday.", "age", "Calculate Age"],
  ["percentage-calculator", "Percentage Calculator", "Calculate percentages, increases, and decreases.", "percentage", "Calculate Percentage"],
  ["unit-converter", "Unit Converter", "Convert common length values between units.", "unit", "Convert Units"],
  ["password-generator", "Password Generator", "Generate a strong random password locally.", "password", "Generate Password"],
  ["invoice-generator", "Invoice Generator", "Create a clean downloadable invoice from your details.", "invoice", "Create Invoice"],
].map(([slug, title, description, operation, action]) => ({
  slug,
  category: "calculators",
  title,
  description,
  mode: slug === "invoice-generator" ? ("form" as const) : ("calculator" as const),
  operation,
  action,
  featured: true,
}));

const archiveTools: ToolDefinition[] = [
  {
    slug: "zip-extractor",
    category: "archive",
    title: "ZIP Extractor",
    description: "Inspect and extract ZIP contents directly in your browser.",
    mode: "file",
    operation: "zip-extract",
    accept: ".zip,application/zip",
    action: "Extract ZIP",
    featured: true,
  },
];

export const tools: ToolDefinition[] = [
  ...imageTools,
  ...pdfTools,
  ...videoTools,
  ...audioTools,
  ...documentTools,
  ...developerTools,
  ...textTools,
  ...calculatorTools,
  ...archiveTools,
];

export function getCategory(slug: string) {
  return categories.find((category) => category.slug === slug);
}

export function getToolsByCategory(category: string) {
  return tools.filter((tool) => tool.category === category);
}

export function getTool(category: string, slug: string) {
  return tools.find((tool) => tool.category === category && tool.slug === slug);
}

export function toolHref(tool: ToolDefinition) {
  return `/tools/${tool.category}/${tool.slug}`;
}

export const distinctToolCount = new Set(tools.map((tool) => tool.slug)).size;
