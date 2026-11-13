"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  Code2,
  Copy,
  Download,
} from "lucide-react";
import {
  minifyCss,
  minifyJs,
} from "@/lib/text-tools";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  formatBytes,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

export function MinifierTool({ mode }: { mode: "css" | "js" }) {
  const [input, setInput] = useState(
    mode === "css" ? "body { color: #111; }" : "function hello() { console.log('hi'); }",
  );
  const [output, setOutput] = useState(() => (mode === "css" ? minifyCss(input) : minifyJs(input)));
  const [autoMinify, setAutoMinify] = useState(true);
  const [copyStatus, setCopyStatus] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!autoMinify) return;
    setOutput(mode === "css" ? minifyCss(input) : minifyJs(input));
  }, [autoMinify, input, mode]);

  const minify = () => {
    const result = mode === "css" ? minifyCss(input) : minifyJs(input);
    setOutput(result);
  };
  const before = input.length;
  const after = output.length;
  const savings = before > 0 ? (((before - after) / before) * 100).toFixed(1) : "0";
  const gzipEstimateBytes = Math.max(0, Math.round(after * 0.33));

  const handleUpload = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const raw = await readTextFileWithLimit(file);
      setInput(normalizeUploadedText(raw));
      setStatus(`Loaded ${file.name}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to read code file.");
    }
  }, []);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Code2}
        title={`${mode.toUpperCase()} minifier`}
        subtitle="Reduce payload size and estimate compression impact before deployment."
      />
      <label className="field">
        <span>Input {mode.toUpperCase()}</span>
        <textarea value={input} onChange={(event) => setInput(event.target.value)} rows={8} />
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={autoMinify}
          onChange={(event) => setAutoMinify(event.target.checked)}
        />
        Auto minify while typing
      </label>
      <label className="field">
        <span>Upload {mode.toUpperCase()} file</span>
        <input type="file" accept={mode === "css" ? ".css,.txt" : ".js,.mjs,.cjs,.txt"} onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
      </label>
      <div className="button-row">
        <button className="action-button" type="button" onClick={minify}>
          Minify now
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setCopyStatus(ok ? "Minified code copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy output
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            downloadTextFile(
              mode === "css" ? "styles.min.css" : "script.min.js",
              output,
              "text/plain;charset=utf-8;",
            )
          }
        >
          <Download size={15} />
          Download output
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Original size", value: `${before} chars` },
          { label: "Minified size", value: `${after} chars` },
          { label: "Reduction", value: `${savings}%` },
          { label: "Estimated gzip size", value: `${formatBytes(gzipEstimateBytes)}` },
        ]}
      />
      <label className="field">
        <span>Output</span>
        <textarea value={output} readOnly rows={6} />
      </label>
      {copyStatus ? <p className="supporting-text">{copyStatus}</p> : null}
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
