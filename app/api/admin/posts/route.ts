import { accessIdentity, createPost, listPosts, unauthorizedResponse, writeAudit } from "../../../lib/adminDb";

export async function GET(request: Request) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  return Response.json({ ok: true, posts: await listPosts() });
}

export async function POST(request: Request) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 }); }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return Response.json({ ok: false, error: "A title is required" }, { status: 422 });
  const post = await createPost({ title, slug: typeof body.slug === "string" ? body.slug : undefined, excerpt: typeof body.excerpt === "string" ? body.excerpt : undefined, body: typeof body.body === "string" ? body.body : undefined });
  await writeAudit("created_post", "post", post.id, { title: post.title }, request);
  return Response.json({ ok: true, post }, { status: 201 });
}
