"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  FileText,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  countWords,
  generateLoremIpsum,
} from "@/lib/text-tools";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  formatNumericValue,
} from "./shared";

export function LoremIpsumTool() {
  const [paragraphs, setParagraphs] = useState(3);
  const [format, setFormat] = useState<"plain" | "html" | "markdown-list">("plain");
  const [status, setStatus] = useState("");
  const [output, setOutput] = useState(generateLoremIpsum(3));

  const applyFormat = (raw: string, selectedFormat: "plain" | "html" | "markdown-list"): string => {
    const blocks = raw
      .split(/\n\s*\n/)
      .map((segment) => segment.trim())
      .filter(Boolean);
    if (!blocks.length) {
      return "";
    }
    if (selectedFormat === "html") {
      return blocks.map((segment) => `<p>${segment}</p>`).join("\n");
    }
    if (selectedFormat === "markdown-list") {
      return blocks.map((segment) => `- ${segment}`).join("\n");
    }
    return blocks.join("\n\n");
  };

  const generate = useCallback(() => {
    const chosenParagraphs = Math.min(20, Math.max(1, paragraphs));
    const raw = generateLoremIpsum(chosenParagraphs);
    setOutput(applyFormat(raw, format));
    setStatus(`Generated ${chosenParagraphs} paragraph${chosenParagraphs === 1 ? "" : "s"} in ${format} format.`);
    trackEvent("tool_lorem_generate", { paragraphs: chosenParagraphs, format });
  }, [format, paragraphs]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={FileText}
        title="Lorem Ipsum generator"
        subtitle="Generate placeholder copy in plain text, HTML paragraph, or markdown-list formats."
      />
      <div className="field-grid">
        <label className="field">
          <span>Paragraphs</span>
          <input
            type="number"
            min={1}
            max={20}
            value={paragraphs}
            onChange={(event) => setParagraphs(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Output format</span>
          <select value={format} onChange={(event) => setFormat(event.target.value as typeof format)}>
            <option value="plain">Plain text</option>
            <option value="html">HTML paragraphs</option>
            <option value="markdown-list">Markdown list</option>
          </select>
        </label>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" onClick={generate}>
          Generate text
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setStatus(ok ? "Output copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy output
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile(format === "html" ? "lorem-ipsum.html" : "lorem-ipsum.txt", output)}
        >
          <Download size={15} />
          Download
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Paragraphs", value: formatNumericValue(paragraphs) },
          { label: "Words", value: formatNumericValue(countWords(output)) },
          { label: "Characters", value: formatNumericValue(output.length) },
          { label: "Format", value: format },
        ]}
      />
      <label className="field">
        <span>Output</span>
        <textarea value={output} rows={10} readOnly />
      </label>
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
