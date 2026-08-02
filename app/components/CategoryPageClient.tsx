"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { getCategory, getToolIcon, getToolsByCategory, toolHref } from "../data/tools";
import { AppIcon } from "./AppIcon";
import { CategoryIcon } from "./CategoryIcon";
import { CareerStudioExperience } from "./CareerStudioExperience";
import { MotionCard, Reveal } from "./MotionSystem";

export function CategoryPageClient({ slug }: { slug: string }) {
  const category = getCategory(slug)!;
  const categoryTools = getToolsByCategory(slug);
  const isCareer = slug === "career";
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized
      ? categoryTools.filter((tool) => `${tool.title} ${tool.description}`.toLowerCase().includes(normalized))
      : categoryTools;
  }, [categoryTools, query]);

  if (isCareer) return <CareerStudioExperience tools={categoryTools} />;

  return (
    <div className="category-page page-shell" style={{ "--category-accent": category.color, "--category-soft": category.softColor } as React.CSSProperties}>
      <Reveal>
        <section className={isCareer ? "category-hero-panel career-category-hero" : "category-hero-panel"}>
          <div className="category-title-icon"><CategoryIcon name={category.icon} size={47} /></div>
          <div>
            <span className="eyebrow">{isCareer ? "Career acceleration workspace" : "Private browser tools"}</span>
            <h1>{isCareer ? <>From application to interview,<br /><em>one focused studio.</em></> : category.name}</h1>
            <p>{category.description}</p>
            {isCareer ? <div className="career-hero-promises"><span><AppIcon name="shield" />ATS-aware structure</span><span><AppIcon name="documents-bold-duotone" />Editable DOCX</span><span><AppIcon name="search" />Traceable guidance</span></div> : null}
          </div>
          <label className="category-search"><AppIcon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={`Search ${category.name}`} placeholder={`Search ${category.shortName.toLowerCase()} tools...`} />{query ? <button type="button" onClick={() => setQuery("")} aria-label="Clear category search"><AppIcon name="close" size={18} /></button> : null}</label>
        </section>
      </Reveal>
      {isCareer ? <Reveal><section className="career-journey-strip" aria-label="Career workflow"><span><i>01</i><b>Discover</b><small>Clarify your story</small></span><AppIcon name="arrowRight" /><span><i>02</i><b>Tailor</b><small>Match real evidence</small></span><AppIcon name="arrowRight" /><span><i>03</i><b>Apply</b><small>Export polished files</small></span><AppIcon name="arrowRight" /><span><i>04</i><b>Interview</b><small>Practice with purpose</small></span></section></Reveal> : null}
      <div className={isCareer ? "category-drop-hint career-category-hint" : "category-drop-hint"}><AppIcon name={isCareer ? "magic" : "upload"} /><span>{isCareer ? "Choose the career outcome you need. Every workspace includes live guidance, honest scoring, and a usable result." : "Choose a tool below, then drop your file into its consistent workspace."}</span></div>
      {filtered.length ? <section className="hub-tool-grid" aria-live="polite">
        {filtered.map((tool, index) => (
          <MotionCard className="tool-card-motion" key={`${tool.category}-${tool.slug}`} delay={Math.min(index * 0.025, 0.25)}>
            <Link href={toolHref(tool)} className={isCareer ? `hub-tool-card career-category-card career-card-${tool.slug}` : "hub-tool-card"}>
              <span className="hub-tool-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="hub-tool-art"><AppIcon name={getToolIcon(tool)} size={34} /></span>
              <h2>{tool.title}</h2><p>{tool.description}</p>
              <span className="hub-tool-link">Open tool <AppIcon name="arrowRight" size={16} /></span>
            </Link>
          </MotionCard>
        ))}
      </section> : <section className="empty-search category-empty-search" aria-live="polite"><AppIcon name="search" size={44} /><h2>No {category.shortName.toLowerCase()} tools found</h2><p>Try a broader search phrase.</p><button type="button" onClick={() => setQuery("")}>Show all {category.name}</button></section>}
      <Reveal><section className={isCareer ? "local-banner career-local-banner" : "local-banner"}><AppIcon name="shield" /><div><strong>{isCareer ? "Your claims stay yours" : "Local-first processing"}</strong><span>{isCareer ? "Career guidance is generated from the information you provide. We do not invent achievements, promise ATS scores, or guarantee interviews." : "Files are handled in the browser whenever the format supports it, with clear status and no hidden uploads."}</span></div></section></Reveal>
    </div>
  );
}
