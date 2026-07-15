"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { getCategory, getToolIcon, getToolsByCategory, toolHref } from "../data/tools";
import { AppIcon } from "./AppIcon";
import { CategoryIcon } from "./CategoryIcon";
import { MotionCard, Reveal } from "./MotionSystem";

export function CategoryPageClient({ slug }: { slug: string }) {
  const category = getCategory(slug)!;
  const categoryTools = getToolsByCategory(slug);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized ? categoryTools.filter((tool) => `${tool.title} ${tool.description}`.toLowerCase().includes(normalized)) : categoryTools;
  }, [categoryTools, query]);

  return (
    <div className="category-page page-shell" style={{ "--category-accent": category.color, "--category-soft": category.softColor } as React.CSSProperties}>
      <Reveal><section className="category-hero-panel">
        <div className="category-title-icon"><CategoryIcon name={category.icon} size={47} /></div>
        <div><span className="eyebrow">Private browser tools</span><h1>{category.name}</h1><p>{category.description}</p></div>
        <label className="category-search"><AppIcon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={`Search ${category.name}`} placeholder={`Search ${category.shortName.toLowerCase()} tools…`} />{query ? <button type="button" onClick={() => setQuery("")} aria-label="Clear category search"><AppIcon name="close" size={18} /></button> : null}</label>
      </section></Reveal>
      <div className="category-drop-hint"><AppIcon name="upload" /><span>Choose a tool below, then drop your file into its consistent workspace.</span></div>
      {filtered.length ? <section className="hub-tool-grid" aria-live="polite">
        {filtered.map((tool, index) => (
          <MotionCard className="tool-card-motion" key={`${tool.category}-${tool.slug}`} delay={Math.min(index * 0.025, 0.25)}>
            <Link href={toolHref(tool)} className="hub-tool-card">
              <span className="hub-tool-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="hub-tool-art"><AppIcon name={getToolIcon(tool)} size={34} /></span>
              <h2>{tool.title}</h2><p>{tool.description}</p>
              <span className="hub-tool-link">Open tool <AppIcon name="arrowRight" size={16} /></span>
            </Link>
          </MotionCard>
        ))}
      </section> : <section className="empty-search category-empty-search" aria-live="polite"><AppIcon name="search" size={44} /><h2>No {category.shortName.toLowerCase()} tools found</h2><p>Try a broader search phrase.</p><button type="button" onClick={() => setQuery("")}>Show all {category.name}</button></section>}
      <Reveal><section className="local-banner"><AppIcon name="shield" /><div><strong>Local-first processing</strong><span>Files are handled in the browser whenever the format supports it, with clear status and no hidden uploads.</span></div></section></Reveal>
    </div>
  );
}
