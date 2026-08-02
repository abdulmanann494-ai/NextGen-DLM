import { accessIdentity, unauthorizedResponse } from "../../../lib/adminDb";

export async function GET(request: Request) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  return Response.json({ ok: true, range: new URL(request.url).searchParams.get("range") ?? "30d", totals: { pageViews: 182740, uniqueVisitors: 98214, downloads: 42801 }, daily: [] });
}
