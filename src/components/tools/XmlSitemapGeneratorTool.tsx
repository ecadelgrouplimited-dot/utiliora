"use client";

import {
  useCallback,
  useMemo,
  useState,
} from "react";
import {
  Copy,
  Download,
  Link2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  generateSitemapXml,
} from "@/lib/text-tools";
import {
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  copyTextToClipboard,
  downloadBlobFile,
  downloadTextFile,
  formatNumericValue,
  getFileExtension,
  mergeUploadedText,
  readTextFileWithLimit,
  splitNonEmptyLines,
} from "./shared";

function parseUrlListFromUploadedText(raw: string): string[] {
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return lines
    .map((line) => {
      const firstToken = line.includes(",") ? line.split(",")[0]?.trim() ?? "" : line;
      return firstToken.replace(/^["']|["']$/g, "");
    })
    .filter(Boolean);
}

function extractUrlsFromSitemapXml(xmlText: string): string[] {
  if (typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const xml = parser.parseFromString(xmlText, "application/xml");
      if (xml.querySelector("parsererror")) {
        throw new Error("Invalid XML");
      }
      return Array.from(xml.getElementsByTagName("loc"))
        .map((node) => (node.textContent ?? "").trim())
        .filter(Boolean);
    } catch {
      // Fall through to regex fallback.
    }
  }

  return [...xmlText.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)]
    .map((match) => (match[1] ?? "").trim())
    .filter(Boolean);
}

function resolveUrlFromBase(baseUrl: string, pathOrUrl: string): string | null {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return null;

  try {
    const full = new URL(trimmed);
    if (full.protocol !== "http:" && full.protocol !== "https:") return null;
    return full.toString();
  } catch {
    try {
      const normalizedBase = baseUrl.trim() || "https://example.com";
      const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
      const joined = new URL(normalizedPath, normalizedBase.endsWith("/") ? normalizedBase : `${normalizedBase}/`);
      if (joined.protocol !== "http:" && joined.protocol !== "https:") return null;
      return joined.toString();
    } catch {
      return null;
    }
  }
}

const SITEMAP_CHANGEFREQUENCIES = [
  "always",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "never",
] as const;

type SitemapChangeFrequency = (typeof SITEMAP_CHANGEFREQUENCIES)[number];

function generateSitemapIndexXml(entries: Array<{ loc: string; lastmod?: string }>): string {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
  entries.forEach((entry) => {
    lines.push("  <sitemap>");
    lines.push(`    <loc>${entry.loc}</loc>`);
    if (entry.lastmod) {
      lines.push(`    <lastmod>${entry.lastmod}</lastmod>`);
    }
    lines.push("  </sitemap>");
  });
  lines.push("</sitemapindex>");
  return lines.join("\n");
}

export function XmlSitemapGeneratorTool() {
  const [baseUrl, setBaseUrl] = useState("https://utiliora.com");
  const [rawPaths, setRawPaths] = useState("/\n/tools\n/seo-tools/xml-sitemap-generator\n/blog/launch-checklist");
  const [includeLastmod, setIncludeLastmod] = useState(true);
  const [changefreq, setChangefreq] = useState<SitemapChangeFrequency>("weekly");
  const [priority, setPriority] = useState("0.7");
  const [maxUrlsPerFile, setMaxUrlsPerFile] = useState(50000);
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("replace");
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");

  const generation = useMemo(() => {
    const requestedPriority = Number.parseFloat(priority);
    const normalizedPriority = Number.isFinite(requestedPriority)
      ? Math.max(0, Math.min(1, requestedPriority))
      : 0.7;
    const safeMaxUrlsPerFile = Math.max(1, Math.min(50000, Math.round(maxUrlsPerFile || 50000)));
    const today = new Date().toISOString().slice(0, 10);
    const seen = new Set<string>();
    const invalidLines: string[] = [];
    const entries = splitNonEmptyLines(rawPaths)
      .map((line) => ({ line, resolved: resolveUrlFromBase(baseUrl, line) }))
      .filter((entry) => {
        if (!entry.resolved) {
          invalidLines.push(entry.line);
          return false;
        }
        if (seen.has(entry.resolved)) return false;
        seen.add(entry.resolved);
        return true;
      })
      .map((entry) => ({
        url: entry.resolved as string,
        lastmod: includeLastmod ? today : undefined,
        changefreq,
        priority: normalizedPriority,
      }));

    const files = entries.length
      ? Array.from({ length: Math.ceil(entries.length / safeMaxUrlsPerFile) }, (_unused, index) => {
          const chunk = entries.slice(index * safeMaxUrlsPerFile, (index + 1) * safeMaxUrlsPerFile);
          const name = entries.length > safeMaxUrlsPerFile ? `sitemap-${index + 1}.xml` : "sitemap.xml";
          return { name, xml: generateSitemapXml(chunk), entries: chunk };
        })
      : [{ name: "sitemap.xml", xml: generateSitemapXml([]), entries: [] as typeof entries }];

    let sitemapIndexXml = "";
    if (files.length > 1) {
      let normalizedBase = "https://example.com/";
      try {
        const parsedBase = new URL(baseUrl.trim() || "https://example.com/");
        normalizedBase = parsedBase.toString().endsWith("/") ? parsedBase.toString() : `${parsedBase.toString()}/`;
      } catch {
        normalizedBase = "https://example.com/";
      }
      sitemapIndexXml = generateSitemapIndexXml(
        files.map((file) => ({
          loc: new URL(file.name, normalizedBase).toString(),
          lastmod: includeLastmod ? today : undefined,
        })),
      );
    }

    const xml = files.length > 1 ? sitemapIndexXml : files[0]?.xml ?? "";
    return {
      xml,
      entries,
      invalidLines,
      priority: normalizedPriority,
      safeMaxUrlsPerFile,
      files,
      sitemapIndexXml,
      primaryFileName: files.length > 1 ? "sitemap-index.xml" : "sitemap.xml",
    };
  }, [baseUrl, changefreq, includeLastmod, maxUrlsPerFile, priority, rawPaths]);

  const handleUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const extension = getFileExtension(file.name);
        const importedUrls =
          extension === "xml"
            ? extractUrlsFromSitemapXml(raw)
            : parseUrlListFromUploadedText(raw);
        if (!importedUrls.length) {
          setStatus("No valid URLs found in the uploaded file.");
          return;
        }
        const merged = mergeUploadedText(rawPaths, importedUrls.join("\n"), uploadMode);
        setRawPaths(merged);
        setStatus(`Imported ${formatNumericValue(importedUrls.length)} URL line(s) from ${file.name}.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not import sitemap file.");
      }
    },
    [rawPaths, uploadMode],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Link2}
        title="XML sitemap generator"
        subtitle="Generate a valid sitemap.xml from paths or full URLs with SEO-friendly metadata."
      />
      <div className="field-grid">
        <label className="field">
          <span>Base URL</span>
          <input type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        </label>
        <label className="field">
          <span>Change frequency</span>
          <select value={changefreq} onChange={(event) => setChangefreq(event.target.value as SitemapChangeFrequency)}>
            {SITEMAP_CHANGEFREQUENCIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Priority (0.0 to 1.0)</span>
          <input type="number" min={0} max={1} step={0.1} value={priority} onChange={(event) => setPriority(event.target.value)} />
        </label>
        <label className="field">
          <span>Max URLs per sitemap file</span>
          <input
            type="number"
            min={1}
            max={50000}
            value={maxUrlsPerFile}
            onChange={(event) => setMaxUrlsPerFile(Number(event.target.value))}
          />
        </label>
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={includeLastmod}
          onChange={(event) => setIncludeLastmod(event.target.checked)}
        />
        Include today&apos;s <code>lastmod</code> for all entries
      </label>
      <label className="field">
        <span>Paths or URLs (one per line)</span>
        <textarea value={rawPaths} onChange={(event) => setRawPaths(event.target.value)} rows={8} />
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Import URL list / sitemap file</span>
          <input type="file" accept=".txt,.csv,.xml" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
        </label>
        <label className="field">
          <span>Import behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="replace">Replace current lines</option>
            <option value="append">Append imported lines</option>
          </select>
        </label>
      </div>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(generation.xml);
            setCopyStatus(ok ? "Sitemap XML copied." : "Nothing to copy.");
            if (ok) {
              trackEvent("tool_xml_sitemap_copy", {
                urls: generation.entries.length,
                invalid: generation.invalidLines.length,
              });
            }
          }}
        >
          <Copy size={15} />
          Copy sitemap
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            if (generation.files.length === 1) {
              downloadTextFile(generation.files[0].name, generation.files[0].xml, "application/xml;charset=utf-8;");
              trackEvent("tool_xml_sitemap_download", { urls: generation.entries.length, files: 1 });
              return;
            }

            try {
              const jsZipModule = await import("jszip");
              const JSZip = jsZipModule.default;
              const zip = new JSZip();
              generation.files.forEach((file) => {
                zip.file(file.name, file.xml);
              });
              if (generation.sitemapIndexXml) {
                zip.file("sitemap-index.xml", generation.sitemapIndexXml);
              }
              const blob = await zip.generateAsync({ type: "blob" });
              downloadBlobFile("sitemap-bundle.zip", blob);
              setStatus(`Downloaded sitemap bundle with ${generation.files.length + 1} files.`);
              trackEvent("tool_xml_sitemap_download", { urls: generation.entries.length, files: generation.files.length + 1 });
            } catch {
              setStatus("Could not create sitemap ZIP bundle.");
            }
          }}
        >
          <Download size={15} />
          {generation.files.length > 1 ? "Download sitemap bundle" : "Download sitemap.xml"}
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Valid URLs", value: generation.entries.length.toString() },
          { label: "Invalid lines", value: generation.invalidLines.length.toString() },
          { label: "Priority used", value: generation.priority.toFixed(1) },
          { label: "Sitemap files", value: formatNumericValue(generation.files.length) },
          { label: "Max URLs/file", value: formatNumericValue(generation.safeMaxUrlsPerFile) },
        ]}
      />
      {generation.invalidLines.length ? (
        <div className="mini-panel">
          <h3>Skipped lines</h3>
          <ul className="plain-list">
            {generation.invalidLines.slice(0, 10).map((line) => (
              <li key={line}>
                <code>{line}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {generation.files.length > 1 ? (
        <div className="mini-panel">
          <h3>Generated files</h3>
          <ul className="plain-list">
            <li>
              <code>sitemap-index.xml</code> (references {generation.files.length} sitemap files)
            </li>
            {generation.files.map((file) => (
              <li key={file.name}>
                <code>{file.name}</code> ({formatNumericValue(file.entries.length)} URL{file.entries.length === 1 ? "" : "s"})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <label className="field">
        <span>Generated {generation.primaryFileName}</span>
        <textarea value={generation.xml} readOnly rows={12} />
      </label>
      {copyStatus ? <p className="supporting-text">{copyStatus}</p> : null}
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
