"use client";

import {
  useCallback,
  useEffect,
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
  DNS_RECORD_TYPE_OPTIONS,
  DnsAnswerRecord,
  DnsRecordType,
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadCsv,
  formatNumericValue,
} from "./shared";

type DnsResolver = "google" | "cloudflare";

interface DnsTypeResult {
  ok: boolean;
  status: number;
  rd: boolean;
  ra: boolean;
  ad: boolean;
  tc: boolean;
  comment?: string;
  responseTimeMs: number;
  answers: DnsAnswerRecord[];
  authorities: DnsAnswerRecord[];
  error?: string;
}

interface DnsLookupPayload {
  ok: boolean;
  domain?: string;
  resolver?: DnsResolver;
  checkedAt?: string;
  durationMs?: number;
  timeoutMs?: number;
  types?: DnsRecordType[];
  results?: Partial<Record<DnsRecordType, DnsTypeResult>>;
  dmarc?: DnsTypeResult;
  insights?: {
    hasA: boolean;
    hasAAAA: boolean;
    hasMx: boolean;
    hasTxt: boolean;
    hasNs: boolean;
    hasCaa: boolean;
    hasSpf: boolean;
    hasDmarc: boolean;
    hasDnssecSignal: boolean;
    totalAnswers: number;
    mxHosts: string[];
    nameservers: string[];
  };
  error?: string;
}

interface DnsLookupHistoryEntry {
  id: string;
  domain: string;
  resolver: DnsResolver;
  types: DnsRecordType[];
  answerCount: number;
  checkedAt: number;
}

interface DnsResolverComparisonRow {
  type: DnsRecordType;
  primaryAnswers: number;
  secondaryAnswers: number;
  primaryStatus: string;
  secondaryStatus: string;
}

interface DnsResolverComparison {
  secondaryResolver: DnsResolver;
  secondaryPayload: DnsLookupPayload;
  differences: DnsResolverComparisonRow[];
}

const DNS_PRESETS: Array<{ label: string; types: DnsRecordType[] }> = [
  { label: "All", types: [...DNS_RECORD_TYPE_OPTIONS] },
  { label: "Web stack", types: ["A", "AAAA", "CNAME", "TXT", "CAA"] },
  { label: "Email stack", types: ["MX", "TXT", "NS", "SOA", "CAA"] },
  { label: "Routing core", types: ["A", "AAAA", "CNAME", "NS"] },
];

function getAlternateResolver(resolver: DnsResolver): DnsResolver {
  return resolver === "google" ? "cloudflare" : "google";
}

export function DnsLookupTool() {
  const historyStorageKey = "utiliora-dns-lookup-history-v1";
  const [domain, setDomain] = useState("utiliora.com");
  const [resolver, setResolver] = useState<DnsResolver>("google");
  const [selectedTypes, setSelectedTypes] = useState<DnsRecordType[]>(["A", "AAAA", "MX", "TXT", "NS", "CAA"]);
  const [timeoutMs, setTimeoutMs] = useState(6000);
  const [compareResolvers, setCompareResolvers] = useState(true);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("Select record types and run a lookup.");
  const [result, setResult] = useState<DnsLookupPayload | null>(null);
  const [comparison, setComparison] = useState<DnsResolverComparison | null>(null);
  const [history, setHistory] = useState<DnsLookupHistoryEntry[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(historyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as DnsLookupHistoryEntry[];
      if (Array.isArray(parsed)) {
        setHistory(parsed.slice(0, 25));
      }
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

  const runLookup = useCallback(
    async (override?: { domain?: string; resolver?: DnsResolver; types?: DnsRecordType[] }) => {
      const targetDomain = (override?.domain ?? domain).trim();
      const targetResolver = override?.resolver ?? resolver;
      const targetTypes = override?.types ?? selectedTypes;

      if (!targetDomain) {
        setStatus("Enter a domain to run DNS lookup.");
        return;
      }

      if (!targetTypes.length) {
        setStatus("Choose at least one record type.");
        return;
      }

      setLoading(true);
      setStatus("Running DNS lookup...");
      setComparison(null);

      try {
        const runSingleLookup = async (selectedResolver: DnsResolver): Promise<DnsLookupPayload> => {
          const params = new URLSearchParams({
            domain: targetDomain,
            resolver: selectedResolver,
            types: targetTypes.join(","),
            timeoutMs: String(timeoutMs),
          });
          const response = await fetch(`/api/dns-lookup?${params.toString()}`, { cache: "no-store" });
          return (await response.json()) as DnsLookupPayload;
        };

        const payload = await runSingleLookup(targetResolver);
        setResult(payload);

        if (!payload.ok) {
          setStatus(payload.error ?? "DNS lookup failed.");
          return;
        }

        const answerCount = payload.insights?.totalAnswers ?? 0;
        setStatus(`Lookup complete. ${formatNumericValue(answerCount)} answers found.`);
        setHistory((current) => {
          const nextEntry: DnsLookupHistoryEntry = {
            id: crypto.randomUUID(),
            domain: payload.domain ?? targetDomain,
            resolver: payload.resolver ?? targetResolver,
            types: payload.types ?? targetTypes,
            answerCount,
            checkedAt: Date.now(),
          };
          return [nextEntry, ...current].slice(0, 25);
        });
        trackEvent("tool_dns_lookup", {
          resolver: payload.resolver ?? targetResolver,
          types: (payload.types ?? targetTypes).length,
          answers: answerCount,
          hasSpf: payload.insights?.hasSpf ?? false,
          hasDmarc: payload.insights?.hasDmarc ?? false,
        });

        if (compareResolvers) {
          const secondaryResolver = getAlternateResolver(payload.resolver ?? targetResolver);
          const secondaryPayload = await runSingleLookup(secondaryResolver);

          if (secondaryPayload.ok) {
            const differences = DNS_RECORD_TYPE_OPTIONS.filter((type) =>
              (payload.types ?? targetTypes).includes(type),
            )
              .map((type) => {
                const primaryBucket = payload.results?.[type];
                const secondaryBucket = secondaryPayload.results?.[type];
                const primaryStatus = primaryBucket?.error
                  ? "error"
                  : primaryBucket
                    ? String(primaryBucket.status)
                    : "n/a";
                const secondaryStatus = secondaryBucket?.error
                  ? "error"
                  : secondaryBucket
                    ? String(secondaryBucket.status)
                    : "n/a";
                return {
                  type,
                  primaryAnswers: primaryBucket?.answers.length ?? 0,
                  secondaryAnswers: secondaryBucket?.answers.length ?? 0,
                  primaryStatus,
                  secondaryStatus,
                };
              })
              .filter(
                (entry) =>
                  entry.primaryAnswers !== entry.secondaryAnswers ||
                  entry.primaryStatus !== entry.secondaryStatus,
              );

            setComparison({
              secondaryResolver,
              secondaryPayload,
              differences,
            });

            trackEvent("tool_dns_lookup_compare", {
              primaryResolver: payload.resolver ?? targetResolver,
              secondaryResolver,
              differences: differences.length,
            });
          }
        }
      } catch {
        setStatus("Lookup request failed. Check network connectivity and try again.");
      } finally {
        setLoading(false);
      }
    },
    [compareResolvers, domain, resolver, selectedTypes, timeoutMs],
  );

  const toggleType = (type: DnsRecordType) => {
    setSelectedTypes((current) => {
      if (current.includes(type)) return current.filter((entry) => entry !== type);
      return [...current, type];
    });
  };

  const exportCsv = () => {
    if (!result?.results) return;
    const rows = DNS_RECORD_TYPE_OPTIONS.flatMap((type) => {
      const bucket = result.results?.[type];
      if (!bucket?.answers?.length) return [];
      return bucket.answers.map((answer) => [
        type,
        answer.name,
        answer.type,
        answer.ttl !== null ? String(answer.ttl) : "",
        answer.data,
      ]);
    });

    downloadCsv("dns-lookup.csv", ["Query Type", "Name", "Record Type", "TTL", "Data"], rows);
  };

  const renderedTypes = result?.types ?? selectedTypes;

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Search}
        title="DNS lookup"
        subtitle="Inspect DNS records with resolver controls, DNSSEC signals, email checks, history, and exports."
      />
      <div className="field-grid">
        <label className="field">
          <span>Domain</span>
          <input type="text" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="example.com" />
        </label>
        <label className="field">
          <span>Resolver</span>
          <select value={resolver} onChange={(event) => setResolver(event.target.value as DnsResolver)}>
            <option value="google">Google DNS over HTTPS</option>
            <option value="cloudflare">Cloudflare DNS over HTTPS</option>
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
            onChange={(event) =>
              setTimeoutMs(Math.max(2000, Math.min(12000, Number(event.target.value) || 6000)))
            }
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={compareResolvers}
            onChange={(event) => setCompareResolvers(event.target.checked)}
          />
          Compare with secondary resolver
        </label>
      </div>
      <div className="preset-row">
        <span className="supporting-text">Record presets:</span>
        {DNS_PRESETS.map((preset) => (
          <button key={preset.label} className="chip-button" type="button" onClick={() => setSelectedTypes(preset.types)}>
            {preset.label}
          </button>
        ))}
      </div>
      <div className="chip-list">
        {DNS_RECORD_TYPE_OPTIONS.map((type) => (
          <button
            key={type}
            className="chip-button"
            type="button"
            aria-pressed={selectedTypes.includes(type)}
            onClick={() => toggleType(type)}
          >
            {type}
          </button>
        ))}
      </div>
      <div className="button-row">
        <button className="action-button" type="button" onClick={() => void runLookup()} disabled={loading}>
          {loading ? "Looking up..." : "Run lookup"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(result ? JSON.stringify(result, null, 2) : "");
            setStatus(ok ? "DNS result copied as JSON." : "No DNS result to copy.");
          }}
          disabled={!result}
        >
          <Copy size={15} />
          Copy JSON
        </button>
        <button className="action-button secondary" type="button" onClick={exportCsv} disabled={!result?.results}>
          <Download size={15} />
          Export CSV
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      {result?.ok ? (
        <>
          <ResultList
            rows={[
              { label: "Checked domain", value: result.domain ?? "-" },
              { label: "Resolver", value: result.resolver ?? "-" },
              { label: "Total answers", value: formatNumericValue(result.insights?.totalAnswers ?? 0) },
              { label: "Response time", value: `${formatNumericValue(result.durationMs ?? 0)} ms` },
              { label: "SPF detected", value: result.insights?.hasSpf ? "Yes" : "No" },
              { label: "DMARC detected", value: result.insights?.hasDmarc ? "Yes" : "No" },
              { label: "DNSSEC AD signal", value: result.insights?.hasDnssecSignal ? "Yes" : "No" },
            ]}
          />
          <div className="mini-panel">
            <h3>Email + zone insights</h3>
            <ResultList
              rows={[
                { label: "MX hosts", value: formatNumericValue(result.insights?.mxHosts.length ?? 0) },
                { label: "Nameservers", value: formatNumericValue(result.insights?.nameservers.length ?? 0) },
                {
                  label: "DMARC TXT rows",
                  value: formatNumericValue(result.dmarc?.answers.length ?? 0),
                },
                { label: "SPF present", value: result.insights?.hasSpf ? "Yes" : "No" },
                { label: "DMARC present", value: result.insights?.hasDmarc ? "Yes" : "No" },
              ]}
            />
            {result.insights?.mxHosts.length ? (
              <div className="chip-list">
                {result.insights.mxHosts.slice(0, 12).map((host) => (
                  <span key={host} className="chip">
                    MX: {host}
                  </span>
                ))}
              </div>
            ) : null}
            {result.insights?.nameservers.length ? (
              <div className="chip-list">
                {result.insights.nameservers.slice(0, 12).map((host) => (
                  <span key={host} className="chip">
                    NS: {host}
                  </span>
                ))}
              </div>
            ) : null}
            {result.dmarc?.answers.length ? (
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>DMARC Name</th>
                      <th>TTL</th>
                      <th>TXT Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.dmarc.answers.map((entry, index) => (
                      <tr key={`${entry.data}-${index}`}>
                        <td>{entry.name || "-"}</td>
                        <td>{entry.ttl !== null ? formatNumericValue(entry.ttl) : "-"}</td>
                        <td>{entry.data}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
          {comparison?.secondaryPayload.ok ? (
            <div className="mini-panel">
              <div className="panel-head">
                <h3>Resolver comparison</h3>
                <span className="supporting-text">
                  {result.resolver ?? resolver} vs {comparison.secondaryResolver}
                </span>
              </div>
              <ResultList
                rows={[
                  {
                    label: `${result.resolver ?? resolver} answers`,
                    value: formatNumericValue(result.insights?.totalAnswers ?? 0),
                  },
                  {
                    label: `${comparison.secondaryResolver} answers`,
                    value: formatNumericValue(comparison.secondaryPayload.insights?.totalAnswers ?? 0),
                  },
                  {
                    label: "Differences",
                    value: formatNumericValue(comparison.differences.length),
                  },
                ]}
              />
              {comparison.differences.length ? (
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>{result.resolver ?? resolver} answers</th>
                        <th>{comparison.secondaryResolver} answers</th>
                        <th>{result.resolver ?? resolver} status</th>
                        <th>{comparison.secondaryResolver} status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.differences.map((row) => (
                        <tr key={row.type}>
                          <td>{row.type}</td>
                          <td>{formatNumericValue(row.primaryAnswers)}</td>
                          <td>{formatNumericValue(row.secondaryAnswers)}</td>
                          <td>{row.primaryStatus}</td>
                          <td>{row.secondaryStatus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="supporting-text">No resolver differences detected for selected record types.</p>
              )}
            </div>
          ) : null}
          {renderedTypes.map((type) => {
            const bucket = result.results?.[type];
            if (!bucket) return null;
            const tone = bucket.error ? "bad" : bucket.ok ? "ok" : "warn";
            return (
              <div key={type} className="mini-panel">
                <div className="panel-head">
                  <h3>{type} records</h3>
                  <span className={`status-badge ${tone}`}>
                    {bucket.error ? "Error" : bucket.ok ? "OK" : `Status ${bucket.status}`}
                  </span>
                </div>
                <p className="supporting-text">
                  Answers: {formatNumericValue(bucket.answers.length)} | Authorities:{" "}
                  {formatNumericValue(bucket.authorities.length)} | Resolver time:{" "}
                  {formatNumericValue(bucket.responseTimeMs)} ms
                </p>
                {bucket.error ? <p className="error-text">{bucket.error}</p> : null}
                {bucket.answers.length ? (
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Type</th>
                          <th>TTL</th>
                          <th>Data</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bucket.answers.map((answer, index) => (
                          <tr key={`${answer.data}-${index}`}>
                            <td>{answer.name || "-"}</td>
                            <td>{answer.type}</td>
                            <td>{answer.ttl !== null ? formatNumericValue(answer.ttl) : "-"}</td>
                            <td>{answer.data}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="supporting-text">No answers returned for this type.</p>
                )}
              </div>
            );
          })}
        </>
      ) : null}
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Recent lookups</h3>
          <button className="action-button secondary" type="button" onClick={() => setHistory([])}>
            Clear history
          </button>
        </div>
        {history.length === 0 ? (
          <p className="supporting-text">No DNS lookup history yet.</p>
        ) : (
          <ul className="plain-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <div className="history-line">
                  <strong>{entry.domain}</strong>
                  <span className="supporting-text">
                    {entry.resolver} | {entry.types.join(", ")} | {formatNumericValue(entry.answerCount)} answers |{" "}
                    {new Date(entry.checkedAt).toLocaleString("en-US")}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={() => {
                      setDomain(entry.domain);
                      setResolver(entry.resolver);
                      setSelectedTypes(entry.types);
                      void runLookup({ domain: entry.domain, resolver: entry.resolver, types: entry.types });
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
