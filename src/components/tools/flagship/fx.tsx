"use client";

import { useState, type ReactNode } from "react";
import { copyTextToClipboard } from "@/components/tools/shared";

/** Shared building blocks for flagship tools (fx-* classes in globals.css). */

const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const shortFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function fmt(value: number, short = false): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.abs(value) < 1e-12 ? 0 : value;
  return (short ? shortFormat : numberFormat).format(rounded);
}

/** Parses user input, tolerating commas and stray spaces ("1,250.5" → 1250.5). */
export function parseNum(raw: string): number {
  const cleaned = raw.replace(/[,\s]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return Number.NaN;
  return Number(cleaned);
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`fx-copy${copied ? " is-copied" : ""}`}
      disabled={!text}
      onClick={async () => {
        if (await copyTextToClipboard(text)) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1400);
        }
      }}
      aria-label={copied ? "Copied" : `${label}: ${text}`}
    >
      {copied ? (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      ) : (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="8.5" y="8.5" width="12" height="12" rx="2.5" />
          <path d="M15.5 8.5V5.75a2.25 2.25 0 0 0-2.25-2.25h-7.5A2.25 2.25 0 0 0 3.5 5.75v7.5a2.25 2.25 0 0 0 2.25 2.25H8.5" />
        </svg>
      )}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}

interface NumFieldProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  suffix?: string;
  prefix?: string;
  width?: string;
}

/** Compact number input designed to sit inside a sentence. */
export function NumField({ value, onChange, label, suffix, prefix, width = "3ch" }: NumFieldProps) {
  return (
    <span className="fx-num">
      {prefix ? <span className="fx-num-affix">{prefix}</span> : null}
      <input
        type="text"
        inputMode="decimal"
        value={value}
        aria-label={label}
        style={{ width: `calc(${Math.max(Number.parseFloat(width) || 3, value.length + 1)}ch + 1.2rem)` }}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
      />
      {suffix ? <span className="fx-num-affix">{suffix}</span> : null}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="fx-seg" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={value === option.value ? "is-active" : ""}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function FxStat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div className={`fx-stat${accent ? " is-accent" : ""}`}>
      <span className="fx-stat-label">{label}</span>
      <strong className="fx-stat-value">{value}</strong>
      {hint ? <span className="fx-stat-hint">{hint}</span> : null}
    </div>
  );
}

export function FxPrivacyNote({ children }: { children: ReactNode }) {
  return (
    <p className="fx-privacy">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" />
        <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      </svg>
      {children}
    </p>
  );
}
