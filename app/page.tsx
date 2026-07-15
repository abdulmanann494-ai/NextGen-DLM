/* The Vinext local worker cannot satisfy Next's image optimizer without an ASSETS binding. */
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { AppIcon } from "./components/AppIcon";
import { CategoryIcon } from "./components/CategoryIcon";
import { MotionCard, Reveal } from "./components/MotionSystem";
import { categories, getToolsByCategory, toolRouteCount } from "./data/tools";

export const metadata: Metadata = {
  title: "Useful Private Browser Tools",
  description: "More than 130 useful tools for images, PDFs, video, audio, documents, social posts, code, text, and everyday calculations.",
};

const trustPoints = [
  { icon: "magic", title: "Fast", text: "Instant focused workflows" },
  { icon: "cloud-minus-bold-duotone", title: "No storage", text: "Files are not retained" },
  { icon: "shield", title: "Private", text: "Local processing where possible" },
  { icon: "global", title: "Useful", text: "Everyday tools for anyone" },
];

export default function Home() {
  return (
    <>
      <Reveal className="home-hero page-shell">
        <div className="hero-copy">
          <span className="eyebrow"><AppIcon name="shield" size={16} /> Private by design</span>
          <h1>Useful Tools.<br /><em>Every Task,</em> One Place.</h1>
          <p>Transform files, format content, make calculations, and create better social posts with clear browser-first workflows.</p>
          <form className="hero-search" action="/all-tools">
            <AppIcon name="search" size={21} />
            <input name="q" aria-label="Search tools" placeholder="Search 130+ tools…" />
            <button type="submit" aria-label="Search"><AppIcon name="search" size={20} /></button>
          </form>
          <div className="hero-mini-features">
            <span><AppIcon name="check" size={17} /> Real processing</span>
            <span><AppIcon name="check" size={17} /> Clear result downloads</span>
            <span><AppIcon name="check" size={17} /> No account required</span>
          </div>
        </div>
        <div className="hero-art hero-art-cutout">
          <img src="/hero-tools-transparent.png" width={1254} height={1254} loading="eager" fetchPriority="high" alt="Connected image, document, video, audio, developer, and calculator tools" />
          <div className="hero-art-badge"><AppIcon name="shield" size={22} /><span><strong>{toolRouteCount} useful tools</strong><small>One consistent workspace</small></span></div>
        </div>
      </Reveal>

      <Reveal className="trust-strip page-shell">
        <div><strong>{toolRouteCount}+</strong><span>Useful tools</span></div>
        {trustPoints.map(({ icon, title, text }) => (
          <div key={title}><AppIcon name={icon} size={25} /><strong>{title}</strong><span>{text}</span></div>
        ))}
      </Reveal>

      <Reveal className="category-section page-shell">
        <span className="eyebrow centered">Complete toolkit</span>
        <h2>Everything useful, neatly organized</h2>
        <p className="section-lede">Browse focused tools with proper icons, predictable controls, and downloadable results.</p>
        <div className="category-grid">
          {categories.map((category, index) => {
            const count = getToolsByCategory(category.slug).length;
            return (
              <MotionCard className="category-card-motion" delay={Math.min(index * 0.035, 0.25)} key={category.slug}>
                <Link className="category-card" href={`/tools/${category.slug}`} style={{ "--card-accent": category.color, "--card-soft": category.softColor } as React.CSSProperties}>
                  <span className="category-card-icon"><CategoryIcon name={category.icon} size={32} /></span>
                  <h3>{category.name}</h3>
                  <p>{category.description}</p>
                  <span className="category-card-link">{count} tools <AppIcon name="arrowRight" size={16} /></span>
                </Link>
              </MotionCard>
            );
          })}
        </div>
        <Link className="outline-cta" href="/all-tools">Explore all {toolRouteCount} tools <AppIcon name="arrowRight" size={18} /></Link>
      </Reveal>

      <Reveal className="process-section page-shell">
        <div className="process-card"><span className="process-number">1</span><AppIcon name="magnifer-bold-duotone" size={30} /><div><h3>Find your tool</h3><p>Search or browse a category in seconds.</p></div></div>
        <div className="process-card"><span className="process-number">2</span><AppIcon name="upload" size={30} /><div><h3>Add your content</h3><p>Choose a file or enter details in a clear workspace.</p></div></div>
        <div className="process-card"><span className="process-number">3</span><AppIcon name="download" size={30} /><div><h3>Use the result</h3><p>Preview, copy, or download the finished output.</p></div></div>
      </Reveal>

      <Reveal className="privacy-banner page-shell">
        <div className="privacy-art"><AppIcon name="shield" size={62} /></div>
        <div><span className="eyebrow">Privacy is part of the product</span><h2>Your files. Your data. Your control.</h2><p>File tools run in your browser whenever the format allows it. Uploaded content is not kept by the site.</p></div>
        <Link className="primary-cta" href="/privacy">Learn about privacy <AppIcon name="arrowRight" size={18} /></Link>
      </Reveal>
    </>
  );
}
