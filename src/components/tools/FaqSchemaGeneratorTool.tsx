"use client";

import {
  useCallback,
  useMemo,
  useState,
} from "react";
import {
  Code2,
  Copy,
  Download,
} from "lucide-react";
import {
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  copyTextToClipboard,
  downloadCsv,
  downloadTextFile,
  formatNumericValue,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

interface FaqSchemaPair {
  question: string;
  answer: string;
}

function parseFaqSchemaPairs(raw: string): FaqSchemaPair[] {
  const blocks = raw
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const pairs: FaqSchemaPair[] = [];
  blocks.forEach((block) => {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) return;

    const questionLine = lines.find((line) => /^q(uestion)?\s*:/i.test(line));
    const answerLine = lines.find((line) => /^a(nswer)?\s*:/i.test(line));

    let question = "";
    let answer = "";

    if (questionLine && answerLine) {
      question = questionLine.replace(/^q(uestion)?\s*:/i, "").trim();
      answer = answerLine.replace(/^a(nswer)?\s*:/i, "").trim();
    } else if (lines.length === 1 && lines[0].includes("|")) {
      const [left, ...rest] = lines[0].split("|");
      question = left?.trim() ?? "";
      answer = rest.join("|").trim();
    } else {
      question = lines[0] ?? "";
      answer = lines.slice(1).join(" ").trim();
    }

    if (!question || !answer) return;
    pairs.push({ question, answer });
  });

  return pairs.slice(0, 60);
}

function normalizeFaqSchemaUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const normalized = /^[a-zA-Z][\w+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

export function FaqSchemaGeneratorTool() {
  const [pageUrl, setPageUrl] = useState("https://utiliora.cloud/faq");
  const [pageName, setPageName] = useState("Frequently Asked Questions");
  const [faqInput, setFaqInput] = useState(
    "Question: What is Utiliora?\nAnswer: Utiliora is a browser-based toolkit for fast productivity, SEO, and conversion workflows.\n\nQuestion: Is Utiliora free to use?\nAnswer: Core tools are free, with no paid API requirement for most workflows.",
  );
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("append");
  const [status, setStatus] = useState("Build FAQPage schema from question-answer pairs and export JSON-LD.");

  const parsedPairs = useMemo(() => parseFaqSchemaPairs(faqInput), [faqInput]);
  const normalizedPageUrl = useMemo(() => normalizeFaqSchemaUrl(pageUrl), [pageUrl]);

  const duplicateQuestions = useMemo(() => {
    const counts = new Map<string, number>();
    parsedPairs.forEach((pair) => {
      const key = pair.question.toLowerCase().replace(/\s+/g, " ").trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return [...counts.entries()]
      .filter(([, count]) => count > 1)
      .map(([question]) => question);
  }, [parsedPairs]);

  const schemaObject = useMemo(() => {
    const mainEntity = parsedPairs.map((pair) => ({
      "@type": "Question",
      name: pair.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: pair.answer,
      },
    }));

    const payload: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity,
    };
    if (normalizedPageUrl) payload.url = normalizedPageUrl;
    if (pageName.trim()) payload.name = pageName.trim();
    return payload;
  }, [normalizedPageUrl, pageName, parsedPairs]);

  const schemaJson = useMemo(() => JSON.stringify(schemaObject, null, 2), [schemaObject]);
  const scriptTag = useMemo(
    () => `<script type="application/ld+json">\n${schemaJson}\n</script>`,
    [schemaJson],
  );

  const handleUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const normalized = normalizeUploadedText(raw);
        const nextInput =
          uploadMode === "replace" || !faqInput.trim()
            ? normalized
            : `${faqInput.trimEnd()}\n\n${normalized.trimStart()}`;
        setFaqInput(nextInput);
        setStatus(`Loaded FAQ entries from ${file.name}.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not import FAQ file.");
      }
    },
    [faqInput, uploadMode],
  );

  const csvRows = useMemo(
    () => parsedPairs.map((pair) => [pair.question, pair.answer]),
    [parsedPairs],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Code2}
        title="FAQ schema generator"
        subtitle="Generate valid FAQPage JSON-LD from question-answer content for rich result eligibility."
      />
      <div className="field-grid">
        <label className="field">
          <span>Page URL (optional)</span>
          <input
            type="text"
            value={pageUrl}
            onChange={(event) => setPageUrl(event.target.value)}
            placeholder="https://example.com/faq"
          />
        </label>
        <label className="field">
          <span>Schema name (optional)</span>
          <input
            type="text"
            value={pageName}
            onChange={(event) => setPageName(event.target.value)}
            placeholder="Frequently Asked Questions"
          />
        </label>
      </div>

      <label className="field">
        <span>FAQ entries (Question/Answer blocks, or `question|answer`)</span>
        <textarea
          value={faqInput}
          onChange={(event) => setFaqInput(event.target.value)}
          rows={12}
          placeholder={"Question: What is this?\nAnswer: This is an FAQ schema generator.\n\nQuestion: Is this free?\nAnswer: Yes."}
        />
      </label>

      <div className="field-grid">
        <label className="field">
          <span>Import FAQ file</span>
          <input type="file" accept=".txt,.md,.csv" onChange={(event) => void handleUpload(event.target.files?.[0] ?? null)} />
        </label>
        <label className="field">
          <span>Import behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="append">Append imported content</option>
            <option value="replace">Replace current content</option>
          </select>
        </label>
      </div>

      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(schemaJson);
            setStatus(ok ? "FAQ JSON-LD copied." : "Nothing to copy.");
          }}
          disabled={!parsedPairs.length}
        >
          <Copy size={15} />
          Copy JSON-LD
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(scriptTag);
            setStatus(ok ? "Script tag copied." : "Nothing to copy.");
          }}
          disabled={!parsedPairs.length}
        >
          <Copy size={15} />
          Copy script tag
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("faq-schema.json", schemaJson, "application/ld+json;charset=utf-8;")}
          disabled={!parsedPairs.length}
        >
          <Download size={15} />
          JSON
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("faq-schema.html", scriptTag, "text/html;charset=utf-8;")}
          disabled={!parsedPairs.length}
        >
          <Download size={15} />
          Script HTML
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadCsv("faq-schema-entries.csv", ["Question", "Answer"], csvRows)}
          disabled={!parsedPairs.length}
        >
          <Download size={15} />
          CSV
        </button>
      </div>

      <p className="supporting-text">{status}</p>

      <ResultList
        rows={[
          { label: "FAQ pairs parsed", value: formatNumericValue(parsedPairs.length) },
          { label: "Duplicate questions", value: formatNumericValue(duplicateQuestions.length) },
          { label: "JSON length", value: formatNumericValue(schemaJson.length), hint: "characters" },
          { label: "Page URL valid", value: pageUrl.trim() ? (normalizedPageUrl ? "Yes" : "No") : "Optional" },
        ]}
      />

      {duplicateQuestions.length ? (
        <div className="mini-panel">
          <h3>Duplicate question warnings</h3>
          <ul className="plain-list">
            {duplicateQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {parsedPairs.length ? (
        <div className="mini-panel">
          <h3>Parsed FAQ preview</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Question</th>
                  <th>Answer</th>
                </tr>
              </thead>
              <tbody>
                {parsedPairs.map((pair, index) => (
                  <tr key={`${pair.question}-${index}`}>
                    <td>{index + 1}</td>
                    <td>{pair.question}</td>
                    <td>{pair.answer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <label className="field">
        <span>Generated FAQ JSON-LD</span>
        <textarea value={schemaJson} rows={16} readOnly />
      </label>
      <label className="field">
        <span>HTML script tag</span>
        <textarea value={scriptTag} rows={10} readOnly />
      </label>
    </section>
  );
}
