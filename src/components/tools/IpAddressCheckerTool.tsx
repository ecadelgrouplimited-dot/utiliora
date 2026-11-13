"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  Copy,
  Share2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
} from "./shared";

interface IpLookupPayload {
  ok: boolean;
  ip?: string;
  source?: string;
  forwardedFor?: string;
  error?: string;
  checkedAt?: string;
}

export function IpAddressCheckerTool() {
  const [data, setData] = useState<IpLookupPayload>({ ok: false, ip: "Not loaded yet" });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [connection, setConnection] = useState<{
    effectiveType: string;
    downlink: string;
    rtt: string;
    saveData: string;
  }>({
    effectiveType: "Unknown",
    downlink: "Unknown",
    rtt: "Unknown",
    saveData: "Unknown",
  });

  const loadIp = useCallback(async () => {
    setLoading(true);
    setStatus("Checking IP...");
    try {
      const response = await fetch("/api/ip-address", { cache: "no-store" });
      const payload = (await response.json()) as IpLookupPayload;
      setData(payload);
      setStatus(payload.ok ? "IP details loaded." : payload.error ?? "Unable to fetch IP.");
      trackEvent("tool_check_ip", { success: payload.ok });
    } catch {
      setStatus("Request failed. Check network connectivity.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const nav = navigator as Navigator & {
      connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean };
    };
    const info = nav.connection;
    if (info) {
      setConnection({
        effectiveType: info.effectiveType ?? "Unknown",
        downlink: Number.isFinite(info.downlink) ? `${info.downlink} Mbps` : "Unknown",
        rtt: Number.isFinite(info.rtt) ? `${info.rtt} ms` : "Unknown",
        saveData: typeof info.saveData === "boolean" ? String(info.saveData) : "Unknown",
      });
    }
    void loadIp();
  }, [loadIp]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Share2}
        title="Public IP checker"
        subtitle="Fetch current public IP with request source context and local network condition indicators."
      />
      <div className="button-row">
        <button className="action-button" type="button" onClick={() => void loadIp()} disabled={loading}>
          {loading ? "Checking..." : "Refresh IP"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(data.ip ?? "");
            setStatus(ok ? "IP copied." : "No IP available to copy.");
          }}
          disabled={!data.ip}
        >
          <Copy size={15} />
          Copy IP
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          { label: "Public IP", value: data.ip ?? "Unavailable" },
          { label: "Source", value: data.source ?? "Unknown" },
          { label: "Forwarded chain", value: data.forwardedFor ?? "Unavailable" },
          { label: "Checked at", value: data.checkedAt ?? "Unavailable" },
          { label: "Connection type", value: connection.effectiveType },
          { label: "Downlink", value: connection.downlink },
          { label: "Round-trip time", value: connection.rtt },
          { label: "Data saver", value: connection.saveData },
        ]}
      />
      <p className="supporting-text">
        IP data is used for this check only and is not stored server-side by this tool.
      </p>
    </section>
  );
}
