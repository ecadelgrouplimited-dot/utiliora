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
  trackEvent,
} from "@/lib/analytics";
import {
  emitShareSignal,
} from "@/lib/social-share";
import type {
  ImageToolId,
} from "@/lib/types";
import {
  IMAGE_WORKFLOW_RUN_HISTORY_LIMIT,
  ImageDetails,
  ImageWorkflowIncomingFile,
  ImageWorkflowRunContext,
  ImageWorkflowRunHistoryEntry,
  OutputImageDetails,
  OutputMimeType,
  SavedImageWorkflow,
  buildSavedWorkflowSteps,
  canvasToBlob,
  createDefaultWorkflowTargets,
  createImageWorkflowRunContext,
  extensionFromMimeType,
  formatBytes,
  formatNumericValue,
  getImageToolLabel,
  getImageWorkflowTargetOptions,
  getNextWorkflowStepContext,
  handoffImageResultToTool,
  labelForMimeType,
  loadImage,
  readImageWorkflowLibrary,
  readImageWorkflowRunHistory,
  sanitizeImageWorkflowName,
  stripFileExtension,
  writeImageWorkflowLibrary,
  writeImageWorkflowRunHistory,
} from "./shared";

function getSourceToolIdFromImageMode(mode: ImageMode): ImageToolId {
  if (mode === "resize") return "image-resizer";
  if (mode === "compress") return "image-compressor";
  if (mode === "jpg-to-png") return "jpg-to-png";
  if (mode === "webp-to-png") return "webp-to-png";
  if (mode === "webp-to-jpg") return "webp-to-jpg";
  return "png-to-webp";
}

type ImageMode = "resize" | "compress" | "jpg-to-png" | "png-to-webp" | "webp-to-png" | "webp-to-jpg";
type OutputFormatChoice = "original" | OutputMimeType;

interface ImageModeConfig {
  title: string;
  description: string;
  accept: string;
  fixedOutput?: OutputMimeType;
  defaultOutputChoice: OutputFormatChoice;
  supportsResize: boolean;
  supportsQuality: boolean;
}

const IMAGE_MODE_CONFIG: Record<ImageMode, ImageModeConfig> = {
  resize: {
    title: "Image Resizer",
    description: "Resize with live preview while preserving aspect ratio.",
    accept: "image/png,image/jpeg,image/webp",
    defaultOutputChoice: "original",
    supportsResize: true,
    supportsQuality: true,
  },
  compress: {
    title: "Image Compressor",
    description: "Reduce file size with quality control and before/after comparison.",
    accept: "image/png,image/jpeg,image/webp",
    defaultOutputChoice: "image/webp",
    supportsResize: false,
    supportsQuality: true,
  },
  "jpg-to-png": {
    title: "JPG to PNG Converter",
    description: "Convert JPG/JPEG images to PNG with immediate preview.",
    accept: "image/jpeg",
    fixedOutput: "image/png",
    defaultOutputChoice: "image/png",
    supportsResize: false,
    supportsQuality: false,
  },
  "png-to-webp": {
    title: "PNG to WebP Converter",
    description: "Convert PNG images to WebP for lighter web delivery.",
    accept: "image/png",
    fixedOutput: "image/webp",
    defaultOutputChoice: "image/webp",
    supportsResize: false,
    supportsQuality: true,
  },
  "webp-to-png": {
    title: "WebP to PNG Converter",
    description: "Convert WebP images into universal lossless PNG format with full transparency preserved.",
    accept: "image/webp,image/png,image/jpeg",
    fixedOutput: "image/png",
    defaultOutputChoice: "image/png",
    supportsResize: false,
    supportsQuality: false,
  },
  "webp-to-jpg": {
    title: "WebP to JPG Converter",
    description: "Convert WebP images into universally compatible JPG files with adjustable quality.",
    accept: "image/webp,image/png,image/jpeg",
    fixedOutput: "image/jpeg",
    defaultOutputChoice: "image/jpeg",
    supportsResize: false,
    supportsQuality: true,
  },
};

const IMAGE_WORKFLOW_SUGGESTIONS_BY_MODE: Record<
  ImageMode,
  Array<{ targetToolId: ImageToolId; label: string }>
> = {
  resize: [
    { targetToolId: "image-compressor", label: "Send to compressor" },
    { targetToolId: "png-to-webp", label: "Send to PNG -> WebP" },
    { targetToolId: "image-to-pdf", label: "Send to Image -> PDF" },
  ],
  compress: [
    { targetToolId: "png-to-webp", label: "Send to PNG -> WebP" },
    { targetToolId: "image-to-pdf", label: "Send to Image -> PDF" },
    { targetToolId: "image-cropper", label: "Send to cropper" },
  ],
  "jpg-to-png": [
    { targetToolId: "png-to-webp", label: "Send to PNG -> WebP" },
    { targetToolId: "image-cropper", label: "Send to cropper" },
    { targetToolId: "image-to-pdf", label: "Send to Image -> PDF" },
  ],
  "png-to-webp": [
    { targetToolId: "image-compressor", label: "Send to compressor" },
    { targetToolId: "image-cropper", label: "Send to cropper" },
    { targetToolId: "image-to-pdf", label: "Send to Image -> PDF" },
  ],
  "webp-to-png": [
    { targetToolId: "background-remover", label: "Remove background" },
    { targetToolId: "image-resizer", label: "Send to resizer" },
    { targetToolId: "image-to-pdf", label: "Send to Image -> PDF" },
  ],
  "webp-to-jpg": [
    { targetToolId: "image-compressor", label: "Send to compressor" },
    { targetToolId: "image-resizer", label: "Send to resizer" },
    { targetToolId: "image-to-pdf", label: "Send to Image -> PDF" },
  ],
};

function normalizeOutputMimeType(value: string): OutputMimeType | null {
  if (value === "image/jpg" || value === "image/jpeg") return "image/jpeg";
  if (value === "image/png") return "image/png";
  if (value === "image/webp") return "image/webp";
  return null;
}

export function ImageTransformTool({
  mode,
  incomingFile,
}: {
  mode: ImageMode;
  incomingFile?: ImageWorkflowIncomingFile | null;
}) {
  const config = IMAGE_MODE_CONFIG[mode];
  const sourceToolId = getSourceToolIdFromImageMode(mode);
  const workflowTargetOptions = getImageWorkflowTargetOptions(sourceToolId);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceDetails, setSourceDetails] = useState<ImageDetails | null>(null);
  const [resultDetails, setResultDetails] = useState<OutputImageDetails | null>(null);
  const [targetWidth, setTargetWidth] = useState(1200);
  const [quality, setQuality] = useState(0.82);
  const [outputChoice, setOutputChoice] = useState<OutputFormatChoice>(config.defaultOutputChoice);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Upload an image to begin.");
  const [autoPreview, setAutoPreview] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceUrlRef = useRef("");
  const resultUrlRef = useRef("");
  const processingRunRef = useRef(0);
  const incomingTokenRef = useRef("");
  const [workflowLibrary, setWorkflowLibrary] = useState<SavedImageWorkflow[]>([]);
  const [workflowRunHistory, setWorkflowRunHistory] = useState<ImageWorkflowRunHistoryEntry[]>([]);
  const [workflowName, setWorkflowName] = useState(() => `${getImageToolLabel(sourceToolId)} chain`);
  const [workflowTargets, setWorkflowTargets] = useState<(ImageToolId | "")[]>(
    () => createDefaultWorkflowTargets(sourceToolId),
  );
  const incomingRunContext = incomingFile?.runContext;

  const resolvedOutputMimeType: OutputMimeType = useMemo(() => {
    if (config.fixedOutput) return config.fixedOutput;
    if (outputChoice === "original") {
      return normalizeOutputMimeType(file?.type ?? "") ?? "image/png";
    }
    return outputChoice;
  }, [config.fixedOutput, file?.type, outputChoice]);

  const lossyOutput = resolvedOutputMimeType === "image/jpeg" || resolvedOutputMimeType === "image/webp";

  const computedResizeHeight = useMemo(() => {
    if (!sourceDetails) return null;
    const safeWidth = Math.max(16, Math.round(targetWidth || sourceDetails.width));
    return Math.max(1, Math.round((safeWidth / sourceDetails.width) * sourceDetails.height));
  }, [sourceDetails, targetWidth]);

  const comparisonText = useMemo(() => {
    if (!sourceDetails || !resultDetails) return "";
    const delta = resultDetails.sizeBytes - sourceDetails.sizeBytes;
    if (delta === 0) return "No size change";
    const percentage = (Math.abs(delta) / sourceDetails.sizeBytes) * 100;
    if (delta < 0) {
      return `Saved ${formatBytes(Math.abs(delta))} (${percentage.toFixed(1)}%)`;
    }
    return `Increased by ${formatBytes(delta)} (${percentage.toFixed(1)}%)`;
  }, [sourceDetails, resultDetails]);

  const savedWorkflows = useMemo(
    () => workflowLibrary.filter((workflow) => workflow.sourceToolId === sourceToolId),
    [sourceToolId, workflowLibrary],
  );

  const runHistory = useMemo(
    () =>
      workflowRunHistory
        .filter((entry) => entry.sourceToolId === sourceToolId)
        .slice(0, 12),
    [sourceToolId, workflowRunHistory],
  );

  const nextWorkflowStep = useMemo(
    () => getNextWorkflowStepContext(incomingRunContext, sourceToolId),
    [incomingRunContext, sourceToolId],
  );

  useEffect(() => {
    return () => {
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  useEffect(() => {
    setWorkflowLibrary(readImageWorkflowLibrary());
    setWorkflowRunHistory(readImageWorkflowRunHistory());
  }, []);

  useEffect(() => {
    setWorkflowTargets(createDefaultWorkflowTargets(sourceToolId));
    setWorkflowName(`${getImageToolLabel(sourceToolId)} chain`);
  }, [setWorkflowName, setWorkflowTargets, sourceToolId]);

  const clearOutput = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = "";
    }
    setResultDetails(null);
  }, []);

  const resetAll = useCallback(() => {
    if (sourceUrlRef.current) {
      URL.revokeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = "";
    }
    clearOutput();
    setFile(null);
    setSourceUrl("");
    setSourceDetails(null);
    setProgress(0);
    setStatus("Upload an image to begin.");
    processingRunRef.current += 1;
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [clearOutput]);

  const handleSelectedFile = useCallback(
    async (candidate: File | null) => {
      if (!candidate) {
        resetAll();
        return;
      }

      if (mode === "jpg-to-png" && !candidate.type.startsWith("image/jpeg")) {
        setStatus("This converter accepts JPG/JPEG files only.");
        return;
      }
      if (mode === "png-to-webp" && candidate.type !== "image/png") {
        setStatus("This converter accepts PNG files only.");
        return;
      }
      if (!candidate.type.startsWith("image/")) {
        setStatus("Please upload a valid image file.");
        return;
      }

      const newSourceUrl = URL.createObjectURL(candidate);
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = newSourceUrl;
      setSourceUrl(newSourceUrl);
      setFile(candidate);
      clearOutput();
      setStatus("Reading image metadata...");
      setProgress(8);

      try {
        const image = await loadImage(newSourceUrl);
        setSourceDetails({
          filename: candidate.name,
          sizeBytes: candidate.size,
          mimeType: candidate.type || "image/png",
          width: image.width,
          height: image.height,
        });
        if (mode === "resize") {
          const recommendedWidth = Math.min(1200, image.width);
          setTargetWidth(recommendedWidth);
        }
        setStatus("Image loaded. Generating converted preview...");
        setProgress(15);
      } catch {
        setStatus("Could not read this image. Try another file.");
      }
    },
    [clearOutput, mode, resetAll],
  );

  useEffect(() => {
    if (!incomingFile || incomingTokenRef.current === incomingFile.token) return;
    incomingTokenRef.current = incomingFile.token;
    setStatus(`Workflow handoff received from ${incomingFile.sourceToolId}.`);
    void handleSelectedFile(incomingFile.file);
  }, [handleSelectedFile, incomingFile]);

  const processImage = useCallback(
    async (trigger: "manual" | "auto") => {
      if (!file || !sourceDetails || !sourceUrl) {
        setStatus("Select an image first.");
        return;
      }

      const runId = ++processingRunRef.current;
      setProcessing(true);

      try {
        setProgress(25);
        setStatus("Loading pixels...");
        const image = await loadImage(sourceUrl);
        if (runId !== processingRunRef.current) return;

        const canvas = document.createElement("canvas");
        const width =
          mode === "resize"
            ? Math.max(16, Math.min(8000, Math.round(targetWidth || sourceDetails.width)))
            : sourceDetails.width;
        const height =
          mode === "resize"
            ? Math.max(1, Math.round((width / sourceDetails.width) * sourceDetails.height))
            : sourceDetails.height;
        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");
        if (!context) {
          setStatus("Canvas context unavailable.");
          return;
        }

        setProgress(50);
        setStatus("Rendering preview...");
        if (resolvedOutputMimeType === "image/jpeg") {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, width, height);
        }
        context.drawImage(image, 0, 0, width, height);

        const qualityValue = lossyOutput ? quality : undefined;
        setProgress(72);
        setStatus("Encoding output...");
        let outputMimeType: OutputMimeType = resolvedOutputMimeType;
        let outputBlob = await canvasToBlob(canvas, outputMimeType, qualityValue);

        if (!outputBlob) {
          outputMimeType = "image/png";
          outputBlob = await canvasToBlob(canvas, outputMimeType);
        }
        if (!outputBlob) {
          setStatus("Failed to encode image output.");
          return;
        }

        if (runId !== processingRunRef.current) return;

        const outputUrl = URL.createObjectURL(outputBlob);
        if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = outputUrl;

        const baseName = stripFileExtension(file.name) || "image";
        const suffix =
          mode === "resize"
            ? "resized"
            : mode === "compress"
              ? "compressed"
              : mode === "jpg-to-png"
                ? "converted"
                : "web-optimized";
        const downloadName = `${baseName}-${suffix}.${extensionFromMimeType(outputMimeType)}`;

        setResultDetails({
          url: outputUrl,
          downloadName,
          filename: downloadName,
          sizeBytes: outputBlob.size,
          mimeType: outputMimeType,
          width,
          height,
        });

        setProgress(100);
        const sizeSummary = `${formatBytes(sourceDetails.sizeBytes)} -> ${formatBytes(outputBlob.size)}`;
        setStatus(`Done (${sizeSummary}). ${trigger === "auto" ? "Auto-preview updated." : "Ready to download."}`);
        trackEvent("tool_image_process", { mode, trigger, outputType: outputMimeType });
        emitShareSignal({ action: "success", context: mode });
      } catch {
        setStatus("Image processing failed. Please retry.");
      } finally {
        if (runId === processingRunRef.current) setProcessing(false);
      }
    },
    [file, lossyOutput, mode, quality, resolvedOutputMimeType, sourceDetails, sourceUrl, targetWidth],
  );

  useEffect(() => {
    if (!autoPreview || !file || !sourceDetails) return;
    const timeout = setTimeout(() => {
      void processImage("auto");
    }, 140);
    return () => clearTimeout(timeout);
  }, [autoPreview, file, processImage, quality, sourceDetails, targetWidth, outputChoice]);

  const persistWorkflowLibrary = useCallback((nextLibrary: SavedImageWorkflow[]) => {
    setWorkflowLibrary(nextLibrary);
    writeImageWorkflowLibrary(nextLibrary);
  }, []);

  const persistWorkflowRunHistory = useCallback((nextHistory: ImageWorkflowRunHistoryEntry[]) => {
    setWorkflowRunHistory(nextHistory);
    writeImageWorkflowRunHistory(nextHistory);
  }, []);

  const canSendToWorkflowTool = useCallback(
    (targetToolId: ImageToolId): boolean => {
      if (!resultDetails) return false;
      if (targetToolId === "png-to-webp") return resultDetails.mimeType === "image/png";
      if (targetToolId === "jpg-to-png") return resultDetails.mimeType === "image/jpeg";
      return true;
    },
    [resultDetails],
  );

  const saveWorkflow = useCallback(() => {
    const normalizedName = sanitizeImageWorkflowName(workflowName);
    const steps = buildSavedWorkflowSteps(sourceToolId, workflowTargets);
    if (!normalizedName) {
      setStatus("Add a workflow name before saving.");
      return;
    }
    if (steps.length < 2) {
      setStatus("Choose at least one next tool for this workflow.");
      return;
    }

    const now = Date.now();
    const existing = workflowLibrary.find(
      (entry) => entry.sourceToolId === sourceToolId && entry.name.toLowerCase() === normalizedName.toLowerCase(),
    );

    const nextWorkflow: SavedImageWorkflow = existing
      ? {
          ...existing,
          steps,
          updatedAt: now,
        }
      : {
          id: crypto.randomUUID(),
          name: normalizedName,
          sourceToolId,
          steps,
          createdAt: now,
          updatedAt: now,
          runCount: 0,
          lastRunAt: null,
        };

    const nextLibrary = [nextWorkflow, ...workflowLibrary.filter((entry) => entry.id !== nextWorkflow.id)].slice(0, 60);
    persistWorkflowLibrary(nextLibrary);
    setStatus(`Workflow "${nextWorkflow.name}" saved.`);
    trackEvent("tool_workflow_save", { sourceToolId, steps: steps.length });
  }, [persistWorkflowLibrary, sourceToolId, workflowLibrary, workflowName, workflowTargets]);

  const deleteWorkflow = useCallback(
    (workflowId: string) => {
      const nextLibrary = workflowLibrary.filter((entry) => entry.id !== workflowId);
      persistWorkflowLibrary(nextLibrary);
      setStatus("Workflow removed.");
    },
    [persistWorkflowLibrary, workflowLibrary],
  );

  const markWorkflowRun = useCallback(
    (workflow: SavedImageWorkflow, runContext: ImageWorkflowRunContext) => {
      const now = Date.now();
      const nextLibrary = workflowLibrary.map((entry) =>
        entry.id === workflow.id
          ? {
              ...entry,
              runCount: entry.runCount + 1,
              lastRunAt: now,
              updatedAt: now,
            }
          : entry,
      );
      persistWorkflowLibrary(nextLibrary);

      const historyEntry: ImageWorkflowRunHistoryEntry = {
        id: crypto.randomUUID(),
        runId: runContext.runId,
        workflowId: workflow.id,
        workflowName: workflow.name,
        sourceToolId: workflow.sourceToolId,
        steps: workflow.steps,
        createdAt: now,
      };
      const nextHistory = [historyEntry, ...workflowRunHistory].slice(0, IMAGE_WORKFLOW_RUN_HISTORY_LIMIT);
      persistWorkflowRunHistory(nextHistory);
    },
    [persistWorkflowLibrary, persistWorkflowRunHistory, workflowLibrary, workflowRunHistory],
  );

  const runSavedWorkflow = useCallback(
    async (workflow: SavedImageWorkflow) => {
      if (!resultDetails) return;
      if (workflow.steps.length < 2) {
        setStatus("This workflow has no next step.");
        return;
      }

      const targetToolId = workflow.steps[1];
      if (!canSendToWorkflowTool(targetToolId)) {
        setStatus(`Current output format cannot be sent to ${getImageToolLabel(targetToolId)}.`);
        return;
      }

      const runContext = createImageWorkflowRunContext(workflow, 1);
      setStatus(`Running workflow "${workflow.name}"...`);
      const ok = await handoffImageResultToTool({
        sourceToolId,
        targetToolId,
        fileName: resultDetails.downloadName,
        mimeType: resultDetails.mimeType,
        sourceUrl: resultDetails.url,
        runContext,
      });
      if (!ok) {
        setStatus("Could not start saved workflow.");
      } else {
        markWorkflowRun(workflow, runContext);
        trackEvent("tool_workflow_run", { sourceToolId, workflowId: workflow.id, steps: workflow.steps.length });
      }
    },
    [canSendToWorkflowTool, markWorkflowRun, resultDetails, sourceToolId],
  );

  const rerunWorkflowFromHistory = useCallback(
    async (entry: ImageWorkflowRunHistoryEntry) => {
      const libraryWorkflow = workflowLibrary.find((workflow) => workflow.id === entry.workflowId);
      const fallbackWorkflow: SavedImageWorkflow = {
        id: entry.workflowId,
        name: entry.workflowName,
        sourceToolId: entry.sourceToolId,
        steps: entry.steps,
        createdAt: entry.createdAt,
        updatedAt: entry.createdAt,
        runCount: 0,
        lastRunAt: null,
      };
      await runSavedWorkflow(libraryWorkflow ?? fallbackWorkflow);
    },
    [runSavedWorkflow, workflowLibrary],
  );

  const sendToWorkflowTool = useCallback(
    async (targetToolId: ImageToolId, runContext?: ImageWorkflowRunContext) => {
      if (!resultDetails) return;
      setStatus(`Sending output to ${getImageToolLabel(targetToolId)}...`);
      const ok = await handoffImageResultToTool({
        sourceToolId,
        targetToolId,
        fileName: resultDetails.downloadName,
        mimeType: resultDetails.mimeType,
        sourceUrl: resultDetails.url,
        ...(runContext ? { runContext } : {}),
      });
      if (!ok) {
        setStatus("Could not hand off this output to the next tool.");
      } else {
        trackEvent("tool_workflow_handoff", { sourceMode: mode, targetToolId, inWorkflowRun: Boolean(runContext) });
      }
    },
    [mode, resultDetails, sourceToolId],
  );

  const continueWorkflowRun = useCallback(async () => {
    if (!nextWorkflowStep) return;
    if (!canSendToWorkflowTool(nextWorkflowStep.nextToolId)) {
      setStatus(`Current output format cannot be sent to ${getImageToolLabel(nextWorkflowStep.nextToolId)}.`);
      return;
    }
    await sendToWorkflowTool(nextWorkflowStep.nextToolId, nextWorkflowStep.nextRunContext);
  }, [canSendToWorkflowTool, nextWorkflowStep, sendToWorkflowTool]);

  return (
    <section className="tool-surface">
      <h2>{config.title}</h2>
      <p className="supporting-text">{config.description}</p>

      <label className="field">
        <span>Choose image</span>
        <input
          ref={fileInputRef}
          type="file"
          accept={config.accept}
          onChange={(event) => {
            void handleSelectedFile(event.target.files?.[0] ?? null);
          }}
        />
      </label>

      <div className="field-grid">
        {config.supportsResize ? (
          <label className="field">
            <span>Target width (px)</span>
            <input
              type="number"
              min={16}
              max={8000}
              value={targetWidth}
              onChange={(event) => setTargetWidth(Number(event.target.value))}
            />
            {computedResizeHeight ? (
              <small className="supporting-text">Estimated output: {targetWidth} x {computedResizeHeight}px</small>
            ) : null}
          </label>
        ) : null}

        {!config.fixedOutput ? (
          <label className="field">
            <span>Output format</span>
            <select value={outputChoice} onChange={(event) => setOutputChoice(event.target.value as OutputFormatChoice)}>
              {mode === "resize" ? <option value="original">Keep original format</option> : null}
              {(mode === "resize" || mode === "compress") && <option value="image/webp">WebP</option>}
              {(mode === "resize" || mode === "compress") && <option value="image/jpeg">JPEG</option>}
              {mode === "resize" && <option value="image/png">PNG</option>}
            </select>
          </label>
        ) : (
          <div className="result-row">
            <span>Output format</span>
            <strong>{labelForMimeType(config.fixedOutput)}</strong>
          </div>
        )}

        {config.supportsQuality && lossyOutput ? (
          <label className="field">
            <span>Quality ({quality.toFixed(2)})</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={quality}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
            <small className="supporting-text">Lower quality means smaller file size.</small>
          </label>
        ) : null}
      </div>

      <div className="button-row">
        <button
          className="action-button"
          type="button"
          disabled={!file || processing}
          onClick={() => {
            void processImage("manual");
          }}
        >
          {processing ? "Processing..." : "Process now"}
        </button>
        <button className="action-button secondary" type="button" onClick={resetAll}>
          Clear
        </button>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={autoPreview}
            onChange={(event) => setAutoPreview(event.target.checked)}
          />
          Auto preview on changes
        </label>
      </div>

      <div className="progress-panel" aria-live="polite">
        <p className="supporting-text">{status}</p>
        <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <small className="supporting-text">{progress}% complete</small>
      </div>

      <div className="image-compare-grid">
        <article className="image-card">
          <h3>Original</h3>
          <div className="image-frame">
            {sourceUrl ? (
              <NextImage
                src={sourceUrl}
                alt="Original uploaded image preview"
                width={sourceDetails?.width ?? 800}
                height={sourceDetails?.height ?? 600}
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
                unoptimized
              />
            ) : (
              <p className="image-placeholder">Select a file to preview the original image.</p>
            )}
          </div>
          {sourceDetails ? (
            <dl className="image-meta">
              <div>
                <dt>Name</dt>
                <dd>{sourceDetails.filename}</dd>
              </div>
              <div>
                <dt>Format</dt>
                <dd>{labelForMimeType(sourceDetails.mimeType)}</dd>
              </div>
              <div>
                <dt>Dimensions</dt>
                <dd>
                  {sourceDetails.width} x {sourceDetails.height}
                </dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>{formatBytes(sourceDetails.sizeBytes)}</dd>
              </div>
            </dl>
          ) : null}
        </article>

        <article className="image-card">
          <h3>Converted</h3>
          <div className="image-frame">
            {resultDetails ? (
              <NextImage
                src={resultDetails.url}
                alt="Processed image preview"
                width={resultDetails.width}
                height={resultDetails.height}
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
                unoptimized
              />
            ) : (
              <p className="image-placeholder">Converted output will appear here.</p>
            )}
          </div>
          {resultDetails ? (
            <dl className="image-meta">
              <div>
                <dt>Name</dt>
                <dd>{resultDetails.downloadName}</dd>
              </div>
              <div>
                <dt>Format</dt>
                <dd>{labelForMimeType(resultDetails.mimeType)}</dd>
              </div>
              <div>
                <dt>Dimensions</dt>
                <dd>
                  {resultDetails.width} x {resultDetails.height}
                </dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>{formatBytes(resultDetails.sizeBytes)}</dd>
              </div>
            </dl>
          ) : null}
        </article>
      </div>

      {comparisonText ? <p className="supporting-text image-summary">{comparisonText}</p> : null}

      {resultDetails ? (
        <>
          <a
            className="action-link"
            href={resultDetails.url}
            download={resultDetails.downloadName}
            onClick={() => emitShareSignal({ action: "download", context: mode })}
          >
            Download {labelForMimeType(resultDetails.mimeType)}
          </a>
          <div className="button-row">
            {IMAGE_WORKFLOW_SUGGESTIONS_BY_MODE[mode].map((suggestion) => (
              <button
                key={suggestion.targetToolId}
                className="action-button secondary"
                type="button"
                disabled={processing || !canSendToWorkflowTool(suggestion.targetToolId)}
                onClick={() => {
                  void sendToWorkflowTool(suggestion.targetToolId);
                }}
              >
                {suggestion.label}
              </button>
            ))}
          </div>
          {nextWorkflowStep ? (
            <div className="button-row">
              <button
                className="action-button secondary"
                type="button"
                disabled={processing || !canSendToWorkflowTool(nextWorkflowStep.nextToolId)}
                onClick={() => {
                  void continueWorkflowRun();
                }}
              >
                Continue workflow -&gt; {getImageToolLabel(nextWorkflowStep.nextToolId)}
              </button>
            </div>
          ) : incomingRunContext && incomingRunContext.steps[incomingRunContext.currentStepIndex] === sourceToolId ? (
            <p className="supporting-text">
              Workflow &quot;{incomingRunContext.workflowName}&quot; completed at {getImageToolLabel(sourceToolId)}.
            </p>
          ) : null}
        </>
      ) : null}

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Workflow chaining</h3>
          <span className="supporting-text">Save reusable chains and rerun them in one click.</span>
        </div>
        <div className="field-grid">
          <label className="field">
            <span>Workflow name</span>
            <input
              type="text"
              value={workflowName}
              onChange={(event) => setWorkflowName(event.target.value)}
              placeholder={`${getImageToolLabel(sourceToolId)} chain`}
            />
          </label>
          {[0, 1, 2].map((index) => (
            <label key={index} className="field">
              <span>Step {index + 1}</span>
              <select
                value={workflowTargets[index]}
                onChange={(event) => {
                  const value = event.target.value as ImageToolId | "";
                  setWorkflowTargets((current) => {
                    const next = [...current];
                    next[index] = value;
                    return next as Array<ImageToolId | "">;
                  });
                }}
              >
                <option value="">None</option>
                {workflowTargetOptions.map((target) => (
                  <option key={target} value={target}>
                    {getImageToolLabel(target)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="button-row">
          <button className="action-button secondary" type="button" onClick={saveWorkflow}>
            Save workflow
          </button>
          <button
            className="action-button secondary"
            type="button"
            onClick={() => setWorkflowTargets(createDefaultWorkflowTargets(sourceToolId))}
          >
            Reset steps
          </button>
        </div>

        {savedWorkflows.length === 0 ? (
          <p className="supporting-text">No saved workflows for this tool yet.</p>
        ) : (
          <ul className="plain-list">
            {savedWorkflows.map((workflow) => (
              <li key={workflow.id}>
                <div className="history-line">
                  <strong>{workflow.name}</strong>
                  <span className="supporting-text">
                    {workflow.steps.map((step) => getImageToolLabel(step)).join(" -> ")} | Runs:{" "}
                    {formatNumericValue(workflow.runCount)}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    disabled={!resultDetails || processing}
                    onClick={() => {
                      void runSavedWorkflow(workflow);
                    }}
                  >
                    Run now
                  </button>
                  <button className="action-button secondary" type="button" onClick={() => deleteWorkflow(workflow.id)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <h3>Run history</h3>
        {runHistory.length === 0 ? (
          <p className="supporting-text">No workflow runs yet for this tool.</p>
        ) : (
          <ul className="plain-list">
            {runHistory.map((entry) => (
              <li key={entry.id}>
                <div className="history-line">
                  <strong>{entry.workflowName}</strong>
                  <span className="supporting-text">
                    {entry.steps.map((step) => getImageToolLabel(step)).join(" -> ")} |{" "}
                    {new Date(entry.createdAt).toLocaleString("en-US")}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    className="action-button secondary"
                    type="button"
                    disabled={!resultDetails || processing}
                    onClick={() => {
                      void rerunWorkflowFromHistory(entry);
                    }}
                  >
                    Re-run from history
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
