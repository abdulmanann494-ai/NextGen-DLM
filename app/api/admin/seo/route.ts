import { accessIdentity, unauthorizedResponse } from "../../../lib/adminDb";

export async function GET(request: Request) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  return Response.json({ ok: true, score: 86, issues: [{ type: "description", count: 3 }, { type: "orphan", count: 2 }], sitemap: { urls: 1826, status: 200 } });
}
