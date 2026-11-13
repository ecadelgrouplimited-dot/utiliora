"use client";

import {
  useMemo,
  useState,
} from "react";
import {
  Braces,
  Copy,
  Download,
} from "lucide-react";
import {
  countWords,
  markdownToHtml,
} from "@/lib/text-tools";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  formatNumericValue,
} from "./shared";

export function MarkdownToHtmlTool() {
  const [markdown, setMarkdown] = useState("# Heading\n\nWrite **bold** text, *italic* text, and - list items.");
  const [status, setStatus] = useState("");
  const html = useMemo(() => markdownToHtml(markdown), [markdown]);
  const htmlDocument = useMemo(
    () =>
      `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Markdown Output</title>
</head>
<body>
${html}
</body>
</html>`,
    [html],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Braces}
        title="Markdown to HTML"
        subtitle="Convert markdown instantly with preview, raw HTML output, and export-ready HTML documents."
      />
      <div className="split-panel">
        <label className="field">
          <span>Markdown input</span>
          <textarea value={markdown} onChange={(event) => setMarkdown(event.target.value)} rows={14} />
        </label>
        <div className="preview">
          <h3>Rendered preview</h3>
          <div className="preview-box" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
      <label className="field">
        <span>HTML output</span>
        <textarea value={html} readOnly rows={10} />
      </label>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(html);
            setStatus(ok ? "HTML copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy HTML
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("markdown-output.html", htmlDocument, "text/html;charset=utf-8;")}
        >
          <Download size={15} />
          Download HTML
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          { label: "Markdown characters", value: formatNumericValue(markdown.length) },
          { label: "Markdown words", value: formatNumericValue(countWords(markdown)) },
          { label: "Generated HTML size", value: `${formatNumericValue(html.length)} chars` },
        ]}
      />
    </section>
  );
}
