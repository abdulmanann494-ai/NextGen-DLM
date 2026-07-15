import { NextRequest } from "next/server";
import { categories, tools, toolHref } from "../data/tools";

export function GET(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const staticRoutes = ["/", "/all-tools", "/about", "/privacy", "/contact", "/faq", "/blog", "/blog/zip-vs-7z"];
  const routes = [
    ...staticRoutes,
    ...categories.map((category) => `/tools/${category.slug}`),
    ...tools.map(toolHref),
  ];
  const urls = [...new Set(routes)].map((route) => `<url><loc>${origin}${route}</loc><changefreq>${route.startsWith("/blog/") ? "monthly" : "weekly"}</changefreq><priority>${route === "/" ? "1.0" : route === "/all-tools" ? "0.9" : "0.7"}</priority></url>`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
