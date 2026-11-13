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
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  decodeBasicHtmlEntities,
  downloadCsv,
  formatNumericValue,
  getFileExtension,
  normalizeUploadedText,
  readTextFileWithLimit,
  stripTagsFromMarkup,
} from "./shared";

interface LinkMapEntry {
  href: string;
  resolvedUrl: string;
  anchorText: string;
  internal: boolean;
  rel: string;
  nofollow: boolean;
  target: string;
  hasAnchorText: boolean;
}

function extractAnchorLinksFromHtml(html: string): Array<{ href: string; anchorText: string; rel: string; target: string }> {
  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const documentNode = parser.parseFromString(html, "text/html");
    return Array.from(documentNode.querySelectorAll("a[href]")).map((anchor) => ({
      href: (anchor.getAttribute("href") ?? "").trim(),
      anchorText: (anchor.textContent ?? "").replace(/\s+/g, " ").trim(),
      rel: (anchor.getAttribute("rel") ?? "").toLowerCase().trim(),
      target: (anchor.getAttribute("target") ?? "").trim(),
    }));
  }

  const getAttribute = (attributes: string, attributeName: string): string => {
    const escapedName = attributeName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const quoted = new RegExp(`${escapedName}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(attributes);
    if (quoted) {
      return (quoted[2] ?? quoted[3] ?? "").trim();
    }
    const bare = new RegExp(`${escapedName}\\s*=\\s*([^\\s"'>]+)`, "i").exec(attributes);
    return (bare?.[1] ?? "").trim();
  };

  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map((match) => {
    const attributes = match[1] ?? "";
    const href = getAttribute(attributes, "href");
    const rel = getAttribute(attributes, "rel").toLowerCase();
    const target = getAttribute(attributes, "target");
    const anchorText = decodeBasicHtmlEntities(stripTagsFromMarkup(match[2] ?? ""))
      .replace(/\s+/g, " ")
      .trim();

    return {
      href,
      anchorText,
      rel,
      target,
    };
  });
}

export function InternalLinkMapHelperTool() {
  const [sourceUrl, setSourceUrl] = useState("https://utiliora.com/blog/seo-checklist");
  const [html, setHtml] = useState(`<p>Read the <a href="/tools">tool index</a> and <a href="/seo-tools/structured-data-validator">schema validator</a>. Visit <a href="https://schema.org">Schema.org</a> too.</p>`);
  const [status, setStatus] = useState("");

  const analysis = useMemo(() => {
    const links = extractAnchorLinksFromHtml(html);
    if (!links.length) {
      return {
        entries: [] as LinkMapEntry[],
        invalid: [] as string[],
        internalCount: 0,
        externalCount: 0,
        nofollowCount: 0,
        missingAnchorTextCount: 0,
      };
    }

    let base: URL | null = null;
    try {
      base = new URL(sourceUrl.trim());
    } catch {
      base = null;
    }

    const entries: LinkMapEntry[] = [];
    const invalid: string[] = [];
    links.forEach((link) => {
      const href = link.href.trim();
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        invalid.push(href || "(empty)");
        return;
      }
      try {
        const resolved = base ? new URL(href, base) : new URL(href);
        if (!/^https?:$/i.test(resolved.protocol)) {
          invalid.push(href);
          return;
        }
        const resolvedUrl = resolved.toString();
        const internal = base ? resolved.hostname === base.hostname : false;
        const relTokens = link.rel
          .split(/\s+/)
          .map((token) => token.trim())
          .filter(Boolean);
        entries.push({
          href,
          resolvedUrl,
          anchorText: link.anchorText || "(no anchor text)",
          internal,
          rel: link.rel,
          nofollow: relTokens.includes("nofollow"),
          target: link.target,
          hasAnchorText: Boolean(link.anchorText.trim()),
        });
      } catch {
        invalid.push(href);
      }
    });

    return {
      entries,
      invalid,
      internalCount: entries.filter((entry) => entry.internal).length,
      externalCount: entries.filter((entry) => !entry.internal).length,
      nofollowCount: entries.filter((entry) => entry.nofollow).length,
      missingAnchorTextCount: entries.filter((entry) => !entry.hasAnchorText).length,
    };
  }, [html, sourceUrl]);

  const uniqueInternal = useMemo(() => {
    const map = new Map<string, { count: number; anchors: Set<string> }>();
    analysis.entries
      .filter((entry) => entry.internal)
      .forEach((entry) => {
        const existing = map.get(entry.resolvedUrl) ?? { count: 0, anchors: new Set<string>() };
        existing.count += 1;
        existing.anchors.add(entry.anchorText);
        map.set(entry.resolvedUrl, existing);
      });
    return [...map.entries()]
      .map(([url, value]) => ({ url, count: value.count, anchors: [...value.anchors].slice(0, 3) }))
      .sort((a, b) => b.count - a.count);
  }, [analysis.entries]);

  const handleUpload = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const raw = await readTextFileWithLimit(file);
      setHtml(normalizeUploadedText(raw));
      setStatus(`Loaded HTML from ${file.name}.`);
      trackEvent("tool_internal_link_map_upload", { extension: getFileExtension(file.name) || "unknown" });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not read uploaded HTML file.");
    }
  }, []);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Link2}
        title="Internal link map helper"
        subtitle="Parse page HTML, classify links, and export internal-link maps for technical SEO audits."
      />
      <label className="field">
        <span>Source page URL</span>
        <input type="text" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} />
      </label>
      <label className="field">
        <span>Page HTML snippet</span>
        <textarea value={html} onChange={(event) => setHtml(event.target.value)} rows={10} />
      </label>
      <label className="field">
        <span>Upload HTML file</span>
        <input type="file" accept=".html,.htm,.txt" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
      </label>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const lines = uniqueInternal.map((entry) => `${entry.url} (${entry.count})`);
            const ok = await copyTextToClipboard(lines.join("\n"));
            setStatus(ok ? "Internal link map copied." : "Nothing to copy.");
            if (ok) {
              trackEvent("tool_internal_link_map_copy", {
                internal: analysis.internalCount,
                external: analysis.externalCount,
              });
            }
          }}
        >
          <Copy size={15} />
          Copy internal map
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            const rows = uniqueInternal.map((entry) => [entry.url, entry.count.toString(), entry.anchors.join(" | ")]);
            downloadCsv("internal-link-map.csv", ["URL", "Occurrences", "Anchor samples"], rows);
            trackEvent("tool_internal_link_map_download", { internal: analysis.internalCount });
          }}
        >
          <Download size={15} />
          Export CSV
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Total links", value: formatNumericValue(analysis.entries.length + analysis.invalid.length) },
          { label: "Internal links", value: formatNumericValue(analysis.internalCount) },
          { label: "External links", value: formatNumericValue(analysis.externalCount) },
          { label: "Nofollow links", value: formatNumericValue(analysis.nofollowCount) },
          { label: "Missing anchor text", value: formatNumericValue(analysis.missingAnchorTextCount) },
          { label: "Invalid/skipped", value: formatNumericValue(analysis.invalid.length) },
        ]}
      />
      {uniqueInternal.length ? (
        <div className="mini-panel">
          <h3>Internal link map</h3>
          <ul className="plain-list">
            {uniqueInternal.slice(0, 20).map((entry) => (
              <li key={entry.url}>
                <code>{entry.url}</code> x {entry.count}
                {entry.anchors.length ? ` | Anchors: ${entry.anchors.join(", ")}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="supporting-text">No internal links detected yet.</p>
      )}
      {analysis.entries.some((entry) => entry.nofollow) ? (
        <div className="mini-panel">
          <h3>Nofollow links</h3>
          <ul className="plain-list">
            {analysis.entries
              .filter((entry) => entry.nofollow)
              .slice(0, 12)
              .map((entry, index) => (
                <li key={`${entry.resolvedUrl}-${index}`}>
                  <code>{entry.resolvedUrl}</code>
                  {entry.anchorText ? ` | Anchor: ${entry.anchorText}` : ""}
                </li>
              ))}
          </ul>
        </div>
      ) : null}
      {analysis.invalid.length ? (
        <div className="mini-panel">
          <h3>Invalid or skipped links</h3>
          <ul className="plain-list">
            {analysis.invalid.slice(0, 10).map((value, index) => (
              <li key={`${value}-${index}`}>
                <code>{value}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
