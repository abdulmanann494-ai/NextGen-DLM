import { NextRequest, NextResponse } from "next/server";
import { getYoutubeId, normalizeFacebookUrl, normalizeInstagramUrl, normalizeTikTokUrl, normalizeVimeoUrl, normalizeXPostUrl, requireHttpsUrl } from "../../lib/socialUrls";

const operations = new Set([
  "youtube-download",
  "instagram-download",
  "tiktok-download",
  "facebook-download",
  "x-download",
  "vimeo-download",
  "direct-media-download",
  "stream-download",
]);

const directMediaExtension = /\.(mp4|webm|mov|m4v|ogv|mp3|wav|m4a)$/i;
const hlsExtension = /\.m3u8$/i;

function platformResult(platform: string, pageUrl: string, details: string[], previewUrl?: string, title?: string) {
  return {
    ok: true,
    text: title || `${platform} source validated`,
    previewUrl,
    details,
    data: {
      platform,
      actionUrl: pageUrl,
      actionLabel: platform === "Vimeo" ? "Open Vimeo download options" : `Open on ${platform}`,
      directDownload: false,
      rightsNotice: "Download only media you own or have permission to save. Platform availability and creator settings still apply.",
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { operation?: string; url?: unknown };
    const operation = String(body.operation ?? "");
    if (!operations.has(operation)) return NextResponse.json({ ok: false, error: "Unsupported media workflow." }, { status: 400 });

    if (operation === "youtube-download") {
      const id = getYoutubeId(String(body.url ?? ""));
      if (!id) throw new Error("Enter a valid public YouTube video, Short, or live URL.");
      const pageUrl = `https://www.youtube.com/watch?v=${id}`;
      let title = "Public YouTube video";
      let previewUrl = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      try {
        const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(pageUrl)}&format=json`, { headers: { Accept: "application/json" } });
        if (response.ok) {
          const metadata = await response.json() as { title?: string; thumbnail_url?: string };
          title = metadata.title || title;
          previewUrl = metadata.thumbnail_url || previewUrl;
        }
      } catch { /* The validated official page remains usable when oEmbed is unavailable. */ }
      return NextResponse.json(platformResult("YouTube", pageUrl, ["Public URL validated", "Official player workflow", "Direct file copying is not exposed by YouTube"], previewUrl, title));
    }

    if (operation === "instagram-download") return NextResponse.json(platformResult("Instagram", normalizeInstagramUrl(body.url), ["Public post or reel URL validated", "Official source page", "Creator rights still apply"]));
    if (operation === "tiktok-download") return NextResponse.json(platformResult("TikTok", normalizeTikTokUrl(body.url), ["Public video URL validated", "Official source page", "Platform download availability may vary"]));
    if (operation === "facebook-download") return NextResponse.json(platformResult("Facebook", normalizeFacebookUrl(body.url), ["Public Facebook URL validated", "Official source page", "Post privacy and permissions still apply"]));
    if (operation === "x-download") return NextResponse.json(platformResult("X", normalizeXPostUrl(body.url), ["Public X post URL validated", "Tracking parameters removed", "Official source page"]));

    if (operation === "vimeo-download") {
      const pageUrl = normalizeVimeoUrl(body.url);
      let title = "Public Vimeo video";
      let previewUrl: string | undefined;
      try {
        const response = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(pageUrl)}`, { headers: { Accept: "application/json" } });
        if (response.ok) {
          const metadata = await response.json() as { title?: string; thumbnail_url?: string };
          title = metadata.title || title;
          previewUrl = metadata.thumbnail_url;
        }
      } catch { /* The official page remains the source of truth for download permission. */ }
      return NextResponse.json(platformResult("Vimeo", pageUrl, ["Public Vimeo URL validated", "Downloads work only when the owner enables them", "Use the Download button on the Vimeo video page"], previewUrl, title));
    }

    const url = requireHttpsUrl(body.url, operation === "stream-download" ? "stream URL" : "direct media URL");
    if (url.username || url.password) throw new Error("URLs containing credentials are not supported.");
    if (operation === "stream-download" && hlsExtension.test(url.pathname)) {
      return NextResponse.json({
        ok: true,
        text: "HLS playlist recognized",
        details: ["HTTPS HLS manifest", "Open the source player or authorized download workflow", "Segment copying is not performed by this site"],
        data: { platform: "HLS stream", actionUrl: url.toString(), actionLabel: "Open HLS playlist", directDownload: false, rightsNotice: "Use only streams you own or are authorized to save." },
      });
    }
    if (!directMediaExtension.test(url.pathname)) throw new Error("Use a direct HTTPS media URL ending in MP4, WebM, MOV, M4V, OGV, MP3, WAV, or M4A.");
    const fileName = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || "media-file").replace(/[^a-zA-Z0-9._-]/g, "-");
    const downloadUrl = `/api/media-download?url=${encodeURIComponent(url.toString())}`;
    return NextResponse.json({
      ok: true,
      text: fileName,
      details: ["Direct HTTPS media link", "Streamed through the download endpoint", "Maximum supported size: 250 MB"],
      data: { platform: operation === "stream-download" ? "Direct stream" : "Direct media", actionUrl: url.toString(), downloadUrl, actionLabel: "Download media file", directDownload: true, fileName, rightsNotice: "Download only media you own or have permission to save." },
    });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "The media URL could not be checked." }, { status: 400 });
  }
}
