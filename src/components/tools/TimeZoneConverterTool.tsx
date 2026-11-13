"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Copy,
  RefreshCw,
  Tags,
} from "lucide-react";
import {
  ResultList,
  TIME_ZONE_COMPARE_DEFAULTS,
  ToolHeading,
  copyTextToClipboard,
  formatDateTimeLocalForZone,
  formatNumericValue,
  formatOffsetMinutes,
  formatTimeZoneDate,
  getDayStampForZone,
  getSupportedTimeZoneOptions,
  getTimeZoneOffsetMinutes,
  normalizeTimeZoneValue,
  resolveZonedDateTime,
} from "./shared";

export function TimeZoneConverterTool() {
  const browserTimeZone = useMemo(
    () => normalizeTimeZoneValue(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", "UTC"),
    [],
  );
  const timeZoneOptions = useMemo(() => getSupportedTimeZoneOptions(browserTimeZone), [browserTimeZone]);
  const [fromTimeZone, setFromTimeZone] = useState(browserTimeZone);
  const [toTimeZone, setToTimeZone] = useState("UTC");
  const [dateTimeInput, setDateTimeInput] = useState(() => formatDateTimeLocalForZone(new Date(), browserTimeZone));
  const [compareZoneInput, setCompareZoneInput] = useState("Europe/London");
  const [compareZones, setCompareZones] = useState<string[]>(TIME_ZONE_COMPARE_DEFAULTS);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (timeZoneOptions.some((option) => option.value === fromTimeZone)) return;
    setFromTimeZone(browserTimeZone);
  }, [browserTimeZone, fromTimeZone, timeZoneOptions]);

  useEffect(() => {
    if (timeZoneOptions.some((option) => option.value === toTimeZone)) return;
    setToTimeZone("UTC");
  }, [timeZoneOptions, toTimeZone]);

  const conversion = useMemo(() => {
    const normalizedFrom = normalizeTimeZoneValue(fromTimeZone, browserTimeZone);
    const normalizedTo = normalizeTimeZoneValue(toTimeZone, "UTC");
    const resolved = resolveZonedDateTime(dateTimeInput, normalizedFrom);
    if (!resolved.date) {
      return {
        valid: false as const,
        message: "Enter a valid date/time to convert.",
      };
    }

    const instant = resolved.date;
    const sourceOffsetMinutes = getTimeZoneOffsetMinutes(instant, normalizedFrom);
    const targetOffsetMinutes = getTimeZoneOffsetMinutes(instant, normalizedTo);
    const sourceDayStamp = getDayStampForZone(instant, normalizedFrom);
    const targetDayStamp = getDayStampForZone(instant, normalizedTo);
    const dayShift = targetDayStamp - sourceDayStamp;

    return {
      valid: true as const,
      instant,
      exact: resolved.exact,
      fromTimeZone: normalizedFrom,
      toTimeZone: normalizedTo,
      sourceOffsetMinutes,
      targetOffsetMinutes,
      dayShift,
      fromFormatted: formatTimeZoneDate(instant, normalizedFrom),
      toFormatted: formatTimeZoneDate(instant, normalizedTo),
      utcFormatted: instant.toISOString(),
      unixSeconds: Math.floor(instant.getTime() / 1000),
      unixMilliseconds: instant.getTime(),
    };
  }, [browserTimeZone, dateTimeInput, fromTimeZone, toTimeZone]);

  const comparisonRows = useMemo(() => {
    if (!conversion.valid) return [];
    const uniqueZones = Array.from(
      new Set([conversion.fromTimeZone, conversion.toTimeZone, ...compareZones].map((entry) => normalizeTimeZoneValue(entry, ""))),
    ).filter(Boolean);

    return uniqueZones.slice(0, 12).map((zone) => {
      const offset = getTimeZoneOffsetMinutes(conversion.instant, zone);
      return {
        zone,
        formatted: formatTimeZoneDate(conversion.instant, zone),
        offset: formatOffsetMinutes(offset),
      };
    });
  }, [compareZones, conversion]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Tags}
        title="Time zone converter"
        subtitle="Convert a source timezone datetime into global timezones with offset and day-shift visibility."
      />
      <div className="field-grid">
        <label className="field">
          <span>Source date and time</span>
          <input type="datetime-local" value={dateTimeInput} onChange={(event) => setDateTimeInput(event.target.value)} />
        </label>
        <label className="field">
          <span>From timezone</span>
          <select value={fromTimeZone} onChange={(event) => setFromTimeZone(event.target.value)}>
            {timeZoneOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>To timezone</span>
          <select value={toTimeZone} onChange={(event) => setToTimeZone(event.target.value)}>
            {timeZoneOptions.map((option) => (
              <option key={`to-${option.value}`} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setDateTimeInput(formatDateTimeLocalForZone(new Date(), fromTimeZone));
            setStatus(`Loaded current time in ${fromTimeZone}.`);
          }}
        >
          Use now in source timezone
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setFromTimeZone(toTimeZone);
            setToTimeZone(fromTimeZone);
            setStatus("Swapped source and target timezones.");
          }}
        >
          <RefreshCw size={15} />
          Swap timezones
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            if (!conversion.valid) return;
            const payload = [
              `Source (${conversion.fromTimeZone}): ${conversion.fromFormatted}`,
              `Target (${conversion.toTimeZone}): ${conversion.toFormatted}`,
              `UTC: ${conversion.utcFormatted}`,
            ].join("\n");
            const ok = await copyTextToClipboard(payload);
            setStatus(ok ? "Conversion summary copied." : "Could not copy conversion summary.");
          }}
          disabled={!conversion.valid}
        >
          <Copy size={15} />
          Copy summary
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      {!conversion.valid ? (
        <p className="error-text">{conversion.message}</p>
      ) : (
        <>
          {!conversion.exact ? (
            <p className="supporting-text">
              This local time may fall in a DST transition gap/overlap. Closest valid instant is shown.
            </p>
          ) : null}
          <ResultList
            rows={[
              { label: `Source (${conversion.fromTimeZone})`, value: conversion.fromFormatted },
              { label: `Target (${conversion.toTimeZone})`, value: conversion.toFormatted },
              { label: "UTC", value: conversion.utcFormatted },
              { label: "Source offset", value: formatOffsetMinutes(conversion.sourceOffsetMinutes) },
              { label: "Target offset", value: formatOffsetMinutes(conversion.targetOffsetMinutes) },
              {
                label: "Offset difference (target - source)",
                value: `${formatNumericValue((conversion.targetOffsetMinutes - conversion.sourceOffsetMinutes) / 60)} hours`,
              },
              {
                label: "Day shift",
                value:
                  conversion.dayShift === 0
                    ? "Same calendar day"
                    : conversion.dayShift > 0
                      ? `Target is +${conversion.dayShift} day(s)`
                      : `Target is ${conversion.dayShift} day(s)`,
              },
              { label: "Unix seconds", value: conversion.unixSeconds.toString() },
              { label: "Unix milliseconds", value: conversion.unixMilliseconds.toString() },
            ]}
          />

          <div className="mini-panel">
            <div className="panel-head">
              <h3>World compare grid</h3>
              <div className="button-row">
                <label className="field">
                  <span>Add timezone</span>
                  <select value={compareZoneInput} onChange={(event) => setCompareZoneInput(event.target.value)}>
                    {timeZoneOptions.map((option) => (
                      <option key={`compare-${option.value}`} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={() =>
                    setCompareZones((current) =>
                      current.includes(compareZoneInput) ? current : [...current, compareZoneInput].slice(0, 12),
                    )
                  }
                >
                  Add
                </button>
                <button className="action-button secondary" type="button" onClick={() => setCompareZones(TIME_ZONE_COMPARE_DEFAULTS)}>
                  Reset list
                </button>
              </div>
            </div>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Timezone</th>
                    <th>Local time</th>
                    <th>UTC offset</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((row) => (
                    <tr key={row.zone}>
                      <td>{row.zone}</td>
                      <td>{row.formatted}</td>
                      <td>{row.offset}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
