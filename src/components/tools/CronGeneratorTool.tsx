"use client";

import {
  useMemo,
  useState,
} from "react";
import {
  Copy,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  ResultList,
  ToolHeading,
  copyTextToClipboard,
} from "./shared";

interface CronParts {
  minute: string;
  hour: string;
  dayOfMonth: string;
  month: string;
  dayOfWeek: string;
}

interface CronPreset {
  label: string;
  values: CronParts;
}

const CRON_PRESETS: CronPreset[] = [
  { label: "Every minute", values: { minute: "*", hour: "*", dayOfMonth: "*", month: "*", dayOfWeek: "*" } },
  { label: "Every 15 minutes", values: { minute: "*/15", hour: "*", dayOfMonth: "*", month: "*", dayOfWeek: "*" } },
  { label: "Daily at 09:00", values: { minute: "0", hour: "9", dayOfMonth: "*", month: "*", dayOfWeek: "*" } },
  { label: "Weekdays 09:00", values: { minute: "0", hour: "9", dayOfMonth: "*", month: "*", dayOfWeek: "1-5" } },
  { label: "Monthly at midnight", values: { minute: "0", hour: "0", dayOfMonth: "1", month: "*", dayOfWeek: "*" } },
];

const DAY_NAME_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function normalizeCronField(field: string): string {
  return field.trim() || "*";
}

function parseCronNumericToken(
  token: string,
  min: number,
  max: number,
  allowDayOfWeekSeven = false,
): number | null {
  const parsed = Number.parseInt(token, 10);
  if (!Number.isInteger(parsed)) return null;
  if (allowDayOfWeekSeven && parsed === 7) return 0;
  if (parsed < min || parsed > max) return null;
  return parsed;
}

function parseCronRange(
  token: string,
  min: number,
  max: number,
  allowDayOfWeekSeven = false,
): { start: number; end: number } | null {
  const [rawStart, rawEnd] = token.split("-");
  if (!rawStart || !rawEnd) return null;
  const start = parseCronNumericToken(rawStart, min, max, allowDayOfWeekSeven);
  const end = parseCronNumericToken(rawEnd, min, max, allowDayOfWeekSeven);
  if (start === null || end === null || start > end) return null;
  return { start, end };
}

function doesCronPartMatch(
  part: string,
  value: number,
  min: number,
  max: number,
  allowDayOfWeekSeven = false,
): boolean {
  const clean = part.trim();
  if (!clean) return false;
  if (clean === "*") return true;

  if (clean.includes("/")) {
    const [base, stepToken] = clean.split("/");
    const step = Number.parseInt(stepToken, 10);
    if (!Number.isInteger(step) || step <= 0) return false;

    let start = min;
    let end = max;

    if (base !== "*") {
      if (base.includes("-")) {
        const range = parseCronRange(base, min, max, allowDayOfWeekSeven);
        if (!range) return false;
        start = range.start;
        end = range.end;
      } else {
        const numericBase = parseCronNumericToken(base, min, max, allowDayOfWeekSeven);
        if (numericBase === null) return false;
        start = numericBase;
        end = max;
      }
    }

    if (value < start || value > end) return false;
    return (value - start) % step === 0;
  }

  if (clean.includes("-")) {
    const range = parseCronRange(clean, min, max, allowDayOfWeekSeven);
    if (!range) return false;
    return value >= range.start && value <= range.end;
  }

  const direct = parseCronNumericToken(clean, min, max, allowDayOfWeekSeven);
  return direct !== null && value === direct;
}

function matchesCronField(
  field: string,
  value: number,
  min: number,
  max: number,
  allowDayOfWeekSeven = false,
): boolean {
  const normalized = normalizeCronField(field);
  if (normalized === "*") return true;
  return normalized.split(",").some((part) => doesCronPartMatch(part, value, min, max, allowDayOfWeekSeven));
}

function validateCronField(
  label: string,
  field: string,
  min: number,
  max: number,
  allowDayOfWeekSeven = false,
): string | null {
  const normalized = normalizeCronField(field);
  if (!/^[0-9*\/,\-]+$/.test(normalized)) {
    return `${label} supports digits, '*', ',', '-', '/'.`;
  }

  const parts = normalized.split(",");
  for (const partRaw of parts) {
    const part = partRaw.trim();
    if (!part) return `${label} contains an empty token.`;
    if (part === "*") continue;

    if (part.includes("/")) {
      const [base, stepToken] = part.split("/");
      const step = Number.parseInt(stepToken, 10);
      if (!Number.isInteger(step) || step <= 0) {
        return `${label} step value must be a positive integer.`;
      }
      if (base !== "*") {
        if (base.includes("-")) {
          if (!parseCronRange(base, min, max, allowDayOfWeekSeven)) return `${label} range '${base}' is invalid.`;
        } else if (parseCronNumericToken(base, min, max, allowDayOfWeekSeven) === null) {
          return `${label} value '${base}' is out of range.`;
        }
      }
      continue;
    }

    if (part.includes("-")) {
      if (!parseCronRange(part, min, max, allowDayOfWeekSeven)) return `${label} range '${part}' is invalid.`;
      continue;
    }

    if (parseCronNumericToken(part, min, max, allowDayOfWeekSeven) === null) {
      return `${label} value '${part}' is out of range (${min}-${max}${allowDayOfWeekSeven ? ", Sunday can be 7" : ""}).`;
    }
  }

  return null;
}

function cronMatchesDate(parts: CronParts, date: Date): boolean {
  const minuteMatch = matchesCronField(parts.minute, date.getMinutes(), 0, 59);
  const hourMatch = matchesCronField(parts.hour, date.getHours(), 0, 23);
  const monthMatch = matchesCronField(parts.month, date.getMonth() + 1, 1, 12);
  const domMatch = matchesCronField(parts.dayOfMonth, date.getDate(), 1, 31);
  const dowMatch = matchesCronField(parts.dayOfWeek, date.getDay(), 0, 6, true);
  const domAny = normalizeCronField(parts.dayOfMonth) === "*";
  const dowAny = normalizeCronField(parts.dayOfWeek) === "*";
  const dayMatch = domAny && dowAny ? true : domAny ? dowMatch : dowAny ? domMatch : domMatch || dowMatch;

  return minuteMatch && hourMatch && monthMatch && dayMatch;
}

function getNextCronRunDates(parts: CronParts, count = 5): Date[] {
  const output: Date[] = [];
  const now = new Date();
  const cursor = new Date(now);
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const maxIterations = 525_600 * 3;
  for (let index = 0; index < maxIterations && output.length < count; index += 1) {
    if (cronMatchesDate(parts, cursor)) {
      output.push(new Date(cursor));
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }

  return output;
}

function summarizeCronExpression(parts: CronParts): string {
  const minute = normalizeCronField(parts.minute);
  const hour = normalizeCronField(parts.hour);
  const dom = normalizeCronField(parts.dayOfMonth);
  const month = normalizeCronField(parts.month);
  const dow = normalizeCronField(parts.dayOfWeek);

  if (minute === "*" && hour === "*" && dom === "*" && month === "*" && dow === "*") {
    return "Runs every minute.";
  }

  const stepMinuteMatch = minute.match(/^\*\/(\d+)$/);
  if (stepMinuteMatch && hour === "*" && dom === "*" && month === "*" && dow === "*") {
    return `Runs every ${stepMinuteMatch[1]} minutes.`;
  }

  const minuteValue = Number.parseInt(minute, 10);
  const hourValue = Number.parseInt(hour, 10);
  if (
    Number.isInteger(minuteValue) &&
    minuteValue >= 0 &&
    minuteValue <= 59 &&
    hour === "*" &&
    dom === "*" &&
    month === "*" &&
    dow === "*"
  ) {
    return `Runs at minute ${minuteValue} of every hour.`;
  }

  if (
    Number.isInteger(minuteValue) &&
    Number.isInteger(hourValue) &&
    minuteValue >= 0 &&
    minuteValue <= 59 &&
    hourValue >= 0 &&
    hourValue <= 23 &&
    dom === "*" &&
    month === "*" &&
    dow === "*"
  ) {
    return `Runs daily at ${hourValue.toString().padStart(2, "0")}:${minuteValue.toString().padStart(2, "0")} (local time).`;
  }

  if (
    Number.isInteger(minuteValue) &&
    Number.isInteger(hourValue) &&
    minuteValue >= 0 &&
    minuteValue <= 59 &&
    hourValue >= 0 &&
    hourValue <= 23 &&
    dom === "*" &&
    month === "*" &&
    /^\d$/.test(dow)
  ) {
    const dayIndex = Number.parseInt(dow, 10) % 7;
    return `Runs every ${DAY_NAME_SHORT[dayIndex]} at ${hourValue.toString().padStart(2, "0")}:${minuteValue.toString().padStart(2, "0")} (local time).`;
  }

  return "Custom schedule: review generated run previews below.";
}

export function CronGeneratorTool() {
  const [minute, setMinute] = useState("0");
  const [hour, setHour] = useState("*");
  const [dayOfMonth, setDayOfMonth] = useState("*");
  const [month, setMonth] = useState("*");
  const [dayOfWeek, setDayOfWeek] = useState("*");
  const [status, setStatus] = useState("");

  const cronParts = useMemo(
    () => ({
      minute: normalizeCronField(minute),
      hour: normalizeCronField(hour),
      dayOfMonth: normalizeCronField(dayOfMonth),
      month: normalizeCronField(month),
      dayOfWeek: normalizeCronField(dayOfWeek),
    }),
    [dayOfMonth, dayOfWeek, hour, minute, month],
  );

  const cron = `${cronParts.minute} ${cronParts.hour} ${cronParts.dayOfMonth} ${cronParts.month} ${cronParts.dayOfWeek}`;
  const validationErrors = useMemo(
    () =>
      [
        validateCronField("Minute", cronParts.minute, 0, 59),
        validateCronField("Hour", cronParts.hour, 0, 23),
        validateCronField("Day of month", cronParts.dayOfMonth, 1, 31),
        validateCronField("Month", cronParts.month, 1, 12),
        validateCronField("Day of week", cronParts.dayOfWeek, 0, 6, true),
      ].filter((error): error is string => Boolean(error)),
    [cronParts.dayOfMonth, cronParts.dayOfWeek, cronParts.hour, cronParts.minute, cronParts.month],
  );
  const summary = useMemo(
    () => (validationErrors.length === 0 ? summarizeCronExpression(cronParts) : "Fix field errors to generate schedule preview."),
    [cronParts, validationErrors.length],
  );
  const nextRuns = useMemo(
    () => (validationErrors.length === 0 ? getNextCronRunDates(cronParts, 5) : []),
    [cronParts, validationErrors.length],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={RefreshCw}
        title="Cron expression generator"
        subtitle="Build cron jobs with validation, natural-language summary, and next-run simulation."
      />
      <div className="preset-row">
        <span className="supporting-text">Presets:</span>
        {CRON_PRESETS.map((preset) => (
          <button
            key={preset.label}
            className="chip-button"
            type="button"
            onClick={() => {
              setMinute(preset.values.minute);
              setHour(preset.values.hour);
              setDayOfMonth(preset.values.dayOfMonth);
              setMonth(preset.values.month);
              setDayOfWeek(preset.values.dayOfWeek);
              setStatus(`Applied preset: ${preset.label}`);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="field-grid">
        <label className="field">
          <span>Minute (0-59)</span>
          <input value={minute} onChange={(event) => setMinute(event.target.value)} />
        </label>
        <label className="field">
          <span>Hour (0-23)</span>
          <input value={hour} onChange={(event) => setHour(event.target.value)} />
        </label>
        <label className="field">
          <span>Day of month (1-31)</span>
          <input value={dayOfMonth} onChange={(event) => setDayOfMonth(event.target.value)} />
        </label>
        <label className="field">
          <span>Month (1-12)</span>
          <input value={month} onChange={(event) => setMonth(event.target.value)} />
        </label>
        <label className="field">
          <span>Day of week (0-6, 7=Sun)</span>
          <input value={dayOfWeek} onChange={(event) => setDayOfWeek(event.target.value)} />
        </label>
      </div>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(cron);
            setStatus(ok ? "Cron expression copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy expression
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setMinute("0");
            setHour("*");
            setDayOfMonth("*");
            setMonth("*");
            setDayOfWeek("*");
            setStatus("Reset cron fields to defaults.");
          }}
        >
          <Trash2 size={15} />
          Reset
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          { label: "Cron expression", value: cron },
          { label: "Schedule summary", value: summary },
          { label: "Timezone", value: Intl.DateTimeFormat().resolvedOptions().timeZone || "Local" },
        ]}
      />
      {validationErrors.length > 0 ? (
        <div className="mini-panel">
          <h3>Field validation</h3>
          <ul className="plain-list">
            {validationErrors.map((error) => (
              <li key={error} className="error-text">
                {error}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {validationErrors.length === 0 && nextRuns.length > 0 ? (
        <div className="mini-panel">
          <h3>Next run preview</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Local Time</th>
                  <th>UTC</th>
                </tr>
              </thead>
              <tbody>
                {nextRuns.map((run, index) => (
                  <tr key={`${run.toISOString()}-${index}`}>
                    <td>{index + 1}</td>
                    <td>{run.toLocaleString("en-US", { hour12: false })}</td>
                    <td>{run.toUTCString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
