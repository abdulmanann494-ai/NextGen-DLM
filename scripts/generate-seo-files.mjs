/* Writes public/robots.txt and public/sitemap.xml at build time.
   These were request-handled routes, which a static export cannot produce — and a
   static host has no runtime to generate them. Emitting real files means they work
   identically on Workers, on Hostinger, or from any plain file server. */
import fs from "node:fs";
import path from "node:path";

const { categories, tools, toolHref } = await import("../app/data/tools.ts");
const { SITE_URL } = await import("../app/lib/site.ts");

const staticRoutes = [
  "/",
  "/all-tools",
  "/about",
  "/privacy",
  "/contact",
  "/faq",
  "/blog",
  "/blog/zip-vs-7z",
];

const routes = [
  ...staticRoutes,
  ...categories.map((category) => `/tools/${category.slug}`),
  ...tools.map(toolHref),
];

const priority = (route) => (route === "/" ? "1.0" : route === "/all-tools" ? "0.9" : "0.7");
const changefreq = (route) => (route.startsWith("/blog/") ? "monthly" : "weekly");

const urls = [...new Set(routes)]
  .map(
    (route) =>
      `<url><loc>${SITE_URL}${route}</loc><changefreq>${changefreq(route)}</changefreq><priority>${priority(route)}</priority></url>`,
  )
  .join("");

const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
const robots = `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${SITE_URL}/sitemap.xml\n`;

fs.mkdirSync("public", { recursive: true });
fs.writeFileSync(path.join("public", "sitemap.xml"), sitemap);
fs.writeFileSync(path.join("public", "robots.txt"), robots);

console.log(`Wrote public/sitemap.xml (${[...new Set(routes)].length} urls) and public/robots.txt for ${SITE_URL}`);
