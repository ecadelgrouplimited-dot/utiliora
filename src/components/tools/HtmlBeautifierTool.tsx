"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  FileText,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  beautifyHtml,
} from "@/lib/text-tools";
import {
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  mergeUploadedText,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

export function HtmlBeautifierTool() {
  const [input, setInput] = useState(
    "<!doctype html><html><head><title>Utiliora</title></head><body><main><h1>Simple tools. Instant results.</h1><p>Format this HTML for readability.</p></main></body></html>",
  );
  const [indentSize, setIndentSize] = useState(2);
  const [stripComments, setStripComments] = useState(false);
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("replace");
  const [output, setOutput] = useState(() => beautifyHtml(input, 2));
  const [status, setStatus] = useState("");

  const runBeautifier = () => {
    const source = stripComments ? input.replace(/<!--[\s\S]*?-->/g, "") : input;
    const formatted = beautifyHtml(source, indentSize);
    setOutput(formatted);
    setStatus(formatted ? "Formatted HTML ready." : "Enter HTML to beautify.");
    trackEvent("tool_html_beautifier_run", { indentSize, hasInput: Boolean(input.trim()), stripComments });
  };

  const lineCount = output ? output.split("\n").length : 0;

  const handleUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const normalized = normalizeUploadedText(raw);
        const next = mergeUploadedText(input, normalized, uploadMode);
        setInput(next);
        setStatus(`Loaded ${file.name}. Click Beautify HTML to format.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not load HTML file.");
      }
    },
    [input, uploadMode],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={FileText}
        title="HTML beautifier"
        subtitle="Format compressed or messy HTML into readable, indented markup."
      />
      <div className="field-grid">
        <label className="field">
          <span>Indent size</span>
          <input
            type="number"
            min={0}
            max={8}
            step={1}
            value={indentSize}
            onChange={(event) => setIndentSize(Math.max(0, Math.min(8, Number(event.target.value) || 2)))}
          />
        </label>
        <label className="field">
          <span>Upload behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="replace">Replace editor content</option>
            <option value="append">Append HTML</option>
          </select>
        </label>
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={stripComments}
          onChange={(event) => setStripComments(event.target.checked)}
        />
        Strip HTML comments before formatting
      </label>
      <label className="field">
        <span>Input HTML</span>
        <textarea value={input} onChange={(event) => setInput(event.target.value)} rows={8} />
      </label>
      <label className="field">
        <span>Upload HTML file</span>
        <input type="file" accept=".html,.htm,.xml,.txt" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
      </label>
      <div className="button-row">
        <button className="action-button" type="button" onClick={runBeautifier}>
          Beautify HTML
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setStatus(ok ? "Beautified HTML copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy output
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("formatted.html", output, "text/html;charset=utf-8;")}
        >
          <Download size={15} />
          Download HTML
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Input size", value: `${input.length} chars` },
          { label: "Output size", value: `${output.length} chars` },
          { label: "Output lines", value: lineCount.toString() },
        ]}
      />
      <label className="field">
        <span>Beautified output</span>
        <textarea value={output} readOnly rows={12} />
      </label>
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
