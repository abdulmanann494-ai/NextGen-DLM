import { accessIdentity, unauthorizedResponse } from "../../../lib/adminDb";

export async function GET(request: Request) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  return Response.json({ ok: true, media: [] });
}
