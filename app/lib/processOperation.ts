import {
  getYoutubeId,
  normalizeFacebookUrl,
  normalizeInstagramUrl,
  normalizeTikTokUrl,
  normalizeXPostUrl,
  requireHttpsUrl,
} from "./socialUrls";

export type Values = Record<string, string | number | boolean | undefined>;
export type OperationResult = {
  text: string;
  details?: string[];
  data?: unknown;
  fileName?: string;
  mimeType?: string;
};

const lorem = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet.",
  "Praesent commodo cursus magna, vel scelerisque nisl consectetur.",
  "Donec ullamcorper nulla non metus auctor fringilla.",
  "Cras mattis consectetur purus sit amet fermentum.",
];

const stopWords = new Set(
  "a an and are as at be but by for from has have he her his i in is it its me my of on or our she that the their them they this to was we were will with you your".split(
    " ",
  ),
);

function asText(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function asNumber(value: unknown, label = "value") {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`Enter a valid ${label}.`);
  return number;
}

function formatNumber(value: number, digits = 2) {
  return value.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function titleCase(value: string) {
  return value.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function sentenceCase(value: string) {
  const lower = value.toLowerCase();
  return lower.replace(/(^\s*\w|[.!?]\s+\w)/g, (letter) =>
    letter.toUpperCase(),
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function textStats(text: string) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const sentences = text.split(/[.!?]+/).filter((part) => part.trim()).length;
  return [
    `${words} words`,
    `${text.length} characters`,
    `${sentences} sentences`,
    `${Math.max(1, Math.ceil(words / 220))} min read`,
  ];
}

function parseDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid date.");
  return date;
}

function calculateAge(birth: Date, target: Date) {
  if (birth > target)
    throw new Error("Date of birth must be before the calculation date.");
  let years = target.getFullYear() - birth.getFullYear();
  let months = target.getMonth() - birth.getMonth();
  let days = target.getDate() - birth.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(target.getFullYear(), target.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = Math.floor(
    (target.getTime() - birth.getTime()) / 86_400_000,
  );
  const nextBirthday = new Date(
    target.getFullYear(),
    birth.getMonth(),
    birth.getDate(),
  );
  if (nextBirthday <= target)
    nextBirthday.setFullYear(nextBirthday.getFullYear() + 1);
  return {
    years,
    months,
    days,
    totalDays,
    untilBirthday: Math.ceil(
      (nextBirthday.getTime() - target.getTime()) / 86_400_000,
    ),
    nextBirthday: nextBirthday.toISOString().slice(0, 10),
  };
}

function securePassword(length: number, values: Values = {}) {
  const size = Math.min(128, Math.max(8, Math.round(length)));
  const excludeAmbiguous = values.passwordExcludeAmbiguous !== false;
  const groups = [
    values.passwordUppercase !== false
      ? excludeAmbiguous
        ? "ABCDEFGHJKLMNPQRSTUVWXYZ"
        : "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
      : "",
    values.passwordLowercase !== false
      ? excludeAmbiguous
        ? "abcdefghijkmnopqrstuvwxyz"
        : "abcdefghijklmnopqrstuvwxyz"
      : "",
    values.passwordNumbers !== false
      ? excludeAmbiguous
        ? "23456789"
        : "0123456789"
      : "",
    values.passwordSymbols !== false ? "!@#$%^&*_-+=" : "",
  ].filter(Boolean);
  if (!groups.length) throw new Error("Choose at least one character set.");
  const alphabet = groups.join("");
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  if (values.passwordPronounceable) {
    const consonants = "bcdfghjkmnpqrstvwxyz";
    const vowels = "aeiou";
    return Array.from(bytes, (byte, index) => {
      if (index && index % 7 === 0 && values.passwordNumbers !== false)
        return "23456789"[byte % 8];
      const source = index % 2 ? vowels : consonants;
      let character = source[byte % source.length];
      if (values.passwordUppercase !== false && index % 5 === 0)
        character = character.toUpperCase();
      return character;
    }).join("");
  }
  const output = Array.from(
    bytes,
    (byte) => alphabet[byte % alphabet.length],
  );
  groups.forEach((group, index) => {
    output[index % size] = group[bytes[(index + 3) % bytes.length] % group.length];
  });
  return output.join("");
}

function parseCsvRow(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else cell += character;
  }
  cells.push(cell.trim());
  return cells;
}

function parseCsv(input: string) {
  return input
    .replace(/\r/g, "")
    .split("\n")
    .filter((line) => line.trim())
    .map(parseCsvRow);
}

function csvCell(value: unknown) {
  const text = asText(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function delimitedCell(value: unknown, delimiter: string) {
  const text = asText(value);
  return text.includes(delimiter) || /["\n]/.test(text)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

function inferValue(value: string) {
  const trimmed = value.trim();
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return Number(trimmed);
  if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === "true";
  if (/^null$/i.test(trimmed)) return null;
  return value;
}

function assignNested(
  target: Record<string, unknown>,
  path: string,
  value: unknown,
) {
  const parts = path
    .split(".")
    .map((part) => part.trim())
    .filter(Boolean);
  let current = target;
  parts.forEach((part, index) => {
    if (index === parts.length - 1) current[part] = value;
    else {
      const next = current[part];
      if (!next || typeof next !== "object" || Array.isArray(next))
        current[part] = {};
      current = current[part] as Record<string, unknown>;
    }
  });
}

function flattenObject(
  value: Record<string, unknown>,
  prefix = "",
  output: Record<string, unknown> = {},
) {
  Object.entries(value).forEach(([key, item]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (item && typeof item === "object" && !Array.isArray(item))
      flattenObject(item as Record<string, unknown>, path, output);
    else output[path] = Array.isArray(item) ? JSON.stringify(item) : item;
  });
  return output;
}

function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonKeys);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortJsonKeys(item)]),
    );
  return value;
}

function rgbToHsl(red: number, green: number, blue: number) {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let hue = 0;
  let saturation = 0;
  const lightness = (max + min) / 2;
  if (max !== min) {
    const delta = max - min;
    saturation =
      lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    hue =
      max === r
        ? (g - b) / delta + (g < b ? 6 : 0)
        : max === g
          ? (b - r) / delta + 2
          : (r - g) / delta + 4;
    hue /= 6;
  }
  return [
    Math.round(hue * 360),
    Math.round(saturation * 100),
    Math.round(lightness * 100),
  ];
}

function colorLuminance(red: number, green: number, blue: number) {
  const channels = [red, green, blue].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function uuidV7() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let timestamp = Date.now();
  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = timestamp & 0xff;
    timestamp = Math.floor(timestamp / 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character]!,
  );
}

function markdownToHtml(
  input: string,
  options: { sanitize?: boolean; fullDocument?: boolean; theme?: string } = {},
) {
  const escaped = (
    options.sanitize === false ? input : escapeHtml(input)
  ).replace(/\r/g, "");
  const inline = (line: string) =>
    line
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`(.+?)`/g, "<code>$1</code>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');
  const lines = escaped.split("\n");
  const html: string[] = [];
  let listOpen = false;
  for (const line of lines) {
    if (/^[-*]\s+/.test(line)) {
      if (!listOpen) html.push("<ul>");
      listOpen = true;
      html.push(`<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)/);
    if (heading)
      html.push(
        `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`,
      );
    else if (line.trim()) html.push(`<p>${inline(line)}</p>`);
  }
  if (listOpen) html.push("</ul>");
  const body = html.join("\n");
  if (options.fullDocument === false) return body;
  const theme = options.theme || "clean";
  const styles =
    theme === "dark"
      ? "body{background:#0b1735;color:#eaf3ff;font:17px system-ui;line-height:1.7;max-width:760px;margin:48px auto;padding:32px}code{background:#17264d;padding:3px 6px;border-radius:6px}a{color:#83e8c5}"
      : theme === "editorial"
        ? "body{color:#1d2433;font:18px Georgia,serif;line-height:1.8;max-width:720px;margin:56px auto;padding:30px}h1,h2,h3{line-height:1.15}a{color:#7b3ff2}"
        : "body{color:#0b1735;font:16px system-ui;line-height:1.65;max-width:760px;margin:48px auto;padding:32px}h1,h2,h3{color:#0aa36c}code{background:#eff7f4;padding:3px 6px;border-radius:6px}";
  return `<!doctype html><html><head><meta charset="utf-8"><title>Converted Markdown</title><style>${styles}</style></head><body>${body}</body></html>`;
}

function decodeBase64Url(value: string) {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function topicWords(value: string) {
  return (
    value
      .toLowerCase()
      .match(/[a-z0-9]+/g)
      ?.filter((word) => word.length > 1) ?? ["ideas"]
  );
}

function socialTags(topic: string, count: number) {
  const words = topicWords(topic);
  const base = words.join("");
  const candidates = [
    base,
    ...words,
    `${base}tips`,
    `${base}ideas`,
    `${base}daily`,
    `${base}guide`,
    `${base}community`,
    `learn${base}`,
    `try${base}`,
    `smart${base}`,
    `${words[0]}workflow`,
    `${words[0]}inspiration`,
    "productivity",
    "creatortips",
    "digitaltools",
    "worksmarter",
    "howto",
    "tutorial",
    "growthtips",
    "smallbusiness",
  ];
  return [...new Set(candidates.filter(Boolean))]
    .slice(0, Math.min(30, Math.max(5, count)))
    .map((tag) => `#${tag.replace(/[^a-z0-9]/g, "")}`)
    .join(" ");
}

const careerStopWords = new Set(
  "about across after also an and are as at be been being but by can company do for from has have how in into is it job more most of on or our role that the their this to using we will with work you your years".split(
    " ",
  ),
);

function careerKeywords(value: unknown, limit = 24) {
  const counts = new Map<string, number>();
  const words = asText(value).toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) ?? [];
  words.forEach((word) => {
    const normalized = word.replace(/^[.-]+|[.-]+$/g, "");
    if (!normalized || careerStopWords.has(normalized)) return;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  });
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, limit)
    .map(([keyword]) => keyword);
}

function includesCareerTerm(haystack: string, term: string) {
  const normalized = haystack.toLowerCase();
  return normalized.includes(term.toLowerCase());
}

function careerMatch(resume: string, jobDescription: string) {
  const requirements = careerKeywords(jobDescription);
  const matched = requirements.filter((term) => includesCareerTerm(resume, term));
  const missing = requirements.filter((term) => !includesCareerTerm(resume, term));
  const coverage = requirements.length
    ? Math.round((matched.length / requirements.length) * 100)
    : 0;
  return { requirements, matched, missing, coverage };
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function detectResumeSections(resume: string) {
  const definitions = [
    ["Summary", /\b(summary|profile|objective)\b/i],
    ["Skills", /\b(skills|competencies|expertise|technologies)\b/i],
    ["Experience", /\b(experience|employment|work history)\b/i],
    ["Education", /\b(education|academic|qualification)\b/i],
  ] as const;
  return definitions.map(([name, pattern]) => ({
    name,
    found: pattern.test(resume),
  }));
}

function careerScoreDetails(resume: string, jobDescription: string) {
  const match = careerMatch(resume, jobDescription);
  const sections = detectResumeSections(resume);
  const quantifiedResults = resume.match(/\b\d+(?:\.\d+)?\s*(?:%|x|\+|hours?|days?|users?|teams?|projects?)?\b/gi) ?? [];
  const actionVerbs = resume.match(/\b(?:built|created|delivered|designed|developed|drove|improved|increased|launched|led|managed|optimized|reduced|scaled|shipped|streamlined)\b/gi) ?? [];
  const words = resume.trim().split(/\s+/).filter(Boolean).length;
  const contactChecks = {
    email: /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(resume),
    phone: /(?:\+?\d[\d\s().-]{7,}\d)/.test(resume),
  };
  const keywordScore = match.coverage;
  const structureScore = Math.round(
    (sections.filter((section) => section.found).length / sections.length) * 80 +
      (contactChecks.email ? 10 : 0) +
      (contactChecks.phone ? 10 : 0),
  );
  const impactScore = clampScore(35 + Math.min(35, quantifiedResults.length * 12) + Math.min(30, actionVerbs.length * 5));
  const readabilityScore = clampScore(
    words >= 180 && words <= 850 ? 92 : words >= 80 && words <= 1100 ? 76 : 55,
  );
  const score = clampScore(
    keywordScore * 0.45 + structureScore * 0.2 + impactScore * 0.2 + readabilityScore * 0.15,
  );
  return {
    score,
    match,
    sections,
    quantifiedResults,
    actionVerbs,
    contactChecks,
    words,
    components: {
      keywordAlignment: keywordScore,
      structure: structureScore,
      evidenceAndImpact: impactScore,
      readability: readabilityScore,
    },
  };
}

export async function processOperation(
  operation: string,
  values: Values,
): Promise<OperationResult> {
  const input = asText(values.input);
  switch (operation) {
    case "ats-check": {
      const resume = asText(values.resumeText).trim();
      const jobDescription = asText(values.jobDescription).trim();
      if (!resume) throw new Error("Add your resume content before running the ATS audit.");
      if (!jobDescription) throw new Error("Add the target job description for a meaningful comparison.");
      const audit = careerScoreDetails(resume, jobDescription);
      const recommendations = [
        ...audit.sections.filter((section) => !section.found).map((section) => `Add a clearly labelled ${section.name} section.`),
        ...(audit.quantifiedResults.length < 2 ? ["Add verified numbers to show scope, speed, savings, adoption, or outcomes."] : []),
        ...(audit.actionVerbs.length < 3 ? ["Start more experience bullets with specific action verbs."] : []),
        ...(audit.match.missing.length ? [`Use relevant missing terms only where your real experience supports them: ${audit.match.missing.slice(0, 8).join(", ")}.`] : []),
        ...(!audit.contactChecks.email ? ["Add a professional email address in the contact line."] : []),
      ].slice(0, 8);
      return {
        text: `ATS readiness guidance: ${audit.score}/100\n\nMatched terms: ${audit.match.matched.join(", ") || "None yet"}\nMissing terms: ${audit.match.missing.join(", ") || "No major gaps detected"}\n\n${recommendations.map((item, index) => `${index + 1}. ${item}`).join("\n")}`,
        details: [
          `${audit.score}/100 readiness guidance`,
          `${audit.match.coverage}% target-term coverage`,
          `${audit.quantifiedResults.length} quantified evidence points`,
          "Transparent heuristic; no hiring guarantee",
        ],
        data: { ...audit, recommendations, disclaimer: "This is transparent writing guidance, not an employer ATS result or hiring guarantee." },
        fileName: "ats-resume-audit.json",
        mimeType: "application/json",
      };
    }
    case "job-match": {
      const resume = asText(values.resumeText).trim();
      const jobDescription = asText(values.jobDescription).trim();
      if (!resume || !jobDescription) throw new Error("Add both your profile and the job description.");
      const match = careerMatch(resume, jobDescription);
      const transferableSignals = ["collaboration", "communication", "leadership", "research", "analysis", "planning", "delivery"]
        .filter((term) => includesCareerTerm(resume, term));
      const plan = [
        match.matched.length ? `Lead with demonstrated strengths: ${match.matched.slice(0, 6).join(", ")}.` : "Add concrete evidence that connects your experience to the role.",
        match.missing.length ? `Investigate these gaps before applying: ${match.missing.slice(0, 6).join(", ")}.` : "The main role terms are represented; verify every claim is supported by evidence.",
        "Mirror the employer's language naturally, without keyword stuffing.",
        "Prepare one quantified story for each must-have requirement you genuinely meet.",
      ];
      return {
        text: `${match.coverage}% evidence alignment for ${asText(values.targetRole) || "the role"}\n\n${plan.join("\n")}`,
        details: [`${match.matched.length} matched terms`, `${match.missing.length} gaps to review`, `${transferableSignals.length} transferable signals`, "Evidence-based comparison"],
        data: { score: match.coverage, ...match, transferableSignals, plan },
        fileName: "job-match-plan.json",
        mimeType: "application/json",
      };
    }
    case "achievement-bullets": {
      const duty = asText(values.duty).trim().replace(/[.\s]+$/, "");
      if (!duty) throw new Error("Add a responsibility or rough bullet to rewrite.");
      const metric = asText(values.metricHint).trim();
      const evidence = metric || "[add verified result]";
      const role = asText(values.targetRole) || "the role";
      const focus = duty.replace(/^(responsible for|helped with|worked on|tasked with)\s+/i, "");
      const verbs = ["Improved", "Led", "Delivered", "Streamlined", "Coordinated", "Owned", "Advanced", "Strengthened"];
      const count = Math.max(3, Math.min(8, Math.round(asNumber(values.bulletCount || 6))));
      const bullets = verbs.slice(0, count).map((verb, index) => {
        const endings = [
          `resulting in ${evidence}`,
          `with cross-functional partners; impact: ${evidence}`,
          `by clarifying priorities and measuring outcomes; result: ${evidence}`,
          `for ${role}, contributing ${evidence}`,
        ];
        return `${verb} ${focus.charAt(0).toLowerCase()}${focus.slice(1)}, ${endings[index % endings.length]}.`;
      });
      return {
        text: bullets.map((bullet) => `• ${bullet}`).join("\n"),
        details: [`${bullets.length} editable variants`, metric ? "Verified metric preserved" : "Metric placeholder used", `${asText(values.bulletStyle) || "impact-first"} structure`, "No achievements invented"],
        data: { bullets, metricProvided: Boolean(metric), source: duty },
        fileName: "achievement-bullets.txt",
        mimeType: "text/plain;charset=utf-8",
      };
    }
    case "linkedin-optimize": {
      const role = asText(values.targetRole).trim();
      const skills = careerKeywords(values.skills, 8);
      const proof = asText(values.experience).trim().split(/\n+/).filter(Boolean);
      if (!role) throw new Error("Add your target role before optimizing the profile.");
      const headline = `${role} | ${skills.slice(0, 3).map(titleCase).join(" | ")}${proof.length ? " | Turning insight into measurable outcomes" : ""}`.slice(0, 220);
      const about = [
        `I help teams solve practical problems through ${skills.slice(0, 4).join(", ") || "focused, collaborative work"}.`,
        proof.length ? `Recent proof: ${proof.slice(0, 2).join("; ")}.` : "Add one or two verified outcomes to make this section more credible.",
        `I am focused on ${role} opportunities where evidence, communication, and thoughtful execution matter.`,
      ].join("\n\n");
      return {
        text: `${headline}\n\n${about}`,
        details: [`${headline.length}/220 headline characters`, `${skills.length} priority skills`, `${proof.length} proof points`, "No availability or recruiter-response claims"],
        data: { headline, about, skills, proofPoints: proof, checklist: ["Use a clear, recent profile photo", "Show evidence in Featured", "Align Skills with demonstrated experience", "Request recommendations tied to specific work"] },
        fileName: "linkedin-profile-plan.txt",
        mimeType: "text/plain;charset=utf-8",
      };
    }
    case "interview-prep": {
      const role = asText(values.targetRole).trim();
      const jobDescription = asText(values.jobDescription).trim();
      if (!role || !jobDescription) throw new Error("Add the role and its requirements to build a focused interview plan.");
      const requirements = careerKeywords(jobDescription, 10);
      const experience = asText(values.experience).trim().split(/\n+/).filter(Boolean);
      const questionBank = [
        `Walk me through a project that best demonstrates your readiness for a ${role} role.`,
        `Tell me about a difficult trade-off involving ${requirements[0] || "quality and speed"}.`,
        `How have you used ${requirements[1] || "customer evidence"} to change a decision?`,
        `Describe a disagreement with a cross-functional partner and how you resolved it.`,
        `What would your first 30 days in this ${role} role look like?`,
        `Tell me about an outcome that missed expectations. What changed afterward?`,
        `How do you measure whether your work involving ${requirements[2] || "delivery"} succeeded?`,
        `Which part of this role would stretch you most, and how would you close the gap?`,
        `How do you communicate complex decisions to senior stakeholders?`,
        `What questions would you ask before starting the highest-priority initiative?`,
        `Describe a time you improved a process without formal authority.`,
        `What evidence would make you reverse an important decision?`,
      ];
      const count = Math.max(5, Math.min(12, Math.round(asNumber(values.interviewQuestionCount || 10))));
      const questions = questionBank.slice(0, count).map((question, index) => ({
        question,
        theme: ["Evidence", "Judgment", "Collaboration", "Execution"][index % 4],
        starPrompt: values.interviewIncludeStar === false ? undefined : {
          situation: experience[index % Math.max(1, experience.length)] || "Choose a relevant real situation",
          task: "Define your responsibility and the constraint",
          action: "Explain the decisions you personally made",
          result: "Close with a verified result and what you learned",
        },
      }));
      const questionsToAsk = ["What would excellent performance look like after 90 days?", "Which challenge needs the most attention first?", "How does the team make and review decisions?", "What distinguishes people who thrive on this team?"];
      return {
        text: questions.map((item, index) => `${index + 1}. ${item.question}`).join("\n"),
        details: [`${questions.length} tailored practice questions`, `${requirements.length} role signals`, values.interviewIncludeStar === false ? "Question-only mode" : "STAR coaching included", "Practice plan, not predicted interview questions"],
        data: { questions, requirements, questionsToAsk, practicePlan: ["Record a 90-second answer", "Remove background detail that does not change the outcome", "Name your personal action clearly", "Finish with evidence and reflection"] },
        fileName: "interview-prep-plan.json",
        mimeType: "application/json",
      };
    }
    case "json-format": {
      const source = JSON.parse(input);
      const parsed = values.jsonSortKeys ? sortJsonKeys(source) : source;
      const indent = Boolean(values.minified)
        ? 0
        : values.jsonIndent === "tab"
          ? "\t"
          : Math.min(8, Math.max(1, Number(values.jsonIndent) || 2));
      const text = JSON.stringify(parsed, null, indent);
      return {
        text,
        details: [
          "Valid JSON",
          `${text.length} characters`,
          Boolean(values.minified) ? "Minified" : "Formatted",
          values.jsonSortKeys ? "Keys sorted" : "Original key order",
          values.jsonView === "tree" ? "Tree view" : "Code view",
        ],
        data: parsed,
        fileName: "formatted.json",
        mimeType: "application/json",
      };
    }
    case "base64": {
      const decode = Boolean(values.decode);
      const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
      const padded = normalized.padEnd(
        normalized.length + ((4 - (normalized.length % 4)) % 4),
        "=",
      );
      let text = decode
        ? Buffer.from(padded, "base64").toString("utf8")
        : Buffer.from(input, "utf8").toString("base64");
      if (!decode && values.base64UrlSafe)
        text = text.replace(/\+/g, "-").replace(/\//g, "_");
      if (!decode && values.base64Padding === false)
        text = text.replace(/=+$/, "");
      return {
        text,
        details: [
          decode ? "Decoded Base64" : "Encoded Base64",
          `${text.length} characters`,
          values.base64UrlSafe ? "URL-safe alphabet" : "Standard alphabet",
          values.base64Padding === false
            ? "Padding removed"
            : "Padding retained",
        ],
      };
    }
    case "url-encode": {
      const decode = Boolean(values.decode);
      const mode = asText(values.urlEncodeMode) || "component";
      const text = decode
        ? mode === "full"
          ? decodeURI(input)
          : decodeURIComponent(input)
        : mode === "full"
          ? encodeURI(input)
          : encodeURIComponent(input);
      return {
        text,
        details: [
          decode ? "Decoded URL text" : "Encoded URL text",
          `${text.length} characters`,
          mode === "full" ? "Full URL mode" : "Component mode",
        ],
      };
    }
    case "html-minify": {
      const text = (
        values.minifyRemoveComments === false
          ? input
          : input.replace(/<!--[^]*?-->/g, "")
      )
        .replace(
          />\s+</g,
          values.minifyCollapseWhitespace === false ? "> <" : "><",
        )
        .replace(
          values.minifyCollapseWhitespace === false ? /$^/ : /\s{2,}/g,
          " ",
        )
        .trim();
      return {
        text,
        details: [
          `${Math.max(0, input.length - text.length)} characters saved`,
          values.minifyRemoveComments === false
            ? "Comments preserved"
            : "Comments removed",
          values.minifyCollapseWhitespace === false
            ? "Text spacing preserved"
            : "Whitespace compacted",
        ],
        fileName: "minified.html",
        mimeType: "text/html",
      };
    }
    case "css-minify": {
      const text = (
        values.minifyRemoveComments === false
          ? input
          : input.replace(/\/\*[^]*?\*\//g, "")
      )
        .replace(/\s*([{}:;,])\s*/g, "$1")
        .replace(values.cssRemoveLastSemicolon === false ? /$^/ : /;}/g, "}")
        .trim();
      return {
        text,
        details: [
          `${Math.max(0, input.length - text.length)} characters saved`,
          values.minifyRemoveComments === false
            ? "Comments preserved"
            : "Comments removed",
          values.cssRemoveLastSemicolon === false
            ? "Final semicolons kept"
            : "Final semicolons removed",
        ],
        fileName: "minified.css",
        mimeType: "text/css",
      };
    }
    case "color-convert": {
      const normalized = input.trim().replace(/^#/, "");
      if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(normalized))
        throw new Error("Enter a 3- or 6-digit HEX color.");
      const full =
        normalized.length === 3
          ? normalized
              .split("")
              .map((value) => value + value)
              .join("")
          : normalized;
      const [red, green, blue] = [
        full.slice(0, 2),
        full.slice(2, 4),
        full.slice(4, 6),
      ].map((part) => parseInt(part, 16));
      const [hue, saturation, lightness] = rgbToHsl(red, green, blue);
      const background = /^#([\da-f]{6})$/i.exec(
        asText(values.contrastBackground) || "#ffffff",
      );
      const backgroundRgb = background
        ? [
            parseInt(background[1].slice(0, 2), 16),
            parseInt(background[1].slice(2, 4), 16),
            parseInt(background[1].slice(4, 6), 16),
          ]
        : [255, 255, 255];
      const foregroundLuminance = colorLuminance(red, green, blue);
      const backgroundLuminance = colorLuminance(
        ...(backgroundRgb as [number, number, number]),
      );
      const contrast =
        (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
        (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
      return {
        text:
          values.colorModel === "hsl"
            ? `hsl(${hue} ${saturation}% ${lightness}%)`
            : values.colorModel === "hex"
              ? `#${full.toUpperCase()}`
              : values.colorModel === "rgb"
                ? `rgb(${red}, ${green}, ${blue})`
                : `HEX #${full.toUpperCase()}\nRGB rgb(${red}, ${green}, ${blue})\nHSL hsl(${hue} ${saturation}% ${lightness}%)`,
        details: [
          `#${full.toUpperCase()}`,
          `RGB ${red}, ${green}, ${blue}`,
          `HSL ${hue}°, ${saturation}%, ${lightness}%`,
          `${contrast.toFixed(2)}:1 contrast`,
          contrast >= 4.5 ? "AA normal text pass" : "AA normal text fails",
        ],
        data: {
          hex: `#${full.toUpperCase()}`,
          red,
          green,
          blue,
          hue,
          saturation,
          lightness,
          contrast,
        },
      };
    }
    case "lorem": {
      const count = Math.min(50, Math.max(1, Number(values.count) || 3));
      const mode = asText(values.loremMode) || "paragraphs";
      const generated = Array.from(
        { length: mode === "words" ? 1 : count },
        (_, index) =>
          `${lorem[index % lorem.length]} ${lorem[(index + 1) % lorem.length]} ${lorem[(index + 2) % lorem.length]}`,
      );
      let text =
        mode === "words"
          ? generated[0].split(/\s+/).slice(0, count).join(" ")
          : mode === "sentences"
            ? generated.slice(0, count).join(" ")
            : generated.join("\n\n");
      if (values.loremHtml)
        text =
          mode === "paragraphs"
            ? text
                .split("\n\n")
                .map((part) => `<p>${part}</p>`)
                .join("\n")
            : `<p>${text}</p>`;
      return {
        text,
        details: [
          `${count} ${mode}`,
          values.loremHtml ? "HTML output" : "Plain text",
          ...textStats(text).slice(0, 2),
        ],
      };
    }
    case "csv-view": {
      let rows = parseCsv(input);
      const search = asText(values.csvSearch).toLowerCase();
      const header = values.csvHeader === false ? null : rows.shift();
      if (search)
        rows = rows.filter((row) =>
          row.some((cell) => cell.toLowerCase().includes(search)),
        );
      const column = Math.max(0, Number(values.csvSortColumn || 1) - 1);
      rows.sort((left, right) =>
        (left[column] || "").localeCompare(right[column] || "", undefined, {
          numeric: true,
        }),
      );
      rows = rows.slice(
        0,
        Math.min(500, Math.max(5, Number(values.csvRowLimit) || 50)),
      );
      const outputRows = header ? [header, ...rows] : rows;
      return {
        text: outputRows.map((row) => row.join("  |  ")).join("\n"),
        details: [
          `${rows.length} rows`,
          `${Math.max(0, ...outputRows.map((row) => row.length))} columns`,
          `Sorted by column ${column + 1}`,
          search ? `Filtered by “${search}”` : "No search filter",
        ],
      };
    }
    case "dedupe-lines": {
      const lines = input.replace(/\r/g, "").split("\n");
      const seen = new Set<string>();
      const unique = lines
        .filter((line) => {
          if (values.dedupeRemoveEmpty && !line.trim()) return false;
          const trimmed = values.dedupeTrim === false ? line : line.trim();
          const key = values.dedupeCaseSensitive
            ? trimmed
            : trimmed.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((line) => (values.dedupeTrim === false ? line : line.trim()));
      return {
        text: unique.join("\n"),
        details: [
          `${lines.length - unique.length} duplicates removed`,
          `${unique.length} unique lines`,
          values.dedupeCaseSensitive ? "Case-sensitive" : "Case-insensitive",
          values.dedupeTrim === false ? "Spacing preserved" : "Edges trimmed",
        ],
      };
    }
    case "case-convert": {
      const style = asText(values.style) || "title";
      const acronyms = values.preserveAcronyms
        ? new Map(
            (input.match(/\b[A-Z0-9]{2,}\b/g) ?? []).map((word) => [
              word.toLowerCase(),
              word,
            ]),
          )
        : new Map<string, string>();
      const separator =
        values.caseSeparator === "hyphen"
          ? "-"
          : values.caseSeparator === "underscore"
            ? "_"
            : " ";
      let text =
        style === "upper"
          ? input.toUpperCase()
          : style === "lower"
            ? input.toLowerCase()
            : style === "sentence"
              ? sentenceCase(input)
              : titleCase(input);
      if (style !== "upper" && style !== "lower" && acronyms.size)
        text = text.replace(
          /\b[A-Za-z0-9]{2,}\b/g,
          (word) => acronyms.get(word.toLowerCase()) || word,
        );
      if (separator !== " ")
        text = text
          .trim()
          .replace(/[\s_-]+/g, separator)
          .replace(new RegExp(`${escapeRegExp(separator)}+`, "g"), separator);
      return {
        text,
        details: [
          style === "title"
            ? "Title Case"
            : `${style[0].toUpperCase()}${style.slice(1)} case`,
          values.preserveAcronyms
            ? "Acronyms preserved"
            : "Acronyms normalized",
          separator === " " ? "Space separator" : `${separator} separator`,
          ...textStats(text).slice(0, 2),
        ],
        data: {
          variants: {
            upper: input.toUpperCase(),
            lower: input.toLowerCase(),
            title: titleCase(input),
            sentence: sentenceCase(input),
          },
        },
      };
    }
    case "word-counter": {
      const speed = Math.min(
        500,
        Math.max(80, asNumber(values.counterReadingSpeed || 225)),
      );
      const allWords = input.match(/[\p{L}\p{N}']+/gu) ?? [];
      const words = values.counterExcludeNumbers
        ? allWords.filter((word) => !/^\d+(?:\.\d+)?$/.test(word))
        : allWords;
      const sentences = input
        .split(/[.!?]+/)
        .filter((part) => part.trim()).length;
      const paragraphs = input
        .split(/\n\s*\n/)
        .filter((part) => part.trim()).length;
      const readingSeconds = Math.max(
        1,
        Math.round((words.length / speed) * 60),
      );
      const average = words.length
        ? words.reduce((sum, word) => sum + word.length, 0) / words.length
        : 0;
      return {
        text: input,
        details: [
          `${words.length} words`,
          `${input.length} characters`,
          `${sentences} sentences`,
          `${paragraphs} paragraphs`,
          `${readingSeconds}s reading time`,
          `${average.toFixed(1)} letters/word`,
        ],
        data: { words: words.length, sentences, paragraphs, readingSeconds },
      };
    }
    case "csv-to-json": {
      const rows = parseCsv(input);
      if (rows.length < 2)
        throw new Error("Enter a header row and at least one data row.");
      const [headers, ...dataRows] = rows;
      const data = dataRows.map((row) => {
        const record: Record<string, unknown> = {};
        headers.forEach((header, index) => {
          const key = header || `column_${index + 1}`;
          const raw = row[index] ?? "";
          const value = values.inferTypes === false ? raw : inferValue(raw);
          if (values.nestKeys) assignNested(record, key, value);
          else record[key] = value;
        });
        return record;
      });
      const text = JSON.stringify(data, null, 2);
      return {
        text,
        details: [
          `${data.length} records`,
          `${headers.length} fields`,
          values.inferTypes === false ? "String values" : "Types inferred",
          values.nestKeys ? "Nested paths enabled" : "Flat objects",
        ],
        data,
        fileName: "converted.json",
        mimeType: "application/json",
      };
    }
    case "json-to-csv": {
      const parsed = JSON.parse(input);
      if (
        !Array.isArray(parsed) ||
        !parsed.length ||
        parsed.some(
          (item) =>
            typeof item !== "object" || item === null || Array.isArray(item),
        )
      )
        throw new Error("Enter a non-empty JSON array of objects.");
      const records =
        values.flattenJson === false
          ? (parsed as Record<string, unknown>[])
          : (parsed as Record<string, unknown>[]).map((item) =>
              flattenObject(item),
            );
      const headers = [
        ...new Set(records.flatMap((item) => Object.keys(item))),
      ];
      const delimiter = [",", ";", "\t"].includes(asText(values.jsonDelimiter))
        ? asText(values.jsonDelimiter)
        : ",";
      const text = [
        headers.map((value) => delimitedCell(value, delimiter)).join(delimiter),
        ...records.map((item) =>
          headers
            .map((header) => delimitedCell(item[header], delimiter))
            .join(delimiter),
        ),
      ].join("\n");
      return {
        text,
        details: [
          `${records.length} rows`,
          `${headers.length} columns`,
          values.flattenJson === false
            ? "Top-level fields"
            : "Nested fields flattened",
          delimiter === "\t"
            ? "Tab delimiter"
            : delimiter === ";"
              ? "Semicolon delimiter"
              : "Comma delimiter",
        ],
        fileName: "converted.csv",
        mimeType: "text/csv",
      };
    }
    case "markdown-to-html": {
      const text = markdownToHtml(input, {
        sanitize: values.markdownSanitize !== false,
        fullDocument: values.markdownFullDocument !== false,
        theme: asText(values.markdownTheme) || "clean",
      });
      return {
        text,
        details: [
          "Headings, emphasis, links, lists, and code converted",
          `${text.length} HTML characters`,
          `${asText(values.markdownTheme) || "clean"} theme`,
          values.markdownFullDocument === false
            ? "HTML fragment"
            : "Complete document",
        ],
        fileName: "converted-markdown.html",
        mimeType: "text/html",
      };
    }
    case "html-to-text": {
      const anchorAware =
        values.preserveLinks === false
          ? input
          : input.replace(
              /<a\b[^>]*href=["']([^"']+)["'][^>]*>([^]*?)<\/a>/gi,
              (_match, href, label) =>
                `${String(label).replace(/<[^>]+>/g, "")} (${href})`,
            );
      const blockBreak = values.blockSpacing === "compact" ? "\n" : "\n\n";
      const text = anchorAware
        .replace(/<script[^]*?<\/script>/gi, "")
        .replace(/<style[^]*?<\/style>/gi, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(?:p|div|section|article|h[1-6]|li)>/gi, blockBreak)
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(
          /\n{2,}/g,
          values.blockSpacing === "roomy" ? "\n\n\n" : blockBreak,
        )
        .trim();
      return {
        text,
        details: [
          ...textStats(text),
          values.preserveLinks === false
            ? "Link URLs removed"
            : "Link URLs preserved",
          `${asText(values.blockSpacing) || "balanced"} spacing`,
        ],
        fileName: "extracted-text.txt",
        mimeType: "text/plain",
      };
    }
    case "text-to-doc": {
      const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="font:16px Arial;line-height:1.65">${escapeHtml(input).replace(/\n/g, "<br>")}</body></html>`;
      return {
        text: html,
        details: textStats(input),
        fileName: "text-document.doc",
        mimeType: "application/msword",
      };
    }
    case "sort-csv": {
      const rows = parseCsv(input);
      const column = Math.max(
        0,
        Math.round(asNumber(values.column || 1, "column number")) - 1,
      );
      const [header, ...sourceData] = rows;
      const data = values.sortDedupe
        ? sourceData.filter(
            (row, index) =>
              sourceData.findIndex((candidate) =>
                candidate.every((cell, cellIndex) => cell === row[cellIndex]),
              ) === index,
          )
        : sourceData;
      const direction = values.sortDirection === "descending" ? -1 : 1;
      const mode = asText(values.sortMode) || "natural";
      data.sort((left, right) => {
        const a = left[column] ?? "";
        const b = right[column] ?? "";
        if (mode === "numeric") return (Number(a) - Number(b)) * direction;
        return (
          a.localeCompare(b, undefined, {
            numeric: mode === "natural",
            sensitivity: "base",
          }) * direction
        );
      });
      const text = [header ?? [], ...data]
        .map((row) => row.map(csvCell).join(","))
        .join("\n");
      return {
        text,
        details: [
          `${data.length} rows sorted`,
          `Column ${column + 1}`,
          values.sortDirection === "descending" ? "Descending" : "Ascending",
          `${mode} comparison`,
          values.sortDedupe
            ? `${sourceData.length - data.length} duplicates removed`
            : "Duplicates kept",
        ],
        fileName: "sorted.csv",
        mimeType: "text/csv",
      };
    }
    case "remove-empty-rows": {
      const lines = input.replace(/\r/g, "").split("\n");
      const cleaned = lines.filter((line) =>
        values.removeWhitespaceOnly === false
          ? line !== ""
          : line.trim() && line.split(",").some((cell) => cell.trim()),
      );
      const output = values.trimCells
        ? cleaned.map((line) =>
            line
              .split(",")
              .map((cell) => cell.trim())
              .join(","),
          )
        : cleaned;
      return {
        text: output.join("\n"),
        details: [
          `${lines.length - cleaned.length} empty rows removed`,
          `${cleaned.length} rows kept`,
          values.trimCells
            ? "Cell whitespace trimmed"
            : "Cell spacing preserved",
        ],
        fileName: "cleaned-rows.csv",
        mimeType: "text/csv",
      };
    }
    case "word-frequency": {
      const ngram = Math.min(
        3,
        Math.max(1, Math.round(asNumber(values.frequencyNgram || 1))),
      );
      const customStop = new Set(
        asText(values.frequencyStopwords)
          .toLowerCase()
          .split(",")
          .map((word) => word.trim())
          .filter(Boolean),
      );
      const tokens = (
        input.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []
      ).filter(
        (word) =>
          word.length > 1 && !stopWords.has(word) && !customStop.has(word),
      );
      const counts = new Map<string, number>();
      for (let index = 0; index <= tokens.length - ngram; index += 1) {
        const phrase = tokens.slice(index, index + ngram).join(" ");
        counts.set(phrase, (counts.get(phrase) || 0) + 1);
      }
      const ranked = [...counts.entries()]
        .sort(
          (left, right) =>
            right[1] - left[1] || left[0].localeCompare(right[0]),
        )
        .slice(0, 24);
      return {
        text: ranked.map(([phrase, count]) => `${phrase}: ${count}`).join("\n"),
        details: [
          `${tokens.length} analyzed words`,
          `${ranked.length} ranked ${ngram === 1 ? "terms" : "phrases"}`,
          `${customStop.size} custom stopwords`,
          `${ngram}-word analysis`,
        ],
        data: { ranked, ngram, stopwords: customStop.size },
      };
    }
    case "keyword-density": {
      const phraseSize = Math.min(
        3,
        Math.max(1, Number(values.densityPhraseSize) || 1),
      );
      const customStopwords = new Set(
        asText(values.densityStopwords)
          .toLowerCase()
          .split(",")
          .map((word) => word.trim())
          .filter(Boolean),
      );
      const words = (
        input.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []
      ).filter((word) => !stopWords.has(word) && !customStopwords.has(word));
      const counts = new Map<string, number>();
      for (let index = 0; index <= words.length - phraseSize; index += 1) {
        const phrase = words.slice(index, index + phraseSize).join(" ");
        counts.set(phrase, (counts.get(phrase) || 0) + 1);
      }
      const threshold = Math.max(0, Number(values.densityThreshold) || 0);
      const ranked = [...counts.entries()]
        .map(([phrase, count]) => ({
          phrase,
          count,
          density: words.length ? (count / words.length) * 100 : 0,
        }))
        .filter((item) => item.density >= threshold)
        .sort(
          (left, right) =>
            right.count - left.count || left.phrase.localeCompare(right.phrase),
        )
        .slice(0, 30);
      const lines = ranked.map(
        (item) => `${item.phrase}: ${item.count} (${item.density.toFixed(2)}%)`,
      );
      return {
        text: lines.join("\n"),
        details: [
          `${words.length} analyzed words`,
          `${lines.length} ranked terms`,
          `${phraseSize}-word phrases`,
          `${threshold}% minimum density`,
        ],
        data: { ranked, phraseSize, wordCount: words.length },
      };
    }
    case "jwt-decode": {
      const parts = input.trim().split(".");
      if (parts.length < 2)
        throw new Error("Enter a JWT with header and payload sections.");
      const header = JSON.parse(decodeBase64Url(parts[0]));
      const payload = JSON.parse(decodeBase64Url(parts[1]));
      const timestampDetails = ["iat", "nbf", "exp"]
        .filter((key) => typeof payload[key] === "number")
        .map((key) => {
          const date = new Date(Number(payload[key]) * 1000);
          return `${key.toUpperCase()}: ${values.jwtTimeMode === "utc" ? date.toISOString() : date.toLocaleString()}`;
        });
      return {
        text: JSON.stringify({ header, payload }, null, 2),
        details: [
          "Header decoded",
          "Payload decoded",
          "Signature was not verified",
          ...timestampDetails,
        ],
        data: { header, payload },
        fileName: "decoded-jwt.json",
        mimeType: "application/json",
      };
    }
    case "sha256": {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(input),
      );
      let text = [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      if (values.hashUppercase) text = text.toUpperCase();
      const comparison = asText(values.hashCompare).replace(/\s/g, "");
      const matches = comparison
        ? comparison.toLowerCase() === text.toLowerCase()
        : null;
      return {
        text,
        details: [
          "SHA-256",
          "64 hexadecimal characters",
          values.hashUppercase ? "Uppercase" : "Lowercase",
          comparison
            ? matches
              ? "Checksum matches"
              : "Checksum differs"
            : "No comparison checksum",
        ],
        data: { matches },
      };
    }
    case "xml-format": {
      const tokens = input
        .replace(/>\s*</g, "><")
        .replace(/</g, "\n<")
        .trim()
        .split("\n")
        .filter(Boolean);
      let depth = 0;
      const indent =
        values.xmlIndent === "tab"
          ? "\t"
          : " ".repeat(Math.min(8, Math.max(1, Number(values.xmlIndent) || 2)));
      const lines = tokens.map((token) => {
        if (/^<\//.test(token)) depth = Math.max(0, depth - 1);
        const line = `${indent.repeat(depth)}${token}`;
        if (/^<[^!?/][^>]*[^/]>/i.test(token) && !/<\/[^>]+>\s*$/.test(token))
          depth += 1;
        return line;
      });
      return {
        text: lines.join("\n"),
        details: [
          `${lines.length} XML lines`,
          values.xmlIndent === "tab"
            ? "Tab indentation"
            : `${indent.length}-space indentation`,
          asText(values.xmlPath)
            ? `Path search: ${asText(values.xmlPath)}`
            : "No path filter",
        ],
        fileName: "formatted.xml",
        mimeType: "application/xml",
      };
    }
    case "sql-format": {
      const keywords = [
        "SELECT",
        "FROM",
        "WHERE",
        "GROUP BY",
        "ORDER BY",
        "HAVING",
        "LIMIT",
        "INNER JOIN",
        "LEFT JOIN",
        "RIGHT JOIN",
        "JOIN",
        "UNION",
        "VALUES",
        "SET",
      ];
      let text = input.replace(/\s+/g, " ").trim();
      const indent = " ".repeat(
        Math.min(8, Math.max(1, Number(values.sqlIndent) || 2)),
      );
      for (const keyword of keywords)
        text = text.replace(
          new RegExp(`\\s+${keyword.replace(" ", "\\s+")}\\s+`, "gi"),
          `\n${["AND", "OR"].includes(keyword) ? indent : ""}${keyword} `,
        );
      text = text.replace(
        /\b(select|from|where|group by|order by|having|limit|inner join|left join|right join|join|union|values|set|insert into|update|delete from|as|and|or)\b/gi,
        (match) =>
          values.sqlKeywordCase === "lower"
            ? match.toLowerCase()
            : match.toUpperCase(),
      );
      return {
        text: text.trim(),
        details: [
          "Major clauses separated",
          values.sqlKeywordCase === "lower"
            ? "SQL keywords lowercased"
            : "SQL keywords uppercased",
          `${asText(values.sqlDialect) || "standard"} dialect`,
          `${indent.length}-space indentation`,
        ],
        fileName: "formatted.sql",
        mimeType: "text/plain",
      };
    }
    case "slug": {
      const separator = ["-", "_", "."].includes(asText(values.slugSeparator))
        ? asText(values.slugSeparator)
        : "-";
      const stop = new Set(
        asText(values.slugStopwords)
          .toLowerCase()
          .split(",")
          .map((word) => word.trim())
          .filter(Boolean),
      );
      const text = slugify(input)
        .split("-")
        .filter((part) => !stop.has(part))
        .join(separator)
        .slice(
          0,
          Math.min(160, Math.max(8, Number(values.slugMaxLength) || 72)),
        )
        .replace(new RegExp(`\\${separator}+$`), "");
      if (!text) throw new Error("Enter text containing letters or numbers.");
      return {
        text,
        details: [
          `${text.length} characters`,
          "Lowercase and URL-safe",
          `${stop.size} stopwords configured`,
          separator === "-"
            ? "Hyphen separator"
            : separator === "_"
              ? "Underscore separator"
              : "Dot separator",
        ],
      };
    }
    case "uuid": {
      const count = Math.min(
        50,
        Math.max(1, Math.round(asNumber(values.count || 1, "count"))),
      );
      const version = values.uuidVersion === "v7" ? "v7" : "v4";
      const text = Array.from({ length: count }, () =>
        version === "v7" ? uuidV7() : crypto.randomUUID(),
      )
        .map((value) =>
          values.uuidHyphens === false ? value.replaceAll("-", "") : value,
        )
        .map((value) => (values.uuidUppercase ? value.toUpperCase() : value))
        .join("\n");
      return {
        text,
        details: [
          `${count} UUID ${version} values`,
          version === "v7"
            ? "Time-ordered identifiers"
            : "Secure random generation",
          values.uuidUppercase ? "Uppercase" : "Lowercase",
          values.uuidHyphens === false ? "Hyphens removed" : "Standard hyphens",
        ],
      };
    }
    case "timestamp": {
      const raw = asNumber(values.timestamp, "Unix timestamp");
      const unit = asText(values.timestampUnit) || "auto";
      const milliseconds =
        unit === "milliseconds"
          ? raw
          : unit === "seconds"
            ? raw * 1000
            : Math.abs(raw) < 10_000_000_000
              ? raw * 1000
              : raw;
      const date = new Date(milliseconds);
      if (Number.isNaN(date.getTime()))
        throw new Error("Enter a valid Unix timestamp.");
      return {
        text:
          values.timestampZone === "utc"
            ? date.toISOString()
            : date.toLocaleString(),
        details: [
          `UTC: ${date.toUTCString()}`,
          `Local: ${date.toLocaleString()}`,
          `${Math.round(milliseconds / 1000)} seconds`,
          `${milliseconds} milliseconds`,
        ],
        data: {
          iso: date.toISOString(),
          seconds: Math.round(milliseconds / 1000),
          milliseconds,
        },
      };
    }
    case "regex-test": {
      const pattern = asText(values.pattern);
      const flags = asText(values.flags).replace(/[^dgimsuvy]/g, "");
      const expression = new RegExp(pattern, flags);
      const matches = [
        ...asText(values.input).matchAll(
          expression.global
            ? expression
            : new RegExp(expression.source, `${expression.flags}g`),
        ),
      ];
      const source = asText(values.input);
      const replacement = asText(values.replacement);
      const replaced = source.replace(expression, replacement);
      return {
        text: matches.length
          ? matches
              .map(
                (match, index) =>
                  `${index + 1}. ${match[0]} (index ${match.index})`,
              )
              .join("\n")
          : "No matches",
        details: [
          `${matches.length} matches`,
          `/${pattern}/${flags}`,
          `${matches.flatMap((match) => match.slice(1)).filter(Boolean).length} capture values`,
          replacement ? "Replacement preview created" : "No replacement",
        ],
        data: {
          matches: matches.map((match) => ({
            value: match[0],
            index: match.index,
            groups: match.slice(1),
          })),
          replaced,
        },
      };
    }
    case "utm-builder": {
      const url = new URL(asText(values.url));
      url.searchParams.set("utm_source", asText(values.source));
      url.searchParams.set("utm_medium", asText(values.medium));
      url.searchParams.set(
        "utm_campaign",
        slugify(asText(values.campaign)) || asText(values.campaign),
      );
      if (asText(values.term))
        url.searchParams.set("utm_term", asText(values.term));
      if (asText(values.content))
        url.searchParams.set("utm_content", asText(values.content));
      return {
        text: url.toString(),
        details: [
          "Source, medium, and campaign added",
          asText(values.term) ? "Search term added" : "No search term",
          asText(values.content)
            ? "Content variant added"
            : "No content variant",
          url.hostname,
        ],
        data: Object.fromEntries(url.searchParams.entries()),
      };
    }
    case "remove-line-breaks": {
      const paragraphs = input
        .replace(/\r/g, "")
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
      const joiner = values.joinWith === "nothing" ? "" : " ";
      const cleanParagraph = (paragraph: string) => {
        const joined = paragraph
          .split("\n")
          .map((line) => line.trim())
          .join(joiner);
        return values.collapseWhitespace === false
          ? joined
          : joined.replace(/[ \t]{2,}/g, " ");
      };
      const text =
        values.preserveParagraphs === false
          ? cleanParagraph(paragraphs.join(" "))
          : paragraphs.map(cleanParagraph).join("\n\n");
      return {
        text,
        details: [
          `${Math.max(0, input.split(/\r?\n/).length - (values.preserveParagraphs === false ? 1 : paragraphs.length))} line breaks joined`,
          values.preserveParagraphs === false
            ? "All paragraphs merged"
            : `${paragraphs.length} paragraphs preserved`,
          values.joinWith === "nothing"
            ? "Joined directly"
            : "Joined with spaces",
          ...textStats(text).slice(0, 2),
        ],
        data: { paragraphs: paragraphs.length },
      };
    }
    case "sort-lines": {
      const sourceLines = input.replace(/\r/g, "").split("\n");
      const direction = values.textSortDirection === "descending" ? -1 : 1;
      const mode = asText(values.textSortMode) || "natural";
      const normalize = (line: string) =>
        values.textSortCaseSensitive ? line : line.toLowerCase();
      let lines = [...sourceLines].sort((left, right) => {
        const a = normalize(left);
        const b = normalize(right);
        if (mode === "numeric") return (Number(a) - Number(b)) * direction;
        return (
          a.localeCompare(b, undefined, {
            numeric: mode === "natural",
            sensitivity: values.textSortCaseSensitive ? "variant" : "base",
          }) * direction
        );
      });
      if (values.textSortDedupe) {
        const seen = new Set<string>();
        lines = lines.filter((line) => {
          const key = normalize(line);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      return {
        text: lines.join("\n"),
        details: [
          `${lines.length} lines`,
          `${mode} sort`,
          direction === 1 ? "Ascending" : "Descending",
          values.textSortDedupe
            ? `${sourceLines.length - lines.length} duplicates removed`
            : "Duplicates kept",
          values.textSortCaseSensitive ? "Case-sensitive" : "Case-insensitive",
        ],
        data: { original: sourceLines, sorted: lines },
      };
    }
    case "reverse-text": {
      const mode = asText(values.reverseMode) || "characters";
      const reverseSegment = (segment: string) =>
        mode === "words"
          ? segment.split(/(\s+)/).reverse().join("")
          : [...segment].reverse().join("");
      const text =
        mode === "lines"
          ? input.replace(/\r/g, "").split("\n").reverse().join("\n")
          : values.reverseEachLine
            ? input
                .replace(/\r/g, "")
                .split("\n")
                .map(reverseSegment)
                .join("\n")
            : reverseSegment(input);
      return {
        text,
        details: [
          `${mode[0].toUpperCase()}${mode.slice(1)} reversed`,
          values.reverseEachLine && mode !== "lines"
            ? "Each line reversed independently"
            : "Whole input reversed",
          `${[...input].length} characters`,
        ],
        data: { mode },
      };
    }
    case "find-replace": {
      const find = asText(values.find);
      if (!find) throw new Error("Enter text to find.");
      const source = values.findRegex ? find : escapeRegExp(find);
      const pattern = values.findWholeWord ? `\\b(?:${source})\\b` : source;
      const flags = values.findCaseSensitive ? "g" : "gi";
      let expression: RegExp;
      try {
        expression = new RegExp(pattern, flags);
      } catch {
        throw new Error("Enter a valid regular expression.");
      }
      const matches = [...input.matchAll(expression)].map((match) => ({
        value: match[0],
        index: match.index ?? 0,
      }));
      const text = input.replace(expression, asText(values.replace));
      return {
        text,
        details: [
          `${matches.length} replacements`,
          values.findRegex ? "Regular expression" : `Found “${find}”`,
          values.findCaseSensitive ? "Case-sensitive" : "Case-insensitive",
          values.findWholeWord ? "Whole words only" : "Partial matches allowed",
        ],
        data: { matches, replacement: asText(values.replace) },
      };
    }
    case "extract-emails": {
      let emails: string[] =
        input.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
      if (values.emailLowercase)
        emails = emails.map((email) => email.toLowerCase());
      if (values.emailDedupe !== false) emails = [...new Set(emails)];
      const domains = emails.reduce<Record<string, number>>((groups, email) => {
        const domain = email.split("@")[1] || "unknown";
        groups[domain] = (groups[domain] || 0) + 1;
        return groups;
      }, {});
      return {
        text: emails.join("\n") || "No email addresses found",
        details: [
          `${emails.length} ${values.emailDedupe === false ? "email occurrences" : "unique email addresses"}`,
          `${Object.keys(domains).length} domains`,
          values.emailLowercase ? "Normalized lowercase" : "Original casing",
          values.emailGroupDomains ? "Grouped by domain" : "Source order",
        ],
        data: { emails, domains },
        fileName: "extracted-emails.csv",
        mimeType: "text/csv",
      };
    }
    case "extract-urls": {
      let urls =
        input
          .match(/https?:\/\/[^\s<>'"]+/gi)
          ?.map((url) => url.replace(/[),.;!?]+$/, "")) ?? [];
      urls = urls.map((value) => {
        try {
          const url = new URL(value);
          if (values.urlRemoveTracking)
            [...url.searchParams.keys()]
              .filter((key) => /^utm_|^(fbclid|gclid|mc_cid)$/i.test(key))
              .forEach((key) => url.searchParams.delete(key));
          if (values.urlNormalize) {
            url.hash = "";
            url.hostname = url.hostname.toLowerCase();
          }
          return url.toString();
        } catch {
          return value;
        }
      });
      if (values.urlDedupe !== false) urls = [...new Set(urls)];
      const domains = urls.reduce<Record<string, number>>((groups, value) => {
        try {
          const host = new URL(value).hostname;
          groups[host] = (groups[host] || 0) + 1;
        } catch {}
        return groups;
      }, {});
      return {
        text: urls.join("\n") || "No URLs found",
        details: [
          `${urls.length} ${values.urlDedupe === false ? "URL occurrences" : "unique URLs"}`,
          `${Object.keys(domains).length} domains`,
          values.urlNormalize ? "URLs normalized" : "Original URLs kept",
          values.urlRemoveTracking
            ? "Tracking parameters removed"
            : "Query parameters preserved",
        ],
        data: { urls, domains },
        fileName: "extracted-urls.csv",
        mimeType: "text/csv",
      };
    }
    case "remove-emojis": {
      const emojiPattern = values.emojiPreserveSymbols
        ? /[\p{Extended_Pictographic}\uFE0F\u200D]/gu
        : /[\p{Extended_Pictographic}\p{Symbol}\uFE0F\u200D]/gu;
      const removed = input.match(emojiPattern) ?? [];
      let text = input.replace(emojiPattern, "");
      if (values.emojiCollapseSpaces) text = text.replace(/[ \t]{2,}/g, " ");
      return {
        text,
        details: [
          `${removed.length} emoji or symbol code points removed`,
          values.emojiPreserveSymbols
            ? "Math and currency symbols preserved"
            : "All Unicode symbols removed",
          values.emojiCollapseSpaces
            ? "Extra spaces collapsed"
            : "Original spacing preserved",
        ],
        data: { removed },
      };
    }
    case "character-frequency": {
      const counts = new Map<string, number>();
      const source = values.characterCaseSensitive
        ? input
        : input.toLowerCase();
      [...source]
        .filter((character) =>
          values.characterIgnoreWhitespace === false
            ? true
            : !/\s/.test(character),
        )
        .filter((character) =>
          values.characterCategory === "letters"
            ? /\p{Letter}/u.test(character)
            : values.characterCategory === "numbers"
              ? /\p{Number}/u.test(character)
              : values.characterCategory === "symbols"
                ? /[\p{Symbol}\p{Punctuation}]/u.test(character)
                : true,
        )
        .forEach((character) =>
          counts.set(character, (counts.get(character) ?? 0) + 1),
        );
      const ranked = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(
          0,
          Math.min(80, Math.max(5, Number(values.characterTopCount) || 24)),
        );
      const text = ranked
        .map(([character, count]) => `${character}: ${count}`)
        .join("\n");
      return {
        text,
        details: [
          `${counts.size} unique characters`,
          `${ranked.reduce((total, [, count]) => total + count, 0)} analyzed occurrences`,
          values.characterCaseSensitive ? "Case-sensitive" : "Case-insensitive",
          `${asText(values.characterCategory) || "all"} category`,
        ],
        data: { ranked },
      };
    }
    case "text-diff": {
      const granularity = asText(values.diffGranularity) || "lines";
      const split = (value: string) =>
        granularity === "words"
          ? value.trim().split(/\s+/)
          : value.replace(/\r/g, "").split("\n");
      const normalize = (value: string) => {
        let normalized = value;
        if (values.diffIgnoreWhitespace)
          normalized = normalized.replace(/\s+/g, " ").trim();
        if (values.diffIgnoreCase) normalized = normalized.toLowerCase();
        return normalized;
      };
      const left = split(input);
      const right = split(asText(values.secondText));
      const length = Math.max(left.length, right.length);
      const output: string[] = [];
      let changes = 0;
      for (let index = 0; index < length; index += 1) {
        if (normalize(left[index] ?? "") === normalize(right[index] ?? ""))
          output.push(`  ${left[index] ?? ""}`);
        else {
          changes += 1;
          if (left[index] !== undefined) output.push(`- ${left[index]}`);
          if (right[index] !== undefined) output.push(`+ ${right[index]}`);
        }
      }
      return {
        text: output.join("\n"),
        details: [
          `${changes} changed ${granularity === "words" ? "word" : "line"} positions`,
          `${length} compared ${granularity}`,
          `${asText(values.diffView) || "side-by-side"} view`,
          values.diffIgnoreWhitespace
            ? "Whitespace ignored"
            : "Whitespace compared",
          values.diffIgnoreCase ? "Case ignored" : "Case compared",
        ],
        data: { left, right, changes, granularity },
      };
    }
    case "age": {
      const result = calculateAge(
        parseDate(asText(values.birthDate)),
        values.targetDate ? parseDate(asText(values.targetDate)) : new Date(),
      );
      const milestone = Math.max(
        1000,
        Math.round(asNumber(values.ageMilestone || 10000, "milestone")),
      );
      const milestoneRemaining = Math.max(0, milestone - result.totalDays);
      return {
        text: `${result.years} years, ${result.months} months, ${result.days} days`,
        details: [
          `${result.totalDays.toLocaleString()} days alive`,
          `Next birthday in ${result.untilBirthday} days`,
          `Next birthday: ${result.nextBirthday}`,
          milestoneRemaining
            ? `${milestoneRemaining.toLocaleString()} days to the ${milestone.toLocaleString()}-day milestone`
            : `${milestone.toLocaleString()}-day milestone reached`,
        ],
        data: {
          ...result,
          milestone,
          milestoneRemaining,
          milestoneProgress: Math.min(100, (result.totalDays / milestone) * 100),
          timeline: asText(values.ageTimeline) || "life",
        },
      };
    }
    case "percentage": {
      const value = asNumber(values.value);
      const percent = asNumber(values.percent, "percentage");
      const mode = asText(values.percentageMode) || "of";
      if (mode === "change") {
        const comparison = asNumber(values.comparisonValue, "new value");
        if (value === 0)
          throw new Error("The starting value must be greater than zero.");
        const change = ((comparison - value) / Math.abs(value)) * 100;
        return {
          text: `${formatNumber(change, 6)}% ${change >= 0 ? "increase" : "decrease"}`,
          details: [
            `Starting value: ${formatNumber(value)}`,
            `New value: ${formatNumber(comparison)}`,
            `Difference: ${formatNumber(comparison - value)}`,
          ],
          data: { mode, result: change, value, comparison },
        };
      }
      if (mode === "reverse") {
        const divisor = 1 + percent / 100;
        if (divisor === 0) throw new Error("Percentage cannot be -100%.");
        const original = value / divisor;
        return {
          text: `Original value: ${formatNumber(original, 6)}`,
          details: [
            `Final value: ${formatNumber(value)}`,
            `Applied change: ${formatNumber(percent)}%`,
            `Change amount: ${formatNumber(value - original)}`,
          ],
          data: { mode, result: original, value, percent },
        };
      }
      const result = (value * percent) / 100;
      return {
        text: `${percent}% of ${value} = ${formatNumber(result, 6)}`,
        details: [
          `Increase: ${formatNumber(value + result)}`,
          `Decrease: ${formatNumber(value - result)}`,
        ],
        data: { mode, result, value, percent },
      };
    }
    case "unit": {
      const value = asNumber(values.value);
      const from = asText(values.from) || "m";
      const to = asText(values.to) || "ft";
      const category = asText(values.unitCategory) || "length";
      const precision = Math.max(
        0,
        Math.min(10, Math.round(asNumber(values.unitPrecision || 4))),
      );
      const factors: Record<string, Record<string, number>> = {
        length: {
          mm: 0.001,
          cm: 0.01,
          m: 1,
          km: 1000,
          in: 0.0254,
          ft: 0.3048,
          yd: 0.9144,
          mi: 1609.344,
        },
        weight: { mg: 0.000001, g: 0.001, kg: 1, oz: 0.0283495, lb: 0.45359237 },
        volume: { ml: 0.001, l: 1, cup: 0.236588, pt: 0.473176, gal: 3.78541 },
      };
      let result: number;
      if (category === "temperature") {
        const celsius =
          from === "c"
            ? value
            : from === "f"
              ? ((value - 32) * 5) / 9
              : value - 273.15;
        result =
          to === "c"
            ? celsius
            : to === "f"
              ? (celsius * 9) / 5 + 32
              : celsius + 273.15;
      } else {
        const scale = factors[category];
        if (!scale?.[from] || !scale?.[to])
          throw new Error("Choose supported units for this category.");
        result = (value * scale[from]) / scale[to];
      }
      return {
        text: `${value} ${from} = ${formatNumber(result, precision)} ${to}`,
        details: [
          `${titleCase(category)} conversion`,
          `${precision} decimal precision`,
          values.unitHistory !== false ? "Local history enabled" : "History hidden",
        ],
        data: { result, value, from, to, category, precision },
      };
    }
    case "password": {
      const password = securePassword(Number(values.length) || 20, values);
      const enabledSets = [
        values.passwordUppercase !== false,
        values.passwordLowercase !== false,
        values.passwordNumbers !== false,
        values.passwordSymbols !== false,
      ].filter(Boolean).length;
      const alphabetEstimate = [26, 26, 10, 12]
        .filter((_, index) =>
          [
            values.passwordUppercase !== false,
            values.passwordLowercase !== false,
            values.passwordNumbers !== false,
            values.passwordSymbols !== false,
          ][index],
        )
        .reduce((total, size) => total + size, 0);
      const entropy = Math.round(password.length * Math.log2(alphabetEstimate));
      const strength = entropy >= 100 ? "Excellent" : entropy >= 70 ? "Strong" : "Fair";
      return {
        text: password,
        details: [
          `${password.length} characters`,
          `${enabledSets} character sets`,
          `${entropy}-bit estimated entropy`,
          values.passwordPronounceable ? "Pronounceable pattern" : "Secure random values",
        ],
        data: { entropy, strength, enabledSets, pronounceable: Boolean(values.passwordPronounceable) },
      };
    }
    case "bmi": {
      const units = asText(values.bmiUnits) || "metric";
      const inputWeight = asNumber(values.weight, "weight");
      const inputHeight = asNumber(values.height, "height");
      const weightKg =
        units === "imperial" ? inputWeight * 0.45359237 : inputWeight;
      const heightM =
        units === "imperial" ? inputHeight * 0.0254 : inputHeight / 100;
      if (weightKg <= 0 || heightM <= 0)
        throw new Error("Weight and height must be greater than zero.");
      const bmi = weightKg / (heightM * heightM);
      const category =
        bmi < 18.5
          ? "Underweight"
          : bmi < 25
            ? "Healthy range"
            : bmi < 30
              ? "Overweight"
              : "Obesity range";
      const healthyMinKg = 18.5 * heightM * heightM;
      const healthyMaxKg = 24.9 * heightM * heightM;
      const healthyRange =
        units === "imperial"
          ? [healthyMinKg / 0.45359237, healthyMaxKg / 0.45359237]
          : [healthyMinKg, healthyMaxKg];
      return {
        text: `BMI ${bmi.toFixed(1)} - ${category}`,
        details: [
          `Weight: ${formatNumber(inputWeight)} ${units === "imperial" ? "lb" : "kg"}`,
          `Height: ${formatNumber(inputHeight)} ${units === "imperial" ? "in" : "cm"}`,
          values.bmiShowHealthyRange !== false
            ? `Estimated healthy weight: ${formatNumber(healthyRange[0])}-${formatNumber(healthyRange[1])} ${units === "imperial" ? "lb" : "kg"}`
            : "Healthy range hidden",
          "General screening estimate only",
        ],
        data: { bmi, category, units, healthyRange },
      };
    }
    case "loan": {
      const principal = asNumber(values.principal, "loan amount");
      const monthlyRate = asNumber(values.rate, "interest rate") / 1200;
      const months = Math.max(
        1,
        Math.round(asNumber(values.years, "term") * 12),
      );
      const payment =
        monthlyRate === 0
          ? principal / months
          : (principal * monthlyRate * (1 + monthlyRate) ** months) /
            ((1 + monthlyRate) ** months - 1);
      const extraPayment = Math.max(0, asNumber(values.extraPayment || 0));
      let balance = principal;
      let total = 0;
      let totalInterest = 0;
      let actualMonths = 0;
      const schedule: Array<{
        month: number;
        balance: number;
        principal: number;
        interest: number;
      }> = [];
      while (balance > 0.005 && actualMonths < months + 1) {
        actualMonths += 1;
        const interest = balance * monthlyRate;
        const principalPaid = Math.min(
          balance,
          Math.max(0, payment + extraPayment - interest),
        );
        if (principalPaid <= 0)
          throw new Error("The payment is too small to reduce the loan balance.");
        const paid = principalPaid + interest;
        balance = Math.max(0, balance - principalPaid);
        total += paid;
        totalInterest += interest;
        if (actualMonths === 1 || actualMonths % 12 === 0 || balance === 0)
          schedule.push({
            month: actualMonths,
            balance,
            principal: principalPaid,
            interest,
          });
      }
      const regularInterest = payment * months - principal;
      return {
        text: `${formatNumber(payment + extraPayment)} per month`,
        details: [
          `Total repaid: ${formatNumber(total)}`,
          `Total interest: ${formatNumber(totalInterest)}`,
          `${actualMonths} monthly payments`,
          extraPayment
            ? `Save ${formatNumber(regularInterest - totalInterest)} and ${months - actualMonths} months`
            : "No extra payment applied",
        ],
        data: {
          payment: payment + extraPayment,
          regularPayment: payment,
          extraPayment,
          total,
          totalInterest,
          actualMonths,
          monthsSaved: months - actualMonths,
          interestSaved: regularInterest - totalInterest,
          schedule,
          view: asText(values.loanView) || "balance",
        },
      };
    }
    case "compound-interest": {
      const principal = asNumber(values.principal, "starting amount");
      const contribution = asNumber(values.monthly, "contribution");
      const annualRate = asNumber(values.rate, "annual return") / 100;
      const years = Math.max(1, Math.round(asNumber(values.years, "years")));
      const months = years * 12;
      const compounding = Math.max(
        1,
        Math.round(asNumber(values.compoundingFrequency || 12)),
      );
      const monthlyRate =
        (1 + annualRate / compounding) ** (compounding / 12) - 1;
      const frequency = asText(values.contributionFrequency) || "monthly";
      const interval =
        frequency === "yearly" ? 12 : frequency === "quarterly" ? 3 : 1;
      let total = principal;
      let contributed = principal;
      const timeline: Array<{
        year: number;
        total: number;
        contributed: number;
        growth: number;
      }> = [];
      for (let month = 1; month <= months; month += 1) {
        if (
          values.contributionTiming === "beginning" &&
          (month - 1) % interval === 0
        ) {
          total += contribution;
          contributed += contribution;
        }
        total *= 1 + monthlyRate;
        if (
          values.contributionTiming !== "beginning" &&
          month % interval === 0
        ) {
          total += contribution;
          contributed += contribution;
        }
        if (month % 12 === 0)
          timeline.push({
            year: month / 12,
            total,
            contributed,
            growth: total - contributed,
          });
      }
      return {
        text: `Projected value: ${formatNumber(total)}`,
        details: [
          `Contributed: ${formatNumber(contributed)}`,
          `Estimated growth: ${formatNumber(total - contributed)}`,
          `${years} years - ${frequency} contributions`,
          `${compounding} compounding periods per year`,
        ],
        data: {
          total,
          contributed,
          growth: total - contributed,
          timeline,
          years,
          frequency,
          compounding,
        },
      };
    }
    case "tip": {
      const bill = asNumber(values.bill, "bill amount");
      const tipPercent = asNumber(values.tipPercent, "tip percentage");
      const tip = (bill * tipPercent) / 100;
      const people = Math.max(1, Math.round(asNumber(values.people, "people")));
      const exactShare = (bill + tip) / people;
      const roundMode = asText(values.tipRoundMode) || "none";
      const perPerson =
        roundMode === "up"
          ? Math.ceil(exactShare)
          : roundMode === "nearest"
            ? Math.round(exactShare)
            : exactShare;
      const roundedTotal = perPerson * people;
      return {
        text: `${formatNumber(perPerson)} per person`,
        details: [
          `Tip: ${formatNumber(tip)}`,
          `Total: ${formatNumber(roundedTotal)}`,
          `${people} people`,
          roundMode === "none"
            ? "Exact split"
            : `Rounding adjustment: ${formatNumber(roundedTotal - (bill + tip))}`,
        ],
        data: { bill, tip, tipPercent, people, perPerson, total: roundedTotal, roundMode },
      };
    }
    case "discount": {
      const price = asNumber(values.price, "price");
      const rate = asNumber(values.discount, "discount");
      const secondRate = Math.max(0, asNumber(values.secondDiscount || 0));
      const taxRate = Math.max(0, asNumber(values.salesTax || 0));
      const firstSalePrice = price * (1 - rate / 100);
      const discountedPrice = firstSalePrice * (1 - secondRate / 100);
      const savings = price - discountedPrice;
      const tax = discountedPrice * (taxRate / 100);
      const finalPrice = discountedPrice + tax;
      const effectiveRate = price ? (savings / price) * 100 : 0;
      return {
        text: `Final price: ${formatNumber(finalPrice)}`,
        details: [
          `You save: ${formatNumber(savings)}`,
          `${formatNumber(effectiveRate)}% effective discount`,
          `Tax: ${formatNumber(tax)}`,
          `Original: ${formatNumber(price)}`,
        ],
        data: { price, rate, secondRate, taxRate, savings, discountedPrice, tax, finalPrice, effectiveRate },
      };
    }
    case "vat": {
      const amount = asNumber(values.amount, "amount");
      const rate = asNumber(values.rate, "VAT rate") / 100;
      const add = asText(values.mode) !== "remove";
      const net = add ? amount : amount / (1 + rate);
      const gross = add ? amount * (1 + rate) : amount;
      const precision = Math.max(0, Math.min(4, Math.round(asNumber(values.vatPrecision || 2))));
      const currency = asText(values.vatCurrency) || "USD";
      const display = (value: number) =>
        `${currency} ${value.toLocaleString(undefined, { minimumFractionDigits: precision, maximumFractionDigits: precision })}`;
      return {
        text: add
          ? `Total with VAT: ${display(gross)}`
          : `Price before VAT: ${display(net)}`,
        details: [
          `Net: ${display(net)}`,
          `VAT amount: ${display(gross - net)}`,
          `Gross: ${display(gross)}`,
          `Rate: ${(rate * 100).toFixed(2)}%`,
        ],
        data: { amount, rate: rate * 100, net, vat: gross - net, gross, add, currency, precision },
      };
    }
    case "fuel-cost": {
      const enteredDistance = asNumber(values.distance, "distance");
      const distance = enteredDistance * (values.roundTrip ? 2 : 1);
      const efficiency = asNumber(values.efficiency, "fuel efficiency");
      const efficiencyUnit = asText(values.efficiencyUnit) || "l100km";
      const liters =
        efficiencyUnit === "kmpl"
          ? distance / efficiency
          : efficiencyUnit === "mpg"
            ? (distance / 1.609344 / efficiency) * 3.785411784
            : (distance * efficiency) / 100;
      const price = asNumber(values.fuelPrice, "fuel price");
      const cost = liters * price;
      const passengers = Math.max(1, Math.round(asNumber(values.passengers || 1)));
      return {
        text: `Estimated trip cost: ${formatNumber(cost)}`,
        details: [
          `Fuel needed: ${formatNumber(liters)} L`,
          `Distance: ${formatNumber(distance)} km`,
          `Per passenger: ${formatNumber(cost / passengers)}`,
          values.roundTrip ? "Round trip included" : "One-way trip",
        ],
        data: { distance, enteredDistance, efficiency, efficiencyUnit, liters, price, cost, passengers, perPassenger: cost / passengers, roundTrip: Boolean(values.roundTrip) },
      };
    }
    case "calories": {
      const weight = asNumber(values.weight, "weight");
      const height = asNumber(values.height, "height");
      const age = asNumber(values.age, "age");
      const bmr =
        10 * weight +
        6.25 * height -
        5 * age +
        (asText(values.gender) === "female" ? -161 : 5);
      const maintenance = bmr * asNumber(values.activity, "activity factor");
      const goal = asText(values.calorieGoal) || "maintain";
      const target = maintenance + (goal === "lose" ? -500 : goal === "gain" ? 350 : 0);
      const proteinPercent = Math.max(0, asNumber(values.proteinPercent || 30));
      const fatPercent = Math.max(0, asNumber(values.fatPercent || 30));
      const carbPercent = Math.max(0, 100 - proteinPercent - fatPercent);
      const macros = {
        protein: Math.round((target * proteinPercent) / 100 / 4),
        fat: Math.round((target * fatPercent) / 100 / 9),
        carbs: Math.round((target * carbPercent) / 100 / 4),
      };
      return {
        text: `${Math.round(target).toLocaleString()} kcal/day`,
        details: [
          `Estimated BMR: ${Math.round(bmr).toLocaleString()} kcal`,
          `Maintenance: ${Math.round(maintenance).toLocaleString()} kcal`,
          `Macros: ${macros.protein}g protein - ${macros.fat}g fat - ${macros.carbs}g carbs`,
          "Not medical advice",
        ],
        data: { bmr, maintenance, target, goal, macros, proteinPercent, fatPercent, carbPercent },
      };
    }
    case "pace": {
      const distance = asNumber(values.distance, "distance");
      const minutes = asNumber(values.minutes, "time");
      if (distance <= 0 || minutes <= 0)
        throw new Error("Distance and time must be greater than zero.");
      const paceUnit = asText(values.paceUnit) || "km";
      const pace =
        paceUnit === "mi" ? minutes / (distance / 1.609344) : minutes / distance;
      const paceMinutes = Math.floor(pace);
      const paceSeconds = Math.round((pace - paceMinutes) * 60);
      const lapDistance = Math.max(0.1, asNumber(values.lapDistance || 1));
      const lapCount = Math.max(1, Math.ceil(distance / lapDistance));
      const splits = Array.from({ length: Math.min(50, lapCount) }, (_, index) => {
        const completedDistance = Math.min(distance, (index + 1) * lapDistance);
        const splitMinutes = (minutes / distance) * completedDistance;
        return { lap: index + 1, distance: completedDistance, minutes: splitMinutes };
      });
      return {
        text: `${paceMinutes}:${String(paceSeconds).padStart(2, "0")} min/${paceUnit}`,
        details: [
          `Speed: ${formatNumber(distance / (minutes / 60))} km/h`,
          `${distance} km in ${minutes} minutes`,
          `${lapCount} lap splits at ${formatNumber(lapDistance)} km`,
        ],
        data: { distance, minutes, pace, paceUnit, speed: distance / (minutes / 60), lapDistance, splits },
      };
    }
    case "sleep": {
      const mode = asText(values.sleepMode) || "wake";
      const sourceTime = mode === "bed" ? values.bedtime : values.wakeTime;
      const [hours, minutes] = asText(sourceTime).split(":").map(Number);
      if (!Number.isFinite(hours) || !Number.isFinite(minutes))
        throw new Error("Choose a valid sleep time.");
      const latency = Math.max(0, asNumber(values.sleepLatency || 15));
      const preferredCycles = Math.max(3, Math.min(6, Math.round(asNumber(values.sleepCycles || 5))));
      const source = new Date(2000, 0, mode === "bed" ? 1 : 2, hours, minutes);
      const cycleOptions = Array.from(new Set([preferredCycles + 1, preferredCycles, preferredCycles - 1]))
        .filter((cycles) => cycles >= 3 && cycles <= 6);
      const recommendations = cycleOptions.map((cycles) => {
        const offset = (cycles * 90 + latency) * 60_000;
        const time = new Date(source.getTime() + (mode === "bed" ? offset : -offset));
        return {
          cycles,
          minutes: cycles * 90,
          time: time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
      });
      return {
        text: recommendations
          .map((item) => `${item.time} (${item.cycles} cycles)`)
          .join("\n"),
        details: [
          `Includes ${latency} minutes to fall asleep`,
          "Based on 90-minute sleep cycles",
          mode === "bed" ? "Suggested wake-up times" : "Suggested bedtimes",
        ],
        data: { mode, latency, preferredCycles, recommendations, sourceTime: asText(sourceTime) },
      };
    }
    case "time-duration": {
      const toMinutes = (value: unknown) => {
        const [hours, minutes] = asText(value).split(":").map(Number);
        return hours * 60 + minutes;
      };
      const start = toMinutes(values.startTime);
      let end = toMinutes(values.endTime);
      if (!Number.isFinite(start) || !Number.isFinite(end))
        throw new Error("Choose valid start and end times.");
      let overnight = false;
      if (end < start) {
        if (values.allowOvernight === false)
          throw new Error("End time is earlier than start time. Enable overnight calculation.");
        end += 24 * 60;
        overnight = true;
      }
      const grossDuration = end - start;
      const breakMinutes = Math.max(0, asNumber(values.breakMinutes || 0));
      const duration = Math.max(0, grossDuration - breakMinutes);
      return {
        text: `${Math.floor(duration / 60)} hours ${duration % 60} minutes`,
        details: [
          `${duration} total minutes`,
          `${breakMinutes} break minutes subtracted`,
          overnight ? "Ends the next day" : "Same-day duration",
          `Gross duration: ${Math.floor(grossDuration / 60)}h ${grossDuration % 60}m`,
        ],
        data: { start, end, grossDuration, breakMinutes, duration, overnight },
      };
    }
    case "invoice-total": {
      const subtotal = Math.max(0, asNumber(values.subtotal, "subtotal"));
      const taxRate = Math.max(0, asNumber(values.taxRate || 0));
      const discountRate = Math.max(0, asNumber(values.discountRate || 0));
      const amountPaid = Math.max(0, asNumber(values.amountPaid || 0));
      const shipping = Math.max(0, asNumber(values.shipping || 0));
      const order = asText(values.calculationOrder) || "discount-first";
      const discountBase = order === "tax-first" ? subtotal * (1 + taxRate / 100) : subtotal;
      const discount = discountBase * (discountRate / 100);
      const tax =
        order === "tax-first"
          ? subtotal * (taxRate / 100)
          : (subtotal - discount) * (taxRate / 100);
      const total = Math.max(0, subtotal - discount + tax + shipping);
      const balance = total - amountPaid;
      const currency = asText(values.invoiceCurrency) || "USD";
      const money = (value: number) => `${currency} ${formatNumber(value)}`;
      return {
        text: `Balance due: ${money(Math.max(0, balance))}`,
        details: [
          `Subtotal: ${money(subtotal)}`,
          `Discount: ${money(discount)}`,
          `Tax: ${money(tax)}`,
          balance < 0 ? `Credit: ${money(Math.abs(balance))}` : `Paid: ${money(amountPaid)}`,
        ],
        data: { subtotal, taxRate, tax, discountRate, discount, shipping, total, amountPaid, balance, currency, order },
      };
    }
    case "youtube-timestamp-link": {
      const id = getYoutubeId(asText(values.url));
      if (!id)
        throw new Error("Enter a valid YouTube video, Short, or live URL.");
      const minutes = Math.max(
        0,
        Math.floor(asNumber(values.minutes || 0, "minutes")),
      );
      const seconds = Math.max(
        0,
        Math.floor(asNumber(values.seconds || 0, "seconds")),
      );
      const total = minutes * 60 + seconds;
      const text = `https://youtu.be/${id}?t=${total}`;
      const chapterLines = asText(values.chapters)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const chapters = chapterLines.flatMap((line) => {
        const [rawLabel, rawTime] = line.split("|").map((part) => part.trim());
        if (!rawLabel || !rawTime) return [];
        const parts = rawTime.split(":").map(Number);
        if (
          !parts.length ||
          parts.some((part) => !Number.isFinite(part) || part < 0)
        )
          return [];
        const chapterSeconds =
          parts.length === 3
            ? parts[0] * 3600 + parts[1] * 60 + parts[2]
            : parts.length === 2
              ? parts[0] * 60 + parts[1]
              : parts[0];
        return [
          {
            label: rawLabel,
            time: rawTime,
            seconds: chapterSeconds,
            url: `https://youtu.be/${id}?t=${chapterSeconds}`,
          },
        ];
      });
      return {
        text,
        details: [
          `Starts at ${minutes}:${String(seconds).padStart(2, "0")}`,
          `${total} seconds`,
          chapters.length
            ? `${chapters.length} chapter links prepared`
            : "Works on web and mobile",
        ],
        data: { videoId: id, seconds: total, watchUrl: text, chapters },
      };
    }
    case "instagram-link-clean": {
      const original = requireHttpsUrl(values.url, "Instagram URL");
      const canonical = normalizeInstagramUrl(values.url);
      const removedParameters = [...original.searchParams.keys()];
      const text =
        values.linkRemoveTracking === false
          ? `${original.origin}${original.pathname}${original.search}${values.linkKeepFragment ? original.hash : ""}`
          : canonical;
      return {
        text,
        details: [
          values.linkRemoveTracking === false
            ? "Tracking parameters preserved"
            : `${removedParameters.length} tracking parameters removed`,
          values.linkKeepFragment ? "Fragment preserved" : "Fragment removed",
          "Ready to copy",
        ],
        data: {
          platform: "Instagram",
          original: original.toString(),
          url: text,
          removedParameters,
          showDiff: values.linkShowDiff !== false,
        },
      };
    }
    case "instagram-embed": {
      const url = normalizeInstagramUrl(values.url);
      const width = Math.max(280, Math.min(720, Math.round(asNumber(values.embedWidth || 500))));
      const theme = asText(values.embedTheme) || "light";
      const caption = values.embedShowCaption !== false;
      const blockquote = `<blockquote class="instagram-media" data-instgrm-permalink="${escapeHtml(url)}" data-instgrm-version="14" data-instgrm-captioned="${caption}" style="max-width:${width}px;min-width:280px;width:100%;color-scheme:${theme === "auto" ? "light dark" : theme}"></blockquote>`;
      const text = values.embedResponsive === false
        ? `${blockquote}\n<script async src="https://www.instagram.com/embed.js"></script>`
        : `<div style="max-width:${width}px;width:100%">${blockquote}</div>\n<script async src="https://www.instagram.com/embed.js"></script>`;
      return {
        text,
        details: [
          "Public posts and reels only",
          "Official Instagram embed script",
          `${width}px maximum width - ${theme} theme`,
        ],
        data: { platform: "Instagram", url, width, theme, caption, responsive: values.embedResponsive !== false },
      };
    }
    case "tiktok-embed": {
      const url = normalizeTikTokUrl(values.url);
      const videoId = url.split("/").pop()!;
      const width = Math.max(280, Math.min(720, Math.round(asNumber(values.embedWidth || 360))));
      const theme = asText(values.embedTheme) || "light";
      const blockquote = `<blockquote class="tiktok-embed" cite="${escapeHtml(url)}" data-video-id="${videoId}" style="max-width:${width}px;min-width:280px;color-scheme:${theme === "auto" ? "light dark" : theme}"><section></section></blockquote>`;
      const text = values.embedResponsive === false ? `${blockquote}\n<script async src="https://www.tiktok.com/embed.js"></script>` : `<div style="max-width:${width}px;width:100%">${blockquote}</div>\n<script async src="https://www.tiktok.com/embed.js"></script>`;
      return {
        text,
        details: [
          "Public videos only",
          "Official TikTok embed script",
          `${width}px maximum width - ${theme} theme`,
        ],
        data: { platform: "TikTok", url, videoId, width, theme, responsive: values.embedResponsive !== false },
      };
    }
    case "x-embed": {
      const url = normalizeXPostUrl(values.url);
      const width = Math.max(280, Math.min(720, Math.round(asNumber(values.embedWidth || 500))));
      const theme = asText(values.embedTheme) || "light";
      const conversation = values.embedShowCaption !== false ? "none" : "all";
      const text = `<blockquote class="twitter-tweet" data-theme="${theme}" data-conversation="${conversation}" data-width="${width}"><a href="${escapeHtml(url)}"></a></blockquote>\n<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>`;
      return {
        text,
        details: [
          "Public posts only",
          "Official X widgets script",
          `${width}px width - ${theme} theme`,
        ],
        data: { platform: "X", url, width, theme, conversation },
      };
    }
    case "facebook-embed": {
      const url = normalizeFacebookUrl(values.url);
      const width = Math.max(280, Math.min(720, Math.round(asNumber(values.embedWidth || 500))));
      const showText = values.embedShowCaption !== false;
      const plugin = `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url)}&show_text=${showText}&width=${width}`;
      const iframe = `<iframe src="${escapeHtml(plugin)}" width="${width}" height="680" style="border:none;overflow:hidden;max-width:100%" scrolling="no" frameborder="0" allowfullscreen="true" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"></iframe>`;
      const text = values.embedResponsive === false ? iframe : `<div style="max-width:${width}px;width:100%;overflow:hidden">${iframe}</div>`;
      return {
        text,
        details: [
          "Public Facebook posts only",
          "Official post plugin URL",
          `${width}px ${values.embedResponsive === false ? "fixed" : "responsive"} container`,
        ],
        data: { platform: "Facebook", url, width, showText, responsive: values.embedResponsive !== false },
      };
    }
    case "social-share-link": {
      const url = requireHttpsUrl(values.url, "page URL").toString();
      const message = values.shareIncludeMessage === false ? "" : asText(values.message).trim();
      const platform = asText(values.platform) || "x";
      const links: Record<string, string> = {
        x: `https://x.com/intent/post?text=${encodeURIComponent(message)}&url=${encodeURIComponent(url)}`,
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
        reddit: `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(message)}`,
        whatsapp: `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`.trim())}`,
      };
      if (!links[platform])
        throw new Error("Choose a supported sharing platform.");
      return {
        text: links[platform],
        details: [
          `Built for ${titleCase(platform)}`,
          "URL safely encoded",
          values.shareOpenNewTab === false ? "Same-tab action" : "New-tab action",
        ],
        data: { platform, url, message, preview: asText(values.sharePreview) || "dialog", openNewTab: values.shareOpenNewTab !== false },
      };
    }
    case "tweet-counter": {
      const linkWeight = Math.max(20, Math.min(30, Math.round(asNumber(values.xLinkWeight || 23))));
      const urls = input.match(/https?:\/\/\S+/g) || [];
      const rawCharacters = [...input].length;
      const weightedCharacters = values.xWeightedCount === false
        ? rawCharacters
        : rawCharacters - urls.reduce((total, url) => total + [...url].length, 0) + urls.length * linkWeight;
      const remaining = 280 - weightedCharacters;
      const words = input.trim() ? input.trim().split(/\s+/).length : 0;
      const thread = values.xThreadSplit === false || weightedCharacters <= 280
        ? [input]
        : input.match(new RegExp(`.{1,${values.xThreadNumbering === false ? 280 : 274}}(?:\\s|$)`, "gs"))?.map((part) => part.trim()) || [input];
      const numberedThread = values.xThreadNumbering === false || thread.length === 1
        ? thread
        : thread.map((post, index) => `${post} ${index + 1}/${thread.length}`);
      return {
        text: numberedThread.join("\n\n---\n\n"),
        details: [
          `${weightedCharacters} / 280 weighted characters`,
          `${Math.max(0, remaining)} remaining`,
          remaining < 0
            ? `${numberedThread.length} post thread prepared`
            : "Within the standard limit",
          `${words} words - ${urls.length} links`,
        ],
        data: { rawCharacters, weightedCharacters, remaining, words, urls: urls.length, thread: numberedThread, linkWeight },
      };
    }
    case "linkedin-format": {
      const paragraphs = input
        .split(/\n+|(?<=[.!?])\s+(?=[A-Z])/)
        .map((part) => part.trim())
        .filter(Boolean);
      const hookLines = Math.max(1, Math.min(5, Math.round(asNumber(values.linkedinHookLines || 3))));
      const cta = values.linkedinAddCta === false ? "" : asText(values.linkedinCta).trim() || "What would you add?";
      const text = `${paragraphs.join("\n\n")}${cta ? `\n\n${cta}` : ""}`;
      return {
        text,
        details: [
          `${paragraphs.length} readable blocks`,
          `Hook fold after ${hookLines} lines`,
          cta ? "Closing conversation prompt added" : "No closing prompt",
          `${[...text].length} characters`,
        ],
        data: { paragraphs, hookLines, cta, preview: asText(values.linkedinPreview) || "desktop" },
      };
    }
    case "social-format": {
      const platform = asText(values.platform) || "instagram";
      const cleaned = input.trim().replace(/\n{3,}/g, "\n\n");
      const limits: Record<string, number> = { x: 280, instagram: 2200, linkedin: 3000, facebook: 63206 };
      const hashtags = values.socialHashtagPlacement === "none" ? "" : socialTags(cleaned, 8);
      let text =
        platform === "x"
          ? cleaned
          : platform === "linkedin"
            ? `${cleaned}\n\nWhat do you think?`
            : platform === "instagram"
              ? `${cleaned}${values.socialHashtagPlacement === "end" && hashtags ? `\n\n${hashtags}` : ""}`
              : cleaned;
      const limit = limits[platform] || 2200;
      const truncated = values.socialRespectLimit !== false && [...text].length > limit;
      if (truncated) text = [...text].slice(0, limit - 1).join("") + "…";
      return {
        text,
        details: [
          `Formatted for ${titleCase(platform)}`,
          `${[...text].length} characters`,
          truncated ? `Trimmed to ${limit} characters` : `Within ${limit} character limit`,
          values.socialHashtagPlacement === "first-comment" ? "Hashtags prepared for first comment" : "Post body ready",
        ],
        data: { platform, limit, truncated, hashtags, hashtagPlacement: asText(values.socialHashtagPlacement) || "end", preview: asText(values.socialPreview) || "mobile" },
      };
    }
    case "hashtag-generator": {
      const count = Math.round(asNumber(values.count || 15, "hashtag count"));
      const strategy = asText(values.hashtagStrategy) || "mixed";
      const scoreFloor = Math.max(30, Math.min(90, Math.round(asNumber(values.hashtagMinScore || 60))));
      const tags = socialTags(asText(values.topic), Math.min(30, count + 8)).split(" ").filter(Boolean);
      const scored = tags.map((tag, index) => ({
        tag,
        score: Math.max(scoreFloor, 96 - index * 4),
        cluster: strategy === "broad" ? "broad" : strategy === "niche" ? "niche" : index % 3 === 0 ? "broad" : index % 3 === 1 ? "focused" : "niche",
      })).filter((item) => item.score >= scoreFloor).slice(0, Math.max(5, Math.min(30, count)));
      const text = scored.map((item) => item.tag).join(" ");
      return {
        text,
        details: [
          `${scored.length} hashtags`,
          `${titleCase(strategy)} strategy`,
          `${scoreFloor}% minimum relevance`,
          values.hashtagGroup === false ? "Single set" : "Broad, focused, and niche clusters",
        ],
        data: { tags: scored, strategy, scoreFloor, grouped: values.hashtagGroup !== false },
      };
    }
    case "youtube-titles": {
      const topic = titleCase(asText(values.topic));
      const audience = asText(values.audience) || "beginners";
      const tone = titleCase(asText(values.tone) || "practical");
      const pattern = asText(values.titlePattern) || "balanced";
      const maxLength = Math.max(
        40,
        Math.min(100, Math.round(asNumber(values.titleMaxLength || 70))),
      );
      const count = Math.max(
        4,
        Math.min(10, Math.round(asNumber(values.titleCount || 8))),
      );
      const candidates = [
        `${topic}: The Complete Guide for ${titleCase(audience)}`,
        `I Tried ${topic} — Here’s What Actually Worked`,
        `7 ${tone} Ways to Improve ${topic}`,
        `Before You Start ${topic}, Watch This`,
        `${topic} Made Simple in 10 Minutes`,
        `The Biggest ${topic} Mistakes to Avoid`,
        `How ${titleCase(audience)} Can Get Better at ${topic}`,
        `${topic}: From First Step to Real Result`,
        `${topic} Explained: A Practical Starting Point`,
        `The ${topic} Workflow I Would Use Today`,
      ];
      const titles = candidates
        .map((title, index) => {
          const clipped =
            [...title].length > maxLength
              ? `${[...title].slice(0, maxLength - 1).join("")}…`
              : title;
          const searchBonus =
            pattern === "search" &&
            clipped.toLowerCase().startsWith(topic.toLowerCase())
              ? 8
              : 0;
          const curiosityBonus =
            pattern === "curiosity" &&
            /before|tried|biggest|would/i.test(clipped)
              ? 8
              : 0;
          return {
            title: clipped,
            length: [...clipped].length,
            score: Math.min(98, 82 - index * 2 + searchBonus + curiosityBonus),
          };
        })
        .sort((left, right) => right.score - left.score)
        .slice(0, count);
      return {
        text: titles.map((item) => item.title).join("\n"),
        details: [
          `${titles.length} title options`,
          `${tone} direction`,
          `${maxLength} character ceiling - ${pattern} pattern`,
          "No guaranteed or misleading claims",
        ],
        data: { titles, tone, pattern, maxLength },
      };
    }
    case "instagram-captions": {
      const topic = asText(values.topic);
      const tone = asText(values.tone) || "friendly";
      const hookStyle = asText(values.captionHook) || "question";
      const hook =
        hookStyle === "statement"
          ? `${titleCase(topic)} changed the way I work.`
          : hookStyle === "story"
            ? `I nearly skipped ${topic} - then this happened.`
            : `What would change if ${topic} felt simpler?`;
      const ctaMode = asText(values.captionCta) || "comment";
      const cta =
        ctaMode === "save"
          ? "Save this for your next project."
          : ctaMode === "share"
            ? "Share this with someone building a better workflow."
            : "Tell me what you are trying in the comments.";
      const tags =
        values.captionHashtagPlacement === "none"
          ? ""
          : socialTags(topic, 8);
      const body = `${hook}\n\nHere is what I learned, what I would repeat, and what I would skip next time.\n\n${cta}`;
      const text =
        values.captionHashtagPlacement === "end" && tags
          ? `${body}\n\n${tags}`
          : body;
      const altText =
        values.captionAltText === false
          ? ""
          : `Alt text suggestion: A visual post about ${topic}, presented in a ${tone} style.`;
      return {
        text,
        details: [
          `${titleCase(tone)} tone`,
          `${titleCase(hookStyle)} hook - ${ctaMode} CTA`,
          values.captionHashtagPlacement === "first-comment"
            ? "Hashtags prepared separately"
            : tags
              ? "Hashtags included"
              : "No hashtags",
          altText ? "Alt-text suggestion prepared" : "Alt text skipped",
        ],
        data: {
          hook,
          body,
          cta,
          tags,
          altText,
          tone,
          hookStyle,
          ctaMode,
          hashtagPlacement: asText(values.captionHashtagPlacement) || "end",
        },
      };
    }
    case "social-bio": {
      const name = asText(values.name);
      const niche = asText(values.niche);
      const platform = asText(values.bioPlatform) || "instagram";
      const limits: Record<string, number> = {
        instagram: 150,
        x: 160,
        linkedin: 220,
      };
      const limit = limits[platform] || 150;
      const cta =
        values.bioIncludeCta === false ? "" : asText(values.bioCta).trim();
      const candidates = [
        `${name} | ${titleCase(niche)}`,
        `Helping people make ${niche} simpler.`,
        `${titleCase(niche)} - useful ideas, clear systems, no fluff.`,
        `${name} - Building better ways to do ${niche}.`,
        `Practical ${niche} for curious people.`,
      ];
      const bios = candidates.map((bio) => {
        const combined = cta ? `${bio}\n${cta}` : bio;
        const clipped =
          [...combined].length > limit
            ? `${[...combined].slice(0, limit - 1).join("")}…`
            : combined;
        return {
          bio: clipped,
          length: [...clipped].length,
          remaining: limit - [...clipped].length,
        };
      });
      return {
        text: bios.map((item) => item.bio).join("\n---\n"),
        details: [
          `${bios.length} bio options`,
          `${titleCase(asText(values.tone) || "clear")} style`,
          `${titleCase(platform)} - ${limit} character limit`,
          cta ? "Call to action included" : "No call to action",
        ],
        data: { bios, platform, limit, cta },
      };
    }
    case "whatsapp-link": {
      const phone = asText(values.phone).replace(/\D/g, "");
      if (phone.length < 7)
        throw new Error("Enter a phone number with country code.");
      const webMode = values.whatsappOpenMode === "web";
      const text = webMode
        ? `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(asText(values.message))}`
        : `https://wa.me/${phone}?text=${encodeURIComponent(asText(values.message))}`;
      return {
        text,
        details: [
          webMode
            ? "Web-first click-to-chat URL"
            : "App-first click-to-chat URL",
          `Phone ending ${phone.slice(-4)}`,
          values.whatsappQr === false
            ? "QR code disabled"
            : `${Number(values.whatsappQrSize || 640)}px QR requested`,
        ],
        data: {
          phoneMasked: `••••${phone.slice(-4)}`,
          message: asText(values.message),
          openMode: webMode ? "web" : "app",
          qrRequested: values.whatsappQr !== false,
        },
      };
    }
    case "viral-hooks": {
      const topic = asText(values.topic);
      const audience = asText(values.audience);
      const style = asText(values.style) || "curiosity";
      const tone = asText(values.hookTone) || "direct";
      const count = Math.max(
        4,
        Math.min(10, Math.round(asNumber(values.hookCount || 8))),
      );
      const candidates = [
        `Most ${audience} waste time on ${topic} — here’s the simpler approach.`,
        `I wish I knew this about ${topic} sooner.`,
        `Before you try ${topic}, check these three things.`,
        `The uncomfortable truth about ${topic}.`,
        `A 10-minute way for ${audience} to improve ${topic}.`,
        `Stop overcomplicating ${topic}. Start here.`,
        `What nobody tells ${audience} about ${topic}.`,
        `I tested the common advice on ${topic}. This is what held up.`,
        `The first ${topic} decision matters more than the last five.`,
        `${titleCase(audience)}: try this before spending more time on ${topic}.`,
      ];
      const cta = values.hookIncludeCta ? " Keep reading for the practical steps." : "";
      const hooks = candidates.slice(0, count).map((hook, index) => ({
        hook: `${tone === "warm" ? "A friendly thought: " : tone === "bold" ? "Bold take: " : ""}${hook}${cta}`,
        score: Math.max(72, 94 - index * 3),
        framework: [style, "problem", "story", "list"][index % 4],
      }));
      return {
        text: hooks.map((item) => item.hook).join("\n"),
        details: [
          `${hooks.length} hook options`,
          `${titleCase(style)} framework - ${tone} tone`,
          values.hookIncludeCta ? "Next-step prompt included" : "Hook-only cards",
          "No guaranteed outcomes",
        ],
        data: { hooks, style, tone, ctaIncluded: Boolean(values.hookIncludeCta) },
      };
    }
    case "username-generator": {
      const name = slugify(asText(values.name)).replace(/-/g, "");
      const niche = slugify(asText(values.niche)).replace(/-/g, "");
      const separator =
        values.usernameSeparator === "dot"
          ? "."
          : values.usernameSeparator === "underscore"
            ? "_"
            : "";
      const maxLength = Math.max(
        8,
        Math.min(30, Math.round(asNumber(values.usernameMaxLength || 20))),
      );
      const count = Math.max(
        6,
        Math.min(18, Math.round(asNumber(values.usernameCount || 12))),
      );
      const suffixes = [
        "hq",
        "lab",
        "daily",
        "studio",
        "guide",
        "works",
        "notes",
        "zone",
      ];
      const variants = [
        ...new Set([
          `${name}${separator}${niche}`,
          `${niche}${separator}by${separator}${name}`,
          ...suffixes.map((suffix) => `${name}${separator}${suffix}`),
          `the${separator}${name}`,
          `${name}${separator}creates`,
          ...(values.usernameIncludeNumbers
            ? [24, 365, 101, 7].map(
                (number) => `${name}${separator}${number}`,
              )
            : []),
        ]),
      ]
        .filter(Boolean)
        .map((username) => username.slice(0, maxLength))
        .filter((username, index, all) => all.indexOf(username) === index)
        .slice(0, count);
      const usernames = variants.map((username) => ({
        username,
        length: username.length,
        readability: username.length <= 15 ? "high" : "good",
      }));
      return {
        text: usernames.map((item) => item.username).join("\n"),
        details: [
          `${usernames.length} username ideas`,
          `${maxLength} character maximum`,
          separator ? `${values.usernameSeparator} separator` : "No separator",
          "Availability not checked",
        ],
        data: { usernames, maxLength, separator: asText(values.usernameSeparator) || "none", includesNumbers: Boolean(values.usernameIncludeNumbers) },
      };
    }
    default:
      throw new Error("Unknown processing operation.");
  }
}
