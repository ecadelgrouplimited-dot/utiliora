"use client";

import { useState, type ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";
import { CopyButton, FxPrivacyNote, NumField, Segmented, fmt, parseNum } from "./fx";

interface CardProps {
  id: string;
  title: string;
  question: ReactNode;
  result: string;
  resultLabel?: string;
  sentence: string;
  formula: string;
  tone?: "up" | "down" | "neutral";
  visual?: ReactNode;
}

function CalcCard({ id, title, question, result, resultLabel, sentence, formula, tone = "neutral", visual }: CardProps) {
  const ready = result !== "—";
  return (
    <article className={`fx-card fx-tone-${tone}`} aria-labelledby={`${id}-title`}>
      <header className="fx-card-head">
        <h3 id={`${id}-title`}>{title}</h3>
        <CopyButton text={ready ? result.replace(/[^\d.,%\-+]/g, "") : ""} />
      </header>
      <div className="fx-question">{question}</div>
      <div className="fx-result" aria-live="polite">
        {resultLabel ? <span className="fx-result-label">{resultLabel}</span> : null}
        <output className="fx-result-value">{result}</output>
      </div>
      {visual}
      <p className="fx-sentence">{ready ? sentence : "Enter numbers to see the answer."}</p>
      <p className="fx-formula">
        <span>Formula</span> <code>{formula}</code>
      </p>
    </article>
  );
}

function Bar({ percent }: { percent: number }) {
  if (!Number.isFinite(percent)) return null;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="fx-bar" role="img" aria-label={`${fmt(percent, true)} percent`}>
      <span style={{ width: `${clamped}%` }} />
      {percent > 100 ? <em>+{fmt(percent - 100, true)}% over</em> : null}
    </div>
  );
}

const QUICK = [1, 5, 10, 15, 20, 25, 30, 50, 75];

export function PercentageStudio() {
  // 1. X% of Y
  const [ofPct, setOfPct] = useState("20");
  const [ofBase, setOfBase] = useState("250");
  // 2. X is what % of Y
  const [whatPart, setWhatPart] = useState("45");
  const [whatWhole, setWhatWhole] = useState("180");
  // 3. % change A → B
  const [chFrom, setChFrom] = useState("120");
  const [chTo, setChTo] = useState("156");
  // 4. increase / decrease Y by X%
  const [adjMode, setAdjMode] = useState<"increase" | "decrease">("increase");
  const [adjBase, setAdjBase] = useState("80");
  const [adjPct, setAdjPct] = useState("15");
  // 5. X is P% of what?
  const [revPart, setRevPart] = useState("30");
  const [revPct, setRevPct] = useState("12");
  // 6. % difference between A and B
  const [diffA, setDiffA] = useState("40");
  const [diffB, setDiffB] = useState("50");

  const [tracked, setTracked] = useState(false);
  const touch = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    if (!tracked) {
      setTracked(true);
      trackEvent("percentage_studio_use");
    }
  };

  const a1 = parseNum(ofPct);
  const b1 = parseNum(ofBase);
  const r1 = (a1 / 100) * b1;

  const a2 = parseNum(whatPart);
  const b2 = parseNum(whatWhole);
  const r2 = b2 === 0 ? Number.NaN : (a2 / b2) * 100;

  const a3 = parseNum(chFrom);
  const b3 = parseNum(chTo);
  const r3 = a3 === 0 ? Number.NaN : ((b3 - a3) / Math.abs(a3)) * 100;
  const tone3 = !Number.isFinite(r3) || r3 === 0 ? "neutral" : r3 > 0 ? "up" : "down";

  const a4 = parseNum(adjBase);
  const p4 = parseNum(adjPct);
  const delta4 = (a4 * p4) / 100;
  const r4 = adjMode === "increase" ? a4 + delta4 : a4 - delta4;

  const a5 = parseNum(revPart);
  const p5 = parseNum(revPct);
  const r5 = p5 === 0 ? Number.NaN : a5 / (p5 / 100);

  const a6 = parseNum(diffA);
  const b6 = parseNum(diffB);
  const mean6 = (a6 + b6) / 2;
  const r6 = mean6 === 0 ? Number.NaN : (Math.abs(a6 - b6) / Math.abs(mean6)) * 100;

  const pct = (value: number) => (Number.isFinite(value) ? `${fmt(value)}%` : "—");
  const num = (value: number) => (Number.isFinite(value) ? fmt(value) : "—");

  return (
    <section className="tool-surface fx-studio" aria-label="Percentage calculators">
      <div className="fx-studio-intro">
        <p>
          <strong>Six percentage calculators, all live.</strong> Type in any box – every answer updates instantly with the formula
          and a plain-English explanation.
        </p>
      </div>

      <div className="fx-grid">
        <CalcCard
          id="pc-of"
          title="Percent of a number"
          question={
            <>
              What is <NumField label="Percent" value={ofPct} onChange={touch(setOfPct)} suffix="%" width="4ch" /> of{" "}
              <NumField label="Number" value={ofBase} onChange={touch(setOfBase)} />?
            </>
          }
          result={num(r1)}
          sentence={`${fmt(a1)}% of ${fmt(b1)} is ${fmt(r1)}.`}
          formula={`${fmt(a1)} ÷ 100 × ${fmt(b1)} = ${fmt(r1)}`}
          visual={<Bar percent={a1} />}
        />

        <CalcCard
          id="pc-what"
          title="What percent is it?"
          question={
            <>
              <NumField label="Part" value={whatPart} onChange={touch(setWhatPart)} /> is what % of{" "}
              <NumField label="Whole" value={whatWhole} onChange={touch(setWhatWhole)} />?
            </>
          }
          result={pct(r2)}
          sentence={`${fmt(a2)} is ${fmt(r2)}% of ${fmt(b2)}.`}
          formula={`${fmt(a2)} ÷ ${fmt(b2)} × 100 = ${fmt(r2)}%`}
          visual={<Bar percent={r2} />}
        />

        <CalcCard
          id="pc-change"
          title="Percentage change"
          tone={tone3}
          question={
            <>
              From <NumField label="Old value" value={chFrom} onChange={touch(setChFrom)} /> to{" "}
              <NumField label="New value" value={chTo} onChange={touch(setChTo)} />
            </>
          }
          resultLabel={tone3 === "up" ? "Increase" : tone3 === "down" ? "Decrease" : undefined}
          result={Number.isFinite(r3) ? `${r3 > 0 ? "+" : ""}${fmt(r3)}%` : "—"}
          sentence={`Going from ${fmt(a3)} to ${fmt(b3)} is a ${fmt(Math.abs(r3))}% ${r3 >= 0 ? "increase" : "decrease"} (a change of ${b3 - a3 >= 0 ? "+" : ""}${fmt(b3 - a3)}).`}
          formula={`(${fmt(b3)} − ${fmt(a3)}) ÷ |${fmt(a3)}| × 100 = ${fmt(r3)}%`}
        />

        <CalcCard
          id="pc-adjust"
          title="Add or subtract a percentage"
          tone={adjMode === "increase" ? "up" : "down"}
          question={
            <>
              <Segmented
                label="Direction"
                value={adjMode}
                onChange={(value) => setAdjMode(value)}
                options={[
                  { value: "increase", label: "Increase" },
                  { value: "decrease", label: "Decrease" },
                ]}
              />{" "}
              <NumField label="Starting value" value={adjBase} onChange={touch(setAdjBase)} /> by{" "}
              <NumField label="Percent" value={adjPct} onChange={touch(setAdjPct)} suffix="%" width="4ch" />
            </>
          }
          result={num(r4)}
          sentence={`${adjMode === "increase" ? "Increasing" : "Decreasing"} ${fmt(a4)} by ${fmt(p4)}% gives ${fmt(r4)} (${adjMode === "increase" ? "+" : "−"}${fmt(Math.abs(delta4))}).`}
          formula={`${fmt(a4)} × (1 ${adjMode === "increase" ? "+" : "−"} ${fmt(p4)} ÷ 100) = ${fmt(r4)}`}
        />

        <CalcCard
          id="pc-reverse"
          title="Find the original (reverse %)"
          question={
            <>
              <NumField label="Known amount" value={revPart} onChange={touch(setRevPart)} /> is{" "}
              <NumField label="Percent" value={revPct} onChange={touch(setRevPct)} suffix="%" width="4ch" /> of what?
            </>
          }
          result={num(r5)}
          sentence={`${fmt(a5)} is ${fmt(p5)}% of ${fmt(r5)}.`}
          formula={`${fmt(a5)} ÷ (${fmt(p5)} ÷ 100) = ${fmt(r5)}`}
        />

        <CalcCard
          id="pc-diff"
          title="Percentage difference"
          question={
            <>
              Between <NumField label="Value A" value={diffA} onChange={touch(setDiffA)} /> and{" "}
              <NumField label="Value B" value={diffB} onChange={touch(setDiffB)} />
            </>
          }
          result={pct(r6)}
          sentence={`${fmt(a6)} and ${fmt(b6)} differ by ${fmt(r6)}% relative to their average (${fmt(mean6)}).`}
          formula={`|${fmt(a6)} − ${fmt(b6)}| ÷ ((${fmt(a6)} + ${fmt(b6)}) ÷ 2) × 100 = ${fmt(r6)}%`}
        />
      </div>

      {Number.isFinite(b1) ? (
        <div className="fx-panel">
          <h3>Quick percentages of {fmt(b1)}</h3>
          <div className="fx-quick">
            {QUICK.map((p) => (
              <button key={p} type="button" className="fx-quick-cell" onClick={() => setOfPct(String(p))}>
                <span>{p}%</span>
                <strong>{fmt((p / 100) * b1)}</strong>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="fx-panel fx-callout">
        <h3>Percentage change vs. percentage difference</h3>
        <p>
          Use <strong>percentage change</strong> when one value is the starting point – prices, salaries, traffic. Use{" "}
          <strong>percentage difference</strong> when neither value is the reference, such as comparing two shops or two
          measurements. And remember: a 50% drop followed by a 50% rise does not get you back where you started (100 → 50 → 75).
        </p>
      </div>

      <FxPrivacyNote>All calculations run in your browser. Nothing you type is sent or stored.</FxPrivacyNote>
    </section>
  );
}
