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
  MonitorUp,
} from "lucide-react";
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
  ToolHeading,
  buildSavedWorkflowSteps,
  canvasToBlob,
  clampInteger,
  createDefaultWorkflowTargets,
  createImageWorkflowRunContext,
  extensionFromMimeType,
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

type CropAspectPreset = "free" | "1:1" | "4:3" | "16:9" | "3:2";

const CROP_ASPECT_PRESETS: CropAspectPreset[] = ["free", "1:1", "4:3", "16:9", "3:2"];

const CROP_ASPECT_RATIO_MAP: Record<Exclude<CropAspectPreset, "free">, number> = {
  "1:1": 1,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
  "3:2": 3 / 2,
};

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function getCropAspectRatio(preset: CropAspectPreset): number | null {
  if (preset === "free") return null;
  return CROP_ASPECT_RATIO_MAP[preset];
}

function clampCropRect(crop: CropRect, details: ImageDetails): CropRect {
  const width = clampInteger(crop.width, 1, details.width);
  const height = clampInteger(crop.height, 1, details.height);
  const x = clampInteger(crop.x, 0, Math.max(0, details.width - width));
  const y = clampInteger(crop.y, 0, Math.max(0, details.height - height));
  return { x, y, width, height };
}

function createCenteredCrop(details: ImageDetails, aspectRatio: number | null, fillRatio = 0.86): CropRect {
  const safeFill = Math.max(0.1, Math.min(1, fillRatio));
  let width = Math.max(1, Math.round(details.width * safeFill));
  let height = Math.max(1, Math.round(details.height * safeFill));

  if (aspectRatio && aspectRatio > 0) {
    let candidateHeight = Math.round(width / aspectRatio);
    if (candidateHeight > details.height * safeFill) {
      candidateHeight = Math.round(details.height * safeFill);
      width = Math.round(candidateHeight * aspectRatio);
    }
    height = Math.max(1, candidateHeight);
    if (height > details.height) {
      height = details.height;
      width = Math.max(1, Math.round(height * aspectRatio));
    }
    if (width > details.width) {
      width = details.width;
      height = Math.max(1, Math.round(width / aspectRatio));
    }
  }

  const x = Math.max(0, Math.round((details.width - width) / 2));
  const y = Math.max(0, Math.round((details.height - height) / 2));
  return clampCropRect({ x, y, width, height }, details);
}

export function ImageCropperTool({ incomingFile }: { incomingFile?: ImageWorkflowIncomingFile | null }) {
  const sourceToolId: ImageToolId = "image-cropper";
  const workflowTargetOptions = getImageWorkflowTargetOptions(sourceToolId);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceDetails, setSourceDetails] = useState<ImageDetails | null>(null);
  const [resultDetails, setResultDetails] = useState<OutputImageDetails | null>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 0, height: 0 });
  const [aspectPreset, setAspectPreset] = useState<CropAspectPreset>("free");
  const [lockAspect, setLockAspect] = useState(false);
  const [scalePercent, setScalePercent] = useState(100);
  const [outputMimeType, setOutputMimeType] = useState<OutputMimeType>("image/png");
  const [quality, setQuality] = useState(0.9);
  const [autoPreview, setAutoPreview] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState("Upload an image to crop.");

  const sourceUrlRef = useRef("");
  const resultUrlRef = useRef("");
  const runIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const incomingTokenRef = useRef("");
  const [workflowLibrary, setWorkflowLibrary] = useState<SavedImageWorkflow[]>([]);
  const [workflowRunHistory, setWorkflowRunHistory] = useState<ImageWorkflowRunHistoryEntry[]>([]);
  const [workflowName, setWorkflowName] = useState(() => `${getImageToolLabel(sourceToolId)} chain`);
  const [workflowTargets, setWorkflowTargets] = useState<(ImageToolId | "")[]>(
    () => createDefaultWorkflowTargets(sourceToolId),
  );
  const incomingRunContext = incomingFile?.runContext;

  const lossyOutput = outputMimeType === "image/jpeg" || outputMimeType === "image/webp";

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

  const clearOutput = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = "";
    }
    setResultDetails(null);
  }, []);

  const updateCropField = useCallback(
    (field: keyof CropRect, value: number) => {
      if (!sourceDetails) return;
      setCrop((current) => {
        const next: CropRect = { ...current, [field]: value };
        const ratio = lockAspect ? getCropAspectRatio(aspectPreset) : null;
        if (ratio && field === "width") next.height = Math.max(1, Math.round(next.width / ratio));
        if (ratio && field === "height") next.width = Math.max(1, Math.round(next.height * ratio));
        return clampCropRect(next, sourceDetails);
      });
      clearOutput();
    },
    [aspectPreset, clearOutput, lockAspect, sourceDetails],
  );

  const handleFile = useCallback(
    async (candidate: File | null) => {
      if (!candidate) return;
      if (!candidate.type.startsWith("image/")) {
        setStatus("Please upload a valid image.");
        return;
      }
      const objectUrl = URL.createObjectURL(candidate);
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = objectUrl;
      setSourceUrl(objectUrl);
      setFile(candidate);
      clearOutput();
      try {
        const image = await loadImage(objectUrl);
        const details: ImageDetails = {
          filename: candidate.name,
          sizeBytes: candidate.size,
          mimeType: candidate.type || "image/png",
          width: image.width,
          height: image.height,
        };
        setSourceDetails(details);
        setCrop(createCenteredCrop(details, getCropAspectRatio(aspectPreset), 0.86));
        setStatus("Image loaded. Adjust crop settings.");
      } catch {
        setStatus("Could not read the image.");
      }
    },
    [aspectPreset, clearOutput],
  );

  useEffect(() => {
    if (!incomingFile || incomingTokenRef.current === incomingFile.token) return;
    incomingTokenRef.current = incomingFile.token;
    setStatus(`Workflow handoff received from ${incomingFile.sourceToolId}.`);
    void handleFile(incomingFile.file);
  }, [handleFile, incomingFile]);

  const processCrop = useCallback(
    async (trigger: "manual" | "auto") => {
      if (!file || !sourceDetails || !sourceUrl) return;
      const runId = ++runIdRef.current;
      setProcessing(true);
      try {
        const image = await loadImage(sourceUrl);
        if (runId !== runIdRef.current) return;
        const safeCrop = clampCropRect(crop, sourceDetails);
        const scaleFactor = Math.max(0.1, Math.min(3, scalePercent / 100));
        const outputWidth = Math.max(1, Math.round(safeCrop.width * scaleFactor));
        const outputHeight = Math.max(1, Math.round(safeCrop.height * scaleFactor));
        const canvas = document.createElement("canvas");
        canvas.width = outputWidth;
        canvas.height = outputHeight;
        const context = canvas.getContext("2d");
        if (!context) {
          setStatus("Canvas context unavailable.");
          return;
        }
        context.drawImage(image, safeCrop.x, safeCrop.y, safeCrop.width, safeCrop.height, 0, 0, outputWidth, outputHeight);
        const blob = await canvasToBlob(canvas, outputMimeType, lossyOutput ? quality : undefined);
        if (!blob) {
          setStatus("Failed to encode cropped output.");
          return;
        }
        const outputUrl = URL.createObjectURL(blob);
        if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = outputUrl;
        const baseName = stripFileExtension(file.name) || "image";
        const downloadName = `${baseName}-cropped.${extensionFromMimeType(outputMimeType)}`;
        setResultDetails({
          url: outputUrl,
          downloadName,
          filename: downloadName,
          sizeBytes: blob.size,
          mimeType: outputMimeType,
          width: outputWidth,
          height: outputHeight,
        });
        setStatus(trigger === "auto" ? "Auto preview updated." : "Cropped output ready.");
        trackEvent("tool_image_crop", { outputType: outputMimeType, trigger, aspectPreset, scalePercent });
        emitShareSignal({ action: "success", context: "image-cropper" });
      } catch {
        setStatus("Cropping failed.");
      } finally {
        if (runId === runIdRef.current) setProcessing(false);
      }
    },
    [aspectPreset, crop, file, lossyOutput, outputMimeType, quality, scalePercent, sourceDetails, sourceUrl],
  );

  useEffect(() => {
    if (!autoPreview || !sourceDetails || !file) return;
    const timeout = setTimeout(() => {
      void processCrop("auto");
    }, 180);
    return () => clearTimeout(timeout);
  }, [autoPreview, crop, file, outputMimeType, processCrop, quality, scalePercent, sourceDetails]);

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
        trackEvent("tool_workflow_handoff", {
          sourceMode: "image-cropper",
          targetToolId,
          inWorkflowRun: Boolean(runContext),
        });
      }
    },
    [resultDetails, sourceToolId],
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
      <ToolHeading icon={MonitorUp} title="Image cropper" subtitle="Crop with ratio presets, precision controls, scaling, and instant downloads." />
      <label className="field">
        <span>Choose image</span>
        <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void handleFile(event.target.files?.[0] ?? null)} />
      </label>
      <div className="chip-list">
        {CROP_ASPECT_PRESETS.map((preset) => (
          <button key={preset} className="chip-button" type="button" onClick={() => {
            setAspectPreset(preset);
            if (preset === "free") setLockAspect(false);
            if (sourceDetails && preset !== "free") {
              setLockAspect(true);
              setCrop(createCenteredCrop(sourceDetails, getCropAspectRatio(preset), 0.86));
            }
          }}>
            {preset}
          </button>
        ))}
      </div>
      <div className="field-grid">
        <label className="field"><span>X</span><input type="number" value={crop.x} onChange={(event) => updateCropField("x", Number(event.target.value))} disabled={!sourceDetails} /></label>
        <label className="field"><span>Y</span><input type="number" value={crop.y} onChange={(event) => updateCropField("y", Number(event.target.value))} disabled={!sourceDetails} /></label>
        <label className="field"><span>Width</span><input type="number" value={crop.width} onChange={(event) => updateCropField("width", Number(event.target.value))} disabled={!sourceDetails} /></label>
        <label className="field"><span>Height</span><input type="number" value={crop.height} onChange={(event) => updateCropField("height", Number(event.target.value))} disabled={!sourceDetails} /></label>
        <label className="field"><span>Scale ({scalePercent}%)</span><input type="range" min={10} max={200} step={5} value={scalePercent} onChange={(event) => setScalePercent(Number(event.target.value))} /></label>
        <label className="field"><span>Format</span><select value={outputMimeType} onChange={(event) => setOutputMimeType(event.target.value as OutputMimeType)}><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label>
      </div>
      {lossyOutput ? <label className="field"><span>Quality ({quality.toFixed(2)})</span><input type="range" min={0.1} max={1} step={0.05} value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></label> : null}
      <div className="button-row">
        <label className="checkbox"><input type="checkbox" checked={lockAspect} onChange={(event) => setLockAspect(event.target.checked)} disabled={aspectPreset === "free"} />Lock aspect ratio</label>
        <label className="checkbox"><input type="checkbox" checked={autoPreview} onChange={(event) => setAutoPreview(event.target.checked)} />Auto preview</label>
        <button className="action-button" type="button" onClick={() => void processCrop("manual")} disabled={!sourceDetails || processing}>{processing ? "Cropping..." : "Crop now"}</button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <div className="image-compare-grid">
        <article className="image-card"><h3>Original</h3><div className="image-frame">{sourceUrl ? <NextImage src={sourceUrl} alt="Original crop source" width={sourceDetails?.width ?? 800} height={sourceDetails?.height ?? 600} style={{ width: "100%", height: "100%", objectFit: "contain" }} unoptimized /> : <p className="image-placeholder">Upload an image first.</p>}</div></article>
        <article className="image-card"><h3>Cropped</h3><div className="image-frame">{resultDetails ? <NextImage src={resultDetails.url} alt="Cropped output preview" width={resultDetails.width} height={resultDetails.height} style={{ width: "100%", height: "100%", objectFit: "contain" }} unoptimized /> : <p className="image-placeholder">Crop output appears here.</p>}</div></article>
      </div>
      {resultDetails ? (
        <>
          <a
            className="action-link"
            href={resultDetails.url}
            download={resultDetails.downloadName}
            onClick={() => emitShareSignal({ action: "download", context: "image-cropper" })}
          >
            Download cropped {labelForMimeType(resultDetails.mimeType)}
          </a>
          <div className="button-row">
            <button className="action-button secondary" type="button" onClick={() => void sendToWorkflowTool("image-compressor")} disabled={processing}>
              Send to compressor
            </button>
            <button className="action-button secondary" type="button" onClick={() => void sendToWorkflowTool("png-to-webp")} disabled={processing || !canSendToWorkflowTool("png-to-webp")}>
              Send to PNG -&gt; WebP
            </button>
            <button className="action-button secondary" type="button" onClick={() => void sendToWorkflowTool("image-to-pdf")} disabled={processing}>
              Send to Image -&gt; PDF
            </button>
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
