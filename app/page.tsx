import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CloudOff,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Gauge,
  Globe2,
  LockKeyhole,
  Search,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  WifiOff,
} from "lucide-react";
import { CategoryIcon } from "./components/CategoryIcon";
import { categories, distinctToolCount, getToolsByCategory } from "./data/tools";

export const metadata: Metadata = {
  title: "Private Browser File Tools",
  description: "Powerful file tools in one place. Work with images, PDFs, video, audio, documents, and text in your browser.",
};

const trustPoints = [
  { icon: Gauge, title: "Fast", text: "Instant browser workflows" },
  { icon: CloudOff, title: "No storage", text: "Files are not retained" },
  { icon: ShieldCheck, title: "Private", text: "Designed for local processing" },
  { icon: WifiOff, title: "Offline-ready", text: "Many tools work after loading" },
];

export default function Home() {
  return (
    <>
      <section className="home-hero page-shell">
        <div className="hero-copy">
          <span className="eyebrow"><ShieldCheck size={15} /> 100% private by design</span>
          <h1>Powerful File Tools.<br /><em>All In</em> One Place.</h1>
          <p>Work with your files directly in your browser. No confusing workflows, no sign-up, and no unnecessary storage.</p>
          <form className="hero-search" action="/all-tools">
            <Search size={20} aria-hidden="true" />
            <input name="q" aria-label="Search tools" placeholder="Search tools (e.g., PDF, image, CSV…)" />
            <button type="submit" aria-label="Search"><Search size={20} /></button>
          </form>
          <div className="hero-mini-features">
            <span><Check /> Client-side processing</span>
            <span><Check /> Clear result downloads</span>
            <span><Check /> Secure by default</span>
          </div>
        </div>
        <div className="hero-art" aria-label="Files protected in your browser">
          <div className="browser-art">
            <span className="browser-dots"><i /><i /><i /></span>
            <div className="art-file art-image"><FileImage /></div>
            <div className="art-file art-pdf"><FileText /></div>
            <div className="art-file art-sheet"><FileSpreadsheet /></div>
            <div className="art-file art-zip"><FolderArchive /></div>
            <div className="art-shield"><LockKeyhole /></div>
          </div>
          <Sparkles className="sparkle-one" />
          <Globe2 className="sparkle-two" />
        </div>
      </section>

      <section className="trust-strip page-shell" aria-label="Product benefits">
        <div><strong>{distinctToolCount}+</strong><span>Useful tools</span></div>
        {trustPoints.map(({ icon: Icon, title, text }) => (
          <div key={title}><Icon /><strong>{title}</strong><span>{text}</span></div>
        ))}
      </section>

      <section className="category-section page-shell">
        <span className="eyebrow centered">All tools</span>
        <h2>Everything you need</h2>
        <p className="section-lede">Explore a complete collection of focused file and utility tools.</p>
        <div className="category-grid">
          {categories.map((category) => {
            const count = getToolsByCategory(category.slug).length;
            return (
              <Link className="category-card" href={`/tools/${category.slug}`} key={category.slug} style={{ "--card-accent": category.color, "--card-soft": category.softColor } as React.CSSProperties}>
                <span className="category-card-icon"><CategoryIcon name={category.icon} size={30} /></span>
                <h3>{category.name}</h3>
                <p>{category.description}</p>
                <span className="category-card-link">{count} tools <ChevronRight size={15} /></span>
              </Link>
            );
          })}
        </div>
        <Link className="outline-cta" href="/all-tools">View all {distinctToolCount}+ tools <ArrowRight size={17} /></Link>
      </section>

      <section className="process-section page-shell">
        <div className="process-card">
          <span className="process-number">1</span><UploadCloud /><div><h3>Choose a tool</h3><p>Open the focused workspace for your task.</p></div>
        </div>
        <div className="process-card">
          <span className="process-number">2</span><FileImage /><div><h3>Add your content</h3><p>Drop a file or enter text in a consistent input area.</p></div>
        </div>
        <div className="process-card">
          <span className="process-number">3</span><Gauge /><div><h3>Get the result</h3><p>Preview, copy, or download the finished output.</p></div>
        </div>
      </section>

      <section className="privacy-banner page-shell">
        <div className="privacy-art"><ShieldCheck /></div>
        <div><span className="eyebrow">Your privacy is our promise</span><h2>Your files. Your data. Your control.</h2><p>File tools are designed to run in your browser whenever the format allows it. We do not keep uploaded files.</p></div>
        <Link className="primary-cta" href="/privacy">Learn about privacy <ArrowRight size={17} /></Link>
      </section>
    </>
  );
}
