import { NextRequest, NextResponse } from "next/server";

const supportedExtension = /\.(mp4|webm|mov|m4v|ogv|mp3|wav|m4a)$/i;
const supportedType = /^(video\/|audio\/|application\/octet-stream)/i;
const maximumBytes = 250 * 1024 * 1024;

function safePublicUrl(value: string) {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:") throw new Error("Only HTTPS media URLs are supported.");
  if (url.username || url.password) throw new Error("URLs containing credentials are not supported.");
  if (!supportedExtension.test(url.pathname)) throw new Error("The URL must point directly to a supported media file.");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host === "0.0.0.0" || host === "127.0.0.1" || host === "::1") throw new Error("Local and private network addresses are not supported.");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) throw new Error("Private network addresses are not supported.");
  }
  return url;
}

export async function GET(request: NextRequest) {
  try {
    let url = safePublicUrl(request.nextUrl.searchParams.get("url") ?? "");
    let response: Response | null = null;
    for (let redirect = 0; redirect < 4; redirect += 1) {
      response = await fetch(url, { redirect: "manual", headers: { Accept: "video/*,audio/*,application/octet-stream;q=0.8" } });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) throw new Error("The media server returned an invalid redirect.");
        url = safePublicUrl(new URL(location, url).toString());
        continue;
      }
      break;
    }
    if (!response?.ok || !response.body) throw new Error("The remote media file could not be opened.");
    const contentType = response.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream";
    const contentLength = Number(response.headers.get("content-length"));
    if (!supportedType.test(contentType)) throw new Error("The remote URL did not return a supported media file.");
    if (!Number.isFinite(contentLength) || contentLength <= 0) throw new Error("The media server must provide a valid file size.");
    if (contentLength > maximumBytes) throw new Error("The media file is larger than the 250 MB safety limit.");
    const fileName = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || "media-file").replace(/[^a-zA-Z0-9._-]/g, "-");
    return new NextResponse(response.body, { headers: { "Content-Type": contentType, "Content-Length": String(contentLength), "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "The media file could not be downloaded." }, { status: 400 });
  }
}
