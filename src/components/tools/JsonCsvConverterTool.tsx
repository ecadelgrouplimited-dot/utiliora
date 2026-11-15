"use client";

import { useCallback, useMemo, useState } from "react";
import { ArrowLeftRight, Copy, Download, FileSpreadsheet, Trash2 } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

const SAMPLE_JSON = JSON.stringify(
  [
    { id: 1, name: "Ada Lovelace", role: "Engineer", location: { city: "London", country: "UK" }, active: true },
    { id: 2, name: "Grace Hopper", role: "Architect", location: { city: "New York", country: "US" }, active: true },
    { id: 3, name: "Alan Turing", role: "Researcher", location: { city: "Manchester", country: "UK" }, active: false },
  ],
  null,
  2,
);

function flattenRecord(obj: Record<string, unknown>, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      flattenRecord(value as Record<string, unknown>, path, out);
    } else if (Array.isArray(value)) {
      out[path] = JSON.stringify(value);
    } else if (value === null || value === undefined) {
      out[path] = "";
    } else {
      out[path] = String(value);
    }
  }
  return out;
}

function escapeCsvCell(value: string, delimiter: string): string {
  if (value.includes('"') || value.includes("\n") || value.includes("\r") || value.includes(delimiter)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function parseCsvRows(raw: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i += 1;
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function coercePrimitive(val: string): unknown {
  const trimmed = val.trim();
  if (trimmed === "") return "";
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isSafeInteger(num) || !trimmed.startsWith("0")) return num;
  }
  return val;
}

export function JsonCsvConverterTool() {
  const [mode, setMode] = useState<"json-to-csv" | "csv-to-json">("json-to-csv");
  const [input, setInput] = useState(SAMPLE_JSON);
  const [delimiter, setDelimiter] = useState(",");
  const [flattenNested, setFlattenNested] = useState(true);
  const [parseTypes, setParseTypes] = useState(true);
  const [status, setStatus] = useState("");

  const conversion = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      return {
        ok: true as const,
        output: "",
        headers: [] as string[],
        previewRows: [] as string[][],
        rowCount: 0,
        error: null as string | null,
      };
    }

    if (mode === "json-to-csv") {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        const recordsRaw = Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === "object"
            ? [parsed]
            : null;

        if (!recordsRaw || !recordsRaw.length) {
          return {
            ok: false as const,
            output: "",
            headers: [] as string[],
            previewRows: [] as string[][],
            rowCount: 0,
            error: "Input JSON must be a non-empty array of objects or a single object.",
          };
        }

        const flatRows = recordsRaw.map((item) => {
          if (item && typeof item === "object" && !Array.isArray(item)) {
            if (flattenNested) {
              return flattenRecord(item as Record<string, unknown>);
            }
            const simple: Record<string, string> = {};
            for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
              simple[k] = v !== null && typeof v === "object" ? JSON.stringify(v) : String(v ?? "");
            }
            return simple;
          }
          return { value: String(item ?? "") };
        });

        const headerSet = new Set<string>();
        flatRows.forEach((row) => Object.keys(row).forEach((k) => headerSet.add(k)));
        const headers = Array.from(headerSet);

        const csvLines = [
          headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter),
          ...flatRows.map((row) =>
            headers.map((h) => escapeCsvCell(row[h] ?? "", delimiter)).join(delimiter),
          ),
        ];

        const previewRows = flatRows.slice(0, 10).map((row) => headers.map((h) => row[h] ?? ""));

        return {
          ok: true as const,
          output: csvLines.join("\n"),
          headers,
          previewRows,
          rowCount: flatRows.length,
          error: null as string | null,
        };
      } catch (error) {
        return {
          ok: false as const,
          output: "",
          headers: [] as string[],
          previewRows: [] as string[][],
          rowCount: 0,
          error: error instanceof Error ? error.message : "Invalid JSON input.",
        };
      }
    } else {
      try {
        const rows = parseCsvRows(trimmed, delimiter);
        if (rows.length < 2) {
          return {
            ok: false as const,
            output: "",
            headers: rows[0] ?? [],
            previewRows: [] as string[][],
            rowCount: 0,
            error: "Enter a header row and at least one data row to convert CSV to JSON.",
          };
        }

        const headers = rows[0].map((h, idx) => h.trim() || `column_${idx + 1}`);
        const dataRows = rows.slice(1);
        const jsonObjects = dataRows.map((row) => {
          const obj: Record<string, unknown> = {};
          headers.forEach((header, idx) => {
            const rawVal = row[idx] ?? "";
            obj[header] = parseTypes ? coercePrimitive(rawVal) : rawVal;
          });
          return obj;
        });

        return {
          ok: true as const,
          output: JSON.stringify(jsonObjects, null, 2),
          headers,
          previewRows: dataRows.slice(0, 10).map((r) => headers.map((_, idx) => r[idx] ?? "")),
          rowCount: dataRows.length,
          error: null as string | null,
        };
      } catch (error) {
        return {
          ok: false as const,
          output: "",
          headers: [] as string[],
          previewRows: [] as string[][],
          rowCount: 0,
          error: error instanceof Error ? error.message : "Could not parse CSV.",
        };
      }
    }
  }, [delimiter, flattenNested, input, mode, parseTypes]);

  const handleUpload = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const text = await readTextFileWithLimit(file);
      setInput(normalizeUploadedText(text));
      if (file.name.toLowerCase().endsWith(".csv") || file.name.toLowerCase().endsWith(".tsv")) {
        setMode("csv-to-json");
        if (file.name.toLowerCase().endsWith(".tsv")) setDelimiter("\t");
      } else if (file.name.toLowerCase().endsWith(".json")) {
        setMode("json-to-csv");
      }
      setStatus(`Loaded ${file.name}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not read file.");
    }
  }, []);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={FileSpreadsheet}
        title="JSON ↔ CSV Converter"
        subtitle="Convert JSON arrays into spreadsheet-ready CSV or transform CSV tables into clean JSON with nested flattening and live preview."
      />

      <div className="field-grid">
        <label className="field">
          <span>Conversion direction</span>
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as "json-to-csv" | "csv-to-json")}
          >
            <option value="json-to-csv">JSON → CSV</option>
            <option value="csv-to-json">CSV → JSON</option>
          </select>
        </label>
        <label className="field">
          <span>CSV Delimiter</span>
          <select value={delimiter} onChange={(event) => setDelimiter(event.target.value)}>
            <option value=",">Comma (,)</option>
            <option value=";">Semicolon (;)</option>
            <option value="\t">Tab (TSV)</option>
            <option value="|">Pipe (|)</option>
          </select>
        </label>
        {mode === "json-to-csv" ? (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={flattenNested}
              onChange={(event) => setFlattenNested(event.target.checked)}
            />
            Flatten nested objects (e.g. location.city)
          </label>
        ) : (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={parseTypes}
              onChange={(event) => setParseTypes(event.target.checked)}
            />
            Auto-detect numbers &amp; booleans
          </label>
        )}
      </div>

      <label className="field">
        <span>{mode === "json-to-csv" ? "Input JSON" : "Input CSV"}</span>
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          rows={9}
          placeholder={mode === "json-to-csv" ? '[{"name": "Alice", "score": 95}]' : "name,score\nAlice,95"}
        />
      </label>

      <div className="button-row">
        <button
          className="action-button"
          type="button"
          onClick={() => {
            if (!conversion.ok || !conversion.output) return;
            setInput(conversion.output);
            setMode((current) => (current === "json-to-csv" ? "csv-to-json" : "json-to-csv"));
            setStatus("Swapped direction and loaded converted output as new input.");
            trackEvent("tool_json_csv_swap", { mode });
          }}
        >
          <ArrowLeftRight size={15} />
          Swap direction with output
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(conversion.output);
            setStatus(ok ? "Converted output copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy output
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            if (!conversion.output) return;
            const ext = mode === "json-to-csv" ? "csv" : "json";
            const mime = mode === "json-to-csv" ? "text/csv;charset=utf-8;" : "application/json;charset=utf-8;";
            downloadTextFile(`converted.${ext}`, conversion.output, mime);
          }}
        >
          <Download size={15} />
          Download .{mode === "json-to-csv" ? "csv" : "json"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => setInput("")}
        >
          <Trash2 size={15} />
          Clear
        </button>
      </div>

      <label className="field">
        <span>Upload .json, .csv, or .tsv file</span>
        <input
          type="file"
          accept=".json,.csv,.tsv,.txt"
          onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)}
        />
      </label>

      {conversion.error ? (
        <p className="error-text" role="alert">
          {conversion.error}
        </p>
      ) : null}

      <ResultList
        rows={[
          { label: "Status", value: conversion.ok ? "Ready" : "Invalid Input" },
          { label: "Rows / Records", value: `${conversion.rowCount}` },
          { label: "Columns / Fields", value: `${conversion.headers.length}` },
        ]}
      />

      <label className="field">
        <span>{mode === "json-to-csv" ? "CSV Output" : "JSON Output"}</span>
        <textarea value={conversion.output} readOnly rows={9} />
      </label>

      {conversion.headers.length > 0 && conversion.previewRows.length > 0 ? (
        <div className="mini-panel">
          <h3>Live Table Preview (First {conversion.previewRows.length} rows)</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  {conversion.headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {conversion.previewRows.map((row, rIdx) => (
                  <tr key={`row-${rIdx}`}>
                    {row.map((cell, cIdx) => (
                      <td key={`cell-${rIdx}-${cIdx}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
