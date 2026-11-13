"use client";

import {
  useMemo,
  useState,
} from "react";
import {
  Copy,
  Link2,
  RefreshCw,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  formatNumericValue,
} from "./shared";

function extractQueryParams(value: string): Array<{ key: string; value: string }> {
  const trimmed = value.trim();
  if (!trimmed) return [];

  try {
    const params = new URL(trimmed).searchParams;
    return [...params.entries()].map(([key, paramValue]) => ({ key, value: paramValue }));
  } catch {
    try {
      const normalized = trimmed.startsWith("?") ? trimmed.slice(1) : trimmed;
      if (!normalized.includes("=")) return [];
      const params = new URLSearchParams(normalized);
      return [...params.entries()].map(([key, paramValue]) => ({ key, value: paramValue }));
    } catch {
      return [];
    }
  }
}

export function UrlEncoderDecoderTool() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [mode, setMode] = useState<"component" | "uri">("component");
  const [decodePlusAsSpace, setDecodePlusAsSpace] = useState(true);
  const [status, setStatus] = useState("");
  const queryRows = useMemo(() => extractQueryParams(output), [output]);

  const encode = () => {
    const next = mode === "uri" ? encodeURI(input) : encodeURIComponent(input);
    setOutput(next);
    setStatus("Encoded successfully.");
    trackEvent("tool_url_transform", { action: "encode", mode });
  };

  const decode = () => {
    const source = decodePlusAsSpace ? input.replace(/\+/g, "%20") : input;
    try {
      const next = mode === "uri" ? decodeURI(source) : decodeURIComponent(source);
      setOutput(next);
      setStatus("Decoded successfully.");
      trackEvent("tool_url_transform", { action: "decode", mode });
    } catch {
      setStatus("Unable to decode input. Verify escaped characters.");
    }
  };

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Link2}
        title="URL encode/decode"
        subtitle="Encode URL components safely, decode quickly, and inspect parsed query parameters."
      />
      <div className="field-grid">
        <label className="field">
          <span>Mode</span>
          <select value={mode} onChange={(event) => setMode(event.target.value as "component" | "uri")}>
            <option value="component">URL component (encodeURIComponent)</option>
            <option value="uri">Full URI (encodeURI)</option>
          </select>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={decodePlusAsSpace}
            onChange={(event) => setDecodePlusAsSpace(event.target.checked)}
          />
          Treat + as spaces on decode
        </label>
      </div>
      <label className="field">
        <span>Input</span>
        <textarea value={input} onChange={(event) => setInput(event.target.value)} rows={5} />
      </label>
      <div className="button-row">
        <button className="action-button" type="button" onClick={encode}>
          Encode
        </button>
        <button className="action-button secondary" type="button" onClick={decode}>
          Decode
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setInput(output);
            setOutput(input);
            setStatus("Swapped input and output.");
          }}
        >
          <RefreshCw size={15} />
          Swap
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setStatus(ok ? "Output copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy output
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <label className="field">
        <span>Output</span>
        <textarea value={output} readOnly rows={5} />
      </label>
      <ResultList
        rows={[
          { label: "Input length", value: formatNumericValue(input.length) },
          { label: "Output length", value: formatNumericValue(output.length) },
          { label: "Query parameters found", value: formatNumericValue(queryRows.length) },
        ]}
      />
      {queryRows.length > 0 ? (
        <div className="mini-panel">
          <h3>Parsed query parameters</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                {queryRows.map((row, index) => (
                  <tr key={`${row.key}-${index}`}>
                    <td>{row.key}</td>
                    <td>{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
