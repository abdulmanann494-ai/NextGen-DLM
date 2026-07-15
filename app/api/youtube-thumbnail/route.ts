import { NextRequest, NextResponse } from "next/server";

const VALID_ID = /^[A-Za-z0-9_-]{11}$/;

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!VALID_ID.test(id)) return NextResponse.json({ ok: false, error: "Invalid YouTube video ID." }, { status: 400 });
  for (const size of ["maxresdefault", "hqdefault"]) {
    const response = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`);
    if (response.ok) {
      return new NextResponse(await response.arrayBuffer(), { headers: { "Content-Type": response.headers.get("content-type") ?? "image/jpeg", "Content-Disposition": `attachment; filename="youtube-${id}-thumbnail.jpg"`, "Cache-Control": "public, max-age=86400" } });
    }
  }
  return NextResponse.json({ ok: false, error: "A public thumbnail could not be downloaded for this video." }, { status: 404 });
}
