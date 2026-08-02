"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { categories } from "../data/tools";
import { AppIcon } from "./AppIcon";
import { BrandLogo } from "./BrandLogo";
import { CategoryIcon } from "./CategoryIcon";

const primaryLinks = [
  { href: "/", label: "Home" },
  { href: "/all-tools", label: "All Tools" },
];

const secondaryLinks = [
  { href: "/tools/career", label: "Career" },
  { href: "/blog", label: "Blog" },
];

const mobileLinks = [
  ...primaryLinks,
  ...secondaryLinks,
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const toolCategory = useMemo(() => categories.find((category) => pathname.startsWith(`/tools/${category.slug}`)), [pathname]);

  return (
    <header className="site-header clean-site-header">
      <div className="header-inner">
        <Link className="brand brand-logo-link" href="/" aria-label="Nextgen DLM home">
          <BrandLogo priority />
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          {primaryLinks.map((link) => <Link className={pathname === link.href ? "nav-link active" : "nav-link"} href={link.href} key={link.href} onClick={() => { setMobileOpen(false); setCategoriesOpen(false); }}>{link.label}</Link>)}
          <div className="nav-dropdown" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setCategoriesOpen(false); }}>
            <button className={pathname.startsWith("/tools/") && !pathname.startsWith("/tools/career") ? "nav-link active" : "nav-link"} type="button" aria-expanded={categoriesOpen} aria-controls="header-category-menu" onClick={() => setCategoriesOpen((open) => !open)}>
              Categories <motion.span animate={{ rotate: categoriesOpen ? 180 : 0 }}><AppIcon name="arrowDown" size={14} /></motion.span>
            </button>
            <AnimatePresence>
              {categoriesOpen ? <motion.div id="header-category-menu" className="category-menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                {categories.map((category) => <Link className={toolCategory?.slug === category.slug ? "active" : undefined} href={`/tools/${category.slug}`} key={category.slug} onClick={() => setCategoriesOpen(false)}><span><CategoryIcon name={category.icon} size={18} /></span><span><strong>{category.name}</strong><small>{category.description}</small></span></Link>)}
              </motion.div> : null}
            </AnimatePresence>
          </div>
          {secondaryLinks.map((link) => <Link className={pathname.startsWith(link.href) ? "nav-link active" : "nav-link"} href={link.href} key={link.href} onClick={() => { setMobileOpen(false); setCategoriesOpen(false); }}>{link.label}</Link>)}
        </nav>

        <div className="header-actions">
          <Link className="header-explore-link" href="/all-tools">Explore tools <AppIcon name="arrowRight" size={16} /></Link>
          <button className="mobile-menu-button" type="button" aria-label={mobileOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileOpen} aria-controls="mobile-site-navigation" onClick={() => setMobileOpen((open) => !open)}>{mobileOpen ? <AppIcon name="close" /> : <AppIcon name="menu" />}</button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen ? <motion.nav id="mobile-site-navigation" className="mobile-nav" aria-label="Mobile navigation" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
          {mobileLinks.map((link) => <Link href={link.href} key={link.href} onClick={() => setMobileOpen(false)}>{link.label}</Link>)}
          <p>Tool studios</p>
          <div className="mobile-categories">{categories.map((category) => <Link href={`/tools/${category.slug}`} key={category.slug} onClick={() => setMobileOpen(false)}><CategoryIcon name={category.icon} size={17} />{category.shortName}</Link>)}</div>
        </motion.nav> : null}
      </AnimatePresence>
    </header>
  );
}
