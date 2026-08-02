"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type CSSProperties, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "../data/tools";
import { getToolIcon, toolHref } from "../data/tools";
import { AppIcon } from "./AppIcon";
import { CareerStudioStart } from "./CareerStudioStart";
import { MotionCard, Reveal } from "./MotionSystem";

type CareerStage = "all" | "prepare" | "tailor" | "apply" | "interview";
type AuditOption = "readability" | "keywords" | "alignment";
type InterviewCategory = "Leadership" | "Strategy" | "Execution" | "Problem solving";

/* One vocabulary for the four stages, used by the filter strip and the card
   badges alike. Previously two controls filtered the same stages under different
   names — "Prepare" meant the first stage in one and the last in the other. */
const careerStages: Array<{ id: CareerStage; number: string; title: string; copy: string }> = [
  { id: "all", number: "9", title: "All tools", copy: "The complete studio" },
  { id: "prepare", number: "01", title: "Build", copy: "Resume, CV, and ATS-safe structure" },
  { id: "tailor", number: "02", title: "Tailor", copy: "Match the role, truthfully" },
  { id: "apply", number: "03", title: "Apply", copy: "Cover letter and recruiter profile" },
  { id: "interview", number: "04", title: "Interview", copy: "Questions, evidence, priorities" },
];

const stageTitleById = new Map(careerStages.map((stage) => [stage.id, stage.title]));

/* The four quick starts most people arrive wanting. With only nine tools these
   beat a search box, which also removes the second query field that used to
   share state with the one beside the grid. */
const heroQuickStarts = [
  { href: "/tools/career/resume-builder", label: "Build a resume", hint: "Start from scratch", icon: "fileCheck" },
  { href: "/tools/career/ats-resume-checker", label: "Check ATS readiness", hint: "Score an existing one", icon: "clipboard" },
  { href: "/tools/career/job-description-matcher", label: "Match a job ad", hint: "Compare to a role", icon: "search" },
  { href: "/tools/career/interview-prep-studio", label: "Prepare for interviews", hint: "Practise with evidence", icon: "handshake" },
];

const stageBySlug: Record<string, Exclude<CareerStage, "all">> = {
  "resume-builder": "prepare",
  "cv-builder": "prepare",
  "ats-resume-templates": "prepare",
  "ats-resume-checker": "tailor",
  "job-description-matcher": "tailor",
  "achievement-bullet-generator": "tailor",
  "cover-letter-builder": "apply",
  "linkedin-profile-optimizer": "apply",
  "interview-prep-studio": "interview",
};

const toolOrder = [
  "ats-resume-checker",
  "resume-builder",
  "job-description-matcher",
  "cv-builder",
  "ats-resume-templates",
  "cover-letter-builder",
  "achievement-bullet-generator",
  "linkedin-profile-optimizer",
  "interview-prep-studio",
];

const interviewQuestions: Record<InterviewCategory, string> = {
  Leadership: "Tell me about a time you aligned a cross-functional team around a difficult decision.",
  Strategy: "Describe a strategic choice you made when the available evidence was incomplete.",
  Execution: "Walk through a project you delivered under a tight deadline and shifting constraints.",
  "Problem solving": "Tell me how you found and fixed the root cause of a complex customer problem.",
};

/* Counts up by writing to the DOM node, so the markup always holds the final
   value. Guarded on matchMedia rather than a hook so the reduced-motion answer is
   the browser's, not a value that can still be resolving on first render. */
function useCountUp(target: number) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let startedAt: number | null = null;
    const tick = (now: number) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / 950);
      node.textContent = String(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      node.textContent = String(target);
    };
  }, [target]);
  return ref;
}

const DIAL_RADIUS = 15.5;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;

/* An SVG arc instead of the old border-top trick, so it draws a true percentage.
   The final arc is always what renders; the sweep is a CSS animation, which keeps
   the ring correct even if scripting or the animation never runs. */
function ScoreDial({ value, label, tone = "violet", suffix = "" }: { value: number; label: string; tone?: "violet" | "green"; suffix?: string }) {
  const numberRef = useCountUp(value);
  const offset = DIAL_CIRCUMFERENCE * (1 - value / 100);

  return (
    <div className={`career-dial ${tone}`}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className="career-dial-track" cx="18" cy="18" r={DIAL_RADIUS} />
        <circle
          className="career-dial-value"
          cx="18"
          cy="18"
          r={DIAL_RADIUS}
          style={{ strokeDasharray: DIAL_CIRCUMFERENCE, strokeDashoffset: offset, "--dial-gap": DIAL_CIRCUMFERENCE } as CSSProperties}
        />
      </svg>
      <strong><span ref={numberRef}>{value}</span>{suffix}</strong>
      <small>{label}</small>
    </div>
  );
}

/* Bars render at their real width; CSS grows them from zero. */
function MatchBars({ rows }: { rows: Array<[string, number]> }) {
  return (
    <div className="career-match-bars">
      {rows.map(([label, value]) => (
        <span key={label}>
          <small>{label}</small>
          <i><b style={{ width: `${value}%` }} /></i>
          <em>{value}%</em>
        </span>
      ))}
    </div>
  );
}

/* Real sample copy, not grey placeholder bars — the previews are the main thing
   selling each workspace, so they show the kind of content you actually get. */
const resumeLines = [
  "Led a checkout redesign that lifted completion 18%.",
  "Built a design system used by six product squads.",
  "Cut usability issues 32% through monthly research.",
];

function CareerToolPreview({ slug }: { slug: string }) {
  if (slug === "ats-resume-checker") {
    return <div className="career-card-preview ats">
      <article>
        <strong>Ayesha Khan</strong><small>Product Designer</small>
        <address>Lahore, Pakistan · ayesha@example.com · linkedin.com/in/ayesha</address>
        <h5>Summary</h5>
        <p>Product designer creating accessible SaaS workflows through research, systems thinking, and close product collaboration.</p>
        <h5>Experience</h5>
        <b className="career-doc-role">Senior Product Designer<em>2021—Present</em></b>
        <ul>{resumeLines.map((line) => <li key={line}>{line}</li>)}</ul>
        <b className="career-doc-role">Product Designer<em>2019—2021</em></b>
        <ul>
          <li>Shipped the first mobile booking flow end to end.</li>
          <li>Ran the research programme for two product squads.</li>
        </ul>
        <b className="career-doc-role">Product Design Intern<em>2018—2019</em></b>
        <ul><li>Supported the design system rollout across two teams.</li></ul>
        <h5>Skills</h5>
        <footer><span>Product strategy</span><span>Figma</span><span>User research</span><span>Design systems</span><span>Accessibility</span></footer>
        <h5>Education</h5>
        <ul><li>BS Computer Science · University of Lahore</li></ul>
      </article>
      <aside>
        <ScoreDial value={86} label="ATS readiness" />
        <span><AppIcon name="check" size={13} /> Structure</span>
        <span><AppIcon name="check" size={13} /> Keywords</span>
        <span className="review"><AppIcon name="warning" size={13} /> Review impact</span>
        <h5>Section coverage</h5>
        <MatchBars rows={[["Contact", 100], ["Summary", 90], ["Experience", 95], ["Skills", 85]]} />
      </aside>
    </div>;
  }
  if (slug === "resume-builder") {
    return <div className="career-card-preview builder">
      <nav><span className="active"><AppIcon name="file" size={13} /> Content</span><span><AppIcon name="listCheck" size={13} /> Sections</span><span><AppIcon name="palette-bold-duotone" size={13} /> Style</span></nav>
      <article>
        <strong>AYESHA KHAN</strong><small>PRODUCT DESIGNER</small>
        <h5>Experience</h5>
        <ul>{resumeLines.map((line) => <li key={line}>{line}</li>)}</ul>
        <h5>Skills</h5>
        <footer><span>Figma</span><span>Research</span><span>Design systems</span></footer>
      </article>
    </div>;
  }
  if (slug === "job-description-matcher") {
    return <div className="career-card-preview matcher">
      <ScoreDial value={81} label="role alignment" tone="green" suffix="%" />
      <MatchBars rows={[["Skills", 88], ["Experience", 76], ["Keywords", 69]]} />
    </div>;
  }
  if (slug === "cv-builder") {
    return <div className="career-card-preview document">
      <article>
        <strong>DR. HIRA MAHMOOD</strong><small>RESEARCH SCIENTIST</small>
        <h5>Publications</h5>
        <ul><li>14 peer-reviewed papers, 320 citations.</li><li>Principal investigator on two grants.</li></ul>
        <h5>Education</h5>
        <ul><li>PhD Computer Science · 2022</li></ul>
      </article>
      <span>2 pages</span>
    </div>;
  }
  if (slug === "ats-resume-templates") {
    return <div className="career-card-preview templates">
      {["Classic", "Modern", "Compact"].map((name, index) => (
        <article key={name} className={index === 1 ? "selected" : undefined}>
          <i /><i /><i />
          <small>{name}</small>
        </article>
      ))}
    </div>;
  }
  if (slug === "cover-letter-builder") {
    return <div className="career-card-preview letter">
      <strong>Dear Hiring Team,</strong>
      <p>I am applying for the Product Designer role. In my current position I led a checkout redesign that improved completion by 18%.</p>
      <p>I would welcome the chance to bring that same research-led approach to your team.</p>
      <small>Sincerely, Sara Ahmed</small>
    </div>;
  }
  if (slug === "achievement-bullet-generator") {
    return <div className="career-card-preview bullets">
      <em>Before</em>
      <span className="weak"><AppIcon name="close" size={13} /> Responsible for onboarding</span>
      <em>After</em>
      <span><AppIcon name="check" size={14} /> Led onboarding redesign across 3 squads</span>
      <span><AppIcon name="check" size={14} /> Improved activation 18% in one quarter</span>
    </div>;
  }
  if (slug === "linkedin-profile-optimizer") {
    return <div className="career-card-preview profile">
      <header><i>BR</i><span><strong>Bilal Raza</strong><small>Data Analyst · Dashboards · SQL</small></span></header>
      <p>I turn messy operational data into dashboards teams actually use. Currently reporting on retention for 40+ stores.</p>
      <footer><span>SQL</span><span>Power BI</span><span>Python</span></footer>
    </div>;
  }
  return <div className="career-card-preview interview">
    <span><b>12</b><small>Behavioral</small></span>
    <span><b>8</b><small>Role-specific</small></span>
    <span><b>4</b><small>STAR stories</small></span>
    <p>&ldquo;Walk me through a project that best shows your judgement.&rdquo;</p>
  </div>;
}

function ResumePreview() {
  return <article className="career-resume-preview" aria-label="Product Designer resume preview">
    <header><div><h3>Ayesha Khan</h3><strong>Product Designer</strong></div><p>Lahore, Pakistan · ayesha@example.com</p></header>
    <section><h4>Summary</h4><p>Product designer creating accessible SaaS workflows through research, systems thinking, and close product collaboration.</p></section>
    <section><h4>Experience</h4><div className="resume-role"><strong>Senior Product Designer</strong><small>2021—Present</small></div><p>Led a checkout redesign that improved completion by 18%.</p><p>Built a shared design system used by six product squads.</p><p>Reduced usability issues by 32% through monthly research.</p></section>
    <section><h4>Skills</h4><div className="resume-skills"><span>Product strategy</span><span>Figma</span><span>User research</span><span>Design systems</span><span>Accessibility</span></div></section>
    <section><h4>Education</h4><p>BS Computer Science · University of Lahore</p></section>
  </article>;
}

function ScoreRing({ score, label }: { score: number; label: string }) {
  return <ScoreDial value={score} label={label} />;
}

/* `id` matters: the sections carry aria-labelledby pointing at these headings,
   and without it those references resolved to nothing. */
function SectionHeading({ id, kicker, title, copy }: { id?: string; kicker: string; title: string; copy: string }) {
  return <header className="career-clean-heading"><span>{kicker}</span><h2 id={id}>{title}</h2><p>{copy}</p></header>;
}

export function CareerStudioExperience({ tools }: { tools: ToolDefinition[] }) {
  const router = useRouter();
  // The onboarding screen is the canonical Career Studio entry point. A profile
  // saved in this browser should prefill setup, but must not silently send users
  // back to the legacy command-center design.
  const entryState = "start" as const;
  const [query, setQuery] = useState("");
  const [activeStage, setActiveStage] = useState<CareerStage>("all");
  const [auditTab, setAuditTab] = useState<"resume" | "job">("resume");
  const [auditOptions, setAuditOptions] = useState<AuditOption[]>(["readability", "keywords"]);
  const [auditScore, setAuditScore] = useState(86);
  const [auditNotice, setAuditNotice] = useState("Preview guidance based on the sample resume and role.");
  const [interviewCategory, setInterviewCategory] = useState<InterviewCategory>("Leadership");
  const [starEvidence, setStarEvidence] = useState<string[]>(["Situation", "Task"]);
  const [faqOpen, setFaqOpen] = useState(0);
  const [primaryTask, setPrimaryTask] = useState("resume");

  const sortedTools = useMemo(() => [...tools].sort((a, b) => toolOrder.indexOf(a.slug) - toolOrder.indexOf(b.slug)), [tools]);
  const filteredTools = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return sortedTools.filter((tool) => {
      const matchesStage = activeStage === "all" || stageBySlug[tool.slug] === activeStage;
      const matchesQuery = !normalized || `${tool.title} ${tool.description}`.toLowerCase().includes(normalized);
      return matchesStage && matchesQuery;
    });
  }, [activeStage, query, sortedTools]);

  const progress = Math.round((starEvidence.length / 4) * 100);

  function finishCareerSetup() {
    router.push("/tools/career/resume-builder");
  }

  if (entryState === "start") {
    return <CareerStudioStart onComplete={finishCareerSetup} />;
  }

  function toggleAuditOption(option: AuditOption) {
    setAuditOptions((current) => current.includes(option) ? current.filter((item) => item !== option) : [...current, option]);
  }

  function runAudit() {
    const nextScore = Math.min(94, 68 + auditOptions.length * 7 + (auditTab === "job" ? 4 : 0));
    setAuditScore(nextScore);
    setAuditNotice(`${auditOptions.length || 1} analysis areas refreshed for the sample ${auditTab === "job" ? "job description" : "resume"}.`);
  }

  function toggleEvidence(label: string) {
    setStarEvidence((current) => current.includes(label) ? current.filter((item) => item !== label) : [...current, label]);
  }

  function startCareerTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const routeByTask: Record<string, string> = {
      resume: "/tools/career/resume-builder",
      ats: "/tools/career/ats-resume-checker",
      match: "/tools/career/job-description-matcher",
      interview: "/tools/career/interview-prep-studio",
    };
    router.push(routeByTask[primaryTask]);
  }

  return <div className="career-studio-clean">
    <section className="career-clean-hero page-shell" aria-labelledby="career-studio-title">
      <Reveal className="career-clean-hero-copy">
        <span className="career-clean-kicker">Career Studio · 9 focused workspaces</span>
        <h1 id="career-studio-title">Build a stronger application, step by step.</h1>
        <p>Create ATS-readable documents, tailor your evidence, and prepare for interviews without invented achievements or fake guarantees.</p>
        <div className="career-hero-actions">
          <span className="career-hero-actions-label">What do you want to do?</span>
          <div>
            {heroQuickStarts.map((action) => (
              <Link href={action.href} key={action.href}>
                <span><AppIcon name={action.icon} size={19} /></span>
                <b>{action.label}<small>{action.hint}</small></b>
                <AppIcon name="arrowRight" size={15} />
              </Link>
            ))}
          </div>
        </div>
        <div className="career-hero-proof"><span><AppIcon name="fileCheck" size={18} /><b>Editable results</b><small>DOCX and useful reports</small></span><span><AppIcon name="search" size={18} /><b>Traceable guidance</b><small>See why each suggestion appears</small></span><span><AppIcon name="shield" size={18} /><b>Evidence first</b><small>Your claims stay yours</small></span></div>
      </Reveal>

      <Reveal className="career-command-center" delay={0.08}>
        <header><div><strong>Your career command center</strong><small>Start with the next useful step.</small></div><Link href="/tools/career/ats-resume-checker">Open ATS checker <AppIcon name="arrowRight" size={15} /></Link></header>
        <div className="career-command-grid">
          <aside className="career-command-score"><ScoreRing score={86} label="readiness" /><strong>Strong foundation</strong><p>Review two impact statements before applying.</p><div><span><AppIcon name="check" size={14} /> Skills match</span><span><AppIcon name="check" size={14} /> Clear structure</span><span className="review"><AppIcon name="warning" size={14} /> Impact depth</span></div></aside>
          <section className="career-command-checklist"><h2>Application checklist</h2><span><i><AppIcon name="fileCheck" size={18} /></i><b>Resume</b><small>Ready to tailor</small><em><AppIcon name="check" size={15} /></em></span><span><i><AppIcon name="clipboard" size={18} /></i><b>ATS match</b><small>86 guidance score</small><em><AppIcon name="check" size={15} /></em></span><span><i><AppIcon name="mail" size={18} /></i><b>Cover letter</b><small>Needs role context</small><em>Next</em></span><span><i><AppIcon name="handshake" size={18} /></i><b>Interview plan</b><small>Not started</small><em>Later</em></span></section>
          <div className="career-command-document"><ResumePreview /><footer><span><AppIcon name="sparkle" size={15} /> Next best action</span><b>Strengthen two measurable outcomes.</b><Link href="/tools/career/achievement-bullet-generator">Improve bullets</Link></footer></div>
        </div>
      </Reveal>
    </section>

    <section className="career-tools-section page-shell" id="career-tools" aria-labelledby="career-tools-title">
      <SectionHeading id="career-tools-title" kicker="Focused workspaces" title="Choose your next career move." copy="Start with the outcome you need. Every workspace has task-specific inputs, a meaningful preview, and a usable result." />
      <div className="career-journey-clean" role="tablist" aria-label="Filter Career Studio tools by stage">
        {careerStages.map((stage) => (
          <button type="button" role="tab" key={stage.id} aria-selected={activeStage === stage.id} className={activeStage === stage.id ? "active" : undefined} onClick={() => setActiveStage(stage.id)}>
            <i>{stage.number}</i>
            <span><b>{stage.title}</b><small>{stage.copy}</small></span>
          </button>
        ))}
      </div>
      <label className="career-tools-search"><AppIcon name="searchBar" size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search nine career tools…" aria-label="Search Career Studio tools" />{query ? <button type="button" onClick={() => setQuery("")} aria-label="Clear Career Studio search"><AppIcon name="close" size={17} /></button> : null}</label>
      <p className="career-tools-count" aria-live="polite">
        {filteredTools.length === sortedTools.length
          ? `Showing all ${sortedTools.length} workspaces`
          : `${filteredTools.length} of ${sortedTools.length} workspaces${activeStage === "all" ? "" : ` in ${stageTitleById.get(activeStage)}`}`}
      </p>
      {filteredTools.length ? <div className={`career-tools-grid ${activeStage !== "all" || query ? "filtered" : ""}`} aria-live="polite">
        {filteredTools.map((tool, index) => {
          const importance = tool.slug === "ats-resume-checker" ? "primary" : ["resume-builder", "job-description-matcher"].includes(tool.slug) ? "secondary" : "compact";
          return <MotionCard className={`career-tool-card ${importance}`} key={tool.slug} delay={Math.min(index * 0.035, 0.2)}><Link href={toolHref(tool)} data-stage={stageBySlug[tool.slug]}><header><span><AppIcon name={getToolIcon(tool)} size={20} /></span><div><small>{stageTitleById.get(stageBySlug[tool.slug])}</small><h3>{tool.title}</h3></div><AppIcon name="arrowRight" size={17} /></header><CareerToolPreview slug={tool.slug} /><p>{tool.description}</p><footer>Open workspace <span>{tool.action}</span></footer></Link></MotionCard>;
        })}
      </div> : <div className="career-empty"><AppIcon name="search" size={30} /><h3>No matching career workspace</h3><p>Try a broader task or show the complete studio.</p><button type="button" onClick={() => { setQuery(""); setActiveStage("all"); }}>Show all nine tools</button></div>}
    </section>

    <section className="career-audit-section page-shell" aria-labelledby="career-audit-title">
      <SectionHeading id="career-audit-title" kicker="Interactive example" title="Know what to fix before you apply." copy="Compare the evidence in your resume with the structure and language of the role. Scores are guidance, never guarantees." />
      <div className="career-audit-workbench">
        <aside className="career-audit-controls">
          <div className="career-audit-tabs" role="tablist" aria-label="ATS audit sample input"><button type="button" role="tab" aria-selected={auditTab === "resume"} onClick={() => setAuditTab("resume")}><AppIcon name="file" size={17} /> Resume</button><button type="button" role="tab" aria-selected={auditTab === "job"} onClick={() => setAuditTab("job")}><AppIcon name="clipboard" size={17} /> Job description</button></div>
          <label>Target role<input value="Product Designer" readOnly /></label>
          <section className="career-sample-input"><header><AppIcon name={auditTab === "resume" ? "fileCheck" : "clipboard"} size={18} /><strong>{auditTab === "resume" ? "Ayesha-Khan-Resume.docx" : "Product-Designer-Role.txt"}</strong></header><p>{auditTab === "resume" ? "Product designer with experience in SaaS, research, design systems, and accessible workflows." : "Seeking a Product Designer experienced in research, accessibility, prototyping, design systems, and cross-functional delivery."}</p></section>
          <fieldset><legend>Honest analysis</legend>{(["readability", "keywords", "alignment"] as AuditOption[]).map((option) => <label key={option}><input type="checkbox" checked={auditOptions.includes(option)} onChange={() => toggleAuditOption(option)} /><span><b>{option === "readability" ? "ATS readability" : option === "keywords" ? "Keyword match" : "Experience alignment"}</b><small>{option === "readability" ? "Structure and formatting" : option === "keywords" ? "Language from the target role" : "Relevance of your evidence"}</small></span></label>)}</fieldset>
          <button className="career-run-audit" type="button" onClick={runAudit}><AppIcon name="search" size={18} /> Run sample audit</button><p className="career-audit-notice" aria-live="polite">{auditNotice}</p>
        </aside>
        <ResumePreview />
        <aside className="career-audit-insights"><header><div><h3>ATS readiness</h3><p>Guidance for this sample role.</p></div><ScoreRing score={auditScore} label="guidance" /></header><section><h4>Section coverage</h4>{[["Contact", 100],["Summary", 90],["Experience", 95],["Education", 100],["Skills", 85]].map(([label, value]) => <span key={String(label)}><small>{label}</small><i><b style={{ width: `${value}%` }} /></i><em>{value}%</em></span>)}</section><section className="career-keywords matched"><h4><AppIcon name="check" size={16} /> Matched</h4><div><span>product design</span><span>user research</span><span>prototyping</span><span>design systems</span><span>Figma</span></div></section><section className="career-keywords review"><h4><AppIcon name="warning" size={16} /> Review next</h4><div><span>accessibility outcomes</span><span>stakeholder alignment</span></div></section><section className="career-top-recommendation"><h4><AppIcon name="sparkle" size={16} /> Prioritized recommendation</h4><p>Add one truthful accessibility result and clarify your role in cross-functional decisions.</p></section></aside>
        <footer><span><AppIcon name="shield" size={17} /> This sample audit explains its inputs and limits.</span><Link href="/tools/career/resume-builder">Edit a resume</Link><Link className="primary" href="/tools/career/ats-resume-checker">Open full ATS checker <AppIcon name="arrowRight" size={15} /></Link></footer>
      </div>
    </section>

    <section className="career-interview-section page-shell" aria-labelledby="career-interview-title">
      <SectionHeading id="career-interview-title" kicker="Interview preparation" title="Prepare with your own evidence." copy="Turn real experience into organized STAR stories, role-specific practice, and a clear priority list." />
      <div className="career-interview-layout">
        <div className="career-interview-workbench"><header><div><strong>Interview Prep Studio</strong><small>Product Manager · sample plan</small></div><span><b style={{ width: `${progress}%` }} /></span><em>{progress}% ready</em></header><div className="career-interview-grid"><aside><strong>Question categories</strong>{(Object.keys(interviewQuestions) as InterviewCategory[]).map((category) => <button key={category} type="button" className={interviewCategory === category ? "active" : ""} onClick={() => setInterviewCategory(category)}><AppIcon name={category === "Leadership" ? "handshake" : category === "Strategy" ? "slider" : category === "Execution" ? "check" : "magic"} size={16} />{category}<small>{category === "Leadership" ? 8 : category === "Strategy" ? 7 : category === "Execution" ? 8 : 6}</small></button>)}</aside><main><span>Sample question</span><h3>{interviewQuestions[interviewCategory]}</h3><strong>Your STAR evidence</strong><div className="career-star-grid">{[["Situation","Set the context"],["Task","Explain your responsibility"],["Action","Detail the steps you took"],["Result","Share the outcome"]].map(([label, copy]) => <button key={label} type="button" aria-pressed={starEvidence.includes(label)} onClick={() => toggleEvidence(label)}><i>{label.charAt(0)}</i><b>{label}</b><small>{copy}</small><em>{starEvidence.includes(label) ? "Complete" : "Add evidence"}</em></button>)}</div></main><aside className="career-priorities"><strong>Practice priorities</strong><span><i>1</i><b>{interviewCategory}</b><small>Strengthen a concrete result.</small></span><span><i>2</i><b>Strategy</b><small>Clarify the trade-off you made.</small></span><span><i>3</i><b>Communication</b><small>Make your role unmistakable.</small></span><Link href="/tools/career/interview-prep-studio">Open full practice plan</Link></aside></div></div>
        <aside className="career-evidence-principles"><h3>Evidence-first guidance</h3><p>Support that keeps your story honest and useful.</p><article><span><AppIcon name="shield" size={22} /></span><div><strong>Your claims stay yours</strong><p>You provide the evidence. The tools help organize, clarify, and communicate it.</p></div></article><article><span><AppIcon name="fileCheck" size={22} /></span><div><strong>No invented achievements</strong><p>Suggestions never create experience, metrics, or responsibilities you did not provide.</p></div></article><article><span><AppIcon name="warning" size={22} /></span><div><strong>No score guarantees</strong><p>Readiness scores explain patterns; they do not promise interviews or hiring outcomes.</p></div></article></aside>
      </div>
    </section>

    <section className="career-faq-section page-shell" aria-labelledby="career-faq-title"><header><span>Common questions</span><h2 id="career-faq-title">Clear answers before you start.</h2></header><div>{[
      ["Is my career data private?", "Each workspace explains whether processing happens in your browser or temporarily on the server. No public profile is created."],
      ["Do the tools write fake achievements?", "No. Career results are shaped from the experience and evidence you provide, and editable placeholders are labeled clearly."],
      ["Is an ATS score guaranteed?", "No. ATS checks are transparent guidance based on structure, wording, and the job description you provide—not a hiring prediction."],
      ["Can I export my documents?", "Resume, CV, template, and cover-letter workspaces provide editable document results with the supported output clearly shown."],
    ].map(([question, answer], index) => <article key={question}><button type="button" aria-expanded={faqOpen === index} onClick={() => setFaqOpen(faqOpen === index ? -1 : index)}><span>{question}</span><AppIcon name={faqOpen === index ? "close" : "add"} size={19} /></button>{faqOpen === index ? <p>{answer}</p> : null}</article>)}</div></section>

    <section className="career-final-cta page-shell" aria-labelledby="career-final-title"><div><span>Start with one useful outcome</span><h2 id="career-final-title">What do you want to improve?</h2><p>Pick the task you want to get done and we’ll open the right workspace.</p></div><form onSubmit={startCareerTask}><label>Primary task<select value={primaryTask} onChange={(event) => setPrimaryTask(event.target.value)}><option value="resume">Build my resume</option><option value="ats">Check ATS readiness</option><option value="match">Match a job description</option><option value="interview">Prepare for interviews</option></select></label><button type="submit">Open workspace <AppIcon name="arrowRight" size={16} /></button><small>Each workspace opens with a sample you can replace.</small></form></section>
  </div>;
}
