import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, extname, resolve, sep } from "node:path";

const root = resolve(process.argv[2] || "dist/client");
const host = process.argv[3] || "127.0.0.1";
const port = Number(process.argv[4] || process.env.PORT || 4173);
const mime = {
  ".css": "text/css; charset=utf-8",
  ".data": "application/octet-stream",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".rsc": "text/x-component; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
  ".zip": "application/zip",
};

function contained(path) {
  const normalizedRoot = root.toLowerCase();
  const normalizedPath = path.toLowerCase();
  return normalizedPath === normalizedRoot || normalizedPath.startsWith(`${normalizedRoot}${sep}`);
}

async function findFile(pathname) {
  const relative = pathname === "/.rsc" ? "index.rsc" : pathname.replace(/^[/\\]+/, "");
  const candidates = relative
    ? extname(relative)
      ? [relative]
      : [`${relative}.html`, `${relative}${sep}index.html`]
    : ["index.html"];
  for (const candidate of candidates) {
    const path = resolve(root, candidate);
    if (!contained(path)) continue;
    try {
      if ((await stat(path)).isFile()) return path;
    } catch {
      // Try the next clean-route candidate.
    }
  }
  return undefined;
}

const server = createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url || "/", `http://${host}:${port}`).pathname);
  const file = await findFile(pathname);
  if (!file) {
    response.statusCode = 404;
    response.end("Not found");
    return;
  }

  response.setHeader("Content-Type", mime[extname(file).toLowerCase()] || "application/octet-stream");
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (/^soffice\.(?:wasm|data)$/.test(basename(file))) {
    response.setHeader("Content-Encoding", "br");
    response.setHeader("Vary", "Accept-Encoding");
  }
  if (/^\/tools\/pdf\/word-to-pdf(?:\.html|\.rsc)?\/?$/.test(pathname)) {
    response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    response.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  }
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  createReadStream(file).pipe(response);
});

server.listen(port, host, () => {
  console.log(`Static export available at http://${host}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
