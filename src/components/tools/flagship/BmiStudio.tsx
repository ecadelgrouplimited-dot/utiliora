"use client";

import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { CopyButton, FxPrivacyNote, FxStat, Segmented, fmt, parseNum } from "./fx";

type Units = "metric" | "imperial";
type Scale = "who" | "asian";

interface Band {
  label: string;
  min: number;
  max: number;
  color: string;
  note: string;
}

/** WHO adult bands. The Asian scale uses WHO's 2004 public-health action points (23 / 27.5). */
const BANDS: Record<Scale, Band[]> = {
  who: [
    { label: "Underweight", min: 0, max: 18.5, color: "#38bdf8", note: "Below the healthy range." },
    { label: "Healthy weight", min: 18.5, max: 25, color: "#22c55e", note: "Within the healthy range." },
    { label: "Overweight", min: 25, max: 30, color: "#f59e0b", note: "Above the healthy range." },
    { label: "Obesity class I", min: 30, max: 35, color: "#f97316", note: "Raised health risk." },
    { label: "Obesity class II", min: 35, max: 40, color: "#ef4444", note: "High health risk." },
    { label: "Obesity class III", min: 40, max: Infinity, color: "#b91c1c", note: "Very high health risk." },
  ],
  asian: [
    { label: "Underweight", min: 0, max: 18.5, color: "#38bdf8", note: "Below the healthy range." },
    { label: "Healthy weight", min: 18.5, max: 23, color: "#22c55e", note: "Within the healthy range." },
    { label: "Increased risk", min: 23, max: 27.5, color: "#f59e0b", note: "Overweight on Asian cut-offs." },
    { label: "High risk", min: 27.5, max: Infinity, color: "#ef4444", note: "Obesity on Asian cut-offs." },
  ],
};

const GAUGE_MIN = 12;
const GAUGE_MAX = 42;

function polar(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 180) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, from: number, to: number) {
  const start = polar(cx, cy, r, from);
  const end = polar(cx, cy, r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y}`;
}

const toAngle = (bmi: number) => ((Math.max(GAUGE_MIN, Math.min(GAUGE_MAX, bmi)) - GAUGE_MIN) / (GAUGE_MAX - GAUGE_MIN)) * 180;

function Gauge({ bmi, bands }: { bmi: number; bands: Band[] }) {
  const cx = 150;
  const cy = 150;
  const r = 118;
  const valid = Number.isFinite(bmi);
  const needle = polar(cx, cy, r - 26, valid ? toAngle(bmi) : 0);
  return (
    <svg className="fx-gauge" viewBox="0 0 300 175" role="img" aria-label={valid ? `BMI gauge showing ${fmt(bmi, true)}` : "BMI gauge"}>
      {bands.map((band) => {
        const from = toAngle(Math.max(band.min, GAUGE_MIN));
        const to = toAngle(Math.min(band.max, GAUGE_MAX));
        if (to <= from) return null;
        return <path key={band.label} d={arcPath(cx, cy, r, from + 0.8, to - 0.8)} stroke={band.color} strokeWidth="22" fill="none" strokeLinecap="butt" />;
      })}
      {[18.5, 25, 30, 35, 40].map((tick) => {
        const p = polar(cx, cy, r + 20, toAngle(tick));
        return (
          <text key={tick} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle" className="fx-gauge-tick">
            {tick}
          </text>
        );
      })}
      {valid ? (
        <g className="fx-gauge-needle">
          <line x1={cx} y1={cy} x2={needle.x} y2={needle.y} strokeWidth="5" strokeLinecap="round" />
          <circle cx={cx} cy={cy} r="10" />
        </g>
      ) : null}
    </svg>
  );
}

export function BmiStudio() {
  const [units, setUnits] = useState<Units>("metric");
  const [scale, setScale] = useState<Scale>("who");
  const [cm, setCm] = useState("175");
  const [kg, setKg] = useState("72");
  const [ft, setFt] = useState("5");
  const [inch, setInch] = useState("9");
  const [lb, setLb] = useState("160");
  const [tracked, setTracked] = useState(false);

  const heightM = units === "metric" ? parseNum(cm) / 100 : (parseNum(ft) * 12 + (parseNum(inch) || 0)) * 0.0254;
  const weightKg = units === "metric" ? parseNum(kg) : parseNum(lb) * 0.45359237;
  const valid = heightM > 0.5 && heightM < 2.8 && weightKg > 2 && weightKg < 650;
  const bmi = valid ? weightKg / (heightM * heightM) : Number.NaN;

  const bands = BANDS[scale];
  const band = valid ? bands.find((item) => bmi >= item.min && bmi < item.max) ?? bands[bands.length - 1] : null;
  const healthy = bands[1];
  const healthyMinKg = healthy.min * heightM * heightM;
  const healthyMaxKg = healthy.max * heightM * heightM;

  const toDisplay = (valueKg: number) => (units === "metric" ? `${fmt(valueKg, true)} kg` : `${fmt(valueKg / 0.45359237, true)} lb`);

  const guidance = !valid
    ? ""
    : weightKg < healthyMinKg
      ? `Gaining about ${toDisplay(healthyMinKg - weightKg)} would reach the healthy range.`
      : weightKg >= healthyMaxKg
        ? `Losing about ${toDisplay(weightKg - healthyMaxKg + 0.1)} would reach the healthy range.`
        : "You are inside the healthy range for your height.";

  const touch = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    if (!tracked) {
      setTracked(true);
      trackEvent("bmi_studio_use");
    }
  };

  const summary = valid && band ? `BMI ${fmt(bmi, true)} – ${band.label}` : "";

  return (
    <section className="tool-surface fx-studio" aria-label="BMI calculator">
      <div className="fx-split">
        <div className="fx-inputs">
          <Segmented
            label="Units"
            value={units}
            onChange={touch(setUnits)}
            options={[
              { value: "metric", label: "Metric (cm, kg)" },
              { value: "imperial", label: "Imperial (ft, lb)" },
            ]}
          />

          {units === "metric" ? (
            <>
              <label className="fx-field">
                <span>Height</span>
                <div className="fx-input-wrap">
                  <input inputMode="decimal" value={cm} onChange={(event) => touch(setCm)(event.target.value)} />
                  <em>cm</em>
                </div>
                <input className="fx-range" type="range" min={120} max={220} value={Number(cm) || 0} onChange={(event) => touch(setCm)(event.target.value)} aria-label="Height slider" />
              </label>
              <label className="fx-field">
                <span>Weight</span>
                <div className="fx-input-wrap">
                  <input inputMode="decimal" value={kg} onChange={(event) => touch(setKg)(event.target.value)} />
                  <em>kg</em>
                </div>
                <input className="fx-range" type="range" min={30} max={200} value={Number(kg) || 0} onChange={(event) => touch(setKg)(event.target.value)} aria-label="Weight slider" />
              </label>
            </>
          ) : (
            <>
              <div className="fx-field">
                <span>Height</span>
                <div className="fx-input-row">
                  <div className="fx-input-wrap">
                    <input inputMode="numeric" aria-label="Feet" value={ft} onChange={(event) => touch(setFt)(event.target.value)} />
                    <em>ft</em>
                  </div>
                  <div className="fx-input-wrap">
                    <input inputMode="decimal" aria-label="Inches" value={inch} onChange={(event) => touch(setInch)(event.target.value)} />
                    <em>in</em>
                  </div>
                </div>
              </div>
              <label className="fx-field">
                <span>Weight</span>
                <div className="fx-input-wrap">
                  <input inputMode="decimal" value={lb} onChange={(event) => touch(setLb)(event.target.value)} />
                  <em>lb</em>
                </div>
                <input className="fx-range" type="range" min={66} max={440} value={Number(lb) || 0} onChange={(event) => touch(setLb)(event.target.value)} aria-label="Weight slider" />
              </label>
            </>
          )}

          <div className="fx-field">
            <span>Category scale</span>
            <Segmented
              label="Category scale"
              value={scale}
              onChange={touch(setScale)}
              options={[
                { value: "who", label: "WHO standard" },
                { value: "asian", label: "Asian adults" },
              ]}
            />
            <small className="fx-hint">
              WHO suggests lower action points for many Asian populations, where health risks rise at a lower BMI.
            </small>
          </div>
        </div>

        <div className="fx-output" aria-live="polite">
          <Gauge bmi={bmi} bands={bands} />
          <div className="fx-bmi-readout">
            <span className="fx-result-label">Your BMI</span>
            <strong className="fx-bmi-value" style={band ? { color: band.color } : undefined}>
              {valid ? fmt(bmi, true) : "—"}
            </strong>
            {band ? (
              <span className="fx-badge" style={{ background: band.color }}>
                {band.label}
              </span>
            ) : (
              <span className="fx-hint">Enter a realistic height and weight.</span>
            )}
            {summary ? <CopyButton text={summary} label="Copy result" /> : null}
          </div>
          {valid ? <p className="fx-sentence">{guidance}</p> : null}
        </div>
      </div>

      {valid ? (
        <div className="fx-stats">
          <FxStat label="Healthy weight for your height" value={`${toDisplay(healthyMinKg)} – ${toDisplay(healthyMaxKg)}`} accent />
          <FxStat label="BMI Prime" value={fmt(bmi / 25, true)} hint="BMI ÷ 25. Under 1.0 is below the overweight line." />
          <FxStat label="Ponderal index" value={`${fmt(weightKg / heightM ** 3, true)} kg/m³`} hint="Scales better for very tall or short people." />
          <FxStat label="Height · weight" value={`${fmt(heightM * 100, true)} cm · ${fmt(weightKg, true)} kg`} />
        </div>
      ) : null}

      <div className="fx-panel">
        <h3>BMI categories {scale === "asian" ? "(Asian adults)" : "(WHO adults)"}</h3>
        <table className="fx-table">
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">BMI range</th>
              <th scope="col">Weight range at your height</th>
            </tr>
          </thead>
          <tbody>
            {bands.map((item) => (
              <tr key={item.label} className={band?.label === item.label ? "is-current" : undefined}>
                <td>
                  <span className="fx-dot" style={{ background: item.color }} /> {item.label}
                </td>
                <td>{item.max === Infinity ? `${item.min} and above` : item.min === 0 ? `Below ${item.max}` : `${item.min} – ${fmt(item.max - 0.1, true)}`}</td>
                <td>
                  {valid
                    ? item.max === Infinity
                      ? `${toDisplay(item.min * heightM * heightM)}+`
                      : item.min === 0
                        ? `Under ${toDisplay(item.max * heightM * heightM)}`
                        : `${toDisplay(item.min * heightM * heightM)} – ${toDisplay(item.max * heightM * heightM)}`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="fx-hint">
          BMI is a screening measure for adults aged 20+. It does not separate muscle from fat, so athletes may read high. Children
          and teens are assessed with age- and sex-specific growth percentiles. This is not medical advice.
        </p>
      </div>

      <FxPrivacyNote>Calculated entirely in your browser. Your height and weight are never sent or stored.</FxPrivacyNote>
    </section>
  );
}
