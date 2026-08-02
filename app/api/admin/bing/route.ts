import { accessIdentity, unauthorizedResponse } from "../../../lib/adminDb";

export async function GET(request: Request) {
  if (!accessIdentity(request)) return unauthorizedResponse();
  return Response.json({ ok: true, path: "/BingSiteAuth.xml", token: "91C5BDB2482B6E5C00BE175750EB07DD", status: "verified", sitemap: "https://nextgendlm.site/sitemap.xml" });
}
