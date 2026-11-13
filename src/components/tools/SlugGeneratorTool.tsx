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
  slugify,
} from "@/lib/text-tools";
import {
  TextUploadMergeMode,
  ToolHeading,
  copyTextToClipboard,
  downloadCsv,
  extractPlainTextFromHtml,
  formatNumericValue,
  getFileExtension,
  mergeUploadedText,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

export function SlugGeneratorTool() {
  const [text, setText] = useState("");
  const [separator, setSeparator] = useState<"-" | "_">("-");
  const [lowercase, setLowercase] = useState(true);
  const [removeStopWords, setRemoveStopWords] = useState(false);
  const [enforceUnique, setEnforceUnique] = useState(true);
  const [maxLength, setMaxLength] = useState(80);
  const [domain, setDomain] = useState("https://utiliora.com");
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("replace");
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const generated = useMemo(() => {
    const duplicateCounter = new Map<string, number>();
    return lines.map((line) => {
      const base = slugify(line, {
        separator,
        lowercase,
        maxLength,
        removeStopWords,
      });
      if (!enforceUnique || !base) {
        return base;
      }
      const currentCount = duplicateCounter.get(base) ?? 0;
      duplicateCounter.set(base, currentCount + 1);
      if (currentCount === 0) {
        return base;
      }
      return `${base}${separator}${currentCount + 1}`;
    });
  }, [enforceUnique, lines, lowercase, maxLength, removeStopWords, separator]);
  const output = generated[0] ?? "";
  const normalizedDomain = domain.replace(/\/+$/, "");
  const fullUrl = output ? `${normalizedDomain}/${output}` : normalizedDomain;

  const handleUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const extension = getFileExtension(file.name);
        const imported =
          extension === "html" || extension === "htm"
            ? extractPlainTextFromHtml(raw)
            : normalizeUploadedText(raw);
        const next = mergeUploadedText(text, imported, uploadMode);
        setText(next);
        setStatus(`Imported ${file.name} with ${formatNumericValue(next.split(/\r?\n/).filter(Boolean).length)} lines.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Unable to import titles.");
      }
    },
    [text, uploadMode],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Link2}
        title="Slug generator"
        subtitle="Generate clean URL slugs with separator, casing, and length controls."
      />
      <div className="field-grid">
        <label className="field">
          <span>Separator</span>
          <select value={separator} onChange={(event) => setSeparator(event.target.value as "-" | "_")}>
            <option value="-">Hyphen (-)</option>
            <option value="_">Underscore (_)</option>
          </select>
        </label>
        <label className="field">
          <span>Max length</span>
          <input
            type="number"
            min={20}
            max={200}
            value={maxLength}
            onChange={(event) => setMaxLength(Math.max(20, Math.min(200, Number(event.target.value) || 80)))}
          />
        </label>
        <label className="field">
          <span>Preview domain</span>
          <input type="url" value={domain} onChange={(event) => setDomain(event.target.value)} />
        </label>
      </div>
      <div className="button-row">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={lowercase}
            onChange={(event) => setLowercase(event.target.checked)}
          />
          Force lowercase
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={removeStopWords}
            onChange={(event) => setRemoveStopWords(event.target.checked)}
          />
          Remove stop words
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={enforceUnique}
            onChange={(event) => setEnforceUnique(event.target.checked)}
          />
          Force unique slugs in bulk mode
        </label>
      </div>
      <label className="field">
        <span>Source title(s) - one per line for bulk generation</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={6} />
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Upload titles file</span>
          <input type="file" accept=".txt,.csv,.md,.html,.htm" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
        </label>
        <label className="field">
          <span>Upload behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="replace">Replace titles</option>
            <option value="append">Append titles</option>
          </select>
        </label>
      </div>
      <div className="result-row">
        <span>Slug</span>
        <strong>{output || "Add title text to generate slug"}</strong>
      </div>
      <div className="result-row">
        <span>URL preview</span>
        <strong>{fullUrl}</strong>
      </div>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setCopyStatus(ok ? "Slug copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy slug
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(fullUrl);
            setCopyStatus(ok ? "URL copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy full URL
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(generated.join("\n"));
            setCopyStatus(ok ? "Bulk slugs copied." : "Nothing to copy.");
          }}
          disabled={!generated.length}
        >
          <Copy size={15} />
          Copy all slugs
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            downloadCsv(
              "slug-output.csv",
              ["Input title", "Slug", "Preview URL"],
              lines.map((line, index) => {
                const slug = generated[index] ?? "";
                return [line, slug, slug ? `${normalizedDomain}/${slug}` : normalizedDomain];
              }),
            )
          }
          disabled={!generated.length}
        >
          <Download size={15} />
          Download CSV
        </button>
        {copyStatus ? <span className="supporting-text">{copyStatus}</span> : null}
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      {generated.length > 1 ? (
        <div className="mini-panel">
          <h3>Bulk output</h3>
          <ul className="plain-list">
            {generated.map((slug, index) => (
              <li key={`${slug}-${index}`}>
                <code>{slug}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
