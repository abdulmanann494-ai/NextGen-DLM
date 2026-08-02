import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AppIcon } from "../../components/AppIcon";
import { absoluteUrl, jsonLd, SITE_NAME } from "../../lib/site";

const PUBLISHED = "2026-02-18";
const UPDATED = "2026-07-27";
const READING_MINUTES = 7;

const ArrowLeft = () => <AppIcon name="arrowLeft" />;
const ArrowRight = () => <AppIcon name="arrowRight" />;
const Check = () => <AppIcon name="check" />;
const FileArchive = () => <AppIcon name="archive" />;
const ShieldCheck = () => <AppIcon name="shield" />;
const X = () => <AppIcon name="close" />;

export const metadata: Metadata = {
  title: "ZIP vs 7z: Which Format Should You Use?",
  description: "Compare ZIP and 7z compatibility, compression, encryption, and everyday use cases.",
  alternates: { canonical: "/blog/zip-vs-7z" },
  openGraph: {
    title: "ZIP vs 7z: Which Format Should You Use?",
    description: "Compare ZIP and 7z compatibility, compression, encryption, and everyday use cases.",
    url: absoluteUrl("/blog/zip-vs-7z"),
    type: "article",
    publishedTime: PUBLISHED,
    modifiedTime: UPDATED,
  },
};

/* Article markup gives search results the headline, dates and publisher. */
const articleGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BlogPosting",
      "@id": `${absoluteUrl("/blog/zip-vs-7z")}#article`,
      headline: "ZIP vs 7z: Which Format Should You Use?",
      description: "Compare ZIP and 7z compatibility, compression, encryption, and everyday use cases.",
      url: absoluteUrl("/blog/zip-vs-7z"),
      datePublished: PUBLISHED,
      dateModified: UPDATED,
      inLanguage: "en",
      wordCount: 620,
      timeRequired: `PT${READING_MINUTES}M`,
      author: { "@type": "Organization", name: `${SITE_NAME} Team`, url: absoluteUrl("/about") },
      publisher: { "@id": absoluteUrl("/#organization") },
      isPartOf: { "@id": absoluteUrl("/#website") },
      mainEntityOfPage: absoluteUrl("/blog/zip-vs-7z"),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl("/") },
        { "@type": "ListItem", position: 2, name: "Blog", item: absoluteUrl("/blog") },
        { "@type": "ListItem", position: 3, name: "ZIP vs 7z", item: absoluteUrl("/blog/zip-vs-7z") },
      ],
    },
  ],
};

const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default function ZipVs7zPage() {
  return <article className="article-page page-shell"><script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(articleGraph)} /><nav className="breadcrumbs"><Link href="/">Home</Link><span>›</span><Link href="/blog">Blog</Link><span>›</span><span>ZIP vs 7z</span></nav><header className="article-header"><span className="eyebrow">File compression</span><h1>ZIP vs 7z: Which Format Should You Use?</h1><p>Choose ZIP when sharing compatibility matters most. Choose 7z when maximum compression and stronger archive options matter more.</p><div className="article-byline"><span className="article-brand-avatar"><Image src="/brand/profile.svg" width={202} height={301} alt="" aria-hidden unoptimized /></span><strong>{SITE_NAME} Team</strong><span>{READING_MINUTES} min read</span><time dateTime={UPDATED}>Updated {dateLabel.format(new Date(UPDATED))}</time></div></header><div className="article-columns"><div className="article-content"><div className="zip-hero-art"><span><FileArchive />ZIP</span><i>VS</i><strong><FileArchive />7Z</strong></div><p>Both formats bundle multiple files into one archive, but they optimize for different priorities. ZIP is built into almost every operating system. 7z usually offers better compression, especially for large collections of similar files.</p><h2 id="what">1. What are ZIP and 7z?</h2><p>ZIP is the universal default for exchanging archives. 7z is an open archive format commonly associated with 7-Zip and advanced compression settings.</p><h2 id="compression">2. Compression ratio</h2><table><thead><tr><th>Priority</th><th>ZIP</th><th>7z</th></tr></thead><tbody><tr><td>Everyday documents</td><td>Good</td><td>Excellent</td></tr><tr><td>Speed</td><td>Usually faster</td><td>Can take longer</td></tr><tr><td>Smallest output</td><td>Acceptable</td><td>Usually better</td></tr></tbody></table><div className="article-note"><Check />7z is often smaller, but the exact saving depends on the files and compression settings.</div><h2 id="compatibility">3. Compatibility</h2><div className="comparison-cards"><div><h3>ZIP compatibility</h3><span><Check />Windows</span><span><Check />macOS</span><span><Check />Linux</span><span><Check />Android and iOS</span><span><Check />Most browsers</span></div><div><h3>7z compatibility</h3><span><X />May need an extra app</span><span><Check />7-Zip and compatible tools</span><span><Check />Strong desktop support</span><span><X />Less convenient for casual recipients</span></div></div><h2 id="features">4. Feature comparison</h2><table><thead><tr><th>Feature</th><th>ZIP</th><th>7z</th></tr></thead><tbody><tr><td>Compatibility</td><td>Excellent</td><td>Good with software</td></tr><tr><td>Compression</td><td>Good</td><td>Excellent</td></tr><tr><td>AES encryption</td><td>Tool-dependent</td><td>Strong support</td></tr><tr><td>Open format</td><td>Widely documented</td><td>Yes</td></tr></tbody></table><h2 id="choice">5. Which should you use?</h2><div className="comparison-cards"><div><h3>Choose ZIP if…</h3><span><Check />You are sharing with anyone</span><span><Check />Built-in opening matters</span><span><Check />Convenience beats maximum compression</span></div><div><h3>Choose 7z if…</h3><span><Check />You want smaller archives</span><span><Check />Recipients can install an archive app</span><span><Check />Advanced compression matters</span></div></div><h2>Conclusion</h2><p>ZIP is the safest sharing default. 7z is the better compression choice for controlled workflows where everyone has compatible software.</p><div className="article-navigation"><Link href="/blog"><ArrowLeft />Back to blog</Link><Link href="/tools/archive/zip-extractor">Open ZIP Extractor<ArrowRight /></Link></div></div><aside className="article-aside"><div><h2>Table of contents</h2><a href="#what">1. What are ZIP and 7z?</a><a href="#compression">2. Compression ratio</a><a href="#compatibility">3. Compatibility</a><a href="#features">4. Features</a><a href="#choice">5. Which should you use?</a></div><div className="green"><ShieldCheck /><h2>Try the archive tool</h2><p>Inspect a ZIP locally in your browser and see its file list before downloading the repacked result.</p><Link href="/tools/archive/zip-extractor">Open tool <ArrowRight /></Link></div></aside></div></article>;
}
