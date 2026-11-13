"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  Download,
  Link2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ToolHeading,
  downloadCsv,
} from "./shared";

interface HttpStatusCheckResult {
  url: string;
  method: "HEAD" | "GET";
  ok: boolean;
  status?: number;
  statusText?: string;
  timingMs?: number;
  finalUrl?: string;
  redirected?: boolean;
  contentType?: string;
  contentLength?: string;
  error?: string;
  checkedAt: number;
}

interface HttpStatusHistoryEntry {
  id: string;
  url: string;
  method: "HEAD" | "GET";
  statusLabel: string;
  checkedAt: number;
}

const HTTP_STATUS_EXAMPLES = ["https://example.com", "https://utiliora.com", "https://vercel.com"];

function getStatusTone(status?: number, error?: string): "ok" | "warn" | "bad" | "info" {
  if (error) return "bad";
  if (status === undefined) return "info";
  if (status >= 200 && status < 300) return "ok";
  if (status >= 300 && status < 400) return "info";
  if (status >= 400 && status < 500) return "warn";
  return "bad";
}

export function HttpStatusCheckerTool() {
  const historyStorageKey = "utiliora-http-status-history-v1";
  const [urlInput, setUrlInput] = useState("https://example.com");
  const [method, setMethod] = useState<"HEAD" | "GET">("HEAD");
  const [results, setResults] = useState<HttpStatusCheckResult[]>([]);
  const [history, setHistory] = useState<HttpStatusHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Enter one URL per line to run checks.");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(historyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as HttpStatusHistoryEntry[];
      if (Array.isArray(parsed)) {
        setHistory(parsed.slice(0, 30));
      }
    } catch {
      // Ignore malformed storage.
    }
  }, [historyStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(history.slice(0, 30)));
    } catch {
      // Ignore storage failures.
    }
  }, [history, historyStorageKey]);

  const runChecks = useCallback(
    async (overrideTargets?: string[]) => {
      const targets = (overrideTargets ?? urlInput.split(/\r?\n/g))
        .map((item) => item.trim())
        .filter(Boolean);
      const deduped = Array.from(new Set(targets)).slice(0, 10);

      if (deduped.length === 0) {
        setStatusMessage("Enter at least one valid URL.");
        return;
      }

      setLoading(true);
      setStatusMessage(`Checking ${deduped.length} URL${deduped.length === 1 ? "" : "s"}...`);

      const nextResults = await Promise.all(
        deduped.map(async (targetUrl): Promise<HttpStatusCheckResult> => {
          try {
            const response = await fetch(
              `/api/http-status?url=${encodeURIComponent(targetUrl)}&method=${encodeURIComponent(method)}`,
              { cache: "no-store" },
            );
            const payload = (await response.json()) as {
              ok: boolean;
              status?: number;
              statusText?: string;
              error?: string;
              timingMs?: number;
              finalUrl?: string;
              redirected?: boolean;
              contentType?: string;
              contentLength?: string;
            };
            return {
              url: targetUrl,
              method,
              ok: payload.ok,
              status: payload.status,
              statusText: payload.statusText,
              error: payload.error,
              timingMs: payload.timingMs,
              finalUrl: payload.finalUrl,
              redirected: payload.redirected,
              contentType: payload.contentType,
              contentLength: payload.contentLength,
              checkedAt: Date.now(),
            };
          } catch {
            return {
              url: targetUrl,
              method,
              ok: false,
              error: "Request failed before receiving a response.",
              checkedAt: Date.now(),
            };
          }
        }),
      );

      setResults(nextResults);
      setLoading(false);

      const successes = nextResults.filter((result) => result.ok).length;
      setStatusMessage(`Completed ${nextResults.length} checks. ${successes} succeeded, ${nextResults.length - successes} failed.`);
      trackEvent("tool_http_check", { count: nextResults.length, method, successes });

      const historyRows = nextResults.map((result) => ({
        id: `${result.checkedAt}-${result.url}-${Math.random().toString(36).slice(2, 7)}`,
        url: result.url,
        method: result.method,
        statusLabel: result.ok
          ? `${result.status ?? ""} ${result.statusText ?? ""}`.trim()
          : result.error ?? "Failed",
        checkedAt: result.checkedAt,
      }));
      setHistory((current) => [...historyRows, ...current].slice(0, 30));
    },
    [method, urlInput],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Link2}
        title="HTTP status checker"
        subtitle="Run batch URL checks with response timing, redirect insight, and reusable check history."
      />
      <label className="field">
        <span>URLs (one per line)</span>
        <textarea value={urlInput} onChange={(event) => setUrlInput(event.target.value)} rows={5} />
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Method</span>
          <select value={method} onChange={(event) => setMethod(event.target.value as "HEAD" | "GET")}>
            <option value="HEAD">HEAD (faster)</option>
            <option value="GET">GET</option>
          </select>
        </label>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" onClick={() => void runChecks()} disabled={loading}>
          {loading ? "Checking..." : "Check URLs"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => setUrlInput(HTTP_STATUS_EXAMPLES.join("\n"))}
        >
          Load examples
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            downloadCsv(
              "http-status-results.csv",
              ["URL", "Method", "Status", "Timing (ms)", "Final URL", "Content-Type", "Error"],
              results.map((result) => [
                result.url,
                result.method,
                result.status ? `${result.status} ${result.statusText ?? ""}`.trim() : "",
                result.timingMs?.toString() ?? "",
                result.finalUrl ?? "",
                result.contentType ?? "",
                result.error ?? "",
              ]),
            )
          }
          disabled={results.length === 0}
        >
          <Download size={15} />
          CSV
        </button>
      </div>
      <p className="supporting-text">{statusMessage}</p>
      {results.length > 0 ? (
        <div className="mini-panel">
          <h3>Check results</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Status</th>
                  <th>Time</th>
                  <th>Final URL</th>
                  <th>Type</th>
                </tr>
              </thead>
              <tbody>
                {results.map((result) => (
                  <tr key={`${result.url}-${result.checkedAt}`}>
                    <td>{result.url}</td>
                    <td>
                      <span className={`status-badge ${getStatusTone(result.status, result.error)}`}>
                        {result.ok
                          ? `${result.status ?? ""} ${result.statusText ?? ""}`.trim()
                          : result.error ?? "Failed"}
                      </span>
                    </td>
                    <td>{result.timingMs ? `${result.timingMs} ms` : "-"}</td>
                    <td>{result.finalUrl ?? "-"}</td>
                    <td>{result.contentType ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Recent checks</h3>
          <button className="action-button secondary" type="button" onClick={() => setHistory([])}>
            Clear history
          </button>
        </div>
        {history.length === 0 ? (
          <p className="supporting-text">No history yet. Run checks to save recent endpoints.</p>
        ) : (
          <ul className="plain-list">
            {history.map((item) => (
              <li key={item.id}>
                <div className="history-line">
                  <strong>{item.url}</strong>
                  <span className="supporting-text">
                    {item.method} | {item.statusLabel} | {new Date(item.checkedAt).toLocaleString("en-US")}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={() => {
                      setMethod(item.method);
                      setUrlInput(item.url);
                      void runChecks([item.url]);
                    }}
                  >
                    Re-run
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
