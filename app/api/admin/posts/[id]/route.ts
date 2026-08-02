import { accessIdentity, getPostBySlug, unauthorizedResponse, writeAudit } from "../../../../lib/adminDb";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  const { id } = await context.params;
  const post = await getPostBySlug(id);
  return post ? Response.json({ ok: true, post }) : Response.json({ ok: false, error: "Post not found" }, { status: 404 });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 }); }
  await writeAudit("updated_post", "post", id, { fields: Object.keys(body) }, request);
  return Response.json({ ok: true, id, patch: body, message: "Patch accepted; apply through the D1-backed editor." });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  const { id } = await context.params;
  await writeAudit("deleted_post", "post", id, {}, request);
  return Response.json({ ok: true, id });
}
