"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Copy, Hash, ShieldCheck, Trash2 } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { ResultList, ToolHeading, copyTextToClipboard, formatBytes } from "./shared";

function bytesToHex(bytes: Uint8Array, uppercase: boolean): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return uppercase ? out.toUpperCase() : out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function computeCrc32Hex(bytes: Uint8Array, uppercase: boolean): string {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  const final = (crc ^ 0xffffffff) >>> 0;
  const hex = final.toString(16).padStart(8, "0");
  return uppercase ? hex.toUpperCase() : hex;
}

interface HashValues {
  sha256: string;
  sha512: string;
  sha384: string;
  sha1: string;
  crc32: string;
}

export function HashGeneratorTool() {
  const [textInput, setTextInput] = useState("Utiliora — Fast browser-based tools");
  const [hmacKey, setHmacKey] = useState("");
  const [outputFormat, setOutputFormat] = useState<"hex-lower" | "hex-upper" | "base64">("hex-lower");
  const [compareHash, setCompareHash] = useState("");
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
  const [hashes, setHashes] = useState<HashValues>({
    sha256: "",
    sha512: "",
    sha384: "",
    sha1: "",
    crc32: "",
  });
  const [status, setStatus] = useState("");

  const computeAllHashes = useCallback(async () => {
    try {
      const encoder = new TextEncoder();
      const sourceBytes = fileBytes ?? encoder.encode(textInput);
      const uppercase = outputFormat === "hex-upper";
      const useBase64 = outputFormat === "base64";
      const formatDigest = (buf: ArrayBuffer) => {
        const arr = new Uint8Array(buf);
        return useBase64 ? bytesToBase64(arr) : bytesToHex(arr, uppercase);
      };

      const algorithms = ["SHA-256", "SHA-512", "SHA-384", "SHA-1"] as const;
      const results = await Promise.all(
        algorithms.map(async (alg) => {
          if (hmacKey.trim()) {
            const key = await crypto.subtle.importKey(
              "raw",
              encoder.encode(hmacKey),
              { name: "HMAC", hash: { name: alg } },
              false,
              ["sign"],
            );
            const sig = await crypto.subtle.sign("HMAC", key, sourceBytes as unknown as BufferSource);
            return formatDigest(sig);
          }
          const digest = await crypto.subtle.digest(alg, sourceBytes as unknown as BufferSource);
          return formatDigest(digest);
        }),
      );

      setHashes({
        sha256: results[0],
        sha512: results[1],
        sha384: results[2],
        sha1: results[3],
        crc32: computeCrc32Hex(sourceBytes, uppercase),
      });
    } catch {
      setStatus("Web Crypto hashing failed in this environment.");
    }
  }, [fileBytes, hmacKey, outputFormat, textInput]);

  useEffect(() => {
    void computeAllHashes();
  }, [computeAllHashes]);

  const handleFileChange = async (file: File | null) => {
    if (!file) {
      setFileBytes(null);
      setFileMeta(null);
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setStatus("File exceeds 100 MB browser memory limit.");
      return;
    }
    const buf = await file.arrayBuffer();
    setFileBytes(new Uint8Array(buf));
    setFileMeta({ name: file.name, size: file.size });
    setStatus(`Computed checksums for file: ${file.name} (${formatBytes(file.size)}).`);
    trackEvent("tool_hash_file", { sizeBytes: file.size });
  };

  const normalizedCompare = compareHash.trim().toLowerCase();
  const matchedAlgorithm = normalizedCompare
    ? (Object.entries(hashes).find(([, val]) => val.toLowerCase() === normalizedCompare)?.[0]?.toUpperCase() ?? null)
    : null;

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Hash}
        title="Hash & Checksum Generator (SHA-256, SHA-512, SHA-1, HMAC)"
        subtitle="Generate cryptographic hashes and file checksums in real time using your browser's native Web Crypto API."
      />

      <div className="field-grid">
        <label className="field">
          <span>Output encoding</span>
          <select
            value={outputFormat}
            onChange={(event) => setOutputFormat(event.target.value as "hex-lower" | "hex-upper" | "base64")}
          >
            <option value="hex-lower">Hexadecimal (lowercase)</option>
            <option value="hex-upper">Hexadecimal (UPPERCASE)</option>
            <option value="base64">Base64</option>
          </select>
        </label>
        <label className="field">
          <span>Optional HMAC Secret Key (leave blank for standard hash)</span>
          <input
            type="text"
            value={hmacKey}
            onChange={(event) => setHmacKey(event.target.value)}
            placeholder="Enter secret key to compute HMAC..."
          />
        </label>
      </div>

      <label className="field">
        <span>Text Input {fileMeta ? `(Currently hashing file: ${fileMeta.name})` : ""}</span>
        <textarea
          value={textInput}
          onChange={(event) => {
            setFileBytes(null);
            setFileMeta(null);
            setTextInput(event.target.value);
          }}
          rows={5}
          placeholder="Type or paste text to hash..."
        />
      </label>

      <div className="field-grid">
        <label className="field">
          <span>Or select a file to compute checksum locally (never uploaded)</span>
          <input
            type="file"
            onChange={(event) => void handleFileChange(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      {fileMeta ? (
        <div className="button-row">
          <button
            className="action-button secondary"
            type="button"
            onClick={() => {
              setFileBytes(null);
              setFileMeta(null);
              setStatus("Switched back to text input.");
            }}
          >
            <Trash2 size={15} />
            Clear file ({fileMeta.name})
          </button>
        </div>
      ) : null}

      <ResultList
        rows={[
          {
            label: hmacKey.trim() ? "HMAC-SHA-256" : "SHA-256",
            value: hashes.sha256,
            hint: "256-bit standard cryptographic digest",
          },
          {
            label: hmacKey.trim() ? "HMAC-SHA-512" : "SHA-512",
            value: hashes.sha512,
            hint: "512-bit high-margin cryptographic digest",
          },
          {
            label: hmacKey.trim() ? "HMAC-SHA-384" : "SHA-384",
            value: hashes.sha384,
          },
          {
            label: hmacKey.trim() ? "HMAC-SHA-1" : "SHA-1 (Legacy)",
            value: hashes.sha1,
            hint: "For legacy checksum verification only",
          },
          {
            label: "CRC-32 Checksum",
            value: hashes.crc32,
            hint: "Fast 32-bit integrity check",
          },
        ]}
      />

      <div className="mini-panel">
        <h3 className="mini-heading">
          <ShieldCheck size={15} />
          Verify / Compare Expected Hash
        </h3>
        <label className="field">
          <span>Paste expected checksum to verify integrity</span>
          <input
            type="text"
            value={compareHash}
            onChange={(event) => setCompareHash(event.target.value)}
            placeholder="Paste SHA-256, SHA-512, SHA-1, or CRC32 checksum here..."
          />
        </label>
        {normalizedCompare ? (
          <p className="supporting-text" role="status">
            {matchedAlgorithm ? (
              <strong>
                ✓ Match confirmed! Matches {hmacKey.trim() ? `HMAC-${matchedAlgorithm}` : matchedAlgorithm}.
              </strong>
            ) : (
              "✗ No match found against any computed digest above."
            )}
          </p>
        ) : null}
      </div>

      <div className="button-row">
        <button
          className="action-button"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(hashes.sha256);
            setStatus(ok ? "SHA-256 copied to clipboard." : "Copy failed.");
          }}
        >
          <Copy size={15} />
          Copy SHA-256
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const summary = [
              `SHA-256: ${hashes.sha256}`,
              `SHA-512: ${hashes.sha512}`,
              `SHA-384: ${hashes.sha384}`,
              `SHA-1: ${hashes.sha1}`,
              `CRC-32: ${hashes.crc32}`,
            ].join("\n");
            const ok = await copyTextToClipboard(summary);
            setStatus(ok ? "All hashes copied." : "Copy failed.");
          }}
        >
          <CheckCircle2 size={15} />
          Copy all digests
        </button>
      </div>

      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
