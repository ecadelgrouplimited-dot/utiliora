"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  Share2,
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
  formatNumericValue,
  getFileExtension,
  parseHtmlMetaSnapshot,
  readTextFileWithLimit,
} from "./shared";

export function OpenGraphGeneratorTool() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [image, setImage] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [siteName, setSiteName] = useState("Utiliora");
  const [ogType, setOgType] = useState("website");
  const [ogLocale, setOgLocale] = useState("en_US");
  const [twitterCard, setTwitterCard] = useState("summary_large_image");
  const [twitterHandle, setTwitterHandle] = useState("@utiliora");
  const [twitterCreator, setTwitterCreator] = useState("@utiliora");
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");
  const previewTitle = title || "Social preview title";
  const previewDescription = description || "Social preview description will appear here.";
  const previewUrl = url || "https://example.com";
  const completionScore = [
    Boolean(title.trim()),
    Boolean(description.trim()),
    Boolean(url.trim()),
    Boolean(image.trim()),
    Boolean(siteName.trim()),
  ].filter(Boolean).length;
  const safeTitle = escapeHtml(previewTitle);
  const safeDescription = escapeHtml(previewDescription);
  const safeUrl = escapeHtml(previewUrl);
  const safeImage = escapeHtml(image.trim());
  const safeImageAlt = escapeHtml(imageAlt.trim());
  const safeSiteName = escapeHtml(siteName.trim() || "Utiliora");
  const safeTwitterHandle = escapeHtml(twitterHandle.trim());
  const safeTwitterCreator = escapeHtml(twitterCreator.trim());
  const safeLocale = escapeHtml(ogLocale.trim() || "en_US");

  const output = [
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDescription}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:site_name" content="${safeSiteName}" />`,
    `<meta property="og:locale" content="${safeLocale}" />`,
    safeImage ? `<meta property="og:image" content="${safeImage}" />` : "",
    safeImageAlt ? `<meta property="og:image:alt" content="${safeImageAlt}" />` : "",
    `<meta name="twitter:card" content="${twitterCard}" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDescription}" />`,
    safeTwitterHandle ? `<meta name="twitter:site" content="${safeTwitterHandle}" />` : "",
    safeTwitterCreator ? `<meta name="twitter:creator" content="${safeTwitterCreator}" />` : "",
    safeImage ? `<meta name="twitter:image" content="${safeImage}" />` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const handleHtmlImport = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const raw = await readTextFileWithLimit(file);
      const snapshot = parseHtmlMetaSnapshot(raw);
      setTitle(snapshot.ogTitle || snapshot.title);
      setDescription(snapshot.ogDescription || snapshot.description);
      setUrl(snapshot.ogUrl || snapshot.canonical);
      setImage(snapshot.ogImage);
      setImageAlt(snapshot.ogImageAlt);
      setSiteName(snapshot.siteName || "Utiliora");
      setOgType(snapshot.ogType || "website");
      setOgLocale(snapshot.ogLocale || "en_US");
      setTwitterCard(snapshot.twitterCard || "summary_large_image");
      setTwitterHandle(snapshot.twitterSite || "@utiliora");
      setTwitterCreator(snapshot.twitterCreator || snapshot.twitterSite || "@utiliora");
      setStatus(`Imported Open Graph data from ${file.name}.`);
      trackEvent("tool_open_graph_import", { extension: getFileExtension(file.name) || "unknown" });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not import Open Graph metadata.");
    }
  }, []);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Share2}
        title="Open Graph + Twitter generator"
        subtitle="Generate complete social card metadata with a live preview panel."
      />
      <div className="field-grid">
        <label className="field">
          <span>Title</span>
          <input type="text" value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} />
        </label>
        <label className="field">
          <span>Page URL</span>
          <input type="url" value={url} onChange={(event) => setUrl(event.target.value)} />
        </label>
        <label className="field">
          <span>Image URL</span>
          <input type="url" value={image} onChange={(event) => setImage(event.target.value)} />
        </label>
        <label className="field">
          <span>Image alt text</span>
          <input type="text" value={imageAlt} onChange={(event) => setImageAlt(event.target.value)} />
        </label>
        <label className="field">
          <span>Site name</span>
          <input type="text" value={siteName} onChange={(event) => setSiteName(event.target.value)} />
        </label>
        <label className="field">
          <span>Open Graph type</span>
          <select value={ogType} onChange={(event) => setOgType(event.target.value)}>
            <option value="website">website</option>
            <option value="article">article</option>
            <option value="product">product</option>
          </select>
        </label>
        <label className="field">
          <span>Locale</span>
          <input type="text" value={ogLocale} onChange={(event) => setOgLocale(event.target.value)} placeholder="en_US" />
        </label>
        <label className="field">
          <span>Twitter card</span>
          <select value={twitterCard} onChange={(event) => setTwitterCard(event.target.value)}>
            <option value="summary_large_image">summary_large_image</option>
            <option value="summary">summary</option>
          </select>
        </label>
        <label className="field">
          <span>Twitter site handle</span>
          <input type="text" value={twitterHandle} onChange={(event) => setTwitterHandle(event.target.value)} />
        </label>
        <label className="field">
          <span>Twitter creator handle</span>
          <input type="text" value={twitterCreator} onChange={(event) => setTwitterCreator(event.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Import existing HTML metadata</span>
        <input type="file" accept=".html,.htm" onChange={(event) => void handleHtmlImport(event.target.files?.[0] ?? null)} />
      </label>
      <div className="social-preview-card">
        <div className="social-preview-media">
          {image ? (
            <span className="supporting-text">Image URL configured</span>
          ) : (
            <span className="supporting-text">No image URL set</span>
          )}
        </div>
        <div className="social-preview-body">
          <small>{previewUrl}</small>
          <h3>{previewTitle}</h3>
          <p>{previewDescription}</p>
        </div>
      </div>
      <ResultList
        rows={[
          { label: "Field completion", value: `${completionScore}/5 core fields` },
          { label: "Title length", value: formatNumericValue(previewTitle.length) },
          { label: "Description length", value: formatNumericValue(previewDescription.length) },
          { label: "Has image alt", value: imageAlt.trim() ? "Yes" : "No" },
        ]}
      />
      <label className="field">
        <span>Generated OG tags</span>
        <textarea value={output} readOnly rows={11} />
      </label>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setCopyStatus(ok ? "Tags copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy social tags
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("open-graph-tags.html", output, "text/html;charset=utf-8;")}
        >
          <Download size={15} />
          Download tags
        </button>
        {copyStatus ? <span className="supporting-text">{copyStatus}</span> : null}
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
