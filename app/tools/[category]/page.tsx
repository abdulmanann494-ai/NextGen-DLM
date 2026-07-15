import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppIcon } from "../../components/AppIcon";
import { CategoryIcon } from "../../components/CategoryIcon";
import { MotionCard, Reveal } from "../../components/MotionSystem";
import { categories, getCategory, getToolIcon, getToolsByCategory, toolHref } from "../../data/tools";

export function generateStaticParams() {
  return categories.map((category) => ({ category: category.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) return {};
  return { title: category.name, description: category.description };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) notFound();
  const categoryTools = getToolsByCategory(slug);

  return (
    <div className="category-page page-shell" style={{ "--category-accent": category.color, "--category-soft": category.softColor } as React.CSSProperties}>
      <Reveal><section className="category-hero-panel">
        <div className="category-title-icon"><CategoryIcon name={category.icon} size={47} /></div>
        <div><span className="eyebrow">Private browser tools</span><h1>{category.name}</h1><p>{category.description}</p></div>
        <label className="category-search"><AppIcon name="search" /><input aria-label={`Search ${category.name}`} placeholder={`Search ${category.shortName.toLowerCase()} tools…`} /></label>
      </section></Reveal>
      <div className="category-drop-hint"><AppIcon name="upload" /><span>Choose a tool below, then drop your file into its consistent workspace.</span></div>
      <section className="hub-tool-grid">
        {categoryTools.map((tool, index) => (
          <MotionCard className="tool-card-motion" key={`${tool.category}-${tool.slug}`} delay={Math.min(index * 0.025, 0.25)}>
            <Link href={toolHref(tool)} className="hub-tool-card">
              <span className="hub-tool-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="hub-tool-art"><AppIcon name={getToolIcon(tool)} size={34} /></span>
              <h2>{tool.title}</h2>
              <p>{tool.description}</p>
              <span className="hub-tool-link">Open tool <AppIcon name="arrowRight" size={16} /></span>
            </Link>
          </MotionCard>
        ))}
      </section>
      <Reveal><section className="local-banner"><AppIcon name="shield" /><div><strong>Local-first processing</strong><span>Files are handled in the browser whenever the format supports it, with clear status and no hidden uploads.</span></div></section></Reveal>
    </div>
  );
}
