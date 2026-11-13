"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Hash,
} from "lucide-react";
import {
  convertNumber,
} from "@/lib/converters";
import type {
  NumberConverterMode,
} from "@/lib/types";
import {
  ToolHeading,
  ToolSessionControls,
  useToolSession,
} from "./shared";

export function NumberConverterTool({
  mode,
}: {
  mode: NumberConverterMode;
}) {
  const toolSession = useToolSession({
    toolKey: `number-converter-${mode}`,
    defaultSessionLabel: "Number converter",
    newSessionPrefix: "numbers",
  });
  const storageKey = toolSession.storageKey(`utiliora-number-converter-input-${mode}-v1`);
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!toolSession.isReady) return;
    setIsSessionHydrated(false);
    try {
      const saved = localStorage.getItem(storageKey);
      setInput(typeof saved === "string" ? saved : "");
    } catch {
      setInput("");
    } finally {
      setStatus("");
      setIsSessionHydrated(true);
    }
  }, [storageKey, toolSession.isReady]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(storageKey, input);
    } catch {
      // Ignore storage failures.
    }
  }, [input, isSessionHydrated, storageKey, toolSession.isReady]);

  const result = useMemo(() => convertNumber(mode, input), [input, mode]);

  return (
    <section className="tool-surface">
      <ToolHeading icon={Hash} title="Number converter" subtitle="Convert between common number systems with saved sessions." />
      <ToolSessionControls
        sessionId={toolSession.sessionId}
        sessionLabel={toolSession.sessionLabel}
        sessions={toolSession.sessions}
        description="Each number-converter session is saved locally and linked to this route."
        onSelectSession={(nextSessionId) => {
          toolSession.selectSession(nextSessionId);
          setStatus("Switched number converter session.");
        }}
        onCreateSession={() => {
          toolSession.createSession();
          setStatus("Created a new number converter session.");
        }}
        onRenameSession={(nextLabel) => toolSession.renameSession(nextLabel)}
      />
      <label className="field">
        <span>Input</span>
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Enter value..."
        />
      </label>
      {status ? <p className="supporting-text">{status}</p> : null}
      <div className="result-list">
        <div className="result-row">
          <span>Result</span>
          <strong>{result.primary || "Waiting for input..."}</strong>
        </div>
        {result.secondary ? (
          <div className="result-row">
            <span>Extra</span>
            <strong>{result.secondary}</strong>
          </div>
        ) : null}
      </div>
    </section>
  );
}
