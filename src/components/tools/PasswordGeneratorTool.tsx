"use client";

import {
  useState,
} from "react";
import {
  Copy,
  Download,
  Sparkles,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  clampScore,
  copyTextToClipboard,
  downloadTextFile,
  formatNumericValue,
} from "./shared";

export function PasswordGeneratorTool() {
  const [length, setLength] = useState(16);
  const [includeUppercase, setIncludeUppercase] = useState(true);
  const [includeLowercase, setIncludeLowercase] = useState(true);
  const [includeNumbers, setIncludeNumbers] = useState(true);
  const [includeSymbols, setIncludeSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(true);
  const [batchSize, setBatchSize] = useState(1);
  const [passwords, setPasswords] = useState<string[]>([]);
  const [status, setStatus] = useState("");

  const pickRandomChar = (chars: string): string => {
    if (!chars.length) return "";
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    return chars[random[0] % chars.length];
  };

  const generate = () => {
    const uppercase = excludeAmbiguous ? "ABCDEFGHJKLMNPQRSTUVWXYZ" : "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const lowercase = excludeAmbiguous ? "abcdefghijkmnopqrstuvwxyz" : "abcdefghijklmnopqrstuvwxyz";
    const numbers = excludeAmbiguous ? "23456789" : "0123456789";
    const symbols = "!@#$%^&*()_+-=?.";
    const sets: string[] = [];
    if (includeUppercase) sets.push(uppercase);
    if (includeLowercase) sets.push(lowercase);
    if (includeNumbers) sets.push(numbers);
    if (includeSymbols) sets.push(symbols);

    if (!sets.length) {
      setStatus("Enable at least one character set.");
      return;
    }

    const chosenLength = Math.min(64, Math.max(8, length));
    const chosenBatchSize = Math.min(20, Math.max(1, batchSize));
    const allChars = sets.join("");
    const generated = Array.from({ length: chosenBatchSize }, () => {
      const requiredChars = sets.map((set) => pickRandomChar(set));
      const resultChars = [...requiredChars];
      while (resultChars.length < chosenLength) {
        resultChars.push(pickRandomChar(allChars));
      }
      for (let index = resultChars.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [resultChars[index], resultChars[swapIndex]] = [resultChars[swapIndex], resultChars[index]];
      }
      return resultChars.join("");
    });

    setPasswords(generated);
    setStatus(`Generated ${generated.length} password${generated.length === 1 ? "" : "s"}.`);
    trackEvent("tool_generate_password", { length: chosenLength, batchSize: chosenBatchSize, sets: sets.length });
  };

  const charsetSize =
    (includeUppercase ? (excludeAmbiguous ? 24 : 26) : 0) +
    (includeLowercase ? (excludeAmbiguous ? 24 : 26) : 0) +
    (includeNumbers ? (excludeAmbiguous ? 8 : 10) : 0) +
    (includeSymbols ? 15 : 0);
  const entropyBits = charsetSize > 0 ? Math.log2(charsetSize) * Math.min(64, Math.max(8, length)) : 0;
  const strengthScore = Math.round(clampScore((entropyBits / 120) * 100, 0, 100));
  const strengthLabel = strengthScore >= 80 ? "Very strong" : strengthScore >= 60 ? "Strong" : strengthScore >= 40 ? "Fair" : "Weak";

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Sparkles}
        title="Password generator"
        subtitle="Create high-entropy single or batch passwords with tuned character rules."
      />
      <div className="field-grid">
        <label className="field">
          <span>Length</span>
          <input
            type="number"
            min={8}
            max={64}
            value={length}
            onChange={(event) => setLength(Number(event.target.value))}
          />
        </label>
        <label className="field">
          <span>Batch size</span>
          <input
            type="number"
            min={1}
            max={20}
            value={batchSize}
            onChange={(event) => setBatchSize(Number(event.target.value))}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={includeUppercase}
            onChange={(event) => setIncludeUppercase(event.target.checked)}
          />
          Include uppercase
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={includeLowercase}
            onChange={(event) => setIncludeLowercase(event.target.checked)}
          />
          Include lowercase
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={includeNumbers}
            onChange={(event) => setIncludeNumbers(event.target.checked)}
          />
          Include numbers
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={includeSymbols}
            onChange={(event) => setIncludeSymbols(event.target.checked)}
          />
          Include symbols
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={excludeAmbiguous}
            onChange={(event) => setExcludeAmbiguous(event.target.checked)}
          />
          Exclude ambiguous chars (O/0/l/1)
        </label>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" onClick={generate}>
          Generate password
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const first = passwords[0] ?? "";
            const ok = await copyTextToClipboard(first);
            setStatus(ok ? "Primary password copied." : "Generate a password first.");
          }}
        >
          <Copy size={15} />
          Copy first
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(passwords.join("\n"));
            setStatus(ok ? "All passwords copied." : "Generate passwords first.");
          }}
        >
          <Copy size={15} />
          Copy all
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("generated-passwords.txt", passwords.join("\n"))}
        >
          <Download size={15} />
          Download
        </button>
      </div>
      <ResultList
        rows={[
          { label: "Charset size", value: formatNumericValue(charsetSize) },
          { label: "Estimated entropy", value: `${entropyBits.toFixed(1)} bits` },
          { label: "Strength score", value: `${strengthScore}/100 (${strengthLabel})` },
          { label: "Generated", value: `${passwords.length}` },
        ]}
      />
      <label className="field">
        <span>Primary password</span>
        <input type="text" value={passwords[0] ?? ""} readOnly />
      </label>
      {passwords.length > 1 ? (
        <div className="mini-panel">
          <h3>Batch output</h3>
          <ul className="plain-list">
            {passwords.map((value, index) => (
              <li key={`${value}-${index}`}>
                {index + 1}. <code>{value}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
