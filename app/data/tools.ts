export type ToolMode = "file" | "text" | "calculator" | "url" | "form";

export type ToolField = {
  name: string;
  label: string;
  type: "text" | "url" | "number" | "date" | "time" | "select" | "textarea" | "range";
  defaultValue?: string | number;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<string | { label: string; value: string }>;
};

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
  icon?: string;
  fields?: ToolField[];
};

export const categories: ToolCategory[] = [
  { slug: "image", name: "Image Tools", shortName: "Image", description: "Convert, enhance, resize, crop, and transform images locally.", color: "#f04f72", softColor: "#fff0f4", icon: "gallery-wide-bold-duotone" },
  { slug: "pdf", name: "PDF Tools", shortName: "PDF", description: "Convert, organize, protect, annotate, and optimize PDF files.", color: "#ff304b", softColor: "#fff0f2", icon: "document-text-bold-duotone" },
  { slug: "video", name: "Video Tools", shortName: "Video", description: "Compress, convert, trim, mute, and repurpose video.", color: "#8d43ef", softColor: "#f6efff", icon: "video-frame-play-horizontal-bold-duotone" },
  { slug: "audio", name: "Audio Tools", shortName: "Audio", description: "Convert, trim, compress, reverse, and shape audio.", color: "#7c3aed", softColor: "#f5f1ff", icon: "music-notes-bold-duotone" },
  { slug: "document", name: "Document Tools", shortName: "Document", description: "Work with Word, Excel, CSV, JSON, Markdown, and text.", color: "#3978ef", softColor: "#eef4ff", icon: "documents-bold-duotone" },
  { slug: "developer", name: "Developer Tools", shortName: "Developer", description: "Format, encode, inspect, test, and generate developer data.", color: "#5d42ef", softColor: "#f1efff", icon: "code-square-bold-duotone" },
  { slug: "text", name: "Text Tools", shortName: "Text", description: "Clean, compare, extract, analyze, and transform text instantly.", color: "#8f3fe4", softColor: "#f8efff", icon: "text-field-focus-bold-duotone" },
  { slug: "calculators", name: "Calculators", shortName: "Calculate", description: "Fast private finance, health, time, and everyday calculations.", color: "#7b2bc3", softColor: "#f8efff", icon: "calculator-bold-duotone" },
  { slug: "social", name: "Social Tools", shortName: "Social", description: "Create better hooks, captions, links, bios, and social posts.", color: "#ef5f3d", softColor: "#fff2ee", icon: "hashtag-square-bold-duotone" },
  { slug: "archive", name: "Archive Tools", shortName: "Archive", description: "Create, inspect, and extract ZIP archives without uploads.", color: "#f08b28", softColor: "#fff6eb", icon: "archive-bold-duotone" },
];

type ToolSeed = [
  slug: string,
  title: string,
  description: string,
  operation: string,
  action: string,
  options?: Partial<ToolDefinition>,
];

function makeTools(category: string, mode: ToolMode, seeds: ToolSeed[], defaults: Partial<ToolDefinition> = {}): ToolDefinition[] {
  return seeds.map(([slug, title, description, operation, action, options], index) => ({
    slug,
    category,
    title,
    description,
    mode,
    operation,
    action,
    featured: index < 6,
    ...defaults,
    ...options,
  }));
}

const imageTools = makeTools("image", "file", [
  ["compress-image", "Image Compressor", "Reduce image size while preserving visual quality.", "compress-image", "Optimize Image"],
  ["jpg-to-png", "JPG to PNG Converter", "Convert JPG images to crisp PNG files.", "image-convert-png", "Convert to PNG"],
  ["png-to-jpg", "PNG to JPG Converter", "Create compact JPG files from PNG images.", "image-convert-jpg", "Convert to JPG"],
  ["image-to-webp", "Image to WebP", "Convert common image formats to fast WebP.", "image-convert-webp", "Convert to WebP"],
  ["heic-to-jpg", "HEIC to JPG", "Turn compatible HEIC photos into shareable JPG files.", "image-convert-jpg", "Convert to JPG"],
  ["resize-image", "Image Resizer", "Resize an image with consistent proportions.", "resize-image", "Resize Image"],
  ["crop-image", "Photo Cropper", "Crop an image to a centered square composition.", "crop-image", "Crop Image"],
  ["image-to-pdf", "Image to PDF", "Place one or more images into a downloadable PDF.", "image-to-pdf", "Create PDF", { multiple: true }],
  ["gif-maker", "GIF Maker", "Combine selected images into a real animated GIF.", "gif-maker", "Build GIF", { multiple: true }],
  ["image-to-text", "Image to Text", "Recognize English text from an image using local OCR.", "image-to-text", "Extract Text"],
  ["remove-metadata", "Remove Image Metadata", "Re-encode an image to strip embedded metadata.", "remove-metadata", "Remove Metadata"],
  ["add-watermark", "Add Watermark", "Apply a clear text watermark without uploading the image.", "watermark", "Add Watermark"],
  ["photo-collage", "Photo Collage Maker", "Arrange selected photos into a clean grid collage.", "collage", "Create Collage", { multiple: true }],
  ["passport-photo", "Passport Photo Maker", "Prepare a centered passport-style photo layout.", "passport", "Create Passport Photo"],
  ["favicon-generator", "Favicon Generator", "Generate a compact square favicon from an image.", "favicon", "Generate Favicon"],
  ["social-media-resizer", "Social Media Resizer", "Create a social-ready square image crop.", "social-resize", "Create Social Image"],
  ["rotate-image", "Rotate Image", "Rotate a photo 90 degrees clockwise.", "rotate-image", "Rotate Image"],
  ["flip-image", "Flip Image", "Mirror an image horizontally in one click.", "flip-image", "Flip Image"],
  ["blur-image", "Blur Image", "Create a softly blurred image copy.", "blur-image", "Blur Image"],
  ["pixelate-image", "Pixelate Image", "Create a bold privacy-friendly pixelated image.", "pixelate-image", "Pixelate Image"],
  ["grayscale-image", "Grayscale Image", "Turn a color image into a clean monochrome copy.", "grayscale-image", "Make Grayscale"],
  ["sepia-image", "Sepia Photo Filter", "Apply a warm classic sepia treatment.", "sepia-image", "Apply Sepia"],
  ["round-image-corners", "Round Image Corners", "Export an image with smooth transparent corners.", "round-corners", "Round Corners"],
  ["image-upscaler", "Image Upscaler", "Create a sharper two-times larger image copy.", "upscale-image", "Upscale Image"],
], { accept: "image/*,.heic,.heif" });

const pdfTools = makeTools("pdf", "file", [
  ["compress-pdf", "Compress PDF", "Reduce PDF size while preserving document structure.", "pdf-optimize", "Compress PDF"],
  ["pdf-to-word", "PDF to Word", "Extract readable PDF content into a Word-compatible document.", "pdf-to-word", "Convert to Word"],
  ["pdf-to-jpg", "PDF to JPG", "Render the first PDF page as a shareable image preview.", "pdf-to-jpg", "Convert to JPG"],
  ["pdf-to-excel", "PDF to Excel", "Extract table-like text into a spreadsheet-ready CSV.", "pdf-to-csv", "Convert to Excel"],
  ["word-to-pdf", "Word to PDF", "Create a clean PDF from DOCX, Markdown, or text.", "document-to-pdf", "Create PDF", { accept: ".txt,.md,.docx" }],
  ["jpg-to-pdf", "JPG to PDF", "Combine one or more images into a single PDF.", "image-to-pdf", "Create PDF", { accept: "image/*", multiple: true }],
  ["merge-pdf", "Merge PDF", "Combine multiple PDF documents in your selected order.", "merge-pdf", "Merge PDFs", { multiple: true }],
  ["split-pdf", "Split PDF", "Export each page as an individual PDF document.", "split-pdf", "Split PDF"],
  ["delete-pdf-pages", "Delete PDF Pages", "Remove the final page from a PDF copy.", "delete-pdf-page", "Remove Page"],
  ["password-protect-pdf", "Password Protect PDF", "Encrypt a PDF with a private AES-256 password.", "protect-pdf", "Protect PDF"],
  ["remove-pdf-password", "Remove PDF Password", "Use the correct password to create an unlocked copy.", "unlock-pdf", "Unlock PDF"],
  ["sign-pdf", "Sign PDF", "Place a typed signature mark on the first PDF page.", "sign-pdf", "Sign PDF"],
  ["pdf-annotator", "PDF Annotator", "Add a visible note to the first page of a PDF.", "annotate-pdf", "Annotate PDF"],
  ["pdf-ocr", "PDF OCR", "Extract selectable text, using OCR when needed.", "pdf-to-text", "Extract Text"],
  ["ppt-to-pdf", "PPTX to PDF", "Extract readable PPTX slide content into a clean PDF.", "document-to-pdf", "Create PDF", { accept: ".pptx,.txt,.md" }],
  ["rotate-pdf", "Rotate PDF", "Rotate every PDF page clockwise by 90 degrees.", "rotate-pdf", "Rotate PDF"],
  ["add-pdf-page-numbers", "Add PDF Page Numbers", "Place clear page numbers at the bottom of every page.", "number-pdf", "Add Page Numbers"],
  ["reverse-pdf-pages", "Reverse PDF Pages", "Reverse the complete page order of a PDF.", "reverse-pdf", "Reverse Pages"],
  ["clean-pdf-metadata", "PDF Metadata Cleaner", "Remove title, author, subject, and keyword metadata.", "clean-pdf-metadata", "Clean Metadata"],
  ["flatten-pdf", "Flatten PDF Forms", "Flatten completed form fields into a stable PDF copy.", "flatten-pdf", "Flatten PDF"],
], { accept: ".pdf" });

pdfTools.push({ slug: "webpage-to-pdf", category: "pdf", title: "Webpage to PDF", description: "Open a public webpage in a print-ready workflow and save it as PDF.", mode: "url", operation: "webpage-to-pdf", action: "Prepare Webpage" });

const videoTools = makeTools("video", "file", [
  ["compress-video", "Video Compressor", "Reduce video size using browser-supported recording.", "video-compress", "Compress Video"],
  ["convert-video", "Video Converter", "Convert compatible video into a browser-friendly WebM file.", "video-convert", "Convert Video"],
  ["trim-video", "Trim Video", "Create a shorter clip from the start of a video.", "video-trim", "Trim Video"],
  ["video-to-gif", "Video to GIF", "Create a short animated GIF from a video.", "video-to-gif", "Create GIF"],
  ["video-to-mp3", "Video to Audio", "Extract the audio track into a portable WAV file.", "media-to-audio", "Extract Audio"],
  ["mp4-to-mp3", "MP4 to Audio", "Extract MP4 audio into a portable WAV file.", "media-to-audio", "Extract Audio", { accept: "video/mp4,.mp4" }],
  ["mute-video", "Mute Video", "Create a new video copy without its audio track.", "video-mute", "Mute Video"],
  ["whatsapp-compressor", "WhatsApp Video Compressor", "Prepare a smaller video for convenient sharing.", "video-compress", "Compress for WhatsApp"],
  ["video-speed-changer", "Video Speed Changer", "Create a faster or slower WebM video copy.", "video-speed", "Change Video Speed"],
  ["video-thumbnail-generator", "Video Thumbnail Generator", "Capture a crisp preview frame from a video.", "video-preview", "Create Thumbnail"],
], { accept: "video/*" });

videoTools.push({ slug: "youtube-thumbnail", category: "video", title: "YouTube Thumbnail", description: "Preview the public thumbnail for a YouTube video.", mode: "url", operation: "youtube-thumbnail", action: "Get Thumbnail", featured: true });
videoTools.push(
  { slug: "youtube-video-preview", category: "video", title: "YouTube Video Preview", description: "Check official public video details, channel, thumbnail, and embed availability.", mode: "url", operation: "youtube-video-preview", action: "Preview Video", featured: true },
  { slug: "youtube-timestamp-link", category: "video", title: "YouTube Timestamp Link", description: "Create a clean YouTube link that opens at an exact time.", mode: "form", operation: "youtube-timestamp-link", action: "Build Timestamp Link", fields: [{ name: "url", label: "YouTube video URL", type: "url", defaultValue: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, { name: "minutes", label: "Minutes", type: "number", defaultValue: 1, min: 0 }, { name: "seconds", label: "Seconds", type: "number", defaultValue: 30, min: 0, max: 59 }] },
);

videoTools.push(
  ...makeTools("video", "url", [
    ["youtube-video-downloader", "YouTube Video Downloader", "Validate a public YouTube URL and open the official viewing or creator download workflow.", "youtube-download", "Check Download Options"],
    ["instagram-video-downloader", "Instagram Video Downloader", "Validate a public Instagram reel or video and open the official post workflow.", "instagram-download", "Check Download Options"],
    ["tiktok-video-downloader", "TikTok Video Downloader", "Validate a public TikTok URL and continue with the platform-supported video workflow.", "tiktok-download", "Check Download Options"],
    ["facebook-video-downloader", "Facebook Video Downloader", "Validate a public Facebook video or post before opening its official source page.", "facebook-download", "Check Download Options"],
    ["x-video-downloader", "X Video Downloader", "Validate a public X video post and open the original source without tracking parameters.", "x-download", "Check Download Options"],
    ["vimeo-video-downloader", "Vimeo Video Downloader", "Check a public Vimeo video and use downloads only when the owner has enabled them.", "vimeo-download", "Check Vimeo Download"],
    ["direct-video-downloader", "Direct Video Downloader", "Download a permitted direct HTTPS MP4, WebM, MOV, M4V, MP3, WAV, or M4A file.", "direct-media-download", "Prepare Direct Download"],
    ["stream-video-downloader", "Stream Video Downloader", "Inspect a permitted direct video file or HLS playlist and open the supported source workflow.", "stream-download", "Inspect Stream"],
  ]),
);

const audioTools = makeTools("audio", "file", [
  ["compress-audio", "Audio Compressor", "Create a compact 22 kHz mono WAV copy.", "audio-compress", "Compress Audio"],
  ["convert-audio", "Audio Converter", "Convert compatible audio to a portable WAV file.", "audio-convert", "Convert Audio"],
  ["trim-audio", "Trim Audio", "Export a shorter section from the start of an audio file.", "audio-trim", "Trim Audio"],
  ["audio-speed", "Audio Speed Changer", "Create a faster or slower audio version.", "audio-speed", "Change Speed"],
  ["audio-volume-booster", "Audio Volume Booster", "Create a louder or quieter audio copy safely.", "audio-volume", "Change Volume"],
  ["reverse-audio", "Reverse Audio", "Reverse an audio clip from end to beginning.", "audio-reverse", "Reverse Audio"],
  ["fade-audio", "Audio Fade In & Out", "Apply smooth fades to the start and end of audio.", "audio-fade", "Apply Fades"],
  ["ringtone-maker", "Ringtone Maker", "Create a compact 30-second ringtone-ready WAV clip.", "audio-ringtone", "Make Ringtone"],
], { accept: "audio/*" });

const documentTools = makeTools("document", "text", [
  ["word-counter", "Word Counter", "Count words, characters, sentences, and reading time.", "word-counter", "Count Words"],
  ["csv-to-json", "CSV to JSON", "Convert CSV rows into readable JSON objects.", "csv-to-json", "Convert to JSON"],
  ["json-to-csv", "JSON to CSV", "Turn an array of JSON objects into clean CSV data.", "json-to-csv", "Convert to CSV"],
  ["markdown-to-html", "Markdown to HTML", "Convert common Markdown syntax into clean HTML.", "markdown-to-html", "Create HTML"],
  ["html-to-text", "HTML to Text", "Remove HTML tags and decode common entities.", "html-to-text", "Extract Text"],
  ["text-to-word", "Text to Word", "Create a Word-compatible document from plain text.", "text-to-doc", "Create Word File"],
  ["sort-csv", "CSV Row Sorter", "Sort CSV rows by a selected column number.", "sort-csv", "Sort CSV", { fields: [{ name: "column", label: "Column number", type: "number", defaultValue: 1, min: 1, max: 50 }] }],
  ["remove-empty-rows", "Remove Empty Rows", "Clean blank rows from CSV or pasted table data.", "remove-empty-rows", "Clean Rows"],
  ["word-frequency", "Word Frequency Analyzer", "Find the most repeated words in a document.", "word-frequency", "Analyze Words"],
]);

documentTools.unshift(
  ...makeTools("document", "file", [
    ["excel-to-csv", "Excel to CSV", "Convert XLSX, CSV, TSV, or text tables into CSV.", "table-to-csv", "Convert to CSV", { accept: ".csv,.tsv,.txt,.xlsx" }],
    ["csv-to-excel", "CSV to Excel", "Turn CSV data into a real XLSX spreadsheet file.", "csv-to-excel", "Convert to Excel", { accept: ".csv,.txt" }],
    ["txt-to-pdf", "TXT to PDF", "Create a polished PDF from plain text content.", "document-to-pdf", "Create PDF", { accept: ".txt,.md" }],
    ["merge-word", "Merge Word Documents", "Combine DOCX, Markdown, and text documents.", "merge-text-docs", "Merge Documents", { accept: ".txt,.md,.docx", multiple: true }],
  ]),
);

documentTools.push({ slug: "invoice-generator", category: "document", title: "Invoice Generator", description: "Create a clean downloadable invoice from your details.", mode: "form", operation: "invoice", action: "Create Invoice", featured: true });

const developerTools = makeTools("developer", "text", [
  ["json-formatter", "JSON Formatter", "Format, validate, and minify JSON data instantly.", "json-format", "Format JSON"],
  ["base64-encoder", "Base64 Encoder", "Encode or decode Base64 text safely.", "base64", "Encode Base64"],
  ["url-encoder", "URL Encoder", "Encode or decode URL text and query values.", "url-encode", "Encode URL"],
  ["qr-generator", "QR Code Generator", "Create a scannable QR code for text or links.", "qr", "Generate Code"],
  ["html-minifier", "HTML Minifier", "Remove avoidable spacing from HTML markup.", "html-minify", "Minify HTML"],
  ["css-minifier", "CSS Minifier", "Compact CSS while keeping declarations intact.", "css-minify", "Minify CSS"],
  ["color-converter", "Color Converter", "Convert HEX colors into RGB values.", "color-convert", "Convert Color"],
  ["lorem-generator", "Lorem Ipsum Generator", "Generate clean placeholder copy for layouts.", "lorem", "Generate Text", { fields: [{ name: "count", label: "Paragraphs", type: "number", defaultValue: 3, min: 1, max: 12 }] }],
  ["csv-viewer", "CSV Viewer", "Turn CSV data into a readable table preview.", "csv-view", "View CSV"],
  ["duplicate-line-remover", "Duplicate Line Remover", "Remove repeated lines while preserving order.", "dedupe-lines", "Remove Duplicates"],
  ["jwt-decoder", "JWT Decoder", "Decode JWT header and payload data without verification.", "jwt-decode", "Decode JWT"],
  ["sha256-generator", "SHA-256 Generator", "Create a SHA-256 digest for any text.", "sha256", "Generate Hash"],
  ["xml-formatter", "XML Formatter", "Indent compact XML for easier reading.", "xml-format", "Format XML"],
  ["sql-formatter", "SQL Formatter", "Format common SQL keywords and clauses.", "sql-format", "Format SQL"],
  ["slug-generator", "URL Slug Generator", "Create a clean lowercase URL slug from text.", "slug", "Generate Slug"],
]);

developerTools.push(
  ...makeTools("developer", "form", [
    ["uuid-generator", "UUID Generator", "Generate one or more secure UUID v4 identifiers.", "uuid", "Generate UUIDs", { fields: [{ name: "count", label: "Number of UUIDs", type: "number", defaultValue: 5, min: 1, max: 50 }] }],
    ["unix-timestamp-converter", "Unix Timestamp Converter", "Convert a Unix timestamp into readable UTC and local dates.", "timestamp", "Convert Timestamp", { fields: [{ name: "timestamp", label: "Unix timestamp", type: "number", defaultValue: 1767225600 }] }],
    ["regex-tester", "Regex Tester", "Test a JavaScript regular expression against sample text.", "regex-test", "Test Regex", { fields: [{ name: "pattern", label: "Pattern", type: "text", defaultValue: "\\btool\\w*", placeholder: "\\bword\\w*" }, { name: "flags", label: "Flags", type: "text", defaultValue: "gi", placeholder: "gi" }, { name: "input", label: "Test text", type: "textarea", defaultValue: "Useful tools make everyday tasks faster." }] }],
    ["utm-builder", "UTM Link Builder", "Add trackable campaign parameters to a URL.", "utm-builder", "Build UTM Link", { fields: [{ name: "url", label: "Destination URL", type: "url", defaultValue: "https://example.com" }, { name: "source", label: "Campaign source", type: "text", defaultValue: "instagram" }, { name: "medium", label: "Campaign medium", type: "text", defaultValue: "social" }, { name: "campaign", label: "Campaign name", type: "text", defaultValue: "summer-launch" }] }],
  ]),
);

const textTools = makeTools("text", "text", [
  ["case-converter", "Case Converter", "Transform text between title, sentence, upper, and lower case.", "case-convert", "Convert Case"],
  ["remove-line-breaks", "Remove Line Breaks", "Join wrapped lines into clean flowing paragraphs.", "remove-line-breaks", "Join Lines"],
  ["sort-lines", "Sort Lines", "Sort lines alphabetically while keeping every entry.", "sort-lines", "Sort Lines"],
  ["reverse-text", "Reverse Text", "Reverse characters for playful and testing use.", "reverse-text", "Reverse Text"],
  ["find-and-replace", "Find and Replace", "Replace every matching phrase in pasted text.", "find-replace", "Replace Text", { fields: [{ name: "find", label: "Find", type: "text", defaultValue: "old" }, { name: "replace", label: "Replace with", type: "text", defaultValue: "new" }] }],
  ["extract-emails", "Email Extractor", "Find and list unique email addresses in text.", "extract-emails", "Extract Emails"],
  ["extract-urls", "URL Extractor", "Find and list unique web links in text.", "extract-urls", "Extract URLs"],
  ["keyword-density", "Keyword Density Checker", "Measure the most frequent meaningful words.", "keyword-density", "Check Density"],
  ["remove-emojis", "Emoji Remover", "Remove emoji characters while preserving regular text.", "remove-emojis", "Remove Emojis"],
  ["character-frequency", "Character Frequency", "Count the most common letters and symbols.", "character-frequency", "Analyze Characters"],
  ["text-diff", "Text Difference Checker", "Compare two texts line by line.", "text-diff", "Compare Text", { fields: [{ name: "secondText", label: "Second text", type: "textarea", defaultValue: "A faster tool library\nwith useful results." }] }],
]);

const calculatorTools = makeTools("calculators", "calculator", [
  ["age-calculator", "Age Calculator", "Calculate exact age and time until the next birthday.", "age", "Calculate Age"],
  ["percentage-calculator", "Percentage Calculator", "Calculate a percentage of any value.", "percentage", "Calculate Percentage"],
  ["unit-converter", "Unit Converter", "Convert common length values between units.", "unit", "Convert Units"],
  ["password-generator", "Password Generator", "Generate a strong random password locally.", "password", "Generate Password"],
  ["bmi-calculator", "BMI Calculator", "Calculate body mass index from height and weight.", "bmi", "Calculate BMI", { fields: [{ name: "weight", label: "Weight (kg)", type: "number", defaultValue: 70, min: 20, max: 400, step: 0.1 }, { name: "height", label: "Height (cm)", type: "number", defaultValue: 175, min: 80, max: 250, step: 0.1 }] }],
  ["loan-calculator", "Loan Calculator", "Estimate monthly payments and total interest.", "loan", "Calculate Loan", { fields: [{ name: "principal", label: "Loan amount", type: "number", defaultValue: 25000, min: 1 }, { name: "rate", label: "Annual interest (%)", type: "number", defaultValue: 7.5, min: 0, step: 0.01 }, { name: "years", label: "Term (years)", type: "number", defaultValue: 5, min: 1, max: 50 }] }],
  ["compound-interest-calculator", "Compound Interest Calculator", "Project savings with monthly contributions.", "compound-interest", "Project Growth", { fields: [{ name: "principal", label: "Starting amount", type: "number", defaultValue: 5000, min: 0 }, { name: "monthly", label: "Monthly contribution", type: "number", defaultValue: 250, min: 0 }, { name: "rate", label: "Annual return (%)", type: "number", defaultValue: 8, step: 0.01 }, { name: "years", label: "Years", type: "number", defaultValue: 10, min: 1, max: 60 }] }],
  ["tip-calculator", "Tip Calculator", "Split a bill and tip fairly between people.", "tip", "Calculate Tip", { fields: [{ name: "bill", label: "Bill amount", type: "number", defaultValue: 80, min: 0 }, { name: "tipPercent", label: "Tip (%)", type: "number", defaultValue: 15, min: 0, max: 100 }, { name: "people", label: "People", type: "number", defaultValue: 2, min: 1, max: 100 }] }],
  ["discount-calculator", "Discount Calculator", "Find the sale price and total savings.", "discount", "Calculate Discount", { fields: [{ name: "price", label: "Original price", type: "number", defaultValue: 120, min: 0 }, { name: "discount", label: "Discount (%)", type: "number", defaultValue: 25, min: 0, max: 100 }] }],
  ["vat-calculator", "VAT Calculator", "Add or remove VAT from a price.", "vat", "Calculate VAT", { fields: [{ name: "amount", label: "Amount", type: "number", defaultValue: 100, min: 0 }, { name: "rate", label: "VAT rate (%)", type: "number", defaultValue: 20, min: 0, max: 100 }, { name: "mode", label: "Calculation", type: "select", defaultValue: "add", options: [{ label: "Add VAT", value: "add" }, { label: "Remove VAT", value: "remove" }] }] }],
  ["fuel-cost-calculator", "Fuel Cost Calculator", "Estimate fuel needed and trip cost.", "fuel-cost", "Estimate Fuel Cost", { fields: [{ name: "distance", label: "Distance (km)", type: "number", defaultValue: 320, min: 0 }, { name: "efficiency", label: "Fuel use (L/100 km)", type: "number", defaultValue: 7.5, min: 0.1 }, { name: "fuelPrice", label: "Price per liter", type: "number", defaultValue: 1.7, min: 0 }] }],
  ["calorie-calculator", "Calorie Calculator", "Estimate daily calorie needs with the Mifflin-St Jeor formula.", "calories", "Estimate Calories", { fields: [{ name: "gender", label: "Sex", type: "select", defaultValue: "male", options: [{ label: "Male", value: "male" }, { label: "Female", value: "female" }] }, { name: "age", label: "Age", type: "number", defaultValue: 30, min: 15, max: 100 }, { name: "weight", label: "Weight (kg)", type: "number", defaultValue: 70, min: 25 }, { name: "height", label: "Height (cm)", type: "number", defaultValue: 175, min: 100 }, { name: "activity", label: "Activity", type: "select", defaultValue: "1.375", options: [{ label: "Sedentary", value: "1.2" }, { label: "Lightly active", value: "1.375" }, { label: "Moderately active", value: "1.55" }, { label: "Very active", value: "1.725" }] }] }],
  ["pace-calculator", "Running Pace Calculator", "Calculate pace and speed from distance and time.", "pace", "Calculate Pace", { fields: [{ name: "distance", label: "Distance (km)", type: "number", defaultValue: 5, min: 0.01 }, { name: "minutes", label: "Total time (minutes)", type: "number", defaultValue: 28, min: 0.01 }] }],
  ["sleep-calculator", "Sleep Calculator", "Find suggested bedtimes using 90-minute sleep cycles.", "sleep", "Plan Sleep", { fields: [{ name: "wakeTime", label: "Wake-up time", type: "time", defaultValue: "07:00" }] }],
  ["time-duration-calculator", "Time Duration Calculator", "Calculate the duration between two times.", "time-duration", "Calculate Duration", { fields: [{ name: "startTime", label: "Start time", type: "time", defaultValue: "09:00" }, { name: "endTime", label: "End time", type: "time", defaultValue: "17:30" }] }],
]);

calculatorTools.push({ slug: "invoice-generator", category: "calculators", title: "Invoice Generator", description: "Create a clean downloadable invoice from your details.", mode: "form", operation: "invoice", action: "Create Invoice", featured: true });

const socialTools = makeTools("social", "text", [
  ["tweet-counter", "Tweet Character Counter", "Check characters, words, and remaining X post space.", "tweet-counter", "Count Characters"],
  ["linkedin-post-formatter", "LinkedIn Post Formatter", "Add readable spacing and a concise closing prompt.", "linkedin-format", "Format Post"],
  ["social-post-formatter", "Social Post Formatter", "Format a post for Instagram, LinkedIn, X, or Facebook.", "social-format", "Format Social Post", { fields: [{ name: "platform", label: "Platform", type: "select", defaultValue: "instagram", options: ["instagram", "linkedin", "x", "facebook"] }] }],
]);

socialTools.push(
  ...makeTools("social", "form", [
    ["hashtag-generator", "Hashtag Generator", "Create relevant hashtag ideas from a topic or niche.", "hashtag-generator", "Generate Hashtags", { fields: [{ name: "topic", label: "Topic or keywords", type: "text", defaultValue: "productivity tools" }, { name: "count", label: "Hashtag count", type: "number", defaultValue: 15, min: 5, max: 30 }] }],
    ["youtube-title-generator", "YouTube Title Generator", "Generate clickable title angles without misleading claims.", "youtube-titles", "Generate Titles", { fields: [{ name: "topic", label: "Video topic", type: "text", defaultValue: "free browser tools" }, { name: "audience", label: "Audience", type: "text", defaultValue: "busy creators" }, { name: "tone", label: "Style", type: "select", defaultValue: "curious", options: ["curious", "practical", "bold", "educational"] }] }],
    ["instagram-caption-generator", "Instagram Caption Generator", "Create caption structures with hooks and calls to action.", "instagram-captions", "Generate Captions", { fields: [{ name: "topic", label: "Post topic", type: "text", defaultValue: "a smarter creative workflow" }, { name: "tone", label: "Tone", type: "select", defaultValue: "friendly", options: ["friendly", "professional", "playful", "minimal"] }] }],
    ["social-bio-generator", "Social Bio Generator", "Generate concise profile bio options for a niche.", "social-bio", "Generate Bios", { fields: [{ name: "name", label: "Name or brand", type: "text", defaultValue: "Alex" }, { name: "niche", label: "What you do", type: "text", defaultValue: "design systems and productivity" }, { name: "tone", label: "Style", type: "select", defaultValue: "clear", options: ["clear", "creative", "bold", "minimal"] }] }],
    ["whatsapp-link-generator", "WhatsApp Link Generator", "Create a click-to-chat link with a prefilled message.", "whatsapp-link", "Build WhatsApp Link", { fields: [{ name: "phone", label: "Phone with country code", type: "text", defaultValue: "15551234567" }, { name: "message", label: "Prefilled message", type: "textarea", defaultValue: "Hi! I found your tools website and would like to know more." }] }],
    ["viral-hook-generator", "Viral Hook Generator", "Generate practical opening hooks for posts and short videos.", "viral-hooks", "Generate Hooks", { fields: [{ name: "topic", label: "Topic", type: "text", defaultValue: "saving time with browser tools" }, { name: "audience", label: "Audience", type: "text", defaultValue: "freelancers" }, { name: "style", label: "Hook style", type: "select", defaultValue: "curiosity", options: ["curiosity", "problem", "contrarian", "list", "story"] }] }],
    ["username-generator", "Username Generator", "Create readable username ideas from a name and niche.", "username-generator", "Generate Usernames", { fields: [{ name: "name", label: "Name or keyword", type: "text", defaultValue: "Alex" }, { name: "niche", label: "Niche", type: "text", defaultValue: "design" }] }],
  ]),
);

socialTools.push(
  ...makeTools("social", "form", [
    ["instagram-embed-generator", "Instagram Embed Generator", "Create official-style embed code for a public Instagram post or reel.", "instagram-embed", "Generate Embed", { fields: [{ name: "url", label: "Public post or reel URL", type: "url", defaultValue: "https://www.instagram.com/p/C8example/" }] }],
    ["instagram-link-cleaner", "Instagram Link Cleaner", "Remove tracking parameters and normalize a public Instagram post or reel link.", "instagram-link-clean", "Clean Instagram Link", { fields: [{ name: "url", label: "Instagram post or reel URL", type: "url", defaultValue: "https://www.instagram.com/reel/C8example/?igsh=tracking" }] }],
    ["tiktok-embed-generator", "TikTok Embed Generator", "Create ready-to-paste embed code for a public TikTok video.", "tiktok-embed", "Generate Embed", { fields: [{ name: "url", label: "Public TikTok video URL", type: "url", defaultValue: "https://www.tiktok.com/@tiktok/video/7106594312292453675" }] }],
    ["x-post-embed-generator", "X Post Embed Generator", "Create ready-to-paste embed markup for a public X post.", "x-embed", "Generate Embed", { fields: [{ name: "url", label: "Public X post URL", type: "url", defaultValue: "https://x.com/X/status/1796224003395506513" }] }],
    ["facebook-post-embed-generator", "Facebook Post Embed Generator", "Create Facebook's public post plugin iframe code from a post URL.", "facebook-embed", "Generate Embed", { fields: [{ name: "url", label: "Public Facebook post URL", type: "url", defaultValue: "https://www.facebook.com/Meta/posts/10100000000000000" }] }],
    ["social-share-link-generator", "Social Share Link Generator", "Build encoded share links for X, Facebook, LinkedIn, Reddit, or WhatsApp.", "social-share-link", "Build Share Link", { fields: [{ name: "url", label: "Page URL", type: "url", defaultValue: "https://example.com/useful-tool" }, { name: "message", label: "Share message", type: "text", defaultValue: "A useful tool worth sharing" }, { name: "platform", label: "Platform", type: "select", defaultValue: "x", options: ["x", "facebook", "linkedin", "reddit", "whatsapp"] }] }],
  ]),
);

const archiveTools = makeTools("archive", "file", [
  ["zip-extractor", "ZIP Extractor", "Inspect and extract ZIP contents directly in your browser.", "zip-extract", "Extract ZIP", { accept: ".zip,application/zip" }],
  ["zip-creator", "ZIP Creator", "Combine multiple files into one downloadable ZIP archive.", "zip-create", "Create ZIP", { accept: "*/*", multiple: true }],
  ["zip-inspector", "ZIP File Inspector", "List every file contained in a ZIP archive.", "zip-inspect", "Inspect ZIP", { accept: ".zip,application/zip" }],
]);

export const tools: ToolDefinition[] = [
  ...imageTools,
  ...pdfTools,
  ...videoTools,
  ...audioTools,
  ...documentTools,
  ...developerTools,
  ...textTools,
  ...calculatorTools,
  ...socialTools,
  ...archiveTools,
];

const toolIconRules: Array<[RegExp, string]> = [
  [/compress|minif|optimi/i, "minimize-square-3-bold-duotone"],
  [/image|photo|jpg|png|webp|heic|favicon|collage|passport|pixel|sepia|grayscale/i, "gallery-wide-bold-duotone"],
  [/rotate/i, "restart-square-bold-duotone"],
  [/flip/i, "flip-horizontal-bold-duotone"],
  [/blur/i, "radial-blur-bold-duotone"],
  [/watermark|sign|annotat/i, "pen-new-square-bold-duotone"],
  [/pdf|page/i, "document-text-bold-duotone"],
  [/password|protect|unlock/i, "lock-password-bold-duotone"],
  [/video|youtube|thumbnail|gif/i, "video-frame-play-horizontal-bold-duotone"],
  [/audio|ringtone|sound|volume/i, "music-notes-bold-duotone"],
  [/excel|csv|spreadsheet|table/i, "chart-square-bold-duotone"],
  [/word|document|markdown|html-to-text|text-to-word/i, "documents-bold-duotone"],
  [/json|xml|sql|code|regex|jwt|base64|url-encoder/i, "code-square-bold-duotone"],
  [/qr/i, "qr-code-bold-duotone"],
  [/color/i, "palette-bold-duotone"],
  [/uuid|hash|sha/i, "key-square-2-bold-duotone"],
  [/timestamp|time|sleep|age|duration/i, "clock-circle-bold-duotone"],
  [/sort|duplicate|line|case|slug|extract|frequency|density|diff|emoji/i, "text-field-focus-bold-duotone"],
  [/calculator|percentage|loan|interest|tip|discount|vat|fuel|calorie|bmi|pace|unit/i, "calculator-bold-duotone"],
  [/invoice|money|cost/i, "bill-list-bold-duotone"],
  [/instagram|tiktok|facebook|x-post|embed/i, "smartphone-2-bold-duotone"],
  [/hashtag|caption|social|bio|tweet|linkedin|viral|username/i, "hashtag-square-bold-duotone"],
  [/whatsapp|chat/i, "chat-round-dots-bold-duotone"],
  [/utm|link/i, "link-circle-bold-duotone"],
  [/zip|archive/i, "archive-bold-duotone"],
];

export function getToolIcon(tool: ToolDefinition) {
  return tool.icon ?? toolIconRules.find(([pattern]) => pattern.test(`${tool.slug} ${tool.title} ${tool.operation}`))?.[1] ?? categories.find((category) => category.slug === tool.category)?.icon ?? "widget-5-bold-duotone";
}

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
export const toolRouteCount = tools.length;
