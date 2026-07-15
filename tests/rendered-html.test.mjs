import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import test from "node:test";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
const { default: worker } = await import(workerUrl.href);

const env = {
  ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
};
const ctx = { waitUntil() {}, passThroughOnException() {} };

function request(path, init = {}) {
  return worker.fetch(new Request(`http://localhost${path}`, init), env, ctx);
}

test("renders the completed branded homepage", async () => {
  const response = await request("/", { headers: { accept: "text/html" } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /Nextgen Dlm/);
  assert.match(html, /Useful Tools/);
  assert.match(html, /Everything useful, neatly organized/);
  assert.match(html, /145<!-- --> useful tools/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Starter Project/);
});

test("serves every category and configured tool route", async () => {
  const catalogResponse = await request("/api/catalog");
  assert.equal(catalogResponse.status, 200);
  const catalog = await catalogResponse.json();
  assert.equal(catalog.ok, true);
  assert.equal(catalog.categoryCount, 10);
  assert.equal(catalog.distinctToolCount, 144);
  assert.equal(catalog.tools.length, 145);
  assert.ok(catalog.tools.length >= 108, "catalog must add at least 40 routes to the prior 68-tool baseline");
  for (const slug of ["image-upscaler", "flatten-pdf", "ringtone-maker", "jwt-decoder", "loan-calculator", "viral-hook-generator", "zip-creator", "youtube-video-preview", "youtube-timestamp-link", "instagram-embed-generator", "tiktok-embed-generator", "x-post-embed-generator", "facebook-post-embed-generator"]) {
    assert.ok(catalog.tools.some((tool) => tool.slug === slug), `${slug} is missing from the catalog`);
  }

  const staticRoutes = ["/", "/all-tools", "/about", "/privacy", "/contact", "/faq", "/blog", "/blog/zip-vs-7z"];
  const routes = [...staticRoutes, ...catalog.categories.map((category) => category.route), ...catalog.tools.map((tool) => tool.route)];
  for (const route of new Set(routes)) {
    const response = await request(route, { headers: { accept: "text/html" } });
    assert.equal(response.status, 200, `${route} returned ${response.status}`);
  }
});

test("text processing API returns a real transformed result", async () => {
  const response = await request("/api/process", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ operation: "json-format", values: { input: '{"private":true,"tools":67}' } }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.match(payload.text, /"private": true/);
  assert.ok(payload.details.includes("Valid JSON"));
});

test("new document, developer, calculator, and social operations return real results", async () => {
  const cases = [
    {
      operation: "csv-to-json",
      values: { input: "Name,Score\nAlex,95\nSam,82" },
      pattern: /"Name": "Alex"/,
    },
    {
      operation: "sha256",
      values: { input: "abc" },
      pattern: /^ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad$/,
    },
    {
      operation: "loan",
      values: { principal: 100000, rate: 6, years: 30 },
      pattern: /599\.55 per month/,
    },
    {
      operation: "hashtag-generator",
      values: { topic: "browser productivity tools", count: 8 },
      pattern: /#browserproductivitytools/,
    },
  ];

  for (const item of cases) {
    const response = await request("/api/process", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(item),
    });
    assert.equal(response.status, 200, `${item.operation} returned ${response.status}`);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.match(payload.text, item.pattern);
  }
});

test("public media and social link backends validate and create usable results", async () => {
  const cases = [
    { operation: "youtube-timestamp-link", values: { url: "https://www.youtube.com/shorts/dQw4w9WgXcQ", minutes: 1, seconds: 30 }, pattern: /youtu\.be\/dQw4w9WgXcQ\?t=90/ },
    { operation: "instagram-link-clean", values: { url: "https://www.instagram.com/reel/Example123/?igsh=tracking" }, pattern: /^https:\/\/www\.instagram\.com\/reel\/Example123\/$/ },
    { operation: "instagram-embed", values: { url: "https://www.instagram.com/p/Example123/" }, pattern: /instagram-media/ },
    { operation: "tiktok-embed", values: { url: "https://www.tiktok.com/@tiktok/video/7106594312292453675" }, pattern: /data-video-id="7106594312292453675"/ },
    { operation: "x-embed", values: { url: "https://twitter.com/X/status/1796224003395506513?s=20" }, pattern: /platform\.twitter\.com\/widgets\.js/ },
    { operation: "facebook-embed", values: { url: "https://www.facebook.com/Meta/posts/10100000000000000" }, pattern: /facebook\.com\/plugins\/post\.php/ },
    { operation: "social-share-link", values: { url: "https://example.com/useful-tool", message: "Useful tool", platform: "linkedin" }, pattern: /linkedin\.com\/sharing\/share-offsite/ },
  ];
  for (const item of cases) {
    const response = await request("/api/process", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(item) });
    assert.equal(response.status, 200, `${item.operation} returned ${response.status}`);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.match(payload.text, item.pattern);
  }

  const invalidPreview = await request("/api/youtube-preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: "https://example.com/not-youtube" }) });
  assert.equal(invalidPreview.status, 400);
  const invalidThumbnail = await request("/api/youtube-thumbnail?id=not-valid");
  assert.equal(invalidThumbnail.status, 400);
});

test("uses bundled Iconify icons, Inter Tight, Motion, and original artwork", async () => {
  const [packageJson, iconData, appIcon, categoryBrowser, layout, artwork] = await Promise.all([
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../app/data/iconify-icons.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AppIcon.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/CategoryPageClient.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    stat(new URL("../public/tool-universe.png", import.meta.url)),
  ]);
  assert.match(packageJson, /"@iconify\/react"/);
  assert.match(packageJson, /"motion"/);
  assert.doesNotMatch(packageJson, /lucide-react/);
  assert.match(iconData, /solarIcons/);
  assert.match(iconData, /smartphone-2-bold-duotone/);
  assert.match(appIcon, /upload-square-bold-duotone/);
  assert.match(appIcon, /download-square-bold-duotone/);
  assert.doesNotMatch(appIcon, /upload-minimalistic-bold-duotone|download-minimalistic-bold-duotone/);
  assert.match(appIcon, /data-icon-name/);
  assert.match(categoryBrowser, /onChange=.*setQuery/);
  assert.match(layout, /inter-tight/);
  assert.ok(artwork.size > 100_000, "generated visual artwork is unexpectedly small or missing");
});

test("blog search submits a real query and renders a useful empty result", async () => {
  const response = await request("/blog?q=definitely-no-such-guide", { headers: { accept: "text/html" } });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /No matching guides/);
  assert.match(html, /Clear search/);
});

test("every native button is connected to an action or explicitly disabled", async () => {
  const appRoot = new URL("../app/", import.meta.url);
  const files = (await readdir(appRoot, { recursive: true })).filter((name) => name.endsWith(".tsx"));
  const disconnected = [];
  for (const name of files) {
    const source = await readFile(new URL(name.replaceAll("\\", "/"), appRoot), "utf8");
    for (const match of source.matchAll(/<button\b[^>]*>/gs)) {
      if (!/onClick=|type="submit"|disabled/.test(match[0])) disconnected.push(`${name}: ${match[0].replace(/\s+/g, " ")}`);
    }
  }
  assert.deepEqual(disconnected, []);
});

test("contact API validates input and returns a reference", async () => {
  const response = await request("/api/contact", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Site Tester", email: "tester@example.com", subject: "support", message: "Testing the completed contact workflow." }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.match(payload.reference, /^NG-/);
});

test("all rendered internal links resolve without a broken page", async () => {
  const catalog = await (await request("/api/catalog")).json();
  const sourceRoutes = ["/", "/all-tools", "/about", "/privacy", "/contact", "/faq", "/blog", "/blog/zip-vs-7z", ...catalog.categories.map((category) => category.route), ...catalog.tools.map((tool) => tool.route)];
  const links = new Set();
  for (const route of new Set(sourceRoutes)) {
    const html = await (await request(route, { headers: { accept: "text/html" } })).text();
    for (const match of html.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)) {
      const href = match[1];
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || /^https?:\/\//i.test(href)) continue;
      links.add(href.split("#")[0].split("?")[0] || "/");
    }
  }
  for (const href of links) {
    const response = await request(href, { headers: { accept: "text/html" } });
    assert.ok(response.status < 400, `${href} returned ${response.status}`);
  }
});

test("publishes a complete XML sitemap and robots file", async () => {
  const sitemap = await request("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get("content-type") ?? "", /application\/xml/);
  const xml = await sitemap.text();
  assert.match(xml, /<urlset/);
  assert.equal((xml.match(/<url>/g) ?? []).length, 163);
  assert.match(xml, /\/tools\/image\/compress-image<\/loc>/);
  assert.match(xml, /\/tools\/social\/viral-hook-generator<\/loc>/);
  assert.match(xml, /\/tools\/video\/youtube-video-preview<\/loc>/);
  assert.match(xml, /\/tools\/social\/instagram-embed-generator<\/loc>/);
  assert.match(xml, /\/tools\/calculators\/loan-calculator<\/loc>/);
  assert.match(xml, /\/blog\/zip-vs-7z<\/loc>/);

  const robots = await request("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Sitemap: http:\/\/localhost\/sitemap\.xml/);
});
