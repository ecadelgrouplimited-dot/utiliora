import type { CSSProperties } from "react";
import { GLYPHS } from "@/components/icons/glyphs";
import type { ToolCategorySlug } from "@/lib/types";

/** Tool slug → glyph name. Anything missing falls back to its category glyph. */
const TOOL_GLYPH: Record<string, string> = {
  // Calculators
  "loan-emi-calculator": "loan-emi",
  "auto-loan-calculator": "car",
  "refinance-calculator": "refinance",
  "mortgage-calculator": "mortgage",
  "debt-to-income-calculator": "balance",
  "compound-interest-calculator": "compound",
  "simple-interest-calculator": "percent-coin",
  "inflation-calculator": "inflation",
  "currency-converter-calculator": "currency",
  "crypto-profit-calculator": "crypto",
  "credit-card-payoff-calculator": "credit-card",
  "salary-after-tax-calculator": "wallet",
  "roi-calculator": "target",
  "profit-margin-calculator": "pie",
  "markup-calculator": "tag-plus",
  "vat-calculator": "receipt",
  "bmi-calculator": "bmi",
  "body-fat-calculator": "body-fat",
  "calorie-needs-calculator": "flame",
  "water-intake-calculator": "droplet",
  "age-calculator": "cake",
  "date-difference-calculator": "date-range",
  "pregnancy-due-date-calculator": "pregnancy",
  "savings-goal-calculator": "savings",
  "break-even-calculator": "break-even",
  "startup-cost-estimator": "rocket",
  "freelance-rate-calculator": "freelance",
  "percentage-calculator": "percent",
  "discount-calculator": "tag-percent",
  "tip-calculator": "tip",
  "gpa-calculator": "graduation",
  // Converters
  "length-converter": "ruler",
  "weight-converter": "weight",
  "temperature-converter": "thermometer",
  "area-converter": "area",
  "volume-converter": "beaker",
  "speed-converter": "speed",
  "time-converter": "hourglass",
  "data-storage-converter": "database",
  "pressure-converter": "pressure",
  "energy-converter": "bolt",
  "binary-decimal-converter": "binary",
  "decimal-hex-converter": "hex",
  "roman-numeral-converter": "roman",
  "number-to-words-converter": "number-words",
  // SEO & text
  "word-counter": "word-count",
  "character-counter": "char-count",
  "keyword-density-checker": "keyword-density",
  "slug-generator": "slug",
  "meta-tag-generator": "meta-tag",
  "open-graph-generator": "open-graph",
  "html-beautifier": "html-beautify",
  "json-formatter": "braces",
  "xml-sitemap-generator": "sitemap",
  "robots-txt-generator": "robot",
  "structured-data-validator": "structured-data",
  "internal-link-map-helper": "link-map",
  "css-minifier": "minify-css",
  "js-minifier": "minify-js",
  "base64-encoder-decoder": "base64",
  "policy-generator-suite": "shield-doc",
  "adsense-readiness-auditor": "audit-check",
  "keyword-clustering-tool": "cluster",
  "utm-link-builder": "utm",
  "readability-grade-checker": "readability",
  "keyword-cannibalization-checker": "cannibal",
  "faq-schema-generator": "faq",
  "programmatic-meta-description-generator": "meta-desc",
  "resume-checker": "resume-check",
  "ai-detector": "ai-scan",
  "ai-humanizer": "humanize",
  "paraphrasing-tool": "paraphrase",
  "plagiarism-checker": "plagiarism",
  "password-generator": "key",
  "lorem-ipsum-generator": "paragraph",
  "case-converter": "case-aa",
  // Image & PDF
  "qr-code-generator": "qr",
  "color-picker": "dropper",
  "hex-rgb-converter": "palette",
  "background-remover": "bg-remove",
  "image-resizer": "resize",
  "image-compressor": "compress",
  "jpg-to-png-converter": "image-convert",
  "png-to-webp-converter": "image-convert",
  "webp-to-png-converter": "image-convert",
  "webp-to-jpg-converter": "image-convert",
  "svg-to-png-converter": "vector-pen",
  "image-cropper": "crop",
  "barcode-generator": "barcode",
  "image-to-pdf-converter": "image-pdf",
  "pdf-editor": "pdf-edit",
  "pdf-merge": "pdf-merge",
  "pdf-split": "pdf-split",
  "pdf-compressor": "pdf-compress",
  "pdf-to-word-converter": "pdf-word",
  "word-to-pdf-converter": "word-pdf",
  "html-to-pdf-converter": "html-pdf",
  "pdf-to-jpg-converter": "pdf-image",
  // Developer
  "accessibility-auditor-fix-planner": "accessibility",
  "scam-shield-phishing-url-qr-email-analyzer": "shield-alert",
  "uuid-generator": "fingerprint",
  "url-encoder-decoder": "url-encode",
  "timestamp-converter": "timestamp",
  "time-zone-converter": "time-zone",
  "internet-speed-test": "speed-test",
  "markdown-to-html": "markdown",
  "user-agent-checker": "browser",
  "ip-address-checker": "ip-pin",
  "cron-expression-generator": "cron",
  "http-status-checker": "pulse",
  "dns-lookup": "dns",
  "ssl-checker": "lock",
  "whois-lookup": "whois",
  "dns-propagation-checker": "radar",
  "jwt-decoder": "jwt",
  "regex-tester": "regex",
  "hash-generator": "hash",
  "json-csv-converter": "json-csv",
  // Branding
  "business-cards-design": "business-card",
  // Productivity
  "pomodoro-timer": "pomodoro",
  "meeting-time-planner": "meeting",
  "simple-todo-list": "todo",
  "notes-pad": "notes",
  "pii-redaction-studio": "redact",
  "receipt-invoice-extractor": "receipt-scan",
  "remittance-fx-comparator": "remittance",
  "transcript-subtitle-studio": "subtitle",
  "csv-cleanup-mapping-studio": "csv-clean",
  "bank-statement-normalizer-expense-intelligence": "bank",
  "document-compare-redline": "doc-compare",
  "pdf-form-filler-signature-pack": "signature",
  "text-translator": "translate",
  "document-translator": "doc-translate",
  "resume-builder": "resume-build",
  "job-application-kit-builder": "briefcase",
  "ocr-workbench": "ocr",
  "invoice-generator": "invoice",
};

const CATEGORY_GLYPH: Record<ToolCategorySlug, string> = {
  calculators: "cat-calculators",
  converters: "cat-converters",
  "seo-tools": "cat-seo",
  "image-tools": "cat-image",
  "branding-tools": "cat-branding",
  "developer-tools": "cat-developer",
  "productivity-tools": "cat-productivity",
};

/** Category colour themes: [from, to] gradient stops. Mirrored in globals.css as --cat-* tokens. */
export const CATEGORY_THEME: Record<ToolCategorySlug, { from: string; to: string; label: string }> = {
  calculators: { from: "#ff9f43", to: "#f5576c", label: "Calculators" },
  converters: { from: "#14d8c4", to: "#0b8fd9", label: "Converters" },
  "seo-tools": { from: "#a66cff", to: "#6a3df0", label: "SEO & Text" },
  "image-tools": { from: "#ff6fb1", to: "#e0407a", label: "Image & PDF" },
  "branding-tools": { from: "#ffc94a", to: "#f08a24", label: "Branding" },
  "developer-tools": { from: "#4f8dff", to: "#3b4bf5", label: "Developer" },
  "productivity-tools": { from: "#34d399", to: "#0e9f6e", label: "Productivity" },
};

export function getToolGlyphName(slug: string, category: ToolCategorySlug): string {
  return TOOL_GLYPH[slug] ?? CATEGORY_GLYPH[category] ?? "spark";
}

interface GlyphProps {
  name: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

/** Bare line glyph (inherits currentColor). */
export function Glyph({ name, size = 20, strokeWidth = 1.75, className }: GlyphProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {GLYPHS[name] ?? GLYPHS.spark}
    </svg>
  );
}

interface ToolIconProps {
  slug?: string;
  category: ToolCategorySlug;
  /** Tile edge length in px. */
  size?: number;
  /** "tile" = gradient fill, "soft" = tinted glass. */
  variant?: "tile" | "soft";
  className?: string;
}

/** Utiliora app-icon tile: category gradient + bespoke tool glyph. */
export function ToolIcon({ slug, category, size = 44, variant = "tile", className }: ToolIconProps) {
  const theme = CATEGORY_THEME[category] ?? CATEGORY_THEME.calculators;
  const glyph = slug ? getToolGlyphName(slug, category) : CATEGORY_GLYPH[category];
  const style = {
    "--ti-size": `${size}px`,
    "--ti-from": theme.from,
    "--ti-to": theme.to,
  } as CSSProperties;

  return (
    <span className={`u-tool-icon u-tool-icon-${variant}${className ? ` ${className}` : ""}`} style={style} aria-hidden="true">
      <Glyph name={glyph} size={Math.round(size * 0.54)} strokeWidth={size >= 56 ? 1.6 : 1.85} />
    </span>
  );
}
