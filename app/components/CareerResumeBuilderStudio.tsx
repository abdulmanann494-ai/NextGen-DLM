"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadResult } from "../lib/clientProcessors";
import { createCareerDocx, type Values } from "./ToolWorkspace";
import { AppIcon } from "./AppIcon";
import { CareerStudioSidebar } from "./CareerStudioSidebar";
import {
  profileFromCareerValues,
  readCareerProfile,
  saveCareerProfile,
  subscribeCareerProfile,
} from "../lib/careerProfileStore";

type ResumeSection = "summary" | "experience" | "education" | "skills" | "contact";

type ResumeExperience = {
  title: string;
  company: string;
  location: string;
  dates: string;
  bullets: string[];
};

type ResumeData = {
  fullName: string;
  role: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  website: string;
  summary: string;
  experience: ResumeExperience[];
  education: { degree: string; school: string; location: string; date: string };
  skills: string[];
};

type ExportFormat = "docx" | "pdf" | "rtf" | "txt" | "html" | "json";

const exportOptions: Array<{ id: ExportFormat; label: string; description: string; icon: string }> = [
  { id: "docx", label: "Word document (.docx)", description: "Editable, ATS-safe resume", icon: "fileCheck" },
  { id: "pdf", label: "PDF (.pdf)", description: "Print and share version", icon: "file" },
  { id: "rtf", label: "Rich Text (.rtf)", description: "Editable in Word or LibreOffice", icon: "settings" },
  { id: "txt", label: "Plain text (.txt)", description: "Simple ATS fallback", icon: "file" },
  { id: "html", label: "Web document (.html)", description: "Editable in any browser", icon: "global" },
  { id: "json", label: "Profile data (.json)", description: "Structured backup of your resume", icon: "fileCheck" },
];

const initialResume: ResumeData = {
  fullName: "Alex Morgan",
  role: "Marketing Manager",
  email: "alex.morgan@email.com",
  phone: "(415) 555-0198",
  location: "San Francisco, CA",
  linkedin: "linkedin.com/in/alexmorgan",
  website: "alexmorgan.com",
  summary:
    "Results-driven marketing manager with 6+ years of experience building and executing data-informed campaigns that drive brand growth and customer engagement. Proven track record of increasing revenue, optimizing marketing spend, and leading cross-functional teams.",
  experience: [
    {
      title: "Marketing Manager",
      company: "Brightway Technologies",
      location: "San Francisco, CA",
      dates: "Jan 2021 – Present",
      bullets: [
        "Led multi-channel campaigns that increased qualified leads by 45% and drove $3.2M in pipeline.",
        "Collaborated with sales and product teams to refine positioning and messaging.",
        "Managed a marketing budget of $1.2M, optimizing spend and improving ROI by 28%.",
      ],
    },
    {
      title: "Senior Marketing Specialist",
      company: "Brightway Technologies",
      location: "San Francisco, CA",
      dates: "Jun 2018 – Dec 2020",
      bullets: [
        "Executed content and email marketing strategies that increased engagement by 32%.",
        "Analyzed performance metrics to inform strategy and drive continuous improvement.",
        "Supported product launches and events, contributing to a 22% increase in market share.",
      ],
    },
  ],
  education: {
    degree: "Bachelor of Science in Business Administration",
    school: "University of California, Berkeley",
    location: "Berkeley, CA",
    date: "May 2018",
  },
  skills: [
    "Digital Marketing",
    "SEO/SEM",
    "Marketing Analytics",
    "Content Strategy",
    "Email Marketing",
    "Google Analytics",
  ],
};

const sectionMeta: Record<ResumeSection, { label: string; icon: string }> = {
  contact: { label: "Contact details", icon: "userCheck" },
  summary: { label: "Professional summary", icon: "userCheck" },
  experience: { label: "Experience", icon: "briefcase" },
  education: { label: "Education", icon: "book" },
  skills: { label: "Skills", icon: "sparkle" },
};

function ResumeSectionHeader({ section, onEdit }: { section: ResumeSection; onEdit: () => void }) {
  const meta = sectionMeta[section];
  return (
    <div className="career-resume-section-heading">
      <span className="career-resume-section-icon"><AppIcon name={meta.icon} size={18} /></span>
      <h2>{meta.label}</h2>
      <button type="button" aria-label={`Edit ${meta.label}`} onClick={onEdit}>
        <AppIcon name="settings" size={16} />
      </button>
    </div>
  );
}

function MiniTemplate() {
  return (
    <div className="career-mini-template" aria-hidden="true">
      <div><i /><i /><i /><i /><i /></div>
      <section><b /><b /><b /><b /><b /><b /></section>
    </div>
  );
}

function Field({ label, value, onChange, multiline = false }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  return (
    <label className="career-editor-field">
      <span>{label}</span>
      {multiline ? <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={5} /> : <input value={value} onChange={(event) => onChange(event.target.value)} />}
    </label>
  );
}

function profileExperienceEntries(profile: NonNullable<ReturnType<typeof readCareerProfile>>): ResumeExperience[] {
  const lines = profile.experience.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const entries: ResumeExperience[] = [];
  let current: ResumeExperience | null = null;
  for (const line of lines) {
    const parts = line.split(/\s+(?:Â·|·)\s+/).map((part) => part.trim()).filter(Boolean);
    if (parts.length >= 2) {
      if (current) entries.push(current);
      current = {
        title: parts[0],
        company: parts[1] || "",
        location: profile.location,
        dates: parts[2] || "",
        bullets: [],
      };
      continue;
    }
    if (!current) current = { title: profile.targetRole, company: "", location: profile.location, dates: "", bullets: [] };
    current.bullets.push(line);
  }
  if (current) entries.push(current);
  return entries.map((entry) => ({ ...entry, bullets: entry.bullets.slice(0, 8) }));
}

function resumeWithSavedProfile(current: ResumeData, profile = readCareerProfile()): ResumeData {
  if (!profile) return current;
  const skills = profile.skills.split(/[;,\n]/).map((skill) => skill.trim()).filter(Boolean).slice(0, 12);
  const educationParts = profile.education.split(/\s+(?:Â·|·)\s+/).map((part) => part.trim()).filter(Boolean);
  return {
    ...current,
    fullName: profile.fullName,
    role: profile.targetRole,
    email: profile.email,
    phone: profile.phone,
    location: profile.location,
    linkedin: profile.linkedin,
    website: profile.website,
    summary: profile.summary,
    skills,
    education: {
      degree: educationParts[0] || "",
      school: educationParts[1] || "",
      location: profile.location,
      date: educationParts[2] || "",
    },
    experience: profileExperienceEntries(profile),
  };
}

function profileFromResume(resume: ResumeData) {
  return profileFromCareerValues({
    fullName: resume.fullName,
    targetRole: resume.role,
    email: resume.email,
    phone: resume.phone,
    location: resume.location,
    linkedin: resume.linkedin,
    website: resume.website,
    summary: resume.summary,
    skills: resume.skills.join(", "),
    experience: resume.experience.flatMap((item) => [
      `${item.title} · ${item.company} · ${item.dates}`,
      ...item.bullets,
    ]).join("\n"),
    education: [resume.education.degree, resume.education.school, resume.education.date].filter(Boolean).join(" · "),
  });
}

function resumeFileStem(resume: ResumeData) {
  return (resume.fullName.trim() || "resume").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "resume";
}

function resumeDocxValues(resume: ResumeData): Values {
  return {
    fullName: resume.fullName,
    targetRole: resume.role,
    email: resume.email,
    phone: resume.phone,
    location: resume.location,
    summary: resume.summary,
    skills: resume.skills.join(", "),
    experience: resume.experience.flatMap((item) => [
      `${item.title} · ${item.company} · ${item.dates}`,
      ...item.bullets,
    ]).join("\n"),
    education: [resume.education.degree, resume.education.school, resume.education.date].filter(Boolean).join(" · "),
    careerTemplate: "modern",
    careerAccent: "#1e37f2",
    careerDensity: "balanced",
  };
}

function resumePlainText(resume: ResumeData) {
  const lines = [
    resume.fullName,
    resume.role,
    [resume.email, resume.phone, resume.location, resume.linkedin, resume.website].filter(Boolean).join(" · "),
    "",
    "PROFESSIONAL SUMMARY",
    resume.summary,
    "",
    "EXPERIENCE",
    ...resume.experience.flatMap((item) => [
      `${item.title}${item.company ? ` · ${item.company}` : ""}${item.dates ? ` · ${item.dates}` : ""}`,
      ...item.bullets.map((bullet) => `- ${bullet}`),
      "",
    ]),
    "EDUCATION",
    [resume.education.degree, resume.education.school, resume.education.location, resume.education.date].filter(Boolean).join(" · "),
    "",
    "SKILLS",
    resume.skills.join(", "),
  ];
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function htmlEscape(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

function resumeHtml(resume: ResumeData) {
  const experience = resume.experience.map((item) => `<article><div class="role"><strong>${htmlEscape(item.title)}</strong><span>${htmlEscape(item.dates)}</span></div><p>${htmlEscape([item.company, item.location].filter(Boolean).join(" · "))}</p><ul>${item.bullets.map((bullet) => `<li>${htmlEscape(bullet)}</li>`).join("")}</ul></article>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${htmlEscape(resume.fullName)} — Resume</title><style>body{font:15px/1.55 Arial,sans-serif;max-width:820px;margin:48px auto;padding:0 28px;color:#17213b}h1{font:700 42px/1.1 Georgia,serif;margin:0;color:#101832}h2{font-size:13px;letter-spacing:.16em;border-bottom:2px solid #1e37f2;padding-bottom:8px;margin:30px 0 14px;color:#1e37f2}header p{color:#52617a}article{margin:0 0 18px}.role{display:flex;justify-content:space-between;gap:16px}.role span{color:#52617a}article p{margin:2px 0 5px;color:#52617a}ul{margin:0;padding-left:22px}</style></head><body><header><h1>${htmlEscape(resume.fullName)}</h1><p><strong>${htmlEscape(resume.role)}</strong><br>${htmlEscape([resume.email, resume.phone, resume.location, resume.linkedin, resume.website].filter(Boolean).join(" · "))}</p></header><section><h2>PROFESSIONAL SUMMARY</h2><p>${htmlEscape(resume.summary)}</p></section><section><h2>EXPERIENCE</h2>${experience}</section><section><h2>EDUCATION</h2><p>${htmlEscape([resume.education.degree, resume.education.school, resume.education.location, resume.education.date].filter(Boolean).join(" · "))}</p></section><section><h2>SKILLS</h2><p>${htmlEscape(resume.skills.join(" · "))}</p></section></body></html>`;
}

function resumeRtf(resume: ResumeData) {
  const escape = (value: string) => value.replace(/\\/g, "\\\\").replace(/[{}]/g, (character) => `\\${character}`).replace(/\r?\n/g, "\\line ");
  const body = resumePlainText(resume).split("\n").map((line) => line ? escape(line) : "\\line").join("\\line ");
  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Arial;}}\\viewkind4\\f0\\fs22 ${body}}`;
}

async function createResumePdf(resume: ResumeData) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 48;
  const ink = rgb(0.06, 0.1, 0.2);
  const muted = rgb(0.32, 0.38, 0.48);
  const accent = rgb(0.12, 0.22, 0.95);
  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  const safe = (value: string) => value.replace(/[^\x20-\x7E]/g, " ");
  const ensureSpace = (height: number) => {
    if (y - height < margin) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };
  const drawWrapped = (value: string, font: typeof regular, size: number, color: ReturnType<typeof rgb>, leading = size + 4) => {
    const words = safe(value).split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(candidate, size) > pageWidth - margin * 2) {
        ensureSpace(leading);
        page.drawText(line, { x: margin, y, size, font, color });
        y -= leading;
        line = word;
      } else line = candidate;
    }
    if (line) {
      ensureSpace(leading);
      page.drawText(line, { x: margin, y, size, font, color });
      y -= leading;
    }
  };
  const heading = (value: string) => {
    ensureSpace(32);
    y -= 10;
    page.drawText(value, { x: margin, y, size: 10, font: bold, color: accent });
    y -= 5;
    page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.7, color: accent });
    y -= 14;
  };
  drawWrapped(resume.fullName || "Resume", bold, 28, ink, 32);
  drawWrapped(resume.role, bold, 11, accent, 16);
  drawWrapped([resume.email, resume.phone, resume.location, resume.linkedin, resume.website].filter(Boolean).join(" · "), regular, 9, muted, 14);
  heading("PROFESSIONAL SUMMARY");
  drawWrapped(resume.summary || "Add a professional summary in the editor.", regular, 10, ink, 14);
  heading("EXPERIENCE");
  if (resume.experience.length) {
    for (const item of resume.experience) {
      drawWrapped(`${item.title}${item.company ? ` · ${item.company}` : ""}${item.dates ? ` · ${item.dates}` : ""}`, bold, 10.5, ink, 14);
      for (const bullet of item.bullets) drawWrapped(`- ${bullet}`, regular, 9.5, ink, 13);
      y -= 5;
    }
  } else drawWrapped("No experience added yet.", regular, 9.5, muted, 13);
  heading("EDUCATION");
  drawWrapped([resume.education.degree, resume.education.school, resume.education.location, resume.education.date].filter(Boolean).join(" · ") || "No education added yet.", regular, 10, ink, 14);
  heading("SKILLS");
  drawWrapped(resume.skills.join(" · ") || "No skills added yet.", regular, 10, ink, 14);
  const bytes = await pdf.save();
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return { blob: new Blob([arrayBuffer], { type: "application/pdf" }), fileName: `${resumeFileStem(resume)}-resume.pdf`, message: "Your print-ready PDF is ready." };
}

export function CareerResumeBuilderStudio() {
  const [resume, setResume] = useState<ResumeData>(initialResume);
  const [undoStack, setUndoStack] = useState<ResumeData[]>([]);
  const [redoStack, setRedoStack] = useState<ResumeData[]>([]);
  const [editorSection, setEditorSection] = useState<ResumeSection | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [saved, setSaved] = useState(true);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hydrate = () => {
      const profile = readCareerProfile();
      if (profile) setResume((current) => resumeWithSavedProfile(current, profile));
    };
    const timer = window.setTimeout(hydrate, 0);
    const unsubscribe = subscribeCareerProfile(hydrate);
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!exportOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!exportMenuRef.current?.contains(event.target as Node)) setExportOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [exportOpen]);

  const atsChecks = useMemo(() => [
    { label: "Name and target role", done: Boolean(resume.fullName.trim() && resume.role.trim()) },
    { label: "Contact details", done: Boolean(resume.email.trim() && resume.location.trim()) },
    { label: "Professional summary", done: resume.summary.trim().length >= 80 },
    { label: "Evidence-based experience", done: resume.experience.some((item) => item.bullets.some((bullet) => bullet.trim().length >= 24)) },
    { label: "Education and skills", done: Boolean(resume.education.degree.trim() && resume.skills.length) },
  ], [resume]);

  const score = useMemo(() => {
    const points = atsChecks.reduce((total, check) => total + (check.done ? 20 : 0), 0);
    return Math.max(0, Math.min(100, points));
  }, [atsChecks]);

  const atsLabel = score >= 90 ? "Strong structure" : score >= 70 ? "Good foundation" : "Needs attention";
  const atsMissing = atsChecks.filter((check) => !check.done).map((check) => check.label);
  const keywordList = useMemo(() => Array.from(new Set(resume.skills.map((skill) => skill.trim()).filter(Boolean))).slice(0, 6), [resume.skills]);

  function apply(next: ResumeData) {
    setUndoStack((current) => [...current.slice(-19), resume]);
    setRedoStack([]);
    setResume(next);
    saveCareerProfile(profileFromResume(next));
    setSaved(false);
  }

  function update(patch: Partial<ResumeData>) {
    apply({ ...resume, ...patch });
  }

  function undo() {
    const previous = undoStack.at(-1);
    if (!previous) return;
    setUndoStack((current) => current.slice(0, -1));
    setRedoStack((current) => [...current, resume]);
    setResume(previous);
    saveCareerProfile(profileFromResume(previous));
  }

  function redo() {
    const next = redoStack.at(-1);
    if (!next) return;
    setRedoStack((current) => current.slice(0, -1));
    setUndoStack((current) => [...current, resume]);
    setResume(next);
    saveCareerProfile(profileFromResume(next));
  }

  function updateExperience(index: number, patch: Partial<ResumeExperience>) {
    update({ experience: resume.experience.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  }

  async function exportDocxResume() {
    setExporting(true);
    try {
      const values = {
        fullName: resume.fullName,
        targetRole: resume.role,
        email: resume.email,
        phone: resume.phone,
        location: resume.location,
        summary: resume.summary,
        skills: resume.skills.join(", "),
        experience: resume.experience.flatMap((item) => [
          `${item.title} · ${item.company} · ${item.dates}`,
          ...item.bullets,
        ]).join("\n"),
        education: `${resume.education.degree} · ${resume.education.school} · ${resume.education.date}`,
        careerTemplate: "modern",
        careerAccent: "#1e37f2",
        careerDensity: "balanced",
      };
      const result = await createCareerDocx(values, "resume-build");
      downloadResult(result);
      setSaved(true);
    } finally {
      setExporting(false);
    }
  }

  async function exportResume(format: ExportFormat = "docx") {
    setExportOpen(false);
    setExportingFormat(format);
    if (format === "docx") {
      try {
        await exportDocxResume();
      } finally {
        setExportingFormat(null);
      }
      return;
    }
    setExporting(true);
    try {
      let result: { blob: Blob; fileName: string; message: string };
      if (format === "pdf") {
        result = await createResumePdf(resume);
      } else if (format === "rtf") {
        result = { blob: new Blob([resumeRtf(resume)], { type: "application/rtf" }), fileName: `${resumeFileStem(resume)}-resume.rtf`, message: "Your editable rich-text resume is ready." };
      } else if (format === "html") {
        result = { blob: new Blob([resumeHtml(resume)], { type: "text/html;charset=utf-8" }), fileName: `${resumeFileStem(resume)}-resume.html`, message: "Your editable web resume is ready." };
      } else if (format === "json") {
        result = { blob: new Blob([JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), resume, docxFields: resumeDocxValues(resume) }, null, 2)], { type: "application/json" }), fileName: `${resumeFileStem(resume)}-resume.json`, message: "Your structured resume backup is ready." };
      } else {
        result = { blob: new Blob([resumePlainText(resume)], { type: "text/plain;charset=utf-8" }), fileName: `${resumeFileStem(resume)}-resume.txt`, message: "Your plain-text resume is ready." };
      }
      downloadResult(result);
      setSaved(true);
    } finally {
      setExporting(false);
      setExportingFormat(null);
    }
  }

  return (
    <div className="career-builder-screen">
      <CareerStudioSidebar active="resume" className="career-builder-sidebar">
        <div className="career-builder-sidebar-spacer" />
        <section className="career-builder-privacy-card">
          <span><AppIcon name="shield" size={20} /></span>
          <strong>Private by default</strong>
          <p>Your resume stays in this browser until you choose to export it.</p>
          <Link href="/privacy">Learn about privacy <AppIcon name="arrowRight" size={14} /></Link>
        </section>
        <p className="career-builder-sidebar-note"><AppIcon name="lock" size={15} /> No account or login required</p>
      </CareerStudioSidebar>

      <main className="career-builder-main">
        <header className="career-builder-toolbar">
          <div className="career-builder-toolbar-title">
            <h1>Resume Builder</h1>
            <span className={saved ? "career-saved" : "career-unsaved"}><AppIcon name={saved ? "check" : "sparkle"} size={16} /> {saved ? "All changes saved" : "Unsaved changes"}</span>
          </div>
          <div className="career-builder-toolbar-actions">
            <div className="career-history-actions">
              <button type="button" onClick={undo} disabled={!undoStack.length} aria-label="Undo"><AppIcon name="arrowLeft" size={18} /></button>
              <button type="button" onClick={redo} disabled={!redoStack.length} aria-label="Redo"><AppIcon name="arrowRight" size={18} /></button>
            </div>
            <button className="career-outline-button" type="button" onClick={() => setPreviewOpen(true)}><AppIcon name="eye" size={18} /> Preview</button>
            <div className="career-export-menu" ref={exportMenuRef}>
              <button className="career-export-trigger" type="button" onClick={() => setExportOpen((current) => !current)} disabled={exporting} aria-haspopup="menu" aria-expanded={exportOpen}>
                <AppIcon name="download" size={18} /> {exporting ? `Preparing ${exportingFormat?.toUpperCase() ?? "file"}…` : "Export"}<span className="career-export-divider" /><AppIcon name={exportOpen ? "arrowUp" : "arrowDown"} size={15} />
              </button>
              {exportOpen ? <div className="career-export-menu-panel" role="menu" aria-label="Resume export formats">
                <div className="career-export-menu-heading">Download your resume</div>
                {exportOptions.map((option) => <button key={option.id} type="button" role="menuitem" onClick={() => void exportResume(option.id)} disabled={exporting}><AppIcon name={option.icon} size={18} /><span><strong>{option.label}</strong><small>{option.description}</small></span></button>)}
              </div> : null}
            </div>
            <button className="career-export-button" type="button" onClick={() => void exportResume()} disabled={exporting}><AppIcon name="download" size={18} /> {exporting ? "Preparing…" : "Export"}<span className="career-export-divider" /><AppIcon name="arrowDown" size={15} /></button>
          </div>
        </header>

        <div className="career-builder-workspace">
          <article className="career-resume-paper-master" aria-label="Resume preview">
            <header className="career-paper-contact-header">
              <div>
                <h2>{resume.fullName}</h2>
                <p>{resume.role.toUpperCase()}</p>
              </div>
              <div className="career-paper-contact-list">
                <span><AppIcon name="mail" size={16} />{resume.email}</span>
                <span><AppIcon name="phone" size={16} />{resume.phone}</span>
                <span><AppIcon name="global" size={16} />{resume.location}</span>
                <span><AppIcon name="linkedin" size={16} />{resume.linkedin}</span>
                <span><AppIcon name="global" size={16} />{resume.website}</span>
              </div>
              <button type="button" className="career-paper-edit contact" aria-label="Edit contact details" onClick={() => setEditorSection("contact")}><AppIcon name="settings" size={16} /></button>
            </header>

            <section className="career-resume-section">
              <ResumeSectionHeader section="summary" onEdit={() => setEditorSection("summary")} />
              <p className="career-summary-copy">{resume.summary}</p>
            </section>

            <section className="career-resume-section">
              <ResumeSectionHeader section="experience" onEdit={() => setEditorSection("experience")} />
              {resume.experience.map((item, index) => (
                <article className="career-experience-item" key={`${item.title}-${index}`}>
                  <div className="career-experience-title"><strong>{item.title}</strong><time>{item.dates}</time></div>
                  <p className="career-experience-meta">{item.company}<span>•</span>{item.location}</p>
                  <ul>{item.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
                </article>
              ))}
            </section>

            <section className="career-resume-section career-education-section">
              <ResumeSectionHeader section="education" onEdit={() => setEditorSection("education")} />
              <div className="career-education-row"><div><strong>{resume.education.degree}</strong><p>{resume.education.school}<span>•</span>{resume.education.location}</p></div><time>{resume.education.date}</time></div>
            </section>

            <section className="career-resume-section career-skills-section">
              <ResumeSectionHeader section="skills" onEdit={() => setEditorSection("skills")} />
              <div className="career-skill-pills">{resume.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
            </section>
          </article>

          <aside className="career-builder-rail">
            <section className="career-rail-card career-ats-card">
              <header><h2>ATS STRUCTURE</h2><button type="button" aria-label="About ATS structure score" onClick={() => setEditorSection(atsMissing[0]?.includes("experience") ? "experience" : "summary")}><AppIcon name="question" size={15} /></button></header>
              <div className="career-ats-summary"><div className="career-ats-ring" style={{ "--career-ats-angle": `${score * 3.6}deg` } as React.CSSProperties}><strong>{score}</strong><small>/100</small></div><div><h3>{atsLabel}</h3><p>{atsMissing.length ? `Add ${atsMissing[0].toLowerCase()} to improve parsing and readability.` : "Your core sections are present and easy for applicant tracking systems to read."}</p><button type="button" onClick={() => setEditorSection(atsMissing[0]?.includes("experience") ? "experience" : atsMissing[0]?.includes("skills") ? "skills" : "summary")}>{atsMissing.length ? "Improve structure" : "Review structure"} <AppIcon name="arrowRight" size={15} /></button></div></div>
            </section>

            <section className="career-rail-card career-job-card">
              <header><h2>JOB MATCH</h2><button type="button" aria-label="About job match" onClick={() => window.location.assign("/tools/career/job-description-matcher")}><AppIcon name="question" size={15} /></button></header>
              <div className="career-job-empty"><strong>Choose a target job</strong><p>Job matching needs a real job description. Nothing is scored until you provide one.</p><Link href="/tools/career/job-description-matcher">Analyze a job description <AppIcon name="arrowRight" size={15} /></Link></div>
            </section>

            <section className="career-rail-card career-keyword-card">
              <header><h2>SKILLS IN RESUME</h2><button type="button" aria-label="About resume skills" onClick={() => setEditorSection("skills")}><AppIcon name="question" size={15} /></button></header>
              {keywordList.length ? <ul>{keywordList.map((keyword) => <li key={keyword}><AppIcon name="check" size={15} /><span>{keyword}</span><em>In resume</em></li>)}</ul> : <p className="career-keyword-empty">Add skills to see them checked here.</p>}
              <button className="career-link-button" type="button" onClick={() => setEditorSection("skills")}>{keywordList.length ? `Edit skills (${keywordList.length})` : "Add skills"} <AppIcon name="arrowRight" size={15} /></button>
            </section>

            <section className="career-rail-card career-template-card">
              <header><h2>TEMPLATE</h2><button type="button" aria-label="Change template" onClick={() => setTemplateOpen(true)}><AppIcon name="arrowRight" size={16} /></button></header>
              <div className="career-template-body"><MiniTemplate /><div><strong>Editorial Classic</strong><p>Professional and timeless layout with a modern typographic approach.</p><button type="button" onClick={() => setTemplateOpen(true)}>Change Template</button></div></div>
            </section>
          </aside>
        </div>
      </main>

      {editorSection ? (
        <div className="career-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorSection(null); }}>
          <section className="career-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="career-editor-title">
            <header><div><span>Edit section</span><h2 id="career-editor-title">{sectionMeta[editorSection].label}</h2></div><button type="button" onClick={() => setEditorSection(null)} aria-label="Close editor"><AppIcon name="close" size={20} /></button></header>
            {editorSection === "summary" ? <Field label="Professional summary" value={resume.summary} multiline onChange={(value) => update({ summary: value })} /> : null}
            {editorSection === "contact" ? <div className="career-editor-grid"><Field label="Full name" value={resume.fullName} onChange={(value) => update({ fullName: value })} /><Field label="Target role" value={resume.role} onChange={(value) => update({ role: value })} /><Field label="Email" value={resume.email} onChange={(value) => update({ email: value })} /><Field label="Phone" value={resume.phone} onChange={(value) => update({ phone: value })} /><Field label="Location" value={resume.location} onChange={(value) => update({ location: value })} /><Field label="LinkedIn" value={resume.linkedin} onChange={(value) => update({ linkedin: value })} /><Field label="Website" value={resume.website} onChange={(value) => update({ website: value })} /></div> : null}
            {editorSection === "experience" ? <div className="career-editor-experience">{resume.experience.map((item, index) => <article key={`${item.title}-${index}`}><strong>{item.title}</strong><Field label="Role and company" value={`${item.title} · ${item.company}`} onChange={(value) => { const [title, ...company] = value.split("·"); updateExperience(index, { title: title.trim(), company: company.join("·").trim() }); }} /><Field label="Dates" value={item.dates} onChange={(value) => updateExperience(index, { dates: value })} /><Field label="Achievements (one per line)" value={item.bullets.join("\n")} multiline onChange={(value) => updateExperience(index, { bullets: value.split("\n").filter(Boolean) })} /></article>)}</div> : null}
            {editorSection === "education" ? <div className="career-editor-grid"><Field label="Degree" value={resume.education.degree} onChange={(value) => update({ education: { ...resume.education, degree: value } })} /><Field label="School" value={resume.education.school} onChange={(value) => update({ education: { ...resume.education, school: value } })} /><Field label="Location" value={resume.education.location} onChange={(value) => update({ education: { ...resume.education, location: value } })} /><Field label="Date" value={resume.education.date} onChange={(value) => update({ education: { ...resume.education, date: value } })} /></div> : null}
            {editorSection === "skills" ? <Field label="Skills (one per line)" value={resume.skills.join("\n")} multiline onChange={(value) => update({ skills: value.split("\n").map((skill) => skill.trim()).filter(Boolean) })} /> : null}
            <footer><button className="career-dialog-secondary" type="button" onClick={() => setEditorSection(null)}>Done editing</button><span>Changes stay on this device until you export.</span></footer>
          </section>
        </div>
      ) : null}

      {templateOpen ? (
        <div className="career-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setTemplateOpen(false); }}>
          <section className="career-template-dialog" role="dialog" aria-modal="true" aria-labelledby="career-template-title">
            <header><div><span>Resume templates</span><h2 id="career-template-title">Choose a clean, ATS-safe layout</h2></div><button type="button" onClick={() => setTemplateOpen(false)} aria-label="Close templates"><AppIcon name="close" size={20} /></button></header>
            <div className="career-template-options">{["Editorial Classic", "Modern Focus", "Executive Grid"].map((name, index) => <button type="button" className={index === 0 ? "selected" : undefined} key={name} onClick={() => setTemplateOpen(false)}><MiniTemplate /><strong>{name}</strong><small>{index === 0 ? "Current template" : "Available in the studio"}</small></button>)}</div>
          </section>
        </div>
      ) : null}

      {previewOpen ? (
        <div className="career-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOpen(false); }}>
          <section className="career-full-preview" role="dialog" aria-modal="true" aria-labelledby="career-full-preview-title">
            <header><div><span>Preview</span><h2 id="career-full-preview-title">{resume.fullName} · {resume.role}</h2></div><div><button className="career-outline-button" type="button" onClick={() => void exportResume()}><AppIcon name="download" size={17} /> Export DOCX</button><button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close preview"><AppIcon name="close" size={20} /></button></div></header>
            <div className="career-full-preview-canvas"><article className="career-resume-paper-master preview-copy"><header className="career-paper-contact-header"><div><h2>{resume.fullName}</h2><p>{resume.role.toUpperCase()}</p></div><div className="career-paper-contact-list"><span><AppIcon name="mail" size={16} />{resume.email}</span><span><AppIcon name="phone" size={16} />{resume.phone}</span><span><AppIcon name="global" size={16} />{resume.location}</span></div></header><section className="career-resume-section"><ResumeSectionHeader section="summary" onEdit={() => setPreviewOpen(false)} /><p className="career-summary-copy">{resume.summary}</p></section><section className="career-resume-section"><ResumeSectionHeader section="experience" onEdit={() => setPreviewOpen(false)} />{resume.experience.map((item, index) => <article className="career-experience-item" key={`${item.title}-${index}`}><div className="career-experience-title"><strong>{item.title}</strong><time>{item.dates}</time></div><p className="career-experience-meta">{item.company}<span>•</span>{item.location}</p><ul>{item.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul></article>)}</section><section className="career-resume-section"><ResumeSectionHeader section="education" onEdit={() => setPreviewOpen(false)} /><div className="career-education-row"><div><strong>{resume.education.degree}</strong><p>{resume.education.school}<span>•</span>{resume.education.location}</p></div><time>{resume.education.date}</time></div></section><section className="career-resume-section"><ResumeSectionHeader section="skills" onEdit={() => setPreviewOpen(false)} /><div className="career-skill-pills">{resume.skills.map((skill) => <span key={skill}>{skill}</span>)}</div></section></article></div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
