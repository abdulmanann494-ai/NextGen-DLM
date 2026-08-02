export const CAREER_PROFILE_STORAGE_KEY = "nextgen-career-profile-v2";
const CAREER_PROFILE_EVENT = "nextgen-career-profile-change";

export type CareerGoal = "new-job" | "change-careers" | "academic" | "creative";
export type CareerStartSource = "import" | "scratch" | "sample";

export type CareerProfile = {
  fullName: string;
  targetRole: string;
  location: string;
  email: string;
  phone: string;
  linkedin: string;
  website: string;
  summary: string;
  goal: CareerGoal;
  source: CareerStartSource;
  sourceFileName?: string;
  experience: string;
  education: string;
  skills: string;
  startedAt?: string;
};

export const blankCareerProfile: CareerProfile = {
  fullName: "",
  targetRole: "",
  location: "",
  email: "",
  phone: "",
  linkedin: "",
  website: "",
  summary: "",
  goal: "new-job",
  source: "import",
  experience: "",
  education: "",
  skills: "",
};

export const sampleCareerProfile: CareerProfile = {
  fullName: "Alex Morgan",
  targetRole: "Marketing Manager",
  location: "San Francisco, CA",
  email: "alex.morgan@email.com",
  phone: "(415) 555-0198",
  linkedin: "linkedin.com/in/alexmorgan",
  website: "alexmorgan.com",
  summary: "Results-driven marketing manager with 6+ years of experience building data-informed campaigns and leading cross-functional teams.",
  goal: "new-job",
  source: "sample",
  experience: "Led multi-channel campaigns that increased qualified leads by 45%.",
  education: "Bachelor of Science in Business Administration",
  skills: "Digital Marketing, Campaign Management, Analytics, Content Strategy",
};

type CareerProfileListener = () => void;
const listeners = new Set<CareerProfileListener>();

export function readCareerProfile(): CareerProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CAREER_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CareerProfile>;
    if (!parsed || typeof parsed !== "object") return null;
    return { ...blankCareerProfile, ...parsed };
  } catch {
    return null;
  }
}

export function subscribeCareerProfile(listener: CareerProfileListener) {
  listeners.add(listener);
  if (typeof window === "undefined") return () => listeners.delete(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === CAREER_PROFILE_STORAGE_KEY || event.key === null) listener();
  };
  const onLocalChange = () => listener();
  window.addEventListener("storage", onStorage);
  window.addEventListener(CAREER_PROFILE_EVENT, onLocalChange);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CAREER_PROFILE_EVENT, onLocalChange);
  };
}

export function saveCareerProfile(profile: CareerProfile) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CAREER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    listeners.forEach((listener) => listener());
    window.dispatchEvent(new Event(CAREER_PROFILE_EVENT));
  } catch {
    // Private browsing or a blocked storage policy should not stop the form.
  }
}

const valueText = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));

/** Fill a career tool without replacing its operation-specific defaults. */
export function mergeCareerProfileValues<T extends Record<string, string | number | boolean>>(values: T, profile: CareerProfile | null) {
  if (!profile) return values;
  const next = { ...values } as Record<string, string | number | boolean>;
  const mapped: Record<string, string> = {
    fullName: profile.fullName,
    targetRole: profile.targetRole,
    location: profile.location,
    email: profile.email,
    phone: profile.phone,
    linkedin: profile.linkedin,
    website: profile.website,
    summary: profile.summary,
    experience: profile.experience,
    education: profile.education,
    skills: profile.skills,
    achievements: profile.experience,
    about: profile.summary,
    headline: profile.targetRole,
    duty: profile.experience.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)[0] ?? "",
  };
  for (const [key, value] of Object.entries(mapped)) {
    if (value && Object.prototype.hasOwnProperty.call(next, key)) next[key] = value;
  }
  if (Object.prototype.hasOwnProperty.call(next, "resumeText") && (profile.fullName || profile.summary || profile.experience || profile.skills)) {
    next.resumeText = [profile.fullName, profile.targetRole, profile.summary, profile.skills, profile.experience, profile.education].filter(Boolean).join("\n");
  }
  return next as T;
}

/** Apply edits from a career tool back to the shared browser profile. */
export function profileFromCareerValues(values: Record<string, string | number | boolean>, existing: CareerProfile | null = readCareerProfile()) {
  const next = { ...(existing ?? blankCareerProfile) };
  const direct = ["fullName", "targetRole", "location", "email", "phone", "linkedin", "website", "summary", "experience", "education", "skills"] as const;
  for (const key of direct) {
    if (Object.prototype.hasOwnProperty.call(values, key)) next[key] = valueText(values[key]);
  }
  if (Object.prototype.hasOwnProperty.call(values, "achievements")) next.experience = valueText(values.achievements);
  if (Object.prototype.hasOwnProperty.call(values, "about")) next.summary = valueText(values.about);
  if (Object.prototype.hasOwnProperty.call(values, "headline")) next.targetRole = valueText(values.headline);
  if (Object.prototype.hasOwnProperty.call(values, "duty")) next.experience = valueText(values.duty);
  return next;
}
