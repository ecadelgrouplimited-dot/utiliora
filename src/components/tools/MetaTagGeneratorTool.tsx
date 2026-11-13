"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  Tags,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  escapeHtml,
  getFileExtension,
  parseHtmlMetaSnapshot,
  readTextFileWithLimit,
} from "./shared";

export function MetaTagGeneratorTool() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [canonical, setCanonical] = useState("");
  const [author, setAuthor] = useState("");
  const [robotsIndex, setRobotsIndex] = useState(true);
  const [robotsFollow, setRobotsFollow] = useState(true);
  const [siteName, setSiteName] = useState("Utiliora");
  const [focusKeyword, setFocusKeyword] = useState("");
  const [languageTag, setLanguageTag] = useState("en");
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");
  const titleLength = title.length;
  const descriptionLength = description.length;
  const robotsValue = `${robotsIndex ? "index" : "noindex"}, ${robotsFollow ? "follow" : "nofollow"}`;
  const canonicalUrl = canonical.trim() || "https://example.com/page";
  const normalizedKeyword = focusKeyword.toLowerCase().trim();
  const keywordInTitle = normalizedKeyword ? title.toLowerCase().includes(normalizedKeyword) : false;
  const keywordInDescription = normalizedKeyword ? description.toLowerCase().includes(normalizedKeyword) : false;

  const recommendations: string[] = [];
  if (titleLength < 35) recommendations.push("Title is short; aim for 50-60 characters for richer SERP context.");
  if (titleLength > 60) recommendations.push("Title may truncate in search results; keep near 60 characters.");
  if (descriptionLength < 120) recommendations.push("Description is short; expand toward 140-160 characters.");
  if (descriptionLength > 160) recommendations.push("Description may truncate in search results.");
  if (!canonical.trim()) recommendations.push("Set a canonical URL to reduce duplicate-content ambiguity.");
  if (normalizedKeyword && !keywordInTitle) recommendations.push("Focus keyword is missing from the title.");
  if (normalizedKeyword && !keywordInDescription) recommendations.push("Focus keyword is missing from the description.");
  if (!recommendations.length) recommendations.push("Meta signals look healthy for publish.");

  const safeTitle = escapeHtml(title || "Page title");
  const safeDescription = escapeHtml(description || "Page description");
  const safeCanonical = escapeHtml(canonical);
  const safeAuthor = escapeHtml(author);
  const safeSiteName = escapeHtml(siteName);
  const safeLanguageTag = escapeHtml(languageTag || "en");

  const output = [
    `<meta charset="utf-8" />`,
    `<meta name="viewport" content="width=device-width, initial-scale=1" />`,
    `<!-- Add to your HTML tag: <html lang="${safeLanguageTag}"> -->`,
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDescription}" />`,
    `<meta name="robots" content="${robotsValue}" />`,
    safeAuthor ? `<meta name="author" content="${safeAuthor}" />` : "",
    `<meta property="og:site_name" content="${safeSiteName}" />`,
    safeCanonical ? `<link rel="canonical" href="${safeCanonical}" />` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const handleHtmlImport = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const raw = await readTextFileWithLimit(file);
      const snapshot = parseHtmlMetaSnapshot(raw);
      if (snapshot.title) setTitle(snapshot.title);
      if (snapshot.description) setDescription(snapshot.description);
      if (snapshot.canonical) setCanonical(snapshot.canonical);
      if (snapshot.author) setAuthor(snapshot.author);
      if (snapshot.siteName) setSiteName(snapshot.siteName);
      if (snapshot.robots) {
        const robotsLower = snapshot.robots.toLowerCase();
        setRobotsIndex(!robotsLower.includes("noindex"));
        setRobotsFollow(!robotsLower.includes("nofollow"));
      }
      setStatus(`Imported metadata from ${file.name}.`);
      trackEvent("tool_meta_tag_import", { extension: getFileExtension(file.name) || "unknown" });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not import HTML metadata.");
    }
  }, []);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Tags}
        title="Meta tag generator"
        subtitle="Build production-ready title/description tags with robots control and SERP preview."
      />
      <div className="field-grid">
        <label className="field">
          <span>Title ({titleLength}/60)</span>
          <input type="text" value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="field">
          <span>Description ({descriptionLength}/160)</span>
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} />
        </label>
        <label className="field">
          <span>Canonical URL</span>
          <input type="url" value={canonical} onChange={(event) => setCanonical(event.target.value)} />
        </label>
        <label className="field">
          <span>Author</span>
          <input type="text" value={author} onChange={(event) => setAuthor(event.target.value)} />
        </label>
        <label className="field">
          <span>Site name</span>
          <input type="text" value={siteName} onChange={(event) => setSiteName(event.target.value)} />
        </label>
        <label className="field">
          <span>Focus keyword (optional)</span>
          <input type="text" value={focusKeyword} onChange={(event) => setFocusKeyword(event.target.value)} />
        </label>
        <label className="field">
          <span>Language tag (for HTML lang)</span>
          <input type="text" value={languageTag} onChange={(event) => setLanguageTag(event.target.value)} placeholder="en" />
        </label>
      </div>
      <div className="button-row">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={robotsIndex}
            onChange={(event) => setRobotsIndex(event.target.checked)}
          />
          Allow indexing
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={robotsFollow}
            onChange={(event) => setRobotsFollow(event.target.checked)}
          />
          Allow following links
        </label>
      </div>
      <label className="field">
        <span>Import from HTML file</span>
        <input type="file" accept=".html,.htm" onChange={(event) => void handleHtmlImport(event.target.files?.[0] ?? null)} />
      </label>
      <div className="serp-preview">
        <small>Google preview</small>
        <h3>{title || "Page title preview"}</h3>
        <p className="serp-url">{canonicalUrl}</p>
        <p>{description || "Meta description preview appears here."}</p>
      </div>
      <ResultList
        rows={[
          { label: "Title length", value: `${titleLength}/60` },
          { label: "Description length", value: `${descriptionLength}/160` },
          { label: "Keyword in title", value: normalizedKeyword ? (keywordInTitle ? "Yes" : "No") : "-" },
          { label: "Keyword in description", value: normalizedKeyword ? (keywordInDescription ? "Yes" : "No") : "-" },
        ]}
      />
      <div className="mini-panel">
        <h3>Optimization suggestions</h3>
        <ul className="plain-list">
          {recommendations.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>
      <label className="field">
        <span>Generated tags</span>
        <textarea value={output} readOnly rows={6} />
      </label>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setCopyStatus(ok ? "Meta tags copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy tags
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("meta-tags.html", output, "text/html;charset=utf-8;")}
        >
          <Download size={15} />
          Download snippet
        </button>
        {copyStatus ? <span className="supporting-text">{copyStatus}</span> : null}
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
