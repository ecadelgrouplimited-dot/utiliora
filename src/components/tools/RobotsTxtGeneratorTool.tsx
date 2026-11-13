"use client";

import {
  useCallback,
  useMemo,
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
  generateRobotsTxt,
} from "@/lib/text-tools";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  formatNumericValue,
  readTextFileWithLimit,
  splitNonEmptyLines,
} from "./shared";

function parseRobotsTxtInput(value: string): {
  userAgent: string;
  allowPaths: string[];
  disallowPaths: string[];
  crawlDelay: string;
  host: string;
  sitemaps: string[];
  customDirectives: string[];
} {
  const result = {
    userAgent: "*",
    allowPaths: [] as string[],
    disallowPaths: [] as string[],
    crawlDelay: "",
    host: "",
    sitemaps: [] as string[],
    customDirectives: [] as string[],
  };

  const lines = value.replace(/\r\n?/g, "\n").split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const colonIndex = trimmed.indexOf(":");
    if (colonIndex <= 0) {
      result.customDirectives.push(trimmed);
      continue;
    }
    const key = trimmed.slice(0, colonIndex).trim().toLowerCase();
    const directiveValue = trimmed.slice(colonIndex + 1).trim();
    if (!directiveValue) continue;

    if (key === "user-agent") {
      result.userAgent = directiveValue;
    } else if (key === "allow") {
      result.allowPaths.push(directiveValue);
    } else if (key === "disallow") {
      result.disallowPaths.push(directiveValue);
    } else if (key === "crawl-delay") {
      result.crawlDelay = directiveValue;
    } else if (key === "host") {
      result.host = directiveValue;
    } else if (key === "sitemap") {
      result.sitemaps.push(directiveValue);
    } else {
      result.customDirectives.push(trimmed);
    }
  }

  return result;
}

function normalizeRobotsPath(path: string): string {
  if (!path.trim()) return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

function evaluateRobotsPathDecision(
  path: string,
  allowPaths: string[],
  disallowPaths: string[],
): { decision: "Allowed" | "Blocked"; matchedAllow?: string; matchedDisallow?: string } {
  const normalizedPath = normalizeRobotsPath(path.trim());
  const matchedAllow = allowPaths
    .map((rule) => normalizeRobotsPath(rule.trim()))
    .filter((rule) => normalizedPath.startsWith(rule))
    .sort((left, right) => right.length - left.length)[0];

  const matchedDisallow = disallowPaths
    .map((rule) => normalizeRobotsPath(rule.trim()))
    .filter((rule) => normalizedPath.startsWith(rule))
    .sort((left, right) => right.length - left.length)[0];

  if (!matchedDisallow) {
    return { decision: "Allowed", matchedAllow };
  }
  if (!matchedAllow) {
    return { decision: "Blocked", matchedDisallow };
  }
  if (matchedAllow.length >= matchedDisallow.length) {
    return { decision: "Allowed", matchedAllow, matchedDisallow };
  }
  return { decision: "Blocked", matchedAllow, matchedDisallow };
}

export function RobotsTxtGeneratorTool() {
  const [userAgent, setUserAgent] = useState("*");
  const [allowPaths, setAllowPaths] = useState("/");
  const [disallowPaths, setDisallowPaths] = useState("");
  const [crawlDelay, setCrawlDelay] = useState("");
  const [host, setHost] = useState("utiliora.com");
  const [sitemaps, setSitemaps] = useState("https://utiliora.com/sitemap.xml");
  const [customDirectives, setCustomDirectives] = useState("");
  const [testPath, setTestPath] = useState("/private/dashboard");
  const [status, setStatus] = useState("");
  const customDirectiveLines = useMemo(() => splitNonEmptyLines(customDirectives), [customDirectives]);

  const output = useMemo(() => {
    const crawlDelayValue = Number.parseInt(crawlDelay, 10);
    const generated = generateRobotsTxt({
      userAgent,
      allowPaths: splitNonEmptyLines(allowPaths),
      disallowPaths: splitNonEmptyLines(disallowPaths),
      crawlDelay: Number.isFinite(crawlDelayValue) ? crawlDelayValue : null,
      host,
      sitemapUrls: splitNonEmptyLines(sitemaps),
    });
    if (!customDirectiveLines.length) return generated;
    return `${generated}\n${customDirectiveLines.join("\n")}`;
  }, [allowPaths, crawlDelay, customDirectiveLines, disallowPaths, host, sitemaps, userAgent]);

  const pathTestResult = useMemo(
    () => evaluateRobotsPathDecision(testPath, splitNonEmptyLines(allowPaths), splitNonEmptyLines(disallowPaths)),
    [allowPaths, disallowPaths, testPath],
  );

  const handleUpload = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const raw = await readTextFileWithLimit(file);
      const parsed = parseRobotsTxtInput(raw);
      setUserAgent(parsed.userAgent || "*");
      setAllowPaths(parsed.allowPaths.length ? parsed.allowPaths.join("\n") : "/");
      setDisallowPaths(parsed.disallowPaths.join("\n"));
      setCrawlDelay(parsed.crawlDelay);
      setHost(parsed.host);
      setSitemaps(parsed.sitemaps.join("\n"));
      setCustomDirectives(parsed.customDirectives.join("\n"));
      setStatus(`Imported robots directives from ${file.name}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not import robots.txt file.");
    }
  }, []);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Search}
        title="Robots.txt generator"
        subtitle="Build crawl directives with allow/disallow rules plus host and sitemap lines."
      />
      <div className="field-grid">
        <label className="field">
          <span>User-agent</span>
          <input type="text" value={userAgent} onChange={(event) => setUserAgent(event.target.value)} />
        </label>
        <label className="field">
          <span>Crawl delay (optional)</span>
          <input type="number" min={1} step={1} value={crawlDelay} onChange={(event) => setCrawlDelay(event.target.value)} />
        </label>
        <label className="field">
          <span>Host (optional)</span>
          <input type="text" value={host} onChange={(event) => setHost(event.target.value)} />
        </label>
      </div>
      <div className="field-grid">
        <label className="field">
          <span>Allow paths (one per line)</span>
          <textarea value={allowPaths} onChange={(event) => setAllowPaths(event.target.value)} rows={5} />
        </label>
        <label className="field">
          <span>Disallow paths (one per line)</span>
          <textarea value={disallowPaths} onChange={(event) => setDisallowPaths(event.target.value)} rows={5} />
        </label>
      </div>
      <label className="field">
        <span>Sitemap URLs (one per line)</span>
        <textarea value={sitemaps} onChange={(event) => setSitemaps(event.target.value)} rows={3} />
      </label>
      <label className="field">
        <span>Custom directives (optional, one per line)</span>
        <textarea value={customDirectives} onChange={(event) => setCustomDirectives(event.target.value)} rows={3} />
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Import robots.txt file</span>
          <input type="file" accept=".txt,.robots" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
        </label>
        <label className="field">
          <span>Test path against rules</span>
          <input type="text" value={testPath} onChange={(event) => setTestPath(event.target.value)} placeholder="/private/dashboard" />
          <small className="supporting-text">
            Decision: {pathTestResult.decision}
            {pathTestResult.matchedDisallow ? ` | Disallow: ${pathTestResult.matchedDisallow}` : ""}
            {pathTestResult.matchedAllow ? ` | Allow: ${pathTestResult.matchedAllow}` : ""}
          </small>
        </label>
      </div>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setStatus(ok ? "robots.txt copied." : "Nothing to copy.");
            if (ok) {
              trackEvent("tool_robots_txt_copy", {
                allowCount: splitNonEmptyLines(allowPaths).length,
                disallowCount: splitNonEmptyLines(disallowPaths).length,
              });
            }
          }}
        >
          <Copy size={15} />
          Copy robots.txt
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            downloadTextFile("robots.txt", output, "text/plain;charset=utf-8;");
            trackEvent("tool_robots_txt_download", { hasHost: Boolean(host.trim()) });
          }}
        >
          <Download size={15} />
          Download robots.txt
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Allow rules", value: splitNonEmptyLines(allowPaths).length.toString() },
          { label: "Disallow rules", value: splitNonEmptyLines(disallowPaths).length.toString() },
          { label: "Sitemap lines", value: splitNonEmptyLines(sitemaps).length.toString() },
          { label: "Custom directives", value: formatNumericValue(customDirectiveLines.length) },
          { label: "Path test result", value: pathTestResult.decision },
        ]}
      />
      <label className="field">
        <span>Generated robots.txt</span>
        <textarea value={output} readOnly rows={10} />
      </label>
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
