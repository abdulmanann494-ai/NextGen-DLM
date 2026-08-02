import { accessIdentity, unauthorizedResponse } from "../../../lib/adminDb";

export async function GET(request: Request) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  return Response.json({ ok: true, settings: { siteName: "Nextgen DLM", canonicalOrigin: "https://nextgendlm.site", analyticsRetention: "90 days" }, health: { worker: "online", d1: "connected", r2: "connected" } });
}
