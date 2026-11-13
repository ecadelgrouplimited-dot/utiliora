"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  Copy,
  Download,
  Tags,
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

interface WhoisLookupPayload {
  ok: boolean;
  domain?: string;
  normalizedDomain?: string;
  unicodeDomain?: string | null;
  rdapSource?: string;
  checkedAt?: string;
  statuses?: string[];
  nameservers?: string[];
  dnssecSigned?: boolean | null;
  registrar?: {
    name: string | null;
    handle: string | null;
    ianaId: string | null;
  };
  registrant?: {
    handle: string;
    fullName: string | null;
    organization: string | null;
    country: string | null;
    email: string | null;
    phone: string | null;
  } | null;
  contacts?: Array<{
    handle: string;
    roles: string[];
    fullName: string | null;
    organization: string | null;
    country: string | null;
    email: string | null;
    phone: string | null;
  }>;
  events?: {
    registration: string | null;
    expiration: string | null;
    lastChanged: string | null;
    lastTransfer: string | null;
    lastRdapUpdate: string | null;
    daysUntilExpiration: number | null;
    expired: boolean | null;
  };
  notices?: string[];
  links?: string[];
  error?: string;
}

interface WhoisHistoryEntry {
  id: string;
  domain: string;
  registrarName: string;
  expiration: string | null;
  checkedAt: number;
}

export function WhoisLookupTool() {
  const historyStorageKey = "utiliora-whois-history-v1";
  const [domain, setDomain] = useState("utiliora.com");
  const [timeoutMs, setTimeoutMs] = useState(9000);
  const [includeRaw, setIncludeRaw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("Enter a domain and run WHOIS lookup.");
  const [result, setResult] = useState<WhoisLookupPayload | null>(null);
  const [history, setHistory] = useState<WhoisHistoryEntry[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(historyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as WhoisHistoryEntry[];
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

  const runLookup = useCallback(
    async (overrideDomain?: string) => {
      const targetDomain = (overrideDomain ?? domain).trim();
      if (!targetDomain) {
        setStatus("Enter a valid domain.");
        return;
      }

      setLoading(true);
      setStatus("Running WHOIS lookup...");
      try {
        const params = new URLSearchParams({
          domain: targetDomain,
          timeoutMs: String(timeoutMs),
          includeRaw: includeRaw ? "true" : "false",
        });
        const response = await fetch(`/api/whois?${params.toString()}`, { cache: "no-store" });
        const payload = (await response.json()) as WhoisLookupPayload;
        setResult(payload);

        if (!response.ok || !payload.ok) {
          setStatus(payload.error ?? "WHOIS lookup failed.");
          trackEvent("tool_whois_lookup", { success: false });
          return;
        }

        const days = payload.events?.daysUntilExpiration;
        setStatus(
          typeof days !== "number"
            ? "WHOIS data loaded."
            : days < 0
              ? `Domain expired ${formatNumericValue(Math.abs(days))} day(s) ago.`
              : `Domain expires in ${formatNumericValue(days)} day(s).`,
        );
        setHistory((current) => [
          {
            id: crypto.randomUUID(),
            domain: payload.domain ?? targetDomain,
            registrarName: payload.registrar?.name ?? "Unknown registrar",
            expiration: payload.events?.expiration ?? null,
            checkedAt: Date.now(),
          },
          ...current,
        ].slice(0, 25));
        trackEvent("tool_whois_lookup", {
          success: true,
          hasRegistrar: Boolean(payload.registrar?.name),
          hasExpiration: Boolean(payload.events?.expiration),
          dnssecSigned: payload.dnssecSigned ?? undefined,
        });
      } catch {
        setStatus("WHOIS lookup request failed.");
        trackEvent("tool_whois_lookup", { success: false });
      } finally {
        setLoading(false);
      }
    },
    [domain, includeRaw, timeoutMs],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Tags}
        title="WHOIS lookup"
        subtitle="Inspect registrar details, domain status, DNSSEC flags, nameservers, and lifecycle events."
      />
      <div className="field-grid">
        <label className="field">
          <span>Domain</span>
          <input type="text" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="example.com" />
        </label>
        <label className="field">
          <span>Timeout (ms)</span>
          <input
            type="number"
            min={3000}
            max={20000}
            step={250}
            value={timeoutMs}
            onChange={(event) => setTimeoutMs(Math.max(3000, Math.min(20000, Number(event.target.value) || 9000)))}
          />
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={includeRaw} onChange={(event) => setIncludeRaw(event.target.checked)} />
          Include raw RDAP payload
        </label>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" disabled={loading} onClick={() => void runLookup()}>
          {loading ? "Checking..." : "Run WHOIS lookup"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(result ? JSON.stringify(result, null, 2) : "");
            setStatus(ok ? "WHOIS JSON copied." : "No WHOIS result to copy.");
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
              "whois-lookup.json",
              result ? JSON.stringify(result, null, 2) : "No WHOIS result yet.",
              "application/json;charset=utf-8;",
            )
          }
          disabled={!result}
        >
          <Download size={15} />
          Export
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      {result?.ok ? (
        <>
          <ResultList
            rows={[
              { label: "Domain", value: result.normalizedDomain ?? result.domain ?? "-" },
              { label: "Unicode domain", value: result.unicodeDomain ?? "-" },
              { label: "Registrar", value: result.registrar?.name ?? "-" },
              { label: "Registrar IANA ID", value: result.registrar?.ianaId ?? "-" },
              { label: "Statuses", value: formatNumericValue(result.statuses?.length ?? 0) },
              { label: "Nameservers", value: formatNumericValue(result.nameservers?.length ?? 0) },
              { label: "DNSSEC signed", value: result.dnssecSigned === null ? "Unknown" : result.dnssecSigned ? "Yes" : "No" },
              {
                label: "Days until expiration",
                value:
                  result.events?.daysUntilExpiration === null || result.events?.daysUntilExpiration === undefined
                    ? "Unknown"
                    : formatNumericValue(result.events.daysUntilExpiration),
              },
            ]}
          />
          <div className="mini-panel">
            <h3>Registration timeline</h3>
            <ResultList
              rows={[
                {
                  label: "Registration date",
                  value: result.events?.registration ? new Date(result.events.registration).toLocaleString("en-US") : "-",
                },
                {
                  label: "Expiration date",
                  value: result.events?.expiration ? new Date(result.events.expiration).toLocaleString("en-US") : "-",
                },
                {
                  label: "Last changed",
                  value: result.events?.lastChanged ? new Date(result.events.lastChanged).toLocaleString("en-US") : "-",
                },
                {
                  label: "Last transfer",
                  value: result.events?.lastTransfer ? new Date(result.events.lastTransfer).toLocaleString("en-US") : "-",
                },
                {
                  label: "Last RDAP update",
                  value: result.events?.lastRdapUpdate ? new Date(result.events.lastRdapUpdate).toLocaleString("en-US") : "-",
                },
              ]}
            />
          </div>
          {result.statuses?.length ? (
            <div className="mini-panel">
              <h3>Domain statuses</h3>
              <div className="chip-list">
                {result.statuses.map((entry) => (
                  <span key={entry} className="chip">
                    {entry}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {result.nameservers?.length ? (
            <div className="mini-panel">
              <h3>Nameservers</h3>
              <div className="chip-list">
                {result.nameservers.map((entry) => (
                  <span key={entry} className="chip">
                    {entry}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {result.contacts?.length ? (
            <div className="mini-panel">
              <h3>RDAP contacts</h3>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Handle</th>
                      <th>Roles</th>
                      <th>Name / Org</th>
                      <th>Email</th>
                      <th>Country</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.contacts.slice(0, 25).map((contact) => (
                      <tr key={`${contact.handle}-${contact.roles.join("-")}`}>
                        <td>{contact.handle || "-"}</td>
                        <td>{contact.roles.join(", ") || "-"}</td>
                        <td>{contact.organization ?? contact.fullName ?? "-"}</td>
                        <td>{contact.email ?? "-"}</td>
                        <td>{contact.country ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          {result.notices?.length ? (
            <div className="mini-panel">
              <h3>Registry notices</h3>
              <ul className="plain-list">
                {result.notices.map((entry) => (
                  <li key={entry}>{entry}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.links?.length ? (
            <div className="mini-panel">
              <h3>Reference links</h3>
              <ul className="plain-list">
                {result.links.slice(0, 10).map((entry) => (
                  <li key={entry}>
                    <a href={entry} target="_blank" rel="noreferrer">
                      {entry}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Recent WHOIS checks</h3>
          <button className="action-button secondary" type="button" onClick={() => setHistory([])}>
            Clear history
          </button>
        </div>
        {history.length === 0 ? (
          <p className="supporting-text">No WHOIS history yet.</p>
        ) : (
          <ul className="plain-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <div className="history-line">
                  <strong>{entry.domain}</strong>
                  <span className="supporting-text">
                    {entry.registrarName} | Expires:{" "}
                    {entry.expiration ? new Date(entry.expiration).toLocaleDateString("en-US") : "-"} |{" "}
                    {new Date(entry.checkedAt).toLocaleString("en-US")}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    onClick={() => {
                      setDomain(entry.domain);
                      void runLookup(entry.domain);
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
