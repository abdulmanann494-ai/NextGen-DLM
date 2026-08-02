import type { D1Database, R2Bucket } from "@cloudflare/workers-types";

export type AdminBindings = { db?: D1Database; media?: R2Bucket };

export async function getAdminBindings(): Promise<AdminBindings> {
  try {
    const runtime = await import("cloudflare:workers") as unknown as { env?: Record<string, unknown> };
    const bindings = runtime.env ?? {};
    return {
      db: bindings.DB as D1Database | undefined,
      media: bindings.MEDIA as R2Bucket | undefined,
    };
  } catch {
    // Static Hostinger builds and local browser previews do not have Workers
    // bindings. The admin UI remains usable with its safe read-only seed data.
    return {};
  }
}

export type AdminPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  status: "draft" | "scheduled" | "published" | "archived";
  author: string;
  reading_time_minutes: number;
  publish_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export const seedPosts: AdminPost[] = [
  {
    id: "zip-vs-7z",
    slug: "zip-vs-7z",
    title: "ZIP vs 7z: which archive should you use?",
    excerpt: "A clear comparison of compatibility, compression, and practical everyday use.",
    body: "A practical guide to choosing the right archive format.",
    status: "published",
    author: "Hanan",
    reading_time_minutes: 6,
    publish_at: "2026-07-29T09:00:00.000Z",
    published_at: "2026-07-29T09:00:00.000Z",
    created_at: "2026-07-29T08:12:00.000Z",
    updated_at: "2026-08-03T09:42:00.000Z",
  },
  {
    id: "calmer-pdf-workflow",
    slug: "calmer-pdf-workflow",
    title: "How to build a calmer PDF workflow",
    excerpt: "Clear steps, honest privacy notes, and useful defaults for everyday documents.",
    body: "A useful PDF workflow should feel predictable from the first upload to the final download.",
    status: "draft",
    author: "Hanan",
    reading_time_minutes: 5,
    publish_at: null,
    published_at: null,
    created_at: "2026-08-01T11:21:00.000Z",
    updated_at: "2026-08-03T09:18:00.000Z",
  },
];

export async function listPosts(): Promise<AdminPost[]> {
  const { db } = await getAdminBindings();
  if (!db) return seedPosts;
  try {
    const result = await db.prepare("SELECT id, slug, title, excerpt, body, status, author, reading_time_minutes, publish_at, published_at, created_at, updated_at FROM posts ORDER BY updated_at DESC").all<AdminPost>();
    return result.results?.length ? result.results : seedPosts;
  } catch {
    return seedPosts;
  }
}

export async function getPostBySlug(slug: string): Promise<AdminPost | null> {
  const { db } = await getAdminBindings();
  if (!db) return seedPosts.find((post) => post.slug === slug) ?? null;
  try {
    const result = await db.prepare("SELECT id, slug, title, excerpt, body, status, author, reading_time_minutes, publish_at, published_at, created_at, updated_at FROM posts WHERE slug = ?1 LIMIT 1").bind(slug).first<AdminPost>();
    return result ?? seedPosts.find((post) => post.slug === slug) ?? null;
  } catch {
    return seedPosts.find((post) => post.slug === slug) ?? null;
  }
}

export async function createPost(input: Partial<AdminPost>): Promise<AdminPost> {
  const now = new Date().toISOString();
  const post: AdminPost = {
    id: input.id ?? crypto.randomUUID(),
    slug: input.slug ?? `draft-${Date.now()}`,
    title: input.title ?? "Untitled post",
    excerpt: input.excerpt ?? "",
    body: input.body ?? "",
    status: input.status ?? "draft",
    author: input.author ?? "Hanan",
    reading_time_minutes: input.reading_time_minutes ?? 1,
    publish_at: input.publish_at ?? null,
    published_at: input.published_at ?? null,
    created_at: now,
    updated_at: now,
  };
  const { db } = await getAdminBindings();
  if (db) {
    try {
      await db.prepare("INSERT INTO posts (id, slug, title, excerpt, body, status, author, reading_time_minutes, publish_at, published_at, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)").bind(post.id, post.slug, post.title, post.excerpt, post.body, post.status, post.author, post.reading_time_minutes, post.publish_at, post.published_at, post.created_at, post.updated_at).run();
    } catch {
      // Return the validated record so a network interruption does not erase a
      // user's draft in the editor. The next save can retry the write.
    }
  }
  return post;
}

export function accessIdentity(request: Request): { subject: string; email: string } | null {
  const headers = request.headers;
  const email = headers.get("cf-access-authenticated-user-email") ?? headers.get("x-auth-request-email");
  const subject = headers.get("cf-access-authenticated-user-id") ?? email ?? "local-owner";
  if (email || subject !== "local-owner") return { subject, email: email ?? subject };
  // Cloudflare Access is the production perimeter. Local development is kept
  // open so the owner can design and verify the dashboard before deployment.
  return process.env.NODE_ENV === "production" ? null : { subject, email: "local-owner@localhost" };
}

export function unauthorizedResponse() {
  return Response.json({ ok: false, error: "Cloudflare Access identity required" }, { status: 401 });
}

export async function writeAudit(action: string, resourceType: string, resourceId: string | null, detail: Record<string, unknown>, request: Request) {
  const { db } = await getAdminBindings();
  if (!db) return;
  const identity = accessIdentity(request);
  if (!identity) return;
  try {
    await db.prepare("INSERT INTO admin_audit_log (id, action, resource_type, resource_id, detail_json, access_subject) VALUES (?1, ?2, ?3, ?4, ?5, ?6)").bind(crypto.randomUUID(), action, resourceType, resourceId, JSON.stringify(detail), identity.subject).run();
  } catch {
    // Auditing must never make a content save fail.
  }
}
