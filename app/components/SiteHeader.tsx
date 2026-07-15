"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { categories } from "../data/tools";
import { AppIcon } from "./AppIcon";
import { CategoryIcon } from "./CategoryIcon";

const links = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/all-tools", label: "All Tools", icon: "widget" },
  { href: "/blog", label: "Blog", icon: "book" },
  { href: "/about", label: "About", icon: "sparkle" },
  { href: "/faq", label: "FAQ", icon: "question" },
  { href: "/contact", label: "Contact", icon: "mail" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const toolCategory = useMemo(
    () => categories.find((category) => pathname.startsWith(`/tools/${category.slug}`)),
    [pathname],
  );
  const accent = toolCategory?.color ?? "#0aa36c";

  return (
    <header className="site-header" style={{ "--nav-accent": accent } as React.CSSProperties}>
      <div className="header-inner">
        <Link className="brand" href="/" onClick={() => setMobileOpen(false)} aria-label="Nextgen Dlm home">
          <span className="brand-mark">N</span>
          <span>Nextgen Dlm</span>
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          {links.slice(0, 2).map(({ href, label, icon }) => (
            <Link className={pathname === href ? "nav-link active" : "nav-link"} href={href} key={href}>
              <AppIcon name={icon} size={18} />
              {label}
            </Link>
          ))}
          <div className="nav-dropdown">
            <button
              className={pathname.startsWith("/tools/") ? "nav-link active" : "nav-link"}
              type="button"
              aria-expanded={categoriesOpen}
              onClick={() => setCategoriesOpen((open) => !open)}
            >
              <AppIcon name="widget" size={18} />
              Categories
              <motion.span animate={{ rotate: categoriesOpen ? 180 : 0 }}><AppIcon name="arrowDown" size={15} /></motion.span>
            </button>
            <AnimatePresence>
            {categoriesOpen ? (
              <motion.div className="category-menu" initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.985 }} onMouseLeave={() => setCategoriesOpen(false)}>
                {categories.map((category) => (
                  <Link href={`/tools/${category.slug}`} key={category.slug} onClick={() => setCategoriesOpen(false)}>
                    <span style={{ color: category.color }}><CategoryIcon name={category.icon} size={19} /></span>
                    <span>
                      <strong>{category.name}</strong>
                      <small>{category.description}</small>
                    </span>
                  </Link>
                ))}
              </motion.div>
            ) : null}
            </AnimatePresence>
          </div>
          {links.slice(2).map(({ href, label, icon }) => (
            <Link className={pathname.startsWith(href) ? "nav-link active" : "nav-link"} href={href} key={href}>
              <AppIcon name={icon} size={18} />
              {label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <span className="privacy-pill"><AppIcon name="shield" size={18} /> <span><strong>100% Private</strong><small>No files stored</small></span></span>
          <span className="icon-button theme-status" title="Theme follows your device" aria-label="Theme follows your device"><AppIcon name="moon" size={19} /></span>
          <button className="mobile-menu-button" type="button" aria-label="Toggle navigation" onClick={() => setMobileOpen((open) => !open)}>
            {mobileOpen ? <AppIcon name="close" /> : <AppIcon name="menu" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
      {mobileOpen ? (
        <motion.nav className="mobile-nav" aria-label="Mobile navigation" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
          {links.map(({ href, label, icon }) => (
            <Link href={href} key={href} onClick={() => setMobileOpen(false)}><AppIcon name={icon} size={18} />{label}</Link>
          ))}
          <p>Tool categories</p>
          <div className="mobile-categories">
            {categories.map((category) => (
              <Link href={`/tools/${category.slug}`} key={category.slug} onClick={() => setMobileOpen(false)}>
                <CategoryIcon name={category.icon} size={18} />{category.shortName}
              </Link>
            ))}
          </div>
        </motion.nav>
      ) : null}
      </AnimatePresence>
    </header>
  );
}
