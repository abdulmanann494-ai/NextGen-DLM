import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { name?: string; email?: string; subject?: string; message?: string };
    const name = body.name?.trim() ?? "";
    const email = body.email?.trim() ?? "";
    const message = body.message?.trim() ?? "";
    if (name.length < 2) return NextResponse.json({ ok: false, error: "Please enter your name." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, error: "Please enter a valid email address." }, { status: 400 });
    if (message.length < 10) return NextResponse.json({ ok: false, error: "Please add a little more detail to your message." }, { status: 400 });
    const reference = `NG-${Date.now().toString(36).toUpperCase()}`;
    return NextResponse.json({ ok: true, reference, message: `Thanks ${name}. Your message passed validation and is ready for the support queue.` });
  } catch {
    return NextResponse.json({ ok: false, error: "The message could not be read." }, { status: 400 });
  }
}
