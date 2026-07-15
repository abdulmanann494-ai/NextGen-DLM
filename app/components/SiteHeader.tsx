"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ChevronDown,
  CircleHelp,
  Grid2X2,
  Home,
  Menu,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { categories } from "../data/tools";
import { CategoryIcon } from "./CategoryIcon";

const links = [
  { href: "/", label: "Home", icon: Home },
  { href: "/all-tools", label: "All Tools", icon: Grid2X2 },
  { href: "/blog", label: "Blog", icon: BookOpen },
  { href: "/about", label: "About", icon: Sparkles },
  { href: "/faq", label: "FAQ", icon: CircleHelp },
  { href: "/contact", label: "Contact", icon: MessageSquare },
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
          {links.slice(0, 2).map(({ href, label, icon: Icon }) => (
            <Link className={pathname === href ? "nav-link active" : "nav-link"} href={href} key={href}>
              <Icon size={17} aria-hidden="true" />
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
              <Grid2X2 size={17} aria-hidden="true" />
              Categories
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            {categoriesOpen ? (
              <div className="category-menu" onMouseLeave={() => setCategoriesOpen(false)}>
                {categories.map((category) => (
                  <Link href={`/tools/${category.slug}`} key={category.slug} onClick={() => setCategoriesOpen(false)}>
                    <span style={{ color: category.color }}><CategoryIcon name={category.icon} size={19} /></span>
                    <span>
                      <strong>{category.name}</strong>
                      <small>{category.description}</small>
                    </span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
          {links.slice(2).map(({ href, label, icon: Icon }) => (
            <Link className={pathname.startsWith(href) ? "nav-link active" : "nav-link"} href={href} key={href}>
              <Icon size={17} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <span className="privacy-pill"><ShieldCheck size={17} /> <span><strong>100% Private</strong><small>No files stored</small></span></span>
          <button className="icon-button" type="button" aria-label="Theme follows your system"><Moon size={19} /></button>
          <button className="mobile-menu-button" type="button" aria-label="Toggle navigation" onClick={() => setMobileOpen((open) => !open)}>
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {links.map(({ href, label, icon: Icon }) => (
            <Link href={href} key={href} onClick={() => setMobileOpen(false)}><Icon size={18} />{label}</Link>
          ))}
          <p>Tool categories</p>
          <div className="mobile-categories">
            {categories.map((category) => (
              <Link href={`/tools/${category.slug}`} key={category.slug} onClick={() => setMobileOpen(false)}>
                <CategoryIcon name={category.icon} size={18} />{category.shortName}
              </Link>
            ))}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
