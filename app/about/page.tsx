import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Code2, Gauge, LockKeyhole, ShieldCheck, Sparkles, UserRoundCheck } from "lucide-react";
import { categories } from "../data/tools";
import { CategoryIcon } from "../components/CategoryIcon";

export const metadata: Metadata = { title: "About", description: "Why Nextgen Dlm builds clear, private browser-first file tools." };

export default function AboutPage() {
  return (
    <div className="content-page page-shell">
      <section className="content-hero"><div><span className="eyebrow">About us</span><h1>Powerful file tools.<br />Zero unnecessary storage.</h1><p>Nextgen Dlm was created around a simple belief: useful tools should be fast, clear, and respectful of your files.</p><div className="content-hero-points"><span><ShieldCheck /><strong>Private by design</strong><small>Local workflows where supported.</small></span><span><UserRoundCheck /><strong>No account required</strong><small>Open a tool and get to work.</small></span></div></div><div className="content-art"><ShieldCheck /><span className="orbit one"><LockKeyhole /></span><span className="orbit two"><Code2 /></span><span className="orbit three"><Sparkles /></span></div></section>
      <section className="mission-banner"><span className="mission-icon"><Gauge /></span><div><span className="eyebrow">Our mission</span><h2>Useful workflows that never hide the next step.</h2><p>Every tool follows the same rhythm: input, settings, action, progress, result.</p></div></section>
      <section className="feature-section"><span className="eyebrow centered">Why we’re different</span><h2>Privacy by design. Consistency by system.</h2><div className="feature-grid"><article><Code2 /><h3>Browser-first</h3><p>Compatible file processing happens in the active browser tab.</p></article><article><ShieldCheck /><h3>Honest status</h3><p>Unsupported formats show a clear message instead of a fake download.</p></article><article><LockKeyhole /><h3>No file storage</h3><p>The application does not create a server-side file library.</p></article><article><Gauge /><h3>Fast and focused</h3><p>Shared controls eliminate confusing button placement.</p></article></div></section>
      <section className="offer-section"><span className="eyebrow centered">What we offer</span><h2>All the tools you need, in one connected site.</h2><div className="offer-icons">{categories.map((category) => <Link href={`/tools/${category.slug}`} key={category.slug} style={{ color: category.color }}><span><CategoryIcon name={category.icon} /></span><strong>{category.shortName}</strong></Link>)}</div><Link className="outline-cta" href="/all-tools">Explore all tools <ArrowRight /></Link></section>
    </div>
  );
}
