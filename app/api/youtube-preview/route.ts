import { NextRequest, NextResponse } from "next/server";
import { getYoutubeId } from "../../lib/socialUrls";

type OEmbed = { title?: string; author_name?: string; author_url?: string; thumbnail_url?: string; width?: number; height?: number };

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { url?: string };
    const videoId = getYoutubeId(body.url ?? "");
    if (!videoId) return NextResponse.json({ ok: false, error: "Enter a valid YouTube video, Short, or live URL." }, { status: 400 });
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`, { headers: { Accept: "application/json" } });
    if (!response.ok) return NextResponse.json({ ok: false, error: "YouTube could not find a public, embeddable video at this URL." }, { status: 422 });
    const metadata = await response.json() as OEmbed;
    return NextResponse.json({
      ok: true,
      text: metadata.title ?? "YouTube video",
      previewUrl: metadata.thumbnail_url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      details: [metadata.author_name ? `Channel: ${metadata.author_name}` : "Public YouTube video", "Official YouTube preview", "No video file is copied"],
      data: { videoId, watchUrl, embedUrl: `https://www.youtube.com/embed/${videoId}`, author: metadata.author_name ?? "", authorUrl: metadata.author_url ?? "", width: metadata.width, height: metadata.height },
    });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Preview failed." }, { status: 400 });
  }
}
