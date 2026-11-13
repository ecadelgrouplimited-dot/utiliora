"use client";

import {
  useCallback,
  useState,
} from "react";
import {
  Copy,
  Download,
  Hash,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
} from "./shared";

export function UuidGeneratorTool() {
  const [count, setCount] = useState("5");
  const [uppercase, setUppercase] = useState(false);
  const [stripHyphens, setStripHyphens] = useState(false);
  const [uuids, setUuids] = useState<string[]>(() =>
    Array.from({ length: 5 }, () => crypto.randomUUID()),
  );
  const [status, setStatus] = useState("");

  const buildUuid = useCallback(() => {
    let next = crypto.randomUUID();
    if (stripHyphens) next = next.replace(/-/g, "");
    if (uppercase) next = next.toUpperCase();
    return next;
  }, [stripHyphens, uppercase]);

  const generateBatch = useCallback(() => {
    const targetCount = Math.max(1, Math.min(100, Math.round(Number(count) || 1)));
    const nextBatch = Array.from({ length: targetCount }, () => buildUuid());
    setUuids(nextBatch);
    setStatus(`Generated ${targetCount} UUID${targetCount === 1 ? "" : "s"}.`);
    trackEvent("tool_generate_uuid", { count: targetCount, uppercase, stripHyphens });
  }, [buildUuid, count, stripHyphens, uppercase]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Hash}
        title="UUID generator"
        subtitle="Generate batch UUID v4 values, customize format, and export directly for dev workflows."
      />
      <div className="field-grid">
        <label className="field">
          <span>Batch size</span>
          <input
            type="number"
            min={1}
            max={100}
            step={1}
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
          <small className="supporting-text">Generate 1 to 100 UUIDs at once.</small>
        </label>
      </div>
      <div className="button-row">
        <label className="checkbox">
          <input type="checkbox" checked={uppercase} onChange={(event) => setUppercase(event.target.checked)} />
          Uppercase
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={stripHyphens}
            onChange={(event) => setStripHyphens(event.target.checked)}
          />
          Remove hyphens
        </label>
      </div>
      <div className="button-row">
        <button className="action-button" type="button" onClick={generateBatch}>
          Generate batch
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(uuids.join("\n"));
            setStatus(ok ? "UUID list copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy all
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => downloadTextFile("uuids.txt", uuids.join("\n"))}
        >
          <Download size={15} />
          TXT
        </button>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <ul className="mono-list">
        {uuids.map((uuid, index) => (
          <li key={`${uuid}-${index}`}>
            <div className="panel-head">
              <span>{uuid}</span>
              <button
                className="action-button secondary"
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(uuid);
                  setStatus(ok ? `UUID ${index + 1} copied.` : "Unable to copy.");
                }}
              >
                Copy
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
