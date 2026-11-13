"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Copy,
  Download,
  MonitorUp,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  formatNumericValue,
} from "./shared";

interface SslChainRow {
  depth: number;
  subject: string;
  issuer: string;
  validFrom: string | null;
  validTo: string | null;
  serialNumber: string | null;
  fingerprint256: string | null;
  selfSigned: boolean;
}

interface SslCheckPayload {
  ok: boolean;
  target?: string;
  host?: string;
  port?: number;
  normalizedTarget?: string;
  checkedAt?: string;
  timeoutMs?: number;
  resolvedAddresses?: string[];
  timingMs?: number;
  protocol?: string;
  alpnProtocol?: string;
  authorized?: boolean;
  authorizationError?: string | null;
  cipher?: {
    name?: string;
    version?: string;
    standardName?: string;
  };
  certificate?: {
    subject: string;
    commonName: string | null;
    issuer: string;
    serialNumber: string | null;
    fingerprint256: string | null;
    fingerprint: string | null;
    validFrom: string | null;
    validTo: string | null;
    daysRemaining: number | null;
    isExpired: boolean;
    expiresSoon: boolean;
    subjectAltNames: string[];
    subjectAltNameCount: number;
    hostnameMatches: boolean;
    hostnameMatchSource: "san" | "common-name" | "none";
    infoAccess: string[];
    extKeyUsage: string[];
    pem?: string;
  };
  chain?: SslChainRow[];
  error?: string;
}

interface SslHistoryEntry {
  id: string;
  target: string;
  host: string;
  daysRemaining: number | null;
  checkedAt: number;
}

function getSslHealth(payload: SslCheckPayload | null): {
  score: number | null;
  grade: string;
  tone: "ok" | "warn" | "bad" | "info";
  notes: string[];
} {
  if (!payload?.ok || !payload.certificate) {
    return { score: null, grade: "N/A", tone: "info", notes: ["No certificate data yet."] };
  }

  let score = 100;
  const notes: string[] = [];
  if (!payload.authorized) {
    score -= 30;
    notes.push("Certificate chain is not fully trusted.");
  }
  if (!payload.certificate.hostnameMatches) {
    score -= 35;
    notes.push("Certificate does not match requested hostname.");
  }
  if (payload.certificate.isExpired) {
    score = 0;
    notes.push("Certificate has already expired.");
  } else if (payload.certificate.expiresSoon) {
    score -= 20;
    notes.push("Certificate expires within 30 days.");
  }

  const protocol = (payload.protocol ?? "").toUpperCase();
  if (protocol.includes("TLSV1.0") || protocol.includes("TLSV1.1")) {
    score -= 25;
    notes.push("Legacy TLS protocol detected.");
  } else if (protocol.includes("TLSV1.2")) {
    score -= 5;
  }

  const cipher = (payload.cipher?.standardName ?? payload.cipher?.name ?? "").toUpperCase();
  if (/RC4|3DES|DES|NULL|EXPORT/.test(cipher)) {
    score -= 20;
    notes.push("Potentially weak cipher detected.");
  }

  score = Math.max(0, Math.min(100, score));
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
  const tone: "ok" | "warn" | "bad" = score >= 85 ? "ok" : score >= 70 ? "warn" : "bad";
  if (!notes.length) notes.push("No obvious TLS or certificate risk signals detected.");
  return { score, grade, tone, notes };
}

export function SslCheckerTool() {
  const historyStorageKey = "utiliora-ssl-check-history-v1";
  const [target, setTarget] = useState("https://utiliora.com");
  const [timeoutMs, setTimeoutMs] = useState(9000);
  const [includePem, setIncludePem] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("Enter a host or URL and run SSL inspection.");
  const [result, setResult] = useState<SslCheckPayload | null>(null);
  const [history, setHistory] = useState<SslHistoryEntry[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(historyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SslHistoryEntry[];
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
    async (overrideTarget?: string) => {
      const nextTarget = (overrideTarget ?? target).trim();
      if (!nextTarget) {
        setStatus("Enter a valid target before running SSL inspection.");
        return;
      }

      setLoading(true);
      setStatus("Inspecting TLS certificate...");
      try {
        const params = new URLSearchParams({
          target: nextTarget,
          timeoutMs: String(timeoutMs),
          includePem: includePem ? "true" : "false",
        });
        const response = await fetch(`/api/ssl-check?${params.toString()}`, { cache: "no-store" });
        const payload = (await response.json()) as SslCheckPayload;
        setResult(payload);

        if (!response.ok || !payload.ok) {
          setStatus(payload.error ?? "SSL inspection failed.");
          trackEvent("tool_ssl_check", { success: false });
          return;
        }

        const days = payload.certificate?.daysRemaining ?? null;
        const hostnameMatches = payload.certificate?.hostnameMatches ?? true;
        setStatus(
          !hostnameMatches
            ? "Certificate loaded, but hostname does not match SAN/CN coverage."
            : days === null
              ? "SSL inspection completed."
              : days < 0
                ? "Certificate has expired."
                : `Certificate valid. ${formatNumericValue(days)} day(s) remaining.`,
        );

        setHistory((current) => [
          {
            id: crypto.randomUUID(),
            target: payload.target ?? nextTarget,
            host: payload.host ?? "unknown",
            daysRemaining: days,
            checkedAt: Date.now(),
          },
          ...current,
        ].slice(0, 25));

        trackEvent("tool_ssl_check", {
          success: true,
          authorized: payload.authorized ?? false,
          expiresSoon: payload.certificate?.expiresSoon ?? false,
          expired: payload.certificate?.isExpired ?? false,
          hostnameMatches: payload.certificate?.hostnameMatches ?? false,
        });
      } catch {
        setStatus("SSL inspection request failed.");
        trackEvent("tool_ssl_check", { success: false });
      } finally {
        setLoading(false);
      }
    },
    [includePem, target, timeoutMs],
  );

  const sslHealth = useMemo(() => getSslHealth(result), [result]);
  const certificateTone = sslHealth.tone;
  const summaryText =
    sslHealth.score === null
      ? "No certificate analyzed yet."
      : `TLS grade ${sslHealth.grade} (${formatNumericValue(sslHealth.score)}/100)`;

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={MonitorUp}
        title="SSL checker"
        subtitle="Inspect certificate chain, TLS handshake metadata, SAN coverage, trust status, and expiry risk."
      />
      <div className="field-grid">
        <label className="field">
          <span>Target host or URL</span>
          <input type="text" value={target} onChange={(event) => setTarget(event.target.value)} placeholder="https://example.com" />
        </label>
        <label className="field">
          <span>Timeout (ms)</span>
          <input
            type="number"
            min={3000}
            max={20000}
            step={250}
            value={timeoutMs}
            onChange={(event) =>
              setTimeoutMs(Math.max(3000, Math.min(20000, Number(event.target.value) || 9000)))
            }
          />
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={includePem} onChange={(event) => setIncludePem(event.target.checked)} />
          Include leaf certificate PEM in output
        </label>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" onClick={() => void runCheck()} disabled={loading}>
          {loading ? "Inspecting..." : "Run SSL check"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(result ? JSON.stringify(result, null, 2) : "");
            setStatus(ok ? "SSL result copied as JSON." : "No SSL result to copy.");
          }}
          disabled={!result}
        >
          <Copy size={15} />
          Copy JSON
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            downloadTextFile(
              "ssl-summary.txt",
              result ? JSON.stringify(result, null, 2) : "No SSL result yet.",
              "text/plain;charset=utf-8;",
            )
          }
          disabled={!result}
        >
          <Download size={15} />
          Export
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <p className={`status-badge ${certificateTone}`}>{summaryText}</p>
      {sslHealth.score !== null ? (
        <div className="mini-panel">
          <h3>TLS risk notes</h3>
          <ul className="plain-list">
            {sslHealth.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {result?.ok ? (
        <>
          <ResultList
            rows={[
              { label: "Host", value: result.host ?? "-" },
              { label: "Port", value: result.port ? String(result.port) : "-" },
              { label: "TLS protocol", value: result.protocol ?? "-" },
              { label: "ALPN", value: result.alpnProtocol ?? "-" },
              { label: "Cipher", value: result.cipher?.standardName ?? result.cipher?.name ?? "-" },
              { label: "Handshake time", value: `${formatNumericValue(result.timingMs ?? 0)} ms` },
              { label: "Trust status", value: result.authorized ? "Trusted chain" : "Untrusted / warning" },
              {
                label: "Hostname coverage",
                value: result.certificate?.hostnameMatches ? "Matches target host" : "Mismatch",
              },
              {
                label: "Match source",
                value: result.certificate?.hostnameMatchSource ?? "none",
              },
              { label: "Authorization error", value: result.authorizationError ?? "None" },
              {
                label: "Days until expiry",
                value:
                  result.certificate?.daysRemaining !== null && result.certificate?.daysRemaining !== undefined
                    ? formatNumericValue(result.certificate.daysRemaining)
                    : "Unknown",
              },
              { label: "SAN entries", value: formatNumericValue(result.certificate?.subjectAltNameCount ?? 0) },
              { label: "Chain depth", value: formatNumericValue(result.chain?.length ?? 0) },
            ]}
          />
          {result.resolvedAddresses?.length ? (
            <div className="mini-panel">
              <h3>Resolved addresses</h3>
              <div className="chip-list">
                {result.resolvedAddresses.map((address) => (
                  <span key={address} className="chip">
                    {address}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mini-panel">
            <h3>Certificate details</h3>
            <p className="supporting-text">
              <strong>Common Name:</strong> {result.certificate?.commonName ?? "-"}
            </p>
            <p className="supporting-text">
              <strong>Subject:</strong> {result.certificate?.subject ?? "-"}
            </p>
            <p className="supporting-text">
              <strong>Issuer:</strong> {result.certificate?.issuer ?? "-"}
            </p>
            <p className="supporting-text">
              <strong>Valid from:</strong>{" "}
              {result.certificate?.validFrom ? new Date(result.certificate.validFrom).toLocaleString("en-US") : "-"}
            </p>
            <p className="supporting-text">
              <strong>Valid to:</strong>{" "}
              {result.certificate?.validTo ? new Date(result.certificate.validTo).toLocaleString("en-US") : "-"}
            </p>
            <p className="supporting-text">
              <strong>SHA-256:</strong> {result.certificate?.fingerprint256 ?? "-"}
            </p>
          </div>
          {result.certificate?.infoAccess?.length ? (
            <div className="mini-panel">
              <h3>Authority Information Access</h3>
              <ul className="plain-list">
                {result.certificate.infoAccess.map((entry) => (
                  <li key={entry}>
                    <code>{entry}</code>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.certificate?.extKeyUsage?.length ? (
            <div className="mini-panel">
              <h3>Extended Key Usage</h3>
              <div className="chip-list">
                {result.certificate.extKeyUsage.map((entry) => (
                  <span key={entry} className="chip">
                    {entry}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {result.certificate?.subjectAltNames?.length ? (
            <div className="mini-panel">
              <h3>Subject Alternative Names</h3>
              <div className="chip-list">
                {result.certificate.subjectAltNames.slice(0, 40).map((entry) => (
                  <span key={entry} className="chip">
                    {entry}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {result.chain?.length ? (
            <div className="mini-panel">
              <h3>Certificate chain</h3>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Depth</th>
                      <th>Subject</th>
                      <th>Issuer</th>
                      <th>Valid To</th>
                      <th>Self-signed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.chain.map((entry) => (
                      <tr key={`${entry.depth}-${entry.subject}`}>
                        <td>{entry.depth}</td>
                        <td>{entry.subject}</td>
                        <td>{entry.issuer}</td>
                        <td>{entry.validTo ? new Date(entry.validTo).toLocaleDateString("en-US") : "-"}</td>
                        <td>{entry.selfSigned ? "Yes" : "No"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          {includePem && result.certificate?.pem ? (
            <label className="field">
              <span>Leaf certificate PEM</span>
              <textarea value={result.certificate.pem} readOnly rows={10} />
            </label>
          ) : null}
        </>
      ) : null}
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Recent SSL checks</h3>
          <button className="action-button secondary" type="button" onClick={() => setHistory([])}>
            Clear history
          </button>
        </div>
        {history.length === 0 ? (
          <p className="supporting-text">No SSL check history yet.</p>
        ) : (
          <ul className="plain-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <div className="history-line">
                  <strong>{entry.target}</strong>
                  <span className="supporting-text">
                    Host: {entry.host} | Days remaining:{" "}
                    {entry.daysRemaining === null ? "-" : formatNumericValue(entry.daysRemaining)} |{" "}
                    {new Date(entry.checkedAt).toLocaleString("en-US")}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={() => {
                      setTarget(entry.target);
                      void runCheck(entry.target);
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
