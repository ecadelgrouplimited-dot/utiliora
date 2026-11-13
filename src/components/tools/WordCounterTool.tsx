"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  Trash2,
  Type,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  countCharacters,
  countWords,
  keywordDensity,
} from "@/lib/text-tools";
import {
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  copyTextToClipboard,
  downloadCsv,
  escapeRegExp,
  estimateSyllables,
  extractPlainTextFromHtml,
  getFileExtension,
  mergeUploadedText,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

export function WordCounterTool() {
  const [text, setText] = useState("");
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("replace");
  const [targetWords, setTargetWords] = useState(1000);
  const [focusKeyword, setFocusKeyword] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");
  const words = countWords(text);
  const characters = text.length;
  const charactersNoSpaces = countCharacters(text, false);
  const sentences = text.split(/[.!?]+/).filter((segment) => segment.trim()).length;
  const paragraphs = text.split(/\n\s*\n/).filter((segment) => segment.trim()).length;
  const lines = text.split("\n").filter((line) => line.trim()).length;
  const readingTime = Math.max(1, Math.ceil(words / 200));
  const speakingTime = Math.max(1, Math.ceil(words / 130));
  const avgWordLength = words > 0 ? (charactersNoSpaces / words).toFixed(1) : "0";
  const tokenWords = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const totalSyllables = tokenWords.reduce((sum, word) => sum + estimateSyllables(word), 0);
  const readabilityScore =
    words > 0 && sentences > 0 ? 206.835 - 1.015 * (words / sentences) - 84.6 * (totalSyllables / words) : null;
  const targetProgress = targetWords > 0 ? Math.round((words / targetWords) * 100) : 0;
  const normalizedFocusKeyword = focusKeyword.trim().toLowerCase();
  const focusRegex = normalizedFocusKeyword
    ? new RegExp(`\\b${escapeRegExp(normalizedFocusKeyword).replace(/\s+/g, "\\s+")}\\b`, "g")
    : null;
  const focusOccurrences = focusRegex ? text.toLowerCase().match(focusRegex)?.length ?? 0 : 0;
  const topTerms = keywordDensity(text, 8, {
    nGram: 1,
    excludeStopWords: true,
    minLength: 3,
  });

  const handleUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const extension = getFileExtension(file.name);
        const normalized = normalizeUploadedText(raw);
        const imported = extension === "html" || extension === "htm" ? extractPlainTextFromHtml(normalized) : normalized;
        setText((current) => mergeUploadedText(current, imported, uploadMode));
        setStatus(`Loaded text from ${file.name}.`);
        trackEvent("tool_word_counter_upload", { extension: extension || "unknown", mode: uploadMode });
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not read uploaded text file.");
      }
    },
    [uploadMode],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Type}
        title="Word analysis"
        subtitle="Detailed writing stats for SEO pages, posts, and product copy."
      />
      <label className="field">
        <span>Paste your text</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={10} />
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Target word count</span>
          <input
            type="number"
            min={50}
            max={50000}
            value={targetWords}
            onChange={(event) => setTargetWords(Number.parseInt(event.target.value, 10) || 0)}
          />
        </label>
        <label className="field">
          <span>Focus keyword (optional)</span>
          <input type="text" value={focusKeyword} onChange={(event) => setFocusKeyword(event.target.value)} />
        </label>
        <label className="field">
          <span>Upload behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="replace">Replace text</option>
            <option value="append">Append to text</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span>Upload text/HTML file</span>
        <input
          type="file"
          accept=".txt,.md,.markdown,.csv,.html,.htm"
          onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)}
        />
      </label>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setText("");
            setCopyStatus("");
            setStatus("");
          }}
        >
          <Trash2 size={15} />
          Clear
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(text);
            setCopyStatus(ok ? "Text copied." : "Copy failed.");
          }}
        >
          <Copy size={15} />
          Copy text
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            const rows: Array<[string, string]> = [
              ["Words", words.toString()],
              ["Characters", characters.toString()],
              ["Characters (no spaces)", charactersNoSpaces.toString()],
              ["Sentences", sentences.toString()],
              ["Paragraphs", paragraphs.toString()],
              ["Lines", lines.toString()],
              ["Estimated reading time", `${readingTime} min`],
              ["Estimated speaking time", `${speakingTime} min`],
              ["Average word length", avgWordLength],
              ["Target word count", targetWords.toString()],
              ["Target progress", `${targetProgress}%`],
            ];
            if (readabilityScore !== null) {
              rows.push(["Reading ease", readabilityScore.toFixed(1)]);
            }
            if (normalizedFocusKeyword) {
              rows.push(["Focus keyword", normalizedFocusKeyword], ["Focus keyword count", focusOccurrences.toString()]);
            }
            downloadCsv("word-analysis.csv", ["Metric", "Value"], rows);
            trackEvent("tool_word_counter_export", { words, hasFocusKeyword: Boolean(normalizedFocusKeyword) });
          }}
        >
          <Download size={15} />
          Export summary
        </button>
        {copyStatus ? <span className="supporting-text">{copyStatus}</span> : null}
      </div>
      <ResultList
        rows={[
          { label: "Words", value: words.toString() },
          { label: "Characters", value: characters.toString() },
          { label: "Characters (no spaces)", value: charactersNoSpaces.toString() },
          { label: "Sentences", value: sentences.toString() },
          { label: "Paragraphs", value: paragraphs.toString() },
          { label: "Lines", value: lines.toString() },
          { label: "Estimated reading time", value: `${readingTime} min` },
          { label: "Estimated speaking time", value: `${speakingTime} min` },
          { label: "Average word length", value: `${avgWordLength} chars` },
          { label: "Target progress", value: targetWords > 0 ? `${targetProgress}% of ${targetWords}` : "Set target" },
          { label: "Reading ease", value: readabilityScore !== null ? readabilityScore.toFixed(1) : "N/A" },
          { label: "Focus keyword count", value: normalizedFocusKeyword ? focusOccurrences.toString() : "Not set" },
        ]}
      />
      {topTerms.length > 0 ? (
        <div className="mini-panel">
          <h3>Top keywords (stop words removed)</h3>
          <div className="chip-list">
            {topTerms.map((row) => (
              <span key={row.keyword} className="chip">
                {row.keyword} ({row.count})
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
