"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AppIcon } from "./AppIcon";
import { CareerStudioSidebar } from "./CareerStudioSidebar";
import {
  blankCareerProfile,
  sampleCareerProfile,
  readCareerProfile,
  saveCareerProfile,
  type CareerGoal,
  type CareerProfile,
  type CareerStartSource,
} from "../lib/careerProfileStore";

// Keep these exports for older Career Studio imports while the shared store is
// the single source of truth for every career screen.
export { CAREER_PROFILE_STORAGE_KEY, readCareerProfile, saveCareerProfile } from "../lib/careerProfileStore";
export type { CareerGoal, CareerProfile, CareerStartSource } from "../lib/careerProfileStore";

type CareerStudioStartProps = {
  onComplete: (profile: CareerProfile) => void;
};

const sourceChoices: Array<{ id: CareerStartSource; title: string; copy: string; icon: string }> = [
  { id: "import", title: "Import an existing resume", copy: "DOCX, PDF, or paste text", icon: "fileCheck" },
  { id: "scratch", title: "Start from scratch", copy: "Build your profile step by step", icon: "magic" },
  { id: "sample", title: "Use a sample profile", copy: "Explore the studio with realistic data", icon: "userCheck" },
];

const goalChoices: Array<{ id: CareerGoal; title: string; icon: string }> = [
  { id: "new-job", title: "Get a new job", icon: "briefcase" },
  { id: "change-careers", title: "Change careers", icon: "arrowRight" },
  { id: "academic", title: "Academic CV", icon: "book" },
  { id: "creative", title: "Creative portfolio", icon: "sparkle" },
];

export function CareerStudioStart({ onComplete }: CareerStudioStartProps) {
  const [profile, setProfile] = useState<CareerProfile>(blankCareerProfile);
  const [progressOpen, setProgressOpen] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readCareerProfile();
      if (saved) setProfile(saved);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const completion = useMemo(() => {
    const checks = [profile.goal, profile.fullName, profile.targetRole, profile.experience, profile.education, profile.skills];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [profile]);

  function updateProfile(field: keyof CareerProfile, value: string) {
    setProfile((current) => {
      const next = { ...current, [field]: value } as CareerProfile;
      saveCareerProfile(next);
      return next;
    });
  }

  function chooseSource(source: CareerStartSource) {
    if (source === "sample") {
      setProfile(sampleCareerProfile);
      saveCareerProfile(sampleCareerProfile);
      return;
    }
    setProfile((current) => {
      const next = { ...blankCareerProfile, goal: current.goal, source };
      saveCareerProfile(next);
      return next;
    });
    if (source === "import") fileInputRef.current?.click();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setProfile((current) => {
      const next = { ...current, source: "import" as CareerStartSource, sourceFileName: file.name };
      saveCareerProfile(next);
      return next;
    });
  }

  function complete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextProfile: CareerProfile = {
      ...profile,
      fullName: profile.fullName.trim(),
      targetRole: profile.targetRole.trim(),
      location: profile.location.trim(),
      email: profile.email.trim(),
      startedAt: new Date().toISOString(),
    };
    saveCareerProfile(nextProfile);
    onComplete(nextProfile);
  }

  function continueLater() {
    const nextProfile = { ...profile, source: "scratch" as CareerStartSource, startedAt: new Date().toISOString() };
    saveCareerProfile(nextProfile);
    onComplete(nextProfile);
  }

  return (
    <div className="career-start-screen">
      <CareerStudioSidebar active="home" className="career-start-sidebar">
        <div className="career-start-premium-card">
          <div><AppIcon name="sparkle" size={21} /><strong>Level up your career</strong></div>
          <p>Get expert tips and personalized guidance.</p>
          <Link href="/tools/career/interview-prep-studio">Explore Premium</Link>
        </div>
      </CareerStudioSidebar>

      <main className="career-start-main" id="career-start">
        <header className="career-start-topbar"><div><span>Career Studio</span><b>Step 1 of 4</b></div><span className="career-start-private"><AppIcon name="lock" size={16} /> Private in this browser</span></header>

        <form onSubmit={complete} className="career-start-form">
          <div className="career-start-heading"><h1>Build your career kit</h1><p>{"Start with your details once. We'll use them across your resume, CV, cover letter, LinkedIn profile, and interview plan. Build a stronger application, step by step."}</p></div>

          <div className="career-start-layout">
            <section className="career-start-content">
              <fieldset className="career-start-sources"><legend className="career-start-visually-hidden">Choose a starting point</legend><div className="career-start-source-grid">
                {sourceChoices.map((choice) => <button key={choice.id} type="button" className={profile.source === choice.id ? "selected" : ""} onClick={() => chooseSource(choice.id)} aria-pressed={profile.source === choice.id}><span className="career-start-choice-icon"><AppIcon name={choice.icon} size={21} /></span><span><strong>{choice.title}</strong><small>{choice.copy}</small>{choice.id === "import" ? <em>Recommended</em> : null}{choice.id === "import" && profile.sourceFileName ? <i>{profile.sourceFileName}</i> : null}</span><b className="career-start-radio" /></button>)}
              </div></fieldset>

              <section className="career-start-profile-card">
                <header><h2>Quick profile</h2><small>Everything is editable later</small></header>
                <div className="career-start-fields">
                  <label>Full name<input value={profile.fullName} onChange={(event) => updateProfile("fullName", event.target.value)} placeholder="Example: Alex Morgan" autoComplete="name" /></label>
                  <label>Target role<input value={profile.targetRole} onChange={(event) => updateProfile("targetRole", event.target.value)} placeholder="Example: Marketing Manager" /></label>
                  <label>Location<input value={profile.location} onChange={(event) => updateProfile("location", event.target.value)} placeholder="Example: San Francisco, CA" autoComplete="address-level2" /></label>
                  <label>Email<input type="email" value={profile.email} onChange={(event) => updateProfile("email", event.target.value)} placeholder="Example: alex.morgan@email.com" autoComplete="email" /></label>
                </div>
                <fieldset className="career-start-goals"><legend>{"What's your main goal?"}<small>Choose your next career move.</small></legend><div>{goalChoices.map((choice) => <button key={choice.id} type="button" className={profile.goal === choice.id ? "selected" : ""} onClick={() => updateProfile("goal", choice.id)} aria-pressed={profile.goal === choice.id}><span><AppIcon name={choice.icon} size={19} /></span><strong>{choice.title}</strong><b className="career-start-goal-radio" /></button>)}</div></fieldset>
                <section className="career-start-details" aria-labelledby="career-start-details-title">
                  <header><div><h3 id="career-start-details-title">Career details</h3><p>These details power your resume, CV, cover letter, and job match. Know what to fix before you apply.</p></div><span>Optional now</span></header>
                  <div className="career-start-details-grid">
                    <label className="career-start-field-wide">Professional summary<textarea value={profile.summary} onChange={(event) => updateProfile("summary", event.target.value)} rows={3} placeholder="A short, truthful introduction to your strengths and direction." /></label>
                    <label className="career-start-field-wide">Experience highlights<textarea value={profile.experience} onChange={(event) => updateProfile("experience", event.target.value)} rows={4} placeholder="Roles, employers, dates, and measurable achievements. Prepare with your own evidence. One item per line works well." /></label>
                    <label>Education<input value={profile.education} onChange={(event) => updateProfile("education", event.target.value)} placeholder="Degree, school, or relevant credential" /></label>
                    <label>Skills<input value={profile.skills} onChange={(event) => updateProfile("skills", event.target.value)} placeholder="Skills separated by commas" /></label>
                    <label>Phone<input type="tel" value={profile.phone} onChange={(event) => updateProfile("phone", event.target.value)} placeholder="+1 415 555 0198" autoComplete="tel" /></label>
                    <label>LinkedIn profile<input value={profile.linkedin} onChange={(event) => updateProfile("linkedin", event.target.value)} placeholder="linkedin.com/in/your-name" autoComplete="url" /></label>
                    <label className="career-start-field-wide">Portfolio or website<input value={profile.website} onChange={(event) => updateProfile("website", event.target.value)} placeholder="yourportfolio.com" autoComplete="url" /></label>
                  </div>
                </section>
              </section>
            </section>

            <aside className={`career-start-progress ${progressOpen ? "open" : "collapsed"}`}><header><button type="button" className="career-start-progress-toggle" onClick={() => setProgressOpen((current) => !current)} aria-expanded={progressOpen}><span>PROFILE COMPLETENESS</span><strong>{completion}%</strong><AppIcon name={progressOpen ? "arrowUp" : "arrowDown"} size={18} /></button><span className="career-start-progress-bar"><i style={{ width: `${Math.max(completion, 4)}%` }} /></span></header><ul><li className={profile.fullName ? "done" : ""}><i><AppIcon name="check" size={13} /></i><span>Name</span></li><li className={profile.targetRole ? "done" : ""}><i><AppIcon name="check" size={13} /></i><span>Target role</span></li><li className={profile.experience ? "done" : ""}><i><AppIcon name="check" size={13} /></i><span>Experience</span></li><li className={profile.education ? "done" : ""}><i><AppIcon name="check" size={13} /></i><span>Education</span></li><li className={profile.skills ? "done" : ""}><i><AppIcon name="check" size={13} /></i><span>Skills</span></li><li className={profile.email || profile.phone ? "done" : ""}><i><AppIcon name="check" size={13} /></i><span>Contact</span></li></ul><p><AppIcon name="magic" size={16} /> {"We'll guide you through the rest after setup."}<small>Scores are guidance, never guarantees.</small></p></aside>
          </div>

          <footer className="career-start-footer"><div className="career-start-footer-actions"><button type="button" className="career-start-later" onClick={continueLater}>{"I'll do this later"}</button><button type="submit" className="career-start-continue">Create my career kit <AppIcon name="arrowRight" size={17} /></button></div><span className="career-start-privacy"><AppIcon name="shield" size={18} /> No account needed. Your information stays on this device until you export or clear it.</span></footer>
        </form>
        <input ref={fileInputRef} className="career-start-file-input" type="file" accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={handleFileChange} aria-label="Import an existing resume" />
      </main>
    </div>
  );
}
