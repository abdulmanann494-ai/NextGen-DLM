"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Search, ShieldCheck, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { categories, distinctToolCount, tools, toolHref } from "../data/tools";
import { CategoryIcon } from "./CategoryIcon";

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
      <section className="directory-hero">
        <div>
          <span className="eyebrow">All tools</span>
          <h1>All Tools. All Free.<br /><em>All</em> In Your Browser.</h1>
          <p>Focused tools for images, PDFs, videos, audio, documents, code, text, and everyday calculations.</p>
          <label className="directory-search">
            <Search size={21} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tools…" aria-label="Search all tools" />
          </label>
          <div className="directory-benefits"><span><ShieldCheck /> Private by design</span><span><Sparkles /> Consistent workflows</span></div>
        </div>
        <div className="directory-art" aria-hidden="true">
          <ShieldCheck />
          <span>{distinctToolCount}+</span>
          <small>private tools</small>
        </div>
      </section>

      <section className="directory-layout">
        <aside className="category-filter">
          <h2>Browse by category</h2>
          <button className={activeCategory === "all" ? "active" : ""} onClick={() => setActiveCategory("all")} type="button"><Search size={18} />All Tools <span>{tools.length}</span></button>
          {categories.map((category) => (
            <button className={activeCategory === category.slug ? "active" : ""} onClick={() => setActiveCategory(category.slug)} type="button" key={category.slug}>
              <span style={{ color: category.color }}><CategoryIcon name={category.icon} size={18} /></span>{category.name}<span>{tools.filter((tool) => tool.category === category.slug).length}</span>
            </button>
          ))}
          <div className="filter-privacy"><ShieldCheck /><h3>Your privacy matters</h3><p>File content is handled locally whenever the browser supports the requested format.</p><Link href="/privacy">Learn more <ArrowRight size={14} /></Link></div>
        </aside>

        <div className="tool-results">
          <div className="results-heading"><div><span className="eyebrow">{activeCategory === "all" ? "Complete library" : categories.find((category) => category.slug === activeCategory)?.name}</span><h2>{filtered.length} matching tools</h2></div>{query ? <button type="button" onClick={() => setQuery("")}>Clear search</button> : null}</div>
          {filtered.length ? (
            <div className="tool-card-grid">
              {filtered.map((tool) => {
                const category = categories.find((item) => item.slug === tool.category)!;
                return (
                  <Link className="tool-card" href={toolHref(tool)} key={`${tool.category}-${tool.slug}`} style={{ "--tool-accent": category.color, "--tool-soft": category.softColor } as React.CSSProperties}>
                    <span className="tool-card-icon"><CategoryIcon name={category.icon} size={23} /></span>
                    <span className="tool-card-copy"><strong>{tool.title}</strong><small>{tool.description}</small></span>
                    <ArrowRight size={17} />
                  </Link>
                );
              })}
            </div>
          ) : <div className="empty-search"><Search /><h3>No tools found</h3><p>Try a broader search or select another category.</p></div>}
        </div>
      </section>
    </div>
  );
}
