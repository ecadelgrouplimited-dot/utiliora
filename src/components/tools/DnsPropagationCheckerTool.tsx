"use client";

import {
  useCallback,
  useEffect,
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
  DNS_RECORD_TYPE_OPTIONS,
  DnsAnswerRecord,
  DnsRecordType,
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadCsv,
  formatNumericValue,
} from "./shared";

interface DnsPropagationPayload {
  ok: boolean;
  domain?: string;
  type?: DnsRecordType;
  checkedAt?: string;
  durationMs?: number;
  timeoutMs?: number;
  resolvers?: Array<{
    resolver: string;
    resolverLabel: string;
    ok: boolean;
    status: number;
    responseTimeMs: number;
    ad: boolean;
    tc: boolean;
    rd: boolean;
    ra: boolean;
    answers: DnsAnswerRecord[];
    authorities: DnsAnswerRecord[];
    answerSet: string[];
    answerFingerprint: string;
    error?: string;
  }>;
  summary?: {
    resolverCount: number;
    successfulResolvers: number;
    failedResolvers: number;
    uniqueAnswerSets: number;
    majorityCount: number;
    propagationPercent: number;
    fullyPropagated: boolean;
    consensusAnswers: string[];
    mismatches: Array<{
      resolver: string;
      resolverLabel: string;
      answerSet: string[];
    }>;
  };
  error?: string;
}

interface DnsPropagationHistoryEntry {
  id: string;
  domain: string;
  type: DnsRecordType;
  propagationPercent: number;
  checkedAt: number;
}

export function DnsPropagationCheckerTool() {
  const historyStorageKey = "utiliora-dns-propagation-history-v1";
  const [domain, setDomain] = useState("utiliora.com");
  const [recordType, setRecordType] = useState<DnsRecordType>("A");
  const [timeoutMs, setTimeoutMs] = useState(6000);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("Select domain and record type to inspect propagation.");
  const [result, setResult] = useState<DnsPropagationPayload | null>(null);
  const [history, setHistory] = useState<DnsPropagationHistoryEntry[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(historyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as DnsPropagationHistoryEntry[];
      if (Array.isArray(parsed)) setHistory(parsed.slice(0, 25));
    } catch {
      // Ignore malformed history.
    }
  }, [historyStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(history.slice(0, 25)));
    } catch {
      // Ignore storage failures.
    }
  }, [history, historyStorageKey]);

  const runCheck = useCallback(
    async (override?: { domain?: string; recordType?: DnsRecordType }) => {
      const targetDomain = (override?.domain ?? domain).trim();
      const targetType = override?.recordType ?? recordType;
      if (!targetDomain) {
        setStatus("Enter a valid domain.");
        return;
      }

      setLoading(true);
      setStatus("Checking propagation across resolvers...");
      try {
        const params = new URLSearchParams({
          domain: targetDomain,
          type: targetType,
          timeoutMs: String(timeoutMs),
        });
        const response = await fetch(`/api/dns-propagation?${params.toString()}`, { cache: "no-store" });
        const payload = (await response.json()) as DnsPropagationPayload;
        setResult(payload);

        if (!response.ok || !payload.ok) {
          setStatus(payload.error ?? "Propagation check failed.");
          trackEvent("tool_dns_propagation_check", { success: false });
          return;
        }

        const percent = payload.summary?.propagationPercent ?? 0;
        const uniqueSets = payload.summary?.uniqueAnswerSets ?? 0;
        setStatus(
          uniqueSets <= 1
            ? `Fully propagated (${percent.toFixed(1)}% resolver consensus).`
            : `Propagation divergence detected (${percent.toFixed(1)}% consensus).`,
        );
        setHistory((current) => [
          {
            id: crypto.randomUUID(),
            domain: payload.domain ?? targetDomain,
            type: payload.type ?? targetType,
            propagationPercent: percent,
            checkedAt: Date.now(),
          },
          ...current,
        ].slice(0, 25));
        trackEvent("tool_dns_propagation_check", {
          success: true,
          type: payload.type ?? targetType,
          propagationPercent: percent,
          uniqueSets,
        });
      } catch {
        setStatus("Propagation check request failed.");
        trackEvent("tool_dns_propagation_check", { success: false });
      } finally {
        setLoading(false);
      }
    },
    [domain, recordType, timeoutMs],
  );

  const exportCsv = () => {
    if (!result?.resolvers?.length) return;
    const rows = result.resolvers.map((resolver) => [
      resolver.resolverLabel,
      resolver.status.toString(),
      resolver.responseTimeMs.toString(),
      resolver.answerSet.join(" | "),
      resolver.error ?? "",
    ]);
    downloadCsv("dns-propagation.csv", ["Resolver", "Status", "Response ms", "Answer set", "Error"], rows);
  };

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Share2}
        title="DNS propagation checker"
        subtitle="Compare DNS answers across major resolvers and quantify propagation consistency."
      />
      <div className="field-grid">
        <label className="field">
          <span>Domain</span>
          <input type="text" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="example.com" />
        </label>
        <label className="field">
          <span>Record type</span>
          <select value={recordType} onChange={(event) => setRecordType(event.target.value as DnsRecordType)}>
            {DNS_RECORD_TYPE_OPTIONS.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Timeout (ms)</span>
          <input
            type="number"
            min={2000}
            max={12000}
            step={250}
            value={timeoutMs}
            onChange={(event) => setTimeoutMs(Math.max(2000, Math.min(12000, Number(event.target.value) || 6000)))}
          />
        </label>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" disabled={loading} onClick={() => void runCheck()}>
          {loading ? "Checking..." : "Run propagation check"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(result ? JSON.stringify(result, null, 2) : "");
            setStatus(ok ? "Propagation result copied as JSON." : "No result to copy.");
          }}
          disabled={!result}
        >
          <Copy size={15} />
          Copy JSON
        </button>
        <button className="action-button secondary" type="button" onClick={exportCsv} disabled={!result?.resolvers?.length}>
          <Download size={15} />
          Export CSV
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      {result?.ok ? (
        <>
          <ResultList
            rows={[
              { label: "Domain", value: result.domain ?? "-" },
              { label: "Record type", value: result.type ?? "-" },
              {
                label: "Consensus",
                value: `${(result.summary?.propagationPercent ?? 0).toFixed(1)}%`,
              },
              {
                label: "Unique answer sets",
                value: formatNumericValue(result.summary?.uniqueAnswerSets ?? 0),
              },
              {
                label: "Successful resolvers",
                value: formatNumericValue(result.summary?.successfulResolvers ?? 0),
              },
              {
                label: "Check duration",
                value: `${formatNumericValue(result.durationMs ?? 0)} ms`,
              },
            ]}
          />
          {result.summary?.consensusAnswers?.length ? (
            <div className="mini-panel">
              <h3>Consensus answer set</h3>
              <div className="chip-list">
                {result.summary.consensusAnswers.map((entry) => (
                  <span key={entry} className="chip">
                    {entry}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mini-panel">
            <h3>Resolver results</h3>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Resolver</th>
                    <th>Status</th>
                    <th>Response ms</th>
                    <th>Answers</th>
                    <th>AD</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {result.resolvers?.map((entry) => (
                    <tr key={entry.resolver}>
                      <td>{entry.resolverLabel}</td>
                      <td>{entry.status}</td>
                      <td>{formatNumericValue(entry.responseTimeMs)}</td>
                      <td>{entry.answerSet.join(" | ") || "-"}</td>
                      <td>{entry.ad ? "Yes" : "No"}</td>
                      <td>{entry.error ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {result.summary?.mismatches?.length ? (
            <div className="mini-panel">
              <h3>Propagation mismatches</h3>
              <ul className="plain-list">
                {result.summary.mismatches.map((entry) => (
                  <li key={entry.resolver}>
                    <strong>{entry.resolverLabel}</strong>: {entry.answerSet.join(" | ") || "(no answer)"}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="supporting-text">No propagation mismatches across checked resolvers.</p>
          )}
        </>
      ) : null}
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Recent propagation checks</h3>
          <button className="action-button secondary" type="button" onClick={() => setHistory([])}>
            Clear history
          </button>
        </div>
        {history.length === 0 ? (
          <p className="supporting-text">No propagation history yet.</p>
        ) : (
          <ul className="plain-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <div className="history-line">
                  <strong>
                    {entry.domain} ({entry.type})
                  </strong>
                  <span className="supporting-text">
                    Consensus: {entry.propagationPercent.toFixed(1)}% |{" "}
                    {new Date(entry.checkedAt).toLocaleString("en-US")}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={() => {
                      setDomain(entry.domain);
                      setRecordType(entry.type);
                      void runCheck({ domain: entry.domain, recordType: entry.type });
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
