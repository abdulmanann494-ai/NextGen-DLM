import { accessIdentity, getAdminBindings } from "../../../lib/adminDb";

const allowedEvents = new Set(["page_view", "blog_view", "tool_open", "processing_start", "download", "error", "search"]);

export async function POST(request: Request) {
  // This endpoint is intentionally public for cookie-free, consent-aware
  // measurement. It accepts a tiny allow-list and never reads IPs or files.
  let event: Record<string, unknown>;
  try { event = await request.json() as Record<string, unknown>; } catch { return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 }); }
  const eventType = typeof event.eventType === "string" ? event.eventType : "";
  if (!allowedEvents.has(eventType)) return Response.json({ ok: false, error: "Unsupported event" }, { status: 422 });
  const path = typeof event.path === "string" ? event.path.slice(0, 300) : "";
  const { db } = await getAdminBindings();
  if (db) {
    try {
      await db.prepare("INSERT INTO analytics_events (id, event_type, path, post_slug, tool_slug, referrer_host, device_class, country_code) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)").bind(crypto.randomUUID(), eventType, path, typeof event.postSlug === "string" ? event.postSlug.slice(0, 160) : null, typeof event.toolSlug === "string" ? event.toolSlug.slice(0, 160) : null, typeof event.referrerHost === "string" ? event.referrerHost.slice(0, 120) : null, typeof event.deviceClass === "string" ? event.deviceClass.slice(0, 20) : null, null).run();
    } catch {
      // Analytics is best effort and must never block a public tool.
    }
  }
  return Response.json({ ok: true });
}

export async function GET(request: Request) {
  if (!accessIdentity(request)) return Response.json({ ok: false, error: "Owner access required" }, { status: 401 });
  return Response.json({ ok: true, events: [] });
}
