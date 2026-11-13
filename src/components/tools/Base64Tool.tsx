"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Binary,
  Copy,
  Download,
  RefreshCw,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  TextUploadMergeMode,
  ToolHeading,
  copyTextToClipboard,
  downloadTextFile,
  formatBytes,
  getFileExtension,
  mergeUploadedText,
  normalizeUploadedText,
  readTextFileWithLimit,
} from "./shared";

export function Base64Tool() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [urlSafe, setUrlSafe] = useState(false);
  const [includeDataUrlPrefix, setIncludeDataUrlPrefix] = useState(false);
  const [dataUrlMimeType, setDataUrlMimeType] = useState("text/plain");
  const [uploadMode, setUploadMode] = useState<TextUploadMergeMode>("replace");
  const [status, setStatus] = useState("");
  const [decodedFileUrl, setDecodedFileUrl] = useState("");
  const [decodedFileName, setDecodedFileName] = useState("decoded.bin");
  const decodedFileUrlRef = useRef("");
  const inputBytes = useMemo(() => new TextEncoder().encode(input).length, [input]);
  const outputBytes = useMemo(() => new TextEncoder().encode(output).length, [output]);

  useEffect(() => {
    return () => {
      if (decodedFileUrlRef.current) URL.revokeObjectURL(decodedFileUrlRef.current);
    };
  }, []);

  const toUrlSafe = (value: string) => value.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const fromUrlSafe = (value: string) => {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padding = normalized.length % 4;
    if (padding === 0) return normalized;
    return normalized + "=".repeat(4 - padding);
  };

  const normalizePayload = (value: string) => {
    const dataUrlMatch = value.match(/^data:[^;]+;base64,(.+)$/i);
    return dataUrlMatch?.[1] ?? value;
  };

  const encode = () => {
    try {
      const encoded = btoa(unescape(encodeURIComponent(input.trim())));
      const base = urlSafe ? toUrlSafe(encoded) : encoded;
      setOutput(includeDataUrlPrefix ? `data:${dataUrlMimeType};base64,${base}` : base);
      setStatus("Encoded successfully.");
      trackEvent("tool_base64_encode", { urlSafe, includeDataUrlPrefix });
    } catch {
      setOutput("Unable to encode input.");
      setStatus("Encode failed.");
    }
  };

  const decode = () => {
    try {
      const payload = normalizePayload(input.trim());
      const decoded = decodeURIComponent(escape(atob(urlSafe ? fromUrlSafe(payload) : payload)));
      setOutput(decoded);
      setStatus("Decoded successfully.");
      trackEvent("tool_base64_decode", { urlSafe });
    } catch {
      setOutput("Invalid Base64 string.");
      setStatus("Decode failed.");
    }
  };

  const decodeToFile = () => {
    try {
      const raw = input.trim();
      const dataUrlMatch = raw.match(/^data:([^;]+);base64,(.+)$/i);
      const mimeType = dataUrlMatch?.[1] ?? "application/octet-stream";
      const payload = dataUrlMatch ? dataUrlMatch[2] : normalizePayload(raw);
      const decodedBinary = atob(urlSafe ? fromUrlSafe(payload) : payload);
      const buffer = new Uint8Array(decodedBinary.length);
      for (let index = 0; index < decodedBinary.length; index += 1) {
        buffer[index] = decodedBinary.charCodeAt(index);
      }
      const blob = new Blob([buffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      if (decodedFileUrlRef.current) URL.revokeObjectURL(decodedFileUrlRef.current);
      decodedFileUrlRef.current = url;
      setDecodedFileUrl(url);
      setDecodedFileName(`decoded.${mimeType.split("/")[1] || "bin"}`);
      setStatus("Decoded into downloadable file.");
    } catch {
      setStatus("Unable to decode file payload.");
    }
  };

  const handleTextUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = await readTextFileWithLimit(file);
        const normalized = normalizeUploadedText(raw);
        setInput((current) => mergeUploadedText(current, normalized, uploadMode));
        setStatus(`Loaded text payload from ${file.name}.`);
        trackEvent("tool_base64_upload_text", { extension: getFileExtension(file.name) || "unknown", mode: uploadMode });
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not read uploaded text file.");
      }
    },
    [uploadMode],
  );

  const encodeFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      setInput(uploadMode === "append" && input.trim() ? `${input.trimEnd()}\n${result}` : result);
      setStatus("File converted to Data URL Base64.");
      trackEvent("tool_base64_upload_binary", { extension: getFileExtension(file.name) || "unknown" });
    };
    reader.onerror = () => {
      setStatus("Unable to read selected file.");
    };
    reader.readAsDataURL(file);
  };

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Binary}
        title="Base64 encoder/decoder"
        subtitle="Encode text, decode payloads, and convert files to/from Base64 Data URLs."
      />
      <label className="checkbox">
        <input
          type="checkbox"
          checked={urlSafe}
          onChange={(event) => setUrlSafe(event.target.checked)}
        />
        URL-safe mode (- and _ instead of + and /)
      </label>
      <div className="field-grid">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={includeDataUrlPrefix}
            onChange={(event) => setIncludeDataUrlPrefix(event.target.checked)}
          />
          Prefix encoded output as Data URL
        </label>
        <label className="field">
          <span>Data URL MIME type</span>
          <input type="text" value={dataUrlMimeType} onChange={(event) => setDataUrlMimeType(event.target.value || "text/plain")} />
        </label>
        <label className="field">
          <span>Upload behavior</span>
          <select value={uploadMode} onChange={(event) => setUploadMode(event.target.value as TextUploadMergeMode)}>
            <option value="replace">Replace input</option>
            <option value="append">Append input</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span>Input</span>
        <textarea value={input} onChange={(event) => setInput(event.target.value)} rows={6} />
      </label>
      <div className="button-row">
        <button className="action-button" type="button" onClick={encode}>
          Encode
        </button>
        <button className="action-button secondary" type="button" onClick={decode}>
          Decode
        </button>
        <button className="action-button secondary" type="button" onClick={decodeToFile}>
          Decode to file
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(output);
            setStatus(ok ? "Output copied." : "Nothing to copy.");
          }}
        >
          <Copy size={15} />
          Copy output
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setInput(output);
            setStatus("Output moved into input.");
          }}
        >
          <RefreshCw size={15} />
          Use output as input
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            downloadTextFile("base64-output.txt", output);
            trackEvent("tool_base64_download", { outputBytes });
          }}
        >
          <Download size={15} />
          Download output
        </button>
      </div>
      <label className="field">
        <span>Upload text payload</span>
        <input
          type="file"
          accept=".txt,.md,.json,.csv,.xml,.html,.htm"
          onChange={(event) => void handleTextUpload(event.target.files?.[0] ?? null)}
        />
      </label>
      <label className="field">
        <span>Encode file to Base64 Data URL</span>
        <input type="file" onChange={(event) => encodeFile(event.target.files?.[0] ?? null)} />
      </label>
      <ResultList
        rows={[
          { label: "Input length", value: `${input.length} chars` },
          { label: "Input bytes", value: formatBytes(inputBytes) },
          { label: "Output length", value: `${output.length} chars` },
          { label: "Output bytes", value: formatBytes(outputBytes) },
        ]}
      />
      <label className="field">
        <span>Output</span>
        <textarea value={output} readOnly rows={6} />
      </label>
      {decodedFileUrl ? (
        <a className="action-link" href={decodedFileUrl} download={decodedFileName}>
          Download decoded file
        </a>
      ) : null}
      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
