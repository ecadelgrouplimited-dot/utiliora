"use client";

import NextImage from "next/image";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Download,
  Hash,
  Printer,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  ToolSessionControls,
  clampInteger,
  detectTableDelimiter,
  downloadBlobFile,
  downloadCsv,
  downloadDataUrl,
  downloadTextFile,
  escapeHtml,
  formatNumericValue,
  loadJsZipModule,
  normalizeHexColor,
  openPrintWindow,
  parseDelimitedTable,
  readTextFileWithLimit,
  splitNonEmptyLines,
  useToolSession,
} from "./shared";

type BarcodeFormat = "CODE128" | "CODE39" | "EAN13" | "EAN8" | "UPC" | "ITF14";
type BarcodeInputMode = "single" | "mapped";
type BarcodeEncodeSource = "barcode" | "label";
type BarcodeTextSource = "none" | "barcode" | "label" | "encoded";
type BarcodeStylePresetId = "compact" | "retail" | "shipping" | "custom";
type BarcodeWorkflowPresetId = "scan-code-show-code" | "scan-code-show-label" | "scan-label-show-code" | "custom";
type BarcodeLabelSheetTemplateId = "free-grid" | "avery-5160" | "avery-5163" | "avery-5167" | "a4-24";

const BARCODE_MAX_ROWS = 40;
const BARCODE_WORKSPACE_VERSION = 1;
const BARCODE_WORKSPACE_STORAGE_BASE = "utiliora-barcode-workspace-v1";
const BARCODE_DEFAULT_RAW_VALUES = "123456789012|SKU-BLUE-TEE-M\n123456789019|SKU-BLACK-TEE-L";

const BARCODE_FORMAT_OPTIONS: Array<{ value: BarcodeFormat; label: string; hint: string }> = [
  { value: "CODE128", label: "CODE128", hint: "General-purpose alphanumeric labels" },
  { value: "CODE39", label: "CODE39", hint: "Warehouse and logistics IDs" },
  { value: "EAN13", label: "EAN13", hint: "Retail products (13 digits)" },
  { value: "EAN8", label: "EAN8", hint: "Compact retail (8 digits)" },
  { value: "UPC", label: "UPC-A", hint: "North American retail labels" },
  { value: "ITF14", label: "ITF-14", hint: "Shipping carton identifiers" },
];

const BARCODE_STYLE_PRESETS: Array<{
  id: Exclude<BarcodeStylePresetId, "custom">;
  label: string;
  hint: string;
  width: number;
  height: number;
  margin: number;
  fontSize: number;
  textMargin: number;
}> = [
  { id: "compact", label: "Compact", hint: "Tight labels and shelf tags", width: 1, height: 84, margin: 8, fontSize: 14, textMargin: 4 },
  { id: "retail", label: "Retail", hint: "Balanced for product labels", width: 2, height: 110, margin: 10, fontSize: 20, textMargin: 6 },
  { id: "shipping", label: "Shipping", hint: "Long-distance scan reliability", width: 3, height: 140, margin: 14, fontSize: 22, textMargin: 8 },
];

const BARCODE_WORKFLOW_PRESETS: Array<{
  id: Exclude<BarcodeWorkflowPresetId, "custom">;
  label: string;
  hint: string;
  encodeSource: BarcodeEncodeSource;
  textSource: BarcodeTextSource;
  format?: BarcodeFormat;
}> = [
  {
    id: "scan-code-show-code",
    label: "Standard labels",
    hint: "Scanner returns barcode number and the same number is printed.",
    encodeSource: "barcode",
    textSource: "barcode",
  },
  {
    id: "scan-code-show-label",
    label: "SKU text labels",
    hint: "Scanner returns barcode number while printed text shows SKU/name.",
    encodeSource: "barcode",
    textSource: "label",
  },
  {
    id: "scan-label-show-code",
    label: "Scan SKU, show number",
    hint: "Scanner returns SKU/name while printed text shows barcode number.",
    encodeSource: "label",
    textSource: "barcode",
    format: "CODE128",
  },
];

interface BarcodeLabelSheetTemplate {
  id: Exclude<BarcodeLabelSheetTemplateId, "free-grid">;
  label: string;
  hint: string;
  pageSizeCss: "Letter" | "A4";
  columns: number;
  rows: number;
  labelWidthMm: number;
  labelHeightMm: number;
  columnGapMm: number;
  rowGapMm: number;
  pagePaddingMm: [number, number, number, number];
}

const BARCODE_LABEL_SHEET_TEMPLATES: BarcodeLabelSheetTemplate[] = [
  {
    id: "avery-5160",
    label: "Avery 5160 (30 labels)",
    hint: "US Letter, 3 x 10, 2.625 x 1 in labels",
    pageSizeCss: "Letter",
    columns: 3,
    rows: 10,
    labelWidthMm: 66.675,
    labelHeightMm: 25.4,
    columnGapMm: 3.175,
    rowGapMm: 0,
    pagePaddingMm: [12.7, 4.762, 12.7, 4.762],
  },
  {
    id: "avery-5163",
    label: "Avery 5163 (10 labels)",
    hint: "US Letter, 2 x 5, 4 x 2 in labels",
    pageSizeCss: "Letter",
    columns: 2,
    rows: 5,
    labelWidthMm: 101.6,
    labelHeightMm: 50.8,
    columnGapMm: 3.175,
    rowGapMm: 0,
    pagePaddingMm: [12.7, 4.762, 12.7, 4.762],
  },
  {
    id: "avery-5167",
    label: "Avery 5167 (80 labels)",
    hint: "US Letter, 4 x 20, 1.75 x 0.5 in labels",
    pageSizeCss: "Letter",
    columns: 4,
    rows: 20,
    labelWidthMm: 44.45,
    labelHeightMm: 12.7,
    columnGapMm: 3.175,
    rowGapMm: 0,
    pagePaddingMm: [12.7, 6.35, 12.7, 6.35],
  },
  {
    id: "a4-24",
    label: "A4 24-up (63.5 x 33.9mm)",
    hint: "A4, 3 x 8 shipping/product sticker sheet",
    pageSizeCss: "A4",
    columns: 3,
    rows: 8,
    labelWidthMm: 63.5,
    labelHeightMm: 33.9,
    columnGapMm: 2.5,
    rowGapMm: 0,
    pagePaddingMm: [12, 6.75, 12, 6.75],
  },
];

interface BarcodeInputRow {
  id: string;
  rowIndex: number;
  rawLine: string;
  barcodeValue: string;
  labelValue: string;
}

interface BarcodePreviewItem {
  id: string;
  rowIndex: number;
  barcodeValue: string;
  labelValue: string;
  encodedValue?: string;
  printedText?: string;
  dataUrl?: string;
  width?: number;
  height?: number;
  warning?: string;
  error?: string;
}

interface BarcodeNormalizationResult {
  normalizedValue?: string;
  warning?: string;
  error?: string;
}

interface BarcodeCsvRow {
  barcodeValue: string;
  labelValue: string;
}

interface BarcodeCsvImportResult {
  rows: BarcodeCsvRow[];
  usedHeaderMapping: boolean;
}

interface BarcodeWorkspaceState {
  rawValues: string;
  inputMode: BarcodeInputMode;
  importMode: TextUploadMergeMode;
  format: BarcodeFormat;
  encodeSource: BarcodeEncodeSource;
  textSource: BarcodeTextSource;
  workflowPreset: BarcodeWorkflowPresetId;
  labelSheetTemplate: BarcodeLabelSheetTemplateId;
  barWidth: number;
  barHeight: number;
  margin: number;
  lineColor: string;
  background: string;
  fontSize: number;
  textMargin: number;
  stylePreset: BarcodeStylePresetId;
  autoPreview: boolean;
}

interface BarcodeWorkspacePayload extends BarcodeWorkspaceState {
  version: number;
  updatedAt: number;
}

const BARCODE_DEFAULT_WORKSPACE_STATE: BarcodeWorkspaceState = {
  rawValues: BARCODE_DEFAULT_RAW_VALUES,
  inputMode: "mapped",
  importMode: "append",
  format: "CODE128",
  encodeSource: "barcode",
  textSource: "barcode",
  workflowPreset: "scan-code-show-code",
  labelSheetTemplate: "free-grid",
  barWidth: 2,
  barHeight: 110,
  margin: 10,
  lineColor: "#111111",
  background: "#ffffff",
  fontSize: 20,
  textMargin: 6,
  stylePreset: "retail",
  autoPreview: true,
};

function createDefaultBarcodeWorkspaceState(): BarcodeWorkspaceState {
  return { ...BARCODE_DEFAULT_WORKSPACE_STATE };
}

function sanitizeBarcodeWorkspaceState(candidate: unknown): BarcodeWorkspaceState | null {
  if (!candidate || typeof candidate !== "object") return null;
  const payload = candidate as Partial<BarcodeWorkspacePayload>;
  if (payload.version !== BARCODE_WORKSPACE_VERSION) return null;

  const defaults = BARCODE_DEFAULT_WORKSPACE_STATE;
  const safeRawValues =
    typeof payload.rawValues === "string"
      ? payload.rawValues.replace(/\u0000/g, "").slice(0, 12000)
      : defaults.rawValues;
  const safeInputMode: BarcodeInputMode = payload.inputMode === "single" ? "single" : "mapped";
  const safeImportMode: TextUploadMergeMode = payload.importMode === "replace" ? "replace" : "append";
  const safeFormat: BarcodeFormat = BARCODE_FORMAT_OPTIONS.some((option) => option.value === payload.format)
    ? (payload.format as BarcodeFormat)
    : defaults.format;
  const safeEncodeSource: BarcodeEncodeSource = payload.encodeSource === "label" ? "label" : "barcode";
  const safeTextSource: BarcodeTextSource =
    payload.textSource === "none" ||
    payload.textSource === "barcode" ||
    payload.textSource === "label" ||
    payload.textSource === "encoded"
      ? payload.textSource
      : defaults.textSource;
  const safeWorkflowPreset: BarcodeWorkflowPresetId =
    payload.workflowPreset === "scan-code-show-code" ||
    payload.workflowPreset === "scan-code-show-label" ||
    payload.workflowPreset === "scan-label-show-code" ||
    payload.workflowPreset === "custom"
      ? payload.workflowPreset
      : defaults.workflowPreset;
  const safeLabelSheetTemplate: BarcodeLabelSheetTemplateId =
    payload.labelSheetTemplate === "free-grid" ||
    BARCODE_LABEL_SHEET_TEMPLATES.some((template) => template.id === payload.labelSheetTemplate)
      ? (payload.labelSheetTemplate as BarcodeLabelSheetTemplateId)
      : defaults.labelSheetTemplate;
  const safeStylePreset: BarcodeStylePresetId =
    payload.stylePreset === "compact" ||
    payload.stylePreset === "retail" ||
    payload.stylePreset === "shipping" ||
    payload.stylePreset === "custom"
      ? payload.stylePreset
      : defaults.stylePreset;

  return {
    rawValues: safeRawValues,
    inputMode: safeInputMode,
    importMode: safeImportMode,
    format: safeFormat,
    encodeSource: safeEncodeSource,
    textSource: safeTextSource,
    workflowPreset: safeWorkflowPreset,
    labelSheetTemplate: safeLabelSheetTemplate,
    barWidth:
      typeof payload.barWidth === "number"
        ? clampInteger(payload.barWidth, 1, 6)
        : defaults.barWidth,
    barHeight:
      typeof payload.barHeight === "number"
        ? clampInteger(payload.barHeight, 40, 260)
        : defaults.barHeight,
    margin: typeof payload.margin === "number" ? clampInteger(payload.margin, 0, 40) : defaults.margin,
    lineColor:
      typeof payload.lineColor === "string"
        ? normalizeHexColor(payload.lineColor, defaults.lineColor)
        : defaults.lineColor,
    background:
      typeof payload.background === "string"
        ? normalizeHexColor(payload.background, defaults.background)
        : defaults.background,
    fontSize:
      typeof payload.fontSize === "number"
        ? clampInteger(payload.fontSize, 8, 48)
        : defaults.fontSize,
    textMargin:
      typeof payload.textMargin === "number"
        ? clampInteger(payload.textMargin, 0, 24)
        : defaults.textMargin,
    stylePreset: safeStylePreset,
    autoPreview: typeof payload.autoPreview === "boolean" ? payload.autoPreview : defaults.autoPreview,
  };
}

function sanitizeBarcodeFilePart(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "barcode";
}

function parseMappedBarcodeRow(line: string): Pick<BarcodeInputRow, "barcodeValue" | "labelValue"> {
  const delimiters = ["\t", "|", ";", ","];
  const delimiter = delimiters.find((entry) => line.includes(entry));
  if (!delimiter) {
    return { barcodeValue: line.trim(), labelValue: "" };
  }
  const parts = line.split(delimiter).map((part) => part.trim());
  const barcodeValue = parts[0] ?? "";
  const joiner = delimiter === "\t" ? " " : delimiter;
  const labelValue = parts.slice(1).join(joiner).trim();
  return { barcodeValue, labelValue };
}

function parseBarcodeRows(rawValues: string, mode: BarcodeInputMode): BarcodeInputRow[] {
  return splitNonEmptyLines(rawValues)
    .slice(0, BARCODE_MAX_ROWS)
    .map((rawLine, index) => {
      const mapped = mode === "mapped" ? parseMappedBarcodeRow(rawLine) : { barcodeValue: rawLine.trim(), labelValue: "" };
      return {
        id: `barcode-row-${index + 1}`,
        rowIndex: index + 1,
        rawLine,
        barcodeValue: mapped.barcodeValue,
        labelValue: mapped.labelValue,
      };
    });
}

function findHeaderColumnIndex(headers: string[], hints: string[]): number {
  return headers.findIndex((header) => hints.some((hint) => header.includes(hint)));
}

function parseBarcodeCsvImport(raw: string): BarcodeCsvImportResult {
  const delimiter = detectTableDelimiter(raw);
  if (!delimiter) {
    const rows = splitNonEmptyLines(raw)
      .slice(0, BARCODE_MAX_ROWS)
      .map((line) => ({ barcodeValue: line.trim(), labelValue: "" }));
    return { rows, usedHeaderMapping: false };
  }

  const table = parseDelimitedTable(raw, delimiter);
  if (!table.length) {
    return { rows: [], usedHeaderMapping: false };
  }

  const normalizedHeaders = table[0].map((cell) => cell.trim().toLowerCase());
  const barcodeHeaderIndex = findHeaderColumnIndex(normalizedHeaders, [
    "barcode",
    "barcode value",
    "code",
    "gtin",
    "upc",
    "ean",
    "item code",
    "product code",
    "id",
    "number",
  ]);
  const labelHeaderIndex = findHeaderColumnIndex(normalizedHeaders, ["label", "name", "sku", "product", "title", "description", "item"]);
  const hasHeader = barcodeHeaderIndex >= 0 || labelHeaderIndex >= 0;
  const dataRows = hasHeader ? table.slice(1) : table;

  const resolvedBarcodeIndex = barcodeHeaderIndex >= 0 ? barcodeHeaderIndex : 0;
  const fallbackLabelIndex = table[0].length > 1 ? 1 : -1;
  const resolvedLabelIndex =
    labelHeaderIndex >= 0 && labelHeaderIndex !== resolvedBarcodeIndex
      ? labelHeaderIndex
      : fallbackLabelIndex !== resolvedBarcodeIndex
        ? fallbackLabelIndex
        : -1;

  const rows = dataRows
    .map((row) => ({
      barcodeValue: (row[resolvedBarcodeIndex] ?? "").trim(),
      labelValue: (resolvedLabelIndex >= 0 ? row[resolvedLabelIndex] : "").trim(),
    }))
    .filter((row) => row.barcodeValue || row.labelValue)
    .slice(0, BARCODE_MAX_ROWS);

  return { rows, usedHeaderMapping: hasHeader };
}

function normalizeBarcodeValueForFormat(value: string, format: BarcodeFormat): BarcodeNormalizationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { error: "Missing encoded value for this row." };
  }

  if (format === "CODE128") {
    return { normalizedValue: trimmed };
  }

  if (format === "CODE39") {
    const upper = trimmed.toUpperCase();
    if (!/^[0-9A-Z \-.$/+%]+$/.test(upper)) {
      return { error: "CODE39 supports A-Z, 0-9, space, and - . $ / + % only." };
    }
    return upper === trimmed ? { normalizedValue: upper } : { normalizedValue: upper, warning: "Converted CODE39 value to uppercase." };
  }

  if (/[A-Za-z]/.test(trimmed)) {
    return {
      error: `${format} supports numeric payloads only. Use CODE128 to scan alphanumeric SKU values.`,
    };
  }

  const digits = trimmed.replace(/[^\d]+/g, "");
  const warnings: string[] = [];
  if (digits !== trimmed) {
    warnings.push("Removed non-digit characters for this numeric format.");
  }
  if (!digits) {
    return { error: `${format} accepts numeric digits only.` };
  }

  if (format === "EAN13") {
    if (digits.length !== 12 && digits.length !== 13) return { error: "EAN13 requires 12 or 13 digits." };
    if (digits.length === 12) warnings.push("Using 12 digits; checksum may be calculated by the barcode engine.");
    return { normalizedValue: digits, warning: warnings.join(" ") || undefined };
  }
  if (format === "EAN8") {
    if (digits.length !== 7 && digits.length !== 8) return { error: "EAN8 requires 7 or 8 digits." };
    if (digits.length === 7) warnings.push("Using 7 digits; checksum may be calculated by the barcode engine.");
    return { normalizedValue: digits, warning: warnings.join(" ") || undefined };
  }
  if (format === "UPC") {
    if (digits.length !== 11 && digits.length !== 12) return { error: "UPC-A requires 11 or 12 digits." };
    if (digits.length === 11) warnings.push("Using 11 digits; checksum may be calculated by the barcode engine.");
    return { normalizedValue: digits, warning: warnings.join(" ") || undefined };
  }
  if (format === "ITF14") {
    if (digits.length !== 13 && digits.length !== 14) return { error: "ITF-14 requires 13 or 14 digits." };
    if (digits.length === 13) warnings.push("Using 13 digits; checksum may be calculated by the barcode engine.");
    return { normalizedValue: digits, warning: warnings.join(" ") || undefined };
  }

  return { normalizedValue: trimmed };
}

export function BarcodeGeneratorTool() {
  const toolSession = useToolSession({
    toolKey: "barcode-generator",
    defaultSessionLabel: "Barcode workspace",
    newSessionPrefix: "barcode",
  });
  const workspaceStorageKey = toolSession.storageKey(BARCODE_WORKSPACE_STORAGE_BASE);
  const [storageReady, setStorageReady] = useState(false);
  const [rawValues, setRawValues] = useState(BARCODE_DEFAULT_RAW_VALUES);
  const [inputMode, setInputMode] = useState<BarcodeInputMode>("mapped");
  const [importMode, setImportMode] = useState<TextUploadMergeMode>("append");
  const [format, setFormat] = useState<BarcodeFormat>("CODE128");
  const [encodeSource, setEncodeSource] = useState<BarcodeEncodeSource>("barcode");
  const [textSource, setTextSource] = useState<BarcodeTextSource>("barcode");
  const [workflowPreset, setWorkflowPreset] = useState<BarcodeWorkflowPresetId>("scan-code-show-code");
  const [labelSheetTemplate, setLabelSheetTemplate] = useState<BarcodeLabelSheetTemplateId>("free-grid");

  const [barWidth, setBarWidth] = useState(2);
  const [barHeight, setBarHeight] = useState(110);
  const [margin, setMargin] = useState(10);
  const [lineColor, setLineColor] = useState("#111111");
  const [background, setBackground] = useState("#ffffff");
  const [fontSize, setFontSize] = useState(20);
  const [textMargin, setTextMargin] = useState(6);
  const [stylePreset, setStylePreset] = useState<BarcodeStylePresetId>("retail");

  const [autoPreview, setAutoPreview] = useState(true);
  const [status, setStatus] = useState("Configure scan/text behavior, then generate barcodes.");
  const [items, setItems] = useState<BarcodePreviewItem[]>([]);

  useEffect(() => {
    if (!toolSession.isReady) return;
    setStorageReady(false);
    let loadedState: BarcodeWorkspaceState | null = null;
    if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
      try {
        const raw = localStorage.getItem(workspaceStorageKey);
        if (raw) {
          loadedState = sanitizeBarcodeWorkspaceState(JSON.parse(raw));
        }
      } catch {
        loadedState = null;
      }
    }
    const nextState = loadedState ?? createDefaultBarcodeWorkspaceState();
    setRawValues(nextState.rawValues);
    setInputMode(nextState.inputMode);
    setImportMode(nextState.importMode);
    setFormat(nextState.format);
    setEncodeSource(nextState.encodeSource);
    setTextSource(nextState.textSource);
    setWorkflowPreset(nextState.workflowPreset);
    setLabelSheetTemplate(nextState.labelSheetTemplate);
    setBarWidth(nextState.barWidth);
    setBarHeight(nextState.barHeight);
    setMargin(nextState.margin);
    setLineColor(nextState.lineColor);
    setBackground(nextState.background);
    setFontSize(nextState.fontSize);
    setTextMargin(nextState.textMargin);
    setStylePreset(nextState.stylePreset);
    setAutoPreview(nextState.autoPreview);
    setItems([]);
    setStatus(loadedState ? `Loaded ${toolSession.sessionLabel}.` : "Started a new barcode workspace.");
    setStorageReady(true);
  }, [toolSession.isReady, toolSession.sessionId, toolSession.sessionLabel, workspaceStorageKey]);

  useEffect(() => {
    if (!toolSession.isReady || !storageReady) return;
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    const payload: BarcodeWorkspacePayload = {
      version: BARCODE_WORKSPACE_VERSION,
      updatedAt: Date.now(),
      rawValues,
      inputMode,
      importMode,
      format,
      encodeSource,
      textSource,
      workflowPreset,
      labelSheetTemplate,
      barWidth,
      barHeight,
      margin,
      lineColor: normalizeHexColor(lineColor, BARCODE_DEFAULT_WORKSPACE_STATE.lineColor),
      background: normalizeHexColor(background, BARCODE_DEFAULT_WORKSPACE_STATE.background),
      fontSize,
      textMargin,
      stylePreset,
      autoPreview,
    };
    try {
      localStorage.setItem(workspaceStorageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage write failures.
    }
  }, [
    autoPreview,
    background,
    barHeight,
    barWidth,
    encodeSource,
    fontSize,
    format,
    importMode,
    inputMode,
    labelSheetTemplate,
    lineColor,
    margin,
    rawValues,
    storageReady,
    stylePreset,
    textMargin,
    textSource,
    toolSession.isReady,
    workflowPreset,
    workspaceStorageKey,
  ]);

  const rows = useMemo(() => parseBarcodeRows(rawValues, inputMode), [rawValues, inputMode]);
  const successfulItems = useMemo(
    () => items.filter((item): item is BarcodePreviewItem & { dataUrl: string } => Boolean(item.dataUrl)),
    [items],
  );
  const firstItem = successfulItems[0];

  const applyWorkflowPreset = useCallback((presetId: Exclude<BarcodeWorkflowPresetId, "custom">) => {
    const preset = BARCODE_WORKFLOW_PRESETS.find((entry) => entry.id === presetId);
    if (!preset) return;
    setWorkflowPreset(preset.id);
    setEncodeSource(preset.encodeSource);
    setTextSource(preset.textSource);
    if (preset.format) {
      setFormat(preset.format);
    }
  }, []);

  const applyStylePreset = useCallback((presetId: Exclude<BarcodeStylePresetId, "custom">) => {
    const preset = BARCODE_STYLE_PRESETS.find((entry) => entry.id === presetId);
    if (!preset) return;
    setStylePreset(preset.id);
    setBarWidth(preset.width);
    setBarHeight(preset.height);
    setMargin(preset.margin);
    setFontSize(preset.fontSize);
    setTextMargin(preset.textMargin);
  }, []);

  const markCustomWorkflow = useCallback(() => setWorkflowPreset("custom"), []);
  const markCustomStyle = useCallback(() => setStylePreset("custom"), []);

  const generate = useCallback(
    async (trigger: "manual" | "auto") => {
      if (!rows.length) {
        setItems([]);
        setStatus("Add at least one row to generate.");
        return;
      }

      const { default: JsBarcode } = await import("jsbarcode");
      const nextItems = rows.map((row) => {
        const warnings: string[] = [];
        const barcodeValue = row.barcodeValue.trim();
        const labelValue = row.labelValue.trim();
        const encodedCandidate = encodeSource === "label" ? labelValue || barcodeValue : barcodeValue || labelValue;
        if (!encodedCandidate) {
          return {
            id: row.id,
            rowIndex: row.rowIndex,
            barcodeValue,
            labelValue,
            error: "Row has no value to encode. Fill barcode value or label.",
          } satisfies BarcodePreviewItem;
        }
        if (encodeSource === "label" && !labelValue && barcodeValue) {
          warnings.push("Label was empty, so encoded value fell back to barcode column.");
        }
        if (encodeSource === "barcode" && !barcodeValue && labelValue) {
          warnings.push("Barcode value was empty, so encoded value fell back to label column.");
        }

        const normalization = normalizeBarcodeValueForFormat(encodedCandidate, format);
        if (!normalization.normalizedValue) {
          return {
            id: row.id,
            rowIndex: row.rowIndex,
            barcodeValue,
            labelValue,
            error: normalization.error ?? "Invalid value for selected format.",
          } satisfies BarcodePreviewItem;
        }
        if (normalization.warning) {
          warnings.push(normalization.warning);
        }

        const encodedValue = normalization.normalizedValue;
        const displayValue = textSource !== "none";
        const printedText =
          textSource === "none"
            ? ""
            : textSource === "barcode"
              ? barcodeValue || encodedValue
              : textSource === "label"
                ? labelValue || barcodeValue || encodedValue
                : encodedValue;
        if (textSource === "label" && !labelValue) {
          warnings.push("Label text missing; printed text fell back to barcode value.");
        }

        const canvas = document.createElement("canvas");
        try {
          JsBarcode(canvas, encodedValue, {
            format,
            width: Math.max(1, Math.min(6, Math.round(barWidth))),
            height: Math.max(40, Math.min(260, Math.round(barHeight))),
            margin: Math.max(0, Math.min(40, Math.round(margin))),
            lineColor,
            background,
            displayValue,
            fontSize: Math.max(8, Math.min(48, Math.round(fontSize))),
            textMargin: Math.max(0, Math.min(24, Math.round(textMargin))),
            ...(displayValue ? { text: printedText } : {}),
          });
          return {
            id: row.id,
            rowIndex: row.rowIndex,
            barcodeValue,
            labelValue,
            encodedValue,
            printedText: displayValue ? printedText : "",
            dataUrl: canvas.toDataURL("image/png"),
            width: canvas.width,
            height: canvas.height,
            warning: warnings.join(" ") || undefined,
          } satisfies BarcodePreviewItem;
        } catch (error) {
          return {
            id: row.id,
            rowIndex: row.rowIndex,
            barcodeValue,
            labelValue,
            encodedValue,
            printedText: displayValue ? printedText : "",
            warning: warnings.join(" ") || undefined,
            error: error instanceof Error ? error.message : "Invalid value for selected format.",
          } satisfies BarcodePreviewItem;
        }
      });

      const successCount = nextItems.filter((item) => item.dataUrl).length;
      setItems(nextItems);
      setStatus(`${successCount}/${nextItems.length} generated (${trigger} run). Scanners return the encoded value shown in each card.`);
      trackEvent("tool_barcode_generate", {
        format,
        count: nextItems.length,
        successes: successCount,
        trigger,
        inputMode,
        encodeSource,
        textSource,
      });
    },
    [background, barHeight, barWidth, encodeSource, fontSize, format, inputMode, lineColor, margin, rows, textMargin, textSource],
  );

  useEffect(() => {
    if (!autoPreview) return;
    const timeout = setTimeout(() => generate("auto"), 220);
    return () => clearTimeout(timeout);
  }, [
    autoPreview,
    background,
    barHeight,
    barWidth,
    encodeSource,
    fontSize,
    format,
    generate,
    inputMode,
    lineColor,
    margin,
    rawValues,
    textMargin,
    textSource,
  ]);

  const exportCsv = () => {
    const rowsForCsv = items.map((item) => [
      String(item.rowIndex),
      item.barcodeValue,
      item.labelValue,
      item.encodedValue ?? "",
      item.printedText ?? "",
      item.error ? "error" : "ok",
      item.width ? String(item.width) : "",
      item.height ? String(item.height) : "",
      item.warning ?? "",
      item.error ?? "",
    ]);
    downloadCsv(
      "barcode-report.csv",
      ["Row", "Barcode value", "Label value", "Encoded value", "Printed text", "Status", "Width", "Height", "Warning", "Error"],
      rowsForCsv,
    );
    setStatus("Barcode CSV report exported.");
  };

  const exportJson = () => {
    const payload = items.map((item) => ({
      rowIndex: item.rowIndex,
      barcodeValue: item.barcodeValue,
      labelValue: item.labelValue,
      encodedValue: item.encodedValue ?? "",
      printedText: item.printedText ?? "",
      status: item.error ? "error" : "ok",
      warning: item.warning ?? "",
      error: item.error ?? "",
      width: item.width ?? 0,
      height: item.height ?? 0,
    }));
    downloadTextFile("barcode-report.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8;");
    setStatus("Barcode JSON report exported.");
  };

  const handleCsvUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const parsed = parseBarcodeCsvImport(raw);
        if (!parsed.rows.length) {
          setStatus("No usable rows were found in the uploaded file.");
          return;
        }

        const importedRaw = parsed.rows
          .map((row) => (row.labelValue ? `${row.barcodeValue}\t${row.labelValue}` : row.barcodeValue))
          .join("\n");
        const mergedRaw =
          importMode === "replace" || !rawValues.trim()
            ? importedRaw
            : `${rawValues.trimEnd()}\n${importedRaw.trimStart()}`;
        const totalRows = splitNonEmptyLines(mergedRaw).length;

        setRawValues(mergedRaw);
        setInputMode("mapped");
        setStatus(
          `Imported ${formatNumericValue(parsed.rows.length)} row(s) from ${file.name}${parsed.usedHeaderMapping ? " with header mapping" : ""}.${
            totalRows > BARCODE_MAX_ROWS ? ` Preview uses the first ${BARCODE_MAX_ROWS} rows.` : ""
          }`,
        );
        trackEvent("tool_barcode_import", {
          rows: parsed.rows.length,
          mode: importMode,
          headerMapping: parsed.usedHeaderMapping ? 1 : 0,
        });
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not import barcode CSV.");
      }
    },
    [importMode, rawValues],
  );

  const exportZip = async () => {
    if (!successfulItems.length) {
      setStatus("Generate at least one successful barcode before downloading ZIP.");
      return;
    }
    try {
      const JSZip = await loadJsZipModule();
      const zip = new JSZip();

      successfulItems.forEach((item, index) => {
        const base = item.barcodeValue || item.labelValue || item.encodedValue || `barcode-${item.rowIndex}`;
        const fileStem = `${sanitizeBarcodeFilePart(base)}-${format.toLowerCase()}-${String(index + 1).padStart(2, "0")}`;
        const base64Data = item.dataUrl.split(",")[1] ?? "";
        zip.file(`${fileStem}.png`, base64Data, { base64: true });
      });

      const manifest = successfulItems.map((item, index) => ({
        index: index + 1,
        row: item.rowIndex,
        barcodeValue: item.barcodeValue,
        labelValue: item.labelValue,
        encodedValue: item.encodedValue ?? "",
        printedText: item.printedText ?? "",
        width: item.width ?? 0,
        height: item.height ?? 0,
        warning: item.warning ?? "",
      }));
      zip.file("barcode-manifest.json", JSON.stringify(manifest, null, 2));

      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlobFile(`barcodes-${format.toLowerCase()}-bundle.zip`, blob);
      setStatus(`Downloaded ZIP bundle with ${successfulItems.length} barcode PNG file(s).`);
      trackEvent("tool_barcode_zip_download", { format, count: successfulItems.length });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not export ZIP bundle.");
    }
  };

  const printSheet = () => {
    if (!successfulItems.length) {
      setStatus("Generate at least one successful barcode before printing.");
      return;
    }

    const selectedTemplate = BARCODE_LABEL_SHEET_TEMPLATES.find((template) => template.id === labelSheetTemplate);
    if (!selectedTemplate) {
      const cardsHtml = successfulItems
        .map((item) => {
          const label = item.labelValue || item.barcodeValue || `Row ${item.rowIndex}`;
          const encoded = item.encodedValue || "-";
          const printed = textSource === "none" ? "Hidden" : item.printedText || "-";
          return `<article class="barcode-card">
  <img src="${escapeHtml(item.dataUrl)}" alt="${escapeHtml(`Barcode row ${item.rowIndex}`)}" />
  <h3>${escapeHtml(label)}</h3>
  <p><strong>Encoded (scan output):</strong> ${escapeHtml(encoded)}</p>
  <p><strong>Printed text:</strong> ${escapeHtml(printed)}</p>
</article>`;
        })
        .join("");
      const opened = openPrintWindow(
        "Barcode sheet",
        `<main class="barcode-sheet"><header><h1>Barcode Sheet</h1><p>Format: ${escapeHtml(format)} | Count: ${successfulItems.length}</p></header><section class="barcode-grid">${cardsHtml}</section></main>`,
        `
      .barcode-sheet { max-width: 1100px; margin: 0 auto; display: grid; gap: 12px; }
      .barcode-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
      .barcode-card { border: 1px solid #d3dbe5; border-radius: 10px; padding: 10px; break-inside: avoid; }
      .barcode-card img { width: 100%; height: auto; object-fit: contain; margin-bottom: 8px; }
      .barcode-card h3 { margin: 0 0 6px; font-size: 14px; }
      .barcode-card p { margin: 2px 0; font-size: 12px; }
      `,
      );
      if (!opened) {
        setStatus("Enable popups to open the print sheet.");
        return;
      }
      setStatus("Print sheet opened. Use print dialog to print labels or save as PDF.");
      trackEvent("tool_barcode_print_sheet", { format, template: "free-grid", count: successfulItems.length });
      return;
    }

    const labelsPerPage = selectedTemplate.columns * selectedTemplate.rows;
    const pageCount = Math.max(1, Math.ceil(successfulItems.length / labelsPerPage));
    const pages = Array.from({ length: pageCount }, (_, pageIndex) =>
      successfulItems.slice(pageIndex * labelsPerPage, (pageIndex + 1) * labelsPerPage),
    );

    const pagesHtml = pages
      .map((pageItems, pageIndex) => {
        const slots = Array.from({ length: labelsPerPage }, (_, slotIndex) => pageItems[slotIndex] ?? null);
        const labelsHtml = slots
          .map((item) => {
            if (!item) return '<article class="sheet-label empty"></article>';
            const caption =
              textSource === "none"
                ? item.encodedValue || item.barcodeValue || item.labelValue
                : item.printedText || item.labelValue || item.encodedValue || item.barcodeValue;
            return `<article class="sheet-label">
  <img src="${escapeHtml(item.dataUrl)}" alt="${escapeHtml(`Barcode row ${item.rowIndex}`)}" />
  <p>${escapeHtml(caption ?? "")}</p>
</article>`;
          })
          .join("");
        return `<section class="sheet-page${pageIndex < pages.length - 1 ? " break" : ""}">
  <div class="sheet-grid">${labelsHtml}</div>
</section>`;
      })
      .join("");

    const [top, right, bottom, left] = selectedTemplate.pagePaddingMm;
    const opened = openPrintWindow(
      "Barcode label sheet",
      `<main class="sheet-doc">${pagesHtml}</main>`,
      `
      @page { size: ${selectedTemplate.pageSizeCss}; margin: 0; }
      body { margin: 0; padding: 0; background: #ffffff; }
      .sheet-page {
        box-sizing: border-box;
        padding: ${top}mm ${right}mm ${bottom}mm ${left}mm;
        width: 100%;
        min-height: 100%;
      }
      .sheet-page.break { page-break-after: always; }
      .sheet-grid {
        display: grid;
        grid-template-columns: repeat(${selectedTemplate.columns}, ${selectedTemplate.labelWidthMm}mm);
        grid-auto-rows: ${selectedTemplate.labelHeightMm}mm;
        column-gap: ${selectedTemplate.columnGapMm}mm;
        row-gap: ${selectedTemplate.rowGapMm}mm;
      }
      .sheet-label {
        box-sizing: border-box;
        overflow: hidden;
        border: 0;
        padding: 1.2mm;
        display: grid;
        grid-template-rows: 1fr auto;
        align-items: center;
      }
      .sheet-label.empty { visibility: hidden; }
      .sheet-label img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
      .sheet-label p {
        margin: 0;
        font-size: ${selectedTemplate.id === "avery-5167" ? "7px" : "10px"};
        line-height: 1.1;
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      `,
    );
    if (!opened) {
      setStatus("Enable popups to open the print sheet.");
      return;
    }
    setStatus(`Opened ${selectedTemplate.label} print layout (${labelsPerPage} labels/page).`);
    trackEvent("tool_barcode_print_sheet", { format, template: selectedTemplate.id, count: successfulItems.length });
  };

  return (
    <section className="tool-surface">
      <ToolHeading icon={Hash} title="Barcode design studio" subtitle="Design scan-ready barcode labels with mapped data, text rules, style presets, and export workflows." />

      {toolSession.isReady ? (
        <ToolSessionControls
          sessionId={toolSession.sessionId}
          sessionLabel={toolSession.sessionLabel}
          sessions={toolSession.sessions}
          description="Each session stores a separate barcode workspace in local browser storage."
          onSelectSession={toolSession.selectSession}
          onCreateSession={toolSession.createSession}
          onRenameSession={toolSession.renameSession}
        />
      ) : null}

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Workflow presets</h3>
          <span className="supporting-text">Choose how scan output and printed text should behave.</span>
        </div>
        <div className="button-row">
          {BARCODE_WORKFLOW_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className="chip-button"
              type="button"
              onClick={() => applyWorkflowPreset(preset.id)}
              aria-pressed={workflowPreset === preset.id}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <p className="supporting-text">
          {workflowPreset === "custom"
            ? "Custom workflow active."
            : BARCODE_WORKFLOW_PRESETS.find((preset) => preset.id === workflowPreset)?.hint ?? ""}
        </p>
        <div className="button-row">
          <button
            className="action-button secondary"
            type="button"
            onClick={() => applyWorkflowPreset("scan-label-show-code")}
          >
            Scanner returns SKU + print number
          </button>
          <button
            className="action-button secondary"
            type="button"
            onClick={() => {
              setFormat("CODE128");
              setEncodeSource("label");
              setTextSource("none");
              setWorkflowPreset("custom");
            }}
          >
            Scanner returns SKU + hide text
          </button>
        </div>
        <p className="supporting-text">
          If SKU has letters, use CODE128 format so scanners return full SKU correctly.
        </p>
      </div>

      <div className="field-grid">
        <label className="field">
          <span>Input mode</span>
          <select
            value={inputMode}
            onChange={(event) => {
              setInputMode(event.target.value as BarcodeInputMode);
              markCustomWorkflow();
            }}
          >
            <option value="single">Single column (one barcode value per line)</option>
            <option value="mapped">Mapped rows (barcode|label, barcode,label, or tab-separated)</option>
          </select>
        </label>
        <label className="field">
          <span>Format</span>
          <select
            value={format}
            onChange={(event) => {
              setFormat(event.target.value as BarcodeFormat);
              markCustomWorkflow();
            }}
          >
            {BARCODE_FORMAT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} - {option.hint}
              </option>
            ))}
          </select>
          {encodeSource === "label" && ["EAN13", "EAN8", "UPC", "ITF14"].includes(format) ? (
            <small className="supporting-text">This format is numeric only. Use CODE128 for SKU scan output.</small>
          ) : null}
        </label>
        <label className="field">
          <span>Encoded source (scanner output)</span>
          <select
            value={encodeSource}
            onChange={(event) => {
              setEncodeSource(event.target.value as BarcodeEncodeSource);
              markCustomWorkflow();
            }}
          >
            <option value="barcode">Barcode column</option>
            <option value="label">Label column (SKU/name)</option>
          </select>
        </label>
        <label className="field">
          <span>Printed text under bars</span>
          <select
            value={textSource}
            onChange={(event) => {
              setTextSource(event.target.value as BarcodeTextSource);
              markCustomWorkflow();
            }}
          >
            <option value="barcode">Barcode column</option>
            <option value="label">Label column</option>
            <option value="encoded">Encoded value</option>
            <option value="none">Hide text</option>
          </select>
        </label>
      </div>

      <label className="field">
        <span>Rows (up to {BARCODE_MAX_ROWS})</span>
        <textarea value={rawValues} onChange={(event) => setRawValues(event.target.value)} rows={6} />
        {inputMode === "mapped" ? <small className="supporting-text">Use `barcode|label` to print barcode numbers while encoding SKU names or vice versa.</small> : null}
      </label>

      <div className="field-grid">
        <label className="field">
          <span>Import CSV/TXT</span>
          <input
            type="file"
            accept=".csv,.txt,.tsv"
            onChange={(event) => {
              void handleCsvUpload(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        <label className="field">
          <span>Import behavior</span>
          <select value={importMode} onChange={(event) => setImportMode(event.target.value as TextUploadMergeMode)}>
            <option value="append">Append imported rows</option>
            <option value="replace">Replace current rows</option>
          </select>
        </label>
        <label className="field">
          <span>Label-sheet template (print)</span>
          <select value={labelSheetTemplate} onChange={(event) => setLabelSheetTemplate(event.target.value as BarcodeLabelSheetTemplateId)}>
            <option value="free-grid">Free grid (auto)</option>
            {BARCODE_LABEL_SHEET_TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {template.label}
              </option>
            ))}
          </select>
          <small className="supporting-text">
            {labelSheetTemplate === "free-grid"
              ? "Flexible print grid for general use."
              : BARCODE_LABEL_SHEET_TEMPLATES.find((template) => template.id === labelSheetTemplate)?.hint ?? ""}
          </small>
        </label>
        </div>
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Style presets</h3>
          <span className="supporting-text">Tune label density for shelves, retail tags, or shipping stickers.</span>
        </div>
        <div className="button-row">
          {BARCODE_STYLE_PRESETS.map((preset) => (
            <button key={preset.id} className="chip-button" type="button" onClick={() => applyStylePreset(preset.id)} aria-pressed={stylePreset === preset.id}>
              {preset.label}
            </button>
          ))}
        </div>
        <p className="supporting-text">
          {stylePreset === "custom" ? "Custom style active." : BARCODE_STYLE_PRESETS.find((preset) => preset.id === stylePreset)?.hint ?? ""}
        </p>
      </div>

      <div className="field-grid">
        <label className="field">
          <span>Bar width</span>
          <input
            type="number"
            min={1}
            max={6}
            value={barWidth}
            onChange={(event) => {
              setBarWidth(Number(event.target.value));
              markCustomStyle();
            }}
          />
        </label>
        <label className="field">
          <span>Bar height</span>
          <input
            type="number"
            min={40}
            max={260}
            value={barHeight}
            onChange={(event) => {
              setBarHeight(Number(event.target.value));
              markCustomStyle();
            }}
          />
        </label>
        <label className="field">
          <span>Margin</span>
          <input
            type="number"
            min={0}
            max={40}
            value={margin}
            onChange={(event) => {
              setMargin(Number(event.target.value));
              markCustomStyle();
            }}
          />
        </label>
        <label className="field">
          <span>Font size</span>
          <input
            type="number"
            min={8}
            max={48}
            value={fontSize}
            onChange={(event) => {
              setFontSize(Number(event.target.value));
              markCustomStyle();
            }}
          />
        </label>
        <label className="field">
          <span>Text margin</span>
          <input
            type="number"
            min={0}
            max={24}
            value={textMargin}
            onChange={(event) => {
              setTextMargin(Number(event.target.value));
              markCustomStyle();
            }}
          />
        </label>
        <label className="field">
          <span>Line color</span>
          <input type="color" value={lineColor} onChange={(event) => setLineColor(event.target.value)} />
        </label>
        <label className="field">
          <span>Background</span>
          <input type="color" value={background} onChange={(event) => setBackground(event.target.value)} />
        </label>
      </div>

      <div className="button-row">
        <label className="checkbox">
          <input type="checkbox" checked={autoPreview} onChange={(event) => setAutoPreview(event.target.checked)} />
          Auto preview
        </label>
      </div>

      <div className="button-row">
        <button className="action-button" type="button" onClick={() => generate("manual")}>
          Generate barcodes
        </button>
        <button className="action-button secondary" type="button" onClick={exportCsv} disabled={!items.length}>
          <Download size={15} />
          Export CSV
        </button>
        <button className="action-button secondary" type="button" onClick={exportJson} disabled={!items.length}>
          <Download size={15} />
          Export JSON
        </button>
        <button className="action-button secondary" type="button" onClick={printSheet} disabled={!successfulItems.length}>
          <Printer size={15} />
          Print sheet
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!firstItem}
          onClick={() => {
            if (!firstItem?.dataUrl) return;
            const base = firstItem.barcodeValue || firstItem.labelValue || firstItem.encodedValue || "barcode";
            downloadDataUrl(`${sanitizeBarcodeFilePart(base)}-${format.toLowerCase()}.png`, firstItem.dataUrl);
          }}
        >
          <Download size={15} />
          Download first
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!successfulItems.length}
          onClick={() => {
            successfulItems.forEach((item, index) => {
              setTimeout(() => {
                const base = item.barcodeValue || item.labelValue || item.encodedValue || `barcode-${item.rowIndex}`;
                downloadDataUrl(`${sanitizeBarcodeFilePart(base)}-${format.toLowerCase()}-${index + 1}.png`, item.dataUrl);
              }, index * 120);
            });
          }}
        >
          <Download size={15} />
          Download all
        </button>
        <button className="action-button secondary" type="button" disabled={!successfulItems.length} onClick={() => void exportZip()}>
          <Download size={15} />
          ZIP bundle
        </button>
      </div>

      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          { label: "Session", value: toolSession.sessionLabel },
          { label: "Input rows", value: formatNumericValue(rows.length) },
          { label: "Generated", value: formatNumericValue(successfulItems.length) },
          { label: "Failed", value: formatNumericValue(items.length - successfulItems.length) },
          { label: "Format", value: format },
          { label: "Scanner output source", value: encodeSource === "barcode" ? "Barcode column" : "Label column" },
          {
            label: "Printed text source",
            value:
              textSource === "none"
                ? "Hidden"
                : textSource === "barcode"
                  ? "Barcode column"
                  : textSource === "label"
                    ? "Label column"
                    : "Encoded value",
          },
          {
            label: "Print template",
            value:
              labelSheetTemplate === "free-grid"
                ? "Free grid"
                : BARCODE_LABEL_SHEET_TEMPLATES.find((template) => template.id === labelSheetTemplate)?.label ?? "Free grid",
          },
        ]}
      />

      {items.length ? (
        <div className="image-compare-grid">
          {items.map((item) => {
            const cardTitle = item.labelValue || item.barcodeValue || `Row ${item.rowIndex}`;
            const fileBase = item.barcodeValue || item.labelValue || item.encodedValue || `barcode-${item.rowIndex}`;
            return (
              <article key={item.id} className="image-card">
                <h3>{cardTitle}</h3>
                <div className="image-frame">
                  {item.dataUrl ? (
                    <NextImage
                      src={item.dataUrl}
                      alt={`Barcode preview for row ${item.rowIndex}`}
                      width={item.width ?? 640}
                      height={item.height ?? 220}
                      style={{ width: "100%", height: "100%", objectFit: "contain" }}
                      unoptimized
                    />
                  ) : (
                    <p className="image-placeholder">Generation failed</p>
                  )}
                </div>
                <p className="supporting-text">
                  <strong>Encoded (scan output):</strong> {item.encodedValue ?? "-"}
                </p>
                <p className="supporting-text">
                  <strong>Printed text:</strong> {textSource === "none" ? "Hidden" : item.printedText || "-"}
                </p>
                {item.warning ? <p className="status-badge warn">{item.warning}</p> : null}
                {item.error ? <p className="error-text">{item.error}</p> : null}
                {item.dataUrl ? (
                  <button className="action-button secondary" type="button" onClick={() => downloadDataUrl(`${sanitizeBarcodeFilePart(fileBase)}-${format.toLowerCase()}.png`, item.dataUrl ?? "")}>
                    Download
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
