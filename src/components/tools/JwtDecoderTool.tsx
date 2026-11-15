"use client";

import { useCallback, useMemo, useState } from "react";
import { CheckCircle2, Copy, KeyRound, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { ResultList, ToolHeading, copyTextToClipboard } from "./shared";

const SAMPLE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzliMThhN2MiLCJuYW1lIjoiQWxpY2UgRGV2ZWxvcGVyIiwicm9sZSI6ImFkbWluIiwiaXNzIjoidXRpbGlvcmEuY2xvdWQiLCJpYXQiOjE3NDE1NjQ4MDAsImV4cCI6MTg5OTMzMTIwMH0.db6t_8wB5e9sL4aX9pU1k_9wV3hG7yQ2mN5cR8jK0zE";

function decodeBase64UrlPart(part: string): string {
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4;
  const padded = padding === 0 ? normalized : normalized + "=".repeat(4 - padding);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function encodeBase64UrlBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function formatEpochClaim(value: unknown): string | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  const ms = num < 1e12 ? num * 1000 : num;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.toUTCString()} (${date.toLocaleString()})`;
}

export function JwtDecoderTool() {
  const [tokenInput, setTokenInput] = useState(SAMPLE_JWT);
  const [secretInput, setSecretInput] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");

  const parsed = useMemo(() => {
    const cleaned = tokenInput
      .trim()
      .replace(/^Bearer\s+/i, "")
      .trim();

    if (!cleaned) {
      return { ok: false as const, error: "Paste a JWT token to inspect its header, payload, and claims." };
    }

    const parts = cleaned.split(".");
    if (parts.length !== 3 && parts.length !== 5) {
      return {
        ok: false as const,
        error: `Expected a 3-part JWS (header.payload.signature), but found ${parts.length} segment(s).`,
      };
    }

    if (parts.length === 5) {
      return {
        ok: false as const,
        error: "Detected a 5-part encrypted JWE token. JWE payloads are encrypted and cannot be decoded without the private decryption key.",
      };
    }

    const [rawHeader, rawPayload, rawSignature] = parts;
    let headerObj: Record<string, unknown> = {};
    let payloadObj: Record<string, unknown> = {};

    try {
      headerObj = JSON.parse(decodeBase64UrlPart(rawHeader)) as Record<string, unknown>;
    } catch {
      return { ok: false as const, error: "Could not Base64Url-decode or parse the JWT Header JSON." };
    }

    try {
      payloadObj = JSON.parse(decodeBase64UrlPart(rawPayload)) as Record<string, unknown>;
    } catch {
      return { ok: false as const, error: "Could not Base64Url-decode or parse the JWT Payload JSON." };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const exp = typeof payloadObj.exp === "number" ? payloadObj.exp : null;
    const iat = typeof payloadObj.iat === "number" ? payloadObj.iat : null;
    const nbf = typeof payloadObj.nbf === "number" ? payloadObj.nbf : null;

    let tokenState = "Valid (No expiration claim)";
    if (exp !== null) {
      const diff = exp - nowSec;
      if (diff <= 0) {
        const hoursAgo = Math.abs(diff) / 3600;
        tokenState = `Expired (${hoursAgo >= 24 ? `${(hoursAgo / 24).toFixed(1)} days` : `${hoursAgo.toFixed(1)} hours`} ago)`;
      } else {
        const hoursLeft = diff / 3600;
        tokenState = `Active (Expires in ${hoursLeft >= 24 ? `${(hoursLeft / 24).toFixed(1)} days` : `${hoursLeft.toFixed(1)} hours`})`;
      }
    }
    if (nbf !== null && nbf > nowSec) {
      tokenState = `Not active yet (nbf is in the future)`;
    }

    const securityFindings: string[] = [];
    const alg = String(headerObj.alg ?? "none");
    if (alg.toLowerCase() === "none" || !rawSignature) {
      securityFindings.push("CRITICAL: Token uses 'alg: none' or has an empty signature — anyone can forge claims.");
    }
    if (exp === null) {
      securityFindings.push("WARNING: Token has no 'exp' (expiration) claim and will never expire unless revoked server-side.");
    } else if (iat !== null && exp - iat > 86400 * 30) {
      securityFindings.push("NOTICE: Token lifetime exceeds 30 days. Short-lived access tokens + refresh rotation are safer.");
    }
    const payloadKeys = Object.keys(payloadObj).map((k) => k.toLowerCase());
    if (payloadKeys.some((k) => k.includes("password") || k.includes("secret") || k.includes("ssn") || k.includes("credit"))) {
      securityFindings.push("CRITICAL: Sensitive secret/credential field detected in payload. JWT payloads are Base64-encoded, NOT encrypted.");
    }
    if (!securityFindings.length) {
      securityFindings.push("No obvious structural issues found. Always verify signatures server-side before trusting claims.");
    }

    return {
      ok: true as const,
      cleaned,
      rawHeader,
      rawPayload,
      rawSignature,
      headerObj,
      payloadObj,
      headerJson: JSON.stringify(headerObj, null, 2),
      payloadJson: JSON.stringify(payloadObj, null, 2),
      alg,
      typ: String(headerObj.typ ?? "JWT"),
      kid: headerObj.kid ? String(headerObj.kid) : "—",
      sub: payloadObj.sub ? String(payloadObj.sub) : "—",
      iss: payloadObj.iss ? String(payloadObj.iss) : "—",
      aud: payloadObj.aud ? (Array.isArray(payloadObj.aud) ? payloadObj.aud.join(", ") : String(payloadObj.aud)) : "—",
      expFormatted: formatEpochClaim(payloadObj.exp) ?? "Not set",
      iatFormatted: formatEpochClaim(payloadObj.iat) ?? "Not set",
      nbfFormatted: formatEpochClaim(payloadObj.nbf) ?? "Not set",
      tokenState,
      securityFindings,
    };
  }, [tokenInput]);

  const verifyHmacSignature = useCallback(async () => {
    if (!parsed.ok) return;
    if (!secretInput) {
      setVerifyStatus("Enter an HMAC secret key above to test signature verification.");
      return;
    }
    const algMap: Record<string, string> = {
      HS256: "SHA-256",
      HS384: "SHA-384",
      HS512: "SHA-512",
    };
    const hashName = algMap[parsed.alg.toUpperCase()];
    if (!hashName) {
      setVerifyStatus(`In-browser secret verification supports HS256/HS384/HS512. This token uses ${parsed.alg}.`);
      return;
    }

    try {
      const encoder = new TextEncoder();
      const keyData = encoder.encode(secretInput);
      const cryptoKey = await crypto.subtle.importKey(
        "raw",
        keyData,
        { name: "HMAC", hash: { name: hashName } },
        false,
        ["sign"],
      );
      const signingInput = encoder.encode(`${parsed.rawHeader}.${parsed.rawPayload}`);
      const sigBuffer = await crypto.subtle.sign("HMAC", cryptoKey, signingInput);
      const expectedSig = encodeBase64UrlBytes(new Uint8Array(sigBuffer));
      if (expectedSig === parsed.rawSignature) {
        setVerifyStatus("Signature Verified! The HMAC signature matches your secret key.");
      } else {
        setVerifyStatus("Signature Mismatch! The token signature does NOT match the provided secret.");
      }
      trackEvent("tool_jwt_verify", { alg: parsed.alg, matched: expectedSig === parsed.rawSignature });
    } catch {
      setVerifyStatus("Could not run Web Crypto HMAC verification in this browser.");
    }
  }, [parsed, secretInput]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={KeyRound}
        title="JWT Decoder & Security Inspector"
        subtitle="Decode JSON Web Tokens 100% client-side, inspect expiration timestamps, audit claim risks, and verify HMAC signatures."
      />

      <label className="field">
        <span>Encoded JWT (paste token or &quot;Bearer ...&quot; header)</span>
        <textarea
          value={tokenInput}
          onChange={(event) => {
            setTokenInput(event.target.value);
            setVerifyStatus(null);
          }}
          rows={4}
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
        />
      </label>

      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setTokenInput(SAMPLE_JWT);
            setVerifyStatus(null);
          }}
        >
          <Sparkles size={15} />
          Load sample JWT
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setTokenInput("");
            setVerifyStatus(null);
          }}
        >
          <Trash2 size={15} />
          Clear token
        </button>
      </div>

      {!parsed.ok ? (
        <p className="error-text" role="alert">
          {parsed.error}
        </p>
      ) : (
        <>
          <ResultList
            rows={[
              { label: "Token Status", value: parsed.tokenState },
              { label: "Algorithm (alg)", value: parsed.alg },
              { label: "Token Type (typ)", value: parsed.typ },
              { label: "Key ID (kid)", value: parsed.kid },
              { label: "Subject (sub)", value: parsed.sub },
              { label: "Issuer (iss)", value: parsed.iss },
              { label: "Audience (aud)", value: parsed.aud },
              { label: "Issued At (iat)", value: parsed.iatFormatted },
              { label: "Expires At (exp)", value: parsed.expFormatted },
              { label: "Not Before (nbf)", value: parsed.nbfFormatted },
            ]}
          />

          <div className="field-grid">
            <div className="field">
              <span>Decoded Header (JSON)</span>
              <textarea value={parsed.headerJson} readOnly rows={7} />
              <div className="button-row">
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(parsed.headerJson);
                    setCopyStatus(ok ? "Header JSON copied." : "Copy failed.");
                  }}
                >
                  <Copy size={15} />
                  Copy Header
                </button>
              </div>
            </div>

            <div className="field">
              <span>Decoded Payload Claims (JSON)</span>
              <textarea value={parsed.payloadJson} readOnly rows={7} />
              <div className="button-row">
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(parsed.payloadJson);
                    setCopyStatus(ok ? "Payload JSON copied." : "Copy failed.");
                  }}
                >
                  <Copy size={15} />
                  Copy Payload
                </button>
              </div>
            </div>
          </div>

          <div className="mini-panel">
            <h3 className="mini-heading">
              <ShieldAlert size={15} />
              Security &amp; Claim Audit
            </h3>
            <ul className="plain-list">
              {parsed.securityFindings.map((finding) => (
                <li key={finding}>{finding}</li>
              ))}
            </ul>
          </div>

          <div className="mini-panel">
            <h3 className="mini-heading">
              <CheckCircle2 size={15} />
              Optional: Verify HMAC Signature (HS256 / HS384 / HS512) in Browser
            </h3>
            <div className="field-grid">
              <label className="field">
                <span>HMAC Secret Key (never leaves your browser)</span>
                <input
                  type="text"
                  value={secretInput}
                  onChange={(event) => setSecretInput(event.target.value)}
                  placeholder="Enter your signing secret to verify..."
                />
              </label>
            </div>
            <div className="button-row">
              <button className="action-button" type="button" onClick={() => void verifyHmacSignature()}>
                Verify signature
              </button>
            </div>
            {verifyStatus ? <p className="supporting-text">{verifyStatus}</p> : null}
          </div>
        </>
      )}

      {copyStatus ? <p className="supporting-text">{copyStatus}</p> : null}
    </section>
  );
}
