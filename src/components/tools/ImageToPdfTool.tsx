"use client";

import NextImage from "next/image";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  FileText,
  Trash2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ImageWorkflowIncomingFile,
  PDF_PAGE_SIZE_PRESETS,
  PdfPageSizePreset,
  ResultList,
  ToolHeading,
  formatBytes,
  formatNumericValue,
  loadImage,
  resolvePdfPageSizeMm,
  stripFileExtension,
} from "./shared";

type PdfImageEncoding = "jpeg" | "png";

interface ImageToPdfItem {
  id: string;
  file: File;
  url: string;
  width: number;
  height: number;
  sizeBytes: number;
}

async function renderImageFileForPdf(
  file: File,
  encoding: PdfImageEncoding,
  quality: number,
): Promise<{ dataUrl: string; width: number; height: number; format: "JPEG" | "PNG" }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas context unavailable.");
    }

    if (encoding === "jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0);

    if (encoding === "jpeg") {
      return {
        dataUrl: canvas.toDataURL("image/jpeg", Math.max(0.1, Math.min(1, quality))),
        width: image.width,
        height: image.height,
        format: "JPEG",
      };
    }

    return {
      dataUrl: canvas.toDataURL("image/png"),
      width: image.width,
      height: image.height,
      format: "PNG",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ImageToPdfTool({ incomingFile }: { incomingFile?: ImageWorkflowIncomingFile | null }) {
  const [items, setItems] = useState<ImageToPdfItem[]>([]);
  const [pdfName, setPdfName] = useState("utiliora-images");
  const [pagePreset, setPagePreset] = useState<PdfPageSizePreset>("a4");
  const [marginMm, setMarginMm] = useState(10);
  const [fitDpi, setFitDpi] = useState(150);
  const [encoding, setEncoding] = useState<PdfImageEncoding>("jpeg");
  const [quality, setQuality] = useState(0.9);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Upload one or more images to generate a PDF.");
  const [lastPdfSizeBytes, setLastPdfSizeBytes] = useState<number | null>(null);
  const [lastGeneratedPages, setLastGeneratedPages] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<ImageToPdfItem[]>([]);
  const incomingTokenRef = useRef("");

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, []);

  const addFiles = useCallback(async (files: File[]) => {
    if (!files.length) return;
    const candidates = files.filter((file) => file.type.startsWith("image/"));
    if (!candidates.length) {
      setStatus("Please select image files only.");
      return;
    }

    setStatus(`Reading ${candidates.length} image${candidates.length > 1 ? "s" : ""}...`);
    const nextItems: ImageToPdfItem[] = [];
    for (let index = 0; index < candidates.length; index += 1) {
      const file = candidates[index];
      const objectUrl = URL.createObjectURL(file);
      try {
        const image = await loadImage(objectUrl);
        nextItems.push({
          id: `${Date.now()}-${index}-${file.name}`,
          file,
          url: objectUrl,
          width: image.width,
          height: image.height,
          sizeBytes: file.size,
        });
      } catch {
        URL.revokeObjectURL(objectUrl);
      }
    }

    if (!nextItems.length) {
      setStatus("No readable images were found in your selection.");
      return;
    }

    setItems((previous) => [...previous, ...nextItems].slice(0, 60));
    setStatus(`Loaded ${nextItems.length} image${nextItems.length > 1 ? "s" : ""}.`);
    trackEvent("tool_image_to_pdf_upload", { count: nextItems.length });
  }, []);

  const handleSelectedFiles = useCallback(
    async (list: FileList | null) => {
      if (!list?.length) return;
      await addFiles(Array.from(list));
    },
    [addFiles],
  );

  useEffect(() => {
    if (!incomingFile || incomingTokenRef.current === incomingFile.token) return;
    incomingTokenRef.current = incomingFile.token;
    setStatus(`Workflow handoff received from ${incomingFile.sourceToolId}.`);
    void addFiles([incomingFile.file]);
  }, [addFiles, incomingFile]);

  const clearAll = useCallback(() => {
    setItems((previous) => {
      previous.forEach((item) => URL.revokeObjectURL(item.url));
      return [];
    });
    setLastGeneratedPages(0);
    setLastPdfSizeBytes(null);
    setProgress(0);
    setStatus("Cleared. Upload images to start again.");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((previous) => {
      const target = previous.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return previous.filter((item) => item.id !== id);
    });
  }, []);

  const moveItem = useCallback((index: number, direction: -1 | 1) => {
    setItems((previous) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= previous.length) return previous;
      const clone = [...previous];
      const [moved] = clone.splice(index, 1);
      clone.splice(nextIndex, 0, moved);
      return clone;
    });
  }, []);

  const generatePdf = useCallback(async () => {
    if (!items.length) {
      setStatus("Add at least one image before generating.");
      return;
    }

    setProcessing(true);
    setProgress(5);
    setStatus("Preparing PDF document...");

    try {
      const { jsPDF } = await import("jspdf");
      const firstItem = items[0];
      const firstPageSize = resolvePdfPageSizeMm(pagePreset, firstItem.width, firstItem.height, fitDpi);
      const firstLandscape = firstItem.width > firstItem.height;
      const firstFormat: [number, number] = firstLandscape
        ? [firstPageSize[1], firstPageSize[0]]
        : firstPageSize;

      const pdfDocument = new jsPDF({
        unit: "mm",
        format: firstFormat,
        compress: true,
      });

      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        const pageSize = resolvePdfPageSizeMm(pagePreset, item.width, item.height, fitDpi);
        const useLandscape = item.width > item.height;
        const format: [number, number] = useLandscape ? [pageSize[1], pageSize[0]] : pageSize;
        if (index > 0) {
          pdfDocument.addPage(format);
        } else {
          const current = pdfDocument.internal.pageSize;
          if (
            Math.abs(current.getWidth() - format[0]) > 0.01 ||
            Math.abs(current.getHeight() - format[1]) > 0.01
          ) {
            pdfDocument.deletePage(1);
            pdfDocument.addPage(format);
            pdfDocument.setPage(1);
          }
        }

        setStatus(`Rendering image ${index + 1}/${items.length}...`);
        setProgress(Math.round((index / Math.max(1, items.length)) * 70) + 10);

        const rendered = await renderImageFileForPdf(item.file, encoding, quality);
        const pageWidth = pdfDocument.internal.pageSize.getWidth();
        const pageHeight = pdfDocument.internal.pageSize.getHeight();
        const safeMargin = Math.max(0, Math.min(30, marginMm));
        const drawAreaWidth = Math.max(10, pageWidth - safeMargin * 2);
        const drawAreaHeight = Math.max(10, pageHeight - safeMargin * 2);
        const widthRatio = drawAreaWidth / rendered.width;
        const heightRatio = drawAreaHeight / rendered.height;
        const scale = Math.min(widthRatio, heightRatio);
        const drawWidth = rendered.width * scale;
        const drawHeight = rendered.height * scale;
        const x = (pageWidth - drawWidth) / 2;
        const y = (pageHeight - drawHeight) / 2;

        pdfDocument.addImage(
          rendered.dataUrl,
          rendered.format,
          x,
          y,
          drawWidth,
          drawHeight,
          undefined,
          "FAST",
        );
      }

      setStatus("Finalizing PDF file...");
      setProgress(92);
      const outputBlob = pdfDocument.output("blob");
      const baseName = stripFileExtension(pdfName.trim()) || "images";
      const filename = `${baseName}.pdf`;
      const outputUrl = URL.createObjectURL(outputBlob);
      const anchor = document.createElement("a");
      anchor.href = outputUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(outputUrl);

      setProgress(100);
      setLastGeneratedPages(items.length);
      setLastPdfSizeBytes(outputBlob.size);
      setStatus(`PDF ready: ${filename} (${formatBytes(outputBlob.size)}).`);
      trackEvent("tool_image_to_pdf_generate", {
        pages: items.length,
        pagePreset,
        encoding,
      });
    } catch {
      setStatus("PDF generation failed. Try fewer or smaller images.");
    } finally {
      setProcessing(false);
    }
  }, [encoding, fitDpi, items, marginMm, pagePreset, pdfName, quality]);

  const totalInputBytes = useMemo(
    () => items.reduce((sum, item) => sum + item.sizeBytes, 0),
    [items],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={FileText}
        title="Image to PDF converter"
        subtitle="Combine many images into one PDF with page-size controls, margins, and order management."
      />

      <label className="field">
        <span>Upload images (JPG, PNG, WebP)</span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          onChange={(event) => {
            void handleSelectedFiles(event.target.files);
          }}
        />
      </label>

      <div className="field-grid">
        <label className="field">
          <span>PDF filename</span>
          <input type="text" value={pdfName} onChange={(event) => setPdfName(event.target.value)} />
        </label>
        <label className="field">
          <span>Page size</span>
          <select value={pagePreset} onChange={(event) => setPagePreset(event.target.value as PdfPageSizePreset)}>
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
            <option value="legal">US Legal</option>
            <option value="fit-image">Match each image size</option>
          </select>
        </label>
        <label className="field">
          <span>Margin ({marginMm} mm)</span>
          <input
            type="range"
            min={0}
            max={30}
            step={1}
            value={marginMm}
            onChange={(event) => setMarginMm(Number(event.target.value))}
          />
        </label>
        {pagePreset === "fit-image" ? (
          <label className="field">
            <span>Fit DPI ({fitDpi})</span>
            <input
              type="range"
              min={72}
              max={300}
              step={2}
              value={fitDpi}
              onChange={(event) => setFitDpi(Number(event.target.value))}
            />
            <small className="supporting-text">Higher DPI creates physically smaller pages.</small>
          </label>
        ) : null}
        <label className="field">
          <span>Embed format</span>
          <select value={encoding} onChange={(event) => setEncoding(event.target.value as PdfImageEncoding)}>
            <option value="jpeg">JPEG (smaller files)</option>
            <option value="png">PNG (lossless)</option>
          </select>
        </label>
        {encoding === "jpeg" ? (
          <label className="field">
            <span>JPEG quality ({quality.toFixed(2)})</span>
            <input
              type="range"
              min={0.4}
              max={1}
              step={0.02}
              value={quality}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
          </label>
        ) : null}
      </div>

      <div className="button-row">
        <button className="action-button" type="button" disabled={!items.length || processing} onClick={() => void generatePdf()}>
          {processing ? "Generating PDF..." : "Generate PDF"}
        </button>
        <button className="action-button secondary" type="button" onClick={clearAll} disabled={!items.length || processing}>
          <Trash2 size={15} />
          Clear images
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
          { label: "Images loaded", value: formatNumericValue(items.length) },
          { label: "Total input size", value: formatBytes(totalInputBytes) },
          {
            label: "Page size mode",
            value: pagePreset === "fit-image" ? "Match image size" : PDF_PAGE_SIZE_PRESETS[pagePreset].label,
          },
          { label: "Last PDF pages", value: lastGeneratedPages ? formatNumericValue(lastGeneratedPages) : "-" },
          { label: "Last PDF size", value: lastPdfSizeBytes ? formatBytes(lastPdfSizeBytes) : "-" },
        ]}
      />

      {items.length ? (
        <div className="image-compare-grid">
          {items.map((item, index) => (
            <article key={item.id} className="image-card">
              <h3>
                {index + 1}. {item.file.name}
              </h3>
              <div className="image-frame">
                <NextImage
                  src={item.url}
                  alt={`Source image ${item.file.name}`}
                  width={item.width}
                  height={item.height}
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  unoptimized
                />
              </div>
              <dl className="image-meta">
                <div>
                  <dt>Dimensions</dt>
                  <dd>
                    {item.width} x {item.height}
                  </dd>
                </div>
                <div>
                  <dt>File size</dt>
                  <dd>{formatBytes(item.sizeBytes)}</dd>
                </div>
              </dl>
              <div className="button-row">
                <button className="action-button secondary" type="button" onClick={() => moveItem(index, -1)} disabled={index === 0 || processing}>
                  Move up
                </button>
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={() => moveItem(index, 1)}
                  disabled={index === items.length - 1 || processing}
                >
                  Move down
                </button>
                <button className="action-button secondary" type="button" onClick={() => removeItem(item.id)} disabled={processing}>
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
