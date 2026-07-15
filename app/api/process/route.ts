import { NextRequest, NextResponse } from "next/server";

type Values = Record<string, string | number | boolean | undefined>;

const lorem = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet.",
  "Praesent commodo cursus magna, vel scelerisque nisl consectetur.",
  "Donec ullamcorper nulla non metus auctor fringilla.",
  "Cras mattis consectetur purus sit amet fermentum.",
];

function asText(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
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
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid date of birth.");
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
  const untilBirthday = Math.ceil((nextBirthday.getTime() - target.getTime()) / 86_400_000);
  return { years, months, days, totalDays, untilBirthday, nextBirthday: nextBirthday.toISOString().slice(0, 10) };
}

function securePassword(length: number) {
  const size = Math.min(128, Math.max(8, Math.round(length)));
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function processOperation(operation: string, values: Values) {
  const input = asText(values.input);
  switch (operation) {
    case "json-format": {
      const parsed = JSON.parse(input);
      const minified = Boolean(values.minified);
      const text = JSON.stringify(parsed, null, minified ? 0 : 2);
      return { text, details: ["Valid JSON", `${text.length} characters`, minified ? "Minified" : "Formatted"] };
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
      return { text: input.replace(/<!--[^]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim(), details: ["Comments removed", "Whitespace compacted"] };
    case "css-minify":
      return { text: input.replace(/\/\*[^]*?\*\//g, "").replace(/\s*([{}:;,])\s*/g, "$1").replace(/;}/g, "}").trim(), details: ["Comments removed", "Whitespace compacted"] };
    case "color-convert": {
      const normalized = input.trim().replace(/^#/, "");
      if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(normalized)) throw new Error("Enter a 3- or 6-digit HEX color.");
      const full = normalized.length === 3 ? normalized.split("").map((value) => value + value).join("") : normalized;
      const red = parseInt(full.slice(0, 2), 16);
      const green = parseInt(full.slice(2, 4), 16);
      const blue = parseInt(full.slice(4, 6), 16);
      return { text: `rgb(${red}, ${green}, ${blue})`, details: [`#${full.toUpperCase()}`, `Red ${red}`, `Green ${green}`, `Blue ${blue}`] };
    }
    case "lorem": {
      const paragraphs = Math.min(12, Math.max(1, Number(values.count) || 3));
      const text = Array.from({ length: paragraphs }, (_, index) => `${lorem[index % lorem.length]} ${lorem[(index + 1) % lorem.length]} ${lorem[(index + 2) % lorem.length]}`).join("\n\n");
      return { text, details: [`${paragraphs} paragraphs`, ...textStats(text).slice(0, 2)] };
    }
    case "csv-view": {
      const rows = input.split(/\r?\n/).filter(Boolean).map((row) => row.split(","));
      const text = rows.map((row) => row.map((cell) => cell.trim()).join("  |  ")).join("\n");
      return { text, details: [`${rows.length} rows`, `${Math.max(0, ...rows.map((row) => row.length))} columns`] };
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
    case "age": {
      const birth = parseDate(asText(values.birthDate));
      const target = values.targetDate ? parseDate(asText(values.targetDate)) : new Date();
      const result = calculateAge(birth, target);
      return { text: `${result.years} years, ${result.months} months, ${result.days} days`, details: [`${result.totalDays.toLocaleString()} days alive`, `Next birthday in ${result.untilBirthday} days`, `Next birthday: ${result.nextBirthday}`], data: result };
    }
    case "percentage": {
      const value = Number(values.value);
      const percent = Number(values.percent);
      if (!Number.isFinite(value) || !Number.isFinite(percent)) throw new Error("Enter valid numbers.");
      const result = value * percent / 100;
      return { text: `${percent}% of ${value} = ${result.toLocaleString(undefined, { maximumFractionDigits: 6 })}`, details: [`Increase: ${(value + result).toLocaleString()}`, `Decrease: ${(value - result).toLocaleString()}`], data: { result } };
    }
    case "unit": {
      const value = Number(values.value);
      const from = asText(values.from) || "m";
      const to = asText(values.to) || "ft";
      const meters: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 };
      if (!Number.isFinite(value) || !meters[from] || !meters[to]) throw new Error("Enter a value and supported units.");
      const result = value * meters[from] / meters[to];
      return { text: `${value} ${from} = ${result.toLocaleString(undefined, { maximumFractionDigits: 8 })} ${to}`, details: ["Length conversion", "High precision"], data: { result } };
    }
    case "password": {
      const password = securePassword(Number(values.length) || 20);
      return { text: password, details: [`${password.length} characters`, "Uppercase + lowercase + numbers + symbols", "Generated with secure random values"] };
    }
    default:
      throw new Error("Unknown processing operation.");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { operation?: string; values?: Values };
    if (!body.operation) return NextResponse.json({ ok: false, error: "Missing operation." }, { status: 400 });
    const result = processOperation(body.operation, body.values ?? {});
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Processing failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
