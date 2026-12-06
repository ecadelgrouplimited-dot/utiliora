import { absoluteUrl, SITE_NAME, SITE_ORIGIN } from "@/lib/site";
import type { ToolDefinition } from "@/lib/types";

/**
 * Search-result copy for tool pages.
 *
 * The root layout appends " | Utiliora" (11 chars) to every title, and Google
 * truncates around 60 characters, so the page-specific part aims for ≤ 52.
 * Hand-written overrides cover the highest-volume queries; everything else is
 * generated from the tool's own title so no two pages share a title.
 */
const TITLE_BUDGET = 52;

const TITLE_OVERRIDES: Record<string, string> = {
  "percentage-calculator": "Percentage Calculator – 6 Free % Calculators in 1",
  "bmi-calculator": "BMI Calculator – Free, Metric & Imperial Units",
  "age-calculator": "Age Calculator – Exact Age in Years, Months & Days",
  "password-generator": "Strong Password Generator – Free & 100% Offline",
  "loan-emi-calculator": "Loan EMI Calculator – Free, With Amortization",
  "mortgage-calculator": "Mortgage Calculator – Free Monthly Payment + Taxes",
  "compound-interest-calculator": "Compound Interest Calculator – Free & Instant",
  "qr-code-generator": "Free QR Code Generator – Custom Colors & Logo",
  "background-remover": "Free Background Remover – No Upload, Instant PNG",
  "image-compressor": "Image Compressor – Free, Private, Reduce KB Fast",
  "image-resizer": "Image Resizer – Free, Resize Photos to Exact Pixels",
  "word-counter": "Word Counter – Free Words, Characters & Read Time",
  "json-formatter": "JSON Formatter & Validator – Free & Private",
  "pdf-merge": "Merge PDF – Free, Combine PDFs in Your Browser",
  "pdf-compressor": "Compress PDF – Free, Reduce PDF Size Online",
  "webp-to-png-converter": "WebP to PNG Converter – Free, Private, No Upload",
  "jpg-to-png-converter": "JPG to PNG Converter – Free, Private, No Upload",
  "case-converter": "Case Converter – UPPERCASE, lowercase, Title Case",
  "invoice-generator": "Free Invoice Generator – PDF Invoices in Seconds",
  "resume-builder": "Free Resume Builder – ATS-Friendly PDF, No Signup",
  "salary-after-tax-calculator": "Salary After Tax Calculator – Free Take-Home Pay",
  "pregnancy-due-date-calculator": "Pregnancy Due Date Calculator – Free + Timeline",
  "calorie-needs-calculator": "Calorie Calculator – Free Daily Calorie Needs",
  "currency-converter-calculator": "Currency Converter Calculator – Free & Instant",
  "internet-speed-test": "Internet Speed Test – Free Download Speed & Ping",
  "jwt-decoder": "JWT Decoder – Free, Decode Tokens Locally",
  "regex-tester": "Regex Tester – Free, Test & Debug Patterns Live",
  "discount-calculator": "Discount Calculator – Free Sale Price & Savings",
  "tip-calculator": "Tip Calculator – Free, Split the Bill Instantly",
  "gpa-calculator": "GPA Calculator – Free College & High School GPA",
};

function suffixFor(tool: ToolDefinition): string {
  switch (tool.category) {
    case "calculators":
      return "Free & Instant";
    case "converters":
      return "Free Instant Converter";
    case "image-tools":
      return "Free Online, No Signup";
    case "developer-tools":
      return "Free Online Tool";
    default:
      return "Free Online, No Signup";
  }
}

export function buildToolSeoTitle(tool: ToolDefinition): string {
  const override = TITLE_OVERRIDES[tool.slug];
  if (override) return override;

  const base = tool.title;
  const candidates = [`${base} – ${suffixFor(tool)}`, `${base} – Free Online`, `Free ${base}`, base];
  return candidates.find((candidate) => candidate.length <= TITLE_BUDGET) ?? base;
}

const DESCRIPTION_MAX = 158;
const DESCRIPTION_TAIL = "Free, no signup – works instantly in your browser on any device.";

function clampAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 80 ? lastSpace : cut.length).replace(/[,;:–-]$/, "")}…`;
}

const asSentence = (text: string) => {
  const clean = text.trim().replace(/\s+/g, " ");
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
};

/**
 * Meta description: the tool's description (or its shorter summary when the
 * description would be cut off), closed with a benefit line when it fits.
 */
export function buildToolSeoDescription(tool: ToolDefinition): string {
  const candidates: string[] = [];
  for (const base of [asSentence(tool.description), asSentence(tool.summary)]) {
    candidates.push(`${base} ${DESCRIPTION_TAIL}`, `${base} Free, no signup.`, base);
  }
  return candidates.find((text) => text.length <= DESCRIPTION_MAX) ?? clampAtWord(asSentence(tool.description), DESCRIPTION_MAX);
}

export const ORGANIZATION_SCHEMA = {
  "@type": "Organization",
  "@id": `${SITE_ORIGIN}/#organization`,
  name: SITE_NAME,
  url: SITE_ORIGIN,
  logo: {
    "@type": "ImageObject",
    url: absoluteUrl("/branding/utiliora-mark-256.png"),
    width: 256,
    height: 256,
  },
};

export const WEBSITE_REF = {
  "@type": "WebSite",
  "@id": `${SITE_ORIGIN}/#website`,
  name: SITE_NAME,
  url: SITE_ORIGIN,
};
