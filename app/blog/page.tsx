import type { Metadata } from "next";
import Link from "next/link";
import { AppIcon } from "../components/AppIcon";
import { absoluteUrl } from "../lib/site";

const ArrowRight = () => <AppIcon name="arrowRight" />;
const Clock3 = () => <AppIcon name="clock-circle-bold-duotone" />;
const FileArchive = () => <AppIcon name="archive" />;
const FileImage = () => <AppIcon name="gallery-wide-bold-duotone" />;
const FileText = () => <AppIcon name="document-text-bold-duotone" />;
const Search = () => <AppIcon name="search" />;
const ShieldCheck = () => <AppIcon name="shield" />;
const Sparkles = () => <AppIcon name="sparkle" />;

export const metadata: Metadata = {
  title: "Blog", description: "Practical guides for file formats, browser tools, compression, and privacy.",
  alternates: { canonical: "/blog" },
  openGraph: { url: absoluteUrl("/blog"), type: "website" },
};

const guides = [
  { title: "Reduce image size without losing the useful detail", text: "A practical workflow for choosing dimensions, format, and export quality.", href: "/tools/image/compress-image", label: "Image guide", icon: FileImage },
  { title: "Merge and organize PDFs directly in your browser", text: "Combine files in order and download one clean result.", href: "/tools/pdf/merge-pdf", label: "PDF guide", icon: FileText },
  { title: "Why local file processing is better for private work", text: "Understand which operations stay in the tab and which use an API.", href: "/privacy", label: "Privacy", icon: ShieldCheck },
];

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q?.trim() ?? "";
  const normalized = query.toLowerCase();
  const featuredMatches = !normalized || "zip vs 7z file compression compatibility sharing".includes(normalized);
  const filteredGuides = normalized ? guides.filter((guide) => `${guide.title} ${guide.text} ${guide.label}`.toLowerCase().includes(normalized)) : guides;
  const hasResults = featuredMatches || filteredGuides.length > 0;
  return <div className="blog-page page-shell"><section className="blog-hero"><div><span className="eyebrow">Our blog</span><h1>Smart guides. Better file tools. Total clarity.</h1><p>Practical articles and direct tool workflows to help you get useful results without the usual file-tool confusion.</p><form className="hero-search" action="/blog"><Search /><input name="q" defaultValue={query} aria-label="Search articles" placeholder="Search articles…" /><button type="submit" aria-label="Search"><Search /></button></form></div><div className="blog-art"><div><span><FileArchive /></span><FileText /><i><FileImage /></i></div></div></section><section className="blog-layout"><div><h2>{query ? `Results for “${query}”` : "Latest article"}</h2>{featuredMatches ? <article className="featured-article"><div className="article-art"><FileArchive /><span>ZIP</span><i>VS</i><strong>7Z</strong></div><div><span className="eyebrow">File compression</span><h2>ZIP vs 7z: Which Format Should You Use?</h2><p>A clear comparison of compatibility, compression, and the best format for everyday sharing.</p><div className="article-meta"><span><Clock3 />7 min read</span><time dateTime="2026-07-27">Updated 27 July 2026</time></div><Link href="/blog/zip-vs-7z">Read article <ArrowRight /></Link></div></article> : null}{filteredGuides.length ? <><h2>Practical tool guides</h2><div className="guide-list">{filteredGuides.map(({ title, text, href, label, icon: Icon }) => <article key={title}><span><Icon /></span><div><small>{label}</small><h3>{title}</h3><p>{text}</p><Link href={href}>Open guide <ArrowRight /></Link></div></article>)}</div></> : null}{!hasResults ? <div className="empty-search blog-empty-search"><Search /><h3>No matching guides</h3><p>Try image, PDF, compression, privacy, or ZIP.</p><Link href="/blog">Clear search</Link></div> : null}</div><aside><div className="blog-aside-card"><Sparkles /><h3>Topics we cover</h3><ul><li>File format choices</li><li>Compression and quality</li><li>Private browser workflows</li><li>Clear tool instructions</li></ul></div><div className="blog-aside-card green"><ShieldCheck /><h3>Private by design</h3><p>Every article links to a real page in this site—no placeholder or broken article links.</p></div></aside></section></div>;
}
