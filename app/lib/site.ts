/* Canonical origin for the site.
   A fixed value rather than a value read from request headers: canonical and
   og:url tags need one authoritative origin (otherwise every host that serves the
   site claims its own canonical), and reading headers() would opt every page out
   of static rendering, which the static export needs.
   Override at build time with NEXT_PUBLIC_SITE_URL. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://nextgendlm.site"
).replace(/\/+$/, "");

export const SITE_NAME = "Nextgen DLM";

/** Builds a useful search snippet without inventing ratings or claims. */
export function metaDescription(title: string, summary: string) {
  const normalized = summary.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  const suffix = ` Use ${title} online with clear controls, useful previews, and downloadable results from Nextgen DLM.`;
  const complete = `${normalized}.${suffix}`;
  if (complete.length <= 160) return complete;
  const shortened = complete.slice(0, 157);
  const boundary = shortened.lastIndexOf(" ");
  return `${shortened.slice(0, boundary > 119 ? boundary : 157).replace(/[,:;.!?\s]+$/, "")}...`;
}

/** Absolute URL for a site-relative path. */
export function absoluteUrl(path = "/") {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Renders a JSON-LD block. */
export function jsonLd(data: unknown) {
  return {
    __html: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}
