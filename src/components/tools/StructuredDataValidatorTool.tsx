"use client";

import {
  useCallback,
  useMemo,
  useState,
} from "react";
import {
  Braces,
  Copy,
  Download,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  formatNumericValue,
  getFileExtension,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

type SchemaIssueSeverity = "error" | "warning";

interface SchemaIssue {
  severity: SchemaIssueSeverity;
  message: string;
  path?: string;
}

interface StructuredDataBlockAnalysis {
  index: number;
  raw: string;
  pretty: string;
  issues: SchemaIssue[];
  typeSummary: string;
  nodeCount: number;
}

const REQUIRED_SCHEMA_FIELDS: Record<string, string[]> = {
  Article: ["headline", "datePublished", "author"],
  BlogPosting: ["headline", "datePublished", "author"],
  Product: ["name", "offers"],
  FAQPage: ["mainEntity"],
  HowTo: ["name", "step"],
  LocalBusiness: ["name", "address"],
  Organization: ["name", "url"],
  Event: ["name", "startDate", "location"],
  Recipe: ["name", "recipeIngredient", "recipeInstructions"],
  BreadcrumbList: ["itemListElement"],
};

const STRUCTURED_DATA_TEMPLATES: Array<{ label: string; value: string; payload: string }> = [
  {
    label: "Article",
    value: "article",
    payload: `{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "Your article headline",
  "datePublished": "2026-02-25",
  "author": {
    "@type": "Person",
    "name": "Author name"
  },
  "url": "https://example.com/blog/article"
}`,
  },
  {
    label: "Product",
    value: "product",
    payload: `{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Product name",
  "description": "Clear product description",
  "image": "https://example.com/images/product.jpg",
  "offers": {
    "@type": "Offer",
    "priceCurrency": "USD",
    "price": "49.99",
    "availability": "https://schema.org/InStock"
  }
}`,
  },
  {
    label: "FAQPage",
    value: "faq",
    payload: `{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Question one?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Answer one."
      }
    }
  ]
}`,
  },
];

function extractJsonLdSegments(input: string): string[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  const scriptMatches = [...trimmed.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1]?.trim() ?? "")
    .filter(Boolean);
  if (scriptMatches.length) return scriptMatches;

  return trimmed
    .split(/\n-{3,}\n/g)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function getSchemaTypes(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const node = value as Record<string, unknown>;
  const typeValue = node["@type"];
  if (typeof typeValue === "string" && typeValue.trim()) return [typeValue.trim()];
  if (Array.isArray(typeValue)) {
    return typeValue.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
  }
  return [];
}

function hasFieldValue(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function normalizePath(path: string, segment: string): string {
  return path === "$" ? `$.${segment}` : `${path}.${segment}`;
}

function collectSchemaIssues(node: unknown, path: string): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  if (!node || typeof node !== "object") {
    issues.push({ severity: "error", message: "Schema node must be an object.", path });
    return issues;
  }

  const record = node as Record<string, unknown>;
  const contextValue = record["@context"];
  const typeList = getSchemaTypes(record);
  if (!contextValue) {
    issues.push({ severity: "warning", message: "Missing @context.", path: normalizePath(path, "@context") });
  } else if (typeof contextValue === "string" && !contextValue.includes("schema.org")) {
    issues.push({
      severity: "warning",
      message: "Use a schema.org @context URL.",
      path: normalizePath(path, "@context"),
    });
  }

  if (!typeList.length) {
    issues.push({ severity: "error", message: "Missing @type.", path: normalizePath(path, "@type") });
  }

  typeList.forEach((schemaType) => {
    const requiredFields = REQUIRED_SCHEMA_FIELDS[schemaType] ?? [];
    requiredFields.forEach((field) => {
      if (!hasFieldValue(record[field])) {
        issues.push({
          severity: "warning",
          message: `Recommended field "${field}" is missing for ${schemaType}.`,
          path: normalizePath(path, field),
        });
      }
    });
  });

  const urlFieldCandidates = ["url", "sameAs", "image", "logo"];
  urlFieldCandidates.forEach((field) => {
    const value = record[field];
    if (typeof value === "string" && value.trim() && !/^https?:\/\//i.test(value.trim())) {
      issues.push({
        severity: "warning",
        message: `Field "${field}" should usually be an absolute URL.`,
        path: normalizePath(path, field),
      });
    }
  });

  return issues;
}

function analyzeStructuredDataInput(input: string): {
  blocks: StructuredDataBlockAnalysis[];
  totalErrors: number;
  totalWarnings: number;
  totalNodes: number;
} {
  const segments = extractJsonLdSegments(input);
  const blocks: StructuredDataBlockAnalysis[] = segments.map((segment, index) => {
    try {
      const parsed = JSON.parse(segment) as unknown;
      const nodes: unknown[] = [];
      if (Array.isArray(parsed)) {
        nodes.push(...parsed);
      } else if (parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>)["@graph"])) {
        nodes.push(...((parsed as Record<string, unknown>)["@graph"] as unknown[]));
      } else {
        nodes.push(parsed);
      }

      const issues = nodes.flatMap((node, nodeIndex) => collectSchemaIssues(node, nodes.length > 1 ? `$[${nodeIndex}]` : "$"));
      const typeSummary = nodes
        .flatMap((node) => getSchemaTypes(node))
        .filter(Boolean)
        .slice(0, 6)
        .join(", ");

      return {
        index: index + 1,
        raw: segment,
        pretty: JSON.stringify(parsed, null, 2),
        issues,
        typeSummary: typeSummary || "Unknown type",
        nodeCount: Math.max(1, nodes.length),
      } satisfies StructuredDataBlockAnalysis;
    } catch (error) {
      return {
        index: index + 1,
        raw: segment,
        pretty: segment,
        issues: [
          {
            severity: "error",
            message: error instanceof Error ? error.message : "Invalid JSON.",
            path: "$",
          },
        ],
        typeSummary: "Invalid JSON",
        nodeCount: 0,
      } satisfies StructuredDataBlockAnalysis;
    }
  });

  const totalErrors = blocks.reduce(
    (sum, block) => sum + block.issues.filter((issue) => issue.severity === "error").length,
    0,
  );
  const totalWarnings = blocks.reduce(
    (sum, block) => sum + block.issues.filter((issue) => issue.severity === "warning").length,
    0,
  );
  const totalNodes = blocks.reduce((sum, block) => sum + block.nodeCount, 0);

  return { blocks, totalErrors, totalWarnings, totalNodes };
}

export function StructuredDataValidatorTool() {
  const [input, setInput] = useState(`{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "Utiliora launches new SEO toolkit",
  "datePublished": "2026-02-23",
  "author": {
    "@type": "Person",
    "name": "Utiliora Team"
  },
  "url": "https://utiliora.com/blog/seo-toolkit"
}`);
  const [template, setTemplate] = useState("custom");
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");
  const analysis = useMemo(() => analyzeStructuredDataInput(input), [input]);

  const mergedPrettyOutput = useMemo(
    () => analysis.blocks.map((block) => block.pretty).join("\n\n"),
    [analysis.blocks],
  );

  const autofixCommonIssues = useCallback(() => {
    const segments = extractJsonLdSegments(input);
    if (!segments.length) {
      setStatus("No JSON-LD blocks found to auto-fix.");
      return;
    }
    const nextBlocks: string[] = [];
    for (const segment of segments) {
      try {
        const parsed = JSON.parse(segment) as Record<string, unknown>;
        if (!parsed["@context"]) {
          parsed["@context"] = "https://schema.org";
        }
        if (!parsed["@type"]) {
          parsed["@type"] = "Thing";
        }
        nextBlocks.push(JSON.stringify(parsed, null, 2));
      } catch {
        nextBlocks.push(segment);
      }
    }
    setInput(nextBlocks.join("\n\n---\n\n"));
    setStatus("Applied auto-fix for missing @context/@type where possible.");
  }, [input]);

  const handleUpload = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const raw = await readTextFileWithLimit(file);
      const extension = getFileExtension(file.name);
      if (extension === "html" || extension === "htm") {
        const scripts = extractJsonLdSegments(raw);
        if (!scripts.length) {
          setStatus("No JSON-LD script blocks found in uploaded HTML.");
          return;
        }
        setInput(scripts.join("\n\n---\n\n"));
        setStatus(`Imported ${formatNumericValue(scripts.length)} JSON-LD block(s) from ${file.name}.`);
      } else {
        setInput(normalizeUploadedText(raw));
        setStatus(`Imported structured data from ${file.name}.`);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not import structured data file.");
    }
  }, []);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Braces}
        title="Structured data validator"
        subtitle="Validate JSON-LD schema blocks, detect issues, and export clean markup for SEO pages."
      />
      <div className="field-grid">
        <label className="field">
          <span>Template starter</span>
          <select
            value={template}
            onChange={(event) => {
              const value = event.target.value;
              setTemplate(value);
              const selected = STRUCTURED_DATA_TEMPLATES.find((entry) => entry.value === value);
              if (selected) {
                setInput(selected.payload);
                setStatus(`Loaded ${selected.label} template.`);
              }
            }}
          >
            <option value="custom">Custom / keep current</option>
            {STRUCTURED_DATA_TEMPLATES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Import JSON-LD / HTML file</span>
          <input type="file" accept=".json,.jsonld,.txt,.html,.htm" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
        </label>
      </div>
      <label className="field">
        <span>JSON-LD or script tags</span>
        <textarea value={input} onChange={(event) => setInput(event.target.value)} rows={12} />
      </label>
      <div className="button-row">
        <button className="action-button secondary" type="button" onClick={autofixCommonIssues}>
          Auto-fix basic issues
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(mergedPrettyOutput);
            setCopyStatus(ok ? "Validated markup copied." : "Nothing to copy.");
            if (ok) {
              trackEvent("tool_structured_data_copy", {
                blocks: analysis.blocks.length,
                errors: analysis.totalErrors,
                warnings: analysis.totalWarnings,
              });
            }
          }}
        >
          <Copy size={15} />
          Copy formatted output
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            downloadTextFile("structured-data.json", mergedPrettyOutput, "application/json;charset=utf-8;");
            trackEvent("tool_structured_data_download", { blocks: analysis.blocks.length });
          }}
        >
          <Download size={15} />
          Download JSON
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Blocks detected", value: formatNumericValue(analysis.blocks.length) },
          { label: "Schema nodes", value: formatNumericValue(analysis.totalNodes) },
          { label: "Errors", value: formatNumericValue(analysis.totalErrors) },
          { label: "Warnings", value: formatNumericValue(analysis.totalWarnings) },
        ]}
      />
      {analysis.blocks.length ? (
        <div className="mini-panel">
          <h3>Validation details</h3>
          <ul className="plain-list">
            {analysis.blocks.map((block) => (
              <li key={block.index}>
                <strong>Block {block.index}</strong>: {block.typeSummary} ({block.issues.length} issue
                {block.issues.length === 1 ? "" : "s"})
                {block.issues.length ? (
                  <ul className="plain-list">
                    {block.issues.slice(0, 8).map((issue, issueIndex) => (
                      <li key={`${block.index}-${issueIndex}`}>
                        [{issue.severity}] {issue.message}
                        {issue.path ? ` (${issue.path})` : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="supporting-text">No issues found in this block.</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="supporting-text">Paste JSON-LD to begin validation.</p>
      )}
      {copyStatus ? <p className="supporting-text">{copyStatus}</p> : null}
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
