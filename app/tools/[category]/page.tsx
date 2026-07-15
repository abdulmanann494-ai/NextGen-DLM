import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search, ShieldCheck, UploadCloud } from "lucide-react";
import { notFound } from "next/navigation";
import { CategoryIcon } from "../../components/CategoryIcon";
import { categories, getCategory, getToolsByCategory, toolHref } from "../../data/tools";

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
      <section className="category-hero-panel">
        <div className="category-title-icon"><CategoryIcon name={category.icon} size={47} /></div>
        <div><span className="eyebrow">Private browser tools</span><h1>{category.name}</h1><p>{category.description}</p></div>
        <label className="category-search"><Search /><input aria-label={`Search ${category.name}`} placeholder={`Search ${category.shortName.toLowerCase()} tools…`} /></label>
      </section>
      <div className="category-drop-hint"><UploadCloud /><span>Choose a tool below, then drop your file into its consistent upload workspace.</span></div>
      <section className="hub-tool-grid">
        {categoryTools.map((tool, index) => (
          <Link href={toolHref(tool)} className="hub-tool-card" key={`${tool.category}-${tool.slug}`}>
            <span className="hub-tool-number">{String(index + 1).padStart(2, "0")}</span>
            <span className="hub-tool-art"><CategoryIcon name={category.icon} size={34} /></span>
            <h2>{tool.title}</h2>
            <p>{tool.description}</p>
            <span className="hub-tool-link">Open tool <ArrowRight size={16} /></span>
          </Link>
        ))}
      </section>
      <section className="local-banner"><ShieldCheck /><div><strong>Local-first processing</strong><span>Files are handled in the browser whenever the format supports it, with clear status and no hidden uploads.</span></div></section>
    </div>
  );
}
