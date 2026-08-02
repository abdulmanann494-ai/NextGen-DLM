"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { AppIcon } from "./AppIcon";

export type CareerStudioNavId = "home" | "resume" | "cover-letter" | "job-match" | "interview" | "templates";

const links: Array<{ id: CareerStudioNavId; label: string; href: string; icon: string }> = [
  { id: "home", label: "Home", href: "/tools/career", icon: "home" },
  { id: "resume", label: "Resume", href: "/tools/career/resume-builder", icon: "file" },
  { id: "cover-letter", label: "Cover Letter", href: "/tools/career/cover-letter-builder", icon: "mail" },
  { id: "job-match", label: "Job Match", href: "/tools/career/job-description-matcher", icon: "target" },
  { id: "interview", label: "Interview Prep", href: "/tools/career/interview-prep-studio", icon: "microphone" },
  { id: "templates", label: "Templates", href: "/tools/career/ats-resume-templates", icon: "widget" },
];

type CareerStudioSidebarProps = {
  active: CareerStudioNavId;
  className?: string;
  children?: ReactNode;
};

/** Shared Career Studio navigation used by setup and every studio workspace. */
export function CareerStudioSidebar({ active, className = "", children }: CareerStudioSidebarProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const classes = [className, "career-studio-sidebar"].filter(Boolean).join(" ");

  return (
    <aside className={classes} aria-label="Career Studio navigation">
      <div className="career-studio-mobilebar">
        <div className="career-studio-brand">
          <span className="career-studio-brand-mark">C</span>
          <strong>Career Studio</strong>
        </div>
        <button
          type="button"
          className="career-studio-menu-button"
          onClick={() => setMobileNavOpen((current) => !current)}
          aria-expanded={mobileNavOpen}
          aria-controls="career-studio-nav"
        >
          <AppIcon name={mobileNavOpen ? "close" : "menu"} size={22} />
          <span className="career-studio-visually-hidden">{mobileNavOpen ? "Close" : "Open"} Career Studio navigation</span>
        </button>
      </div>

      <div className="career-studio-brand career-studio-desktop-brand">
        <span className="career-studio-brand-mark">C</span>
        <strong>Career Studio</strong>
      </div>

      <nav id="career-studio-nav" className={`career-studio-nav${mobileNavOpen ? " open" : ""}`}>
        {links.map((item) => (
          <Link className={item.id === active ? "active" : undefined} href={item.href} key={item.id} onClick={() => setMobileNavOpen(false)}>
            <AppIcon name={item.icon} size={19} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      {children}
    </aside>
  );
}
