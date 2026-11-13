"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  Search,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  countWords,
  keywordDensity,
} from "@/lib/text-tools";
import {
  ResultList,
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

function analyzeTerms(text: string, nGram: 1 | 2 | 3): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0);

  if (nGram === 1) {
    return words.filter((word) => word.length > 2);
  }

  const terms: string[] = [];
  for (let index = 0; index <= words.length - nGram; index += 1) {
    terms.push(words.slice(index, index + nGram).join(" "));
  }
  return terms;
}

export function KeywordDensityTool() {
  const [text, setText] = useState("");
  const [nGram, setNGram] = useState<1 | 2 | 3>(1);
  const [excludeStopWords, setExcludeStopWords] = useState(true);
  const [topN, setTopN] = useState(12);
  const [targetKeyword, setTargetKeyword] = useState("");
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("replace");
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");
  const rows = keywordDensity(text, topN, {
    nGram,
    excludeStopWords,
    minLength: nGram === 1 ? 3 : 1,
  });
  const analyzedTerms = analyzeTerms(text, nGram);
  const totalTerms = analyzedTerms.length;
  const uniqueTerms = new Set(analyzedTerms).size;
  const lexicalDiversity = totalTerms > 0 ? ((uniqueTerms / totalTerms) * 100).toFixed(1) : "0";
  const normalizedTarget = targetKeyword
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const targetCount = normalizedTarget ? analyzedTerms.filter((term) => term === normalizedTarget).length : 0;
  const targetDensity = totalTerms > 0 ? `${((targetCount / totalTerms) * 100).toFixed(2)}%` : "0.00%";
  const csvOutput = rows.map((row) => `${row.keyword},${row.count},${row.density}`).join("\n");

  const handleUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const extension = getFileExtension(file.name);
        const imported =
          extension === "html" || extension === "htm"
            ? extractPlainTextFromHtml(raw)
            : normalizeUploadedText(raw).trim();
        const next = mergeUploadedText(text, imported, uploadMode);
        setText(next);
        setStatus(
          `Imported ${file.name} (${formatNumericValue(countWords(imported))} words) using ${uploadMode} mode.`,
        );
        trackEvent("tool_keyword_density_upload", {
          extension: extension || "unknown",
          words: countWords(imported),
          mergeMode: uploadMode,
        });
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not read uploaded file.");
      }
    },
    [text, uploadMode],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Search}
        title="Keyword density checker"
        subtitle="Analyze term frequency, lexical diversity, and exact target-keyword share."
      />
      <div className="field-grid">
        <label className="field">
          <span>Term size</span>
          <select value={nGram} onChange={(event) => setNGram(Number(event.target.value) as 1 | 2 | 3)}>
            <option value={1}>Single word</option>
            <option value={2}>2-word phrase</option>
            <option value={3}>3-word phrase</option>
          </select>
        </label>
        <label className="field">
          <span>Top rows</span>
          <input
            type="number"
            min={5}
            max={30}
            value={topN}
            onChange={(event) => setTopN(Math.max(5, Math.min(30, Number(event.target.value) || 5)))}
          />
        </label>
        <label className="field">
          <span>Target keyword/phrase</span>
          <input
            type="text"
            value={targetKeyword}
            onChange={(event) => setTargetKeyword(event.target.value)}
            placeholder={nGram === 1 ? "example: seo" : "example: seo tools"}
          />
        </label>
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={excludeStopWords}
          onChange={(event) => setExcludeStopWords(event.target.checked)}
        />
        Exclude common stop words
      </label>
      <label className="field">
        <span>Content input</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={10} />
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Upload content file (.txt, .md, .html)</span>
          <input type="file" accept=".txt,.md,.markdown,.html,.htm,.csv" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
        </label>
        <label className="field">
          <span>Upload behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="replace">Replace editor content</option>
            <option value="append">Append to existing content</option>
          </select>
        </label>
      </div>
      <ResultList
        rows={[
          { label: "Terms analyzed", value: totalTerms.toString() },
          { label: "Unique terms", value: uniqueTerms.toString() },
          { label: "Lexical diversity", value: `${lexicalDiversity}%` },
          { label: "Target occurrences", value: targetCount.toString() },
          { label: "Target density", value: targetDensity },
        ]}
      />
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(csvOutput);
            setCopyStatus(ok ? "CSV copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy CSV
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            downloadCsv(
              "keyword-density.csv",
              ["Keyword", "Count", "Density"],
              rows.map((row) => [row.keyword, row.count.toString(), row.density]),
            )
          }
          disabled={!rows.length}
        >
          <Download size={15} />
          Download CSV
        </button>
        {copyStatus ? <span className="supporting-text">{copyStatus}</span> : null}
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      {rows.length ? (
        <table className="table">
          <thead>
            <tr>
              <th>Keyword</th>
              <th>Count</th>
              <th>Density</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.keyword}>
                <td>{row.keyword}</td>
                <td>{row.count}</td>
                <td>{row.density}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="supporting-text">Add content to see frequency analysis.</p>
      )}
    </section>
  );
}
