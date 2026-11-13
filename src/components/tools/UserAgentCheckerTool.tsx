"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Copy,
  Search,
} from "lucide-react";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
} from "./shared";

interface ParsedUserAgentDetails {
  browser: string;
  browserVersion: string;
  os: string;
  engine: string;
  deviceType: string;
}

function parseUserAgentDetails(userAgent: string): ParsedUserAgentDetails {
  const ua = userAgent.trim();
  const browserChecks: Array<{ name: string; pattern: RegExp }> = [
    { name: "Edge", pattern: /Edg\/([\d.]+)/i },
    { name: "Opera", pattern: /OPR\/([\d.]+)/i },
    { name: "Chrome", pattern: /Chrome\/([\d.]+)/i },
    { name: "Firefox", pattern: /Firefox\/([\d.]+)/i },
    { name: "Safari", pattern: /Version\/([\d.]+).*Safari/i },
    { name: "Internet Explorer", pattern: /(?:MSIE\s|rv:)([\d.]+)/i },
  ];

  let browser = "Unknown";
  let browserVersion = "Unknown";
  for (const check of browserChecks) {
    const match = ua.match(check.pattern);
    if (match) {
      browser = check.name;
      browserVersion = match[1] ?? "Unknown";
      break;
    }
  }

  let os = "Unknown";
  if (/Windows NT/i.test(ua)) os = "Windows";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Mac OS X/i.test(ua)) os = "macOS";
  else if (/CrOS/i.test(ua)) os = "ChromeOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let engine = "Unknown";
  if (/AppleWebKit/i.test(ua) && /Chrome|Chromium|Edg|OPR/i.test(ua)) engine = "Blink";
  else if (/AppleWebKit/i.test(ua)) engine = "WebKit";
  else if (/Gecko\/\d/i.test(ua) && /Firefox/i.test(ua)) engine = "Gecko";
  else if (/Trident/i.test(ua)) engine = "Trident";

  let deviceType = "Desktop";
  if (/bot|crawler|spider|slurp/i.test(ua)) deviceType = "Bot";
  else if (/tablet|ipad/i.test(ua)) deviceType = "Tablet";
  else if (/mobile|iphone|android/i.test(ua)) deviceType = "Mobile";

  return { browser, browserVersion, os, engine, deviceType };
}

export function UserAgentCheckerTool() {
  const [agentInput, setAgentInput] = useState("");
  const [status, setStatus] = useState("");
  const [environment, setEnvironment] = useState<{
    platform: string;
    language: string;
    languages: string;
    cookieEnabled: string;
    online: string;
    hardwareConcurrency: string;
    deviceMemory: string;
    maxTouchPoints: string;
  }>({
    platform: "Unknown",
    language: "Unknown",
    languages: "Unknown",
    cookieEnabled: "Unknown",
    online: "Unknown",
    hardwareConcurrency: "Unknown",
    deviceMemory: "Unknown",
    maxTouchPoints: "Unknown",
  });

  useEffect(() => {
    const nav = navigator as Navigator & { deviceMemory?: number };
    setAgentInput(nav.userAgent);
    setEnvironment({
      platform: nav.platform || "Unknown",
      language: nav.language || "Unknown",
      languages: nav.languages?.join(", ") || "Unknown",
      cookieEnabled: String(nav.cookieEnabled),
      online: String(nav.onLine),
      hardwareConcurrency: nav.hardwareConcurrency ? nav.hardwareConcurrency.toString() : "Unknown",
      deviceMemory: nav.deviceMemory ? `${nav.deviceMemory} GB` : "Unknown",
      maxTouchPoints: nav.maxTouchPoints ? nav.maxTouchPoints.toString() : "0",
    });
  }, []);

  const parsed = useMemo(() => parseUserAgentDetails(agentInput), [agentInput]);
  const payload = useMemo(
    () =>
      JSON.stringify(
        {
          userAgent: agentInput,
          ...parsed,
          ...environment,
        },
        null,
        2,
      ),
    [agentInput, environment, parsed],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Search}
        title="User agent checker"
        subtitle="Inspect browser, engine, OS, and device context for debugging analytics and compatibility."
      />
      <label className="field">
        <span>User agent string</span>
        <textarea value={agentInput} onChange={(event) => setAgentInput(event.target.value)} rows={5} />
      </label>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setAgentInput(navigator.userAgent);
            setStatus("Loaded current browser user agent.");
          }}
        >
          Load current UA
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(payload);
            setStatus(ok ? "Details copied as JSON." : "Unable to copy.");
          }}
        >
          <Copy size={15} />
          Copy JSON
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          { label: "Browser", value: `${parsed.browser} ${parsed.browserVersion}`.trim() },
          { label: "Engine", value: parsed.engine },
          { label: "Operating system", value: parsed.os },
          { label: "Device type", value: parsed.deviceType },
          { label: "Platform", value: environment.platform },
          { label: "Language", value: environment.language },
          { label: "Languages", value: environment.languages },
          { label: "CPU threads", value: environment.hardwareConcurrency },
          { label: "Device memory", value: environment.deviceMemory },
          { label: "Touch points", value: environment.maxTouchPoints },
          { label: "Cookie enabled", value: environment.cookieEnabled },
          { label: "Online status", value: environment.online },
        ]}
      />
    </section>
  );
}
