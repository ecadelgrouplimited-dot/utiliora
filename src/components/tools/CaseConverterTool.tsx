"use client";

import { useCallback, useMemo, useState } from "react";
import { CaseSensitive, Copy, Download, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { countCharacters, countSentences, countWords, estimateReadingMinutes } from "@/lib/text-tools";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

const MINOR_TITLE_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "from",
  "in",
  "into",
  "nor",
  "of",
  "on",
  "onto",
  "or",
  "over",
  "per",
  "so",
  "the",
  "to",
  "up",
  "via",
  "with",
  "yet",
]);

function splitWordsForIdentifier(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-./]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function toSmartTitleCase(text: string): string {
  return text
    .split(/(\r?\n)/)
    .map((line) => {
      const tokens = line.split(/(\s+)/);
      const wordIndices = tokens
        .map((tok, idx) => (/\S/.test(tok) ? idx : -1))
        .filter((idx) => idx >= 0);
      const firstIdx = wordIndices[0] ?? -1;
      const lastIdx = wordIndices[wordIndices.length - 1] ?? -1;

      return tokens
        .map((token, idx) => {
          if (!/\S/.test(token)) return token;
          const lower = token.toLowerCase();
          if (idx !== firstIdx && idx !== lastIdx && MINOR_TITLE_WORDS.has(lower)) {
            return lower;
          }
          return lower.replace(/(^|[-'"([/])(\p{L})/gu, (_, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`);
        })
        .join("");
    })
    .join("");
}

function toSentenceCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^\s*\p{L}|[.!?]\s+\p{L}|\n\s*\p{L})/gu, (match) => match.toUpperCase());
}

function toCapitalizeEveryWord(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^|[\s\-/("'])(\p{L})/gu, (_, sep: string, char: string) => `${sep}${char.toUpperCase()}`);
}

function toCamelCase(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const words = splitWordsForIdentifier(line);
      if (!words.length) return "";
      return words
        .map((word, index) => {
          const lower = word.toLowerCase();
          return index === 0 ? lower : lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join("");
    })
    .join("\n");
}

function toPascalCase(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) =>
      splitWordsForIdentifier(line)
        .map((word) => {
          const lower = word.toLowerCase();
          return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join(""),
    )
    .join("\n");
}

function toDelimitedCase(text: string, delimiter: string, upper = false): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const joined = splitWordsForIdentifier(line)
        .map((word) => (upper ? word.toUpperCase() : word.toLowerCase()))
        .join(delimiter);
      return joined;
    })
    .join("\n");
}

function toAlternatingCase(text: string): string {
  let toggle = false;
  let result = "";
  for (const ch of text) {
    if (/\p{L}/u.test(ch)) {
      result += toggle ? ch.toUpperCase() : ch.toLowerCase();
      toggle = !toggle;
    } else {
      result += ch;
    }
  }
  return result;
}

function toInverseCase(text: string): string {
  let result = "";
  for (const ch of text) {
    const upper = ch.toUpperCase();
    const lower = ch.toLowerCase();
    result += ch === upper && ch !== lower ? lower : upper;
  }
  return result;
}

type CaseMode =
  | "sentence"
  | "lower"
  | "upper"
  | "title"
  | "capitalize"
  | "camel"
  | "pascal"
  | "snake"
  | "kebab"
  | "constant"
  | "dot"
  | "alternating"
  | "inverse";

const CASE_BUTTONS: Array<{ mode: CaseMode; label: string; example: string }> = [
  { mode: "sentence", label: "Sentence case", example: "The quick brown fox." },
  { mode: "lower", label: "lowercase", example: "the quick brown fox" },
  { mode: "upper", label: "UPPERCASE", example: "THE QUICK BROWN FOX" },
  { mode: "title", label: "Title Case (Smart)", example: "The Quick Brown Fox in the Park" },
  { mode: "capitalize", label: "Capitalized Case", example: "The Quick Brown Fox In The Park" },
  { mode: "camel", label: "camelCase", example: "theQuickBrownFox" },
  { mode: "pascal", label: "PascalCase", example: "TheQuickBrownFox" },
  { mode: "snake", label: "snake_case", example: "the_quick_brown_fox" },
  { mode: "kebab", label: "kebab-case", example: "the-quick-brown-fox" },
  { mode: "constant", label: "CONSTANT_CASE", example: "THE_QUICK_BROWN_FOX" },
  { mode: "dot", label: "dot.case", example: "the.quick.brown.fox" },
  { mode: "alternating", label: "aLtErNaTiNg cAsE", example: "tHe qUiCk bRoWn fOx" },
  { mode: "inverse", label: "iNVERSE cASE", example: "tHE QUICK BROWN FOX" },
];

export function CaseConverterTool() {
  const [text, setText] = useState(
    "Welcome to Utiliora Case Converter & Text Cleaner.\nConvert headlines, code identifiers, or messy copied paragraphs in one click.",
  );
  const [history, setHistory] = useState<string[]>([]);
  const [status, setStatus] = useState("");

  const pushHistory = useCallback((previous: string) => {
    setHistory((current) => [previous, ...current.filter((item) => item !== previous)].slice(0, 10));
  }, []);

  const applyCase = useCallback(
    (mode: CaseMode) => {
      if (!text) return;
      pushHistory(text);
      let next = text;
      switch (mode) {
        case "sentence":
          next = toSentenceCase(text);
          break;
        case "lower":
          next = text.toLowerCase();
          break;
        case "upper":
          next = text.toUpperCase();
          break;
        case "title":
          next = toSmartTitleCase(text);
          break;
        case "capitalize":
          next = toCapitalizeEveryWord(text);
          break;
        case "camel":
          next = toCamelCase(text);
          break;
        case "pascal":
          next = toPascalCase(text);
          break;
        case "snake":
          next = toDelimitedCase(text, "_", false);
          break;
        case "kebab":
          next = toDelimitedCase(text, "-", false);
          break;
        case "constant":
          next = toDelimitedCase(text, "_", true);
          break;
        case "dot":
          next = toDelimitedCase(text, ".", false);
          break;
        case "alternating":
          next = toAlternatingCase(text);
          break;
        case "inverse":
          next = toInverseCase(text);
          break;
      }
      setText(next);
      setStatus(`Converted to ${CASE_BUTTONS.find((b) => b.mode === mode)?.label ?? mode}.`);
      trackEvent("tool_case_convert", { mode });
    },
    [pushHistory, text],
  );

  const cleanText = useCallback(
    (action: "trim-spaces" | "remove-empty-lines" | "dedupe-lines" | "strip-html" | "sort-az" | "reverse-lines") => {
      if (!text) return;
      pushHistory(text);
      let next = text;
      if (action === "trim-spaces") {
        next = text
          .split(/\r?\n/)
          .map((line) => line.replace(/\s+/g, " ").trim())
          .join("\n");
        setStatus("Removed extra spaces and trimmed every line.");
      } else if (action === "remove-empty-lines") {
        next = text
          .split(/\r?\n/)
          .filter((line) => line.trim().length > 0)
          .join("\n");
        setStatus("Removed all blank lines.");
      } else if (action === "dedupe-lines") {
        const seen = new Set<string>();
        const unique: string[] = [];
        for (const line of text.split(/\r?\n/)) {
          if (!seen.has(line)) {
            seen.add(line);
            unique.push(line);
          }
        }
        next = unique.join("\n");
        setStatus("Removed duplicate lines.");
      } else if (action === "strip-html") {
        next = text.replace(/<[^>]*>/g, "");
        setStatus("Stripped HTML tags.");
      } else if (action === "sort-az") {
        next = text
          .split(/\r?\n/)
          .sort((a, b) => a.localeCompare(b))
          .join("\n");
        setStatus("Sorted lines A to Z.");
      } else if (action === "reverse-lines") {
        next = text.split(/\r?\n/).reverse().join("\n");
        setStatus("Reversed line order.");
      }
      setText(next);
      trackEvent("tool_case_clean", { action });
    },
    [pushHistory, text],
  );

  const handleUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        pushHistory(text);
        setText(normalizeUploadedText(raw));
        setStatus(`Loaded ${file.name}.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not read file.");
      }
    },
    [pushHistory, text],
  );

  const stats = useMemo(() => {
    const words = countWords(text);
    const charsWithSpaces = countCharacters(text, true);
    const charsNoSpaces = countCharacters(text, false);
    const lines = text ? text.split(/\r?\n/).length : 0;
    const sentences = countSentences(text);
    const readingMins = estimateReadingMinutes(words);
    return { words, charsWithSpaces, charsNoSpaces, lines, sentences, readingMins };
  }, [text]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={CaseSensitive}
        title="Case converter & text cleaner"
        subtitle="Transform text between 13 writing and developer naming conventions, clean whitespace, and deduplicate lines."
      />

      <label className="field">
        <span>Your text</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={9}
          placeholder="Paste or type your text here..."
        />
      </label>

      <div className="mini-panel">
        <h3>1-Click case conversions</h3>
        <div className="button-row">
          {CASE_BUTTONS.map((btn) => (
            <button
              key={btn.mode}
              type="button"
              className="action-button secondary"
              title={`Example: ${btn.example}`}
              onClick={() => applyCase(btn.mode)}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mini-panel">
        <h3 className="mini-heading">
          <Sparkles size={15} />
          Text cleanup &amp; line tools
        </h3>
        <div className="button-row">
          <button className="action-button secondary" type="button" onClick={() => cleanText("trim-spaces")}>
            Remove extra spaces
          </button>
          <button className="action-button secondary" type="button" onClick={() => cleanText("remove-empty-lines")}>
            Remove empty lines
          </button>
          <button className="action-button secondary" type="button" onClick={() => cleanText("dedupe-lines")}>
            Remove duplicate lines
          </button>
          <button className="action-button secondary" type="button" onClick={() => cleanText("strip-html")}>
            Strip HTML tags
          </button>
          <button className="action-button secondary" type="button" onClick={() => cleanText("sort-az")}>
            Sort lines A–Z
          </button>
          <button className="action-button secondary" type="button" onClick={() => cleanText("reverse-lines")}>
            Reverse line order
          </button>
        </div>
      </div>

      <div className="button-row">
        <button
          className="action-button"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(text);
            setStatus(ok ? "Converted text copied to clipboard." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy text
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("converted-text.txt", text)}
        >
          <Download size={15} />
          Download .txt
        </button>
        {history.length > 0 ? (
          <button
            className="action-button secondary"
            type="button"
            onClick={() => {
              const [prev, ...rest] = history;
              if (prev !== undefined) {
                setText(prev);
                setHistory(rest);
                setStatus("Restored previous text version.");
              }
            }}
          >
            <RefreshCw size={15} />
            Undo ({history.length})
          </button>
        ) : null}
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            pushHistory(text);
            setText("");
            setStatus("Cleared text.");
          }}
        >
          <Trash2 size={15} />
          Clear
        </button>
      </div>

      <label className="field">
        <span>Upload text file (.txt, .md, .csv)</span>
        <input
          type="file"
          accept=".txt,.md,.csv,.json,.html"
          onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)}
        />
      </label>

      {status ? (
        <p className="supporting-text" role="status">
          {status}
        </p>
      ) : null}

      <ResultList
        rows={[
          { label: "Words", value: `${stats.words}` },
          { label: "Characters (with spaces)", value: `${stats.charsWithSpaces}` },
          { label: "Characters (no spaces)", value: `${stats.charsNoSpaces}` },
          { label: "Lines", value: `${stats.lines}` },
          { label: "Sentences", value: `${stats.sentences}` },
          { label: "Reading Time", value: `${stats.readingMins} min` },
        ]}
      />
    </section>
  );
}
