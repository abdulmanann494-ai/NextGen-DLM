/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { categories, getToolIcon, toolRouteCount, tools, toolHref } from "../data/tools";
import { AppIcon } from "./AppIcon";
import { CategoryIcon } from "./CategoryIcon";
import { MotionCard } from "./MotionSystem";

export function ToolsDirectory() {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [activeCategory, setActiveCategory] = useState("all");

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return tools.filter((tool) => {
      const categoryMatches = activeCategory === "all" || tool.category === activeCategory;
      const textMatches = !normalized || `${tool.title} ${tool.description} ${tool.category}`.toLowerCase().includes(normalized);
      return categoryMatches && textMatches;
    });
  }, [activeCategory, query]);

  return (
    <div className="directory-page page-shell">
      <motion.section className="directory-hero" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <span className="eyebrow">All tools</span>
          <h1>Everyday Tools.<br /><em>All</em> In Your Browser.</h1>
          <p>Useful tools for files, content, social posts, code, and everyday calculations—with one consistent workflow.</p>
          <label className="directory-search"><AppIcon name="search" size={21} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search 130+ tools…" aria-label="Search all tools" /></label>
          <div className="directory-benefits"><span><AppIcon name="shield" /> Private by design</span><span><AppIcon name="magic" /> Motion-polished workflows</span></div>
        </div>
        <div className="directory-art" aria-hidden="true"><img src="/tool-universe.png" alt="" /><span>{toolRouteCount}+</span><small>useful tools</small></div>
      </motion.section>

      <section className="directory-layout">
        <aside className="category-filter">
          <h2>Browse by category</h2>
          <button className={activeCategory === "all" ? "active" : ""} onClick={() => setActiveCategory("all")} type="button"><AppIcon name="search" size={18} />All Tools <span>{tools.length}</span></button>
          {categories.map((category) => (
            <button className={activeCategory === category.slug ? "active" : ""} onClick={() => setActiveCategory(category.slug)} type="button" key={category.slug}>
              <span style={{ color: category.color }}><CategoryIcon name={category.icon} size={19} /></span>{category.name}<span>{tools.filter((tool) => tool.category === category.slug).length}</span>
            </button>
          ))}
          <div className="filter-privacy"><AppIcon name="shield" /><h3>Your privacy matters</h3><p>File content is handled locally whenever the browser supports the format.</p><Link href="/privacy">Learn more <AppIcon name="arrowRight" size={14} /></Link></div>
        </aside>

        <div className="tool-results">
          <div className="results-heading"><div><span className="eyebrow">{activeCategory === "all" ? "Complete library" : categories.find((category) => category.slug === activeCategory)?.name}</span><h2>{filtered.length} matching tools</h2></div>{query ? <button type="button" onClick={() => setQuery("")}>Clear search</button> : null}</div>
          <AnimatePresence mode="popLayout">
            {filtered.length ? (
              <motion.div className="tool-card-grid" layout>
                {filtered.map((tool) => {
                  const category = categories.find((item) => item.slug === tool.category)!;
                  return (
                    <MotionCard className="tool-card-motion" key={`${tool.category}-${tool.slug}`}>
                      <Link className="tool-card" href={toolHref(tool)} style={{ "--tool-accent": category.color, "--tool-soft": category.softColor } as React.CSSProperties}>
                        <span className="tool-card-icon"><AppIcon name={getToolIcon(tool)} size={25} /></span>
                        <span className="tool-card-copy"><strong>{tool.title}</strong><small>{tool.description}</small></span>
                        <AppIcon name="arrowRight" size={18} />
                      </Link>
                    </MotionCard>
                  );
                })}
              </motion.div>
            ) : <motion.div className="empty-search" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><AppIcon name="search" size={40} /><h3>No tools found</h3><p>Try a broader search or select another category.</p></motion.div>}
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
