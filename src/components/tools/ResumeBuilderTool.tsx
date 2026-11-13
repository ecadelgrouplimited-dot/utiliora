"use client";

import NextImage from "next/image";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Briefcase,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Plus,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  slugify,
} from "@/lib/text-tools";
import {
  useLocale,
} from "@/components/LocaleProvider";
import {
  ResultList,
  ResumeApplicationPack,
  ResumeData,
  ResumeEducation,
  ResumeExperience,
  ResumeLink,
  ResumePersonalInfo,
  ResumeTemplate,
  ToolHeading,
  buildResumeApplicationPack,
  buildResumeAtsReport,
  buildResumeFromImportedText,
  buildResumePlainText,
  copyTextToClipboard,
  createDefaultResumeData,
  decodeBase64Url,
  downloadBlobFile,
  downloadCsv,
  downloadTextFile,
  encodeBase64Url,
  escapeHtml,
  extractImportantKeywords,
  extractTextFromDocumentFile,
  extractTextFromPdfDocument,
  formatNumericValue,
  hexToRgb,
  normalizeUploadedText,
  sanitizeResumeAccentColor,
  sanitizeResumeData,
  tailorResumeForJobDescription,
} from "./shared";

interface ResumeStarterProfile {
  id: string;
  label: string;
  description: string;
  template: ResumeTemplate;
  accentColor?: string;
  personal: ResumePersonalInfo;
  skills: string[];
  experience: Array<Omit<ResumeExperience, "id">>;
  education: Array<Omit<ResumeEducation, "id">>;
  links: Array<Omit<ResumeLink, "id">>;
}

const RESUME_STARTER_PROFILES: ResumeStarterProfile[] = [
  {
    id: "software-engineer",
    label: "Software engineer",
    description: "Backend/frontend impact-focused profile.",
    template: "modern",
    accentColor: "#1f6feb",
    personal: {
      fullName: "Alex Morgan",
      headline: "Senior Software Engineer",
      email: "alex@domain.com",
      phone: "+1 (555) 210-3000",
      location: "Seattle, WA",
      website: "https://alexmorgan.dev",
      summary:
        "Product-oriented software engineer with 8+ years delivering scalable web platforms, performance optimizations, and high-availability services used by millions.",
    },
    skills: ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "AWS", "Redis", "Docker"],
    experience: [
      {
        role: "Senior Software Engineer",
        company: "Orbit Commerce",
        location: "Remote",
        startDate: "2022-01",
        endDate: "",
        current: true,
        highlights:
          "Led migration from monolith to modular services, improving deployment frequency by 3x.\nOptimized checkout APIs and cut P95 latency by 41%.\nMentored 5 engineers and established engineering quality standards.",
      },
      {
        role: "Software Engineer",
        company: "Nimbus Labs",
        location: "Austin, TX",
        startDate: "2018-05",
        endDate: "2021-12",
        current: false,
        highlights:
          "Built analytics dashboard used by 2,500+ business users.\nReduced cloud spend by 28% through workload and caching optimizations.\nImplemented CI/CD pipelines reducing release rollback incidents by 35%.",
      },
    ],
    education: [
      {
        school: "University of Texas",
        degree: "B.S.",
        field: "Computer Science",
        startDate: "2013-09",
        endDate: "2017-05",
        details: "Graduated with honors. Capstone: distributed event processing platform.",
      },
    ],
    links: [
      { label: "GitHub", url: "https://github.com/alexmorgan" },
      { label: "LinkedIn", url: "https://linkedin.com/in/alexmorgan" },
    ],
  },
  {
    id: "product-manager",
    label: "Product manager",
    description: "Growth and execution-oriented product profile.",
    template: "executive",
    accentColor: "#1f3347",
    personal: {
      fullName: "Jordan Lee",
      headline: "Senior Product Manager",
      email: "jordan@domain.com",
      phone: "+1 (555) 770-1221",
      location: "San Francisco, CA",
      website: "https://jordanlee.pm",
      summary:
        "Data-driven product manager with 7+ years shipping B2B SaaS initiatives, improving activation and retention through customer insight, experimentation, and cross-functional execution.",
    },
    skills: ["Roadmapping", "Product Discovery", "SQL", "A/B Testing", "Analytics", "Go-to-market", "Agile", "UX Research"],
    experience: [
      {
        role: "Senior Product Manager",
        company: "Atlas Ops",
        location: "Remote",
        startDate: "2021-03",
        endDate: "",
        current: true,
        highlights:
          "Defined and launched onboarding redesign that increased activation by 22%.\nPrioritized and delivered enterprise permissions suite adding $1.8M ARR.\nEstablished product health dashboard used in weekly leadership reviews.",
      },
      {
        role: "Product Manager",
        company: "Metricflow",
        location: "New York, NY",
        startDate: "2018-01",
        endDate: "2021-02",
        current: false,
        highlights:
          "Owned reporting product line with 40k MAU.\nDrove churn reduction project lowering monthly churn from 4.1% to 2.9%.\nBuilt partner integration roadmap and delivered first 6 integrations in two quarters.",
      },
    ],
    education: [
      {
        school: "University of Michigan",
        degree: "B.A.",
        field: "Economics",
        startDate: "2011-09",
        endDate: "2015-05",
        details: "Minor in Computer Science.",
      },
    ],
    links: [
      { label: "LinkedIn", url: "https://linkedin.com/in/jordanlee" },
      { label: "Portfolio", url: "https://jordanlee.pm/case-studies" },
    ],
  },
  {
    id: "ux-designer",
    label: "UX designer",
    description: "Research and product design profile.",
    template: "creative",
    accentColor: "#236f6a",
    personal: {
      fullName: "Taylor Brooks",
      headline: "Senior UX/UI Designer",
      email: "taylor@domain.com",
      phone: "+1 (555) 640-9302",
      location: "Chicago, IL",
      website: "https://taylor.design",
      summary:
        "UX/UI designer with 6+ years shaping intuitive B2B and consumer experiences. Strong in user research, interaction design, and design systems that improve product adoption.",
    },
    skills: ["Figma", "Design Systems", "Interaction Design", "UX Research", "Prototyping", "Usability Testing", "Accessibility", "Storytelling"],
    experience: [
      {
        role: "Senior UX Designer",
        company: "Northstar Health",
        location: "Remote",
        startDate: "2022-02",
        endDate: "",
        current: true,
        highlights:
          "Redesigned patient onboarding flow, reducing abandonment by 31%.\nBuilt cross-platform design system with 50+ reusable components.\nPartnered with engineering to improve accessibility from WCAG A to AA.",
      },
      {
        role: "Product Designer",
        company: "Beacon Suite",
        location: "Chicago, IL",
        startDate: "2019-06",
        endDate: "2022-01",
        current: false,
        highlights:
          "Led end-to-end design for analytics workspace used by 15k users.\nImplemented user research program and improved SUS score from 62 to 81.\nProduced interactive prototypes accelerating stakeholder alignment.",
      },
    ],
    education: [
      {
        school: "Illinois Institute of Art",
        degree: "BFA",
        field: "Interaction Design",
        startDate: "2014-09",
        endDate: "2018-05",
        details: "Dean's list, interaction and visual design specialization.",
      },
    ],
    links: [
      { label: "Portfolio", url: "https://taylor.design/work" },
      { label: "LinkedIn", url: "https://linkedin.com/in/taylorbrooks" },
    ],
  },
];

function createResumeFromStarter(starter: ResumeStarterProfile): ResumeData {
  return {
    template: starter.template,
    accentColor: starter.accentColor ?? "#1f6feb",
    photoDataUrl: "",
    photoFileName: "",
    personal: starter.personal,
    skills: starter.skills,
    experience: starter.experience.map((item) => ({ ...item, id: crypto.randomUUID() })),
    education: starter.education.map((item) => ({ ...item, id: crypto.randomUUID() })),
    links: starter.links.map((item) => ({ ...item, id: crypto.randomUUID() })),
  };
}

const RESUME_TEMPLATE_OPTIONS: Array<{ id: ResumeTemplate; label: string; description: string }> = [
  { id: "modern", label: "Modern", description: "Balanced two-column rhythm with clean spacing." },
  { id: "minimal", label: "Minimal", description: "Lightweight ATS-first layout with minimal decoration." },
  { id: "compact", label: "Compact", description: "Dense structure for one-page resumes." },
  { id: "executive", label: "Executive", description: "Strong hierarchy for senior leadership profiles." },
  { id: "creative", label: "Creative", description: "Color-forward style with expressive sectioning." },
  { id: "sidebar", label: "Sidebar", description: "Modern side rail for profile, skills, and links." },
  { id: "spotlight", label: "Spotlight", description: "Photo-centric hero header with polished spacing." },
];

const RESUME_ACCENT_PRESETS = ["#1f6feb", "#236f6a", "#1f3347", "#b25400", "#7a1fa2", "#0f766e", "#0b5fff"];

const RESUME_PHOTO_ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml";
const RESUME_PHOTO_MAX_BYTES = 2_000_000;

const RESUME_PRINT_CSS = `
.resume-doc { max-width: 900px; margin: 0 auto; display: grid; gap: 14px; color: #14213d; }
.resume-doc .resume-header { border-bottom: 1px solid #d3dbe5; padding-bottom: 10px; display: grid; gap: 8px; }
.resume-doc .resume-header h1 { margin: 0; font-size: 28px; }
.resume-doc .resume-headline { margin: 0; font-weight: 600; color: color-mix(in srgb, var(--resume-accent, #1f6feb) 80%, #1f2937 20%); }
.resume-doc .resume-contact { margin: 0; color: #4a5968; }
.resume-doc h2 { font-size: 16px; margin: 0 0 6px; text-transform: uppercase; letter-spacing: 0.04em; color: color-mix(in srgb, var(--resume-accent, #1f6feb) 75%, #1f2937 25%); }
.resume-doc .entry { margin-bottom: 10px; border: 1px solid #d3dbe5; border-radius: 10px; padding: 8px 10px; background: #fff; }
.resume-doc .entry-head { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; flex-wrap: wrap; }
.resume-doc .entry-head h3 { margin: 0; font-size: 15px; }
.resume-doc .entry-head p { margin: 0; font-weight: 600; }
.resume-doc .pill-row { display: flex; flex-wrap: wrap; gap: 6px; }
.resume-doc .pill { border: 1px solid color-mix(in srgb, var(--resume-accent, #1f6feb) 32%, #d3dbe5 68%); border-radius: 999px; padding: 3px 8px; font-size: 12px; color: color-mix(in srgb, var(--resume-accent, #1f6feb) 80%, #1f2937 20%); }
.resume-doc ul { margin: 6px 0 0; padding-left: 18px; }
.resume-doc .resume-header-main { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.resume-doc .resume-photo { width: 88px; height: 88px; border-radius: 50%; object-fit: cover; border: 2px solid color-mix(in srgb, var(--resume-accent, #1f6feb) 55%, #d3dbe5 45%); flex-shrink: 0; background: #f2f6fb; }
.resume-doc .resume-photo.resume-photo-placeholder { display: inline-flex; align-items: center; justify-content: center; font-weight: 700; letter-spacing: 0.02em; color: color-mix(in srgb, var(--resume-accent, #1f6feb) 70%, #1f2937 30%); }
.resume-template-compact .entry-head { display: block; }
.resume-template-minimal h2 { text-transform: none; letter-spacing: 0; }
.resume-template-executive .resume-header { border-bottom: 2px solid color-mix(in srgb, var(--resume-accent, #1f3347) 80%, #12253a 20%); }
.resume-template-creative .resume-header { border-bottom: 2px solid color-mix(in srgb, var(--resume-accent, #236f6a) 78%, #11413e 22%); }
.resume-template-sidebar .resume-doc-grid { display: grid; grid-template-columns: 240px 1fr; gap: 16px; }
.resume-template-sidebar .resume-sidebar { background: color-mix(in srgb, var(--resume-accent, #1f6feb) 8%, #ffffff 92%); border: 1px solid #d3dbe5; border-radius: 12px; padding: 12px; }
.resume-template-sidebar .resume-main { display: grid; gap: 10px; }
.resume-template-spotlight .resume-header { border: 0; padding: 14px; border-radius: 12px; background: color-mix(in srgb, var(--resume-accent, #1f6feb) 12%, #ffffff 88%); }
@media print {
  .resume-doc { max-width: none; }
}
`;

function getResumeInitials(name: string): string {
  const tokens = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (!tokens.length) return "YN";
  return tokens.map((token) => token[0]?.toUpperCase() ?? "").join("");
}

function buildResumeFileStem(resume: ResumeData): string {
  const stem = slugify(resume.personal.fullName.trim() || "resume");
  return stem || "resume";
}

function suggestExperienceHighlights(role: string, company: string): string {
  const safeRole = role || "core";
  const safeCompany = company || "the organization";
  return [
    `Led ${safeRole.toLowerCase()} initiatives at ${safeCompany}, improving team velocity by 30%.`,
    `Delivered a measurable project outcome that reduced cycle time by 25% and improved quality.`,
    `Partnered cross-functionally to launch high-impact work with clear business KPIs and stakeholder alignment.`,
  ].join("\n");
}

function generateProfessionalSummary(resume: ResumeData): string {
  const topSkills = resume.skills.slice(0, 5).join(", ");
  const latestExperience = resume.experience.find((item) => item.role || item.company);
  const role = latestExperience?.role || resume.personal.headline || "professional";
  const company = latestExperience?.company ? ` at ${latestExperience.company}` : "";
  const skillText = topSkills ? ` with strengths in ${topSkills}` : "";
  return `${role}${company} focused on delivering measurable outcomes${skillText}. Experienced in cross-functional execution, stakeholder communication, and turning complex goals into reliable results.`;
}

function formatMonthLabel(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  const isoMonthPattern = /^\d{4}-\d{2}$/;
  const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
  const normalized = isoMonthPattern.test(trimmed) ? `${trimmed}-01` : isoDatePattern.test(trimmed) ? trimmed : "";
  if (!normalized) return trimmed;
  const date = new Date(`${normalized}T00:00:00`);
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleString("en-US", { month: "short", year: "numeric" });
}

function formatDateRange(startDate: string, endDate: string, current: boolean): string {
  const startLabel = formatMonthLabel(startDate) || "Start";
  const endLabel = current ? "Present" : formatMonthLabel(endDate) || "End";
  return `${startLabel} - ${endLabel}`;
}

function buildResumePrintHtml(resume: ResumeData): string {
  const safeAccentColor = sanitizeResumeAccentColor(resume.accentColor);
  const safeInitials = escapeHtml(getResumeInitials(resume.personal.fullName));
  const photoHtml = resume.photoDataUrl.trim()
    ? `<img class="resume-photo" src="${escapeHtml(resume.photoDataUrl)}" alt="${escapeHtml(
        resume.photoFileName || `${resume.personal.fullName || "Resume"} photo`,
      )}" />`
    : `<span class="resume-photo resume-photo-placeholder">${safeInitials}</span>`;
  const skillHtml = resume.skills.map((skill) => `<span class="pill">${escapeHtml(skill)}</span>`).join("");
  const linksHtml = resume.links
    .filter((item) => item.label.trim() || item.url.trim())
    .map(
      (item) => `<li><strong>${escapeHtml(item.label || "Link")}:</strong> ${escapeHtml(item.url || "-")}</li>`,
    )
    .join("");
  const experienceHtml = resume.experience
    .filter((item) => item.role.trim() || item.company.trim() || item.highlights.trim())
    .map((item) => {
      const bulletHtml = item.highlights
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => `<li>${escapeHtml(line)}</li>`)
        .join("");
      return `<article class="entry">
  <div class="entry-head">
    <h3>${escapeHtml(item.role || "Role")}</h3>
    <p>${escapeHtml(item.company || "Company")}</p>
  </div>
  <p class="muted">${escapeHtml(formatDateRange(item.startDate, item.endDate, item.current))}${
    item.location ? ` | ${escapeHtml(item.location)}` : ""
  }</p>
  ${bulletHtml ? `<ul>${bulletHtml}</ul>` : ""}
</article>`;
    })
    .join("");
  const educationHtml = resume.education
    .filter((item) => item.school.trim() || item.degree.trim() || item.field.trim() || item.details.trim())
    .map((item) => {
      const heading = [item.degree, item.field].filter(Boolean).join(", ");
      return `<article class="entry">
  <div class="entry-head">
    <h3>${escapeHtml(item.school || "School")}</h3>
    <p>${escapeHtml(heading || "Program")}</p>
  </div>
  <p class="muted">${escapeHtml(formatDateRange(item.startDate, item.endDate, false))}</p>
  ${item.details ? `<p>${escapeHtml(item.details)}</p>` : ""}
</article>`;
    })
    .join("");
  const summaryHtml = resume.personal.summary ? `<section><h2>Profile</h2><p>${escapeHtml(resume.personal.summary)}</p></section>` : "";
  const skillsSectionHtml = skillHtml ? `<section><h2>Skills</h2><div class="pill-row">${skillHtml}</div></section>` : "";
  const experienceSectionHtml = experienceHtml ? `<section><h2>Experience</h2>${experienceHtml}</section>` : "";
  const educationSectionHtml = educationHtml ? `<section><h2>Education</h2>${educationHtml}</section>` : "";
  const linksSectionHtml = linksHtml ? `<section><h2>Links</h2><ul>${linksHtml}</ul></section>` : "";
  const contactLine = escapeHtml(
    [resume.personal.email, resume.personal.phone, resume.personal.location, resume.personal.website].filter(Boolean).join(" | "),
  );
  const headerHtml = `<header class="resume-header">
  <div class="resume-header-main">
    <div>
      <h1>${escapeHtml(resume.personal.fullName || "Your Name")}</h1>
      <p class="resume-headline">${escapeHtml(resume.personal.headline || "Professional headline")}</p>
      <p class="resume-contact">${contactLine || "Contact details"}</p>
    </div>
    ${photoHtml}
  </div>
</header>`;

  if (resume.template === "sidebar") {
    return `<main class="resume-doc resume-template-${resume.template}" style="--resume-accent:${escapeHtml(safeAccentColor)};">
${headerHtml}
<div class="resume-doc-grid">
  <aside class="resume-sidebar">
    ${summaryHtml}
    ${skillsSectionHtml}
    ${linksSectionHtml}
  </aside>
  <section class="resume-main">
    ${experienceSectionHtml}
    ${educationSectionHtml}
  </section>
</div>
</main>`;
  }

  return `<main class="resume-doc resume-template-${resume.template}" style="--resume-accent:${escapeHtml(safeAccentColor)};">
${headerHtml}
${summaryHtml}
${skillsSectionHtml}
${experienceSectionHtml}
${educationSectionHtml}
${linksSectionHtml}
</main>`;
}

function buildResumeMarkdown(resume: ResumeData): string {
  const lines: string[] = [];
  lines.push(`# ${resume.personal.fullName || "Your Name"}`);
  lines.push(`**${resume.personal.headline || "Professional headline"}**`);
  const contact = [resume.personal.email, resume.personal.phone, resume.personal.location, resume.personal.website]
    .filter(Boolean)
    .join(" | ");
  if (contact) lines.push(contact);
  lines.push("");

  if (resume.personal.summary.trim()) {
    lines.push("## Profile");
    lines.push(resume.personal.summary.trim());
    lines.push("");
  }

  if (resume.skills.length) {
    lines.push("## Skills");
    lines.push(resume.skills.map((skill) => `- ${skill}`).join("\n"));
    lines.push("");
  }

  const filledExperience = resume.experience.filter((item) => item.role.trim() || item.company.trim() || item.highlights.trim());
  if (filledExperience.length) {
    lines.push("## Experience");
    for (const item of filledExperience) {
      const roleLine = `${item.role || "Role"} | ${item.company || "Company"}`;
      const metaLine = `${formatDateRange(item.startDate, item.endDate, item.current)}${item.location ? ` | ${item.location}` : ""}`;
      lines.push(`### ${roleLine}`);
      lines.push(metaLine);
      const highlights = item.highlights
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      for (const highlight of highlights) lines.push(`- ${highlight}`);
      lines.push("");
    }
  }

  const filledEducation = resume.education.filter((item) => item.school.trim() || item.degree.trim() || item.field.trim() || item.details.trim());
  if (filledEducation.length) {
    lines.push("## Education");
    for (const item of filledEducation) {
      lines.push(`### ${item.school || "School"}`);
      lines.push(`${[item.degree, item.field].filter(Boolean).join(", ") || "Program"} | ${formatDateRange(item.startDate, item.endDate, false)}`);
      if (item.details.trim()) lines.push(item.details.trim());
      lines.push("");
    }
  }

  const filledLinks = resume.links.filter((item) => item.label.trim() || item.url.trim());
  if (filledLinks.length) {
    lines.push("## Links");
    for (const item of filledLinks) {
      const label = item.label.trim() || "Link";
      const url = item.url.trim() || "#";
      lines.push(`- [${label}](${url})`);
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}

function buildResumeExportHtmlDocument(resume: ResumeData): string {
  const title = `${escapeHtml(resume.personal.fullName || "Resume")} - Utiliora`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 24px; font-family: "Segoe UI", Arial, sans-serif; background: #f6f8fb; }
    main.resume-doc { background: #fff; border: 1px solid #d3dbe5; border-radius: 14px; padding: 18px; }
    ${RESUME_PRINT_CSS}
  </style>
</head>
<body>
  ${buildResumePrintHtml(resume)}
</body>
</html>`;
}

type ResumeApplicationStatus = "draft" | "applied" | "interview" | "offer" | "rejected";

interface ResumeApplicationEntry {
  id: string;
  company: string;
  role: string;
  status: ResumeApplicationStatus;
  notes: string;
  appliedAt: string;
  createdAt: number;
  resumeScore: number;
  keywordCoverage: number;
}

function sanitizeResumeApplicationEntries(raw: unknown): ResumeApplicationEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => Boolean(item) && typeof item === "object")
    .map((item) => {
      const entry = item as Partial<ResumeApplicationEntry>;
      const status: ResumeApplicationStatus =
        entry.status === "draft" ||
        entry.status === "applied" ||
        entry.status === "interview" ||
        entry.status === "offer" ||
        entry.status === "rejected"
          ? entry.status
          : "applied";
      return {
        id: typeof entry.id === "string" && entry.id ? entry.id : crypto.randomUUID(),
        company: typeof entry.company === "string" ? entry.company : "",
        role: typeof entry.role === "string" ? entry.role : "",
        status,
        notes: typeof entry.notes === "string" ? entry.notes : "",
        appliedAt: typeof entry.appliedAt === "string" ? entry.appliedAt : "",
        createdAt: Number.isFinite(entry.createdAt) ? Number(entry.createdAt) : Date.now(),
        resumeScore: Number.isFinite(entry.resumeScore) ? Math.max(0, Math.min(100, Number(entry.resumeScore))) : 0,
        keywordCoverage: Number.isFinite(entry.keywordCoverage)
          ? Math.max(0, Math.min(100, Number(entry.keywordCoverage)))
          : 0,
      };
    })
    .filter((item) => item.company.trim() || item.role.trim())
    .slice(0, 300);
}

export function ResumeBuilderTool() {
  const { t } = useLocale();
  const storageKey = "utiliora-resume-builder-v1";
  const trackerStorageKey = "utiliora-resume-builder-applications-v1";
  const importRef = useRef<HTMLInputElement | null>(null);
  const resumeImportRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [resume, setResume] = useState<ResumeData>(() => createDefaultResumeData());
  const [skillDraft, setSkillDraft] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [isImportingResume, setIsImportingResume] = useState(false);
  const [applicationPack, setApplicationPack] = useState<ResumeApplicationPack | null>(null);
  const [tailoringSummary, setTailoringSummary] = useState("");
  const [applicationEntries, setApplicationEntries] = useState<ResumeApplicationEntry[]>([]);
  const [applicationDraft, setApplicationDraft] = useState<{
    company: string;
    role: string;
    status: ResumeApplicationStatus;
    notes: string;
    appliedAt: string;
  }>({
    company: "",
    role: "",
    status: "applied",
    notes: "",
    appliedAt: "",
  });
  const [status, setStatus] = useState("");

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromShareLink = params.get("resumeData");
      if (fromShareLink) {
        const decoded = decodeBase64Url(fromShareLink);
        const fromQuery = decoded ? sanitizeResumeData(JSON.parse(decoded)) : null;
        if (fromQuery) {
          setResume(fromQuery);
          setStatus(t("resume_builder.status.loaded_from_share", undefined, "Loaded resume data from shared link."));
          return;
        }
      }

      const stored = localStorage.getItem(storageKey);
      if (!stored) return;
      const sanitized = sanitizeResumeData(JSON.parse(stored));
      if (sanitized) setResume(sanitized);
    } catch {
      // Ignore malformed resume data.
    }
  }, [storageKey, t]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(resume));
    } catch {
      // Ignore storage failures.
    }
  }, [resume, storageKey]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(trackerStorageKey);
      if (!stored) return;
      setApplicationEntries(sanitizeResumeApplicationEntries(JSON.parse(stored)));
    } catch {
      // Ignore malformed tracker state.
    }
  }, [trackerStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(trackerStorageKey, JSON.stringify(applicationEntries));
    } catch {
      // Ignore storage failures.
    }
  }, [applicationEntries, trackerStorageKey]);

  const updatePersonal = <K extends keyof ResumePersonalInfo>(field: K, value: ResumePersonalInfo[K]) => {
    setResume((current) => ({ ...current, personal: { ...current.personal, [field]: value } }));
  };

  const updateExperience = (id: string, patch: Partial<ResumeExperience>) => {
    setResume((current) => ({
      ...current,
      experience: current.experience.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const updateEducation = (id: string, patch: Partial<ResumeEducation>) => {
    setResume((current) => ({
      ...current,
      education: current.education.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const updateLink = (id: string, patch: Partial<ResumeLink>) => {
    setResume((current) => ({
      ...current,
      links: current.links.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const resumeFileStem = useMemo(() => buildResumeFileStem(resume), [resume]);

  const resumeKeywords = useMemo(() => extractImportantKeywords(buildResumePlainText(resume)), [resume]);
  const jobKeywords = useMemo(() => extractImportantKeywords(jobDescription).slice(0, 35), [jobDescription]);
  const matchedKeywords = useMemo(() => {
    const resumeSet = new Set(resumeKeywords);
    return jobKeywords.filter((item) => resumeSet.has(item));
  }, [jobKeywords, resumeKeywords]);
  const coveragePercent = jobKeywords.length ? (matchedKeywords.length / jobKeywords.length) * 100 : 0;
  const missingKeywords = useMemo(() => {
    const matched = new Set(matchedKeywords);
    return jobKeywords.filter((keyword) => !matched.has(keyword));
  }, [jobKeywords, matchedKeywords]);

  const resumeScoreChecks = useMemo(
    () => [
      {
        label: "Header details",
        ok: Boolean(
          resume.personal.fullName.trim() &&
            resume.personal.headline.trim() &&
            (resume.personal.email.trim() || resume.personal.phone.trim()),
        ),
      },
      { label: "Summary quality", ok: resume.personal.summary.trim().length >= 80 },
      { label: "Skills depth", ok: resume.skills.length >= 6 },
      {
        label: "Experience coverage",
        ok:
          resume.experience.filter((item) => item.role.trim() || item.company.trim()).length >= 2 &&
          resume.experience.some((item) => item.highlights.trim().split(/\r?\n/).filter(Boolean).length >= 2),
      },
      { label: "Education", ok: resume.education.some((item) => item.school.trim() || item.degree.trim()) },
      { label: "Portfolio links", ok: resume.links.some((item) => item.url.trim()) },
    ],
    [resume],
  );
  const resumeQualityScore = useMemo(() => {
    const passed = resumeScoreChecks.filter((item) => item.ok).length;
    return Math.round((passed / resumeScoreChecks.length) * 100);
  }, [resumeScoreChecks]);

  const weakHighlightItem = useMemo(
    () =>
      resume.experience.find(
        (item) => item.role.trim() && item.company.trim() && item.highlights.trim().split(/\r?\n/).filter(Boolean).length < 2,
      ),
    [resume.experience],
  );
  const needsSummary = resume.personal.summary.trim().length < 80;
  const needsPhoto = !resume.photoDataUrl.trim();
  const needsLinks = !resume.links.some((item) => item.url.trim());
  const missingSkills = resume.skills.length < 8;
  const needsKeywordAlignment = jobKeywords.length > 0 && coveragePercent < 65 && missingKeywords.length > 0;
  const atsReport = useMemo(
    () =>
      buildResumeAtsReport(resume, {
        coveragePercent,
        hasJobDescription: Boolean(jobDescription.trim()),
        jobKeywordCount: jobKeywords.length,
      }),
    [coveragePercent, jobDescription, jobKeywords.length, resume],
  );
  const applicationStats = useMemo(() => {
    const applied = applicationEntries.filter((entry) => entry.status !== "draft");
    const interviews = applied.filter((entry) => entry.status === "interview").length;
    const offers = applied.filter((entry) => entry.status === "offer").length;
    const rejected = applied.filter((entry) => entry.status === "rejected").length;
    const interviewRate = applied.length ? Math.round((interviews / applied.length) * 100) : 0;
    const offerRate = applied.length ? Math.round((offers / applied.length) * 100) : 0;
    return {
      applied: applied.length,
      interviews,
      offers,
      rejected,
      interviewRate,
      offerRate,
    };
  }, [applicationEntries]);

  const downloadResumePdf = async () => {
    setStatus("Generating PDF...");
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({
        unit: "mm",
        format: "a4",
        compress: true,
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;
      const bottomY = pageHeight - margin;
      let y = margin;

      const accentRgb = (hexToRgb(sanitizeResumeAccentColor(resume.accentColor)) ?? "31, 111, 235")
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((value) => Number.isFinite(value) && value >= 0 && value <= 255);
      const accent: [number, number, number] =
        accentRgb.length === 3 ? [accentRgb[0], accentRgb[1], accentRgb[2]] : [31, 111, 235];

      const ensureSpace = (requiredHeight = 0) => {
        if (y + requiredHeight > bottomY) {
          pdf.addPage();
          y = margin;
        }
      };

      const drawLines = (lines: string[], fontSize = 10, lineHeight = 5, x = margin, maxWidth = contentWidth) => {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(fontSize);
        const rendered = lines.length ? lines : [""];
        for (const line of rendered) {
          const wrapped = pdf.splitTextToSize(line, Math.max(20, maxWidth)) as string[];
          const safeWrapped = wrapped.length ? wrapped : [""];
          for (const wrappedLine of safeWrapped) {
            ensureSpace(lineHeight);
            pdf.text(wrappedLine || " ", x, y);
            y += lineHeight;
          }
        }
      };

      const drawParagraph = (text: string, fontSize = 10, lineHeight = 5, x = margin, maxWidth = contentWidth) => {
        const parts = text
          .split(/\r?\n/)
          .map((part) => part.trim())
          .filter(Boolean);
        if (!parts.length) return;
        for (const part of parts) {
          drawLines([part], fontSize, lineHeight, x, maxWidth);
          y += 1.5;
        }
      };

      const drawSection = (title: string) => {
        ensureSpace(10);
        pdf.setDrawColor(...accent);
        pdf.setTextColor(...accent);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(11);
        pdf.text(title, margin, y);
        y += 2.5;
        pdf.setLineWidth(0.4);
        pdf.line(margin, y, pageWidth - margin, y);
        y += 4;
        pdf.setTextColor(20, 33, 61);
      };

      pdf.setTextColor(20, 33, 61);
      const hasRenderablePhoto =
        resume.photoDataUrl.startsWith("data:image/png") ||
        resume.photoDataUrl.startsWith("data:image/jpeg") ||
        resume.photoDataUrl.startsWith("data:image/jpg");
      const photoSize = hasRenderablePhoto ? 24 : 0;
      const headerGap = hasRenderablePhoto ? 6 : 0;
      const headerTextWidth = contentWidth - photoSize - headerGap;
      const photoX = pageWidth - margin - photoSize;
      const photoY = y;
      const headerYStart = y;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(22);
      const nameLines = pdf.splitTextToSize(resume.personal.fullName.trim() || "Your Name", Math.max(50, headerTextWidth)) as string[];
      drawLines(nameLines, 22, 8, margin, headerTextWidth);

      pdf.setTextColor(...accent);
      pdf.setFont("helvetica", "bold");
      drawLines([resume.personal.headline.trim() || "Professional headline"], 12, 6, margin, headerTextWidth);

      pdf.setTextColor(75, 85, 99);
      const headerContact =
        [resume.personal.email, resume.personal.phone, resume.personal.location, resume.personal.website]
          .map((item) => item.trim())
          .filter(Boolean)
          .join(" | ") || "Contact details";
      drawLines([headerContact], 9, 4.5, margin, headerTextWidth);

      if (hasRenderablePhoto) {
        try {
          const imageType = resume.photoDataUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
          pdf.addImage(resume.photoDataUrl, imageType, photoX, photoY, photoSize, photoSize);
        } catch {
          // Skip image rendering if format decoding fails.
        }
      }

      y = Math.max(y, headerYStart + (hasRenderablePhoto ? photoSize : 0)) + 2;
      pdf.setDrawColor(211, 219, 229);
      pdf.setLineWidth(0.4);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 6;
      pdf.setTextColor(20, 33, 61);

      if (resume.personal.summary.trim()) {
        drawSection("Profile");
        drawParagraph(resume.personal.summary.trim(), 10, 5);
        y += 1;
      }

      if (resume.skills.length) {
        drawSection("Skills");
        drawParagraph(resume.skills.join(" | "), 10, 5);
        y += 1;
      }

      const experienceEntries = resume.experience.filter(
        (item) => item.role.trim() || item.company.trim() || item.highlights.trim(),
      );
      if (experienceEntries.length) {
        drawSection("Experience");
        for (const item of experienceEntries) {
          ensureSpace(10);
          const heading = `${item.role.trim() || "Role"} - ${item.company.trim() || "Company"}`;
          pdf.setTextColor(20, 33, 61);
          pdf.setFont("helvetica", "bold");
          drawLines([heading], 10.5, 5);
          pdf.setTextColor(92, 106, 120);
          drawLines(
            [`${formatDateRange(item.startDate, item.endDate, item.current)}${item.location.trim() ? ` | ${item.location.trim()}` : ""}`],
            9,
            4.5,
          );
          pdf.setTextColor(20, 33, 61);
          const highlights = item.highlights
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
          for (const line of highlights) {
            drawLines([`- ${line}`], 9.8, 4.8, margin + 2, contentWidth - 2);
          }
          y += 1.5;
        }
      }

      const educationEntries = resume.education.filter(
        (item) => item.school.trim() || item.degree.trim() || item.field.trim() || item.details.trim(),
      );
      if (educationEntries.length) {
        drawSection("Education");
        for (const item of educationEntries) {
          ensureSpace(9);
          const heading = item.school.trim() || "School";
          const program = [item.degree.trim(), item.field.trim()].filter(Boolean).join(", ") || "Program";
          pdf.setTextColor(20, 33, 61);
          pdf.setFont("helvetica", "bold");
          drawLines([`${heading} - ${program}`], 10.3, 4.8);
          pdf.setTextColor(92, 106, 120);
          drawLines([formatDateRange(item.startDate, item.endDate, false)], 9, 4.4);
          pdf.setTextColor(20, 33, 61);
          if (item.details.trim()) {
            drawParagraph(item.details.trim(), 9.8, 4.8);
          }
          y += 1;
        }
      }

      const linkEntries = resume.links.filter((item) => item.label.trim() || item.url.trim());
      if (linkEntries.length) {
        drawSection("Links");
        for (const item of linkEntries) {
          const line = `${item.label.trim() || "Link"}: ${item.url.trim() || "-"}`;
          drawLines([line], 9.6, 4.6);
        }
      }

      const filename = `${resumeFileStem}.pdf`;
      const blob = pdf.output("blob");
      downloadBlobFile(filename, blob);
      setStatus(t("resume_builder.status.downloaded_file", { filename }, `Downloaded ${filename}.`));
      trackEvent("resume_pdf_download", {
        template: resume.template,
        pages: pdf.getNumberOfPages(),
        hasPhoto: Boolean(resume.photoDataUrl.trim()),
      });
    } catch {
      setStatus(t("resume_builder.status.pdf_failed", undefined, "PDF download failed. Try again or export DOC/HTML."));
    }
  };

  const downloadResumeMarkdown = () => {
    downloadTextFile(`${resumeFileStem}.md`, buildResumeMarkdown(resume), "text/markdown;charset=utf-8;");
    setStatus(t("resume_builder.status.exported_markdown", undefined, "Resume exported as Markdown."));
  };

  const downloadResumeText = () => {
    downloadTextFile(`${resumeFileStem}.txt`, buildResumePlainText(resume), "text/plain;charset=utf-8;");
    setStatus(t("resume_builder.status.exported_text", undefined, "Resume exported as plain text."));
  };

  const downloadResumeHtml = () => {
    downloadTextFile(`${resumeFileStem}.html`, buildResumeExportHtmlDocument(resume), "text/html;charset=utf-8;");
    setStatus(t("resume_builder.status.exported_html", undefined, "Resume exported as HTML."));
  };

  const downloadResumeDoc = () => {
    downloadTextFile(`${resumeFileStem}.doc`, buildResumeExportHtmlDocument(resume), "application/msword;charset=utf-8;");
    setStatus(t("resume_builder.status.exported_doc", undefined, "Resume exported as Word-compatible DOC."));
  };

  const autoAddKeywordSkills = () => {
    const additions = missingKeywords
      .slice(0, 8)
      .map((item) => item.trim())
      .filter(Boolean);
    if (!additions.length) {
      setStatus("No missing target keywords available to add.");
      return;
    }
    setResume((current) => ({
      ...current,
      skills: [...new Set([...current.skills, ...additions])].slice(0, 50),
    }));
    setStatus(`Added ${additions.length} keyword-oriented skill${additions.length > 1 ? "s" : ""}.`);
  };

  const autoAddCoreSkills = () => {
    const candidates = [
      "Communication",
      "Stakeholder Management",
      "Problem Solving",
      "Project Delivery",
      "Data Analysis",
      "Leadership",
      "Cross-functional Collaboration",
      "Strategic Planning",
    ];
    setResume((current) => ({
      ...current,
      skills: [...new Set([...current.skills, ...candidates])].slice(0, 50),
    }));
    setStatus("Added a balanced set of core resume skills.");
  };

  const importResumeFromFile = async (file: File | null) => {
    if (!file) return;
    setIsImportingResume(true);
    setStatus(`Importing ${file.name}...`);
    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith(".json")) {
        const raw = await file.text();
        const sanitized = sanitizeResumeData(JSON.parse(raw));
        if (!sanitized) throw new Error("invalid-json");
        setResume(sanitized);
        setStatus(t("resume_builder.status.imported_resume_json", undefined, "Imported resume JSON."));
        trackEvent("resume_import_json", { source: "file" });
        return;
      }

      let extracted = "";
      let source = "Text";
      const isPdf = lowerName.endsWith(".pdf") || file.type === "application/pdf";
      if (isPdf) {
        const parsedPdf = await extractTextFromPdfDocument(file, {
          pageRangeInput: "all",
          maxPages: 6,
          includePageMarkers: false,
        });
        extracted = parsedPdf.text;
        source = "PDF";
      } else {
        const parsedDocument = await extractTextFromDocumentFile(file, {
          convertHtmlToText: true,
        });
        extracted = parsedDocument.text;
        source = parsedDocument.source;
      }

      const normalized = normalizeUploadedText(extracted).trim();
      if (!normalized) {
        setStatus("No readable text was found in that file.");
        return;
      }
      const imported = buildResumeFromImportedText(normalized, resume);
      const sanitized = sanitizeResumeData(imported);
      if (!sanitized) throw new Error("invalid-import");
      setResume(sanitized);
      setStatus(`Imported resume content from ${source}. Review and adjust details before exporting.`);
      trackEvent("resume_import_document", { source, chars: normalized.length });
    } catch {
      setStatus(
        t(
          "resume_builder.status.import_file_failed",
          undefined,
          "Could not import this file. Try PDF, DOCX, TXT, HTML, RTF, or JSON.",
        ),
      );
    } finally {
      setIsImportingResume(false);
    }
  };

  const applyJobTailoring = () => {
    if (!jobDescription.trim()) {
      setStatus("Paste a target job description first.");
      return;
    }
    const tailored = tailorResumeForJobDescription(resume, jobDescription);
    setResume(tailored.resume);
    const summaryParts: string[] = [];
    if (tailored.addedSkills.length) {
      summaryParts.push(`added ${tailored.addedSkills.length} skills`);
    }
    if (tailored.rewrittenHighlights > 0) {
      summaryParts.push(`rewrote ${tailored.rewrittenHighlights} bullets`);
    }
    setTailoringSummary(
      summaryParts.length
        ? `Tailoring applied: ${summaryParts.join(", ")}.`
        : "Tailoring applied with summary/headline alignment.",
    );
    setStatus("Applied job-targeted tailoring to this resume.");
    trackEvent("resume_tailor_apply", {
      addedSkills: tailored.addedSkills.length,
      rewrittenHighlights: tailored.rewrittenHighlights,
      missingKeywords: tailored.missingKeywords.length,
    });
  };

  const generateApplicationPack = () => {
    if (!jobDescription.trim()) {
      setStatus("Paste a job description before generating the application pack.");
      return;
    }
    const pack = buildResumeApplicationPack(resume, jobDescription);
    setApplicationPack(pack);
    setStatus("Generated application pack (cover letter + recruiter email + LinkedIn message).");
    trackEvent("resume_application_pack_generate", {
      hasSummary: Boolean(resume.personal.summary.trim()),
      hasExperience: resume.experience.some((entry) => entry.highlights.trim()),
    });
  };

  const copyShareableResumeLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("resumeData", encodeBase64Url(JSON.stringify(resume)));
      const copied = await copyTextToClipboard(url.toString());
      setStatus(
        copied
          ? t("resume_builder.status.copied_share_link", undefined, "Copied shareable resume link.")
          : t("resume_builder.status.could_not_copy_share_link", undefined, "Could not copy shareable link."),
      );
      if (copied) {
        trackEvent("resume_share_link_copy", { template: resume.template });
      }
    } catch {
      setStatus(t("resume_builder.status.could_not_generate_share_link", undefined, "Could not generate shareable link."));
    }
  };

  const addApplicationEntry = () => {
    const company = applicationDraft.company.trim();
    const role = applicationDraft.role.trim();
    if (!company || !role) {
      setStatus("Add both company and role before saving to tracker.");
      return;
    }
    const entry: ResumeApplicationEntry = {
      id: crypto.randomUUID(),
      company,
      role,
      status: applicationDraft.status,
      notes: applicationDraft.notes.trim(),
      appliedAt: applicationDraft.appliedAt.trim(),
      createdAt: Date.now(),
      resumeScore: resumeQualityScore,
      keywordCoverage: Math.round(coveragePercent),
    };
    setApplicationEntries((current) => [entry, ...current].slice(0, 300));
    setApplicationDraft((current) => ({
      ...current,
      company: "",
      role: "",
      notes: "",
      appliedAt: "",
    }));
    setStatus(t("resume_builder.status.saved_tracker_entry", undefined, "Saved entry in application tracker."));
    trackEvent("resume_tracker_add", { status: entry.status, score: entry.resumeScore });
  };

  const exportApplicationTracker = () => {
    if (!applicationEntries.length) {
      setStatus(t("resume_builder.status.no_tracker_entries", undefined, "No tracker entries to export."));
      return;
    }
    const rows = applicationEntries.map((entry) => [
      entry.company,
      entry.role,
      entry.status,
      entry.appliedAt || "-",
      String(entry.resumeScore),
      String(entry.keywordCoverage),
      entry.notes.replace(/\s+/g, " ").trim(),
    ]);
    downloadCsv(
      `${resumeFileStem}-applications.csv`,
      ["Company", "Role", "Status", "Applied date", "Resume score", "Keyword coverage", "Notes"],
      rows,
    );
    setStatus(t("resume_builder.status.exported_tracker_csv", undefined, "Exported application tracker CSV."));
    trackEvent("resume_tracker_export", { entries: applicationEntries.length });
  };

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={FileText}
        title={t("resume_builder.heading.title", undefined, "Resume builder")}
        subtitle={t(
          "resume_builder.heading.subtitle",
          undefined,
          "Build modern resumes with file import, ATS simulation, job-tailored optimization, application-pack generation, and multi-format downloads.",
        )}
      />
      <div className="button-row">
        <span className="supporting-text">{t("resume_builder.template", undefined, "Template:")}</span>
        {RESUME_TEMPLATE_OPTIONS.map((option) => (
          <button
            key={option.id}
            className="chip-button"
            type="button"
            onClick={() => setResume((current) => ({ ...current, template: option.id }))}
            aria-pressed={resume.template === option.id}
            title={option.description}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="preset-row">
        <span className="supporting-text">{t("resume_builder.starter_profiles", undefined, "Starter profiles:")}</span>
        {RESUME_STARTER_PROFILES.map((starter) => (
          <button
            key={starter.id}
            className="chip-button"
            type="button"
            onClick={() => {
              setResume(createResumeFromStarter(starter));
              setStatus(
                t(
                  "resume_builder.status.loaded_starter_profile",
                  { label: starter.label },
                  `Loaded ${starter.label} starter profile.`,
                ),
              );
            }}
            title={starter.description}
          >
            {starter.label}
          </button>
        ))}
      </div>
      <div className="button-row">
        <button className="action-button secondary" type="button" onClick={() => resumeImportRef.current?.click()}>
          <Plus size={15} />
          {t("resume_builder.button.import_resume_file", undefined, "Import resume file")}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            downloadTextFile(`${resumeFileStem}-data.json`, JSON.stringify(resume, null, 2), "application/json;charset=utf-8;");
            setStatus(t("resume_builder.status.resume_json_exported", undefined, "Resume JSON exported."));
          }}
        >
          <Download size={15} />
          {t("resume_builder.button.export_json", undefined, "Export JSON")}
        </button>
        <button className="action-button secondary" type="button" onClick={() => importRef.current?.click()}>
          <Plus size={15} />
          {t("resume_builder.button.import_json", undefined, "Import JSON")}
        </button>
        <button className="action-button secondary" type="button" onClick={downloadResumeMarkdown}>
          <Download size={15} />
          Markdown
        </button>
        <button className="action-button secondary" type="button" onClick={downloadResumeText}>
          <Download size={15} />
          TXT
        </button>
        <button className="action-button secondary" type="button" onClick={downloadResumeHtml}>
          <Download size={15} />
          HTML
        </button>
        <button className="action-button secondary" type="button" onClick={downloadResumeDoc}>
          <Download size={15} />
          DOC
        </button>
        <button className="action-button" type="button" onClick={() => void downloadResumePdf()}>
          <Download size={15} />
          {t("resume_builder.button.download_pdf", undefined, "Download PDF")}
        </button>
        <button className="action-button secondary" type="button" onClick={() => void copyShareableResumeLink()}>
          <Share2 size={15} />
          {t("resume_builder.button.copy_share_link", undefined, "Copy share link")}
        </button>
      </div>
      <input
        ref={resumeImportRef}
        type="file"
        hidden
        accept=".pdf,.doc,.docx,.docm,.dotx,.dotm,.rtf,.txt,.md,.markdown,.html,.htm,.json,application/pdf,application/json"
        onChange={async (event) => {
          const file = event.target.files?.[0] ?? null;
          await importResumeFromFile(file);
          event.target.value = "";
        }}
      />
      <input
        ref={importRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try {
            const raw = await file.text();
            const sanitized = sanitizeResumeData(JSON.parse(raw));
            if (!sanitized) throw new Error("Invalid format");
            setResume(sanitized);
            setStatus(t("resume_builder.status.imported_resume_json", undefined, "Imported resume JSON."));
          } catch {
            setStatus(t("resume_builder.status.could_not_import_json", undefined, "Could not import this JSON file."));
          } finally {
            event.target.value = "";
          }
        }}
      />
      <input
        ref={photoInputRef}
        type="file"
        hidden
        accept={RESUME_PHOTO_ACCEPT}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          if (!file.type.startsWith("image/")) {
            setStatus("Please upload a valid profile image.");
            event.target.value = "";
            return;
          }
          if (file.size > RESUME_PHOTO_MAX_BYTES) {
            setStatus("Profile photo is too large. Keep it under 2 MB.");
            event.target.value = "";
            return;
          }
          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
              reader.onerror = () => reject(new Error("photo-read-failed"));
              reader.readAsDataURL(file);
            });
            if (!dataUrl) throw new Error("empty-photo");
            setResume((current) => ({
              ...current,
              photoDataUrl: dataUrl,
              photoFileName: file.name,
            }));
            setStatus("Profile photo updated.");
          } catch {
            setStatus("Could not read this profile photo.");
          } finally {
            event.target.value = "";
          }
        }}
      />
      {isImportingResume ? (
        <p className="supporting-text">
          {t("resume_builder.status.import_in_progress", undefined, "Import in progress. Large files can take a few seconds.")}
        </p>
      ) : null}
      <div className="split-panel">
        <div className="resume-editor">
          <div className="field-grid">
            <label className="field">
              <span>Full name</span>
              <input type="text" value={resume.personal.fullName} onChange={(event) => updatePersonal("fullName", event.target.value)} />
            </label>
            <label className="field">
              <span>Professional title</span>
              <input type="text" value={resume.personal.headline} onChange={(event) => updatePersonal("headline", event.target.value)} />
            </label>
            <label className="field">
              <span>Email</span>
              <input type="email" value={resume.personal.email} onChange={(event) => updatePersonal("email", event.target.value)} />
            </label>
            <label className="field">
              <span>Phone</span>
              <input type="text" value={resume.personal.phone} onChange={(event) => updatePersonal("phone", event.target.value)} />
            </label>
            <label className="field">
              <span>Location</span>
              <input type="text" value={resume.personal.location} onChange={(event) => updatePersonal("location", event.target.value)} />
            </label>
            <label className="field">
              <span>Website</span>
              <input type="url" value={resume.personal.website} onChange={(event) => updatePersonal("website", event.target.value)} />
            </label>
          </div>
          <div className="mini-panel">
            <div className="panel-head">
              <h3>Profile style</h3>
            </div>
            <div className="button-row">
              {resume.photoDataUrl ? (
                <NextImage
                  className="resume-profile-photo"
                  src={resume.photoDataUrl}
                  alt={resume.photoFileName || "Profile photo"}
                  width={96}
                  height={96}
                  unoptimized
                />
              ) : (
                <span className="resume-profile-photo resume-profile-photo-placeholder">{getResumeInitials(resume.personal.fullName)}</span>
              )}
              <button className="action-button secondary" type="button" onClick={() => photoInputRef.current?.click()}>
                <Plus size={15} />
                Upload photo
              </button>
              <button
                className="action-button secondary"
                type="button"
                onClick={() => {
                  setResume((current) => ({ ...current, photoDataUrl: "", photoFileName: "" }));
                  setStatus("Removed profile photo.");
                }}
                disabled={!resume.photoDataUrl}
              >
                <Trash2 size={15} />
                Remove photo
              </button>
            </div>
            <div className="button-row">
              <label className="field" style={{ maxWidth: "190px" }}>
                <span>Accent color</span>
                <input
                  type="color"
                  value={resume.accentColor}
                  onChange={(event) =>
                    setResume((current) => ({
                      ...current,
                      accentColor: sanitizeResumeAccentColor(event.target.value),
                    }))
                  }
                />
              </label>
              <div className="chip-list">
                {RESUME_ACCENT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    className="chip-button"
                    type="button"
                    onClick={() =>
                      setResume((current) => ({
                        ...current,
                        accentColor: preset,
                      }))
                    }
                    title={`Use accent ${preset}`}
                    aria-label={`Accent ${preset}`}
                    style={{
                      borderColor: resume.accentColor === preset ? preset : undefined,
                    }}
                  >
                    <span className="resume-color-dot" style={{ backgroundColor: preset }} />
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <label className="field">
            <span>Summary</span>
            <textarea rows={4} value={resume.personal.summary} onChange={(event) => updatePersonal("summary", event.target.value)} />
          </label>
          <div className="button-row">
            <button
              className="action-button secondary"
              type="button"
              onClick={() => {
                const generated = generateProfessionalSummary(resume);
                updatePersonal("summary", generated);
                setStatus("Generated a professional summary from your current profile.");
              }}
            >
              <Sparkles size={15} />
              Generate summary
            </button>
          </div>
          <div className="mini-panel">
            <h3>Resume quality score</h3>
            <div className="progress-panel" aria-hidden>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${resumeQualityScore}%` }} />
              </div>
            </div>
            <p className="supporting-text">Current score: {resumeQualityScore}%</p>
            <div className="chip-list">
              {resumeScoreChecks.map((check) => (
                <span key={check.label} className={`status-badge ${check.ok ? "ok" : "warn"}`}>
                  {check.ok ? "Done" : "Needs work"} - {check.label}
                </span>
              ))}
            </div>
          </div>
          <div className="mini-panel">
            <h3>Smart recommendations</h3>
            {needsSummary ? (
              <div className="resume-recommendation-row">
                <p className="supporting-text">Summary is short. Add a stronger value proposition for recruiters and ATS parsing.</p>
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={() => {
                    updatePersonal("summary", generateProfessionalSummary(resume));
                    setStatus("Applied recommendation: generated stronger summary.");
                  }}
                >
                  <Sparkles size={15} />
                  Apply
                </button>
              </div>
            ) : null}
            {needsPhoto ? (
              <div className="resume-recommendation-row">
                <p className="supporting-text">Add a profile photo for modern templates and stronger brand identity.</p>
                <button className="action-button secondary" type="button" onClick={() => photoInputRef.current?.click()}>
                  <Plus size={15} />
                  Apply
                </button>
              </div>
            ) : null}
            {missingSkills ? (
              <div className="resume-recommendation-row">
                <p className="supporting-text">Skill depth is low. Add high-signal professional skills for better matching.</p>
                <button className="action-button secondary" type="button" onClick={autoAddCoreSkills}>
                  <Sparkles size={15} />
                  Apply
                </button>
              </div>
            ) : null}
            {needsKeywordAlignment ? (
              <div className="resume-recommendation-row">
                <p className="supporting-text">ATS keyword coverage is below target. Add missing target terms to your profile.</p>
                <button className="action-button secondary" type="button" onClick={autoAddKeywordSkills}>
                  <Sparkles size={15} />
                  Apply
                </button>
              </div>
            ) : null}
            {weakHighlightItem ? (
              <div className="resume-recommendation-row">
                <p className="supporting-text">
                  Add stronger bullets for <strong>{weakHighlightItem.role || "current role"}</strong> with measurable impact.
                </p>
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={() => {
                    updateExperience(
                      weakHighlightItem.id,
                      { highlights: suggestExperienceHighlights(weakHighlightItem.role, weakHighlightItem.company) },
                    );
                    setStatus("Applied recommendation: regenerated role bullets.");
                  }}
                >
                  <Sparkles size={15} />
                  Apply
                </button>
              </div>
            ) : null}
            {needsLinks ? (
              <div className="resume-recommendation-row">
                <p className="supporting-text">Include portfolio/LinkedIn links to improve trust and interview conversion.</p>
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={() => {
                    setResume((current) => ({
                      ...current,
                      links: [
                        ...current.links,
                        { id: crypto.randomUUID(), label: "LinkedIn", url: "https://linkedin.com/in/your-handle" },
                        { id: crypto.randomUUID(), label: "Portfolio", url: "https://yourportfolio.com" },
                      ].slice(0, 12),
                    }));
                    setStatus("Applied recommendation: added link placeholders.");
                  }}
                >
                  <Plus size={15} />
                  Apply
                </button>
              </div>
            ) : null}
            {!needsSummary && !needsPhoto && !missingSkills && !needsKeywordAlignment && !weakHighlightItem && !needsLinks ? (
              <p className="supporting-text">No critical recommendations right now. Your resume structure is in strong shape.</p>
            ) : null}
          </div>
          <div className="mini-panel">
            <h3>Skills</h3>
            <div className="button-row">
              <label className="field" style={{ flex: "1 1 240px" }}>
                <span>Add skills (comma separated)</span>
                <input
                  type="text"
                  value={skillDraft}
                  onChange={(event) => setSkillDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      const tokens = skillDraft.split(",").map((item) => item.trim()).filter(Boolean);
                      if (!tokens.length) return;
                      setResume((current) => ({
                        ...current,
                        skills: [...new Set([...current.skills, ...tokens])].slice(0, 50),
                      }));
                      setSkillDraft("");
                    }
                  }}
                />
              </label>
              <button
                className="action-button"
                type="button"
                onClick={() => {
                  const tokens = skillDraft.split(",").map((item) => item.trim()).filter(Boolean);
                  if (!tokens.length) return;
                  setResume((current) => ({
                    ...current,
                    skills: [...new Set([...current.skills, ...tokens])].slice(0, 50),
                  }));
                  setSkillDraft("");
                }}
              >
                Add skill
              </button>
            </div>
            <div className="chip-list">
              {resume.skills.map((skill) => (
                <button
                  key={skill}
                  className="chip-button"
                  type="button"
                  onClick={() => setResume((current) => ({ ...current, skills: current.skills.filter((item) => item !== skill) }))}
                >
                  {skill} x
                </button>
              ))}
            </div>
          </div>
          <div className="mini-panel">
            <div className="panel-head">
              <h3 className="mini-heading">
                <Briefcase size={16} />
                Experience
              </h3>
              <button
                className="action-button secondary"
                type="button"
                onClick={() =>
                  setResume((current) => ({
                    ...current,
                    experience: [
                      ...current.experience,
                      {
                        id: crypto.randomUUID(),
                        role: "",
                        company: "",
                        location: "",
                        startDate: "",
                        endDate: "",
                        current: false,
                        highlights: "",
                      },
                    ],
                  }))
                }
              >
                <Plus size={15} />
                Add role
              </button>
            </div>
            {resume.experience.map((item) => (
              <article key={item.id} className="resume-row">
                <div className="field-grid">
                  <label className="field">
                    <span>Role</span>
                    <input type="text" value={item.role} onChange={(event) => updateExperience(item.id, { role: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Company</span>
                    <input type="text" value={item.company} onChange={(event) => updateExperience(item.id, { company: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Location</span>
                    <input type="text" value={item.location} onChange={(event) => updateExperience(item.id, { location: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Start</span>
                    <input type="month" value={item.startDate} onChange={(event) => updateExperience(item.id, { startDate: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>End</span>
                    <input
                      type="month"
                      value={item.endDate}
                      disabled={item.current}
                      onChange={(event) => updateExperience(item.id, { endDate: event.target.value, current: false })}
                    />
                  </label>
                  <label className="checkbox">
                    <input type="checkbox" checked={item.current} onChange={(event) => updateExperience(item.id, { current: event.target.checked, endDate: event.target.checked ? "" : item.endDate })} />
                    Current role
                  </label>
                </div>
                <label className="field">
                  <span>Highlights (one bullet per line)</span>
                  <textarea rows={4} value={item.highlights} onChange={(event) => updateExperience(item.id, { highlights: event.target.value })} />
                </label>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={() =>
                      updateExperience(item.id, {
                        highlights: suggestExperienceHighlights(item.role, item.company),
                      })
                    }
                  >
                    <Sparkles size={15} />
                    Suggest bullets
                  </button>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  disabled={resume.experience.length <= 1}
                  onClick={() =>
                    setResume((current) => ({
                      ...current,
                      experience:
                        current.experience.length > 1
                          ? current.experience.filter((entry) => entry.id !== item.id)
                          : current.experience,
                    }))
                  }
                >
                  <Trash2 size={14} />
                  Remove role
                </button>
              </article>
            ))}
          </div>
          <div className="mini-panel">
            <div className="panel-head">
              <h3 className="mini-heading">
                <GraduationCap size={16} />
                Education
              </h3>
              <button
                className="action-button secondary"
                type="button"
                onClick={() =>
                  setResume((current) => ({
                    ...current,
                    education: [
                      ...current.education,
                      {
                        id: crypto.randomUUID(),
                        school: "",
                        degree: "",
                        field: "",
                        startDate: "",
                        endDate: "",
                        details: "",
                      },
                    ],
                  }))
                }
              >
                <Plus size={15} />
                Add school
              </button>
            </div>
            {resume.education.map((item) => (
              <article key={item.id} className="resume-row">
                <div className="field-grid">
                  <label className="field">
                    <span>School</span>
                    <input type="text" value={item.school} onChange={(event) => updateEducation(item.id, { school: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Degree</span>
                    <input type="text" value={item.degree} onChange={(event) => updateEducation(item.id, { degree: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Field</span>
                    <input type="text" value={item.field} onChange={(event) => updateEducation(item.id, { field: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Start</span>
                    <input type="month" value={item.startDate} onChange={(event) => updateEducation(item.id, { startDate: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>End</span>
                    <input type="month" value={item.endDate} onChange={(event) => updateEducation(item.id, { endDate: event.target.value })} />
                  </label>
                </div>
                <label className="field">
                  <span>Details</span>
                  <textarea rows={3} value={item.details} onChange={(event) => updateEducation(item.id, { details: event.target.value })} />
                </label>
                <button
                  className="icon-button"
                  type="button"
                  disabled={resume.education.length <= 1}
                  onClick={() =>
                    setResume((current) => ({
                      ...current,
                      education:
                        current.education.length > 1
                          ? current.education.filter((entry) => entry.id !== item.id)
                          : current.education,
                    }))
                  }
                >
                  <Trash2 size={14} />
                  Remove school
                </button>
              </article>
            ))}
          </div>
          <div className="mini-panel">
            <div className="panel-head">
              <h3>Links</h3>
              <button
                className="action-button secondary"
                type="button"
                onClick={() =>
                  setResume((current) => ({
                    ...current,
                    links: [...current.links, { id: crypto.randomUUID(), label: "", url: "" }],
                  }))
                }
              >
                <Plus size={15} />
                Add link
              </button>
            </div>
            {resume.links.map((item) => (
              <article key={item.id} className="resume-row">
                <div className="field-grid">
                  <label className="field">
                    <span>Label</span>
                    <input type="text" value={item.label} onChange={(event) => updateLink(item.id, { label: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>URL</span>
                    <input type="url" value={item.url} onChange={(event) => updateLink(item.id, { url: event.target.value })} />
                  </label>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() =>
                    setResume((current) => ({
                      ...current,
                      links: current.links.filter((entry) => entry.id !== item.id),
                    }))
                  }
                >
                  <Trash2 size={14} />
                  Remove link
                </button>
              </article>
            ))}
          </div>
          <div className="mini-panel">
            <h3>ATS keyword check</h3>
            <label className="field">
              <span>Paste target job description</span>
              <textarea rows={5} value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} />
            </label>
            <ResultList
              rows={[
                { label: t("resume_builder.ats.target_keywords", undefined, "Target keywords"), value: formatNumericValue(jobKeywords.length) },
                { label: t("resume_builder.ats.matched_keywords", undefined, "Matched keywords"), value: formatNumericValue(matchedKeywords.length) },
                { label: t("resume_builder.ats.coverage", undefined, "Coverage"), value: `${coveragePercent.toFixed(1)}%` },
              ]}
            />
            {jobKeywords.length > 0 ? (
              <>
                <p className="supporting-text">
                  {t("resume_builder.ats.missing_keywords", undefined, "Missing keywords to consider")}: {missingKeywords.length ? missingKeywords.length : 0}
                </p>
                <div className="chip-list">
                  {missingKeywords.slice(0, 15).map((keyword) => (
                    <span key={keyword} className="status-badge warn">
                      {keyword}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p className="supporting-text">
                {t("resume_builder.ats.add_job_description", undefined, "Add a job description to benchmark keyword coverage.")}
              </p>
            )}
          </div>
          <div className="mini-panel">
            <h3>{t("resume_builder.ats_simulator.title", undefined, "ATS simulator")}</h3>
            <ResultList
              rows={[
                { label: t("resume_builder.ats_simulator.readiness", undefined, "ATS readiness"), value: `${atsReport.score}%` },
                { label: t("resume_builder.ats_simulator.checks_passed", undefined, "Checks passed"), value: `${atsReport.checks.filter((check) => check.ok).length}/${atsReport.checks.length}` },
                { label: t("resume_builder.ats_simulator.critical_issues", undefined, "Critical issues"), value: formatNumericValue(atsReport.failedChecks.filter((check) => check.severity === "high").length) },
              ]}
            />
            <div className="chip-list">
              {atsReport.checks.map((check) => (
                <span
                  key={check.id}
                  className={`status-badge ${check.ok ? "ok" : check.severity === "high" ? "bad" : "warn"}`}
                  title={check.details}
                >
                  {check.ok
                    ? t("resume_builder.ats_simulator.pass", undefined, "Pass")
                    : t("resume_builder.ats_simulator.fix", undefined, "Fix")}{" "}
                  - {check.label}
                </span>
              ))}
            </div>
          </div>
          <div className="mini-panel">
            <h3>{t("resume_builder.targeting.title", undefined, "Job targeting engine")}</h3>
            <div className="button-row">
              <button className="action-button secondary" type="button" onClick={applyJobTailoring}>
                <Sparkles size={15} />
                {t("resume_builder.targeting.apply", undefined, "Apply targeting")}
              </button>
              <button className="action-button secondary" type="button" onClick={generateApplicationPack}>
                <FileText size={15} />
                {t("resume_builder.targeting.generate_pack", undefined, "Generate application pack")}
              </button>
            </div>
            {tailoringSummary ? <p className="supporting-text">{tailoringSummary}</p> : null}
            {applicationPack ? (
              <div className="resume-row">
                <p className="supporting-text">
                  {t("resume_builder.targeting.target_role", undefined, "Target role")}: <strong>{applicationPack.role}</strong>{" "}
                  {t("resume_builder.targeting.at", undefined, "at")} <strong>{applicationPack.company}</strong>
                </p>
                <label className="field">
                  <span>{t("resume_builder.targeting.cover_letter", undefined, "Cover letter")}</span>
                  <textarea rows={9} value={applicationPack.coverLetter} readOnly />
                </label>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={async () => {
                      const copied = await copyTextToClipboard(applicationPack.coverLetter);
                      setStatus(
                        copied
                          ? t("resume_builder.status.copied_cover_letter", undefined, "Copied cover letter.")
                          : t("resume_builder.status.could_not_copy_cover_letter", undefined, "Could not copy cover letter."),
                      );
                    }}
                  >
                    <Copy size={15} />
                    {t("resume_builder.targeting.copy_cover_letter", undefined, "Copy cover letter")}
                  </button>
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={() => downloadTextFile(`${resumeFileStem}-cover-letter.txt`, applicationPack.coverLetter)}
                  >
                    <Download size={15} />
                    {t("resume_builder.targeting.download_cover_letter", undefined, "Download cover letter")}
                  </button>
                </div>
                <label className="field">
                  <span>{t("resume_builder.targeting.recruiter_email", undefined, "Recruiter email")}</span>
                  <textarea rows={6} value={applicationPack.recruiterEmail} readOnly />
                </label>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={async () => {
                      const copied = await copyTextToClipboard(applicationPack.recruiterEmail);
                      setStatus(
                        copied
                          ? t("resume_builder.status.copied_recruiter_email", undefined, "Copied recruiter email.")
                          : t("resume_builder.status.could_not_copy_recruiter_email", undefined, "Could not copy recruiter email."),
                      );
                    }}
                  >
                    <Copy size={15} />
                    {t("resume_builder.targeting.copy_recruiter_email", undefined, "Copy recruiter email")}
                  </button>
                </div>
                <label className="field">
                  <span>{t("resume_builder.targeting.linkedin_message", undefined, "LinkedIn message")}</span>
                  <textarea rows={4} value={applicationPack.linkedinMessage} readOnly />
                </label>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={async () => {
                      const copied = await copyTextToClipboard(applicationPack.linkedinMessage);
                      setStatus(
                        copied
                          ? t("resume_builder.status.copied_linkedin_message", undefined, "Copied LinkedIn message.")
                          : t("resume_builder.status.could_not_copy_linkedin_message", undefined, "Could not copy LinkedIn message."),
                      );
                    }}
                  >
                    <Copy size={15} />
                    {t("resume_builder.targeting.copy_linkedin_message", undefined, "Copy LinkedIn message")}
                  </button>
                </div>
              </div>
            ) : (
              <p className="supporting-text">
                {t("resume_builder.targeting.generate_pack_help", undefined, "Generate a pack to get role-specific outreach copy in one click.")}
              </p>
            )}
          </div>
          <div className="mini-panel">
            <h3>{t("resume_builder.application_tracker.title", undefined, "Application tracker")}</h3>
            <ResultList
              rows={[
                { label: "Applications", value: formatNumericValue(applicationStats.applied) },
                { label: "Interviews", value: formatNumericValue(applicationStats.interviews) },
                { label: "Offers", value: formatNumericValue(applicationStats.offers) },
                { label: "Interview rate", value: `${applicationStats.interviewRate}%` },
                { label: "Offer rate", value: `${applicationStats.offerRate}%` },
              ]}
            />
            <div className="field-grid">
              <label className="field">
                <span>Company</span>
                <input
                  type="text"
                  value={applicationDraft.company}
                  onChange={(event) => setApplicationDraft((current) => ({ ...current, company: event.target.value }))}
                />
              </label>
              <label className="field">
                <span>Role</span>
                <input
                  type="text"
                  value={applicationDraft.role}
                  onChange={(event) => setApplicationDraft((current) => ({ ...current, role: event.target.value }))}
                />
              </label>
              <label className="field">
                <span>Status</span>
                <select
                  value={applicationDraft.status}
                  onChange={(event) =>
                    setApplicationDraft((current) => ({
                      ...current,
                      status: event.target.value as ResumeApplicationStatus,
                    }))
                  }
                >
                  <option value="draft">Draft</option>
                  <option value="applied">Applied</option>
                  <option value="interview">Interview</option>
                  <option value="offer">Offer</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              <label className="field">
                <span>Applied date</span>
                <input
                  type="date"
                  value={applicationDraft.appliedAt}
                  onChange={(event) => setApplicationDraft((current) => ({ ...current, appliedAt: event.target.value }))}
                />
              </label>
            </div>
            <label className="field">
              <span>Notes</span>
              <textarea
                rows={2}
                value={applicationDraft.notes}
                onChange={(event) => setApplicationDraft((current) => ({ ...current, notes: event.target.value }))}
              />
            </label>
            <div className="button-row">
              <button className="action-button secondary" type="button" onClick={addApplicationEntry}>
                <Plus size={15} />
                Save entry
              </button>
              <button className="action-button secondary" type="button" onClick={exportApplicationTracker}>
                <Download size={15} />
                Export tracker CSV
              </button>
            </div>
            {applicationEntries.length ? (
              <div className="chip-list">
                {applicationEntries.slice(0, 18).map((entry) => (
                  <button
                    key={entry.id}
                    className={`chip-button ${entry.status === "offer" ? "status-badge ok" : entry.status === "rejected" ? "status-badge bad" : "status-badge info"}`}
                    type="button"
                    title="Remove entry"
                    onClick={() =>
                      setApplicationEntries((current) => current.filter((candidate) => candidate.id !== entry.id))
                    }
                  >
                    {entry.company} - {entry.role} ({entry.status}) x
                  </button>
                ))}
              </div>
            ) : (
              <p className="supporting-text">No applications tracked yet.</p>
            )}
          </div>
        </div>
        <aside
          className={`resume-preview resume-template-${resume.template}`}
          style={{ "--resume-accent": sanitizeResumeAccentColor(resume.accentColor) } as CSSProperties}
        >
          <h3>{t("resume_builder.preview.title", undefined, "Live preview")}</h3>
          <header className="resume-header">
            <div className="resume-header-main">
              <div>
                <h4>{resume.personal.fullName || "Your Name"}</h4>
                <p>{resume.personal.headline || "Professional headline"}</p>
                <p className="supporting-text">
                  {[resume.personal.email, resume.personal.phone, resume.personal.location, resume.personal.website]
                    .filter(Boolean)
                    .join(" | ") || "Contact details"}
                </p>
              </div>
              {resume.photoDataUrl ? (
                <NextImage
                  className="resume-profile-photo"
                  src={resume.photoDataUrl}
                  alt={resume.photoFileName || "Profile photo"}
                  width={84}
                  height={84}
                  unoptimized
                />
              ) : (
                <span className="resume-profile-photo resume-profile-photo-placeholder">
                  {getResumeInitials(resume.personal.fullName)}
                </span>
              )}
            </div>
          </header>
          {resume.personal.summary ? (
            <section className="resume-section">
              <h5>Summary</h5>
              <p>{resume.personal.summary}</p>
            </section>
          ) : null}
          {resume.skills.length ? (
            <section className="resume-section">
              <h5>Skills</h5>
              <div className="chip-list">
                {resume.skills.map((item) => (
                  <span key={item} className="chip">
                    {item}
                  </span>
                ))}
              </div>
            </section>
          ) : null}
          <section className="resume-section">
            <h5>Experience</h5>
            {resume.experience
              .filter((item) => item.role || item.company || item.highlights)
              .map((item) => (
                <article key={item.id} className="resume-entry">
                  <div className="resume-entry-head">
                    <strong>{item.role || "Role"}</strong>
                    <span>{item.company || "Company"}</span>
                  </div>
                  <p className="supporting-text">
                    {formatDateRange(item.startDate, item.endDate, item.current)}
                    {item.location ? ` | ${item.location}` : ""}
                  </p>
                  <ul className="plain-list">
                    {item.highlights
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line, index) => (
                        <li key={`${item.id}-${index}`}>{line}</li>
                      ))}
                  </ul>
                </article>
              ))}
          </section>
          <section className="resume-section">
            <h5>Education</h5>
            {resume.education
              .filter((item) => item.school || item.degree || item.field || item.details)
              .map((item) => (
                <article key={item.id} className="resume-entry">
                  <div className="resume-entry-head">
                    <strong>{item.school || "School"}</strong>
                    <span>{[item.degree, item.field].filter(Boolean).join(", ") || "Program"}</span>
                  </div>
                  <p className="supporting-text">{formatDateRange(item.startDate, item.endDate, false)}</p>
                  {item.details ? <p>{item.details}</p> : null}
                </article>
              ))}
          </section>
          {resume.links.some((item) => item.label || item.url) ? (
            <section className="resume-section">
              <h5>Links</h5>
              <ul className="plain-list">
                {resume.links
                  .filter((item) => item.label || item.url)
                  .map((item) => (
                    <li key={item.id}>
                      <strong>{item.label || "Link"}:</strong> {item.url || "-"}
                    </li>
                  ))}
              </ul>
            </section>
          ) : null}
          <ResultList
            rows={[
              {
                label: "Filled sections",
                value: formatNumericValue(
                  [
                    resume.personal.summary.trim() ? 1 : 0,
                    resume.skills.length ? 1 : 0,
                    resume.experience.some((item) => item.role || item.company || item.highlights) ? 1 : 0,
                    resume.education.some((item) => item.school || item.degree || item.field || item.details) ? 1 : 0,
                    resume.links.some((item) => item.label || item.url) ? 1 : 0,
                  ].reduce((sum, item) => sum + item, 0),
                ),
              },
              { label: "Skills", value: formatNumericValue(resume.skills.length) },
              { label: "Quality score", value: `${resumeQualityScore}%` },
              { label: "ATS readiness", value: `${atsReport.score}%` },
              {
                label: "ATS match",
                value: jobKeywords.length ? `${coveragePercent.toFixed(1)}%` : "Add target role",
              },
            ]}
          />
        </aside>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
