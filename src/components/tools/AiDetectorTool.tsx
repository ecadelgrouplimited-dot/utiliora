"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  DOCUMENT_TRANSLATOR_MAX_TEXT_LENGTH,
} from "@/lib/document-translator";
import {
  countCharacters,
  countWords,
} from "@/lib/text-tools";
import {
  AI_DETECTOR_DEFAULT_MAX_PDF_PAGES,
  AI_DETECTOR_MAX_UPLOAD_FILES,
  AI_DETECTOR_UPLOAD_ACCEPT,
  AI_DETECTOR_UPLOAD_MAX_BYTES,
  AiDetectorProfile,
  AiDetectorRecommendationId,
  AiDetectorReport,
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  applyAiDetectorRecommendation,
  buildAiDetectorReport,
  copyTextToClipboard,
  downloadTextFile,
  extractTextFromDocumentFile,
  extractTextFromPdfDocument,
  formatNumericValue,
  mergeUploadedText,
  normalizeDocumentText,
  splitAiSentences,
} from "./shared";

interface AiDetectorUploadSummary {
  fileName: string;
  source: string;
  words: number;
  characters: number;
}

export function AiDetectorTool() {
  const [text, setText] = useState("");
  const [profile, setProfile] = useState<AiDetectorProfile>("balanced");
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("replace");
  const [convertHtmlUploadToText, setConvertHtmlUploadToText] = useState(true);
  const [pageRangeInput, setPageRangeInput] = useState("all");
  const [maxPdfPages, setMaxPdfPages] = useState(AI_DETECTOR_DEFAULT_MAX_PDF_PAGES);
  const [includePdfPageMarkers, setIncludePdfPageMarkers] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [uploadSummaries, setUploadSummaries] = useState<AiDetectorUploadSummary[]>([]);
  const [report, setReport] = useState<AiDetectorReport | null>(null);
  const [status, setStatus] = useState("Paste text and run analysis.");

  const runAnalysis = useCallback(() => {
    const nextReport = buildAiDetectorReport(text, profile);
    if (!nextReport) {
      setReport(null);
      setStatus("Enter enough text to analyze (at least a short paragraph).");
      return;
    }
    setReport(nextReport);
    setStatus(`Analysis complete. ${nextReport.verdict} (${nextReport.confidence}% confidence).`);
    trackEvent("tool_ai_detector_analyze", {
      words: nextReport.wordCount,
      riskScore: nextReport.riskScore,
      confidence: nextReport.confidence,
      profile,
    });
  }, [profile, text]);

  const handleUpload = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList?.length) return;
      const files = Array.from(fileList).slice(0, AI_DETECTOR_MAX_UPLOAD_FILES);
      setIsImporting(true);
      setStatus(`Importing ${files.length} document${files.length === 1 ? "" : "s"}...`);

      let failed = 0;
      let trimmed = false;
      const extracted: Array<AiDetectorUploadSummary & { text: string }> = [];

      try {
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index];
          setStatus(`Importing ${file.name} (${index + 1}/${files.length})...`);
          if (file.size > AI_DETECTOR_UPLOAD_MAX_BYTES) {
            failed += 1;
            continue;
          }

          try {
            const lowerName = file.name.toLowerCase();
            const isPdf = lowerName.endsWith(".pdf") || file.type === "application/pdf";
            let source = "Text";
            let importedText = "";

            if (isPdf) {
              const parsedPdf = await extractTextFromPdfDocument(file, {
                pageRangeInput,
                maxPages: maxPdfPages,
                includePageMarkers: includePdfPageMarkers,
                onProgress: ({ processed, total, pageNumber }) => {
                  setStatus(
                    `Importing ${file.name} (${index + 1}/${files.length}) | PDF page ${pageNumber} (${processed}/${total})...`,
                  );
                },
              });
              importedText = parsedPdf.text;
              source = `PDF (${parsedPdf.selectedPages.length}/${parsedPdf.totalPages} pages)`;
            } else {
              const extractedFile = await extractTextFromDocumentFile(file, {
                convertHtmlToText: convertHtmlUploadToText,
              });
              importedText = extractedFile.text;
              source = extractedFile.source;
            }

            const normalized = normalizeDocumentText(importedText);
            if (!normalized) {
              failed += 1;
              continue;
            }

            extracted.push({
              fileName: file.name,
              source,
              text: normalized,
              words: countWords(normalized),
              characters: normalized.length,
            });
          } catch {
            failed += 1;
          }
        }

        if (!extracted.length) {
          setStatus(
            failed
              ? "No readable text was extracted from the selected files."
              : "No files were imported.",
          );
          return;
        }

        const mergedImported = extracted
          .map((entry, index) =>
            extracted.length > 1
              ? `Document ${index + 1}: ${entry.fileName} (${entry.source})\n${entry.text}`
              : entry.text,
          )
          .join("\n\n");
        const bounded = mergedImported.slice(0, DOCUMENT_TRANSLATOR_MAX_TEXT_LENGTH);
        if (bounded.length < mergedImported.length) {
          trimmed = true;
        }
        const merged = mergeUploadedText(text, bounded, uploadMode);
        setText(merged);
        setUploadSummaries(extracted.map(({ fileName, source, words, characters }) => ({
          fileName,
          source,
          words,
          characters,
        })));
        setStatus(
          `Imported ${extracted.length}/${files.length} file(s) with ${formatNumericValue(countWords(bounded))} words.${failed ? ` Failed: ${failed}.` : ""}${trimmed ? " Text was trimmed to processing limit." : ""}`,
        );
        trackEvent("tool_ai_detector_upload", {
          filesImported: extracted.length,
          filesFailed: failed,
          uploadMode,
          htmlToText: convertHtmlUploadToText ? 1 : 0,
        });
      } finally {
        setIsImporting(false);
      }
    },
    [convertHtmlUploadToText, includePdfPageMarkers, maxPdfPages, pageRangeInput, text, uploadMode],
  );

  const applyRecommendation = useCallback(
    (recommendationId: AiDetectorRecommendationId) => {
      if (!report) return;
      const recommendation = report.recommendations.find((entry) => entry.id === recommendationId);
      if (!recommendation?.autoApplicable) {
        setStatus("This recommendation requires manual edits.");
        return;
      }

      const beforeRisk = report.riskScore;
      const result = applyAiDetectorRecommendation(recommendationId, text, report);
      if (!result.changeCount || result.text === text) {
        setStatus(result.summary);
        return;
      }
      const nextReport = buildAiDetectorReport(result.text, profile);
      setText(result.text);
      setReport(nextReport);
      if (!nextReport) {
        setStatus(result.summary);
        return;
      }

      setStatus(`${result.summary} Risk score ${beforeRisk} -> ${nextReport.riskScore}.`);
      trackEvent("tool_ai_detector_apply_recommendation", {
        recommendationId,
        changed: result.changeCount,
        riskBefore: beforeRisk,
        riskAfter: nextReport.riskScore,
      });
    },
    [profile, report, text],
  );

  const applyAllAutoRecommendations = useCallback(() => {
    if (!report) return;
    const autoRecommendations = report.recommendations.filter((entry) => entry.autoApplicable);
    if (!autoRecommendations.length) {
      setStatus("No auto-applicable recommendations are available.");
      return;
    }

    const beforeRisk = report.riskScore;
    let totalChanges = 0;
    let workingText = text;
    let workingReport = report;
    const notes: string[] = [];

    for (const recommendation of autoRecommendations) {
      const result = applyAiDetectorRecommendation(recommendation.id, workingText, workingReport);
      if (!result.changeCount || result.text === workingText) continue;
      workingText = result.text;
      totalChanges += result.changeCount;
      notes.push(result.summary);
      const refreshed = buildAiDetectorReport(workingText, profile);
      if (refreshed) {
        workingReport = refreshed;
      }
    }

    if (!totalChanges || workingText === text) {
      setStatus("Auto-fix completed with no text changes.");
      return;
    }
    setText(workingText);
    setReport(workingReport);
    setStatus(
      `Applied ${autoRecommendations.length} recommendation(s) with ${formatNumericValue(totalChanges)} edit(s). Risk score ${beforeRisk} -> ${workingReport.riskScore}.`,
    );
    trackEvent("tool_ai_detector_apply_all", {
      recommendations: autoRecommendations.length,
      edits: totalChanges,
      riskBefore: beforeRisk,
      riskAfter: workingReport.riskScore,
      notes: notes.join(" | ").slice(0, 280),
    });
  }, [profile, report, text]);

  const autoRecommendationCount = report?.recommendations.filter((entry) => entry.autoApplicable).length ?? 0;
  const summary = report
    ? [
        `Verdict: ${report.verdict}`,
        `Risk score: ${report.riskScore}/100`,
        `Confidence: ${report.confidence}%`,
        `Profile: ${report.profile}`,
        `Words: ${report.wordCount} | Sentences: ${report.sentenceCount}`,
        `Lexical diversity: ${(report.lexicalDiversity * 100).toFixed(1)}%`,
        `Burstiness: ${report.burstiness.toFixed(2)}`,
        `Token entropy: ${report.tokenEntropy.toFixed(3)}`,
        `Signals: ${report.signals.join("; ")}`,
        `Rewrite tips: ${report.rewriteTips.join("; ")}`,
        `Recommendations: ${report.recommendations.map((entry) => `${entry.title} [${entry.priority}]`).join("; ")}`,
      ].join("\n")
    : "";

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Sparkles}
        title="AI detector"
        subtitle="Run multi-signal AI-likeness analysis with broad document upload support, sentence diagnostics, and one-click recommendation patches."
      />

      <div className="field-grid">
        <label className="field">
          <span>Detection profile</span>
          <select value={profile} onChange={(event) => setProfile(event.target.value as AiDetectorProfile)}>
            <option value="balanced">Balanced</option>
            <option value="strict">Strict (higher sensitivity)</option>
            <option value="lenient">Lenient (lower false positives)</option>
          </select>
        </label>
        <label className="field">
          <span>Upload behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="replace">Replace editor content</option>
            <option value="append">Append imported text</option>
          </select>
        </label>
        <label className="field">
          <span>PDF page range</span>
          <input type="text" value={pageRangeInput} onChange={(event) => setPageRangeInput(event.target.value)} placeholder="all or 1-3,8" />
        </label>
        <label className="field">
          <span>Max PDF pages</span>
          <input
            type="number"
            min={1}
            max={300}
            step={1}
            value={maxPdfPages}
            onChange={(event) => {
              const parsed = Number.parseInt(event.target.value, 10);
              setMaxPdfPages(Number.isFinite(parsed) ? Math.max(1, Math.min(300, parsed)) : AI_DETECTOR_DEFAULT_MAX_PDF_PAGES);
            }}
          />
        </label>
      </div>

      <label className="checkbox">
        <input
          type="checkbox"
          checked={convertHtmlUploadToText}
          onChange={(event) => setConvertHtmlUploadToText(event.target.checked)}
        />
        Convert uploaded HTML-like files to plain text before analysis
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={includePdfPageMarkers}
          onChange={(event) => setIncludePdfPageMarkers(event.target.checked)}
        />
        Include page markers when importing PDF text
      </label>

      <label className="field">
        <span>Text to analyze</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={10}
          placeholder="Paste article, essay, email, or long-form text."
        />
      </label>

      <label className="field">
        <span>Upload documents (PDF, Word, PowerPoint, Excel, OpenDocument, EPUB, HTML, text)</span>
        <input
          type="file"
          accept={AI_DETECTOR_UPLOAD_ACCEPT}
          multiple
          onChange={(event) => {
            void handleUpload(event.target.files);
            event.target.value = "";
          }}
          disabled={isImporting}
        />
      </label>

      <div className="button-row">
        <button className="action-button" type="button" onClick={runAnalysis} disabled={isImporting}>
          Analyze text
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={applyAllAutoRecommendations}
          disabled={!report || !autoRecommendationCount}
        >
          <RefreshCw size={15} />
          Apply all auto-fixes ({autoRecommendationCount})
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(summary);
            setStatus(ok ? "Executive summary copied." : "Nothing to copy.");
          }}
          disabled={!report}
        >
          <Copy size={15} />
          Copy summary
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            report
              ? downloadTextFile(
                  "ai-detector-report.json",
                  JSON.stringify(report, null, 2),
                  "application/json;charset=utf-8;",
                )
              : undefined
          }
          disabled={!report}
        >
          <Download size={15} />
          Download JSON report
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setText("");
            setUploadSummaries([]);
            setReport(null);
            setStatus("Cleared analysis.");
          }}
        >
          <Trash2 size={15} />
          Clear
        </button>
      </div>

      <p className="supporting-text">{status}</p>

      <ResultList
        rows={[
          { label: "Characters", value: formatNumericValue(countCharacters(text, true)) },
          { label: "Words", value: formatNumericValue(countWords(text)) },
          { label: "Sentences", value: formatNumericValue(splitAiSentences(text).length) },
          { label: "Imported docs", value: formatNumericValue(uploadSummaries.length) },
        ]}
      />

      {uploadSummaries.length ? (
        <div className="mini-panel">
          <h3>Imported documents</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Source</th>
                  <th>Words</th>
                  <th>Characters</th>
                </tr>
              </thead>
              <tbody>
                {uploadSummaries.map((entry) => (
                  <tr key={`${entry.fileName}-${entry.source}`}>
                    <td>{entry.fileName}</td>
                    <td>{entry.source}</td>
                    <td>{formatNumericValue(entry.words)}</td>
                    <td>{formatNumericValue(entry.characters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {report ? (
        <>
          <p className={`status-badge ${report.verdictTone}`}>
            {report.verdict} | Risk score: {report.riskScore}/100 | Confidence: {report.confidence}%
          </p>
          <ResultList
            rows={[
              { label: "Lexical diversity", value: `${(report.lexicalDiversity * 100).toFixed(1)}%` },
              { label: "Sentence burstiness", value: report.burstiness.toFixed(2) },
              { label: "Average sentence length", value: report.averageSentenceLength.toFixed(1) },
              { label: "Sentence std. dev.", value: report.sentenceStdDev.toFixed(2) },
              {
                label: "Repeated phrase coverage",
                value: `${(report.repeatedPhraseCoverage * 100).toFixed(1)}%`,
              },
              { label: "Transition density", value: report.transitionDensity.toFixed(2) },
              { label: "Punctuation / sentence", value: report.punctuationPerSentence.toFixed(2) },
              { label: "Stop-word ratio", value: `${(report.stopWordRatio * 100).toFixed(1)}%` },
              { label: "Token entropy", value: report.tokenEntropy.toFixed(3) },
              { label: "Reading ease", value: report.readingEase != null ? report.readingEase.toFixed(1) : "N/A" },
            ]}
          />

          <div className="mini-panel">
            <h3>Recommended adjustments</h3>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Priority</th>
                    <th>Adjustment</th>
                    <th>Why</th>
                    <th>Expected impact</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {report.recommendations.map((recommendation) => (
                    <tr key={recommendation.id}>
                      <td>{recommendation.priority.toUpperCase()}</td>
                      <td>{recommendation.title}</td>
                      <td>{recommendation.reason}</td>
                      <td>{recommendation.estimatedRiskDrop ? `~-${recommendation.estimatedRiskDrop}` : "Manual"}</td>
                      <td>
                        {recommendation.autoApplicable ? (
                          <button
                            className="action-button secondary"
                            type="button"
                            onClick={() => applyRecommendation(recommendation.id)}
                          >
                            {recommendation.actionLabel}
                          </button>
                        ) : (
                          <span className="supporting-text">Manual edit</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mini-panel">
            <h3>Detected signals</h3>
            <ul className="plain-list">
              {report.signals.map((signal) => (
                <li key={signal}>{signal}</li>
              ))}
            </ul>
          </div>

          {report.sentenceRiskRows.length ? (
            <div className="mini-panel">
              <h3>Highest-risk sentences</h3>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Risk</th>
                      <th>Sentence</th>
                      <th>Reasons</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.sentenceRiskRows.map((entry) => (
                      <tr key={`${entry.index}-${entry.risk}`}>
                        <td>{entry.index}</td>
                        <td>{entry.risk}</td>
                        <td>{entry.sentence}</td>
                        <td>{entry.reasons.join(", ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {report.repeatedPhrases.length ? (
            <div className="mini-panel">
              <h3>Top repeated phrases</h3>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Phrase</th>
                      <th>Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.repeatedPhrases.map((entry) => (
                      <tr key={entry.phrase}>
                        <td>{entry.phrase}</td>
                        <td>{entry.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          <div className="mini-panel">
            <h3>Rewrite suggestions</h3>
            <ul className="plain-list">
              {report.rewriteTips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </section>
  );
}
