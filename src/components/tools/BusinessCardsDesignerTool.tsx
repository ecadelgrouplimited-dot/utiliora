"use client";

import NextImage from "next/image";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  CreditCard,
  Copy,
  Download,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  ToolSessionControls,
  detectTableDelimiter,
  downloadBlobFile,
  downloadDataUrl,
  escapeHtml,
  formatNumericValue,
  loadImage,
  loadJsZipModule,
  mergeUploadedText,
  openPrintWindow,
  parseDelimitedTable,
  splitNonEmptyLines,
  useToolSession,
} from "./shared";

type BusinessCardUnit = "mm" | "in";
type BusinessCardSideId = "front" | "back";
type BusinessCardElementKind = "text" | "shape" | "image";
type BusinessCardShapeKind = "rect" | "circle";
type BusinessCardImageFit = "cover" | "contain";
type BusinessCardTemplateId = "minimal-clean" | "bold-band" | "executive-dark" | "contact-split";
type BusinessCardIndustryPackId = "all" | "retail" | "beauty" | "corporate" | "hospitality" | "logistics" | "healthcare";
type BusinessCardMarketplaceTemplateId =
  | "retail-modern"
  | "retail-boutique"
  | "beauty-salon"
  | "corporate-consulting"
  | "corporate-finance"
  | "hospitality-cafe"
  | "logistics-warehouse"
  | "healthcare-clinic";
type BusinessCardLabelSheetTemplateId = "free-grid" | "avery-5371" | "avery-c32011" | "herma-8855" | "herma-4279";

interface BusinessCardBaseElement {
  id: string;
  kind: BusinessCardElementKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  locked: boolean;
  hidden: boolean;
}

interface BusinessCardTextElement extends BusinessCardBaseElement {
  kind: "text";
  text: string;
  color: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: "400" | "500" | "600" | "700" | "800";
  align: "left" | "center" | "right";
  lineHeight: number;
}

interface BusinessCardShapeElement extends BusinessCardBaseElement {
  kind: "shape";
  shapeKind: BusinessCardShapeKind;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  cornerRadius: number;
}

interface BusinessCardImageElement extends BusinessCardBaseElement {
  kind: "image";
  srcDataUrl: string;
  fit: BusinessCardImageFit;
  cornerRadius: number;
}

type BusinessCardElement = BusinessCardTextElement | BusinessCardShapeElement | BusinessCardImageElement;

interface BusinessCardSideState {
  background: string;
  elements: BusinessCardElement[];
}

interface BusinessCardDocumentState {
  version: number;
  templateId: BusinessCardTemplateId;
  sizePresetId: string;
  unit: BusinessCardUnit;
  width: number;
  height: number;
  bleedMm: number;
  safeMm: number;
  zoom: number;
  gridSize: number;
  snapToGrid: boolean;
  showGrid: boolean;
  activeSide: BusinessCardSideId;
  sides: Record<BusinessCardSideId, BusinessCardSideState>;
}

interface BusinessCardWorkspacePayload {
  version: number;
  updatedAt: number;
  document: BusinessCardDocumentState;
  bulkCsvText?: string;
  bulkImportMode?: TextUploadMergeMode;
  activePackId?: BusinessCardIndustryPackId;
  sheetTemplateId?: BusinessCardLabelSheetTemplateId;
  sheetSide?: BusinessCardSideId;
  repeatSingleDesign?: boolean;
}

interface BusinessCardSizePreset {
  id: string;
  label: string;
  unit: BusinessCardUnit;
  width: number;
  height: number;
}

interface BusinessCardTemplateOption {
  id: BusinessCardTemplateId;
  label: string;
  hint: string;
}

interface BusinessCardMarketplaceTemplateOption {
  id: BusinessCardMarketplaceTemplateId;
  label: string;
  hint: string;
  packId: Exclude<BusinessCardIndustryPackId, "all">;
  baseTemplateId: BusinessCardTemplateId;
  frontBackground?: string;
  backBackground?: string;
  accentColor?: string;
  frontTextColor?: string;
  backTextColor?: string;
  frontText?: string;
  backText?: string;
}

interface BusinessCardCustomTemplate {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  document: BusinessCardDocumentState;
}

interface BusinessCardTemplateLibraryPayload {
  version: number;
  templates: BusinessCardCustomTemplate[];
}

interface BusinessCardBulkCsvRow {
  id: string;
  rowIndex: number;
  fields: Record<string, string>;
  displayLabel: string;
}

interface BusinessCardBulkCsvParseResult {
  headers: string[];
  rows: BusinessCardBulkCsvRow[];
  usedHeaderRow: boolean;
}

interface BusinessCardPrintSheetTemplate {
  id: Exclude<BusinessCardLabelSheetTemplateId, "free-grid">;
  label: string;
  vendor: "Avery" | "Herma";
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

interface BusinessCardDragState {
  elementId: string;
  side: BusinessCardSideId;
  mode: "move" | "resize";
  selectedElementIds: string[];
  selectedElementsSnapshot: Array<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  startX: number;
  startY: number;
  startElementX: number;
  startElementY: number;
  elementWidth: number;
  elementHeight: number;
  startAspectRatio: number;
  keepAspectRatio: boolean;
}

interface BusinessCardContextMenuState {
  side: BusinessCardSideId;
  elementId: string;
  x: number;
  y: number;
}

interface BusinessCardInlineTextEditorState {
  side: BusinessCardSideId;
  elementId: string;
  value: string;
  originalValue: string;
}

type BusinessCardAlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";
type BusinessCardDistributeMode = "horizontal" | "vertical";

const BUSINESS_CARD_WORKSPACE_STORAGE_BASE = "utiliora-business-card-studio-doc-v1";
const BUSINESS_CARD_DOC_VERSION = 1;
const BUSINESS_CARD_TEMPLATE_LIBRARY_STORAGE_KEY = "utiliora-business-card-template-library-v1";
const BUSINESS_CARD_TEMPLATE_LIBRARY_VERSION = 1;
const BUSINESS_CARD_BULK_MAX_ROWS = 200;
const BUSINESS_CARD_HISTORY_LIMIT = 80;

const BUSINESS_CARD_SIZE_PRESETS: BusinessCardSizePreset[] = [
  { id: "us-standard", label: "US standard (3.5 x 2 in)", unit: "in", width: 3.5, height: 2 },
  { id: "eu-standard", label: "EU standard (85 x 55 mm)", unit: "mm", width: 85, height: 55 },
  { id: "square", label: "Square (65 x 65 mm)", unit: "mm", width: 65, height: 65 },
  { id: "slim", label: "Slim (90 x 50 mm)", unit: "mm", width: 90, height: 50 },
];

const BUSINESS_CARD_TEMPLATE_OPTIONS: BusinessCardTemplateOption[] = [
  { id: "minimal-clean", label: "Minimal clean", hint: "White balance with clean typography." },
  { id: "bold-band", label: "Bold band", hint: "Strong accent strip for visible brand tone." },
  { id: "executive-dark", label: "Executive dark", hint: "Dark premium profile card style." },
  { id: "contact-split", label: "Contact split", hint: "High-contrast split with contact panel." },
];

const BUSINESS_CARD_INDUSTRY_PACKS: Array<{
  id: BusinessCardIndustryPackId;
  label: string;
  hint: string;
}> = [
  { id: "all", label: "All packs", hint: "Show every starter template pack." },
  { id: "retail", label: "Retail", hint: "Product, boutique, and shelf-ready card styles." },
  { id: "beauty", label: "Beauty", hint: "Salon and personal-care card styles." },
  { id: "corporate", label: "Corporate", hint: "Consulting and office-ready identity cards." },
  { id: "hospitality", label: "Hospitality", hint: "Cafe and service-business templates." },
  { id: "logistics", label: "Logistics", hint: "Operational and warehouse teams." },
  { id: "healthcare", label: "Healthcare", hint: "Clinic and practitioner communication cards." },
];

const BUSINESS_CARD_MARKETPLACE_TEMPLATES: BusinessCardMarketplaceTemplateOption[] = [
  {
    id: "retail-modern",
    label: "Retail modern",
    hint: "High-contrast storefront card with SKU-ready merge fields.",
    packId: "retail",
    baseTemplateId: "bold-band",
    frontBackground: "#f8fafc",
    backBackground: "#0f172a",
    accentColor: "#f97316",
    frontTextColor: "#111827",
    backTextColor: "#ffffff",
    frontText: "{{full_name}}\n{{role}}",
    backText: "{{brand_name}}\nSKU: {{sku_prefix}}\n{{phone}}\n{{website}}",
  },
  {
    id: "retail-boutique",
    label: "Retail boutique",
    hint: "Soft palette card for boutique and lifestyle brands.",
    packId: "retail",
    baseTemplateId: "contact-split",
    frontBackground: "#fff7ed",
    backBackground: "#ffffff",
    accentColor: "#fb923c",
    frontTextColor: "#1f2937",
    backTextColor: "#374151",
    frontText: "{{full_name}}\nBoutique Specialist",
    backText: "{{brand_name}}\n{{location}}\n{{phone}}\n{{instagram}}",
  },
  {
    id: "beauty-salon",
    label: "Beauty salon",
    hint: "Premium look for salon, spa, and beauty studios.",
    packId: "beauty",
    baseTemplateId: "executive-dark",
    frontBackground: "#1f1122",
    backBackground: "#2a1b31",
    accentColor: "#f472b6",
    frontTextColor: "#fdf2f8",
    backTextColor: "#fdf2f8",
    frontText: "{{full_name}}\nSenior Stylist",
    backText: "{{salon_name}}\n{{phone}}\n{{email}}\nBy appointment",
  },
  {
    id: "corporate-consulting",
    label: "Corporate consulting",
    hint: "Clean consulting profile with role + contact hierarchy.",
    packId: "corporate",
    baseTemplateId: "minimal-clean",
    frontBackground: "#ffffff",
    backBackground: "#f8fafc",
    accentColor: "#2563eb",
    frontTextColor: "#0f172a",
    backTextColor: "#1e293b",
    frontText: "{{full_name}}\n{{job_title}}",
    backText: "{{company}}\n{{phone}}\n{{email}}\n{{website}}",
  },
  {
    id: "corporate-finance",
    label: "Corporate finance",
    hint: "Executive dark styling tuned for finance teams.",
    packId: "corporate",
    baseTemplateId: "executive-dark",
    frontBackground: "#0b1324",
    backBackground: "#111827",
    accentColor: "#22d3ee",
    frontTextColor: "#e2e8f0",
    backTextColor: "#e2e8f0",
    frontText: "{{full_name}}\n{{job_title}}",
    backText: "{{company}}\n{{phone}}\n{{email}}\n{{location}}",
  },
  {
    id: "hospitality-cafe",
    label: "Hospitality cafe",
    hint: "Friendly layout for cafes, restaurants, and service desks.",
    packId: "hospitality",
    baseTemplateId: "bold-band",
    frontBackground: "#fff7ed",
    backBackground: "#7c2d12",
    accentColor: "#f59e0b",
    frontTextColor: "#7c2d12",
    backTextColor: "#ffedd5",
    frontText: "{{full_name}}\nGuest Experience",
    backText: "{{business_name}}\n{{phone}}\n{{website}}\nOpen: {{hours}}",
  },
  {
    id: "logistics-warehouse",
    label: "Logistics warehouse",
    hint: "Operational card style with SKU and dispatch fields.",
    packId: "logistics",
    baseTemplateId: "contact-split",
    frontBackground: "#eff6ff",
    backBackground: "#ffffff",
    accentColor: "#2563eb",
    frontTextColor: "#ffffff",
    backTextColor: "#0f172a",
    frontText: "{{full_name}}\nDispatch Lead",
    backText: "{{company}}\nWarehouse: {{warehouse_code}}\n{{phone}}\nSKU desk: {{sku_desk}}",
  },
  {
    id: "healthcare-clinic",
    label: "Healthcare clinic",
    hint: "Accessible clinic card with clean communication hierarchy.",
    packId: "healthcare",
    baseTemplateId: "minimal-clean",
    frontBackground: "#f0fdfa",
    backBackground: "#ffffff",
    accentColor: "#0d9488",
    frontTextColor: "#134e4a",
    backTextColor: "#134e4a",
    frontText: "{{full_name}}\n{{specialty}}",
    backText: "{{clinic_name}}\n{{phone}}\n{{email}}\n{{location}}",
  },
];

const BUSINESS_CARD_PRINT_SHEET_TEMPLATES: BusinessCardPrintSheetTemplate[] = [
  {
    id: "avery-5371",
    label: "Avery 5371 (10-up)",
    vendor: "Avery",
    hint: "US Letter, 2 x 5, 3.5 x 2 in business-card stock.",
    pageSizeCss: "Letter",
    columns: 2,
    rows: 5,
    labelWidthMm: 88.9,
    labelHeightMm: 50.8,
    columnGapMm: 0,
    rowGapMm: 0,
    pagePaddingMm: [12.7, 19.05, 12.7, 19.05],
  },
  {
    id: "avery-c32011",
    label: "Avery C32011 (10-up)",
    vendor: "Avery",
    hint: "A4, 2 x 5, 85 x 54 mm card labels.",
    pageSizeCss: "A4",
    columns: 2,
    rows: 5,
    labelWidthMm: 85,
    labelHeightMm: 54,
    columnGapMm: 0,
    rowGapMm: 0,
    pagePaddingMm: [13.5, 20, 13.5, 20],
  },
  {
    id: "herma-8855",
    label: "Herma 8855 (10-up)",
    vendor: "Herma",
    hint: "A4, 2 x 5, 85 x 54 mm business card labels.",
    pageSizeCss: "A4",
    columns: 2,
    rows: 5,
    labelWidthMm: 85,
    labelHeightMm: 54,
    columnGapMm: 0,
    rowGapMm: 0,
    pagePaddingMm: [13.5, 20, 13.5, 20],
  },
  {
    id: "herma-4279",
    label: "Herma 4279 (24-up)",
    vendor: "Herma",
    hint: "A4, 3 x 8 sticker sheet (63.5 x 33.9 mm) for compact card promos.",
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

function clampBusinessCardNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function snapBusinessCardNumber(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}

function businessCardMmToPx(mm: number): number {
  return (mm / 25.4) * 96;
}

function businessCardToPixels(value: number, unit: BusinessCardUnit): number {
  const normalized = clampBusinessCardNumber(value, 5, 500);
  return unit === "in" ? normalized * 96 : businessCardMmToPx(normalized);
}

function convertBusinessCardUnitValue(value: number, from: BusinessCardUnit, to: BusinessCardUnit): number {
  if (from === to) return value;
  if (from === "mm" && to === "in") return value / 25.4;
  return value * 25.4;
}

function resolveBusinessCardPixelSize(document: Pick<BusinessCardDocumentState, "width" | "height" | "unit">): {
  width: number;
  height: number;
} {
  return {
    width: clampBusinessCardNumber(Math.round(businessCardToPixels(document.width, document.unit)), 220, 2200),
    height: clampBusinessCardNumber(Math.round(businessCardToPixels(document.height, document.unit)), 130, 1400),
  };
}

function createBusinessCardElementId(): string {
  return `business-card-element-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function createBusinessCardTextElement(cardWidth: number, cardHeight: number): BusinessCardTextElement {
  return {
    id: createBusinessCardElementId(),
    kind: "text",
    x: cardWidth * 0.08,
    y: cardHeight * 0.18,
    width: cardWidth * 0.62,
    height: cardHeight * 0.28,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    text: "Your Name\nCreative Director",
    color: "#111827",
    fontSize: Math.max(14, Math.round(cardHeight * 0.13)),
    fontFamily: "Geist, Segoe UI, Arial, sans-serif",
    fontWeight: "700",
    align: "left",
    lineHeight: 1.25,
  };
}

function createBusinessCardShapeElement(
  cardWidth: number,
  cardHeight: number,
  shapeKind: BusinessCardShapeKind,
): BusinessCardShapeElement {
  return {
    id: createBusinessCardElementId(),
    kind: "shape",
    x: cardWidth * 0.05,
    y: cardHeight * 0.05,
    width: cardWidth * 0.3,
    height: cardHeight * 0.16,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    shapeKind,
    fillColor: "#111827",
    strokeColor: "#111827",
    strokeWidth: 0,
    cornerRadius: 10,
  };
}

function createBusinessCardImageElement(
  cardWidth: number,
  cardHeight: number,
  dataUrl: string,
  aspectRatio: number,
  centerPoint?: { x: number; y: number },
): BusinessCardImageElement {
  const baseWidth = Math.max(cardWidth * 0.22, Math.min(cardWidth * 0.42, cardWidth * 0.34));
  const width = clampBusinessCardNumber(baseWidth, 48, cardWidth * 0.9);
  const height = clampBusinessCardNumber(width / Math.max(0.2, aspectRatio), 36, cardHeight * 0.88);
  const x = centerPoint ? centerPoint.x - width / 2 : cardWidth * 0.06;
  const y = centerPoint ? centerPoint.y - height / 2 : cardHeight * 0.08;
  return {
    id: createBusinessCardElementId(),
    kind: "image",
    x: clampBusinessCardNumber(x, 0, cardWidth - width),
    y: clampBusinessCardNumber(y, 0, cardHeight - height),
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    srcDataUrl: dataUrl,
    fit: "contain",
    cornerRadius: 8,
  };
}

function createBusinessCardTemplateSides(
  templateId: BusinessCardTemplateId,
  cardWidth: number,
  cardHeight: number,
): Record<BusinessCardSideId, BusinessCardSideState> {
  const leadText = createBusinessCardTextElement(cardWidth, cardHeight);
  const contactText = createBusinessCardTextElement(cardWidth, cardHeight);
  contactText.id = createBusinessCardElementId();
  contactText.text = "email@brand.com\n+256 700 000 000\nKampala, Uganda";
  contactText.fontSize = Math.max(11, Math.round(cardHeight * 0.1));
  contactText.fontWeight = "500";
  contactText.y = cardHeight * 0.2;

  if (templateId === "bold-band") {
    const accentBand = createBusinessCardShapeElement(cardWidth, cardHeight, "rect");
    accentBand.width = cardWidth * 0.28;
    accentBand.height = cardHeight;
    accentBand.x = 0;
    accentBand.y = 0;
    accentBand.fillColor = "#0ea5e9";
    accentBand.cornerRadius = 0;
    accentBand.locked = true;

    leadText.x = cardWidth * 0.34;
    leadText.y = cardHeight * 0.26;
    leadText.color = "#0f172a";

    contactText.x = cardWidth * 0.1;
    contactText.y = cardHeight * 0.16;
    contactText.color = "#ffffff";
    contactText.width = cardWidth * 0.8;
    contactText.align = "center";

    return {
      front: { background: "#f8fafc", elements: [accentBand, leadText] },
      back: { background: "#0ea5e9", elements: [contactText] },
    };
  }

  if (templateId === "executive-dark") {
    const line = createBusinessCardShapeElement(cardWidth, cardHeight, "rect");
    line.width = cardWidth * 0.88;
    line.height = Math.max(2, cardHeight * 0.02);
    line.x = cardWidth * 0.06;
    line.y = cardHeight * 0.62;
    line.fillColor = "#f59e0b";
    line.cornerRadius = 2;
    line.locked = true;

    leadText.x = cardWidth * 0.08;
    leadText.y = cardHeight * 0.22;
    leadText.color = "#f8fafc";
    leadText.fontWeight = "600";

    contactText.x = cardWidth * 0.08;
    contactText.y = cardHeight * 0.22;
    contactText.width = cardWidth * 0.84;
    contactText.color = "#f8fafc";

    return {
      front: { background: "#111827", elements: [leadText, line] },
      back: { background: "#0f172a", elements: [contactText] },
    };
  }

  if (templateId === "contact-split") {
    const topFill = createBusinessCardShapeElement(cardWidth, cardHeight, "rect");
    topFill.width = cardWidth;
    topFill.height = cardHeight * 0.52;
    topFill.x = 0;
    topFill.y = 0;
    topFill.fillColor = "#1d4ed8";
    topFill.cornerRadius = 0;
    topFill.locked = true;

    leadText.x = cardWidth * 0.08;
    leadText.y = cardHeight * 0.13;
    leadText.color = "#ffffff";
    leadText.width = cardWidth * 0.84;

    contactText.x = cardWidth * 0.08;
    contactText.y = cardHeight * 0.58;
    contactText.width = cardWidth * 0.84;
    contactText.color = "#0f172a";

    return {
      front: { background: "#eef2ff", elements: [topFill, leadText, contactText] },
      back: { background: "#ffffff", elements: [contactText] },
    };
  }

  return {
    front: { background: "#ffffff", elements: [leadText] },
    back: { background: "#f8fafc", elements: [contactText] },
  };
}

function createDefaultBusinessCardDocument(): BusinessCardDocumentState {
  const preset = BUSINESS_CARD_SIZE_PRESETS[0];
  const pixelSize = resolveBusinessCardPixelSize({ width: preset.width, height: preset.height, unit: preset.unit });
  return {
    version: BUSINESS_CARD_DOC_VERSION,
    templateId: "minimal-clean",
    sizePresetId: preset.id,
    unit: preset.unit,
    width: preset.width,
    height: preset.height,
    bleedMm: 3,
    safeMm: 4,
    zoom: 1.8,
    gridSize: 8,
    snapToGrid: true,
    showGrid: true,
    activeSide: "front",
    sides: createBusinessCardTemplateSides("minimal-clean", pixelSize.width, pixelSize.height),
  };
}

function sanitizeBusinessCardFilePart(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "business-card";
}

function normalizeBusinessCardMergeFieldKey(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized || "value";
}

function extractBusinessCardMergeFields(document: BusinessCardDocumentState): string[] {
  const tokenPattern = /{{\s*([^{}]+?)\s*}}/g;
  const keys = new Set<string>();
  (["front", "back"] as BusinessCardSideId[]).forEach((sideId) => {
    document.sides[sideId].elements.forEach((element) => {
      if (element.kind !== "text") return;
      const content = element.text;
      let match = tokenPattern.exec(content);
      while (match) {
        keys.add(normalizeBusinessCardMergeFieldKey(match[1] ?? ""));
        match = tokenPattern.exec(content);
      }
      tokenPattern.lastIndex = 0;
    });
  });
  return [...keys];
}

function replaceBusinessCardMergeTokens(text: string, fields: Record<string, string>): string {
  const normalizedLookup = new Map<string, string>();
  Object.entries(fields).forEach(([key, value]) => {
    normalizedLookup.set(normalizeBusinessCardMergeFieldKey(key), value);
    normalizedLookup.set(key.trim(), value);
  });
  return text.replace(/{{\s*([^{}]+?)\s*}}/g, (_, token: string) => {
    const trimmed = token.trim();
    if (typeof fields[trimmed] === "string") return fields[trimmed];
    return normalizedLookup.get(normalizeBusinessCardMergeFieldKey(trimmed)) ?? "";
  });
}

function mergeBusinessCardDocumentWithFields(
  document: BusinessCardDocumentState,
  fields: Record<string, string>,
): BusinessCardDocumentState {
  return {
    ...document,
    sides: {
      front: {
        ...document.sides.front,
        elements: document.sides.front.elements.map((element) =>
          element.kind === "text" ? { ...element, text: replaceBusinessCardMergeTokens(element.text, fields) } : { ...element },
        ),
      },
      back: {
        ...document.sides.back,
        elements: document.sides.back.elements.map((element) =>
          element.kind === "text" ? { ...element, text: replaceBusinessCardMergeTokens(element.text, fields) } : { ...element },
        ),
      },
    },
  };
}

function createBusinessCardMarketplaceSides(
  option: BusinessCardMarketplaceTemplateOption,
  cardWidth: number,
  cardHeight: number,
): Record<BusinessCardSideId, BusinessCardSideState> {
  const base = createBusinessCardTemplateSides(option.baseTemplateId, cardWidth, cardHeight);
  const applySide = (sideId: BusinessCardSideId, side: BusinessCardSideState): BusinessCardSideState => {
    let textIndex = 0;
    let shapeIndex = 0;
    return {
      ...side,
      background:
        sideId === "front" ? option.frontBackground ?? side.background : option.backBackground ?? side.background,
      elements: side.elements.map((element) => {
        if (element.kind === "shape") {
          const shouldAccent = Boolean(option.accentColor) && (element.locked || shapeIndex === 0);
          shapeIndex += 1;
          if (!shouldAccent) return { ...element };
          return {
            ...element,
            fillColor: option.accentColor ?? element.fillColor,
            strokeColor: option.accentColor ?? element.strokeColor,
          };
        }
        if (element.kind === "text") {
          textIndex += 1;
          const isPrimary = textIndex === 1;
          return {
            ...element,
            text:
              sideId === "front"
                ? isPrimary && option.frontText
                  ? option.frontText
                  : element.text
                : isPrimary && option.backText
                  ? option.backText
                  : element.text,
            color:
              sideId === "front"
                ? option.frontTextColor ?? element.color
                : option.backTextColor ?? element.color,
          };
        }
        return { ...element };
      }),
    };
  };

  return {
    front: applySide("front", base.front),
    back: applySide("back", base.back),
  };
}

function parseBusinessCardBulkCsv(raw: string): BusinessCardBulkCsvParseResult {
  const cleaned = raw.replace(/^\uFEFF/, "");
  if (!cleaned.trim()) {
    return { headers: [], rows: [], usedHeaderRow: false };
  }
  const delimiter = detectTableDelimiter(cleaned);
  if (!delimiter) {
    const rows = splitNonEmptyLines(cleaned)
      .slice(0, BUSINESS_CARD_BULK_MAX_ROWS)
      .map((line, index) => {
        const value = line.trim();
        return {
          id: `business-card-bulk-${index + 1}`,
          rowIndex: index + 1,
          fields: { value },
          displayLabel: value || `Row ${index + 1}`,
        };
      });
    return { headers: ["value"], rows, usedHeaderRow: false };
  }

  const table = parseDelimitedTable(cleaned, delimiter);
  if (!table.length) {
    return { headers: [], rows: [], usedHeaderRow: false };
  }

  const firstRow = table[0] ?? [];
  const hasHeader = table.length > 1 && firstRow.some((cell) => /[a-z]/i.test(cell));
  const headerSource = hasHeader ? firstRow : firstRow.map((_, index) => `field_${index + 1}`);
  const headerCounts = new Map<string, number>();
  const headers = headerSource.map((header, index) => {
    const normalized = normalizeBusinessCardMergeFieldKey(header || `field_${index + 1}`);
    const nextCount = (headerCounts.get(normalized) ?? 0) + 1;
    headerCounts.set(normalized, nextCount);
    return nextCount === 1 ? normalized : `${normalized}_${nextCount}`;
  });
  const dataRows = hasHeader ? table.slice(1) : table;
  const rows = dataRows
    .map((rawRow, index) => {
      const fields: Record<string, string> = {};
      headers.forEach((header, headerIndex) => {
        fields[header] = (rawRow[headerIndex] ?? "").trim();
      });
      const displayLabel =
        fields.full_name ||
        fields.name ||
        fields.company ||
        fields.brand_name ||
        fields.business_name ||
        fields.sku ||
        fields.value ||
        `Row ${index + 1}`;
      return {
        id: `business-card-bulk-${index + 1}`,
        rowIndex: index + 1,
        fields,
        displayLabel,
      };
    })
    .filter((row) => Object.values(row.fields).some((value) => value.trim().length > 0))
    .slice(0, BUSINESS_CARD_BULK_MAX_ROWS);

  return { headers, rows, usedHeaderRow: hasHeader };
}

function resolveBusinessCardSizeMm(document: BusinessCardDocumentState): { widthMm: number; heightMm: number } {
  return {
    widthMm: document.unit === "mm" ? document.width : document.width * 25.4,
    heightMm: document.unit === "mm" ? document.height : document.height * 25.4,
  };
}

function validateBusinessCardSheetFit(
  document: BusinessCardDocumentState,
  template: BusinessCardPrintSheetTemplate,
): { errors: string[]; warnings: string[] } {
  const { widthMm, heightMm } = resolveBusinessCardSizeMm(document);
  const fullBleedWidth = widthMm + document.bleedMm * 2;
  const fullBleedHeight = heightMm + document.bleedMm * 2;
  const horizontalMargin = (template.labelWidthMm - widthMm) / 2;
  const verticalMargin = (template.labelHeightMm - heightMm) / 2;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (widthMm > template.labelWidthMm || heightMm > template.labelHeightMm) {
    errors.push(
      `Card size ${widthMm.toFixed(1)} x ${heightMm.toFixed(1)} mm is larger than ${template.label} slots (${template.labelWidthMm.toFixed(1)} x ${template.labelHeightMm.toFixed(1)} mm).`,
    );
  }
  if (fullBleedWidth > template.labelWidthMm || fullBleedHeight > template.labelHeightMm) {
    errors.push(
      `Bleed-inclusive size ${fullBleedWidth.toFixed(1)} x ${fullBleedHeight.toFixed(1)} mm exceeds slot bounds for ${template.label}.`,
    );
  }
  if (horizontalMargin < document.bleedMm || verticalMargin < document.bleedMm) {
    warnings.push(
      "Bleed margin is tight for this template. Reduce bleed or pick a larger slot for safer trimming.",
    );
  }
  if (document.safeMm * 2 >= Math.min(widthMm, heightMm)) {
    warnings.push("Safe zone is very large relative to the card size. Important text may collapse into a tiny area.");
  }

  return { errors, warnings };
}

function resizeBusinessCardDocument(
  previous: BusinessCardDocumentState,
  nextWidth: number,
  nextHeight: number,
  nextUnit: BusinessCardUnit,
  nextPresetId: string,
): BusinessCardDocumentState {
  const prevSize = resolveBusinessCardPixelSize(previous);
  const nextSize = resolveBusinessCardPixelSize({ width: nextWidth, height: nextHeight, unit: nextUnit });
  const scaleX = nextSize.width / Math.max(1, prevSize.width);
  const scaleY = nextSize.height / Math.max(1, prevSize.height);

  const scaleElement = (element: BusinessCardElement): BusinessCardElement => {
    const scaledBase = {
      x: clampBusinessCardNumber(element.x * scaleX, 0, nextSize.width),
      y: clampBusinessCardNumber(element.y * scaleY, 0, nextSize.height),
      width: clampBusinessCardNumber(element.width * scaleX, 16, nextSize.width),
      height: clampBusinessCardNumber(element.height * scaleY, 16, nextSize.height),
    };

    if (element.kind === "text") {
      return {
        ...element,
        ...scaledBase,
        fontSize: clampBusinessCardNumber(element.fontSize * ((scaleX + scaleY) / 2), 8, 220),
      };
    }
    if (element.kind === "shape") {
      return {
        ...element,
        ...scaledBase,
        strokeWidth: clampBusinessCardNumber(element.strokeWidth * ((scaleX + scaleY) / 2), 0, 18),
        cornerRadius: clampBusinessCardNumber(element.cornerRadius * ((scaleX + scaleY) / 2), 0, 120),
      };
    }
    return {
      ...element,
      ...scaledBase,
      cornerRadius: clampBusinessCardNumber(element.cornerRadius * ((scaleX + scaleY) / 2), 0, 120),
    };
  };

  return {
    ...previous,
    sizePresetId: nextPresetId,
    width: clampBusinessCardNumber(nextWidth, 20, 500),
    height: clampBusinessCardNumber(nextHeight, 20, 500),
    unit: nextUnit,
    sides: {
      front: {
        ...previous.sides.front,
        elements: previous.sides.front.elements.map(scaleElement),
      },
      back: {
        ...previous.sides.back,
        elements: previous.sides.back.elements.map(scaleElement),
      },
    },
  };
}

function drawBusinessCardRoundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const resolvedRadius = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + resolvedRadius, y);
  context.lineTo(x + width - resolvedRadius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + resolvedRadius);
  context.lineTo(x + width, y + height - resolvedRadius);
  context.quadraticCurveTo(x + width, y + height, x + width - resolvedRadius, y + height);
  context.lineTo(x + resolvedRadius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - resolvedRadius);
  context.lineTo(x, y + resolvedRadius);
  context.quadraticCurveTo(x, y, x + resolvedRadius, y);
  context.closePath();
}

function wrapBusinessCardTextLines(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\r\n?/g, "\n").split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let currentLine = words[0];
    for (let index = 1; index < words.length; index += 1) {
      const candidate = `${currentLine} ${words[index]}`;
      if (context.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
        continue;
      }
      lines.push(currentLine);
      currentLine = words[index];
    }
    lines.push(currentLine);
  }

  return lines.slice(0, 40);
}

function isTextInputLikeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("input, textarea, select, [contenteditable=\"true\"]"));
}

async function readBusinessCardFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read selected image."));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(new Error("Could not read selected image."));
    reader.readAsDataURL(file);
  });
}

async function renderBusinessCardSideToCanvas(
  cardDocument: BusinessCardDocumentState,
  sideId: BusinessCardSideId,
  scale = 3,
): Promise<HTMLCanvasElement> {
  const size = resolveBusinessCardPixelSize(cardDocument);
  const canvas = window.document.createElement("canvas");
  const exportScale = clampBusinessCardNumber(scale, 1, 6);
  canvas.width = Math.round(size.width * exportScale);
  canvas.height = Math.round(size.height * exportScale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas context is unavailable.");

  const side = cardDocument.sides[sideId];
  context.fillStyle = side.background || "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);

  const imageCache = new Map<string, HTMLImageElement>();
  const elements = side.elements.filter((element) => !element.hidden);

  for (const element of elements) {
    const width = Math.max(1, element.width * exportScale);
    const height = Math.max(1, element.height * exportScale);
    const centerX = (element.x + element.width / 2) * exportScale;
    const centerY = (element.y + element.height / 2) * exportScale;

    context.save();
    context.globalAlpha = clampBusinessCardNumber(element.opacity, 0, 1);
    context.translate(centerX, centerY);
    context.rotate((element.rotation * Math.PI) / 180);

    if (element.kind === "shape") {
      const x = -width / 2;
      const y = -height / 2;
      const radius = element.shapeKind === "circle" ? Math.min(width, height) / 2 : element.cornerRadius * exportScale;
      drawBusinessCardRoundedRectPath(context, x, y, width, height, radius);
      context.fillStyle = element.fillColor;
      context.fill();
      if (element.strokeWidth > 0) {
        context.lineWidth = Math.max(1, element.strokeWidth * exportScale);
        context.strokeStyle = element.strokeColor;
        context.stroke();
      }
      context.restore();
      continue;
    }

    if (element.kind === "text") {
      const fontSize = Math.max(8, element.fontSize * exportScale);
      context.fillStyle = element.color;
      context.font = `${element.fontWeight} ${fontSize}px ${element.fontFamily}`;
      context.textBaseline = "top";
      context.textAlign = element.align;
      const lineHeight = fontSize * clampBusinessCardNumber(element.lineHeight, 1, 2.2);
      const maxTextWidth = Math.max(8, width - 8 * exportScale);
      const lines = wrapBusinessCardTextLines(context, element.text, maxTextWidth);
      const startY = -height / 2 + 4 * exportScale;
      const anchorX =
        element.align === "left" ? -width / 2 + 4 * exportScale : element.align === "center" ? 0 : width / 2 - 4 * exportScale;
      context.beginPath();
      context.rect(-width / 2, -height / 2, width, height);
      context.clip();
      lines.forEach((line, index) => {
        context.fillText(line, anchorX, startY + index * lineHeight, maxTextWidth);
      });
      context.restore();
      continue;
    }

    const source = element.srcDataUrl;
    if (!imageCache.has(source)) {
      const loaded = await loadImage(source);
      imageCache.set(source, loaded);
    }
    const image = imageCache.get(source);
    if (!image) {
      context.restore();
      continue;
    }

    const x = -width / 2;
    const y = -height / 2;
    const radius = element.cornerRadius * exportScale;
    context.beginPath();
    drawBusinessCardRoundedRectPath(context, x, y, width, height, radius);
    context.clip();

    const imageRatio = image.width / Math.max(1, image.height);
    const boxRatio = width / Math.max(1, height);
    const useContain = element.fit === "contain";
    const drawWidth =
      (useContain ? (imageRatio > boxRatio ? width : height * imageRatio) : imageRatio > boxRatio ? height * imageRatio : width);
    const drawHeight =
      (useContain ? (imageRatio > boxRatio ? width / imageRatio : height) : imageRatio > boxRatio ? height : width / imageRatio);

    context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
    context.restore();
  }

  return canvas;
}

function cloneBusinessCardDocumentState(document: BusinessCardDocumentState): BusinessCardDocumentState {
  return JSON.parse(JSON.stringify(document)) as BusinessCardDocumentState;
}

function normalizeBusinessCardSelectionOrder(
  selectedIds: string[],
  elements: BusinessCardElement[],
): string[] {
  const lookup = new Set(selectedIds);
  return elements.filter((element) => lookup.has(element.id)).map((element) => element.id);
}

export function BusinessCardsDesignerTool() {
  const toolSession = useToolSession({
    toolKey: "business-card-studio",
    defaultSessionLabel: "Business card workspace",
    newSessionPrefix: "card",
  });
  const [documentState, setDocumentState] = useState<BusinessCardDocumentState>(() => createDefaultBusinessCardDocument());
  const [selectedElementId, setSelectedElementId] = useState("");
  const [selectedElementIds, setSelectedElementIds] = useState<string[]>([]);
  const [status, setStatus] = useState("Choose a template, drag elements, and export print-ready card sides.");
  const [storageReady, setStorageReady] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isFileHovering, setIsFileHovering] = useState(false);
  const [activePackId, setActivePackId] = useState<BusinessCardIndustryPackId>("all");
  const [customTemplateName, setCustomTemplateName] = useState("");
  const [savedTemplates, setSavedTemplates] = useState<BusinessCardCustomTemplate[]>([]);
  const [bulkCsvText, setBulkCsvText] = useState("");
  const [bulkImportMode, setBulkImportMode] = useState<TextUploadMergeMode>("replace");
  const [sheetTemplateId, setSheetTemplateId] = useState<BusinessCardLabelSheetTemplateId>("free-grid");
  const [sheetSide, setSheetSide] = useState<BusinessCardSideId>("front");
  const [repeatSingleDesign, setRepeatSingleDesign] = useState(true);
  const [previewRowId, setPreviewRowId] = useState<string>("none");
  const [contextMenu, setContextMenu] = useState<BusinessCardContextMenuState | null>(null);
  const [inlineTextEditor, setInlineTextEditor] = useState<BusinessCardInlineTextEditorState | null>(null);
  const [activeStudioPane, setActiveStudioPane] = useState<"design" | "templates" | "bulk">("design");
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const dragStateRef = useRef<BusinessCardDragState | null>(null);
  const undoStackRef = useRef<BusinessCardDocumentState[]>([]);
  const redoStackRef = useRef<BusinessCardDocumentState[]>([]);
  const lastTouchTapRef = useRef<{ elementId: string; timestamp: number } | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const workspaceStorageKey = toolSession.storageKey(BUSINESS_CARD_WORKSPACE_STORAGE_BASE);

  const pixelSize = useMemo(
    () =>
      resolveBusinessCardPixelSize({
        width: documentState.width,
        height: documentState.height,
        unit: documentState.unit,
      }),
    [documentState.width, documentState.height, documentState.unit],
  );
  const stageScale = clampBusinessCardNumber(documentState.zoom, 0.8, 4);
  const stageWidth = Math.round(pixelSize.width * stageScale);
  const stageHeight = Math.round(pixelSize.height * stageScale);
  const activeSide = documentState.activeSide;
  const activeSideState = documentState.sides[activeSide];
  const selectedElement = useMemo(
    () => activeSideState.elements.find((element) => element.id === selectedElementId) ?? null,
    [activeSideState.elements, selectedElementId],
  );
  const normalizedSelectedElementIds = useMemo(
    () => normalizeBusinessCardSelectionOrder(selectedElementIds, activeSideState.elements),
    [activeSideState.elements, selectedElementIds],
  );
  const selectedCount = normalizedSelectedElementIds.length;
  const selectedElements = useMemo(
    () => activeSideState.elements.filter((element) => normalizedSelectedElementIds.includes(element.id)),
    [activeSideState.elements, normalizedSelectedElementIds],
  );
  const hasMultiSelection = selectedElements.length > 1;

  const safeInsetPx = useMemo(
    () => clampBusinessCardNumber(Math.round(businessCardMmToPx(documentState.safeMm)), 0, 120),
    [documentState.safeMm],
  );
  const bleedInsetPx = useMemo(
    () => clampBusinessCardNumber(Math.round(businessCardMmToPx(documentState.bleedMm)), 0, 80),
    [documentState.bleedMm],
  );
  const activePreset = useMemo(
    () => BUSINESS_CARD_SIZE_PRESETS.find((preset) => preset.id === documentState.sizePresetId) ?? null,
    [documentState.sizePresetId],
  );
  const marketplaceTemplates = useMemo(
    () =>
      activePackId === "all"
        ? BUSINESS_CARD_MARKETPLACE_TEMPLATES
        : BUSINESS_CARD_MARKETPLACE_TEMPLATES.filter((template) => template.packId === activePackId),
    [activePackId],
  );
  const bulkParseResult = useMemo(() => parseBusinessCardBulkCsv(bulkCsvText), [bulkCsvText]);
  const mergeFieldTokens = useMemo(() => extractBusinessCardMergeFields(documentState), [documentState]);
  const missingMergeHeaders = useMemo(
    () => mergeFieldTokens.filter((field) => !bulkParseResult.headers.includes(field)),
    [bulkParseResult.headers, mergeFieldTokens],
  );
  const previewRow = useMemo(
    () => bulkParseResult.rows.find((row) => row.id === previewRowId) ?? null,
    [bulkParseResult.rows, previewRowId],
  );
  const previewFields = previewRow?.fields ?? null;
  const previewTextByElementId = useMemo(() => {
    if (!previewFields) return new Map<string, string>();
    const mergedDocument = mergeBusinessCardDocumentWithFields(documentState, previewFields);
    const lookup = new Map<string, string>();
    (["front", "back"] as BusinessCardSideId[]).forEach((sideId) => {
      mergedDocument.sides[sideId].elements.forEach((element) => {
        if (element.kind !== "text") return;
        lookup.set(element.id, element.text);
      });
    });
    return lookup;
  }, [documentState, previewFields]);
  const contextMenuElement = useMemo(() => {
    if (!contextMenu) return null;
    const sideElements = documentState.sides[contextMenu.side]?.elements ?? [];
    return sideElements.find((entry) => entry.id === contextMenu.elementId) ?? null;
  }, [contextMenu, documentState.sides]);
  const selectedSheetTemplate = useMemo(
    () => BUSINESS_CARD_PRINT_SHEET_TEMPLATES.find((template) => template.id === sheetTemplateId) ?? null,
    [sheetTemplateId],
  );
  const sheetFitValidation = useMemo(
    () =>
      selectedSheetTemplate
        ? validateBusinessCardSheetFit(documentState, selectedSheetTemplate)
        : { errors: [], warnings: [] },
    [documentState, selectedSheetTemplate],
  );
  const canUndo = historyVersion >= 0 && undoStackRef.current.length > 0;
  const canRedo = historyVersion >= 0 && redoStackRef.current.length > 0;

  const resetSelection = useCallback(() => {
    setSelectedElementId("");
    setSelectedElementIds([]);
  }, []);

  const selectSingleElement = useCallback((elementId: string) => {
    setSelectedElementId(elementId);
    setSelectedElementIds([elementId]);
  }, []);

  const toggleElementSelection = useCallback(
    (elementId: string) => {
      setSelectedElementIds((current) => {
        const exists = current.includes(elementId);
        const next = exists ? current.filter((id) => id !== elementId) : [...current, elementId];
        const normalized = normalizeBusinessCardSelectionOrder(next, activeSideState.elements);
        if (!normalized.length) {
          setSelectedElementId("");
          return [];
        }
        setSelectedElementId(normalized[normalized.length - 1]);
        return normalized;
      });
    },
    [activeSideState.elements],
  );

  const pushUndoSnapshot = useCallback(
    (snapshot?: BusinessCardDocumentState) => {
      const baseSnapshot = snapshot ?? documentState;
      undoStackRef.current = [...undoStackRef.current, cloneBusinessCardDocumentState(baseSnapshot)].slice(
        -BUSINESS_CARD_HISTORY_LIMIT,
      );
      redoStackRef.current = [];
      setHistoryVersion((current) => current + 1);
    },
    [documentState],
  );

  const clearHistory = useCallback(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setHistoryVersion((current) => current + 1);
  }, []);

  const undoDocumentChange = useCallback(() => {
    if (!undoStackRef.current.length) return;
    const previous = undoStackRef.current.pop();
    if (!previous) return;
    redoStackRef.current = [...redoStackRef.current, cloneBusinessCardDocumentState(documentState)].slice(
      -BUSINESS_CARD_HISTORY_LIMIT,
    );
    setDocumentState(previous);
    setInlineTextEditor(null);
    setContextMenu(null);
    setStatus("Undo applied.");
    setHistoryVersion((current) => current + 1);
  }, [documentState]);

  const redoDocumentChange = useCallback(() => {
    if (!redoStackRef.current.length) return;
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current = [...undoStackRef.current, cloneBusinessCardDocumentState(documentState)].slice(
      -BUSINESS_CARD_HISTORY_LIMIT,
    );
    setDocumentState(next);
    setInlineTextEditor(null);
    setContextMenu(null);
    setStatus("Redo applied.");
    setHistoryVersion((current) => current + 1);
  }, [documentState]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    try {
      const raw = localStorage.getItem(BUSINESS_CARD_TEMPLATE_LIBRARY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<BusinessCardTemplateLibraryPayload>;
      if (
        parsed?.version === BUSINESS_CARD_TEMPLATE_LIBRARY_VERSION &&
        Array.isArray(parsed.templates)
      ) {
        setSavedTemplates(
          parsed.templates
            .filter((entry) => entry && typeof entry.id === "string" && typeof entry.name === "string")
            .slice(0, 40),
        );
      }
    } catch {
      // Ignore custom template library read failures.
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    try {
      const payload: BusinessCardTemplateLibraryPayload = {
        version: BUSINESS_CARD_TEMPLATE_LIBRARY_VERSION,
        templates: savedTemplates.slice(0, 40),
      };
      localStorage.setItem(BUSINESS_CARD_TEMPLATE_LIBRARY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore custom template library write failures.
    }
  }, [savedTemplates]);

  useEffect(() => {
    if (!toolSession.isReady) return;
    let loadedDocument: BusinessCardDocumentState | null = null;
    let loadedBulkCsvText = "";
    let loadedBulkImportMode: TextUploadMergeMode = "replace";
    let loadedPackId: BusinessCardIndustryPackId = "all";
    let loadedSheetTemplateId: BusinessCardLabelSheetTemplateId = "free-grid";
    let loadedSheetSide: BusinessCardSideId = "front";
    let loadedRepeatSingleDesign = true;
    if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
      try {
        const raw = localStorage.getItem(workspaceStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<BusinessCardWorkspacePayload>;
          if (parsed?.document?.version === BUSINESS_CARD_DOC_VERSION) {
            loadedDocument = parsed.document as BusinessCardDocumentState;
            if (typeof parsed.bulkCsvText === "string") {
              loadedBulkCsvText = parsed.bulkCsvText;
            }
            if (parsed.bulkImportMode === "append" || parsed.bulkImportMode === "replace") {
              loadedBulkImportMode = parsed.bulkImportMode;
            }
            if (
              typeof parsed.activePackId === "string" &&
              BUSINESS_CARD_INDUSTRY_PACKS.some((entry) => entry.id === parsed.activePackId)
            ) {
              loadedPackId = parsed.activePackId;
            }
            if (
              typeof parsed.sheetTemplateId === "string" &&
              (parsed.sheetTemplateId === "free-grid" ||
                BUSINESS_CARD_PRINT_SHEET_TEMPLATES.some((entry) => entry.id === parsed.sheetTemplateId))
            ) {
              loadedSheetTemplateId = parsed.sheetTemplateId;
            }
            if (parsed.sheetSide === "front" || parsed.sheetSide === "back") {
              loadedSheetSide = parsed.sheetSide;
            }
            if (typeof parsed.repeatSingleDesign === "boolean") {
              loadedRepeatSingleDesign = parsed.repeatSingleDesign;
            }
          }
        }
      } catch {
        loadedDocument = null;
      }
    }

    if (loadedDocument) {
      setDocumentState(loadedDocument);
      setStatus(`Loaded ${toolSession.sessionLabel}.`);
    } else {
      setDocumentState(createDefaultBusinessCardDocument());
      setStatus("Started a new business card workspace.");
    }
    setBulkCsvText(loadedBulkCsvText);
    setBulkImportMode(loadedBulkImportMode);
    setActivePackId(loadedPackId);
    setSheetTemplateId(loadedSheetTemplateId);
    setSheetSide(loadedSheetSide);
    setRepeatSingleDesign(loadedRepeatSingleDesign);
    setPreviewRowId("none");
    setSelectedElementId("");
    setSelectedElementIds([]);
    setContextMenu(null);
    setInlineTextEditor(null);
    clearHistory();
    setStorageReady(true);
  }, [clearHistory, toolSession.isReady, toolSession.sessionId, toolSession.sessionLabel, workspaceStorageKey]);

  useEffect(() => {
    if (!toolSession.isReady || !storageReady) return;
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    const payload: BusinessCardWorkspacePayload = {
      version: BUSINESS_CARD_DOC_VERSION,
      updatedAt: Date.now(),
      document: documentState,
      bulkCsvText,
      bulkImportMode,
      activePackId,
      sheetTemplateId,
      sheetSide,
      repeatSingleDesign,
    };
    try {
      localStorage.setItem(workspaceStorageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage write failures.
    }
  }, [
    activePackId,
    bulkCsvText,
    bulkImportMode,
    documentState,
    repeatSingleDesign,
    sheetSide,
    sheetTemplateId,
    storageReady,
    toolSession.isReady,
    toolSession.sessionId,
    workspaceStorageKey,
  ]);

  useEffect(() => {
    if (previewRowId === "none") return;
    if (bulkParseResult.rows.some((row) => row.id === previewRowId)) return;
    setPreviewRowId("none");
  }, [bulkParseResult.rows, previewRowId]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("click", closeMenu);
    return () => {
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("click", closeMenu);
    };
  }, [contextMenu]);

  useEffect(() => {
    const normalized = normalizeBusinessCardSelectionOrder(selectedElementIds, activeSideState.elements);
    if (normalized.length !== selectedElementIds.length || normalized.some((id, index) => id !== selectedElementIds[index])) {
      setSelectedElementIds(normalized);
    }
    if (!normalized.length) {
      if (selectedElementId) setSelectedElementId("");
      return;
    }
    if (!normalized.includes(selectedElementId)) {
      setSelectedElementId(normalized[normalized.length - 1]);
    }
  }, [activeSideState.elements, selectedElementId, selectedElementIds]);

  const resolveStagePoint = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const stage = stageRef.current;
      if (!stage) return null;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: clampBusinessCardNumber((clientX - rect.left) / stageScale, 0, pixelSize.width),
        y: clampBusinessCardNumber((clientY - rect.top) / stageScale, 0, pixelSize.height),
      };
    },
    [pixelSize.height, pixelSize.width, stageScale],
  );

  const updateElementById = useCallback(
    (
      sideId: BusinessCardSideId,
      elementId: string,
      updater: (element: BusinessCardElement) => BusinessCardElement,
    ) => {
      setDocumentState((previous) => {
        const side = previous.sides[sideId];
        const index = side.elements.findIndex((element) => element.id === elementId);
        if (index < 0) return previous;
        const nextElements = [...side.elements];
        nextElements[index] = updater(nextElements[index]);
        return {
          ...previous,
          sides: {
            ...previous.sides,
            [sideId]: { ...side, elements: nextElements },
          },
        };
      });
    },
    [],
  );

  const setBackgroundColor = useCallback((value: string) => {
    pushUndoSnapshot();
    setDocumentState((previous) => ({
      ...previous,
      sides: {
        ...previous.sides,
        [previous.activeSide]: {
          ...previous.sides[previous.activeSide],
          background: value,
        },
      },
    }));
  }, [pushUndoSnapshot]);

  const addElementToActiveSide = useCallback((element: BusinessCardElement) => {
    pushUndoSnapshot();
    setDocumentState((previous) => ({
      ...previous,
      sides: {
        ...previous.sides,
        [previous.activeSide]: {
          ...previous.sides[previous.activeSide],
          elements: [...previous.sides[previous.activeSide].elements, element],
        },
      },
    }));
    setSelectedElementId(element.id);
    setSelectedElementIds([element.id]);
  }, [pushUndoSnapshot]);

  const addTextElement = useCallback(() => {
    const element = createBusinessCardTextElement(pixelSize.width, pixelSize.height);
    addElementToActiveSide(element);
    setStatus("Added text element.");
    trackEvent("tool_business_card_add_element", { type: "text" });
  }, [addElementToActiveSide, pixelSize.height, pixelSize.width]);

  const addShapeElement = useCallback(
    (shapeKind: BusinessCardShapeKind) => {
      const element = createBusinessCardShapeElement(pixelSize.width, pixelSize.height, shapeKind);
      addElementToActiveSide(element);
      setStatus(`Added ${shapeKind} shape.`);
      trackEvent("tool_business_card_add_element", { type: `shape-${shapeKind}` });
    },
    [addElementToActiveSide, pixelSize.height, pixelSize.width],
  );

  const addImageFromDataUrl = useCallback(
    async (dataUrl: string, centerPoint?: { x: number; y: number }) => {
      let aspectRatio = 1;
      try {
        const image = await loadImage(dataUrl);
        aspectRatio = image.width / Math.max(1, image.height);
      } catch {
        aspectRatio = 1;
      }
      const element = createBusinessCardImageElement(
        pixelSize.width,
        pixelSize.height,
        dataUrl,
        aspectRatio,
        centerPoint,
      );
      addElementToActiveSide(element);
      setStatus("Added image element.");
      trackEvent("tool_business_card_add_element", { type: "image" });
    },
    [addElementToActiveSide, pixelSize.height, pixelSize.width],
  );

  const importImageFile = useCallback(
    async (file: File | null, centerPoint?: { x: number; y: number }) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        setStatus("Only image files are supported for card assets.");
        return;
      }
      try {
        const dataUrl = await readBusinessCardFileAsDataUrl(file);
        await addImageFromDataUrl(dataUrl, centerPoint);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not load image.");
      }
    },
    [addImageFromDataUrl],
  );

  const startInlineTextEditing = useCallback(
    (targetElementId: string) => {
      const target = activeSideState.elements.find((entry) => entry.id === targetElementId);
      if (!target || target.kind !== "text" || target.locked) return;
      selectSingleElement(target.id);
      setInlineTextEditor({
        side: activeSide,
        elementId: target.id,
        value: target.text,
        originalValue: target.text,
      });
      setContextMenu(null);
      setStatus("Inline text editing started. Press Enter to save, Esc to cancel.");
    },
    [activeSide, activeSideState.elements, selectSingleElement],
  );

  const commitInlineTextEditing = useCallback(() => {
    if (!inlineTextEditor) return;
    const nextValue = inlineTextEditor.value;
    if (nextValue !== inlineTextEditor.originalValue) {
      pushUndoSnapshot();
    }
    updateElementById(inlineTextEditor.side, inlineTextEditor.elementId, (element) =>
      element.kind === "text" ? { ...element, text: nextValue } : element,
    );
    setInlineTextEditor(null);
    setStatus("Text layer updated.");
  }, [inlineTextEditor, pushUndoSnapshot, updateElementById]);

  const cancelInlineTextEditing = useCallback(() => {
    if (!inlineTextEditor) return;
    setInlineTextEditor(null);
    setStatus("Canceled inline text edit.");
  }, [inlineTextEditor]);

  const nudgeSelectedElement = useCallback(
    (deltaX: number, deltaY: number) => {
      if (!selectedElements.length) return;
      const selectionLookup = new Set(selectedElements.map((element) => element.id));
      setDocumentState((previous) => {
        const side = previous.sides[activeSide];
        const nextElements = side.elements.map((element) => {
          if (!selectionLookup.has(element.id)) return element;
          const nextX = clampBusinessCardNumber(element.x + deltaX, 0, Math.max(0, pixelSize.width - element.width));
          const nextY = clampBusinessCardNumber(element.y + deltaY, 0, Math.max(0, pixelSize.height - element.height));
          return { ...element, x: nextX, y: nextY };
        });
        return {
          ...previous,
          sides: {
            ...previous.sides,
            [activeSide]: { ...side, elements: nextElements },
          },
        };
      });
    },
    [activeSide, pixelSize.height, pixelSize.width, selectedElements],
  );

  const resizeSelectedElement = useCallback(
    (deltaWidth: number, deltaHeight: number) => {
      if (!selectedElements.length) return;
      const selectionLookup = new Set(selectedElements.map((element) => element.id));
      setDocumentState((previous) => {
        const side = previous.sides[activeSide];
        const nextElements = side.elements.map((element) => {
          if (!selectionLookup.has(element.id)) return element;
          return {
            ...element,
            width: clampBusinessCardNumber(element.width + deltaWidth, 16, Math.max(16, pixelSize.width - element.x)),
            height: clampBusinessCardNumber(element.height + deltaHeight, 16, Math.max(16, pixelSize.height - element.y)),
          };
        });
        return {
          ...previous,
          sides: {
            ...previous.sides,
            [activeSide]: { ...side, elements: nextElements },
          },
        };
      });
    },
    [activeSide, pixelSize.height, pixelSize.width, selectedElements],
  );

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const point = resolveStagePoint(event.clientX, event.clientY);
      if (!point) return;
      setDocumentState((previous) => {
        const side = previous.sides[drag.side];
        const index = side.elements.findIndex((element) => element.id === drag.elementId);
        if (index < 0) return previous;
        const element = side.elements[index];
        if (element.locked) return previous;
        const nextElements = [...side.elements];
        if (drag.mode === "move") {
          let deltaX = point.x - drag.startX;
          let deltaY = point.y - drag.startY;
          if (previous.snapToGrid) {
            deltaX = snapBusinessCardNumber(deltaX, previous.gridSize);
            deltaY = snapBusinessCardNumber(deltaY, previous.gridSize);
          }
          const selectionLookup = new Set(drag.selectedElementIds);
          let hasAnyMove = false;
          const movedElements = side.elements.map((entry) => {
            if (!selectionLookup.has(entry.id) || entry.locked) return entry;
            const source = drag.selectedElementsSnapshot.find((item) => item.id === entry.id);
            if (!source) return entry;
            const nextX = clampBusinessCardNumber(source.x + deltaX, 0, pixelSize.width - source.width);
            const nextY = clampBusinessCardNumber(source.y + deltaY, 0, pixelSize.height - source.height);
            if (Math.abs(nextX - entry.x) >= 0.5 || Math.abs(nextY - entry.y) >= 0.5) {
              hasAnyMove = true;
            }
            return { ...entry, x: nextX, y: nextY };
          });
          if (!hasAnyMove) return previous;
          return {
            ...previous,
            sides: {
              ...previous.sides,
              [drag.side]: { ...side, elements: movedElements },
            },
          };
        } else {
          let nextWidth = drag.elementWidth + (point.x - drag.startX);
          let nextHeight = drag.elementHeight + (point.y - drag.startY);
          if (drag.keepAspectRatio && drag.startAspectRatio > 0) {
            const widthDrivenHeight = nextWidth / drag.startAspectRatio;
            const heightDrivenWidth = nextHeight * drag.startAspectRatio;
            if (Math.abs(nextWidth - drag.elementWidth) >= Math.abs(nextHeight - drag.elementHeight)) {
              nextHeight = widthDrivenHeight;
            } else {
              nextWidth = heightDrivenWidth;
            }
          }
          if (previous.snapToGrid) {
            nextWidth = snapBusinessCardNumber(nextWidth, previous.gridSize);
            nextHeight = snapBusinessCardNumber(nextHeight, previous.gridSize);
          }
          nextWidth = clampBusinessCardNumber(nextWidth, 16, Math.max(16, pixelSize.width - element.x));
          nextHeight = clampBusinessCardNumber(nextHeight, 16, Math.max(16, pixelSize.height - element.y));

          if (Math.abs(nextWidth - element.width) < 0.5 && Math.abs(nextHeight - element.height) < 0.5) {
            return previous;
          }
          nextElements[index] =
            element.kind === "text"
              ? {
                  ...element,
                  width: nextWidth,
                  height: nextHeight,
                  fontSize: clampBusinessCardNumber(
                    element.fontSize *
                      ((nextWidth / Math.max(1, element.width) + nextHeight / Math.max(1, element.height)) / 2),
                    8,
                    220,
                  ),
                }
              : { ...element, width: nextWidth, height: nextHeight };
        }
        return {
          ...previous,
          sides: {
            ...previous.sides,
            [drag.side]: { ...side, elements: nextElements },
          },
        };
      });
    };

    const handlePointerUp = () => {
      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      if (drag.mode === "resize") {
        setStatus("Element size updated.");
        return;
      }
      setStatus(
        drag.selectedElementIds.length > 1
          ? `Updated positions for ${drag.selectedElementIds.length} elements.`
          : "Element position updated.",
      );
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [pixelSize.height, pixelSize.width, resolveStagePoint]);

  const beginElementDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, element: BusinessCardElement) => {
      event.preventDefault();
      event.stopPropagation();
      setContextMenu(null);
      const isToggleSelect = event.shiftKey || event.ctrlKey || event.metaKey;
      const currentSelection = normalizeBusinessCardSelectionOrder(selectedElementIds, activeSideState.elements);
      let activeSelection = currentSelection;
      if (isToggleSelect) {
        const exists = currentSelection.includes(element.id);
        activeSelection = normalizeBusinessCardSelectionOrder(
          exists ? currentSelection.filter((id) => id !== element.id) : [...currentSelection, element.id],
          activeSideState.elements,
        );
        setSelectedElementIds(activeSelection);
        setSelectedElementId(activeSelection[activeSelection.length - 1] ?? "");
      } else if (!currentSelection.includes(element.id)) {
        activeSelection = [element.id];
        selectSingleElement(element.id);
      }
      if (!activeSelection.length) return;
      if (element.locked) return;
      const point = resolveStagePoint(event.clientX, event.clientY);
      if (!point) return;
      const selectedElementsSnapshot = activeSideState.elements
        .filter((entry) => activeSelection.includes(entry.id))
        .map((entry) => ({
          id: entry.id,
          x: entry.x,
          y: entry.y,
          width: entry.width,
          height: entry.height,
        }));
      pushUndoSnapshot();
      dragStateRef.current = {
        elementId: element.id,
        side: activeSide,
        mode: "move",
        selectedElementIds: activeSelection,
        selectedElementsSnapshot,
        startX: point.x,
        startY: point.y,
        startElementX: element.x,
        startElementY: element.y,
        elementWidth: element.width,
        elementHeight: element.height,
        startAspectRatio: element.width / Math.max(1, element.height),
        keepAspectRatio: event.shiftKey || element.kind === "image",
      };
    },
    [activeSide, activeSideState.elements, pushUndoSnapshot, resolveStagePoint, selectSingleElement, selectedElementIds],
  );

  const beginElementResize = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>, element: BusinessCardElement) => {
      event.preventDefault();
      event.stopPropagation();
      setContextMenu(null);
      selectSingleElement(element.id);
      if (element.locked) return;
      const point = resolveStagePoint(event.clientX, event.clientY);
      if (!point) return;
      pushUndoSnapshot();
      dragStateRef.current = {
        elementId: element.id,
        side: activeSide,
        mode: "resize",
        selectedElementIds: [element.id],
        selectedElementsSnapshot: [
          {
            id: element.id,
            x: element.x,
            y: element.y,
            width: element.width,
            height: element.height,
          },
        ],
        startX: point.x,
        startY: point.y,
        startElementX: element.x,
        startElementY: element.y,
        elementWidth: element.width,
        elementHeight: element.height,
        startAspectRatio: element.width / Math.max(1, element.height),
        keepAspectRatio: event.shiftKey || element.kind === "image",
      };
    },
    [activeSide, pushUndoSnapshot, resolveStagePoint, selectSingleElement],
  );

  const removeSelectedElement = useCallback(() => {
    if (!normalizedSelectedElementIds.length) return;
    pushUndoSnapshot();
    const removalLookup = new Set(normalizedSelectedElementIds);
    setDocumentState((previous) => ({
      ...previous,
      sides: {
        ...previous.sides,
        [previous.activeSide]: {
          ...previous.sides[previous.activeSide],
          elements: previous.sides[previous.activeSide].elements.filter((element) => !removalLookup.has(element.id)),
        },
      },
    }));
    setInlineTextEditor((current) =>
      current && removalLookup.has(current.elementId) && current.side === activeSide ? null : current,
    );
    resetSelection();
    setStatus(
      normalizedSelectedElementIds.length > 1
        ? `Deleted ${normalizedSelectedElementIds.length} selected elements.`
        : "Deleted selected element.",
    );
  }, [activeSide, normalizedSelectedElementIds, pushUndoSnapshot, resetSelection]);

  const duplicateSelectedElement = useCallback(() => {
    if (!selectedElements.length) return;
    pushUndoSnapshot();
    const clones = selectedElements.map((element) => ({
      ...element,
      id: createBusinessCardElementId(),
      x: element.x + 12,
      y: element.y + 12,
      locked: false,
      hidden: false,
    })) as BusinessCardElement[];
    setDocumentState((previous) => ({
      ...previous,
      sides: {
        ...previous.sides,
        [previous.activeSide]: {
          ...previous.sides[previous.activeSide],
          elements: [...previous.sides[previous.activeSide].elements, ...clones],
        },
      },
    }));
    const nextSelection = clones.map((entry) => entry.id);
    setSelectedElementIds(nextSelection);
    setSelectedElementId(nextSelection[nextSelection.length - 1] ?? "");
    setStatus(clones.length > 1 ? `Duplicated ${clones.length} selected elements.` : "Duplicated selected element.");
  }, [pushUndoSnapshot, selectedElements]);

  const moveSelectedLayer = useCallback(
    (direction: "up" | "down") => {
      if (!normalizedSelectedElementIds.length) return;
      pushUndoSnapshot();
      setDocumentState((previous) => {
        const side = previous.sides[previous.activeSide];
        const nextElements = [...side.elements];
        const selectionLookup = new Set(normalizedSelectedElementIds);
        const indexes =
          direction === "up"
            ? [...nextElements.keys()].reverse()
            : [...nextElements.keys()];
        let moved = false;
        indexes.forEach((index) => {
          if (!selectionLookup.has(nextElements[index].id)) return;
          const swapIndex = direction === "up" ? index + 1 : index - 1;
          if (swapIndex < 0 || swapIndex >= nextElements.length) return;
          if (selectionLookup.has(nextElements[swapIndex].id)) return;
          [nextElements[index], nextElements[swapIndex]] = [nextElements[swapIndex], nextElements[index]];
          moved = true;
        });
        if (!moved) return previous;
        return {
          ...previous,
          sides: {
            ...previous.sides,
            [previous.activeSide]: { ...side, elements: nextElements },
          },
        };
      });
      setStatus(
        normalizedSelectedElementIds.length > 1
          ? `Moved ${normalizedSelectedElementIds.length} layers ${direction === "up" ? "forward" : "backward"}.`
          : `Moved layer ${direction === "up" ? "forward" : "backward"}.`,
      );
    },
    [normalizedSelectedElementIds, pushUndoSnapshot],
  );

  const alignSelectedElements = useCallback(
    (mode: BusinessCardAlignMode) => {
      if (selectedElements.length < 2) return;
      const minX = Math.min(...selectedElements.map((element) => element.x));
      const maxX = Math.max(...selectedElements.map((element) => element.x + element.width));
      const minY = Math.min(...selectedElements.map((element) => element.y));
      const maxY = Math.max(...selectedElements.map((element) => element.y + element.height));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      const selectionLookup = new Set(selectedElements.map((element) => element.id));

      pushUndoSnapshot();
      setDocumentState((previous) => {
        const side = previous.sides[activeSide];
        const nextElements = side.elements.map((element) => {
          if (!selectionLookup.has(element.id)) return element;
          if (mode === "left") return { ...element, x: minX };
          if (mode === "right") return { ...element, x: maxX - element.width };
          if (mode === "center") return { ...element, x: midX - element.width / 2 };
          if (mode === "top") return { ...element, y: minY };
          if (mode === "bottom") return { ...element, y: maxY - element.height };
          return { ...element, y: midY - element.height / 2 };
        });
        return {
          ...previous,
          sides: {
            ...previous.sides,
            [activeSide]: { ...side, elements: nextElements },
          },
        };
      });
      setStatus(`Aligned ${selectedElements.length} elements (${mode}).`);
    },
    [activeSide, pushUndoSnapshot, selectedElements],
  );

  const distributeSelectedElements = useCallback(
    (mode: BusinessCardDistributeMode) => {
      if (selectedElements.length < 3) return;
      const sorted = [...selectedElements].sort((left, right) =>
        mode === "horizontal" ? left.x - right.x : left.y - right.y,
      );
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      if (!first || !last) return;
      const gaps = sorted.length - 1;
      const totalSpan =
        mode === "horizontal" ? last.x - first.x : last.y - first.y;
      const step = totalSpan / Math.max(1, gaps);
      const targetMap = new Map<string, number>();
      sorted.forEach((element, index) => {
        targetMap.set(element.id, (mode === "horizontal" ? first.x : first.y) + index * step);
      });

      pushUndoSnapshot();
      setDocumentState((previous) => {
        const side = previous.sides[activeSide];
        const nextElements = side.elements.map((element) => {
          const target = targetMap.get(element.id);
          if (typeof target !== "number") return element;
          return mode === "horizontal" ? { ...element, x: target } : { ...element, y: target };
        });
        return {
          ...previous,
          sides: {
            ...previous.sides,
            [activeSide]: { ...side, elements: nextElements },
          },
        };
      });
      setStatus(`Distributed ${selectedElements.length} elements (${mode}).`);
    },
    [activeSide, pushUndoSnapshot, selectedElements],
  );

  const runContextMenuAction = useCallback(
    (action: "edit-text" | "duplicate" | "forward" | "backward" | "toggle-lock" | "toggle-hidden" | "delete") => {
      if (!contextMenu) return;
      const target = documentState.sides[contextMenu.side].elements.find((element) => element.id === contextMenu.elementId);
      if (!target) return;

      selectSingleElement(target.id);
      if (action === "edit-text") {
        if (target.kind === "text") {
          startInlineTextEditing(target.id);
        }
        setContextMenu(null);
        return;
      }
      if (action === "duplicate") {
        pushUndoSnapshot();
        const cloned = {
          ...target,
          id: createBusinessCardElementId(),
          x: target.x + 12,
          y: target.y + 12,
          locked: false,
          hidden: false,
        } satisfies BusinessCardElement;
        setDocumentState((previous) => ({
          ...previous,
          sides: {
            ...previous.sides,
            [contextMenu.side]: {
              ...previous.sides[contextMenu.side],
              elements: [...previous.sides[contextMenu.side].elements, cloned],
            },
          },
        }));
        setSelectedElementIds([cloned.id]);
        setSelectedElementId(cloned.id);
        setStatus("Duplicated selected element.");
      }
      if (action === "forward" || action === "backward") {
        pushUndoSnapshot();
        setDocumentState((previous) => {
          const side = previous.sides[contextMenu.side];
          const index = side.elements.findIndex((element) => element.id === target.id);
          if (index < 0) return previous;
          const swapIndex = action === "forward" ? index + 1 : index - 1;
          if (swapIndex < 0 || swapIndex >= side.elements.length) return previous;
          const nextElements = [...side.elements];
          [nextElements[index], nextElements[swapIndex]] = [nextElements[swapIndex], nextElements[index]];
          return {
            ...previous,
            sides: {
              ...previous.sides,
              [contextMenu.side]: { ...side, elements: nextElements },
            },
          };
        });
      }
      if (action === "toggle-lock") {
        pushUndoSnapshot();
        updateElementById(contextMenu.side, target.id, (element) => ({ ...element, locked: !element.locked }));
      }
      if (action === "toggle-hidden") {
        pushUndoSnapshot();
        updateElementById(contextMenu.side, target.id, (element) => ({ ...element, hidden: !element.hidden }));
      }
      if (action === "delete") {
        pushUndoSnapshot();
        setDocumentState((previous) => ({
          ...previous,
          sides: {
            ...previous.sides,
            [contextMenu.side]: {
              ...previous.sides[contextMenu.side],
              elements: previous.sides[contextMenu.side].elements.filter((element) => element.id !== target.id),
            },
          },
        }));
        resetSelection();
        setInlineTextEditor((current) =>
          current && current.elementId === target.id && current.side === contextMenu.side ? null : current,
        );
        setStatus("Deleted selected element.");
      }
      setContextMenu(null);
    },
    [contextMenu, documentState.sides, pushUndoSnapshot, resetSelection, selectSingleElement, startInlineTextEditing, updateElementById],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTextInputLikeTarget(event.target)) return;

      if (event.key === "Escape") {
        if (inlineTextEditor) {
          event.preventDefault();
          cancelInlineTextEditing();
          return;
        }
        if (contextMenu) {
          event.preventDefault();
          setContextMenu(null);
          return;
        }
      }

      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          redoDocumentChange();
          return;
        }
        undoDocumentChange();
        return;
      }
      if (modifier && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redoDocumentChange();
        return;
      }
      if (modifier && event.key.toLowerCase() === "a") {
        event.preventDefault();
        const allIds = activeSideState.elements.filter((element) => !element.hidden).map((element) => element.id);
        setSelectedElementIds(allIds);
        setSelectedElementId(allIds[allIds.length - 1] ?? "");
        setStatus(allIds.length ? `Selected ${allIds.length} elements.` : "No visible elements to select.");
        return;
      }
      if (modifier && event.key.toLowerCase() === "d" && selectedCount) {
        event.preventDefault();
        duplicateSelectedElement();
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedCount) {
        event.preventDefault();
        removeSelectedElement();
        return;
      }
      if (event.key === "Enter" && selectedElement?.kind === "text") {
        event.preventDefault();
        startInlineTextEditing(selectedElement.id);
        return;
      }
      if (event.key.toLowerCase() === "t" && !modifier) {
        event.preventDefault();
        addTextElement();
        return;
      }
      if (event.key.toLowerCase() === "r" && !modifier) {
        event.preventDefault();
        addShapeElement("rect");
        return;
      }
      if (event.key.toLowerCase() === "o" && !modifier) {
        event.preventDefault();
        addShapeElement("circle");
        return;
      }
      if ((event.key === "]" || event.key === "[") && selectedCount) {
        event.preventDefault();
        moveSelectedLayer(event.key === "]" ? "up" : "down");
        return;
      }
      if (modifier && event.shiftKey && event.key === "ArrowLeft") {
        event.preventDefault();
        alignSelectedElements("left");
        return;
      }
      if (modifier && event.shiftKey && event.key === "ArrowRight") {
        event.preventDefault();
        alignSelectedElements("right");
        return;
      }
      if (modifier && event.shiftKey && event.key === "ArrowUp") {
        event.preventDefault();
        alignSelectedElements("top");
        return;
      }
      if (modifier && event.shiftKey && event.key === "ArrowDown") {
        event.preventDefault();
        alignSelectedElements("bottom");
        return;
      }
      if (event.key.startsWith("Arrow") && selectedCount) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const directionMap: Record<string, [number, number]> = {
          ArrowUp: [0, -step],
          ArrowDown: [0, step],
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
        };
        const direction = directionMap[event.key];
        if (!direction) return;
        pushUndoSnapshot();
        if (event.altKey) {
          resizeSelectedElement(direction[0], direction[1]);
          return;
        }
        nudgeSelectedElement(direction[0], direction[1]);
      }
      if (modifier && event.shiftKey && event.key.toLowerCase() === "h") {
        event.preventDefault();
        distributeSelectedElements("horizontal");
        return;
      }
      if (modifier && event.shiftKey && event.key.toLowerCase() === "v") {
        event.preventDefault();
        distributeSelectedElements("vertical");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    addShapeElement,
    addTextElement,
    activeSideState.elements,
    alignSelectedElements,
    cancelInlineTextEditing,
    contextMenu,
    duplicateSelectedElement,
    distributeSelectedElements,
    inlineTextEditor,
    moveSelectedLayer,
    nudgeSelectedElement,
    pushUndoSnapshot,
    redoDocumentChange,
    removeSelectedElement,
    resizeSelectedElement,
    selectedCount,
    selectedElement,
    startInlineTextEditing,
    undoDocumentChange,
  ]);

  const applyTemplate = useCallback(
    (templateId: BusinessCardTemplateId) => {
      pushUndoSnapshot();
      setDocumentState((previous) => ({
        ...previous,
        templateId,
        activeSide: "front",
        sides: createBusinessCardTemplateSides(templateId, pixelSize.width, pixelSize.height),
      }));
      resetSelection();
      setInlineTextEditor(null);
      setContextMenu(null);
      setStatus(`Applied ${BUSINESS_CARD_TEMPLATE_OPTIONS.find((option) => option.id === templateId)?.label ?? "template"}.`);
      trackEvent("tool_business_card_template_apply", { template: templateId });
    },
    [pixelSize.height, pixelSize.width, pushUndoSnapshot, resetSelection],
  );

  const applyMarketplaceTemplate = useCallback(
    (templateId: BusinessCardMarketplaceTemplateId) => {
      const selectedTemplate = BUSINESS_CARD_MARKETPLACE_TEMPLATES.find((entry) => entry.id === templateId);
      if (!selectedTemplate) return;
      pushUndoSnapshot();
      setDocumentState((previous) => ({
        ...previous,
        templateId: selectedTemplate.baseTemplateId,
        activeSide: "front",
        sides: createBusinessCardMarketplaceSides(selectedTemplate, pixelSize.width, pixelSize.height),
      }));
      resetSelection();
      setInlineTextEditor(null);
      setContextMenu(null);
      setStatus(`Applied marketplace template: ${selectedTemplate.label}.`);
      trackEvent("tool_business_card_marketplace_apply", {
        template: templateId,
        pack: selectedTemplate.packId,
      });
    },
    [pixelSize.height, pixelSize.width, pushUndoSnapshot, resetSelection],
  );

  const saveCurrentAsCustomTemplate = useCallback(() => {
    const snapshot = JSON.parse(JSON.stringify(documentState)) as BusinessCardDocumentState;
    const trimmedName = customTemplateName.trim();
    const fallbackName = `Custom template ${savedTemplates.length + 1}`;
    const name = trimmedName || fallbackName;
    const now = Date.now();
    const template: BusinessCardCustomTemplate = {
      id: `business-card-template-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      createdAt: now,
      updatedAt: now,
      document: snapshot,
    };
    setSavedTemplates((current) => [template, ...current].slice(0, 40));
    setCustomTemplateName("");
    setStatus(`Saved custom template "${name}".`);
    trackEvent("tool_business_card_template_save", { source: "custom" });
  }, [customTemplateName, documentState, savedTemplates.length]);

  const applySavedTemplate = useCallback((templateId: string) => {
    const saved = savedTemplates.find((entry) => entry.id === templateId);
    if (!saved) return;
    pushUndoSnapshot();
    const snapshot = JSON.parse(JSON.stringify(saved.document)) as BusinessCardDocumentState;
    setDocumentState(snapshot);
    resetSelection();
    setInlineTextEditor(null);
    setContextMenu(null);
    setStatus(`Loaded custom template "${saved.name}".`);
    trackEvent("tool_business_card_template_apply", { template: "custom-template" });
  }, [pushUndoSnapshot, resetSelection, savedTemplates]);

  const deleteSavedTemplate = useCallback((templateId: string) => {
    setSavedTemplates((current) => current.filter((entry) => entry.id !== templateId));
    setStatus("Deleted custom template.");
  }, []);

  const importBulkCsvFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const text = (await file.text()).replace(/^\uFEFF/, "");
        if (!text.trim()) {
          setStatus("Imported file is empty.");
          return;
        }
        setBulkCsvText((current) => mergeUploadedText(current, text, bulkImportMode));
        const parsed = parseBusinessCardBulkCsv(text);
        setStatus(
          `Imported ${formatNumericValue(parsed.rows.length)} row(s) from ${file.name}.${parsed.usedHeaderRow ? " Header mapping detected." : ""}`,
        );
        trackEvent("tool_business_card_bulk_import", {
          rows: parsed.rows.length,
          header: parsed.usedHeaderRow,
        });
      } catch {
        setStatus("Could not read CSV/TXT file.");
      }
    },
    [bulkImportMode],
  );

  const applySizePreset = useCallback((presetId: string) => {
    const preset = BUSINESS_CARD_SIZE_PRESETS.find((entry) => entry.id === presetId);
    if (!preset) return;
    pushUndoSnapshot();
    setDocumentState((previous) =>
      resizeBusinessCardDocument(previous, preset.width, preset.height, preset.unit, preset.id),
    );
    setStatus(`Applied ${preset.label}.`);
  }, [pushUndoSnapshot]);

  const exportActivePng = useCallback(async () => {
    setIsExporting(true);
    try {
      const canvas = await renderBusinessCardSideToCanvas(documentState, activeSide, 3);
      downloadDataUrl(`business-card-${activeSide}.png`, canvas.toDataURL("image/png"));
      setStatus(`Downloaded ${activeSide} side PNG.`);
      trackEvent("tool_business_card_export", { format: "png", side: activeSide });
    } catch {
      setStatus("Could not export PNG right now.");
    } finally {
      setIsExporting(false);
    }
  }, [activeSide, documentState]);

  const exportZip = useCallback(async () => {
    setIsExporting(true);
    try {
      const frontCanvas = await renderBusinessCardSideToCanvas(documentState, "front", 3);
      const backCanvas = await renderBusinessCardSideToCanvas(documentState, "back", 3);
      const JSZip = await loadJsZipModule();
      const zip = new JSZip();
      zip.file("business-card-front.png", frontCanvas.toDataURL("image/png").split(",")[1] ?? "", { base64: true });
      zip.file("business-card-back.png", backCanvas.toDataURL("image/png").split(",")[1] ?? "", { base64: true });
      zip.file(
        "business-card-workspace.json",
        JSON.stringify(
          { version: BUSINESS_CARD_DOC_VERSION, exportedAt: new Date().toISOString(), document: documentState },
          null,
          2,
        ),
      );
      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlobFile("business-card-assets.zip", blob);
      setStatus("Downloaded front/back card bundle ZIP.");
      trackEvent("tool_business_card_export", { format: "zip", side: "both" });
    } catch {
      setStatus("Could not create card ZIP right now.");
    } finally {
      setIsExporting(false);
    }
  }, [documentState]);

  const printProof = useCallback(async () => {
    setIsExporting(true);
    try {
      const frontCanvas = await renderBusinessCardSideToCanvas(documentState, "front", 2);
      const backCanvas = await renderBusinessCardSideToCanvas(documentState, "back", 2);
      const opened = openPrintWindow(
        "Business card proof",
        `<main class="card-proof">
  <h1>Business Card Proof</h1>
  <section class="proof-grid">
    <article><h2>Front</h2><img src="${escapeHtml(frontCanvas.toDataURL("image/png"))}" alt="Front side" /></article>
    <article><h2>Back</h2><img src="${escapeHtml(backCanvas.toDataURL("image/png"))}" alt="Back side" /></article>
  </section>
</main>`,
        `
        .card-proof { max-width: 1100px; margin: 0 auto; display: grid; gap: 14px; }
        .proof-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
        .proof-grid article { border: 1px solid #d3dbe5; border-radius: 10px; padding: 10px; }
        .proof-grid img { width: 100%; height: auto; object-fit: contain; }
        `,
      );
      if (!opened) {
        setStatus("Enable popups to open the print proof.");
        return;
      }
      setStatus("Opened print proof. Choose print/save as PDF.");
      trackEvent("tool_business_card_export", { format: "print-proof", side: "both" });
    } catch {
      setStatus("Could not generate print proof right now.");
    } finally {
      setIsExporting(false);
    }
  }, [documentState]);

  const exportBulkZip = useCallback(async () => {
    const rows = bulkParseResult.rows;
    if (!rows.length) {
      setStatus("Upload or paste CSV rows before bulk ZIP export.");
      return;
    }
    setIsExporting(true);
    try {
      const JSZip = await loadJsZipModule();
      const zip = new JSZip();
      const manifestRows: string[][] = [];

      for (const row of rows) {
        const mergedDocument = mergeBusinessCardDocumentWithFields(documentState, row.fields);
        const frontCanvas = await renderBusinessCardSideToCanvas(mergedDocument, "front", 3);
        const backCanvas = await renderBusinessCardSideToCanvas(mergedDocument, "back", 3);
        const baseName = sanitizeBusinessCardFilePart(
          row.displayLabel || row.fields.full_name || row.fields.name || row.fields.company || `row-${row.rowIndex}`,
        );
        const fileStem = `${String(row.rowIndex).padStart(3, "0")}-${baseName}`;
        const frontFile = `${fileStem}-front.png`;
        const backFile = `${fileStem}-back.png`;
        zip.file(frontFile, frontCanvas.toDataURL("image/png").split(",")[1] ?? "", { base64: true });
        zip.file(backFile, backCanvas.toDataURL("image/png").split(",")[1] ?? "", { base64: true });
        manifestRows.push([
          String(row.rowIndex),
          row.displayLabel,
          frontFile,
          backFile,
          ...bulkParseResult.headers.map((header) => row.fields[header] ?? ""),
        ]);
      }

      const escapeCsvCell = (value: string): string =>
        /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
      const manifestHeader = ["row", "label", "front_file", "back_file", ...bulkParseResult.headers];
      const manifestCsv = [manifestHeader, ...manifestRows]
        .map((row) => row.map((value) => escapeCsvCell(value ?? "")).join(","))
        .join("\n");
      zip.file("business-card-bulk-manifest.csv", manifestCsv);
      zip.file(
        "business-card-bulk-workspace.json",
        JSON.stringify(
          {
            version: BUSINESS_CARD_DOC_VERSION,
            exportedAt: new Date().toISOString(),
            headers: bulkParseResult.headers,
            rows: rows.map((row) => ({ rowIndex: row.rowIndex, displayLabel: row.displayLabel, fields: row.fields })),
          },
          null,
          2,
        ),
      );
      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlobFile(`business-card-bulk-${rows.length}.zip`, blob);
      setStatus(`Downloaded bulk ZIP with ${formatNumericValue(rows.length)} personalized card pair(s).`);
      trackEvent("tool_business_card_export", { format: "bulk-zip", rows: rows.length });
    } catch {
      setStatus("Could not generate bulk ZIP right now.");
    } finally {
      setIsExporting(false);
    }
  }, [bulkParseResult.headers, bulkParseResult.rows, documentState]);

  const printLabelSheet = useCallback(async () => {
    const rows = bulkParseResult.rows;
    if (selectedSheetTemplate && sheetFitValidation.errors.length) {
      setStatus(sheetFitValidation.errors[0] ?? "Selected sheet template is not compatible with current card size.");
      return;
    }

    setIsExporting(true);
    try {
      const sourceRows =
        rows.length > 0 ? rows : [{ id: "single", rowIndex: 1, fields: {}, displayLabel: "Current design" } as BusinessCardBulkCsvRow];
      const rendered = await Promise.all(
        sourceRows.map(async (row) => {
          const mergedDocument = mergeBusinessCardDocumentWithFields(documentState, row.fields);
          const canvas = await renderBusinessCardSideToCanvas(mergedDocument, sheetSide, 2);
          return {
            rowIndex: row.rowIndex,
            label: row.displayLabel,
            dataUrl: canvas.toDataURL("image/png"),
          };
        }),
      );
      if (!rendered.length) {
        setStatus("Nothing to print.");
        return;
      }

      if (!selectedSheetTemplate) {
        const cardsHtml = rendered
          .map(
            (entry) => `<article class="card-slot">
  <img src="${escapeHtml(entry.dataUrl)}" alt="${escapeHtml(`Card row ${entry.rowIndex}`)}" />
  <p>${escapeHtml(entry.label)}</p>
</article>`,
          )
          .join("");
        const opened = openPrintWindow(
          "Business card sheet",
          `<main class="sheet-doc"><h1>Business Cards (${sheetSide})</h1><section class="free-grid">${cardsHtml}</section></main>`,
          `
          .sheet-doc { max-width: 1100px; margin: 0 auto; display: grid; gap: 10px; }
          .free-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
          .card-slot { border: 1px solid #d3dbe5; border-radius: 10px; padding: 10px; break-inside: avoid; }
          .card-slot img { width: 100%; height: auto; object-fit: contain; border-radius: 6px; }
          .card-slot p { margin: 6px 0 0; font-size: 12px; text-align: center; }
          `,
        );
        if (!opened) {
          setStatus("Enable popups to open label-sheet print preview.");
          return;
        }
        setStatus("Opened free-grid print sheet.");
        trackEvent("tool_business_card_print_sheet", { template: "free-grid", rows: rendered.length, side: sheetSide });
        return;
      }

      const labelsPerPage = selectedSheetTemplate.columns * selectedSheetTemplate.rows;
      const printItems =
        rows.length === 0 && repeatSingleDesign
          ? Array.from({ length: labelsPerPage }, (_, index) => ({
              rowIndex: index + 1,
              label: "Current design",
              dataUrl: rendered[0].dataUrl,
            }))
          : rendered;
      const pageCount = Math.max(1, Math.ceil(printItems.length / labelsPerPage));
      const pages = Array.from({ length: pageCount }, (_, pageIndex) =>
        printItems.slice(pageIndex * labelsPerPage, (pageIndex + 1) * labelsPerPage),
      );
      const pagesHtml = pages
        .map((pageItems, pageIndex) => {
          const slots = Array.from({ length: labelsPerPage }, (_, slotIndex) => pageItems[slotIndex] ?? null);
          const labelsHtml = slots
            .map((entry) => {
              if (!entry) return '<article class="sheet-label empty"></article>';
              return `<article class="sheet-label">
  <img src="${escapeHtml(entry.dataUrl)}" alt="${escapeHtml(`Business card ${entry.rowIndex}`)}" />
  <p>${escapeHtml(entry.label)}</p>
</article>`;
            })
            .join("");
          return `<section class="sheet-page${pageIndex < pages.length - 1 ? " break" : ""}">
  <div class="sheet-grid">${labelsHtml}</div>
</section>`;
        })
        .join("");
      const [top, right, bottom, left] = selectedSheetTemplate.pagePaddingMm;
      const opened = openPrintWindow(
        "Business card label sheet",
        `<main class="sheet-doc">${pagesHtml}</main>`,
        `
        @page { size: ${selectedSheetTemplate.pageSizeCss}; margin: 0; }
        body { margin: 0; padding: 0; background: #ffffff; }
        .sheet-page {
          box-sizing: border-box;
          width: 100%;
          min-height: 100%;
          padding: ${top}mm ${right}mm ${bottom}mm ${left}mm;
        }
        .sheet-page.break { page-break-after: always; }
        .sheet-grid {
          display: grid;
          grid-template-columns: repeat(${selectedSheetTemplate.columns}, ${selectedSheetTemplate.labelWidthMm}mm);
          grid-auto-rows: ${selectedSheetTemplate.labelHeightMm}mm;
          column-gap: ${selectedSheetTemplate.columnGapMm}mm;
          row-gap: ${selectedSheetTemplate.rowGapMm}mm;
        }
        .sheet-label {
          box-sizing: border-box;
          padding: 0.8mm;
          display: grid;
          grid-template-rows: 1fr auto;
          align-items: center;
          overflow: hidden;
          border: 0;
        }
        .sheet-label.empty { visibility: hidden; }
        .sheet-label img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .sheet-label p {
          margin: 0;
          font-size: ${selectedSheetTemplate.id === "herma-4279" ? "7px" : "9px"};
          line-height: 1.1;
          text-align: center;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        `,
      );
      if (!opened) {
        setStatus("Enable popups to open label-sheet print preview.");
        return;
      }
      setStatus(
        `Opened ${selectedSheetTemplate.vendor} ${selectedSheetTemplate.label} sheet (${labelsPerPage} labels/page).`,
      );
      trackEvent("tool_business_card_print_sheet", {
        template: selectedSheetTemplate.id,
        rows: printItems.length,
        side: sheetSide,
      });
    } catch {
      setStatus("Could not prepare label-sheet print view.");
    } finally {
      setIsExporting(false);
    }
  }, [
    bulkParseResult.rows,
    documentState,
    repeatSingleDesign,
    selectedSheetTemplate,
    sheetFitValidation.errors,
    sheetSide,
  ]);

  const resetDocument = useCallback(() => {
    pushUndoSnapshot();
    setDocumentState(createDefaultBusinessCardDocument());
    resetSelection();
    setInlineTextEditor(null);
    setContextMenu(null);
    setPreviewRowId("none");
    setStatus("Reset workspace to default business card template.");
  }, [pushUndoSnapshot, resetSelection]);

  return (
    <section className="tool-surface business-card-studio-surface">
      <ToolHeading
        icon={CreditCard}
        title="Business cards designer"
        subtitle="Studio workspace with drag-resize layers, inline text editing, keyboard shortcuts, context actions, and merge previews."
      />

      {toolSession.isReady ? (
        <ToolSessionControls
          sessionId={toolSession.sessionId}
          sessionLabel={toolSession.sessionLabel}
          sessions={toolSession.sessions}
          description="Each session stores a separate card project in local browser storage."
          onSelectSession={toolSession.selectSession}
          onCreateSession={toolSession.createSession}
          onRenameSession={toolSession.renameSession}
        />
      ) : null}

      <div className="mini-panel business-card-shortcuts-panel">
        <div className="panel-head">
          <h3>Studio controls</h3>
          <span className="supporting-text">
            Shortcuts: `T` text, `R` rectangle, `O` circle, `Cmd/Ctrl+Z/Y` undo/redo, `Cmd/Ctrl+Shift+arrows` align, `Cmd/Ctrl+Shift+H/V` distribute.
          </span>
        </div>
        <div className="button-row">
          <button className="chip-button" type="button" aria-pressed={activeStudioPane === "design"} onClick={() => setActiveStudioPane("design")}>
            Design studio
          </button>
          <button className="chip-button" type="button" aria-pressed={activeStudioPane === "templates"} onClick={() => setActiveStudioPane("templates")}>
            Templates
          </button>
          <button className="chip-button" type="button" aria-pressed={activeStudioPane === "bulk"} onClick={() => setActiveStudioPane("bulk")}>
            Bulk and print
          </button>
        </div>
        <p className="supporting-text">
          Right-click any layer for quick actions. Double-click or double-tap text layers to edit inline. Hold Shift/Ctrl/Cmd to multi-select.
        </p>
      </div>

      <div className="business-card-studio-layout">
        <div className="business-card-studio-controls">

      {activeStudioPane === "design" ? (
      <>
      <div className="field-grid">
        <label className="field">
          <span>Size preset</span>
          <select value={activePreset?.id ?? "custom"} onChange={(event) => applySizePreset(event.target.value)}>
            <option value="custom">Custom size</option>
            {BUSINESS_CARD_SIZE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Unit</span>
          <select
            value={documentState.unit}
            onChange={(event) => {
              const nextUnit = event.target.value as BusinessCardUnit;
              setDocumentState((previous) => {
                const convertedWidth = convertBusinessCardUnitValue(previous.width, previous.unit, nextUnit);
                const convertedHeight = convertBusinessCardUnitValue(previous.height, previous.unit, nextUnit);
                return resizeBusinessCardDocument(previous, convertedWidth, convertedHeight, nextUnit, "custom");
              });
            }}
          >
            <option value="mm">Millimeters (mm)</option>
            <option value="in">Inches (in)</option>
          </select>
        </label>
        <label className="field">
          <span>Width ({documentState.unit})</span>
          <input
            type="number"
            min={20}
            max={500}
            step={documentState.unit === "in" ? 0.01 : 0.1}
            value={documentState.width}
            onChange={(event) => {
              const nextWidth = clampBusinessCardNumber(Number(event.target.value), 20, 500);
              setDocumentState((previous) =>
                resizeBusinessCardDocument(previous, nextWidth, previous.height, previous.unit, "custom"),
              );
            }}
          />
        </label>
        <label className="field">
          <span>Height ({documentState.unit})</span>
          <input
            type="number"
            min={20}
            max={500}
            step={documentState.unit === "in" ? 0.01 : 0.1}
            value={documentState.height}
            onChange={(event) => {
              const nextHeight = clampBusinessCardNumber(Number(event.target.value), 20, 500);
              setDocumentState((previous) =>
                resizeBusinessCardDocument(previous, previous.width, nextHeight, previous.unit, "custom"),
              );
            }}
          />
        </label>
        <label className="field">
          <span>Zoom ({stageScale.toFixed(2)}x)</span>
          <input
            type="range"
            min={0.8}
            max={4}
            step={0.05}
            value={documentState.zoom}
            onChange={(event) =>
              setDocumentState((previous) => ({
                ...previous,
                zoom: clampBusinessCardNumber(Number(event.target.value), 0.8, 4),
              }))
            }
          />
        </label>
      </div>
      </>
      ) : null}

      {activeStudioPane === "templates" ? (
      <>
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Template starters</h3>
          <span className="supporting-text">Load a starting layout, then customize everything.</span>
        </div>
        <div className="button-row">
          {BUSINESS_CARD_TEMPLATE_OPTIONS.map((option) => (
            <button
              key={option.id}
              className="chip-button"
              type="button"
              onClick={() => applyTemplate(option.id)}
              aria-pressed={documentState.templateId === option.id}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="supporting-text">
          {BUSINESS_CARD_TEMPLATE_OPTIONS.find((option) => option.id === documentState.templateId)?.hint ?? ""}
        </p>
      </div>

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Template marketplace</h3>
          <span className="supporting-text">Industry packs with merge-field-ready starter layouts.</span>
        </div>
        <label className="field">
          <span>Industry pack</span>
          <select
            value={activePackId}
            onChange={(event) => setActivePackId(event.target.value as BusinessCardIndustryPackId)}
          >
            {BUSINESS_CARD_INDUSTRY_PACKS.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.label}
              </option>
            ))}
          </select>
          <small className="supporting-text">
            {BUSINESS_CARD_INDUSTRY_PACKS.find((pack) => pack.id === activePackId)?.hint ?? ""}
          </small>
        </label>
        <div className="button-row">
          {marketplaceTemplates.map((template) => (
            <button key={template.id} className="chip-button" type="button" onClick={() => applyMarketplaceTemplate(template.id)}>
              {template.label}
            </button>
          ))}
        </div>
        {marketplaceTemplates.length ? (
          <ul className="plain-list">
            {marketplaceTemplates.slice(0, 6).map((template) => (
              <li key={`marketplace-note-${template.id}`}>
                <small className="supporting-text">
                  <strong>{template.label}:</strong> {template.hint}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="supporting-text">No templates in this pack yet.</p>
        )}
      </div>

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Saved custom templates</h3>
          <span className="supporting-text">Save reusable card systems into local storage.</span>
        </div>
        <div className="field-grid">
          <label className="field">
            <span>Template name</span>
            <input
              type="text"
              value={customTemplateName}
              onChange={(event) => setCustomTemplateName(event.target.value)}
              placeholder="e.g. Uganda retail card v2"
            />
          </label>
        </div>
        <div className="button-row">
          <button className="action-button secondary" type="button" onClick={saveCurrentAsCustomTemplate}>
            Save current as template
          </button>
        </div>
        {savedTemplates.length ? (
          <ul className="plain-list">
            {savedTemplates.map((template) => (
              <li key={template.id}>
                <div className="history-line">
                  <strong>{template.name}</strong>
                  <span className="supporting-text">{new Date(template.updatedAt).toLocaleString("en-US")}</span>
                </div>
                <div className="button-row">
                  <button className="action-button secondary" type="button" onClick={() => applySavedTemplate(template.id)}>
                    Apply
                  </button>
                  <button className="action-button secondary" type="button" onClick={() => deleteSavedTemplate(template.id)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="supporting-text">No saved custom templates yet.</p>
        )}
      </div>
      </>
      ) : null}

      {activeStudioPane === "design" ? (
      <>
      <div className="field-grid">
        <label className="field">
          <span>Active side</span>
          <select
            value={documentState.activeSide}
            onChange={(event) =>
              setDocumentState((previous) => ({
                ...previous,
                activeSide: event.target.value as BusinessCardSideId,
              }))
            }
          >
            <option value="front">Front side</option>
            <option value="back">Back side</option>
          </select>
        </label>
        <label className="field">
          <span>Side background</span>
          <input type="color" value={activeSideState.background} onChange={(event) => setBackgroundColor(event.target.value)} />
        </label>
        <label className="field">
          <span>Grid size ({Math.round(documentState.gridSize)}px)</span>
          <input
            type="range"
            min={4}
            max={32}
            step={1}
            value={documentState.gridSize}
            onChange={(event) =>
              setDocumentState((previous) => ({
                ...previous,
                gridSize: clampBusinessCardNumber(Number(event.target.value), 4, 32),
              }))
            }
          />
        </label>
        <label className="field">
          <span>Bleed guide (mm)</span>
          <input
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={documentState.bleedMm}
            onChange={(event) =>
              setDocumentState((previous) => ({
                ...previous,
                bleedMm: clampBusinessCardNumber(Number(event.target.value), 0, 10),
              }))
            }
          />
        </label>
        <label className="field">
          <span>Safe zone (mm)</span>
          <input
            type="number"
            min={0}
            max={14}
            step={0.5}
            value={documentState.safeMm}
            onChange={(event) =>
              setDocumentState((previous) => ({
                ...previous,
                safeMm: clampBusinessCardNumber(Number(event.target.value), 0, 14),
              }))
            }
          />
        </label>
      </div>

      <div className="button-row">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={documentState.snapToGrid}
            onChange={(event) =>
              setDocumentState((previous) => ({
                ...previous,
                snapToGrid: event.target.checked,
              }))
            }
          />
          Snap to grid
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={documentState.showGrid}
            onChange={(event) =>
              setDocumentState((previous) => ({
                ...previous,
                showGrid: event.target.checked,
              }))
            }
          />
          Show grid
        </label>
      </div>

      <div className="button-row">
        <button className="action-button secondary" type="button" onClick={addTextElement}>
          <Plus size={15} />
          Add text
        </button>
        <button className="action-button secondary" type="button" onClick={() => addShapeElement("rect")}>
          <Plus size={15} />
          Add rectangle
        </button>
        <button className="action-button secondary" type="button" onClick={() => addShapeElement("circle")}>
          <Plus size={15} />
          Add circle
        </button>
        <button className="action-button secondary" type="button" onClick={() => imageUploadRef.current?.click()}>
          <Plus size={15} />
          Add image/logo
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={duplicateSelectedElement}
          disabled={!normalizedSelectedElementIds.length}
        >
          <Copy size={15} />
          Duplicate
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={removeSelectedElement}
          disabled={!normalizedSelectedElementIds.length}
        >
          <Trash2 size={15} />
          Delete
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => moveSelectedLayer("up")}
          disabled={!normalizedSelectedElementIds.length}
        >
          Move forward
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => moveSelectedLayer("down")}
          disabled={!normalizedSelectedElementIds.length}
        >
          Move backward
        </button>
      </div>

      <div className="mini-panel business-card-command-panel">
        <div className="panel-head">
          <h3>Selection tools</h3>
          <span className="supporting-text">
            {normalizedSelectedElementIds.length
              ? `${normalizedSelectedElementIds.length} selected on ${activeSide}.`
              : "Select one or more elements to align, distribute, and edit as a group."}
          </span>
        </div>
        <div className="button-row business-card-command-row">
          <button className="action-button secondary" type="button" onClick={undoDocumentChange} disabled={!canUndo}>
            Undo
          </button>
          <button className="action-button secondary" type="button" onClick={redoDocumentChange} disabled={!canRedo}>
            Redo
          </button>
          <button className="action-button secondary" type="button" onClick={resetSelection} disabled={!normalizedSelectedElementIds.length}>
            Clear selection
          </button>
        </div>
        <div className="button-row business-card-command-row">
          <button className="chip-button" type="button" onClick={() => alignSelectedElements("left")} disabled={!hasMultiSelection}>
            Align left
          </button>
          <button className="chip-button" type="button" onClick={() => alignSelectedElements("center")} disabled={!hasMultiSelection}>
            Align center
          </button>
          <button className="chip-button" type="button" onClick={() => alignSelectedElements("right")} disabled={!hasMultiSelection}>
            Align right
          </button>
        </div>
        <div className="button-row business-card-command-row">
          <button className="chip-button" type="button" onClick={() => alignSelectedElements("top")} disabled={!hasMultiSelection}>
            Align top
          </button>
          <button className="chip-button" type="button" onClick={() => alignSelectedElements("middle")} disabled={!hasMultiSelection}>
            Align middle
          </button>
          <button className="chip-button" type="button" onClick={() => alignSelectedElements("bottom")} disabled={!hasMultiSelection}>
            Align bottom
          </button>
        </div>
        <div className="button-row business-card-command-row">
          <button
            className="chip-button"
            type="button"
            onClick={() => distributeSelectedElements("horizontal")}
            disabled={normalizedSelectedElementIds.length < 3}
          >
            Distribute H
          </button>
          <button
            className="chip-button"
            type="button"
            onClick={() => distributeSelectedElements("vertical")}
            disabled={normalizedSelectedElementIds.length < 3}
          >
            Distribute V
          </button>
        </div>
      </div>

      <input
        ref={imageUploadRef}
        type="file"
        hidden
        accept="image/*"
        onChange={async (event) => {
          await importImageFile(event.target.files?.[0] ?? null);
          event.target.value = "";
        }}
      />
      </>
      ) : null}

      {activeStudioPane === "bulk" ? (
      <>
      <div className="mini-panel">
        <div className="panel-head">
          <h3>Bulk generation</h3>
          <span className="supporting-text">Upload CSV rows, merge fields into text layers, and export bulk ZIP cards.</span>
        </div>
        <div className="field-grid">
          <label className="field">
            <span>CSV/TXT upload</span>
            <input
              type="file"
              accept=".csv,.txt,.tsv"
              onChange={(event) => {
                void importBulkCsvFile(event.target.files?.[0] ?? null);
                event.target.value = "";
              }}
            />
          </label>
          <label className="field">
            <span>Import mode</span>
            <select
              value={bulkImportMode}
              onChange={(event) => setBulkImportMode(event.target.value as TextUploadMergeMode)}
            >
              <option value="replace">Replace current rows</option>
              <option value="append">Append imported rows</option>
            </select>
          </label>
          <label className="field">
            <span>Canvas merge preview</span>
            <select value={previewRowId} onChange={(event) => setPreviewRowId(event.target.value)}>
              <option value="none">Show raw template tokens</option>
              {bulkParseResult.rows.slice(0, 120).map((row) => (
                <option key={`preview-row-${row.id}`} value={row.id}>
                  Row {row.rowIndex}: {row.displayLabel}
                </option>
              ))}
            </select>
            <small className="supporting-text">
              {previewRow ? `Previewing row ${previewRow.rowIndex}: ${previewRow.displayLabel}` : "Select a row to preview merged text directly on canvas."}
            </small>
          </label>
        </div>
        <label className="field">
          <span>Bulk rows (max {BUSINESS_CARD_BULK_MAX_ROWS})</span>
          <textarea
            rows={6}
            value={bulkCsvText}
            onChange={(event) => setBulkCsvText(event.target.value)}
            placeholder="Use headers like full_name, job_title, company, phone, email..."
          />
        </label>
        <p className="supporting-text">
          Merge fields in text layers use <code>{"{{field_name}}"}</code>. Example: <code>{"{{full_name}}"}</code>,{" "}
          <code>{"{{job_title}}"}</code>, <code>{"{{company}}"}</code>.
        </p>
        {mergeFieldTokens.length ? (
          <p className="supporting-text">Detected merge tokens in design: {mergeFieldTokens.join(", ")}</p>
        ) : (
          <p className="supporting-text">No merge tokens detected yet. Add tokens in text boxes to personalize bulk exports.</p>
        )}
        {missingMergeHeaders.length ? (
          <p className="status-badge warn">
            Missing CSV headers for tokens: {missingMergeHeaders.join(", ")}. Missing values will export as blank text.
          </p>
        ) : null}
      </div>

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Print vendor presets</h3>
          <span className="supporting-text">Avery/Herma sheet templates with bleed-safe validation.</span>
        </div>
        <div className="field-grid">
          <label className="field">
            <span>Sheet template</span>
            <select
              value={sheetTemplateId}
              onChange={(event) => setSheetTemplateId(event.target.value as BusinessCardLabelSheetTemplateId)}
            >
              <option value="free-grid">Free grid (auto)</option>
              {BUSINESS_CARD_PRINT_SHEET_TEMPLATES.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.vendor} {template.label}
                </option>
              ))}
            </select>
            <small className="supporting-text">
              {selectedSheetTemplate?.hint ?? "Flexible print sheet with automatic grid sizing."}
            </small>
          </label>
          <label className="field">
            <span>Side for sheet</span>
            <select value={sheetSide} onChange={(event) => setSheetSide(event.target.value as BusinessCardSideId)}>
              <option value="front">Front side</option>
              <option value="back">Back side</option>
            </select>
          </label>
        </div>
        <div className="button-row">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={repeatSingleDesign}
              onChange={(event) => setRepeatSingleDesign(event.target.checked)}
            />
            Repeat single design across page when no CSV rows
          </label>
        </div>
        {sheetFitValidation.errors.length ? (
          <p className="error-text">{sheetFitValidation.errors[0]}</p>
        ) : null}
        {sheetFitValidation.warnings.length ? (
          <p className="status-badge warn">{sheetFitValidation.warnings[0]}</p>
        ) : null}
      </div>

      </>
      ) : null}

      </div>
      <div className="business-card-studio-workspace">

      <div className="mini-panel business-card-canvas-panel">
        <div className="panel-head">
          <h3>Canvas</h3>
          <span className="supporting-text">
            Drag elements directly on canvas. Drop an image file on canvas to insert quickly.
          </span>
        </div>
        <div
          ref={stageRef}
          className={`business-card-stage ${isFileHovering ? "is-hovering-file" : ""}`}
          role="presentation"
          onPointerDown={() => {
            resetSelection();
            setContextMenu(null);
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            setContextMenu(null);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            if (!isFileHovering) setIsFileHovering(true);
          }}
          onDragLeave={() => setIsFileHovering(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsFileHovering(false);
            const point = resolveStagePoint(event.clientX, event.clientY);
            void importImageFile(event.dataTransfer.files?.[0] ?? null, point ?? undefined);
          }}
          style={{
            width: `${stageWidth}px`,
            maxWidth: "100%",
            height: `${stageHeight}px`,
            backgroundColor: activeSideState.background,
            backgroundImage: documentState.showGrid
              ? "linear-gradient(to right, rgba(15, 23, 42, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.06) 1px, transparent 1px)"
              : "none",
            backgroundSize: `${Math.max(6, documentState.gridSize * stageScale)}px ${Math.max(6, documentState.gridSize * stageScale)}px`,
          }}
        >
          {bleedInsetPx > 0 && bleedInsetPx * 2 < pixelSize.width && bleedInsetPx * 2 < pixelSize.height ? (
            <div
              style={{
                position: "absolute",
                inset: `${Math.round(bleedInsetPx * stageScale)}px`,
                border: "1px dashed rgba(239, 68, 68, 0.7)",
                pointerEvents: "none",
              }}
            />
          ) : null}
          {safeInsetPx > 0 && safeInsetPx * 2 < pixelSize.width && safeInsetPx * 2 < pixelSize.height ? (
            <div
              style={{
                position: "absolute",
                inset: `${Math.round(safeInsetPx * stageScale)}px`,
                border: "1px dashed rgba(22, 163, 74, 0.8)",
                pointerEvents: "none",
              }}
            />
          ) : null}
          {activeSideState.elements.map((element) => {
            const isSelected = normalizedSelectedElementIds.includes(element.id);
            const isEditingInlineText =
              inlineTextEditor?.elementId === element.id && inlineTextEditor.side === activeSide && element.kind === "text";
            const renderedText = previewTextByElementId.get(element.id) ?? (element.kind === "text" ? element.text : "");
            const elementStyle: CSSProperties = {
              position: "absolute",
              left: `${Math.round(element.x * stageScale)}px`,
              top: `${Math.round(element.y * stageScale)}px`,
              width: `${Math.round(element.width * stageScale)}px`,
              height: `${Math.round(element.height * stageScale)}px`,
              transform: `rotate(${element.rotation}deg)`,
              transformOrigin: "center",
              opacity: clampBusinessCardNumber(element.opacity, 0, 1),
              cursor: element.locked ? "not-allowed" : "grab",
              display: element.hidden ? "none" : "block",
              overflow: "hidden",
            };

            return (
              <div
                key={element.id}
                className={`business-card-stage-element ${isSelected ? "is-selected" : ""} ${element.locked ? "is-locked" : ""}`}
                style={elementStyle}
                onContextMenu={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!normalizedSelectedElementIds.includes(element.id)) {
                    selectSingleElement(element.id);
                  }
                  setContextMenu({ side: activeSide, elementId: element.id, x: event.clientX, y: event.clientY });
                }}
                onPointerDown={(event) => {
                  if (isEditingInlineText) return;
                  beginElementDrag(event, element);
                }}
              >
                {element.kind === "text" ? (
                  isEditingInlineText ? (
                    <textarea
                      className="business-card-inline-text-editor"
                      value={inlineTextEditor.value}
                      autoFocus
                      rows={3}
                      onChange={(event) =>
                        setInlineTextEditor((current) =>
                          current ? { ...current, value: event.target.value.slice(0, 1200) } : current,
                        )
                      }
                      onClick={(event) => event.stopPropagation()}
                      onBlur={commitInlineTextEditing}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.preventDefault();
                          cancelInlineTextEditing();
                          return;
                        }
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          commitInlineTextEditing();
                        }
                      }}
                    />
                  ) : (
                    <div
                      className="business-card-text-node"
                      onDoubleClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        startInlineTextEditing(element.id);
                      }}
                      onPointerDown={(event) => {
                        if (event.pointerType !== "touch") return;
                        const now = Date.now();
                        const previousTap = lastTouchTapRef.current;
                        if (previousTap && previousTap.elementId === element.id && now - previousTap.timestamp <= 320) {
                          event.preventDefault();
                          event.stopPropagation();
                          startInlineTextEditing(element.id);
                          lastTouchTapRef.current = null;
                          return;
                        }
                        lastTouchTapRef.current = { elementId: element.id, timestamp: now };
                      }}
                      style={{
                        width: "100%",
                        height: "100%",
                        color: element.color,
                        fontSize: `${Math.max(8, Math.round(element.fontSize * stageScale))}px`,
                        fontFamily: element.fontFamily,
                        fontWeight: element.fontWeight,
                        textAlign: element.align,
                        lineHeight: element.lineHeight,
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                        userSelect: "none",
                      }}
                    >
                      {renderedText}
                    </div>
                  )
                ) : null}
                {element.kind === "shape" ? (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      borderRadius:
                        element.shapeKind === "circle"
                          ? "9999px"
                          : `${Math.round(clampBusinessCardNumber(element.cornerRadius * stageScale, 0, 120))}px`,
                      background: element.fillColor,
                      border:
                        element.strokeWidth > 0
                          ? `${Math.max(1, Math.round(element.strokeWidth * stageScale))}px solid ${element.strokeColor}`
                          : "none",
                    }}
                  />
                ) : null}
                {element.kind === "image" ? (
                  <NextImage
                    src={element.srcDataUrl}
                    alt="Business card asset"
                    fill
                    unoptimized
                    sizes={`${Math.max(1, Math.round(element.width * stageScale))}px`}
                    draggable={false}
                    style={{
                      objectFit: element.fit,
                      borderRadius: `${Math.round(clampBusinessCardNumber(element.cornerRadius * stageScale, 0, 120))}px`,
                      userSelect: "none",
                      pointerEvents: "none",
                    }}
                  />
                ) : null}
                {isSelected && !element.locked ? (
                  <button
                    className="business-card-resize-handle"
                    type="button"
                    aria-label="Resize element"
                    onPointerDown={(event) => beginElementResize(event, element)}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
        {contextMenu && contextMenuElement ? (
          <div
            className="business-card-context-menu"
            style={{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }}
            onClick={(event) => event.stopPropagation()}
          >
            {contextMenuElement.kind === "text" ? (
              <button className="business-card-context-menu-item" type="button" onClick={() => runContextMenuAction("edit-text")}>
                Edit text
              </button>
            ) : null}
            <button className="business-card-context-menu-item" type="button" onClick={() => runContextMenuAction("duplicate")}>
              Duplicate
            </button>
            <button className="business-card-context-menu-item" type="button" onClick={() => runContextMenuAction("forward")}>
              Bring forward
            </button>
            <button className="business-card-context-menu-item" type="button" onClick={() => runContextMenuAction("backward")}>
              Send backward
            </button>
            <button className="business-card-context-menu-item" type="button" onClick={() => runContextMenuAction("toggle-lock")}>
              {contextMenuElement.locked ? "Unlock" : "Lock"}
            </button>
            <button className="business-card-context-menu-item" type="button" onClick={() => runContextMenuAction("toggle-hidden")}>
              {contextMenuElement.hidden ? "Show" : "Hide"}
            </button>
            <button className="business-card-context-menu-item danger" type="button" onClick={() => runContextMenuAction("delete")}>
              Delete
            </button>
          </div>
        ) : null}
      </div>

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Layers ({activeSideState.elements.length})</h3>
          <span className="supporting-text">Topmost layer appears first in this list.</span>
        </div>
        {activeSideState.elements.length ? (
          <ul className="plain-list business-card-layer-list">
            {[...activeSideState.elements]
              .reverse()
              .map((element) => (
                <li key={`layer-${element.id}`}>
                  <button
                    className={`chip-button business-card-layer-chip ${normalizedSelectedElementIds.includes(element.id) ? "is-active" : ""}`}
                    type="button"
                    onClick={(event) => {
                      if (event.shiftKey || event.ctrlKey || event.metaKey) {
                        toggleElementSelection(element.id);
                        return;
                      }
                      selectSingleElement(element.id);
                    }}
                    aria-pressed={normalizedSelectedElementIds.includes(element.id)}
                  >
                    {element.kind.toUpperCase()} {element.locked ? "(Locked)" : ""} {element.hidden ? "(Hidden)" : ""}
                  </button>
                </li>
              ))}
          </ul>
        ) : (
          <p className="supporting-text">No elements yet. Add text, shapes, or image/logo assets.</p>
        )}
      </div>

      {selectedElement ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>Selected element</h3>
            <span className="supporting-text">{selectedElement.kind.toUpperCase()} properties</span>
          </div>
          <div className="field-grid">
            <label className="field">
              <span>X</span>
              <input
                type="number"
                min={0}
                max={pixelSize.width}
                value={Math.round(selectedElement.x)}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    x: clampBusinessCardNumber(Number(event.target.value), 0, Math.max(0, pixelSize.width - element.width)),
                  }))
                }
              />
            </label>
            <label className="field">
              <span>Y</span>
              <input
                type="number"
                min={0}
                max={pixelSize.height}
                value={Math.round(selectedElement.y)}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    y: clampBusinessCardNumber(Number(event.target.value), 0, Math.max(0, pixelSize.height - element.height)),
                  }))
                }
              />
            </label>
            <label className="field">
              <span>Width</span>
              <input
                type="number"
                min={16}
                max={pixelSize.width}
                value={Math.round(selectedElement.width)}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    width: clampBusinessCardNumber(Number(event.target.value), 16, pixelSize.width - element.x),
                  }))
                }
              />
            </label>
            <label className="field">
              <span>Height</span>
              <input
                type="number"
                min={16}
                max={pixelSize.height}
                value={Math.round(selectedElement.height)}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    height: clampBusinessCardNumber(Number(event.target.value), 16, pixelSize.height - element.y),
                  }))
                }
              />
            </label>
            <label className="field">
              <span>Rotation (deg)</span>
              <input
                type="number"
                min={-180}
                max={180}
                value={Math.round(selectedElement.rotation)}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    rotation: clampBusinessCardNumber(Number(event.target.value), -180, 180),
                  }))
                }
              />
            </label>
            <label className="field">
              <span>Opacity</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.01}
                value={selectedElement.opacity}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    opacity: clampBusinessCardNumber(Number(event.target.value), 0.1, 1),
                  }))
                }
              />
            </label>
          </div>
          <div className="button-row">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={selectedElement.locked}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    locked: event.target.checked,
                  }))
                }
              />
              Lock element
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={selectedElement.hidden}
                onChange={(event) =>
                  updateElementById(activeSide, selectedElement.id, (element) => ({
                    ...element,
                    hidden: event.target.checked,
                  }))
                }
              />
              Hide element
            </label>
          </div>

          {selectedElement.kind === "text" ? (
            <div className="field-grid">
              <label className="field">
                <span>Text content</span>
                <textarea
                  rows={4}
                  value={selectedElement.text}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "text" ? { ...element, text: event.target.value } : element,
                    )
                  }
                />
                {bulkParseResult.headers.length ? (
                  <div className="chip-list">
                    {bulkParseResult.headers.slice(0, 10).map((header) => (
                      <button
                        key={`insert-token-${header}`}
                        className="chip-button"
                        type="button"
                        onClick={() =>
                          updateElementById(activeSide, selectedElement.id, (element) =>
                            element.kind === "text"
                              ? {
                                  ...element,
                                  text: `${element.text}${element.text.trim().length ? " " : ""}{{${header}}}`,
                                }
                              : element,
                          )
                        }
                      >
                        {`+ {{${header}}}`}
                      </button>
                    ))}
                  </div>
                ) : null}
              </label>
              <label className="field">
                <span>Text color</span>
                <input
                  type="color"
                  value={selectedElement.color}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "text" ? { ...element, color: event.target.value } : element,
                    )
                  }
                />
              </label>
              <label className="field">
                <span>Font size</span>
                <input
                  type="number"
                  min={8}
                  max={220}
                  value={Math.round(selectedElement.fontSize)}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "text"
                        ? { ...element, fontSize: clampBusinessCardNumber(Number(event.target.value), 8, 220) }
                        : element,
                    )
                  }
                />
              </label>
              <label className="field">
                <span>Font family</span>
                <select
                  value={selectedElement.fontFamily}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "text" ? { ...element, fontFamily: event.target.value } : element,
                    )
                  }
                >
                  <option value="Geist, Segoe UI, Arial, sans-serif">Modern sans</option>
                  <option value="Avenir Next, Segoe UI, Arial, sans-serif">Avenir-style sans</option>
                  <option value="Georgia, Times New Roman, serif">Editorial serif</option>
                  <option value="Courier New, monospace">Monospace</option>
                </select>
              </label>
              <label className="field">
                <span>Weight</span>
                <select
                  value={selectedElement.fontWeight}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "text"
                        ? {
                            ...element,
                            fontWeight: event.target.value as BusinessCardTextElement["fontWeight"],
                          }
                        : element,
                    )
                  }
                >
                  <option value="400">400</option>
                  <option value="500">500</option>
                  <option value="600">600</option>
                  <option value="700">700</option>
                  <option value="800">800</option>
                </select>
              </label>
              <label className="field">
                <span>Alignment</span>
                <select
                  value={selectedElement.align}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "text"
                        ? { ...element, align: event.target.value as BusinessCardTextElement["align"] }
                        : element,
                    )
                  }
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </div>
          ) : null}

          {selectedElement.kind === "shape" ? (
            <div className="field-grid">
              <label className="field">
                <span>Shape type</span>
                <select
                  value={selectedElement.shapeKind}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "shape"
                        ? { ...element, shapeKind: event.target.value as BusinessCardShapeKind }
                        : element,
                    )
                  }
                >
                  <option value="rect">Rectangle</option>
                  <option value="circle">Circle</option>
                </select>
              </label>
              <label className="field">
                <span>Fill color</span>
                <input
                  type="color"
                  value={selectedElement.fillColor}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "shape" ? { ...element, fillColor: event.target.value } : element,
                    )
                  }
                />
              </label>
              <label className="field">
                <span>Stroke color</span>
                <input
                  type="color"
                  value={selectedElement.strokeColor}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "shape" ? { ...element, strokeColor: event.target.value } : element,
                    )
                  }
                />
              </label>
              <label className="field">
                <span>Stroke width</span>
                <input
                  type="number"
                  min={0}
                  max={24}
                  step={0.5}
                  value={selectedElement.strokeWidth}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "shape"
                        ? {
                            ...element,
                            strokeWidth: clampBusinessCardNumber(Number(event.target.value), 0, 24),
                          }
                        : element,
                    )
                  }
                />
              </label>
              <label className="field">
                <span>Corner radius</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={selectedElement.cornerRadius}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "shape"
                        ? {
                            ...element,
                            cornerRadius: clampBusinessCardNumber(Number(event.target.value), 0, 120),
                          }
                        : element,
                    )
                  }
                />
              </label>
            </div>
          ) : null}

          {selectedElement.kind === "image" ? (
            <div className="field-grid">
              <label className="field">
                <span>Image fit</span>
                <select
                  value={selectedElement.fit}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "image"
                        ? { ...element, fit: event.target.value as BusinessCardImageFit }
                        : element,
                    )
                  }
                >
                  <option value="contain">Contain</option>
                  <option value="cover">Cover</option>
                </select>
              </label>
              <label className="field">
                <span>Corner radius</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={selectedElement.cornerRadius}
                  onChange={(event) =>
                    updateElementById(activeSide, selectedElement.id, (element) =>
                      element.kind === "image"
                        ? {
                            ...element,
                            cornerRadius: clampBusinessCardNumber(Number(event.target.value), 0, 120),
                          }
                        : element,
                    )
                  }
                />
              </label>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="button-row">
        <button className="action-button" type="button" onClick={() => void exportActivePng()} disabled={isExporting}>
          <Download size={15} />
          Export active PNG
        </button>
        <button className="action-button secondary" type="button" onClick={() => void exportZip()} disabled={isExporting}>
          <Download size={15} />
          Export front/back ZIP
        </button>
        <button className="action-button secondary" type="button" onClick={() => void printProof()} disabled={isExporting}>
          <Printer size={15} />
          Print proof (front/back)
        </button>
        <button className="action-button secondary" type="button" onClick={() => void printLabelSheet()} disabled={isExporting}>
          <Printer size={15} />
          Print label sheet
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => void exportBulkZip()}
          disabled={isExporting || bulkParseResult.rows.length === 0}
        >
          <Download size={15} />
          Bulk ZIP export
        </button>
        <button className="action-button secondary" type="button" onClick={resetDocument} disabled={isExporting}>
          <RefreshCw size={15} />
          Reset
        </button>
      </div>

      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          { label: "Workspace session", value: toolSession.sessionLabel },
          {
            label: "Size",
            value: `${documentState.width.toFixed(documentState.unit === "in" ? 2 : 1)} x ${documentState.height.toFixed(
              documentState.unit === "in" ? 2 : 1,
            )} ${documentState.unit}`,
          },
          { label: "Canvas pixels", value: `${pixelSize.width} x ${pixelSize.height}` },
          {
            label: "Active side elements",
            value: formatNumericValue(activeSideState.elements.filter((entry) => !entry.hidden).length),
          },
          {
            label: "Template",
            value:
              BUSINESS_CARD_TEMPLATE_OPTIONS.find((option) => option.id === documentState.templateId)?.label ??
              documentState.templateId,
          },
          { label: "Marketplace pack", value: BUSINESS_CARD_INDUSTRY_PACKS.find((entry) => entry.id === activePackId)?.label ?? activePackId },
          { label: "Saved templates", value: formatNumericValue(savedTemplates.length) },
          { label: "Bulk rows", value: formatNumericValue(bulkParseResult.rows.length) },
          { label: "Merge preview", value: previewRow ? `Row ${previewRow.rowIndex} (${previewRow.displayLabel})` : "Raw template tokens" },
          { label: "CSV headers", value: bulkParseResult.headers.length ? bulkParseResult.headers.join(", ") : "-" },
          { label: "Missing merge fields", value: missingMergeHeaders.length ? missingMergeHeaders.join(", ") : "None" },
          {
            label: "Sheet template",
            value: selectedSheetTemplate ? `${selectedSheetTemplate.vendor} ${selectedSheetTemplate.label}` : "Free grid",
          },
        ]}
      />
      </div>
      </div>
    </section>
  );
}
