"use client";

import { useMemo, useState } from "react";
import { Code2, Copy, Regex, Sparkles } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { ResultList, ToolHeading, copyTextToClipboard } from "./shared";

interface RegexPreset {
  label: string;
  pattern: string;
  flags: string;
  sample: string;
  description: string;
}

const REGEX_PRESETS: RegexPreset[] = [
  {
    label: "Email Address",
    pattern: "([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})",
    flags: "gm",
    sample: "Contact support@utiliora.cloud or sales.team+vip@example.co.uk for details.",
    description: "Captures username and domain from standard email addresses.",
  },
  {
    label: "URL / HTTPS Link",
    pattern: "https?:\\/\\/([\\w.-]+)(?:\\/([\\w./?%&=-]*))?",
    flags: "gi",
    sample: "Visit https://www.utiliora.cloud/developer-tools/regex-tester?ref=search or http://localhost:3000/api",
    description: "Matches HTTP/HTTPS URLs and extracts host and path.",
  },
  {
    label: "IPv4 Address",
    pattern: "\\b(?:(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.){3}(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\b",
    flags: "g",
    sample: "Server IPs: 192.168.1.1, 10.0.0.254, 72.62.185.212, and invalid 999.1.1.1",
    description: "Matches valid IPv4 octets (0-255).",
  },
  {
    label: "ISO Date (YYYY-MM-DD)",
    pattern: "\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])\\b",
    flags: "g",
    sample: "Release dates: 2026-03-10, 2026-11-15, and invalid 2026-15-99.",
    description: "Matches YYYY-MM-DD dates using named capture groups.",
  },
  {
    label: "HEX Color Code",
    pattern: "#(?:[0-9a-fA-F]{3}){1,2}\\b",
    flags: "gi",
    sample: "Brand palette: #174f86, #0f3a64, #fff, and #f6f7f8.",
    description: "Matches 3-digit and 6-digit CSS hex colors.",
  },
  {
    label: "UUID v4",
    pattern: "\\b[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b",
    flags: "gi",
    sample: "Session ID: 6b198acd-f1b0-43bd-883c-aa08c1ad2340",
    description: "Matches standard RFC 4122 v4 UUIDs.",
  },
  {
    label: "HTML Tags",
    pattern: "<\\/?([a-zA-Z][a-zA-Z0-9-]*)\\b[^>]*>",
    flags: "g",
    sample: '<div class="card"><h1>Hello World</h1><p>Paragraph text</p></div>',
    description: "Matches opening and closing HTML tags and captures tag names.",
  },
];

interface MatchDetail {
  index: number;
  fullMatch: string;
  start: number;
  end: number;
  groups: string[];
  namedGroups: Record<string, string>;
}

export function RegexTesterTool() {
  const [pattern, setPattern] = useState(REGEX_PRESETS[0].pattern);
  const [flags, setFlags] = useState(REGEX_PRESETS[0].flags);
  const [testString, setTestString] = useState(REGEX_PRESETS[0].sample);
  const [replaceWith, setReplaceWith] = useState("[$1 at $2]");
  const [codeLang, setCodeLang] = useState<"js" | "python" | "go">("js");
  const [copyStatus, setCopyStatus] = useState("");

  const toggleFlag = (flag: string) => {
    setFlags((current) => (current.includes(flag) ? current.replace(flag, "") : `${current}${flag}`));
  };

  const analysis = useMemo(() => {
    if (!pattern) {
      return {
        ok: true as const,
        matches: [] as MatchDetail[],
        replaced: testString,
        error: null as string | null,
      };
    }

    try {
      const safeFlags = Array.from(new Set(flags.split("").filter((f) => "gimsuy".includes(f)))).join("");
      const regex = new RegExp(pattern, safeFlags);
      const matches: MatchDetail[] = [];

      if (safeFlags.includes("g")) {
        let match: RegExpExecArray | null;
        let safetyCounter = 0;
        while ((match = regex.exec(testString)) !== null && safetyCounter < 500) {
          safetyCounter += 1;
          matches.push({
            index: matches.length + 1,
            fullMatch: match[0],
            start: match.index,
            end: match.index + match[0].length,
            groups: match.slice(1).map((g) => g ?? ""),
            namedGroups: match.groups ? { ...match.groups } : {},
          });
          if (match[0].length === 0) {
            regex.lastIndex += 1;
          }
        }
      } else {
        const match = regex.exec(testString);
        if (match) {
          matches.push({
            index: 1,
            fullMatch: match[0],
            start: match.index,
            end: match.index + match[0].length,
            groups: match.slice(1).map((g) => g ?? ""),
            namedGroups: match.groups ? { ...match.groups } : {},
          });
        }
      }

      const replaced = testString.replace(new RegExp(pattern, safeFlags), replaceWith);

      return {
        ok: true as const,
        matches,
        replaced,
        error: null as string | null,
      };
    } catch (error) {
      return {
        ok: false as const,
        matches: [] as MatchDetail[],
        replaced: testString,
        error: error instanceof Error ? error.message : "Invalid regular expression.",
      };
    }
  }, [flags, pattern, replaceWith, testString]);

  const codeSnippet = useMemo(() => {
    const escaped = pattern.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    if (codeLang === "python") {
      return `import re\n\npattern = re.compile(r"""${pattern}""")\nmatches = pattern.findall("""${testString.replace(/"""/g, '\\"\\"\\"')}""")\nprint(matches)`;
    }
    if (codeLang === "go") {
      return `package main\n\nimport (\n\t"fmt"\n\t"regexp"\n)\n\nfunc main() {\n\tre := regexp.MustCompile(\`${pattern}\`)\n\tmatches := re.FindAllStringSubmatch("${escaped}", -1)\n\tfmt.Println(matches)\n}`;
    }
    return `const regex = /${pattern}/${flags};\nconst matches = [...${JSON.stringify(testString)}.matchAll(regex)];\nconsole.log(matches);`;
  }, [codeLang, flags, pattern, testString]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Regex}
        title="Regex Tester & Debugger"
        subtitle="Test regular expressions in real time with capture group inspection, replacement preview, and ready-to-copy code."
      />

      <div className="preset-row">
        <span className="supporting-text">Common patterns:</span>
        {REGEX_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="chip-button"
            title={preset.description}
            onClick={() => {
              setPattern(preset.pattern);
              setFlags(preset.flags);
              setTestString(preset.sample);
              trackEvent("tool_regex_preset", { label: preset.label });
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="field-grid">
        <label className="field">
          <span>Regular Expression Pattern (without surrounding slashes)</span>
          <input
            type="text"
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            placeholder="e.g. ([a-z0-9._%+-]+)@([a-z0-9.-]+\.[a-z]{2,})"
          />
        </label>
        <label className="field">
          <span>Flags (g, i, m, s, u)</span>
          <input
            type="text"
            value={flags}
            onChange={(event) => setFlags(event.target.value)}
            placeholder="gm"
          />
        </label>
      </div>

      <div className="button-row">
        {[
          { flag: "g", label: "g (global)" },
          { flag: "i", label: "i (case-insensitive)" },
          { flag: "m", label: "m (multiline)" },
          { flag: "s", label: "s (dotAll)" },
          { flag: "u", label: "u (unicode)" },
        ].map((item) => (
          <button
            key={item.flag}
            type="button"
            className={`chip-button ${flags.includes(item.flag) ? "active" : ""}`}
            onClick={() => toggleFlag(item.flag)}
          >
            {flags.includes(item.flag) ? "✓ " : ""}
            {item.label}
          </button>
        ))}
      </div>

      {!analysis.ok && analysis.error ? (
        <p className="error-text" role="alert">
          Regex syntax error: {analysis.error}
        </p>
      ) : null}

      <label className="field">
        <span>Test String</span>
        <textarea
          value={testString}
          onChange={(event) => setTestString(event.target.value)}
          rows={5}
          placeholder="Paste text to test against your regular expression..."
        />
      </label>

      <ResultList
        rows={[
          { label: "Status", value: analysis.ok ? "Valid Pattern" : "Syntax Error" },
          { label: "Total Matches", value: `${analysis.matches.length}` },
          { label: "Active Expression", value: `/${pattern}/${flags}` },
        ]}
      />

      {analysis.matches.length > 0 ? (
        <div className="mini-panel">
          <h3>Match &amp; Capture Group Breakdown</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Full Match ($&amp;)</th>
                  <th>Position</th>
                  <th>Capture Groups ($1, $2...)</th>
                  <th>Named Groups</th>
                </tr>
              </thead>
              <tbody>
                {analysis.matches.map((match) => (
                  <tr key={`${match.index}-${match.start}`}>
                    <td>{match.index}</td>
                    <td>
                      <code>{match.fullMatch}</code>
                    </td>
                    <td>
                      {match.start}–{match.end}
                    </td>
                    <td>
                      {match.groups.length
                        ? match.groups.map((g, i) => `$${i + 1}: "${g}"`).join(", ")
                        : "—"}
                    </td>
                    <td>
                      {Object.keys(match.namedGroups).length
                        ? Object.entries(match.namedGroups)
                            .map(([k, v]) => `${k}: "${v}"`)
                            .join(", ")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="mini-panel">
        <h3 className="mini-heading">
          <Sparkles size={15} />
          Replace Preview (Supports $1, $2, $&amp;, $&lt;name&gt;)
        </h3>
        <label className="field">
          <span>Replacement string</span>
          <input
            type="text"
            value={replaceWith}
            onChange={(event) => setReplaceWith(event.target.value)}
            placeholder="e.g. [$1]"
          />
        </label>
        <label className="field">
          <span>Result after replace</span>
          <textarea value={analysis.replaced} readOnly rows={4} />
        </label>
        <div className="button-row">
          <button
            className="action-button secondary"
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(analysis.replaced);
              setCopyStatus(ok ? "Replaced output copied." : "Copy failed.");
            }}
          >
            <Copy size={15} />
            Copy replaced text
          </button>
        </div>
      </div>

      <div className="mini-panel">
        <div className="panel-head">
          <h3 className="mini-heading">
            <Code2 size={15} />
            Code Generator
          </h3>
          <div className="button-row">
            {(["js", "python", "go"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                className="chip-button"
                onClick={() => setCodeLang(lang)}
              >
                {lang === "js" ? "JavaScript / TS" : lang === "python" ? "Python" : "Go"}
              </button>
            ))}
          </div>
        </div>
        <textarea value={codeSnippet} readOnly rows={6} />
        <div className="button-row">
          <button
            className="action-button secondary"
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(codeSnippet);
              setCopyStatus(ok ? "Code snippet copied." : "Copy failed.");
            }}
          >
            <Copy size={15} />
            Copy code
          </button>
        </div>
      </div>

      {copyStatus ? <p className="supporting-text">{copyStatus}</p> : null}
    </section>
  );
}
