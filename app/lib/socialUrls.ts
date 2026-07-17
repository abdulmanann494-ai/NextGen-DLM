const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

export function getYoutubeId(value: string) {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    let candidate = "";
    if (host === "youtu.be") candidate = url.pathname.split("/").filter(Boolean)[0] ?? "";
    if (["youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
      const parts = url.pathname.split("/").filter(Boolean);
      candidate = url.searchParams.get("v") ?? (["shorts", "embed", "live"].includes(parts[0] ?? "") ? parts[1] : "") ?? "";
    }
    return YOUTUBE_ID.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function requireHttpsUrl(value: unknown, label = "URL") {
  let url: URL;
  try { url = new URL(String(value ?? "").trim()); } catch { throw new Error(`Enter a valid ${label}.`); }
  if (url.protocol !== "https:") throw new Error(`${label} must use HTTPS.`);
  return url;
}

export function normalizeInstagramUrl(value: unknown) {
  const url = requireHttpsUrl(value, "Instagram post or reel URL");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "instagram.com") throw new Error("Use an instagram.com post or reel URL.");
  const parts = url.pathname.split("/").filter(Boolean);
  if (!["p", "reel", "tv"].includes(parts[0] ?? "") || !parts[1]) throw new Error("Use a public Instagram post or reel URL.");
  return `https://www.instagram.com/${parts[0]}/${parts[1]}/`;
}

export function normalizeTikTokUrl(value: unknown) {
  const url = requireHttpsUrl(value, "TikTok video URL");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!["tiktok.com", "m.tiktok.com"].includes(host)) throw new Error("Use a tiktok.com video URL.");
  const match = url.pathname.match(/^\/@[^/]+\/video\/(\d+)/);
  if (!match) throw new Error("Use a full public TikTok video URL.");
  return `https://www.tiktok.com${url.pathname.match(/^\/@[^/]+\/video\/\d+/)![0]}`;
}

export function normalizeXPostUrl(value: unknown) {
  const url = requireHttpsUrl(value, "X post URL");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!["x.com", "twitter.com", "mobile.twitter.com"].includes(host)) throw new Error("Use an x.com or twitter.com post URL.");
  const match = url.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
  if (!match) throw new Error("Use a full public X post URL.");
  return `https://x.com/${match[1]}/status/${match[2]}`;
}

export function normalizeFacebookUrl(value: unknown) {
  const url = requireHttpsUrl(value, "Facebook post URL");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!["facebook.com", "m.facebook.com"].includes(host)) throw new Error("Use a facebook.com post URL.");
  url.hostname = "www.facebook.com";
  url.search = "";
  url.hash = "";
  return url.toString();
}

export function normalizeVimeoUrl(value: unknown) {
  const url = requireHttpsUrl(value, "Vimeo video URL");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!["vimeo.com", "player.vimeo.com"].includes(host)) throw new Error("Use a vimeo.com video URL.");
  const match = url.pathname.match(/(?:\/video)?\/(\d+)/);
  if (!match) throw new Error("Use a full public Vimeo video URL.");
  return `https://vimeo.com/${match[1]}`;
}
