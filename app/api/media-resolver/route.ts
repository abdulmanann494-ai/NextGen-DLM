import { NextRequest, NextResponse } from "next/server";
import {
  getYoutubeId,
  normalizeFacebookUrl,
  normalizeInstagramUrl,
  normalizeTikTokUrl,
  normalizeVimeoUrl,
  normalizeXPostUrl,
  requireHttpsUrl,
} from "../../lib/socialUrls";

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
const maximumManifestBytes = 1024 * 1024;

function platformResult(
  platform: string,
  pageUrl: string,
  details: string[],
  previewUrl?: string,
  title?: string,
) {
  return {
    ok: true,
    text: title || `${platform} source validated`,
    previewUrl,
    details,
    data: {
      platform,
      actionUrl: pageUrl,
      actionLabel:
        platform === "Vimeo"
          ? "Open Vimeo download options"
          : `Open on ${platform}`,
      directDownload: false,
      rightsNotice:
        "Download only media you own or have permission to save. Platform availability and creator settings still apply.",
    },
  };
}

function safeRemoteUrl(value: unknown, label: string) {
  const url = requireHttpsUrl(value, label);
  const host = url.hostname.toLowerCase();
  if (url.username || url.password)
    throw new Error("URLs containing credentials are not supported.");
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  )
    throw new Error("Local and private network addresses are not supported.");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    )
      throw new Error("Private network addresses are not supported.");
  }
  return url;
}

function attributeMap(line: string) {
  const attributes: Record<string, string> = {};
  const source = line.slice(line.indexOf(":") + 1);
  for (const match of source.matchAll(/([A-Z0-9-]+)=((?:"[^"]*")|[^,]*)/g))
    attributes[match[1]] = match[2].replace(/^"|"$/g, "");
  return attributes;
}

function inspectHlsManifest(source: string, sourceUrl: URL) {
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines[0] !== "#EXTM3U")
    throw new Error("The remote file is not a valid HLS manifest.");

  const variants: Array<Record<string, string | number>> = [];
  const audioTracks: Array<Record<string, string>> = [];
  const subtitleTracks: Array<Record<string, string>> = [];
  let segmentCount = 0;
  let targetDuration = 0;
  let version = "Unknown";
  let playlistType = "Unspecified";

  lines.forEach((line, index) => {
    if (line.startsWith("#EXT-X-STREAM-INF:")) {
      const attrs = attributeMap(line);
      const relativeUri = lines[index + 1]?.startsWith("#")
        ? ""
        : (lines[index + 1] ?? "");
      variants.push({
        bandwidth: Number(attrs.BANDWIDTH || 0),
        resolution: attrs.RESOLUTION || "Adaptive",
        codecs: attrs.CODECS || "Not declared",
        uri: relativeUri
          ? new URL(relativeUri, sourceUrl).toString()
          : "Not declared",
      });
    }
    if (line.startsWith("#EXT-X-MEDIA:")) {
      const attrs = attributeMap(line);
      const track = {
        name: attrs.NAME || "Unnamed",
        language: attrs.LANGUAGE || "Not declared",
        groupId: attrs["GROUP-ID"] || "Not declared",
        uri: attrs.URI ? new URL(attrs.URI, sourceUrl).toString() : "Embedded",
      };
      if (attrs.TYPE === "AUDIO") audioTracks.push(track);
      if (attrs.TYPE === "SUBTITLES") subtitleTracks.push(track);
    }
    if (line.startsWith("#EXTINF:")) segmentCount += 1;
    if (line.startsWith("#EXT-X-TARGETDURATION:"))
      targetDuration = Number(line.split(":")[1]) || 0;
    if (line.startsWith("#EXT-X-VERSION:"))
      version = line.split(":")[1] || "Unknown";
    if (line.startsWith("#EXT-X-PLAYLIST-TYPE:"))
      playlistType = line.split(":")[1] || "Unspecified";
  });

  return {
    kind: variants.length ? "master" : "media",
    variants,
    audioTracks,
    subtitleTracks,
    segmentCount,
    targetDuration,
    version,
    playlistType,
    live: !lines.includes("#EXT-X-ENDLIST"),
  };
}

async function fetchManifest(initialUrl: URL) {
  let url = initialUrl;
  let response: Response | null = null;
  for (let redirect = 0; redirect < 4; redirect += 1) {
    response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(6000),
      headers: {
        Accept:
          "application/vnd.apple.mpegurl,application/x-mpegURL,text/plain;q=0.8",
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location)
        throw new Error("The manifest server returned an invalid redirect.");
      url = safeRemoteUrl(new URL(location, url).toString(), "stream URL");
      if (!hlsExtension.test(url.pathname))
        throw new Error("The redirected URL is not an HLS manifest.");
      continue;
    }
    break;
  }
  if (!response?.ok) throw new Error("The HLS manifest could not be opened.");
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximumManifestBytes)
    throw new Error("The HLS manifest is larger than the 1 MB safety limit.");
  const source = await response.text();
  if (new TextEncoder().encode(source).byteLength > maximumManifestBytes)
    throw new Error("The HLS manifest is larger than the 1 MB safety limit.");
  return { source, url };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      operation?: string;
      url?: unknown;
      options?: Record<string, unknown>;
    };
    const operation = String(body.operation ?? "");
    if (!operations.has(operation))
      return NextResponse.json(
        { ok: false, error: "Unsupported media workflow." },
        { status: 400 },
      );

    if (operation === "youtube-download") {
      const id = getYoutubeId(String(body.url ?? ""));
      if (!id)
        throw new Error(
          "Enter a valid public YouTube video, Short, or live URL.",
        );
      const pageUrl = `https://www.youtube.com/watch?v=${id}`;
      let title = "Public YouTube video";
      let previewUrl = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      try {
        const response = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(pageUrl)}&format=json`,
          { headers: { Accept: "application/json" } },
        );
        if (response.ok) {
          const metadata = (await response.json()) as {
            title?: string;
            thumbnail_url?: string;
          };
          title = metadata.title || title;
          previewUrl = metadata.thumbnail_url || previewUrl;
        }
      } catch {
        // The validated official page remains usable when oEmbed is unavailable.
      }
      return NextResponse.json(
        platformResult(
          "YouTube",
          pageUrl,
          [
            "Public URL validated",
            "Official player workflow",
            "Direct file copying is not exposed by YouTube",
          ],
          previewUrl,
          title,
        ),
      );
    }

    if (operation === "instagram-download")
      return NextResponse.json(
        platformResult("Instagram", normalizeInstagramUrl(body.url), [
          "Public post or reel URL validated",
          "Official source page",
          "Creator rights still apply",
        ]),
      );
    if (operation === "tiktok-download")
      return NextResponse.json(
        platformResult("TikTok", normalizeTikTokUrl(body.url), [
          "Public video URL validated",
          "Official source page",
          "Platform download availability may vary",
        ]),
      );
    if (operation === "facebook-download")
      return NextResponse.json(
        platformResult("Facebook", normalizeFacebookUrl(body.url), [
          "Public Facebook URL validated",
          "Official source page",
          "Post privacy and permissions still apply",
        ]),
      );
    if (operation === "x-download")
      return NextResponse.json(
        platformResult("X", normalizeXPostUrl(body.url), [
          "Public X post URL validated",
          "Tracking parameters removed",
          "Official source page",
        ]),
      );

    if (operation === "vimeo-download") {
      const pageUrl = normalizeVimeoUrl(body.url);
      let title = "Public Vimeo video";
      let previewUrl: string | undefined;
      try {
        const response = await fetch(
          `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(pageUrl)}`,
          { headers: { Accept: "application/json" } },
        );
        if (response.ok) {
          const metadata = (await response.json()) as {
            title?: string;
            thumbnail_url?: string;
          };
          title = metadata.title || title;
          previewUrl = metadata.thumbnail_url;
        }
      } catch {
        // The official page remains the source of truth for permission.
      }
      return NextResponse.json(
        platformResult(
          "Vimeo",
          pageUrl,
          [
            "Public Vimeo URL validated",
            "Downloads work only when the owner enables them",
            "Use the Download button on the Vimeo video page",
          ],
          previewUrl,
          title,
        ),
      );
    }

    const url = safeRemoteUrl(
      body.url,
      operation === "stream-download" ? "stream URL" : "direct media URL",
    );
    if (operation === "stream-download" && hlsExtension.test(url.pathname)) {
      const { source, url: finalUrl } = await fetchManifest(url);
      const manifest = inspectHlsManifest(source, finalUrl);
      const renditionLabel = manifest.variants.length
        ? `${manifest.variants.length} video rendition${manifest.variants.length === 1 ? "" : "s"}`
        : `${manifest.segmentCount} media segment${manifest.segmentCount === 1 ? "" : "s"}`;
      return NextResponse.json({
        ok: true,
        text:
          manifest.kind === "master"
            ? "HLS master manifest inspected"
            : "HLS media playlist inspected",
        details: [
          renditionLabel,
          `${manifest.audioTracks.length} audio · ${manifest.subtitleTracks.length} subtitle track${manifest.subtitleTracks.length === 1 ? "" : "s"}`,
          manifest.live ? "Live/event playlist" : "On-demand playlist",
        ],
        data: {
          platform: "HLS stream",
          actionUrl: finalUrl.toString(),
          actionLabel: "Open authorized playlist",
          directDownload: false,
          rightsNotice:
            "Manifest metadata was inspected. Segment copying is not performed; use only streams you own or are authorized to access.",
          manifest,
          requestedChecks: body.options ?? {},
        },
      });
    }
    if (!directMediaExtension.test(url.pathname))
      throw new Error(
        operation === "stream-download"
          ? "Use a direct HTTPS media URL or an HLS URL ending in .m3u8."
          : "Use a direct HTTPS media URL ending in MP4, WebM, MOV, M4V, OGV, MP3, WAV, or M4A.",
      );
    const fileName = decodeURIComponent(
      url.pathname.split("/").filter(Boolean).pop() || "media-file",
    ).replace(/[^a-zA-Z0-9._-]/g, "-");
    const downloadUrl = `/api/media-download?url=${encodeURIComponent(url.toString())}`;
    return NextResponse.json({
      ok: true,
      text: fileName,
      details: [
        "Direct HTTPS media link",
        "Streamed through the download endpoint",
        "Maximum supported size: 250 MB",
      ],
      data: {
        platform:
          operation === "stream-download" ? "Direct stream" : "Direct media",
        actionUrl: url.toString(),
        downloadUrl,
        actionLabel: "Download media file",
        directDownload: true,
        fileName,
        rightsNotice: "Download only media you own or have permission to save.",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "The media URL could not be checked.",
      },
      { status: 400 },
    );
  }
}
