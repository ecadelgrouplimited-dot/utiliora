"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Briefcase,
  Copy,
  Download,
  Plus,
  Share2,
  Sparkles,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  markdownToHtml,
} from "@/lib/text-tools";
import {
  ResultList,
  ToolHeading,
  ToolSessionControls,
  buildResumeFromImportedText,
  copyTextToClipboard,
  createDefaultResumeData,
  downloadBlobFile,
  downloadTextFile,
  encodeBase64Url,
  extractTextFromDocumentFile,
  extractTextFromPdfDocument,
  formatBytes,
  formatNumericValue,
  guessCompanyFromJobDescription,
  guessTargetRoleFromJobDescription,
  loadJsZipModule,
  normalizeUploadedText,
  sanitizeResumeData,
  useToolSession,
} from "./shared";

interface JobApplicationKitResult {
  scorePercent: number;
  totalTrackedKeywords: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  priorityMissingKeywords: string[];
  rewrittenBullets: string[];
  resumeSummaryDraft: string;
  interviewPitch: string;
  networkingMessage: string;
  atsChecklist: string[];
  coverLetter: string;
  emails: {
    postApplication: string;
    interviewThankYou: string;
    noResponseFollowUp: string;
  };
}

type JobApplicationImportMode = "replace" | "append";

interface JobPostingScrapeResponse {
  ok: boolean;
  error?: string;
  requestedUrl?: string;
  finalUrl?: string;
  redirected?: boolean;
  status?: number;
  source?: "jsonld" | "html";
  roleTitle?: string;
  companyName?: string;
  location?: string;
  employmentType?: string;
  summary?: string;
  jobDescription?: string;
  wordCount?: number;
}

interface JobApplicationKitScrapeMeta {
  requestedUrl: string;
  finalUrl: string;
  source: "jsonld" | "html";
  importedAt: number;
  wordCount: number;
  status: number;
}

const JOB_APPLICATION_KIT_UPLOAD_ACCEPT =
  ".pdf,.doc,.docx,.docm,.dotx,.dotm,.ppt,.pptx,.pptm,.potx,.potm,.xls,.xlsx,.xlsm,.xltx,.xltm,.odt,.ods,.odp,.epub,.rtf,.txt,.md,.markdown,.csv,.tsv,.html,.htm,.xml,.json,application/pdf,application/json";
const JOB_APPLICATION_KIT_UPLOAD_MAX_BYTES = 30 * 1024 * 1024;
const JOB_APPLICATION_KIT_STORAGE_BASE_KEY = "utiliora-job-application-kit-v2";

function sanitizeJobKitArray(raw: unknown, limit: number, maxLen = 220): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter(Boolean)
    .map((entry) => entry.slice(0, maxLen))
    .slice(0, limit);
}

function sanitizeJobApplicationKitResult(raw: unknown): JobApplicationKitResult | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<JobApplicationKitResult>;
  if (!Number.isFinite(candidate.scorePercent) || !Number.isFinite(candidate.totalTrackedKeywords)) return null;
  if (!candidate.emails || typeof candidate.emails !== "object") return null;
  const emails = candidate.emails as Partial<JobApplicationKitResult["emails"]>;
  return {
    scorePercent: Math.max(0, Math.min(100, Math.round(Number(candidate.scorePercent)))),
    totalTrackedKeywords: Math.max(0, Math.min(200, Math.round(Number(candidate.totalTrackedKeywords)))),
    matchedKeywords: sanitizeJobKitArray(candidate.matchedKeywords, 80, 80),
    missingKeywords: sanitizeJobKitArray(candidate.missingKeywords, 80, 80),
    priorityMissingKeywords: sanitizeJobKitArray(candidate.priorityMissingKeywords, 24, 80),
    rewrittenBullets: sanitizeJobKitArray(candidate.rewrittenBullets, 24, 320),
    resumeSummaryDraft:
      typeof candidate.resumeSummaryDraft === "string" ? candidate.resumeSummaryDraft.slice(0, 2400) : "",
    interviewPitch: typeof candidate.interviewPitch === "string" ? candidate.interviewPitch.slice(0, 1200) : "",
    networkingMessage: typeof candidate.networkingMessage === "string" ? candidate.networkingMessage.slice(0, 800) : "",
    atsChecklist: sanitizeJobKitArray(candidate.atsChecklist, 20, 180),
    coverLetter: typeof candidate.coverLetter === "string" ? candidate.coverLetter.slice(0, 20_000) : "",
    emails: {
      postApplication: typeof emails.postApplication === "string" ? emails.postApplication.slice(0, 8000) : "",
      interviewThankYou: typeof emails.interviewThankYou === "string" ? emails.interviewThankYou.slice(0, 8000) : "",
      noResponseFollowUp: typeof emails.noResponseFollowUp === "string" ? emails.noResponseFollowUp.slice(0, 8000) : "",
    },
  };
}

function sanitizeJobApplicationKitScrapeMeta(raw: unknown): JobApplicationKitScrapeMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<JobApplicationKitScrapeMeta>;
  if (typeof candidate.requestedUrl !== "string" || typeof candidate.finalUrl !== "string") return null;
  const source = candidate.source === "jsonld" || candidate.source === "html" ? candidate.source : null;
  if (!source) return null;
  return {
    requestedUrl: candidate.requestedUrl.slice(0, 400),
    finalUrl: candidate.finalUrl.slice(0, 400),
    source,
    importedAt: Number.isFinite(candidate.importedAt) ? Number(candidate.importedAt) : Date.now(),
    wordCount: Number.isFinite(candidate.wordCount) ? Math.max(0, Math.min(200_000, Number(candidate.wordCount))) : 0,
    status: Number.isFinite(candidate.status) ? Math.max(0, Math.min(999, Number(candidate.status))) : 0,
  };
}

function normalizeJobKitEditableText(value: string): string {
  return normalizeUploadedText(value)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function mergeJobKitText(current: string, incoming: string, mode: JobApplicationImportMode, sourceLabel: string): string {
  const normalizedIncoming = normalizeJobKitEditableText(incoming);
  if (!normalizedIncoming) return normalizeJobKitEditableText(current);
  if (mode === "replace" || !current.trim()) return normalizedIncoming;
  const header = sourceLabel ? `\n\n----- ${sourceLabel} -----\n` : "\n\n";
  return normalizeJobKitEditableText(`${current.trimEnd()}${header}${normalizedIncoming}`);
}

function extractTextFromJsonPayload(raw: string, target: "resume" | "job"): string {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return raw;
    const record = parsed as Record<string, unknown>;
    const targetKey = target === "resume" ? "resumeText" : "jobDescription";
    const direct = record[targetKey];
    if (typeof direct === "string" && direct.trim()) return direct;
    if (typeof record.text === "string" && record.text.trim()) return record.text;
    if (typeof record.content === "string" && record.content.trim()) return record.content;
    return JSON.stringify(parsed, null, 2);
  } catch {
    return raw;
  }
}

function buildJobApplicationKitHtmlDocument(markdown: string): string {
  const bodyHtml = markdownToHtml(markdown || "# Job Application Kit\n\nNo content generated yet.");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Job Application Kit</title>
  <style>
    body { margin: 24px auto; max-width: 840px; padding: 0 16px; font-family: "Segoe UI", Arial, sans-serif; color: #1f2937; line-height: 1.55; }
    h1, h2, h3 { color: #0f172a; line-height: 1.3; }
    pre, code { font-family: Consolas, "Courier New", monospace; }
    pre { background: #f4f6f8; border: 1px solid #dbe2ea; border-radius: 10px; padding: 12px; overflow: auto; white-space: pre-wrap; }
    a { color: #0f4fa8; }
    ul, ol { padding-left: 22px; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

function buildJobApplicationKitJson(options: {
  applicantName: string;
  applicantEmail: string;
  roleTitle: string;
  companyName: string;
  resumeText: string;
  jobDescription: string;
  result: JobApplicationKitResult;
  scrapeMeta: JobApplicationKitScrapeMeta | null;
}): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      applicant: {
        name: options.applicantName,
        email: options.applicantEmail,
      },
      target: {
        roleTitle: options.roleTitle,
        companyName: options.companyName,
      },
      sources: {
        resumeTextChars: options.resumeText.length,
        jobDescriptionChars: options.jobDescription.length,
        scrapedJobPosting: options.scrapeMeta,
      },
      result: options.result,
    },
    null,
    2,
  );
}

function buildResumeBuilderHandoffUrl(resumeText: string, jobDescription: string): string | null {
  const normalizedResume = normalizeJobKitEditableText(resumeText);
  const normalizedJobDescription = normalizeJobKitEditableText(jobDescription);
  if (!normalizedResume && !normalizedJobDescription) return null;

  try {
    const url = new URL("/productivity-tools/resume-builder", window.location.origin);
    if (normalizedResume) {
      const fallback = createDefaultResumeData();
      const structured = buildResumeFromImportedText(normalizedResume, fallback);
      const sanitized = sanitizeResumeData(structured);
      if (sanitized) {
        url.searchParams.set("resumeData", encodeBase64Url(JSON.stringify(sanitized)));
      }
    }
    if (normalizedJobDescription) {
      url.searchParams.set("jd", encodeURIComponent(normalizedJobDescription));
    }
    return url.toString();
  } catch {
    return null;
  }
}

const JOB_APPLICATION_STOP_WORDS = new Set([
  "about",
  "after",
  "also",
  "among",
  "and",
  "any",
  "are",
  "been",
  "being",
  "both",
  "build",
  "can",
  "could",
  "data",
  "each",
  "for",
  "from",
  "have",
  "having",
  "into",
  "job",
  "like",
  "more",
  "must",
  "need",
  "needs",
  "our",
  "role",
  "should",
  "skills",
  "such",
  "team",
  "that",
  "their",
  "them",
  "they",
  "this",
  "those",
  "through",
  "using",
  "with",
  "your",
  "you",
  "will",
  "work",
  "years",
  "year",
  "ability",
  "experience",
  "responsible",
  "preferred",
  "required",
  "strong",
  "excellent",
  "knowledge",
  "understanding",
  "plus",
  "pluses",
  "highly",
  "across",
  "while",
  "where",
  "when",
  "what",
  "which",
  "who",
  "whose",
  "than",
  "then",
  "there",
  "here",
  "able",
  "ensuring",
  "ensure",
  "support",
  "help",
  "including",
  "within",
  "across",
  "over",
  "under",
  "into",
]);

function extractNormalizedKeywords(value: string): string[] {
  const matches = value.toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) ?? [];
  return matches.filter((token) => !JOB_APPLICATION_STOP_WORDS.has(token) && !/^\d+$/.test(token));
}

function getTopKeywords(value: string, limit: number): string[] {
  const frequency = new Map<string, number>();
  extractNormalizedKeywords(value).forEach((token) => {
    frequency.set(token, (frequency.get(token) ?? 0) + 1);
  });
  return [...frequency.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, limit)
    .map(([token]) => token);
}

function normalizeBulletLine(value: string): string {
  return value.replace(/^[-*•]\s*/, "").replace(/\s+/g, " ").trim();
}

function buildJobApplicationKit(options: {
  applicantName: string;
  applicantEmail: string;
  roleTitle: string;
  companyName: string;
  resumeText: string;
  jobDescription: string;
}): JobApplicationKitResult {
  const applicantName = options.applicantName.trim() || "Applicant";
  const applicantEmail = options.applicantEmail.trim() || "applicant@example.com";
  const roleTitle = options.roleTitle.trim() || "the role";
  const companyName = options.companyName.trim() || "your company";
  const resumeText = options.resumeText.trim();
  const jobDescription = options.jobDescription.trim();

  const jdKeywords = getTopKeywords(jobDescription, 40);
  const resumeTokenSet = new Set(extractNormalizedKeywords(resumeText));
  const matchedKeywords = jdKeywords.filter((keyword) => resumeTokenSet.has(keyword));
  const missingKeywords = jdKeywords.filter((keyword) => !resumeTokenSet.has(keyword));
  const priorityMissingKeywords = missingKeywords.slice(0, 12);
  const scorePercent = Math.round((matchedKeywords.length / Math.max(1, jdKeywords.length)) * 100);

  const resumeLines = resumeText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => normalizeBulletLine(line))
    .filter((line) => line.length >= 20);

  const likelyAchievementLines = resumeLines.filter((line) => /\d/.test(line));
  const evidenceLines = [...likelyAchievementLines, ...resumeLines].slice(0, 5);
  const rewrittenBullets = evidenceLines.map((line, index) => {
    const keyword = priorityMissingKeywords[index] ?? jdKeywords[index] ?? "business impact";
    return `- ${line}. Expanded ownership and quantified impact around ${keyword}.`;
  });
  if (!rewrittenBullets.length) {
    rewrittenBullets.push(
      `- Delivered measurable outcomes aligned with ${priorityMissingKeywords[0] ?? "core job requirements"}.`,
    );
  }

  const keywordHighlights = matchedKeywords.slice(0, 8).join(", ") || "cross-functional execution";
  const growthFocus = priorityMissingKeywords.slice(0, 4).join(", ") || "role-specific impact metrics";
  const resumeSummaryDraft = `${roleTitle} candidate with demonstrated execution across ${keywordHighlights}. Known for translating ambiguity into delivery plans, aligning stakeholders, and shipping measurable outcomes. Target impact areas for ${companyName}: ${growthFocus}.`;
  const interviewPitch = `I focus on turning priorities into measurable delivery. In previous roles, I improved execution quality and stakeholder clarity across initiatives tied to ${keywordHighlights}. For ${companyName}, I would start by aligning on success metrics, then execute against ${growthFocus} with transparent reporting and fast iteration.`;
  const networkingMessage = `Hi, I am exploring ${roleTitle} opportunities at ${companyName}. I bring experience in ${keywordHighlights} and would value connecting about team priorities and fit.`;
  const atsChecklist = [
    "Align resume headline with exact role title from posting.",
    "Add top missing keywords naturally in skills and experience bullets.",
    "Quantify at least 3 bullets using %, $, time saved, or volume.",
    "Place strongest role-relevant achievements in first 6 bullets.",
    "Mirror posting terminology for tools, frameworks, and domain language.",
    "Keep resume format ATS-safe (simple headings, no tables/images).",
  ];

  const coverLetter = `Dear Hiring Manager at ${companyName},

I am applying for the ${roleTitle} role. My background includes practical execution in areas such as ${keywordHighlights}, and I am motivated by opportunities to create measurable outcomes in fast-moving teams.

In recent work, I have consistently improved delivery quality, operational clarity, and stakeholder communication while keeping business priorities in focus. I would bring that same execution mindset to ${companyName}, with additional focus on ${growthFocus}.

I am excited about contributing to your team and would value the opportunity to discuss how my experience aligns with your goals.

Sincerely,
${applicantName}
${applicantEmail}`;

  const emails = {
    postApplication: `Subject: Application submitted - ${roleTitle} (${applicantName})

Hi Hiring Team,

I have submitted my application for the ${roleTitle} position at ${companyName}. I am excited about the opportunity and wanted to confirm my interest.

If helpful, I can share additional examples of relevant work.

Best regards,
${applicantName}
${applicantEmail}`,
    interviewThankYou: `Subject: Thank you for the interview - ${roleTitle}

Hi [Interviewer Name],

Thank you for taking the time to speak with me today about the ${roleTitle} role. I appreciated learning more about your priorities and team direction.

Our conversation reinforced my interest in contributing at ${companyName}, especially around ${growthFocus}.

Thanks again for your time.

Best regards,
${applicantName}
${applicantEmail}`,
    noResponseFollowUp: `Subject: Follow-up on ${roleTitle} application

Hi Hiring Team,

I hope you are doing well. I wanted to follow up on my application for the ${roleTitle} role submitted recently.

I remain very interested in the position and would be glad to provide any additional information that could support your review.

Thank you,
${applicantName}
${applicantEmail}`,
  };

  return {
    scorePercent,
    totalTrackedKeywords: jdKeywords.length,
    matchedKeywords,
    missingKeywords,
    priorityMissingKeywords,
    rewrittenBullets,
    resumeSummaryDraft,
    interviewPitch,
    networkingMessage,
    atsChecklist,
    coverLetter,
    emails,
  };
}

function buildJobApplicationKitMarkdown(options: {
  applicantName: string;
  roleTitle: string;
  companyName: string;
  result: JobApplicationKitResult;
}): string {
  const roleTitle = options.roleTitle.trim() || "target role";
  const companyName = options.companyName.trim() || "target company";
  const applicantName = options.applicantName.trim() || "Applicant";
  const result = options.result;

  return [
    "# Job Application Kit",
    "",
    `- Candidate: ${applicantName}`,
    `- Role: ${roleTitle}`,
    `- Company: ${companyName}`,
    `- ATS match score: ${result.scorePercent}%`,
    `- Tracked keywords: ${result.totalTrackedKeywords}`,
    "",
    "## Priority Missing Keywords",
    ...(result.priorityMissingKeywords.length
      ? result.priorityMissingKeywords.map((keyword) => `- ${keyword}`)
      : ["- No major keyword gaps detected."]),
    "",
    "## Resume Bullet Rewrite Suggestions",
    ...result.rewrittenBullets,
    "",
    "## Professional Summary Draft",
    result.resumeSummaryDraft,
    "",
    "## 60-Second Interview Pitch",
    result.interviewPitch,
    "",
    "## Networking Message",
    result.networkingMessage,
    "",
    "## ATS Optimization Checklist",
    ...result.atsChecklist.map((line, index) => `${index + 1}. ${line}`),
    "",
    "## Cover Letter Draft",
    result.coverLetter,
    "",
    "## Follow-up Emails",
    "",
    "### Post-Application Confirmation",
    result.emails.postApplication,
    "",
    "### Interview Thank You",
    result.emails.interviewThankYou,
    "",
    "### No-Response Follow-up",
    result.emails.noResponseFollowUp,
  ].join("\n");
}

export function JobApplicationKitBuilderTool() {
  const toolSession = useToolSession({
    toolKey: "job-application-kit",
    defaultSessionLabel: "Application kit",
    newSessionPrefix: "job-kit",
  });
  const storageKey = toolSession.storageKey(JOB_APPLICATION_KIT_STORAGE_BASE_KEY);
  const resumeImportRef = useRef<HTMLInputElement | null>(null);
  const jobImportRef = useRef<HTMLInputElement | null>(null);

  const [applicantName, setApplicantName] = useState("Your Name");
  const [applicantEmail, setApplicantEmail] = useState("your.email@example.com");
  const [roleTitle, setRoleTitle] = useState("Product Manager");
  const [companyName, setCompanyName] = useState("Target Company");
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [jobPostingUrl, setJobPostingUrl] = useState("");
  const [importMode, setImportMode] = useState<JobApplicationImportMode>("replace");
  const [scrapeTimeoutMs, setScrapeTimeoutMs] = useState(12_000);
  const [status, setStatus] = useState("Import files or a job URL, then generate your complete application kit.");
  const [result, setResult] = useState<JobApplicationKitResult | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isScrapingJobPosting, setIsScrapingJobPosting] = useState(false);
  const [scrapeMeta, setScrapeMeta] = useState<JobApplicationKitScrapeMeta | null>(null);

  useEffect(() => {
    if (!toolSession.isReady) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        applicantName: string;
        applicantEmail: string;
        roleTitle: string;
        companyName: string;
        resumeText: string;
        jobDescription: string;
        jobPostingUrl: string;
        importMode: JobApplicationImportMode;
        scrapeTimeoutMs: number;
        result: unknown;
        scrapeMeta: unknown;
      }>;
      if (typeof parsed.applicantName === "string") setApplicantName(parsed.applicantName);
      if (typeof parsed.applicantEmail === "string") setApplicantEmail(parsed.applicantEmail);
      if (typeof parsed.roleTitle === "string") setRoleTitle(parsed.roleTitle);
      if (typeof parsed.companyName === "string") setCompanyName(parsed.companyName);
      if (typeof parsed.resumeText === "string") setResumeText(parsed.resumeText);
      if (typeof parsed.jobDescription === "string") setJobDescription(parsed.jobDescription);
      if (typeof parsed.jobPostingUrl === "string") setJobPostingUrl(parsed.jobPostingUrl);
      if (parsed.importMode === "append" || parsed.importMode === "replace") setImportMode(parsed.importMode);
      if (Number.isFinite(parsed.scrapeTimeoutMs)) {
        setScrapeTimeoutMs(Math.max(3000, Math.min(20_000, Math.round(Number(parsed.scrapeTimeoutMs)))));
      }
      const savedResult = sanitizeJobApplicationKitResult(parsed.result);
      if (savedResult) setResult(savedResult);
      const savedMeta = sanitizeJobApplicationKitScrapeMeta(parsed.scrapeMeta);
      if (savedMeta) setScrapeMeta(savedMeta);
    } catch {
      // Ignore malformed local state.
    }
  }, [storageKey, toolSession.isReady]);

  useEffect(() => {
    if (!toolSession.isReady) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          applicantName,
          applicantEmail,
          roleTitle,
          companyName,
          resumeText,
          jobDescription,
          jobPostingUrl,
          importMode,
          scrapeTimeoutMs,
          result,
          scrapeMeta,
        }),
      );
    } catch {
      // Ignore storage failures.
    }
  }, [
    applicantEmail,
    applicantName,
    companyName,
    importMode,
    jobDescription,
    jobPostingUrl,
    resumeText,
    result,
    roleTitle,
    scrapeMeta,
    scrapeTimeoutMs,
    storageKey,
    toolSession.isReady,
  ]);

  const kitMarkdown = useMemo(() => {
    if (!result) return "";
    return buildJobApplicationKitMarkdown({
      applicantName,
      roleTitle,
      companyName,
      result,
    });
  }, [applicantName, companyName, result, roleTitle]);

  const kitHtml = useMemo(() => (result ? buildJobApplicationKitHtmlDocument(kitMarkdown) : ""), [kitMarkdown, result]);
  const kitJson = useMemo(
    () =>
      result
        ? buildJobApplicationKitJson({
            applicantName,
            applicantEmail,
            roleTitle,
            companyName,
            resumeText,
            jobDescription,
            result,
            scrapeMeta,
          })
        : "",
    [applicantEmail, applicantName, companyName, jobDescription, resumeText, result, roleTitle, scrapeMeta],
  );

  const importFiles = useCallback(
    async (files: FileList | null, target: "resume" | "job") => {
      if (!files?.length) return;
      setIsImporting(true);
      setStatus(`Importing ${files.length} file${files.length > 1 ? "s" : ""}...`);
      const fragments: string[] = [];
      try {
        for (const file of Array.from(files).slice(0, 12)) {
          if (file.size > JOB_APPLICATION_KIT_UPLOAD_MAX_BYTES) {
            throw new Error(`"${file.name}" is larger than ${formatBytes(JOB_APPLICATION_KIT_UPLOAD_MAX_BYTES)}.`);
          }
          const lowerName = file.name.toLowerCase();
          let importedText = "";
          let source = "Text";

          if (lowerName.endsWith(".json") || file.type === "application/json") {
            const raw = await file.text();
            importedText = extractTextFromJsonPayload(raw, target);
            source = "JSON";
          } else if (lowerName.endsWith(".pdf") || file.type === "application/pdf") {
            const parsedPdf = await extractTextFromPdfDocument(file, {
              pageRangeInput: "all",
              maxPages: 10,
              includePageMarkers: false,
            });
            importedText = parsedPdf.text;
            source = `PDF (${parsedPdf.selectedPages.length}p)`;
          } else {
            const parsedDocument = await extractTextFromDocumentFile(file, {
              convertHtmlToText: true,
            });
            importedText = parsedDocument.text;
            source = parsedDocument.source;
          }

          const normalized = normalizeJobKitEditableText(importedText);
          if (!normalized) continue;
          fragments.push(`Source file: ${file.name} (${source})\n${normalized}`);
        }

        if (!fragments.length) {
          setStatus("No readable text was extracted from selected files.");
          return;
        }

        const incoming = fragments.join("\n\n");
        if (target === "resume") {
          setResumeText((current) => mergeJobKitText(current, incoming, importMode, "Resume import"));
        } else {
          setJobDescription((current) => mergeJobKitText(current, incoming, importMode, "Job import"));
        }
        setStatus(`Imported ${fragments.length} file${fragments.length > 1 ? "s" : ""} for ${target}.`);
        trackEvent("tool_job_application_kit_import", { target, mode: importMode, files: fragments.length });
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not import selected files.");
      } finally {
        setIsImporting(false);
      }
    },
    [importMode],
  );

  const importFromJobUrl = useCallback(async () => {
    const target = jobPostingUrl.trim();
    if (!target) {
      setStatus("Enter a job posting URL first.");
      return;
    }

    setIsScrapingJobPosting(true);
    setStatus("Fetching job posting URL...");
    try {
      const response = await fetch(
        `/api/job-posting-scrape?url=${encodeURIComponent(target)}&timeoutMs=${Math.max(
          3000,
          Math.min(20_000, scrapeTimeoutMs),
        )}`,
      );
      const payload = (await response.json()) as JobPostingScrapeResponse;
      if (!response.ok || !payload.ok || !payload.jobDescription) {
        setStatus(payload.error ?? "Could not import this job posting URL.");
        return;
      }

      setJobDescription((current) =>
        mergeJobKitText(current, payload.jobDescription ?? "", importMode, `Imported from ${payload.finalUrl ?? target}`),
      );
      if (payload.roleTitle?.trim() && (!roleTitle.trim() || roleTitle === "Product Manager")) {
        setRoleTitle(payload.roleTitle.trim());
      }
      if (payload.companyName?.trim() && (!companyName.trim() || companyName === "Target Company")) {
        setCompanyName(payload.companyName.trim());
      }
      setScrapeMeta({
        requestedUrl: payload.requestedUrl ?? target,
        finalUrl: payload.finalUrl ?? target,
        source: payload.source === "jsonld" ? "jsonld" : "html",
        importedAt: Date.now(),
        wordCount: Math.max(0, Number(payload.wordCount ?? 0)),
        status: Math.max(0, Number(payload.status ?? 0)),
      });

      setStatus(`Imported job posting (${payload.source?.toUpperCase() ?? "HTML"}, ${payload.wordCount ?? 0} words).`);
      trackEvent("tool_job_application_kit_url_import", {
        source: payload.source ?? "unknown",
        words: Number(payload.wordCount ?? 0),
      });
    } catch {
      setStatus("Could not fetch this URL right now.");
    } finally {
      setIsScrapingJobPosting(false);
    }
  }, [companyName, importMode, jobPostingUrl, roleTitle, scrapeTimeoutMs]);

  const generateKit = useCallback(() => {
    const normalizedResumeText = normalizeJobKitEditableText(resumeText);
    const normalizedJobDescription = normalizeJobKitEditableText(jobDescription);
    if (!normalizedResumeText || !normalizedJobDescription) {
      setStatus("Resume text and job description are required.");
      setResult(null);
      return;
    }

    const resolvedRole = roleTitle.trim() || guessTargetRoleFromJobDescription(normalizedJobDescription, "");
    const resolvedCompany = companyName.trim() || guessCompanyFromJobDescription(normalizedJobDescription);
    if (!roleTitle.trim() && resolvedRole) setRoleTitle(resolvedRole);
    if (!companyName.trim() && resolvedCompany) setCompanyName(resolvedCompany);

    const generated = buildJobApplicationKit({
      applicantName,
      applicantEmail,
      roleTitle: resolvedRole,
      companyName: resolvedCompany,
      resumeText: normalizedResumeText,
      jobDescription: normalizedJobDescription,
    });
    setResult(generated);
    setStatus(`Kit generated. ATS match score: ${generated.scorePercent}%.`);
    trackEvent("tool_job_application_kit_generate", {
      score: generated.scorePercent,
      trackedKeywords: generated.totalTrackedKeywords,
      missingKeywords: generated.priorityMissingKeywords.length,
    });
  }, [applicantEmail, applicantName, companyName, jobDescription, resumeText, roleTitle]);

  const openInResumeBuilder = useCallback(() => {
    const url = buildResumeBuilderHandoffUrl(resumeText, jobDescription);
    if (!url) {
      setStatus("Add resume and job content first.");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    setStatus("Opened Resume Builder with handoff data.");
  }, [jobDescription, resumeText]);

  const copyResumeBuilderLink = useCallback(async () => {
    const url = buildResumeBuilderHandoffUrl(resumeText, jobDescription);
    if (!url) {
      setStatus("Add resume and job content first.");
      return;
    }
    const ok = await copyTextToClipboard(url);
    setStatus(ok ? "Resume Builder handoff link copied." : "Could not copy handoff link.");
  }, [jobDescription, resumeText]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Briefcase}
        title="Job application kit builder"
        subtitle="Multi-file import, URL scraping, ATS kit generation, export bundle, and Resume Builder handoff."
      />

      {toolSession.isReady ? (
        <ToolSessionControls
          sessionId={toolSession.sessionId}
          sessionLabel={toolSession.sessionLabel}
          sessions={toolSession.sessions}
          description="Each session keeps separate candidate data, imports, and generated outputs."
          onSelectSession={toolSession.selectSession}
          onCreateSession={toolSession.createSession}
          onRenameSession={toolSession.renameSession}
        />
      ) : null}

      <div className="field-grid">
        <label className="field">
          <span>Applicant name</span>
          <input type="text" value={applicantName} onChange={(event) => setApplicantName(event.target.value)} />
        </label>
        <label className="field">
          <span>Applicant email</span>
          <input type="email" value={applicantEmail} onChange={(event) => setApplicantEmail(event.target.value)} />
        </label>
        <label className="field">
          <span>Target role</span>
          <input type="text" value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} />
        </label>
        <label className="field">
          <span>Target company</span>
          <input type="text" value={companyName} onChange={(event) => setCompanyName(event.target.value)} />
        </label>
      </div>

      <div className="field-grid">
        <label className="field">
          <span>Job posting URL</span>
          <input
            type="text"
            value={jobPostingUrl}
            onChange={(event) => setJobPostingUrl(event.target.value)}
            placeholder="https://jobs.example.com/role/123"
          />
        </label>
        <label className="field">
          <span>URL timeout (ms)</span>
          <input
            type="number"
            min={3000}
            max={20_000}
            step={500}
            value={scrapeTimeoutMs}
            onChange={(event) => setScrapeTimeoutMs(Math.max(3000, Math.min(20_000, Number(event.target.value) || 12_000)))}
          />
        </label>
        <label className="field">
          <span>Import behavior</span>
          <select value={importMode} onChange={(event) => setImportMode(event.target.value as JobApplicationImportMode)}>
            <option value="replace">Replace existing text</option>
            <option value="append">Append to existing text</option>
          </select>
        </label>
      </div>

      <div className="button-row">
        <button className="action-button" type="button" disabled={isScrapingJobPosting} onClick={() => void importFromJobUrl()}>
          {isScrapingJobPosting ? "Importing URL..." : "Import from job URL"}
        </button>
        <button className="action-button secondary" type="button" onClick={() => resumeImportRef.current?.click()}>
          <Plus size={15} />
          Import resume files
        </button>
        <button className="action-button secondary" type="button" onClick={() => jobImportRef.current?.click()}>
          <Plus size={15} />
          Import job files
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setResumeText((current) => normalizeJobKitEditableText(current));
            setJobDescription((current) => normalizeJobKitEditableText(current));
            setStatus("Formatted text content.");
          }}
        >
          <Sparkles size={15} />
          Format text
        </button>
      </div>

      <input
        ref={resumeImportRef}
        type="file"
        hidden
        multiple
        accept={JOB_APPLICATION_KIT_UPLOAD_ACCEPT}
        onChange={async (event) => {
          await importFiles(event.target.files, "resume");
          event.target.value = "";
        }}
      />
      <input
        ref={jobImportRef}
        type="file"
        hidden
        multiple
        accept={JOB_APPLICATION_KIT_UPLOAD_ACCEPT}
        onChange={async (event) => {
          await importFiles(event.target.files, "job");
          event.target.value = "";
        }}
      />

      {isImporting ? <p className="supporting-text">Import in progress. Large files can take a few seconds.</p> : null}
      {scrapeMeta ? (
        <p className="supporting-text">
          Last URL import: {scrapeMeta.finalUrl} ({scrapeMeta.source.toUpperCase()}, {scrapeMeta.wordCount} words).
        </p>
      ) : null}

      <label className="field">
        <span>Resume text</span>
        <textarea value={resumeText} onChange={(event) => setResumeText(event.target.value)} rows={10} />
      </label>
      <label className="field">
        <span>Job description</span>
        <textarea value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} rows={12} />
      </label>

      <div className="button-row">
        <button className="action-button" type="button" onClick={generateKit}>
          Generate apply kit
        </button>
        <button className="action-button secondary" type="button" onClick={openInResumeBuilder}>
          Open in resume builder
        </button>
        <button className="action-button secondary" type="button" onClick={() => void copyResumeBuilderLink()}>
          <Share2 size={15} />
          Copy handoff link
        </button>
      </div>

      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          disabled={!result}
          onClick={async () => {
            const ok = await copyTextToClipboard(kitMarkdown);
            setStatus(ok ? "Full application kit copied." : "No kit available.");
          }}
        >
          <Copy size={15} />
          Copy full kit
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!result}
          onClick={() => downloadTextFile("job-application-kit.md", kitMarkdown, "text/markdown;charset=utf-8;")}
        >
          <Download size={15} />
          Markdown
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!result}
          onClick={() => downloadTextFile("job-application-kit.html", kitHtml, "text/html;charset=utf-8;")}
        >
          <Download size={15} />
          HTML
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!result}
          onClick={() => downloadTextFile("job-application-kit.doc", kitHtml, "application/msword;charset=utf-8;")}
        >
          <Download size={15} />
          DOC
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!result}
          onClick={() => downloadTextFile("job-application-kit.json", kitJson, "application/json;charset=utf-8;")}
        >
          <Download size={15} />
          JSON
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!result}
          onClick={async () => {
            if (!result) return;
            try {
              const JSZip = await loadJsZipModule();
              const zip = new JSZip();
              zip.file("00-application-kit.md", kitMarkdown);
              zip.file("00-application-kit.html", kitHtml);
              zip.file("00-application-kit.json", kitJson);
              zip.file("01-cover-letter.txt", result.coverLetter);
              zip.file("02-post-application-email.txt", result.emails.postApplication);
              zip.file("03-interview-thank-you-email.txt", result.emails.interviewThankYou);
              zip.file("04-no-response-follow-up-email.txt", result.emails.noResponseFollowUp);
              zip.file("05-priority-missing-keywords.txt", result.priorityMissingKeywords.join("\n"));
              zip.file("06-rewrite-bullets.txt", result.rewrittenBullets.join("\n"));
              zip.file("07-professional-summary.txt", result.resumeSummaryDraft);
              zip.file("08-interview-pitch.txt", result.interviewPitch);
              zip.file("09-networking-message.txt", result.networkingMessage);
              zip.file("10-ats-checklist.txt", result.atsChecklist.join("\n"));
              const blob = await zip.generateAsync({ type: "blob" });
              downloadBlobFile("job-application-kit.zip", blob);
              setStatus("Downloaded complete application kit ZIP.");
            } catch {
              setStatus("Could not create application kit ZIP.");
            }
          }}
        >
          <Download size={15} />
          Download apply pack ZIP
        </button>
      </div>

      {status ? <p className="supporting-text">{status}</p> : null}

      {result ? (
        <>
          <ResultList
            rows={[
              { label: "ATS match score", value: `${result.scorePercent}%` },
              { label: "Tracked keywords", value: formatNumericValue(result.totalTrackedKeywords) },
              { label: "Matched keywords", value: formatNumericValue(result.matchedKeywords.length) },
              { label: "Priority gaps", value: formatNumericValue(result.priorityMissingKeywords.length) },
            ]}
          />

          <div className="mini-panel">
            <h3>Priority missing keywords</h3>
            {result.priorityMissingKeywords.length ? (
              <div className="chip-list">
                {result.priorityMissingKeywords.map((keyword) => (
                  <span key={keyword} className="chip">
                    {keyword}
                  </span>
                ))}
              </div>
            ) : (
              <p className="supporting-text">No significant gaps detected from tracked keywords.</p>
            )}
          </div>

          <div className="mini-panel">
            <h3>Resume bullet rewrite suggestions</h3>
            <ul className="plain-list">
              {result.rewrittenBullets.map((line, index) => (
                <li key={`${line}-${index}`}>{line}</li>
              ))}
            </ul>
          </div>

          <div className="mini-panel">
            <h3>ATS optimization checklist</h3>
            <ul className="plain-list">
              {result.atsChecklist.map((line, index) => (
                <li key={`${line}-${index}`}>{line}</li>
              ))}
            </ul>
          </div>

          <label className="field">
            <span>Professional summary draft</span>
            <textarea value={result.resumeSummaryDraft} rows={5} readOnly />
          </label>

          <label className="field">
            <span>60-second interview pitch</span>
            <textarea value={result.interviewPitch} rows={5} readOnly />
          </label>

          <label className="field">
            <span>Networking message</span>
            <textarea value={result.networkingMessage} rows={4} readOnly />
          </label>

          <label className="field">
            <span>Cover letter draft</span>
            <textarea value={result.coverLetter} rows={10} readOnly />
          </label>

          <label className="field">
            <span>Post-application email</span>
            <textarea value={result.emails.postApplication} rows={8} readOnly />
          </label>

          <label className="field">
            <span>Interview thank-you email</span>
            <textarea value={result.emails.interviewThankYou} rows={8} readOnly />
          </label>

          <label className="field">
            <span>No-response follow-up email</span>
            <textarea value={result.emails.noResponseFollowUp} rows={8} readOnly />
          </label>
        </>
      ) : null}
    </section>
  );
}
