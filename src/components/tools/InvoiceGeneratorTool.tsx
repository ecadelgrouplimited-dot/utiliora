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
  Copy,
  Download,
  Plus,
  Printer,
  RefreshCw,
  Receipt,
  Trash2,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  useLocale,
} from "@/components/LocaleProvider";
import {
  CurrencyOption,
  INVOICE_AFRICAN_PRIORITY,
  INVOICE_LOCAL_CURRENCIES,
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadCsv,
  downloadTextFile,
  escapeHtml,
  formatCurrencyWithCode,
  formatNumericValue,
  mergeCurrencyOptions,
  openPrintWindow,
  safeNumberValue,
} from "./shared";

interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

interface InvoiceData {
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  businessName: string;
  businessEmail: string;
  businessAddress: string;
  clientName: string;
  clientEmail: string;
  clientAddress: string;
  taxPercent: string;
  discountType: "percent" | "fixed";
  discountValue: string;
  shipping: string;
  notes: string;
  paymentTerms: string;
  logoDataUrl: string;
  logoFileName: string;
  items: InvoiceLineItem[];
}

interface InvoiceWorkspace {
  id: string;
  label: string;
  updatedAt: number;
  invoice: InvoiceData;
}

interface InvoiceWorkspaceStorage {
  activeWorkspaceId: string;
  workspaces: InvoiceWorkspace[];
}

function createInvoiceWorkspace(label: string, invoice?: InvoiceData): InvoiceWorkspace {
  return {
    id: crypto.randomUUID(),
    label,
    updatedAt: Date.now(),
    invoice: invoice ?? createDefaultInvoiceData(),
  };
}

function deriveWorkspaceLabel(invoice: InvoiceData, fallback = "Draft invoice"): string {
  const fromNumber = invoice.invoiceNumber.trim();
  if (fromNumber) return fromNumber;
  const fromClient = invoice.clientName.trim();
  if (fromClient) return `Invoice - ${fromClient}`;
  return fallback;
}

function sanitizeInvoiceWorkspace(raw: unknown): InvoiceWorkspace | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<InvoiceWorkspace>;
  const sanitizedInvoice = sanitizeInvoiceData(candidate.invoice);
  if (!sanitizedInvoice) return null;
  return {
    id: typeof candidate.id === "string" && candidate.id ? candidate.id : crypto.randomUUID(),
    label:
      typeof candidate.label === "string" && candidate.label.trim()
        ? candidate.label.trim()
        : deriveWorkspaceLabel(sanitizedInvoice),
    updatedAt: typeof candidate.updatedAt === "number" ? candidate.updatedAt : Date.now(),
    invoice: sanitizedInvoice,
  };
}

function createDefaultInvoiceData(): InvoiceData {
  const today = new Date();
  const due = new Date(today);
  due.setDate(due.getDate() + 14);
  const toIsoDate = (value: Date) => value.toISOString().slice(0, 10);
  return {
    invoiceNumber: `INV-${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${Math.floor(Math.random() * 900 + 100)}`,
    issueDate: toIsoDate(today),
    dueDate: toIsoDate(due),
    currency: "USD",
    businessName: "",
    businessEmail: "",
    businessAddress: "",
    clientName: "",
    clientEmail: "",
    clientAddress: "",
    taxPercent: "0",
    discountType: "percent",
    discountValue: "0",
    shipping: "0",
    notes: "",
    paymentTerms: "Payment due within 14 days.",
    logoDataUrl: "",
    logoFileName: "",
    items: [{ id: crypto.randomUUID(), description: "Service work", quantity: "1", unitPrice: "0" }],
  };
}

function sanitizeInvoiceData(raw: unknown): InvoiceData | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<InvoiceData>;
  const defaults = createDefaultInvoiceData();
  const itemCandidates = Array.isArray(candidate.items) ? (candidate.items as unknown[]) : [];
  const items = itemCandidates
    .filter((item) => Boolean(item) && typeof item === "object")
    .map((item) => {
      const entry = item as Partial<InvoiceLineItem>;
      return {
        id: typeof entry.id === "string" && entry.id ? entry.id : crypto.randomUUID(),
        description: typeof entry.description === "string" ? entry.description : "",
        quantity: typeof entry.quantity === "string" ? entry.quantity : "1",
        unitPrice: typeof entry.unitPrice === "string" ? entry.unitPrice : "0",
      };
    })
    .slice(0, 40);
  return {
    invoiceNumber: typeof candidate.invoiceNumber === "string" ? candidate.invoiceNumber : defaults.invoiceNumber,
    issueDate: typeof candidate.issueDate === "string" ? candidate.issueDate : defaults.issueDate,
    dueDate: typeof candidate.dueDate === "string" ? candidate.dueDate : defaults.dueDate,
    currency: typeof candidate.currency === "string" && candidate.currency ? candidate.currency : defaults.currency,
    businessName: typeof candidate.businessName === "string" ? candidate.businessName : defaults.businessName,
    businessEmail: typeof candidate.businessEmail === "string" ? candidate.businessEmail : defaults.businessEmail,
    businessAddress: typeof candidate.businessAddress === "string" ? candidate.businessAddress : defaults.businessAddress,
    clientName: typeof candidate.clientName === "string" ? candidate.clientName : defaults.clientName,
    clientEmail: typeof candidate.clientEmail === "string" ? candidate.clientEmail : defaults.clientEmail,
    clientAddress: typeof candidate.clientAddress === "string" ? candidate.clientAddress : defaults.clientAddress,
    taxPercent: typeof candidate.taxPercent === "string" ? candidate.taxPercent : defaults.taxPercent,
    discountType: candidate.discountType === "fixed" ? "fixed" : "percent",
    discountValue: typeof candidate.discountValue === "string" ? candidate.discountValue : defaults.discountValue,
    shipping: typeof candidate.shipping === "string" ? candidate.shipping : defaults.shipping,
    notes: typeof candidate.notes === "string" ? candidate.notes : defaults.notes,
    paymentTerms: typeof candidate.paymentTerms === "string" ? candidate.paymentTerms : defaults.paymentTerms,
    logoDataUrl: typeof candidate.logoDataUrl === "string" ? candidate.logoDataUrl : defaults.logoDataUrl,
    logoFileName: typeof candidate.logoFileName === "string" ? candidate.logoFileName : defaults.logoFileName,
    items: items.length ? items : defaults.items,
  };
}

export function InvoiceGeneratorTool() {
  const { t } = useLocale();
  const storageKey = "utiliora-invoice-workspaces-v1";
  const legacyStorageKey = "utiliora-invoice-generator-v1";
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [invoice, setInvoice] = useState<InvoiceData>(() => createDefaultInvoiceData());
  const [workspaces, setWorkspaces] = useState<InvoiceWorkspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState("");
  const [status, setStatus] = useState("");
  const [currencyOptions, setCurrencyOptions] = useState<CurrencyOption[]>(INVOICE_LOCAL_CURRENCIES);
  const [currencySource, setCurrencySource] = useState("local-fallback");
  const [currencySearch, setCurrencySearch] = useState("");
  const activeIndex = Math.max(0, workspaces.findIndex((workspace) => workspace.id === activeWorkspaceId));

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<InvoiceWorkspaceStorage>;
        const normalizedWorkspaces = Array.isArray(parsed.workspaces)
          ? parsed.workspaces
              .map((item) => sanitizeInvoiceWorkspace(item))
              .filter((item): item is InvoiceWorkspace => Boolean(item))
          : [];
        if (normalizedWorkspaces.length) {
          const selectedId =
            typeof parsed.activeWorkspaceId === "string" &&
            normalizedWorkspaces.some((workspace) => workspace.id === parsed.activeWorkspaceId)
              ? parsed.activeWorkspaceId
              : normalizedWorkspaces[0].id;
          const selected =
            normalizedWorkspaces.find((workspace) => workspace.id === selectedId) ?? normalizedWorkspaces[0];
          setWorkspaces(normalizedWorkspaces);
          setActiveWorkspaceId(selected.id);
          setInvoice(selected.invoice);
          return;
        }
      }

      const legacy = localStorage.getItem(legacyStorageKey);
      if (legacy) {
        const sanitizedLegacy = sanitizeInvoiceData(JSON.parse(legacy));
        if (sanitizedLegacy) {
          const migrated = createInvoiceWorkspace(deriveWorkspaceLabel(sanitizedLegacy), sanitizedLegacy);
          setWorkspaces([migrated]);
          setActiveWorkspaceId(migrated.id);
          setInvoice(migrated.invoice);
          return;
        }
      }

      const fallbackWorkspace = createInvoiceWorkspace("Draft invoice", createDefaultInvoiceData());
      setWorkspaces([fallbackWorkspace]);
      setActiveWorkspaceId(fallbackWorkspace.id);
    } catch {
      // Ignore malformed invoice data.
    }
  }, [legacyStorageKey, storageKey]);

  useEffect(() => {
    if (!workspaces.length) return;
    try {
      const payload: InvoiceWorkspaceStorage = {
        activeWorkspaceId:
          activeWorkspaceId && workspaces.some((workspace) => workspace.id === activeWorkspaceId)
            ? activeWorkspaceId
            : workspaces[0].id,
        workspaces,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage failures.
    }
  }, [activeWorkspaceId, storageKey, workspaces]);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    setWorkspaces((current) =>
      current.map((workspace) =>
        workspace.id === activeWorkspaceId
          ? {
              ...workspace,
              invoice,
              label: deriveWorkspaceLabel(invoice, workspace.label),
              updatedAt: Date.now(),
            }
          : workspace,
      ),
    );
  }, [activeWorkspaceId, invoice]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const loadCurrencies = async () => {
      try {
        const response = await fetch("/api/currencies", { signal: controller.signal });
        if (!response.ok) throw new Error("Currency API unavailable");
        const payload = (await response.json()) as {
          ok?: boolean;
          source?: string;
          currencies?: Array<{ code?: string; name?: string }>;
        };
        const normalized = (payload.currencies ?? [])
          .filter((item) => item && typeof item === "object")
          .map((item) => ({
            code: typeof item.code === "string" ? item.code.trim().toUpperCase() : "",
            name: typeof item.name === "string" ? item.name.trim() : "",
          }))
          .filter((item) => /^[A-Z]{3}$/.test(item.code) && item.name)
          .sort((left, right) => left.code.localeCompare(right.code));
        if (!normalized.length) throw new Error("No currencies returned");
        if (!cancelled) {
          setCurrencyOptions(mergeCurrencyOptions(normalized, INVOICE_AFRICAN_PRIORITY));
          setCurrencySource(payload.source || "api");
        }
      } catch {
        if (!cancelled) {
          setCurrencyOptions(INVOICE_LOCAL_CURRENCIES);
          setCurrencySource("local-fallback");
        }
      }
    };
    void loadCurrencies();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (currencyOptions.some((item) => item.code === invoice.currency)) return;
    if (!currencyOptions.length) return;
    setInvoice((current) => ({ ...current, currency: currencyOptions[0].code }));
  }, [currencyOptions, invoice.currency]);

  const updateInvoice = <K extends keyof InvoiceData>(key: K, value: InvoiceData[K]) => {
    setInvoice((current) => ({ ...current, [key]: value }));
  };

  const updateItem = (id: string, patch: Partial<InvoiceLineItem>) => {
    setInvoice((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const activateWorkspace = useCallback(
    (workspaceId: string) => {
      const target = workspaces.find((workspace) => workspace.id === workspaceId);
      if (!target) return;
      setActiveWorkspaceId(target.id);
      setInvoice(target.invoice);
      setStatus(t("invoice_generator.status.opened_workspace", { label: target.label }, `Opened ${target.label}.`));
    },
    [t, workspaces],
  );

  const createWorkspaceFromCurrent = useCallback(
    (mode: "new" | "duplicate") => {
      const duplicateNumber = (() => {
        const now = new Date();
        return `INV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${Math.floor(Math.random() * 900 + 100)}`;
      })();
      const nextInvoice = mode === "new" ? createDefaultInvoiceData() : { ...invoice, invoiceNumber: duplicateNumber };
      const nextWorkspace = createInvoiceWorkspace(
        mode === "new" ? "Draft invoice" : `${deriveWorkspaceLabel(invoice)} copy`,
        nextInvoice,
      );
      setWorkspaces((current) => [...current, nextWorkspace]);
      setActiveWorkspaceId(nextWorkspace.id);
      setInvoice(nextWorkspace.invoice);
      setStatus(
        mode === "new"
          ? t("invoice_generator.status.created_workspace", undefined, "Created a new invoice workspace.")
          : t("invoice_generator.status.duplicated_workspace", undefined, "Duplicated invoice workspace."),
      );
    },
    [invoice, t],
  );

  const removeActiveWorkspace = useCallback(() => {
    if (!activeWorkspaceId) return;
    if (workspaces.length <= 1) {
      const replacement = createInvoiceWorkspace("Draft invoice");
      setWorkspaces([replacement]);
      setActiveWorkspaceId(replacement.id);
      setInvoice(replacement.invoice);
      setStatus(t("invoice_generator.status.reset_workspace", undefined, "Reset to a fresh invoice workspace."));
      return;
    }
    const currentIndex = workspaces.findIndex((workspace) => workspace.id === activeWorkspaceId);
    const nextList = workspaces.filter((workspace) => workspace.id !== activeWorkspaceId);
    const nextWorkspace = nextList[Math.min(Math.max(currentIndex, 0), nextList.length - 1)] ?? nextList[0];
    setWorkspaces(nextList);
    if (nextWorkspace) {
      setActiveWorkspaceId(nextWorkspace.id);
      setInvoice(nextWorkspace.invoice);
      setStatus(t("invoice_generator.status.removed_workspace", undefined, "Removed current workspace."));
    }
  }, [activeWorkspaceId, t, workspaces]);

  const financials = useMemo(() => {
    const subtotal = invoice.items.reduce((sum, item) => {
      const quantity = Math.max(0, safeNumberValue(item.quantity));
      const unitPrice = Math.max(0, safeNumberValue(item.unitPrice));
      return sum + quantity * unitPrice;
    }, 0);
    const shipping = Math.max(0, safeNumberValue(invoice.shipping));
    const discountValue = Math.max(0, safeNumberValue(invoice.discountValue));
    const discount =
      invoice.discountType === "percent"
        ? (subtotal * Math.min(100, discountValue)) / 100
        : Math.min(discountValue, subtotal);
    const taxableBase = Math.max(0, subtotal - discount + shipping);
    const tax = (taxableBase * Math.max(0, safeNumberValue(invoice.taxPercent))) / 100;
    const total = taxableBase + tax;
    return { subtotal, shipping, discount, taxableBase, tax, total };
  }, [invoice.discountType, invoice.discountValue, invoice.items, invoice.shipping, invoice.taxPercent]);

  const dueStatus = useMemo(() => {
    if (!invoice.dueDate) return "No due date";
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(invoice.dueDate);
    due.setHours(0, 0, 0, 0);
    const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
    if (diffDays < 0) return `Overdue by ${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? "" : "s"}`;
    if (diffDays === 0) return "Due today";
    return `Due in ${diffDays} day${diffDays === 1 ? "" : "s"}`;
  }, [invoice.dueDate]);

  const buildInvoiceNumber = useCallback(() => {
    const now = new Date();
    return `INV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${Math.floor(Math.random() * 900 + 100)}`;
  }, []);

  const reminderMessage = useMemo(() => {
    return `Hi ${invoice.clientName || "there"}, this is a friendly reminder that invoice ${
      invoice.invoiceNumber || ""
    } for ${formatCurrencyWithCode(financials.total, invoice.currency)} is due on ${
      invoice.dueDate || "the due date"
    }. Please let me know if you need anything from me to process payment.`;
  }, [financials.total, invoice.clientName, invoice.currency, invoice.dueDate, invoice.invoiceNumber]);

  const visibleCurrencies = useMemo(() => {
    const term = currencySearch.trim().toLowerCase();
    const selected = currencyOptions.find((option) => option.code === invoice.currency) ?? null;
    if (!term) return currencyOptions;
    const filtered = currencyOptions.filter(
      (option) =>
        option.code.toLowerCase().includes(term) || option.name.toLowerCase().includes(term),
    );
    if (selected && !filtered.some((option) => option.code === selected.code)) {
      return [selected, ...filtered];
    }
    return filtered;
  }, [currencyOptions, currencySearch, invoice.currency]);

  const printInvoice = () => {
    const logoHtml = invoice.logoDataUrl
      ? `<img class="invoice-logo" src="${escapeHtml(invoice.logoDataUrl)}" alt="${escapeHtml(invoice.logoFileName || "Business logo")}" />`
      : "";
    const rowsHtml = invoice.items
      .map((item) => {
        const quantity = Math.max(0, safeNumberValue(item.quantity));
        const unitPrice = Math.max(0, safeNumberValue(item.unitPrice));
        const lineTotal = quantity * unitPrice;
        return `<tr>
  <td>${escapeHtml(item.description || "-")}</td>
  <td>${formatNumericValue(quantity)}</td>
  <td>${escapeHtml(formatCurrencyWithCode(unitPrice, invoice.currency))}</td>
  <td>${escapeHtml(formatCurrencyWithCode(lineTotal, invoice.currency))}</td>
</tr>`;
      })
      .join("");
    const bodyHtml = `<main class="invoice-doc">
<header>
  ${logoHtml}
  <h1>Invoice ${escapeHtml(invoice.invoiceNumber || "")}</h1>
  <p class="muted">Issue: ${escapeHtml(invoice.issueDate || "-")} | Due: ${escapeHtml(invoice.dueDate || "-")}</p>
</header>
<section class="cols">
  <article><h2>From</h2><p>${escapeHtml(invoice.businessName || "-")}</p><p>${escapeHtml(invoice.businessEmail || "-")}</p><p>${escapeHtml(invoice.businessAddress || "-")}</p></article>
  <article><h2>Bill To</h2><p>${escapeHtml(invoice.clientName || "-")}</p><p>${escapeHtml(invoice.clientEmail || "-")}</p><p>${escapeHtml(invoice.clientAddress || "-")}</p></article>
</section>
<table>
  <thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
  <tbody>${rowsHtml}</tbody>
</table>
<section class="totals">
  <p><span>Subtotal</span><strong>${escapeHtml(formatCurrencyWithCode(financials.subtotal, invoice.currency))}</strong></p>
  <p><span>Discount</span><strong>${escapeHtml(formatCurrencyWithCode(financials.discount, invoice.currency))}</strong></p>
  <p><span>Shipping</span><strong>${escapeHtml(formatCurrencyWithCode(financials.shipping, invoice.currency))}</strong></p>
  <p><span>Tax</span><strong>${escapeHtml(formatCurrencyWithCode(financials.tax, invoice.currency))}</strong></p>
  <p class="grand"><span>Amount Due</span><strong>${escapeHtml(formatCurrencyWithCode(financials.total, invoice.currency))}</strong></p>
</section>
${invoice.paymentTerms ? `<p><strong>Terms:</strong> ${escapeHtml(invoice.paymentTerms)}</p>` : ""}
${invoice.notes ? `<p><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</p>` : ""}
</main>`;
    const opened = openPrintWindow(
      `Invoice ${invoice.invoiceNumber || ""}`,
      bodyHtml,
      `
      .invoice-doc { max-width: 960px; margin: 0 auto; display: grid; gap: 14px; }
      .invoice-logo { max-height: 72px; max-width: 220px; object-fit: contain; display: block; margin-bottom: 8px; }
      .cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
      .totals { margin-left: auto; max-width: 360px; width: 100%; }
      .totals p { display: flex; justify-content: space-between; margin: 4px 0; }
      .totals .grand { font-size: 18px; border-top: 1px solid #d3dbe5; padding-top: 8px; margin-top: 8px; }
      `,
    );
    if (!opened) {
      setStatus(t("invoice_generator.status.enable_popups", undefined, "Enable popups to print or save PDF."));
      return;
    }
    setStatus(t("invoice_generator.status.opened_print_view", undefined, "Opened print view. Choose Save as PDF."));
    trackEvent("invoice_print_open", { currency: invoice.currency, items: invoice.items.length });
  };

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Receipt}
        title={t("invoice_generator.heading.title", undefined, "Invoice generator")}
        subtitle={t(
          "invoice_generator.heading.subtitle",
          undefined,
          "Create client-ready invoices with taxes, discounts, due tracking, and print-to-PDF.",
        )}
      />
      <div className="mini-panel">
        <div className="panel-head">
          <h3>{t("invoice_generator.workspaces.title", undefined, "Invoice workspaces")}</h3>
          <span className="supporting-text">
            {t("invoice_generator.workspaces.saved_count", { count: formatNumericValue(workspaces.length) }, `${formatNumericValue(workspaces.length)} saved`)}
          </span>
        </div>
        <div className="button-row">
          <button className="action-button secondary" type="button" onClick={() => createWorkspaceFromCurrent("new")}>
            <Plus size={15} />
            {t("invoice_generator.button.new_invoice", undefined, "New invoice")}
          </button>
          <button className="action-button secondary" type="button" onClick={() => createWorkspaceFromCurrent("duplicate")}>
            <Copy size={15} />
            {t("invoice_generator.button.duplicate", undefined, "Duplicate")}
          </button>
          <button className="action-button secondary" type="button" onClick={removeActiveWorkspace}>
            <Trash2 size={15} />
            {t("invoice_generator.button.delete_current", undefined, "Delete current")}
          </button>
          <button
            className="action-button secondary"
            type="button"
            onClick={() => {
              if (!workspaces.length) return;
              const next = workspaces[(activeIndex - 1 + workspaces.length) % workspaces.length];
              activateWorkspace(next.id);
            }}
            disabled={workspaces.length < 2}
          >
            {t("invoice_generator.button.prev", undefined, "Prev")}
          </button>
          <button
            className="action-button secondary"
            type="button"
            onClick={() => {
              if (!workspaces.length) return;
              const next = workspaces[(activeIndex + 1) % workspaces.length];
              activateWorkspace(next.id);
            }}
            disabled={workspaces.length < 2}
          >
            {t("invoice_generator.button.next", undefined, "Next")}
          </button>
        </div>
        <div className="chip-list">
          {workspaces.map((workspace) => (
            <button
              key={workspace.id}
              className="chip-button"
              type="button"
              onClick={() => activateWorkspace(workspace.id)}
              aria-pressed={workspace.id === activeWorkspaceId}
            >
              {workspace.label}
            </button>
          ))}
        </div>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" onClick={printInvoice}>
          <Printer size={15} />
          {t("invoice_generator.button.print_pdf", undefined, "Print / PDF")}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            downloadTextFile("invoice-data.json", JSON.stringify(invoice, null, 2), "application/json;charset=utf-8;");
            setStatus(t("invoice_generator.status.exported_json", undefined, "Invoice JSON exported."));
          }}
        >
          <Download size={15} />
          {t("invoice_generator.button.export_json", undefined, "Export JSON")}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            downloadCsv(
              "invoice-line-items.csv",
              ["Description", "Quantity", "Unit Price", "Line Total"],
              invoice.items.map((item) => {
                const quantity = Math.max(0, safeNumberValue(item.quantity));
                const unitPrice = Math.max(0, safeNumberValue(item.unitPrice));
                return [item.description, String(quantity), String(unitPrice), String(quantity * unitPrice)];
              }),
            );
            setStatus(t("invoice_generator.status.exported_csv", undefined, "Line items CSV exported."));
          }}
        >
          <Download size={15} />
          CSV
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const copied = await copyTextToClipboard(reminderMessage);
            setStatus(
              copied
                ? t("invoice_generator.status.copied_reminder", undefined, "Payment reminder copied.")
                : t("invoice_generator.status.could_not_copy_reminder", undefined, "Unable to copy payment reminder."),
            );
          }}
        >
          <Copy size={15} />
          {t("invoice_generator.button.copy_reminder", undefined, "Copy reminder")}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            updateInvoice("invoiceNumber", buildInvoiceNumber());
            setStatus(t("invoice_generator.status.generated_number", undefined, "Generated a new invoice number."));
          }}
        >
          <RefreshCw size={15} />
          {t("invoice_generator.button.new_number", undefined, "New number")}
        </button>
      </div>
      <div className="split-panel">
        <div className="invoice-editor">
          <div className="field-grid">
            <label className="field">
              <span>{t("invoice_generator.field.invoice_number", undefined, "Invoice number")}</span>
              <input type="text" value={invoice.invoiceNumber} onChange={(event) => updateInvoice("invoiceNumber", event.target.value)} />
            </label>
            <label className="field">
              <span>{t("invoice_generator.field.issue_date", undefined, "Issue date")}</span>
              <input type="date" value={invoice.issueDate} onChange={(event) => updateInvoice("issueDate", event.target.value)} />
            </label>
            <label className="field">
              <span>{t("invoice_generator.field.due_date", undefined, "Due date")}</span>
              <input type="date" value={invoice.dueDate} onChange={(event) => updateInvoice("dueDate", event.target.value)} />
            </label>
            <label className="field">
              <span>{t("invoice_generator.field.currency", undefined, "Currency")}</span>
              <input
                type="text"
                value={currencySearch}
                placeholder={t("invoice_generator.field.currency_search", undefined, "Search currency by code or name")}
                onChange={(event) => setCurrencySearch(event.target.value)}
              />
              <select value={invoice.currency} onChange={(event) => updateInvoice("currency", event.target.value)}>
                {visibleCurrencies.length ? (
                  visibleCurrencies.map((currency) => (
                    <option key={currency.code} value={currency.code}>
                      {currency.code} - {currency.name}
                    </option>
                  ))
                ) : (
                  <option value={invoice.currency}>{invoice.currency}</option>
                )}
              </select>
              <small className="supporting-text">
                {t(
                  "invoice_generator.field.currency_source",
                  { source: currencySource, count: formatNumericValue(currencyOptions.length) },
                  `Source: ${currencySource}. Loaded ${formatNumericValue(currencyOptions.length)} currencies.`,
                )}
              </small>
            </label>
          </div>
          <div className="field-grid">
            <label className="field">
              <span>{t("invoice_generator.field.from_business", undefined, "From (business name)")}</span>
              <input type="text" value={invoice.businessName} onChange={(event) => updateInvoice("businessName", event.target.value)} />
            </label>
            <label className="field">
              <span>{t("invoice_generator.field.business_email", undefined, "Business email")}</span>
              <input type="email" value={invoice.businessEmail} onChange={(event) => updateInvoice("businessEmail", event.target.value)} />
            </label>
            <label className="field">
              <span>{t("invoice_generator.field.bill_to", undefined, "Bill to (client)")}</span>
              <input type="text" value={invoice.clientName} onChange={(event) => updateInvoice("clientName", event.target.value)} />
            </label>
            <label className="field">
              <span>{t("invoice_generator.field.client_email", undefined, "Client email")}</span>
              <input type="email" value={invoice.clientEmail} onChange={(event) => updateInvoice("clientEmail", event.target.value)} />
            </label>
          </div>
          <div className="field-grid">
            <label className="field">
              <span>{t("invoice_generator.field.business_address", undefined, "Business address")}</span>
              <textarea rows={3} value={invoice.businessAddress} onChange={(event) => updateInvoice("businessAddress", event.target.value)} />
            </label>
            <label className="field">
              <span>{t("invoice_generator.field.client_address", undefined, "Client address")}</span>
              <textarea rows={3} value={invoice.clientAddress} onChange={(event) => updateInvoice("clientAddress", event.target.value)} />
            </label>
          </div>
          <div className="mini-panel">
            <div className="panel-head">
              <h3>{t("invoice_generator.branding.title", undefined, "Branding")}</h3>
            </div>
            <div className="button-row">
              <button
                className="action-button secondary"
                type="button"
                onClick={() => logoInputRef.current?.click()}
              >
                <Plus size={15} />
                {t("invoice_generator.branding.upload_logo", undefined, "Upload logo")}
              </button>
              <button
                className="action-button secondary"
                type="button"
                onClick={() => {
                  updateInvoice("logoDataUrl", "");
                  updateInvoice("logoFileName", "");
                  setStatus("Removed invoice logo.");
                }}
                disabled={!invoice.logoDataUrl}
              >
                <Trash2 size={15} />
                Remove logo
              </button>
              <input
                ref={logoInputRef}
                type="file"
                hidden
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.size > 1_500_000) {
                    setStatus("Logo is too large. Please keep it under 1.5 MB.");
                    event.target.value = "";
                    return;
                  }
                  try {
                    const dataUrl = await new Promise<string>((resolve, reject) => {
                      const reader = new FileReader();
                      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
                      reader.onerror = () => reject(new Error("read-failed"));
                      reader.readAsDataURL(file);
                    });
                    if (!dataUrl) throw new Error("invalid-data-url");
                    updateInvoice("logoDataUrl", dataUrl);
                    updateInvoice("logoFileName", file.name);
                    setStatus("Logo updated for this invoice.");
                  } catch {
                    setStatus("Could not read that logo file.");
                  } finally {
                    event.target.value = "";
                  }
                }}
              />
            </div>
            {invoice.logoDataUrl ? (
              <NextImage
                className="invoice-logo-preview"
                src={invoice.logoDataUrl}
                alt={invoice.logoFileName || "Invoice logo"}
                width={220}
                height={72}
                unoptimized
              />
            ) : (
              <p className="supporting-text">No logo selected.</p>
            )}
          </div>
          <div className="mini-panel">
            <div className="panel-head">
              <h3>Line items</h3>
              <button
                className="action-button secondary"
                type="button"
                onClick={() =>
                  setInvoice((current) => ({
                    ...current,
                    items: [...current.items, { id: crypto.randomUUID(), description: "", quantity: "1", unitPrice: "0" }],
                  }))
                }
              >
                <Plus size={15} />
                Add item
              </button>
            </div>
            {invoice.items.map((item) => (
              <article key={item.id} className="resume-row">
                <div className="field-grid">
                  <label className="field">
                    <span>Description</span>
                    <input type="text" value={item.description} onChange={(event) => updateItem(item.id, { description: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Quantity</span>
                    <input type="number" min={0} step={0.01} value={item.quantity} onChange={(event) => updateItem(item.id, { quantity: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Unit price</span>
                    <input type="number" min={0} step={0.01} value={item.unitPrice} onChange={(event) => updateItem(item.id, { unitPrice: event.target.value })} />
                  </label>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  disabled={invoice.items.length <= 1}
                  onClick={() =>
                    setInvoice((current) => ({
                      ...current,
                      items: current.items.length > 1 ? current.items.filter((entry) => entry.id !== item.id) : current.items,
                    }))
                  }
                >
                  <Trash2 size={14} />
                  Remove item
                </button>
              </article>
            ))}
          </div>
          <div className="field-grid">
            <label className="field">
              <span>Tax (%)</span>
              <input type="number" min={0} step={0.01} value={invoice.taxPercent} onChange={(event) => updateInvoice("taxPercent", event.target.value)} />
            </label>
            <label className="field">
              <span>Discount type</span>
              <select value={invoice.discountType} onChange={(event) => updateInvoice("discountType", event.target.value as "percent" | "fixed")}>
                <option value="percent">Percent</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </label>
            <label className="field">
              <span>Discount {invoice.discountType === "percent" ? "(%)" : "(amount)"}</span>
              <input type="number" min={0} step={0.01} value={invoice.discountValue} onChange={(event) => updateInvoice("discountValue", event.target.value)} />
            </label>
            <label className="field">
              <span>Shipping</span>
              <input type="number" min={0} step={0.01} value={invoice.shipping} onChange={(event) => updateInvoice("shipping", event.target.value)} />
            </label>
          </div>
          <div className="field-grid">
            <label className="field">
              <span>Payment terms</span>
              <textarea rows={2} value={invoice.paymentTerms} onChange={(event) => updateInvoice("paymentTerms", event.target.value)} />
            </label>
            <label className="field">
              <span>Notes</span>
              <textarea rows={2} value={invoice.notes} onChange={(event) => updateInvoice("notes", event.target.value)} />
            </label>
          </div>
        </div>
        <aside className="invoice-preview">
          <h3>Invoice preview</h3>
          {invoice.logoDataUrl ? (
            <NextImage
              className="invoice-logo-preview"
              src={invoice.logoDataUrl}
              alt={invoice.logoFileName || "Invoice logo"}
              width={220}
              height={72}
              unoptimized
            />
          ) : null}
          <p className="supporting-text">
            <strong>{invoice.invoiceNumber || "Invoice Number"}</strong> | {invoice.issueDate || "-"} to {invoice.dueDate || "-"}
          </p>
          <p className={`status-badge ${dueStatus.startsWith("Overdue") ? "bad" : dueStatus === "Due today" ? "warn" : "ok"}`}>{dueStatus}</p>
          <div className="invoice-identity-grid">
            <div className="mini-panel">
              <h4>From</h4>
              <p>{invoice.businessName || "-"}</p>
              <p>{invoice.businessEmail || "-"}</p>
              <p>{invoice.businessAddress || "-"}</p>
            </div>
            <div className="mini-panel">
              <h4>Bill To</h4>
              <p>{invoice.clientName || "-"}</p>
              <p>{invoice.clientEmail || "-"}</p>
              <p>{invoice.clientAddress || "-"}</p>
            </div>
          </div>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Qty</th>
                  <th>Unit</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item) => {
                  const quantity = Math.max(0, safeNumberValue(item.quantity));
                  const unitPrice = Math.max(0, safeNumberValue(item.unitPrice));
                  const lineTotal = quantity * unitPrice;
                  return (
                    <tr key={item.id}>
                      <td>{item.description || "-"}</td>
                      <td>{formatNumericValue(quantity)}</td>
                      <td>{formatCurrencyWithCode(unitPrice, invoice.currency)}</td>
                      <td>{formatCurrencyWithCode(lineTotal, invoice.currency)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mini-panel invoice-totals">
            <p>
              <span>Subtotal</span>
              <strong>{formatCurrencyWithCode(financials.subtotal, invoice.currency)}</strong>
            </p>
            <p>
              <span>Discount</span>
              <strong>{formatCurrencyWithCode(financials.discount, invoice.currency)}</strong>
            </p>
            <p>
              <span>Shipping</span>
              <strong>{formatCurrencyWithCode(financials.shipping, invoice.currency)}</strong>
            </p>
            <p>
              <span>Tax</span>
              <strong>{formatCurrencyWithCode(financials.tax, invoice.currency)}</strong>
            </p>
            <p className="invoice-total-final">
              <span>Amount due</span>
              <strong>{formatCurrencyWithCode(financials.total, invoice.currency)}</strong>
            </p>
          </div>
          {invoice.paymentTerms ? <p className="supporting-text"><strong>Terms:</strong> {invoice.paymentTerms}</p> : null}
          {invoice.notes ? <p className="supporting-text"><strong>Notes:</strong> {invoice.notes}</p> : null}
          <ResultList
            rows={[
              { label: "Line items", value: formatNumericValue(invoice.items.length) },
              { label: "Discount mode", value: invoice.discountType === "percent" ? "Percent" : "Fixed" },
              { label: "Amount due", value: formatCurrencyWithCode(financials.total, invoice.currency) },
            ]}
          />
        </aside>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
