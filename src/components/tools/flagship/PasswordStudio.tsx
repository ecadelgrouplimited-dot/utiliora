"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { downloadTextFile } from "@/components/tools/shared";
import { CopyButton, FxPrivacyNote, Segmented, fmt } from "./fx";
import { WORDLIST } from "./wordlist";

type Mode = "random" | "passphrase" | "pin";

const SETS = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?/~",
};
const AMBIGUOUS = /[Il1O0o|`'"]/g;

/** Unbiased integer in [0, max) from the Web Crypto API (rejection sampling, no modulo bias). */
function secureInt(max: number): number {
  if (max <= 0) return 0;
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % max;
}

function secureShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = secureInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface Options {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  noAmbiguous: boolean;
  words: number;
  separator: string;
  capitalize: boolean;
  addNumber: boolean;
  pinLength: number;
}

function charsets(options: Options): string[] {
  const picked = (["upper", "lower", "digits", "symbols"] as const)
    .filter((key) => options[key])
    .map((key) => (options.noAmbiguous ? SETS[key].replace(AMBIGUOUS, "") : SETS[key]));
  return picked.filter(Boolean);
}

function generateOne(mode: Mode, options: Options): string {
  if (mode === "pin") {
    return Array.from({ length: options.pinLength }, () => String(secureInt(10))).join("");
  }
  if (mode === "passphrase") {
    const words = Array.from({ length: options.words }, () => {
      const word = WORDLIST[secureInt(WORDLIST.length)];
      return options.capitalize ? word[0].toUpperCase() + word.slice(1) : word;
    });
    if (options.addNumber) {
      const at = secureInt(words.length);
      words[at] = `${words[at]}${secureInt(10)}`;
    }
    return words.join(options.separator);
  }
  const sets = charsets(options);
  if (!sets.length) return "";
  const pool = sets.join("");
  // Guarantee one character from every enabled set, then fill and shuffle.
  const chars = sets.map((set) => set[secureInt(set.length)]);
  while (chars.length < options.length) chars.push(pool[secureInt(pool.length)]);
  return secureShuffle(chars).join("");
}

function entropyBits(mode: Mode, options: Options): number {
  if (mode === "pin") return options.pinLength * Math.log2(10);
  if (mode === "passphrase") {
    let bits = options.words * Math.log2(WORDLIST.length);
    if (options.addNumber) bits += Math.log2(10) + Math.log2(options.words);
    return bits;
  }
  const pool = charsets(options).join("").length;
  return pool > 1 ? options.length * Math.log2(pool) : 0;
}

const compactYears = new Intl.NumberFormat("en-US", { notation: "compact", compactDisplay: "long", maximumFractionDigits: 1 });
const AGE_OF_UNIVERSE_YEARS = 1.38e10;

/** Human-readable average time to find the password (half the keyspace) at a given guess rate. */
function crackTime(bits: number, guessesPerSecond: number): string {
  if (bits <= 0) return "instantly";
  const seconds = 2 ** (bits - 1) / guessesPerSecond;
  if (seconds < 1) return "instantly";
  const years = seconds / 31_557_600;
  if (years >= AGE_OF_UNIVERSE_YEARS) return "longer than the age of the universe";
  if (years >= 1000) return `${compactYears.format(years)} years`;
  const units: Array<[string, number]> = [
    ["years", 31_557_600],
    ["days", 86_400],
    ["hours", 3_600],
    ["minutes", 60],
    ["seconds", 1],
  ];
  const [unit, size] = units.find(([, unitSeconds]) => seconds >= unitSeconds) ?? units[units.length - 1];
  const value = Math.round(seconds / size);
  return `${fmt(value)} ${value === 1 ? unit.slice(0, -1) : unit}`;
}

function strength(bits: number) {
  if (bits >= 100) return { label: "Excellent", score: 100, tone: "#16a34a" };
  if (bits >= 75) return { label: "Very strong", score: 82, tone: "#22c55e" };
  if (bits >= 60) return { label: "Strong", score: 64, tone: "#84cc16" };
  if (bits >= 45) return { label: "Fair", score: 44, tone: "#f59e0b" };
  if (bits >= 28) return { label: "Weak", score: 26, tone: "#f97316" };
  return { label: "Very weak", score: 10, tone: "#ef4444" };
}

const COMMON = ["password", "123456", "qwerty", "letmein", "admin", "welcome", "iloveyou", "monkey", "dragon", "football", "baseball", "abc123", "111111", "sunshine", "princess", "master", "shadow", "login", "passw0rd", "starwars"];

/** Rough strength estimate for a user-supplied password (never leaves the browser). */
function analyse(value: string) {
  if (!value) return null;
  let pool = 0;
  if (/[a-z]/.test(value)) pool += 26;
  if (/[A-Z]/.test(value)) pool += 26;
  if (/\d/.test(value)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(value)) pool += 33;
  let bits = value.length * Math.log2(Math.max(pool, 2));
  const warnings: string[] = [];
  const lower = value.toLowerCase().replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!]/g, "i").replace(/0/g, "o").replace(/[5$]/g, "s");
  if (COMMON.some((word) => lower.includes(word))) {
    bits = Math.min(bits, 12);
    warnings.push("Contains one of the most common passwords – it would be guessed first.");
  }
  if (/(.)\1{2,}/.test(value)) {
    bits -= 8;
    warnings.push("Repeated characters (like “aaa”) add almost no strength.");
  }
  if (/(?:abc|bcd|cde|def|123|234|345|456|567|678|789|qwe|wer|ert|asd|sdf|zxc)/i.test(value)) {
    bits -= 8;
    warnings.push("Keyboard or alphabet sequences are easy to guess.");
  }
  if (/(19|20)\d{2}/.test(value)) {
    bits -= 6;
    warnings.push("Years are a common pattern – avoid birth years and dates.");
  }
  if (value.length < 12) warnings.push("Use at least 12 characters; 16+ is better.");
  return { bits: Math.max(0, bits), warnings };
}

const DEFAULTS: Options = {
  length: 20,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
  noAmbiguous: true,
  words: 6,
  separator: "-",
  capitalize: true,
  addNumber: true,
  pinLength: 6,
};

function Colorized({ value }: { value: string }) {
  return (
    <>
      {Array.from(value).map((char, index) => (
        <span key={index} className={/\d/.test(char) ? "pw-d" : /[a-zA-Z]/.test(char) ? undefined : "pw-s"}>
          {char}
        </span>
      ))}
    </>
  );
}

export function PasswordStudio() {
  const [mode, setMode] = useState<Mode>("random");
  const [options, setOptions] = useState<Options>(DEFAULTS);
  const [batch, setBatch] = useState(1);
  const [results, setResults] = useState<string[]>([]);
  const [reveal, setReveal] = useState(true);
  const [check, setCheck] = useState("");

  const set = <K extends keyof Options>(key: K, value: Options[K]) => setOptions((current) => ({ ...current, [key]: value }));

  const regenerate = useCallback(
    (source: "auto" | "click" = "auto") => {
      const count = Math.max(1, Math.min(50, batch));
      setResults(Array.from({ length: count }, () => generateOne(mode, options)));
      if (source === "click") trackEvent("password_studio_generate", { mode, count });
    },
    [batch, mode, options],
  );

  // Generate on the client (never on the server) on load and whenever settings change.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- passwords must only be generated client-side
    regenerate("auto");
  }, [regenerate]);

  const bits = entropyBits(mode, options);
  const meter = strength(bits);
  const checked = useMemo(() => analyse(check), [check]);
  const checkedMeter = checked ? strength(checked.bits) : null;
  const noSets = mode === "random" && charsets(options).length === 0;
  const primary = results[0] ?? "";

  return (
    <section className="tool-surface fx-studio" aria-label="Password generator">
      <Segmented
        label="Password type"
        value={mode}
        onChange={setMode}
        options={[
          { value: "random", label: "Random password" },
          { value: "passphrase", label: "Memorable passphrase" },
          { value: "pin", label: "PIN" },
        ]}
      />

      <div className="pw-display">
        <output className={`pw-value${reveal ? "" : " is-hidden"}`} aria-live="polite">
          {noSets ? "Choose at least one character type" : reveal ? <Colorized value={primary} /> : "•".repeat(Math.min(primary.length, 32))}
        </output>
        <div className="pw-actions">
          <button type="button" className="fx-icon-btn" onClick={() => setReveal((value) => !value)} aria-label={reveal ? "Hide password" : "Show password"}>
            {reveal ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
                <circle cx="12" cy="12" r="2.75" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M3 3l18 18M10.6 5.6A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.4 6.9C3.9 8.6 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.2-1" />
              </svg>
            )}
          </button>
          <button type="button" className="fx-icon-btn" onClick={() => regenerate("click")} aria-label="Generate new password">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 3v5h5M4 13a8 8 0 0 0 14.5 4.5L20 16M20 21v-5h-5" />
            </svg>
          </button>
          <CopyButton text={noSets ? "" : primary} />
        </div>
      </div>

      <div className="pw-meter">
        <div className="fx-progress" role="img" aria-label={`Strength: ${meter.label}`}>
          <span style={{ width: `${meter.score}%`, background: meter.tone }} />
        </div>
        <div className="pw-meter-row">
          <strong style={{ color: meter.tone }}>{meter.label}</strong>
          <span>{fmt(Math.round(bits))} bits of entropy</span>
        </div>
        <dl className="pw-crack">
          <div>
            <dt>Online attack (1,000 guesses/s)</dt>
            <dd>{crackTime(bits, 1e3)}</dd>
          </div>
          <div>
            <dt>Offline GPU cluster (100 billion/s)</dt>
            <dd>{crackTime(bits, 1e11)}</dd>
          </div>
        </dl>
      </div>

      <div className="pw-options">
        {mode === "random" ? (
          <>
            <label className="fx-field pw-length">
              <span>
                Length <strong>{options.length}</strong>
              </span>
              <input className="fx-range" type="range" min={6} max={128} value={options.length} onChange={(event) => set("length", Number(event.target.value))} />
            </label>
            <div className="pw-toggles">
              {(
                [
                  ["upper", "A–Z"],
                  ["lower", "a–z"],
                  ["digits", "0–9"],
                  ["symbols", "!@#$"],
                  ["noAmbiguous", "No look-alikes (Il1O0)"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className={`fx-toggle${options[key] ? " is-on" : ""}`}>
                  <input type="checkbox" checked={options[key]} onChange={(event) => set(key, event.target.checked)} />
                  {label}
                </label>
              ))}
            </div>
          </>
        ) : null}

        {mode === "passphrase" ? (
          <>
            <label className="fx-field pw-length">
              <span>
                Words <strong>{options.words}</strong>
              </span>
              <input className="fx-range" type="range" min={3} max={12} value={options.words} onChange={(event) => set("words", Number(event.target.value))} />
            </label>
            <div className="pw-toggles">
              <label className="fx-field pw-sep">
                <span>Separator</span>
                <select value={options.separator} onChange={(event) => set("separator", event.target.value)}>
                  <option value="-">Hyphen (-)</option>
                  <option value=".">Dot (.)</option>
                  <option value="_">Underscore (_)</option>
                  <option value=" ">Space</option>
                  <option value="">None</option>
                </select>
              </label>
              <label className={`fx-toggle${options.capitalize ? " is-on" : ""}`}>
                <input type="checkbox" checked={options.capitalize} onChange={(event) => set("capitalize", event.target.checked)} />
                Capitalize
              </label>
              <label className={`fx-toggle${options.addNumber ? " is-on" : ""}`}>
                <input type="checkbox" checked={options.addNumber} onChange={(event) => set("addNumber", event.target.checked)} />
                Add a number
              </label>
            </div>
            <p className="fx-hint">
              Passphrases are easier to remember and type. Each word is picked at random from {fmt(WORDLIST.length)} words, so 6
              words give about {fmt(Math.round(6 * Math.log2(WORDLIST.length)))} bits – use 7 or more for high-value accounts.
            </p>
          </>
        ) : null}

        {mode === "pin" ? (
          <label className="fx-field pw-length">
            <span>
              Digits <strong>{options.pinLength}</strong>
            </span>
            <input className="fx-range" type="range" min={4} max={12} value={options.pinLength} onChange={(event) => set("pinLength", Number(event.target.value))} />
          </label>
        ) : null}

        <label className="fx-field pw-batch">
          <span>How many</span>
          <select value={batch} onChange={(event) => setBatch(Number(event.target.value))}>
            {[1, 5, 10, 20, 50].map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
      </div>

      {results.length > 1 ? (
        <div className="fx-panel">
          <div className="fx-card-head">
            <h3>{results.length} passwords</h3>
            <div className="pw-actions">
              <CopyButton text={results.join("\n")} label="Copy all" />
              <button type="button" className="fx-copy" onClick={() => downloadTextFile("passwords.txt", results.join("\n"))}>
                Download .txt
              </button>
            </div>
          </div>
          <ol className="pw-list">
            {results.map((value, index) => (
              <li key={`${index}-${value}`}>
                <code>{reveal ? value : "•".repeat(Math.min(value.length, 32))}</code>
                <CopyButton text={value} label="" />
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="fx-panel">
        <h3>How strong is your current password?</h3>
        <p className="fx-hint">Checked on your device only – it is never sent, logged or stored.</p>
        <input
          type="password"
          className="text-input fx-check-input"
          value={check}
          autoComplete="off"
          placeholder="Type a password to test it"
          onChange={(event) => setCheck(event.target.value)}
        />
        {checked && checkedMeter ? (
          <div className="pw-meter">
            <div className="fx-progress">
              <span style={{ width: `${checkedMeter.score}%`, background: checkedMeter.tone }} />
            </div>
            <div className="pw-meter-row">
              <strong style={{ color: checkedMeter.tone }}>{checkedMeter.label}</strong>
              <span>Offline crack estimate: {crackTime(checked.bits, 1e11)}</span>
            </div>
            {checked.warnings.length ? (
              <ul className="pw-warnings">
                {checked.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      <FxPrivacyNote>
        Generated on your device with the Web Crypto API (crypto.getRandomValues) using unbiased sampling. Nothing is sent or saved.
      </FxPrivacyNote>
    </section>
  );
}
