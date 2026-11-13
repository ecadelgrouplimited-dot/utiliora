"use client";

import {
  useMemo,
  useState,
} from "react";
import {
  Tags,
} from "lucide-react";
import {
  ResultList,
  ToolHeading,
} from "./shared";

export function TimestampConverterTool() {
  const [unixInput, setUnixInput] = useState(Math.floor(Date.now() / 1000).toString());
  const [dateInput, setDateInput] = useState(new Date().toISOString().slice(0, 16));
  const [status, setStatus] = useState("");

  const parsedUnix = Number(unixInput.trim());
  const unixMs = Number.isFinite(parsedUnix) ? (Math.abs(parsedUnix) >= 1e12 ? parsedUnix : parsedUnix * 1000) : NaN;
  const unixDate = Number.isFinite(unixMs) ? new Date(unixMs) : null;
  const parsedDate = new Date(dateInput);
  const dateValid = !Number.isNaN(parsedDate.getTime());
  const unixFromDateSeconds = dateValid ? Math.floor(parsedDate.getTime() / 1000) : null;
  const unixFromDateMilliseconds = dateValid ? parsedDate.getTime() : null;

  const relativeTime = useMemo(() => {
    if (!Number.isFinite(unixMs)) return "Invalid timestamp";
    const derivedDate = new Date(unixMs);
    if (Number.isNaN(derivedDate.getTime())) return "Invalid timestamp";
    const deltaSeconds = Math.round((derivedDate.getTime() - Date.now()) / 1000);
    const absolute = Math.abs(deltaSeconds);
    const suffix = deltaSeconds >= 0 ? "from now" : "ago";
    if (absolute < 60) return `${absolute} seconds ${suffix}`;
    if (absolute < 3600) return `${Math.round(absolute / 60)} minutes ${suffix}`;
    if (absolute < 86_400) return `${Math.round(absolute / 3600)} hours ${suffix}`;
    return `${Math.round(absolute / 86_400)} days ${suffix}`;
  }, [unixMs]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Tags}
        title="Timestamp converter"
        subtitle="Convert Unix seconds/milliseconds to readable time formats and back in one view."
      />
      <div className="field-grid">
        <label className="field">
          <span>Unix timestamp (seconds or milliseconds)</span>
          <input type="text" value={unixInput} onChange={(event) => setUnixInput(event.target.value)} />
        </label>
        <label className="field">
          <span>Date and time (local)</span>
          <input type="datetime-local" value={dateInput} onChange={(event) => setDateInput(event.target.value)} />
        </label>
      </div>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            const now = new Date();
            setUnixInput(Math.floor(now.getTime() / 1000).toString());
            setDateInput(now.toISOString().slice(0, 16));
            setStatus("Loaded current time.");
          }}
        >
          Use now
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            if (!unixDate) return;
            setDateInput(unixDate.toISOString().slice(0, 16));
            setStatus("Applied Unix value to date field.");
          }}
          disabled={!unixDate}
        >
          Unix to date field
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            if (unixFromDateSeconds === null) return;
            setUnixInput(unixFromDateSeconds.toString());
            setStatus("Applied date value to Unix field.");
          }}
          disabled={unixFromDateSeconds === null}
        >
          Date to Unix field
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          {
            label: "Unix -> UTC",
            value: unixDate && !Number.isNaN(unixDate.getTime()) ? unixDate.toUTCString() : "Invalid timestamp",
          },
          {
            label: "Unix input interpreted as",
            value: Number.isFinite(parsedUnix)
              ? Math.abs(parsedUnix) >= 1e12
                ? "Milliseconds"
                : "Seconds"
              : "Invalid",
          },
          {
            label: "Unix -> Local",
            value:
              unixDate && !Number.isNaN(unixDate.getTime())
                ? unixDate.toLocaleString("en-US", { hour12: false })
                : "Invalid timestamp",
          },
          {
            label: "Unix -> ISO 8601",
            value: unixDate && !Number.isNaN(unixDate.getTime()) ? unixDate.toISOString() : "Invalid timestamp",
          },
          { label: "Unix -> Relative", value: relativeTime },
          { label: "Date -> Unix seconds", value: unixFromDateSeconds !== null ? unixFromDateSeconds.toString() : "Invalid date" },
          {
            label: "Date -> Unix milliseconds",
            value: unixFromDateMilliseconds !== null ? unixFromDateMilliseconds.toString() : "Invalid date",
          },
        ]}
      />
    </section>
  );
}
