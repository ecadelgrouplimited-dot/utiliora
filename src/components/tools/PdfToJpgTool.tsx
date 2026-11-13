"use client";

import NextImage from "next/image";
import {
  useCallback,
  useMemo,
  useState,
} from "react";
import {
  Download,
  MonitorUp,
  Trash2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import type {
  ImageToolId,
} from "@/lib/types";
import {
  PAGE_SELECTION_PRESETS,
  PageSelectionPreset,
  PdfJsDocument,
  PdfJsLoadingTask,
  ResultList,
  ToolHeading,
  buildPageRangeFromPreset,
  closePdfDocumentResources,
  downloadDataUrl,
  estimateBytesFromDataUrl,
  formatBytes,
  formatNumericValue,
  handoffImageResultToTool,
  loadPdfJsModule,
  openPdfDocumentWithFallback,
  parsePageRangeInput,
  readPdfFileBytes,
  stripFileExtension,
} from "./shared";

interface PdfJpgPagePreview {
  pageNumber: number;
  width: number;
  height: number;
  dataUrl: string;
  estimatedBytes: number;
}

export function PdfToJpgTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pdfName, setPdfName] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [pageRangeInput, setPageRangeInput] = useState("all");
  const [selectionPreset, setSelectionPreset] = useState<PageSelectionPreset>("all");
  const [scalePercent, setScalePercent] = useState(150);
  const [quality, setQuality] = useState(0.9);
  const [maxPages, setMaxPages] = useState(20);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Upload a PDF to extract JPG pages.");
  const [pages, setPages] = useState<PdfJpgPagePreview[]>([]);
  const [sourceBytes, setSourceBytes] = useState(0);
  const [lastRenderMs, setLastRenderMs] = useState<number | null>(null);
  const [renderedRangeSummary, setRenderedRangeSummary] = useState("None");

  const totalJpgBytes = useMemo(
    () => pages.reduce((sum, page) => sum + page.estimatedBytes, 0),
    [pages],
  );

  const inspectPdfMeta = useCallback(async (nextFile: File) => {
    let loadingTask: PdfJsLoadingTask | null = null;
    let pdfDocument: PdfJsDocument | null = null;
    try {
      setStatus("Inspecting PDF pages...");
      const pdfjs = await loadPdfJsModule();
      const bytes = await readPdfFileBytes(nextFile);
      const opened = await openPdfDocumentWithFallback(pdfjs, bytes);
      loadingTask = opened.loadingTask;
      pdfDocument = opened.pdfDocument;
      const count = pdfDocument.numPages;
      setPageCount(count);
      setStatus(`PDF loaded with ${count} pages.`);
      setRenderedRangeSummary("None");
    } catch {
      setPageCount(0);
      setStatus("Unable to read PDF file.");
    } finally {
      await closePdfDocumentResources(loadingTask, pdfDocument);
    }
  }, []);

  const handleSelectedFile = useCallback(
    (candidate: File | null) => {
      if (!candidate) {
        setFile(null);
        setPdfName("");
        setPages([]);
        setPageCount(0);
        setSourceBytes(0);
        setStatus("Upload a PDF to extract JPG pages.");
        return;
      }
      if (candidate.type !== "application/pdf" && !candidate.name.toLowerCase().endsWith(".pdf")) {
        setStatus("Please choose a valid PDF document.");
        return;
      }

      setFile(candidate);
      setPdfName(stripFileExtension(candidate.name));
      setPages([]);
      setProgress(0);
      setSourceBytes(candidate.size);
      void inspectPdfMeta(candidate);
      trackEvent("tool_pdf_to_jpg_upload", { size: candidate.size });
    },
    [inspectPdfMeta],
  );

  const convertPdf = useCallback(async () => {
    if (!file) {
      setStatus("Upload a PDF file first.");
      return;
    }
    if (!pageCount) {
      setStatus("PDF page count is not ready yet.");
      return;
    }

    const selectedPages = parsePageRangeInput(pageRangeInput, pageCount);
    if (!selectedPages || !selectedPages.length) {
      setStatus("Invalid page range. Example: 1-3,5,8");
      return;
    }

    const boundedSelection = selectedPages.slice(0, Math.max(1, Math.min(100, maxPages)));
    setProcessing(true);
    setProgress(5);
    setStatus(`Rendering ${boundedSelection.length} page${boundedSelection.length > 1 ? "s" : ""}...`);
    const startedAt = Date.now();

    let loadingTask: PdfJsLoadingTask | null = null;
    let pdfDocument: PdfJsDocument | null = null;
    try {
      const pdfjs = await loadPdfJsModule();
      const bytes = await readPdfFileBytes(file);
      const opened = await openPdfDocumentWithFallback(pdfjs, bytes);
      loadingTask = opened.loadingTask;
      pdfDocument = opened.pdfDocument;
      const nextPages: PdfJpgPagePreview[] = [];
      const scale = Math.max(0.5, Math.min(4, scalePercent / 100));

      for (let index = 0; index < boundedSelection.length; index += 1) {
        const pageNumber = boundedSelection[index];
        setStatus(`Rendering page ${pageNumber} (${index + 1}/${boundedSelection.length})...`);
        setProgress(Math.round((index / Math.max(1, boundedSelection.length)) * 75) + 10);
        const page = await pdfDocument.getPage(pageNumber);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas context unavailable.");
        }

        await page.render({ canvasContext: context, viewport }).promise;
        const dataUrl = canvas.toDataURL("image/jpeg", Math.max(0.4, Math.min(1, quality)));
        nextPages.push({
          pageNumber,
          width: canvas.width,
          height: canvas.height,
          dataUrl,
          estimatedBytes: estimateBytesFromDataUrl(dataUrl),
        });
      }

      const elapsed = Date.now() - startedAt;
      setPages(nextPages);
      setProgress(100);
      setLastRenderMs(elapsed);
      const summary =
        boundedSelection.length > 1
          ? `${boundedSelection[0]}-${boundedSelection[boundedSelection.length - 1]} (${boundedSelection.length} pages)`
          : `${boundedSelection[0]}`;
      setRenderedRangeSummary(summary);
      setStatus(`Rendered ${nextPages.length} JPG page${nextPages.length > 1 ? "s" : ""} in ${(elapsed / 1000).toFixed(1)}s.`);
      trackEvent("tool_pdf_to_jpg_convert", {
        pages: nextPages.length,
        scalePercent,
        quality,
      });
    } catch {
      setStatus("PDF to JPG conversion failed. Try a smaller range.");
    } finally {
      setProcessing(false);
      await closePdfDocumentResources(loadingTask, pdfDocument);
    }
  }, [file, maxPages, pageCount, pageRangeInput, quality, scalePercent]);

  const downloadAll = useCallback(() => {
    if (!pages.length) return;
    pages.forEach((page, index) => {
      setTimeout(() => {
        const baseName = stripFileExtension(pdfName.trim()) || "document";
        downloadDataUrl(`${baseName}-page-${page.pageNumber}.jpg`, page.dataUrl);
      }, index * 110);
    });
  }, [pages, pdfName]);

  const sendPageToWorkflowTool = useCallback(
    async (page: PdfJpgPagePreview, targetToolId: ImageToolId) => {
      const baseName = stripFileExtension(pdfName.trim()) || "document";
      setStatus(`Sending page ${page.pageNumber} to ${targetToolId}...`);
      const ok = await handoffImageResultToTool({
        sourceToolId: "pdf-to-jpg",
        targetToolId,
        fileName: `${baseName}-page-${page.pageNumber}.jpg`,
        mimeType: "image/jpeg",
        sourceUrl: page.dataUrl,
      });
      if (!ok) {
        setStatus("Could not hand off selected page.");
      } else {
        trackEvent("tool_workflow_handoff", { sourceMode: "pdf-to-jpg", targetToolId });
      }
    },
    [pdfName],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={MonitorUp}
        title="PDF to JPG converter"
        subtitle="Extract PDF pages as JPG with page-range targeting, resolution controls, and batch download."
      />

      <label className="field">
        <span>Upload PDF</span>
        <input
          type="file"
          accept="application/pdf"
          onChange={(event) => handleSelectedFile(event.target.files?.[0] ?? null)}
        />
      </label>

      <div className="field-grid">
        <label className="field">
          <span>Page selection preset</span>
          <select
            value={selectionPreset}
            onChange={(event) => {
              const preset = event.target.value as PageSelectionPreset;
              setSelectionPreset(preset);
              setPageRangeInput(buildPageRangeFromPreset(preset));
            }}
          >
            {PAGE_SELECTION_PRESETS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} - {option.hint}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Page range</span>
          <input
            type="text"
            value={pageRangeInput}
            onChange={(event) => setPageRangeInput(event.target.value)}
            placeholder="all or 1-3,5,8"
          />
          <small className="supporting-text">Use commas and ranges, for example: 1-4,7,10</small>
        </label>
        <label className="field">
          <span>Scale ({scalePercent}%)</span>
          <input
            type="range"
            min={50}
            max={300}
            step={10}
            value={scalePercent}
            onChange={(event) => setScalePercent(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>JPG quality ({quality.toFixed(2)})</span>
          <input
            type="range"
            min={0.4}
            max={1}
            step={0.02}
            value={quality}
            onChange={(event) => setQuality(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Max pages per run</span>
          <input
            type="number"
            min={1}
            max={100}
            value={maxPages}
            onChange={(event) => setMaxPages(Number(event.target.value))}
          />
        </label>
      </div>

      <div className="button-row">
        <button className="action-button" type="button" disabled={!file || processing} onClick={() => void convertPdf()}>
          {processing ? "Converting..." : "Convert to JPG"}
        </button>
        <button className="action-button secondary" type="button" onClick={downloadAll} disabled={!pages.length}>
          <Download size={15} />
          Download all pages
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setPages([]);
            setProgress(0);
            setRenderedRangeSummary("None");
            setStatus("Cleared extracted pages.");
          }}
          disabled={!pages.length || processing}
        >
          <Trash2 size={15} />
          Clear output
        </button>
      </div>

      <div className="progress-panel" aria-live="polite">
        <p className="supporting-text">{status}</p>
        <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <small className="supporting-text">{progress}% complete</small>
      </div>

      <ResultList
        rows={[
          { label: "PDF pages", value: pageCount ? formatNumericValue(pageCount) : "-" },
          { label: "Source size", value: sourceBytes ? formatBytes(sourceBytes) : "-" },
          { label: "Rendered pages", value: formatNumericValue(pages.length) },
          { label: "Rendered range", value: renderedRangeSummary },
          { label: "Output estimate", value: pages.length ? formatBytes(totalJpgBytes) : "-" },
          { label: "Last run", value: lastRenderMs ? `${(lastRenderMs / 1000).toFixed(1)}s` : "-" },
        ]}
      />

      {pages.length ? (
        <div className="image-compare-grid">
          {pages.map((page) => (
            <article key={page.pageNumber} className="image-card">
              <h3>Page {page.pageNumber}</h3>
              <div className="image-frame">
                <NextImage
                  src={page.dataUrl}
                  alt={`PDF page ${page.pageNumber} converted to JPG`}
                  width={page.width}
                  height={page.height}
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  unoptimized
                />
              </div>
              <dl className="image-meta">
                <div>
                  <dt>Resolution</dt>
                  <dd>
                    {page.width} x {page.height}
                  </dd>
                </div>
                <div>
                  <dt>Estimated size</dt>
                  <dd>{formatBytes(page.estimatedBytes)}</dd>
                </div>
              </dl>
              <button
                className="action-button secondary"
                type="button"
                onClick={() => {
                  const baseName = stripFileExtension(pdfName.trim()) || "document";
                  downloadDataUrl(`${baseName}-page-${page.pageNumber}.jpg`, page.dataUrl);
                }}
              >
                <Download size={15} />
                Download page
              </button>
              <button
                className="action-button secondary"
                type="button"
                onClick={() => {
                  void sendPageToWorkflowTool(page, "image-cropper");
                }}
                disabled={processing}
              >
                Send to cropper
              </button>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
