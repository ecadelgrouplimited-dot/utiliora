"use client";

import NextImage from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileCode2, RefreshCw } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  canvasToBlob,
  downloadDataUrl,
  formatBytes,
} from "./shared";

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220" width="400" height="220">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#174f86"/>
      <stop offset="100%" stop-color="#0f3a64"/>
    </linearGradient>
  </defs>
  <rect width="400" height="220" rx="24" fill="url(#bg)"/>
  <circle cx="88" cy="110" r="44" fill="#ffffff" fill-opacity="0.16"/>
  <path d="M72 110 L84 122 L108 96" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <text x="152" y="102" fill="#ffffff" font-family="system-ui, sans-serif" font-size="28" font-weight="700">Utiliora SVG</text>
  <text x="152" y="134" fill="#c2dcf7" font-family="system-ui, sans-serif" font-size="15">Crisp high-DPI raster export</text>
</svg>`;

export function SvgToPngTool() {
  const [svgMarkup, setSvgMarkup] = useState(DEFAULT_SVG);
  const [scale, setScale] = useState(2);
  const [customWidth, setCustomWidth] = useState(800);
  const [customHeight, setCustomHeight] = useState(440);
  const [transparentBg, setTransparentBg] = useState(true);
  const [bgColor, setBgColor] = useState("#ffffff");
  const [outputFormat, setOutputFormat] = useState<"image/png" | "image/webp" | "image/jpeg">("image/png");
  const [previewUrl, setPreviewUrl] = useState("");
  const [outputSize, setOutputSize] = useState(0);
  const [status, setStatus] = useState("");
  const previewUrlRef = useRef("");

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const renderSvgToRaster = useCallback(async () => {
    const trimmed = svgMarkup.trim();
    if (!trimmed.includes("<svg")) {
      setStatus("Paste valid <svg> markup or upload an .svg file.");
      return;
    }

    try {
      const svgBlob = new Blob([trimmed], { type: "image/svg+xml;charset=utf-8" });
      const svgObjectUrl = URL.createObjectURL(svgBlob);

      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Could not render SVG."));
          el.src = svgObjectUrl;
        });

        const baseW = customWidth > 0 ? customWidth : img.naturalWidth || 400;
        const baseH = customHeight > 0 ? customHeight : img.naturalHeight || 220;
        const targetW = Math.min(8192, Math.max(16, Math.round(baseW * scale)));
        const targetH = Math.min(8192, Math.max(16, Math.round(baseH * scale)));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable.");

        if (!transparentBg || outputFormat === "image/jpeg") {
          ctx.fillStyle = bgColor || "#ffffff";
          ctx.fillRect(0, 0, targetW, targetH);
        }

        ctx.drawImage(img, 0, 0, targetW, targetH);
        const blob = await canvasToBlob(canvas, outputFormat, outputFormat === "image/png" ? undefined : 0.92);
        if (!blob) throw new Error("Encoding failed.");

        const nextUrl = URL.createObjectURL(blob);
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = nextUrl;
        setPreviewUrl(nextUrl);
        setOutputSize(blob.size);
        setStatus(`Rendered ${targetW}×${targetH}px (${formatBytes(blob.size)}).`);
      } finally {
        URL.revokeObjectURL(svgObjectUrl);
      }
    } catch {
      setStatus("Could not rasterize SVG. Ensure the SVG includes a valid xmlns=\"http://www.w3.org/2000/svg\" attribute.");
    }
  }, [bgColor, customHeight, customWidth, outputFormat, scale, svgMarkup, transparentBg]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void renderSvgToRaster();
    }, 150);
    return () => clearTimeout(timer);
  }, [renderSvgToRaster]);

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      setSvgMarkup(text);
      const widthMatch = text.match(/\bwidth=["'](\d+(?:\.\d+)?)/i);
      const heightMatch = text.match(/\bheight=["'](\d+(?:\.\d+)?)/i);
      const viewBoxMatch = text.match(/\bviewBox=["']\s*-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/i);
      if (viewBoxMatch) {
        setCustomWidth(Math.round(Number(viewBoxMatch[1]) || 400));
        setCustomHeight(Math.round(Number(viewBoxMatch[2]) || 400));
      } else if (widthMatch && heightMatch) {
        setCustomWidth(Math.round(Number(widthMatch[1]) || 400));
        setCustomHeight(Math.round(Number(heightMatch[1]) || 400));
      }
      setStatus(`Loaded ${file.name}.`);
      trackEvent("tool_svg_upload", { size: file.size });
    } catch {
      setStatus("Could not read uploaded SVG file.");
    }
  };

  const ext = outputFormat === "image/png" ? "png" : outputFormat === "image/webp" ? "webp" : "jpg";

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={FileCode2}
        title="SVG to PNG / WebP / JPG Converter"
        subtitle="Convert vector SVG files or raw SVG markup into crisp high-DPI PNG, WebP, or JPG images with custom dimensions and scale."
      />

      <div className="field-grid">
        <label className="field">
          <span>Upload .svg file</span>
          <input
            type="file"
            accept=".svg,image/svg+xml"
            onChange={(event) => void handleFileUpload(event.target.files?.[0] ?? null)}
          />
        </label>
        <label className="field">
          <span>Output format</span>
          <select
            value={outputFormat}
            onChange={(event) => setOutputFormat(event.target.value as "image/png" | "image/webp" | "image/jpeg")}
          >
            <option value="image/png">PNG (Lossless + Transparent)</option>
            <option value="image/webp">WebP (Lightweight)</option>
            <option value="image/jpeg">JPG (Solid background)</option>
          </select>
        </label>
        <label className="field">
          <span>Base width (px)</span>
          <input
            type="number"
            min={16}
            max={4096}
            value={customWidth}
            onChange={(event) => setCustomWidth(Math.max(16, Number(event.target.value) || 400))}
          />
        </label>
        <label className="field">
          <span>Base height (px)</span>
          <input
            type="number"
            min={16}
            max={4096}
            value={customHeight}
            onChange={(event) => setCustomHeight(Math.max(16, Number(event.target.value) || 220))}
          />
        </label>
        <label className="field">
          <span>DPI Scale Multiplier</span>
          <select value={scale} onChange={(event) => setScale(Number(event.target.value) || 1)}>
            <option value={1}>1x ({customWidth}×{customHeight}px)</option>
            <option value={2}>2x Retina ({customWidth * 2}×{customHeight * 2}px)</option>
            <option value={3}>3x Ultra ({customWidth * 3}×{customHeight * 3}px)</option>
            <option value={4}>4x Print ({customWidth * 4}×{customHeight * 4}px)</option>
          </select>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={transparentBg}
            disabled={outputFormat === "image/jpeg"}
            onChange={(event) => setTransparentBg(event.target.checked)}
          />
          Transparent background
        </label>
        {!transparentBg || outputFormat === "image/jpeg" ? (
          <label className="field">
            <span>Background color</span>
            <input type="color" value={bgColor} onChange={(event) => setBgColor(event.target.value)} />
          </label>
        ) : null}
      </div>

      <label className="field">
        <span>SVG Code (edit live)</span>
        <textarea
          value={svgMarkup}
          onChange={(event) => setSvgMarkup(event.target.value)}
          rows={7}
        />
      </label>

      <div className="button-row">
        <button
          className="action-button"
          type="button"
          disabled={!previewUrl}
          onClick={() => {
            if (!previewUrl) return;
            downloadDataUrl(`converted-svg-${customWidth * scale}x${customHeight * scale}.${ext}`, previewUrl);
            trackEvent("tool_svg_download", { format: ext, scale });
          }}
        >
          <Download size={15} />
          Download .{ext.toUpperCase()}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setSvgMarkup(DEFAULT_SVG);
            setCustomWidth(400);
            setCustomHeight(220);
            setScale(2);
          }}
        >
          <RefreshCw size={15} />
          Reset sample
        </button>
      </div>

      <ResultList
        rows={[
          { label: "Output Dimensions", value: `${customWidth * scale} × ${customHeight * scale} px` },
          { label: "Output Size", value: outputSize ? formatBytes(outputSize) : "—" },
          { label: "Format", value: ext.toUpperCase() },
        ]}
      />

      {previewUrl ? (
        <div className="mini-panel">
          <h3>Rasterized Preview</h3>
          <NextImage
            src={previewUrl}
            alt="Converted SVG preview"
            width={Math.min(800, customWidth * scale)}
            height={Math.min(440, customHeight * scale)}
            unoptimized
            style={{ maxWidth: "100%", height: "auto", borderRadius: "8px", border: "1px solid var(--border)" }}
          />
        </div>
      ) : null}

      {status ? <p className="supporting-text">{status}</p> : null}
    </section>
  );
}
