import { NextRequest, NextResponse } from "next/server";
import { getYoutubeId, normalizeFacebookUrl, normalizeInstagramUrl, normalizeTikTokUrl, normalizeXPostUrl, requireHttpsUrl } from "../../lib/socialUrls";

type Values = Record<string, string | number | boolean | undefined>;
type OperationResult = { text: string; details?: string[]; data?: unknown; fileName?: string; mimeType?: string };

const lorem = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet.",
  "Praesent commodo cursus magna, vel scelerisque nisl consectetur.",
  "Donec ullamcorper nulla non metus auctor fringilla.",
  "Cras mattis consectetur purus sit amet fermentum.",
];

const stopWords = new Set("a an and are as at be but by for from has have he her his i in is it its me my of on or our she that the their them they this to was we were will with you your".split(" "));

function asText(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function asNumber(value: unknown, label = "value") {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`Enter a valid ${label}.`);
  return number;
}

function formatNumber(value: number, digits = 2) {
  return value.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function titleCase(value: string) {
  return value.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function sentenceCase(value: string) {
  const lower = value.toLowerCase();
  return lower.replace(/(^\s*\w|[.!?]\s+\w)/g, (letter) => letter.toUpperCase());
}

function textStats(text: string) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const sentences = text.split(/[.!?]+/).filter((part) => part.trim()).length;
  return [`${words} words`, `${text.length} characters`, `${sentences} sentences`, `${Math.max(1, Math.ceil(words / 220))} min read`];
}

function parseDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid date.");
  return date;
}

function calculateAge(birth: Date, target: Date) {
  if (birth > target) throw new Error("Date of birth must be before the calculation date.");
  let years = target.getFullYear() - birth.getFullYear();
  let months = target.getMonth() - birth.getMonth();
  let days = target.getDate() - birth.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(target.getFullYear(), target.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = Math.floor((target.getTime() - birth.getTime()) / 86_400_000);
  const nextBirthday = new Date(target.getFullYear(), birth.getMonth(), birth.getDate());
  if (nextBirthday <= target) nextBirthday.setFullYear(nextBirthday.getFullYear() + 1);
  return { years, months, days, totalDays, untilBirthday: Math.ceil((nextBirthday.getTime() - target.getTime()) / 86_400_000), nextBirthday: nextBirthday.toISOString().slice(0, 10) };
}

function securePassword(length: number) {
  const size = Math.min(128, Math.max(8, Math.round(length)));
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function parseCsvRow(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else cell += character;
  }
  cells.push(cell.trim());
  return cells;
}

function parseCsv(input: string) {
  return input.replace(/\r/g, "").split("\n").filter((line) => line.trim()).map(parseCsvRow);
}

function csvCell(value: unknown) {
  const text = asText(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[character]!));
}

function markdownToHtml(input: string) {
  const escaped = escapeHtml(input).replace(/\r/g, "");
  const inline = (line: string) => line
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');
  const lines = escaped.split("\n");
  const html: string[] = [];
  let listOpen = false;
  for (const line of lines) {
    if (/^[-*]\s+/.test(line)) {
      if (!listOpen) html.push("<ul>");
      listOpen = true;
      html.push(`<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)/);
    if (heading) html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    else if (line.trim()) html.push(`<p>${inline(line)}</p>`);
  }
  if (listOpen) html.push("</ul>");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Converted Markdown</title></head><body>${html.join("\n")}</body></html>`;
}

function meaningfulWords(input: string) {
  return input.toLowerCase().match(/[\p{L}\p{N}']+/gu)?.filter((word) => word.length > 2 && !stopWords.has(word)) ?? [];
}

function frequencyLines(input: string, limit = 20) {
  const words = meaningfulWords(input);
  const counts = new Map<string, number>();
  words.forEach((word) => counts.set(word, (counts.get(word) ?? 0) + 1));
  return [...counts.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).slice(0, limit).map(([word, count]) => `${word}: ${count} (${words.length ? (count / words.length * 100).toFixed(1) : "0.0"}%)`);
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function topicWords(value: string) {
  return value.toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => word.length > 1) ?? ["ideas"];
}

function socialTags(topic: string, count: number) {
  const words = topicWords(topic);
  const base = words.join("");
  const candidates = [
    base, ...words, `${base}tips`, `${base}ideas`, `${base}daily`, `${base}guide`, `${base}community`,
    `learn${base}`, `try${base}`, `smart${base}`, `${words[0]}workflow`, `${words[0]}inspiration`,
    "productivity", "creatortips", "digitaltools", "worksmarter", "howto", "tutorial", "growthtips", "smallbusiness",
  ];
  return [...new Set(candidates.filter(Boolean))].slice(0, Math.min(30, Math.max(5, count))).map((tag) => `#${tag.replace(/[^a-z0-9]/g, "")}`).join(" ");
}

async function processOperation(operation: string, values: Values): Promise<OperationResult> {
  const input = asText(values.input);
  switch (operation) {
    case "json-format": {
      const parsed = JSON.parse(input);
      const text = JSON.stringify(parsed, null, Boolean(values.minified) ? 0 : 2);
      return { text, details: ["Valid JSON", `${text.length} characters`, Boolean(values.minified) ? "Minified" : "Formatted"], fileName: "formatted.json", mimeType: "application/json" };
    }
    case "base64": {
      const decode = Boolean(values.decode);
      const text = decode ? Buffer.from(input, "base64").toString("utf8") : Buffer.from(input, "utf8").toString("base64");
      return { text, details: [decode ? "Decoded Base64" : "Encoded Base64", `${text.length} characters`] };
    }
    case "url-encode": {
      const decode = Boolean(values.decode);
      const text = decode ? decodeURIComponent(input) : encodeURIComponent(input);
      return { text, details: [decode ? "Decoded URL text" : "Encoded URL text", `${text.length} characters`] };
    }
    case "html-minify":
      return { text: input.replace(/<!--[^]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim(), details: ["Comments removed", "Whitespace compacted"], fileName: "minified.html", mimeType: "text/html" };
    case "css-minify":
      return { text: input.replace(/\/\*[^]*?\*\//g, "").replace(/\s*([{}:;,])\s*/g, "$1").replace(/;}/g, "}").trim(), details: ["Comments removed", "Whitespace compacted"], fileName: "minified.css", mimeType: "text/css" };
    case "color-convert": {
      const normalized = input.trim().replace(/^#/, "");
      if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(normalized)) throw new Error("Enter a 3- or 6-digit HEX color.");
      const full = normalized.length === 3 ? normalized.split("").map((value) => value + value).join("") : normalized;
      const [red, green, blue] = [full.slice(0, 2), full.slice(2, 4), full.slice(4, 6)].map((part) => parseInt(part, 16));
      return { text: `rgb(${red}, ${green}, ${blue})`, details: [`#${full.toUpperCase()}`, `Red ${red}`, `Green ${green}`, `Blue ${blue}`] };
    }
    case "lorem": {
      const paragraphs = Math.min(12, Math.max(1, Number(values.count) || 3));
      const text = Array.from({ length: paragraphs }, (_, index) => `${lorem[index % lorem.length]} ${lorem[(index + 1) % lorem.length]} ${lorem[(index + 2) % lorem.length]}`).join("\n\n");
      return { text, details: [`${paragraphs} paragraphs`, ...textStats(text).slice(0, 2)] };
    }
    case "csv-view": {
      const rows = parseCsv(input);
      return { text: rows.map((row) => row.join("  |  ")).join("\n"), details: [`${rows.length} rows`, `${Math.max(0, ...rows.map((row) => row.length))} columns`] };
    }
    case "dedupe-lines": {
      const lines = input.replace(/\r/g, "").split("\n");
      const unique = [...new Set(lines)];
      return { text: unique.join("\n"), details: [`${lines.length - unique.length} duplicates removed`, `${unique.length} unique lines`] };
    }
    case "case-convert": {
      const style = asText(values.style) || "title";
      const text = style === "upper" ? input.toUpperCase() : style === "lower" ? input.toLowerCase() : style === "sentence" ? sentenceCase(input) : titleCase(input);
      return { text, details: [style === "title" ? "Title Case" : `${style[0].toUpperCase()}${style.slice(1)} case`, ...textStats(text).slice(0, 2)] };
    }
    case "word-counter":
      return { text: input, details: textStats(input) };
    case "csv-to-json": {
      const rows = parseCsv(input);
      if (rows.length < 2) throw new Error("Enter a header row and at least one data row.");
      const [headers, ...dataRows] = rows;
      const data = dataRows.map((row) => Object.fromEntries(headers.map((header, index) => [header || `column_${index + 1}`, row[index] ?? ""])));
      const text = JSON.stringify(data, null, 2);
      return { text, details: [`${data.length} records`, `${headers.length} fields`], data, fileName: "converted.json", mimeType: "application/json" };
    }
    case "json-to-csv": {
      const parsed = JSON.parse(input);
      if (!Array.isArray(parsed) || !parsed.length || parsed.some((item) => typeof item !== "object" || item === null || Array.isArray(item))) throw new Error("Enter a non-empty JSON array of objects.");
      const headers = [...new Set(parsed.flatMap((item) => Object.keys(item)))];
      const text = [headers.map(csvCell).join(","), ...parsed.map((item) => headers.map((header) => csvCell(item[header])).join(","))].join("\n");
      return { text, details: [`${parsed.length} rows`, `${headers.length} columns`], fileName: "converted.csv", mimeType: "text/csv" };
    }
    case "markdown-to-html": {
      const text = markdownToHtml(input);
      return { text, details: ["Headings, emphasis, links, lists, and code converted", `${text.length} HTML characters`], fileName: "converted-markdown.html", mimeType: "text/html" };
    }
    case "html-to-text": {
      const text = input.replace(/<script[^]*?<\/script>/gi, "").replace(/<style[^]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\n{3,}/g, "\n\n").trim();
      return { text, details: textStats(text), fileName: "extracted-text.txt", mimeType: "text/plain" };
    }
    case "text-to-doc": {
      const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="font:16px Arial;line-height:1.65">${escapeHtml(input).replace(/\n/g, "<br>")}</body></html>`;
      return { text: html, details: textStats(input), fileName: "text-document.doc", mimeType: "application/msword" };
    }
    case "sort-csv": {
      const rows = parseCsv(input);
      const column = Math.max(0, Math.round(asNumber(values.column || 1, "column number")) - 1);
      const [header, ...data] = rows;
      data.sort((left, right) => (left[column] ?? "").localeCompare(right[column] ?? "", undefined, { numeric: true }));
      const text = [header, ...data].map((row) => row.map(csvCell).join(",")).join("\n");
      return { text, details: [`${data.length} rows sorted`, `Column ${column + 1}`], fileName: "sorted.csv", mimeType: "text/csv" };
    }
    case "remove-empty-rows": {
      const lines = input.replace(/\r/g, "").split("\n");
      const cleaned = lines.filter((line) => line.trim() && line.split(",").some((cell) => cell.trim()));
      return { text: cleaned.join("\n"), details: [`${lines.length - cleaned.length} empty rows removed`, `${cleaned.length} rows kept`], fileName: "cleaned-rows.csv", mimeType: "text/csv" };
    }
    case "word-frequency":
    case "keyword-density": {
      const lines = frequencyLines(input);
      return { text: lines.join("\n"), details: [`${meaningfulWords(input).length} meaningful words`, `${lines.length} ranked terms`] };
    }
    case "jwt-decode": {
      const parts = input.trim().split(".");
      if (parts.length < 2) throw new Error("Enter a JWT with header and payload sections.");
      const header = JSON.parse(decodeBase64Url(parts[0]));
      const payload = JSON.parse(decodeBase64Url(parts[1]));
      return { text: JSON.stringify({ header, payload }, null, 2), details: ["Header decoded", "Payload decoded", "Signature was not verified"], data: { header, payload }, fileName: "decoded-jwt.json", mimeType: "application/json" };
    }
    case "sha256": {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
      const text = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      return { text, details: ["SHA-256", "64 hexadecimal characters"] };
    }
    case "xml-format": {
      const tokens = input.replace(/>\s*</g, "><").replace(/</g, "\n<").trim().split("\n").filter(Boolean);
      let depth = 0;
      const lines = tokens.map((token) => {
        if (/^<\//.test(token)) depth = Math.max(0, depth - 1);
        const line = `${"  ".repeat(depth)}${token}`;
        if (/^<[^!?/][^>]*[^/]>/i.test(token) && !/<\/[^>]+>\s*$/.test(token)) depth += 1;
        return line;
      });
      return { text: lines.join("\n"), details: [`${lines.length} XML lines`, "Two-space indentation"], fileName: "formatted.xml", mimeType: "application/xml" };
    }
    case "sql-format": {
      const keywords = ["SELECT", "FROM", "WHERE", "GROUP BY", "ORDER BY", "HAVING", "LIMIT", "INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "JOIN", "UNION", "VALUES", "SET"];
      let text = input.replace(/\s+/g, " ").trim();
      for (const keyword of keywords) text = text.replace(new RegExp(`\\s+${keyword.replace(" ", "\\s+")}\\s+`, "gi"), `\n${keyword} `);
      text = text.replace(/\b(select|from|where|group by|order by|having|limit|inner join|left join|right join|join|union|values|set|insert into|update|delete from|as|and|or)\b/gi, (match) => match.toUpperCase());
      return { text: text.trim(), details: ["Major clauses separated", "SQL keywords uppercased"], fileName: "formatted.sql", mimeType: "text/plain" };
    }
    case "slug": {
      const text = slugify(input);
      if (!text) throw new Error("Enter text containing letters or numbers.");
      return { text, details: [`${text.length} characters`, "Lowercase and URL-safe"] };
    }
    case "uuid": {
      const count = Math.min(50, Math.max(1, Math.round(asNumber(values.count || 1, "count"))));
      const text = Array.from({ length: count }, () => crypto.randomUUID()).join("\n");
      return { text, details: [`${count} UUID v4 values`, "Secure random generation"] };
    }
    case "timestamp": {
      const raw = asNumber(values.timestamp, "Unix timestamp");
      const milliseconds = Math.abs(raw) < 10_000_000_000 ? raw * 1000 : raw;
      const date = new Date(milliseconds);
      if (Number.isNaN(date.getTime())) throw new Error("Enter a valid Unix timestamp.");
      return { text: date.toISOString(), details: [`UTC: ${date.toUTCString()}`, `Local: ${date.toLocaleString()}`, `${Math.round(milliseconds / 1000)} seconds`] };
    }
    case "regex-test": {
      const pattern = asText(values.pattern);
      const flags = asText(values.flags).replace(/[^dgimsuvy]/g, "");
      const expression = new RegExp(pattern, flags);
      const matches = [...asText(values.input).matchAll(expression.global ? expression : new RegExp(expression.source, `${expression.flags}g`))];
      return { text: matches.length ? matches.map((match, index) => `${index + 1}. ${match[0]} (index ${match.index})`).join("\n") : "No matches", details: [`${matches.length} matches`, `/${pattern}/${flags}`] };
    }
    case "utm-builder": {
      const url = new URL(asText(values.url));
      url.searchParams.set("utm_source", asText(values.source));
      url.searchParams.set("utm_medium", asText(values.medium));
      url.searchParams.set("utm_campaign", slugify(asText(values.campaign)) || asText(values.campaign));
      return { text: url.toString(), details: ["Source, medium, and campaign added", url.hostname] };
    }
    case "remove-line-breaks":
      return { text: input.replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim(), details: ["Line breaks removed", ...textStats(input).slice(0, 2)] };
    case "sort-lines": {
      const lines = input.replace(/\r/g, "").split("\n").sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
      return { text: lines.join("\n"), details: [`${lines.length} lines`, "Alphabetical sort"] };
    }
    case "reverse-text":
      return { text: [...input].reverse().join(""), details: [`${[...input].length} characters reversed`] };
    case "find-replace": {
      const find = asText(values.find);
      if (!find) throw new Error("Enter text to find.");
      const pieces = input.split(find);
      return { text: pieces.join(asText(values.replace)), details: [`${pieces.length - 1} replacements`, `Found “${find}”`] };
    }
    case "extract-emails": {
      const emails = [...new Set(input.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [])];
      return { text: emails.join("\n") || "No email addresses found", details: [`${emails.length} unique email addresses`] };
    }
    case "extract-urls": {
      const urls = [...new Set(input.match(/https?:\/\/[^\s<>'"]+/gi)?.map((url) => url.replace(/[),.;!?]+$/, "")) ?? [])];
      return { text: urls.join("\n") || "No URLs found", details: [`${urls.length} unique URLs`] };
    }
    case "remove-emojis": {
      const text = input.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/\s{2,}/g, " ");
      return { text, details: [`${[...input].length - [...text].length} emoji code points removed`] };
    }
    case "character-frequency": {
      const counts = new Map<string, number>();
      [...input].filter((character) => !/\s/.test(character)).forEach((character) => counts.set(character, (counts.get(character) ?? 0) + 1));
      const text = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([character, count]) => `${character}: ${count}`).join("\n");
      return { text, details: [`${counts.size} unique non-space characters`] };
    }
    case "text-diff": {
      const left = input.replace(/\r/g, "").split("\n");
      const right = asText(values.secondText).replace(/\r/g, "").split("\n");
      const length = Math.max(left.length, right.length);
      const output: string[] = [];
      let changes = 0;
      for (let index = 0; index < length; index += 1) {
        if (left[index] === right[index]) output.push(`  ${left[index] ?? ""}`);
        else {
          changes += 1;
          if (left[index] !== undefined) output.push(`- ${left[index]}`);
          if (right[index] !== undefined) output.push(`+ ${right[index]}`);
        }
      }
      return { text: output.join("\n"), details: [`${changes} changed line positions`, `${length} compared lines`] };
    }
    case "age": {
      const result = calculateAge(parseDate(asText(values.birthDate)), values.targetDate ? parseDate(asText(values.targetDate)) : new Date());
      return { text: `${result.years} years, ${result.months} months, ${result.days} days`, details: [`${result.totalDays.toLocaleString()} days alive`, `Next birthday in ${result.untilBirthday} days`, `Next birthday: ${result.nextBirthday}`], data: result };
    }
    case "percentage": {
      const value = asNumber(values.value);
      const percent = asNumber(values.percent, "percentage");
      const result = value * percent / 100;
      return { text: `${percent}% of ${value} = ${formatNumber(result, 6)}`, details: [`Increase: ${formatNumber(value + result)}`, `Decrease: ${formatNumber(value - result)}`], data: { result } };
    }
    case "unit": {
      const value = asNumber(values.value);
      const from = asText(values.from) || "m";
      const to = asText(values.to) || "ft";
      const meters: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 };
      if (!meters[from] || !meters[to]) throw new Error("Choose supported units.");
      const result = value * meters[from] / meters[to];
      return { text: `${value} ${from} = ${formatNumber(result, 8)} ${to}`, details: ["Length conversion", "High precision"], data: { result } };
    }
    case "password": {
      const password = securePassword(Number(values.length) || 20);
      return { text: password, details: [`${password.length} characters`, "Uppercase + lowercase + numbers + symbols", "Secure random values"] };
    }
    case "bmi": {
      const weight = asNumber(values.weight, "weight");
      const height = asNumber(values.height, "height") / 100;
      const bmi = weight / (height * height);
      const category = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Healthy range" : bmi < 30 ? "Overweight" : "Obesity range";
      return { text: `BMI ${bmi.toFixed(1)} — ${category}`, details: [`Weight: ${weight} kg`, `Height: ${(height * 100).toFixed(1)} cm`, "General screening estimate only"] };
    }
    case "loan": {
      const principal = asNumber(values.principal, "loan amount");
      const monthlyRate = asNumber(values.rate, "interest rate") / 1200;
      const months = Math.max(1, Math.round(asNumber(values.years, "term") * 12));
      const payment = monthlyRate === 0 ? principal / months : principal * monthlyRate * (1 + monthlyRate) ** months / ((1 + monthlyRate) ** months - 1);
      const total = payment * months;
      return { text: `${formatNumber(payment)} per month`, details: [`Total repaid: ${formatNumber(total)}`, `Total interest: ${formatNumber(total - principal)}`, `${months} monthly payments`] };
    }
    case "compound-interest": {
      const principal = asNumber(values.principal, "starting amount");
      const monthly = asNumber(values.monthly, "monthly contribution");
      const rate = asNumber(values.rate, "annual return") / 1200;
      const months = Math.round(asNumber(values.years, "years") * 12);
      const principalFuture = principal * (1 + rate) ** months;
      const contributionFuture = rate === 0 ? monthly * months : monthly * (((1 + rate) ** months - 1) / rate);
      const total = principalFuture + contributionFuture;
      const contributed = principal + monthly * months;
      return { text: `Projected value: ${formatNumber(total)}`, details: [`Contributed: ${formatNumber(contributed)}`, `Estimated growth: ${formatNumber(total - contributed)}`, `${months} months`] };
    }
    case "tip": {
      const bill = asNumber(values.bill, "bill amount");
      const tip = bill * asNumber(values.tipPercent, "tip percentage") / 100;
      const people = Math.max(1, Math.round(asNumber(values.people, "people")));
      return { text: `${formatNumber((bill + tip) / people)} per person`, details: [`Tip: ${formatNumber(tip)}`, `Total: ${formatNumber(bill + tip)}`, `${people} people`] };
    }
    case "discount": {
      const price = asNumber(values.price, "price");
      const rate = asNumber(values.discount, "discount");
      const savings = price * rate / 100;
      return { text: `Sale price: ${formatNumber(price - savings)}`, details: [`You save: ${formatNumber(savings)}`, `${rate}% off`, `Original: ${formatNumber(price)}`] };
    }
    case "vat": {
      const amount = asNumber(values.amount, "amount");
      const rate = asNumber(values.rate, "VAT rate") / 100;
      const add = asText(values.mode) !== "remove";
      const net = add ? amount : amount / (1 + rate);
      const gross = add ? amount * (1 + rate) : amount;
      return { text: add ? `Total with VAT: ${formatNumber(gross)}` : `Price before VAT: ${formatNumber(net)}`, details: [`VAT amount: ${formatNumber(gross - net)}`, `Rate: ${(rate * 100).toFixed(2)}%`] };
    }
    case "fuel-cost": {
      const distance = asNumber(values.distance, "distance");
      const liters = distance * asNumber(values.efficiency, "fuel efficiency") / 100;
      const cost = liters * asNumber(values.fuelPrice, "fuel price");
      return { text: `Estimated trip cost: ${formatNumber(cost)}`, details: [`Fuel needed: ${formatNumber(liters)} L`, `Distance: ${formatNumber(distance)} km`] };
    }
    case "calories": {
      const weight = asNumber(values.weight, "weight");
      const height = asNumber(values.height, "height");
      const age = asNumber(values.age, "age");
      const bmr = 10 * weight + 6.25 * height - 5 * age + (asText(values.gender) === "female" ? -161 : 5);
      const maintenance = bmr * asNumber(values.activity, "activity factor");
      return { text: `${Math.round(maintenance).toLocaleString()} kcal/day`, details: [`Estimated BMR: ${Math.round(bmr).toLocaleString()} kcal`, "Maintenance estimate", "Not medical advice"] };
    }
    case "pace": {
      const distance = asNumber(values.distance, "distance");
      const minutes = asNumber(values.minutes, "time");
      const pace = minutes / distance;
      const paceMinutes = Math.floor(pace);
      const paceSeconds = Math.round((pace - paceMinutes) * 60);
      return { text: `${paceMinutes}:${String(paceSeconds).padStart(2, "0")} min/km`, details: [`Speed: ${formatNumber(distance / (minutes / 60))} km/h`, `${distance} km in ${minutes} minutes`] };
    }
    case "sleep": {
      const [hours, minutes] = asText(values.wakeTime).split(":").map(Number);
      if (!Number.isFinite(hours) || !Number.isFinite(minutes)) throw new Error("Choose a valid wake-up time.");
      const wake = new Date(2000, 0, 2, hours, minutes);
      const times = [6, 5, 4].map((cycles) => {
        const bedtime = new Date(wake.getTime() - (cycles * 90 + 15) * 60_000);
        return `${bedtime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} (${cycles} cycles)`;
      });
      return { text: times.join("\n"), details: ["Includes 15 minutes to fall asleep", "Based on 90-minute sleep cycles"] };
    }
    case "time-duration": {
      const toMinutes = (value: unknown) => { const [hours, minutes] = asText(value).split(":").map(Number); return hours * 60 + minutes; };
      const start = toMinutes(values.startTime);
      let end = toMinutes(values.endTime);
      if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error("Choose valid start and end times.");
      if (end < start) end += 24 * 60;
      const duration = end - start;
      return { text: `${Math.floor(duration / 60)} hours ${duration % 60} minutes`, details: [`${duration} total minutes`, end >= 24 * 60 ? "Ends the next day" : "Same-day duration"] };
    }
    case "youtube-timestamp-link": {
      const id = getYoutubeId(asText(values.url));
      if (!id) throw new Error("Enter a valid YouTube video, Short, or live URL.");
      const minutes = Math.max(0, Math.floor(asNumber(values.minutes || 0, "minutes")));
      const seconds = Math.max(0, Math.floor(asNumber(values.seconds || 0, "seconds")));
      const total = minutes * 60 + seconds;
      const text = `https://youtu.be/${id}?t=${total}`;
      return { text, details: [`Starts at ${minutes}:${String(seconds).padStart(2, "0")}`, `${total} seconds`, "Works on web and mobile"], data: { videoId: id, seconds: total, watchUrl: text } };
    }
    case "instagram-link-clean": {
      const text = normalizeInstagramUrl(values.url);
      return { text, details: ["Tracking parameters removed", "Canonical Instagram URL", "Ready to copy"], data: { platform: "Instagram", url: text } };
    }
    case "instagram-embed": {
      const url = normalizeInstagramUrl(values.url);
      const text = `<blockquote class="instagram-media" data-instgrm-permalink="${escapeHtml(url)}" data-instgrm-version="14"></blockquote>\n<script async src="https://www.instagram.com/embed.js"></script>`;
      return { text, details: ["Public posts and reels only", "Official Instagram embed script", "Paste into an HTML page"], data: { platform: "Instagram", url } };
    }
    case "tiktok-embed": {
      const url = normalizeTikTokUrl(values.url);
      const videoId = url.split("/").pop()!;
      const text = `<blockquote class="tiktok-embed" cite="${escapeHtml(url)}" data-video-id="${videoId}"><section></section></blockquote>\n<script async src="https://www.tiktok.com/embed.js"></script>`;
      return { text, details: ["Public videos only", "Official TikTok embed script", "Responsive embed markup"], data: { platform: "TikTok", url } };
    }
    case "x-embed": {
      const url = normalizeXPostUrl(values.url);
      const text = `<blockquote class="twitter-tweet"><a href="${escapeHtml(url)}"></a></blockquote>\n<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>`;
      return { text, details: ["Public posts only", "Official X widgets script", "Paste into an HTML page"], data: { platform: "X", url } };
    }
    case "facebook-embed": {
      const url = normalizeFacebookUrl(values.url);
      const plugin = `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url)}&show_text=true&width=500`;
      const text = `<iframe src="${escapeHtml(plugin)}" width="500" height="680" style="border:none;overflow:hidden" scrolling="no" frameborder="0" allowfullscreen="true" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"></iframe>`;
      return { text, details: ["Public Facebook posts only", "Official post plugin URL", "500px responsive container recommended"], data: { platform: "Facebook", url } };
    }
    case "social-share-link": {
      const url = requireHttpsUrl(values.url, "page URL").toString();
      const message = asText(values.message).trim();
      const platform = asText(values.platform) || "x";
      const links: Record<string, string> = {
        x: `https://x.com/intent/post?text=${encodeURIComponent(message)}&url=${encodeURIComponent(url)}`,
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
        reddit: `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(message)}`,
        whatsapp: `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`.trim())}`,
      };
      if (!links[platform]) throw new Error("Choose a supported sharing platform.");
      return { text: links[platform], details: [`Built for ${titleCase(platform)}`, "URL safely encoded", "Ready to open or copy"], data: { platform, url } };
    }
    case "tweet-counter": {
      const remaining = 280 - [...input].length;
      return { text: input, details: [`${[...input].length} / 280 characters`, `${Math.max(0, remaining)} remaining`, remaining < 0 ? `${Math.abs(remaining)} over the limit` : "Within the standard limit"] };
    }
    case "linkedin-format": {
      const paragraphs = input.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map((part) => part.trim()).filter(Boolean);
      const text = `${paragraphs.join("\n\n")}\n\nWhat would you add?`;
      return { text, details: [`${paragraphs.length} readable blocks`, "Closing conversation prompt added"] };
    }
    case "social-format": {
      const platform = asText(values.platform) || "instagram";
      const cleaned = input.trim().replace(/\n{3,}/g, "\n\n");
      const text = platform === "x" ? cleaned.slice(0, 280) : platform === "linkedin" ? `${cleaned}\n\nWhat do you think?` : platform === "instagram" ? `${cleaned}\n\n${socialTags(cleaned, 8)}` : cleaned;
      return { text, details: [`Formatted for ${titleCase(platform)}`, `${[...text].length} characters`] };
    }
    case "hashtag-generator": {
      const count = Math.round(asNumber(values.count || 15, "hashtag count"));
      const text = socialTags(asText(values.topic), count);
      return { text, details: [`${text.split(" ").length} hashtags`, "Broad and niche variations"] };
    }
    case "youtube-titles": {
      const topic = titleCase(asText(values.topic));
      const audience = asText(values.audience) || "beginners";
      const tone = titleCase(asText(values.tone) || "practical");
      const lines = [`${topic}: The Complete Guide for ${titleCase(audience)}`, `I Tried ${topic} — Here’s What Actually Worked`, `7 ${tone} Ways to Improve ${topic}`, `Before You Start ${topic}, Watch This`, `${topic} Made Simple in 10 Minutes`, `The Biggest ${topic} Mistakes to Avoid`, `How ${titleCase(audience)} Can Get Better at ${topic}`, `${topic}: From First Step to Real Result`];
      return { text: lines.join("\n"), details: [`${lines.length} title options`, `${tone} direction`, "No guaranteed or misleading claims"] };
    }
    case "instagram-captions": {
      const topic = asText(values.topic);
      const tone = asText(values.tone) || "friendly";
      const text = [`A small shift that made a big difference: ${topic}.`, `Here’s what I learned, what I’d repeat, and what I’d skip next time.`, `Save this for your next project — and tell me what you’re trying below.`, socialTags(topic, 8)].join("\n\n");
      return { text, details: [`${titleCase(tone)} tone`, "Hook + context + call to action + hashtags"] };
    }
    case "social-bio": {
      const name = asText(values.name);
      const niche = asText(values.niche);
      const lines = [`${name} | ${titleCase(niche)}`, `Helping people make ${niche} simpler.`, `${titleCase(niche)} — useful ideas, clear systems, no fluff.`, `${name} • Building better ways to do ${niche}.`, `Practical ${niche} for curious people.`];
      return { text: lines.join("\n"), details: [`${lines.length} bio options`, `${titleCase(asText(values.tone) || "clear")} style`] };
    }
    case "whatsapp-link": {
      const phone = asText(values.phone).replace(/\D/g, "");
      if (phone.length < 7) throw new Error("Enter a phone number with country code.");
      const text = `https://wa.me/${phone}?text=${encodeURIComponent(asText(values.message))}`;
      return { text, details: ["Click-to-chat URL", `Phone ending ${phone.slice(-4)}`] };
    }
    case "viral-hooks": {
      const topic = asText(values.topic);
      const audience = asText(values.audience);
      const lines = [`Most ${audience} waste time on ${topic} — here’s the simpler approach.`, `I wish I knew this about ${topic} sooner.`, `Before you try ${topic}, check these three things.`, `The uncomfortable truth about ${topic}.`, `A 10-minute way for ${audience} to improve ${topic}.`, `Stop overcomplicating ${topic}. Start here.`, `What nobody tells ${audience} about ${topic}.`, `I tested the common advice on ${topic}. This is what held up.`];
      return { text: lines.join("\n"), details: [`${lines.length} hook options`, `${titleCase(asText(values.style))} style`, "No guaranteed outcomes"] };
    }
    case "username-generator": {
      const name = slugify(asText(values.name)).replace(/-/g, "");
      const niche = slugify(asText(values.niche)).replace(/-/g, "");
      const suffixes = ["hq", "lab", "daily", "studio", "guide", "works", "notes", "zone"];
      const lines = [...new Set([`${name}${niche}`, `${name}.${niche}`, `${niche}by${name}`, ...suffixes.map((suffix) => `${name}${suffix}`), `the${name}`, `${name}creates`])].filter(Boolean).slice(0, 12);
      return { text: lines.join("\n"), details: [`${lines.length} username ideas`, "Availability not checked"] };
    }
    default:
      throw new Error("Unknown processing operation.");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { operation?: string; values?: Values };
    if (!body.operation) return NextResponse.json({ ok: false, error: "Missing operation." }, { status: 400 });
    const result = await processOperation(body.operation, body.values ?? {});
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Processing failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
