import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPostBySlug, seedPosts } from "../../lib/adminDb";
import { absoluteUrl, jsonLd, SITE_NAME } from "../../lib/site";

export function generateStaticParams() {
  // Published seed content keeps the static Hostinger export useful. A
  // Cloudflare build can replace this list with D1-backed rendering.
  return seedPosts.filter((post) => post.status === "published").map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post || post.status !== "published") return { title: "Article not found", robots: { index: false, follow: false } };
  return { title: post.title, description: post.excerpt, alternates: { canonical: absoluteUrl(`/blog/${post.slug}`) }, openGraph: { type: "article", title: post.title, description: post.excerpt, url: absoluteUrl(`/blog/${post.slug}`) } };
}

export default async function CmsBlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post || post.status !== "published") notFound();
  const articleGraph = { "@context": "https://schema.org", "@type": "Article", headline: post.title, description: post.excerpt, datePublished: post.published_at ?? post.created_at, dateModified: post.updated_at, author: { "@type": "Person", name: post.author }, publisher: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") }, mainEntityOfPage: absoluteUrl(`/blog/${post.slug}`) };
  return <article className="cms-public-article"><script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(articleGraph)} /><div className="cms-public-article-inner"><span className="cms-public-kicker">Nextgen DLM · Practical guide</span><h1>{post.title}</h1><p className="cms-public-excerpt">{post.excerpt}</p><div className="cms-public-meta">By {post.author} · {post.reading_time_minutes} min read</div><hr /><div className="cms-public-body">{post.body.split(/\n\n+/).map((paragraph) => paragraph.startsWith("## ") ? <h2 key={paragraph}>{paragraph.replace(/^## /, "")}</h2> : <p key={paragraph}>{paragraph}</p>)}</div></div></article>;
}
