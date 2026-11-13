"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Download,
  MonitorUp,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  ToolHeading,
  downloadCsv,
  formatBytes,
} from "./shared";

interface InternetSpeedSample {
  id: string;
  iteration: number;
  bytes: number;
  durationMs: number;
  latencyMs: number;
  mbps: number;
}

interface InternetSpeedHistoryEntry {
  id: string;
  checkedAt: number;
  avgMbps: number;
  bestMbps: number;
  avgLatencyMs: number;
  sampleCount: number;
  bytesPerSample: number;
}

interface SpeedChartPoint {
  x: number;
  y: number;
  value: number;
  label: string;
}

interface SpeedChartModel {
  width: number;
  height: number;
  padding: number;
  min: number;
  max: number;
  points: SpeedChartPoint[];
  linePath: string;
  areaPath: string;
}

function buildSpeedChartModel(
  values: number[],
  labels: string[],
  width = 360,
  height = 180,
  padding = 22,
): SpeedChartModel | null {
  if (!values.length) return null;
  const minRaw = Math.min(...values);
  const maxRaw = Math.max(...values);
  const spread = Math.max(0, maxRaw - minRaw);
  const paddedSpread = spread === 0 ? Math.max(1, maxRaw * 0.2, 1) : spread * 1.12;
  const min = Math.max(0, spread === 0 ? minRaw - paddedSpread / 2 : minRaw - spread * 0.06);
  const max = min + paddedSpread;
  const innerWidth = Math.max(20, width - padding * 2);
  const innerHeight = Math.max(20, height - padding * 2);

  const points: SpeedChartPoint[] = values.map((value, index) => {
    const x =
      values.length === 1
        ? width / 2
        : padding + (index / Math.max(1, values.length - 1)) * innerWidth;
    const normalized = (value - min) / Math.max(1e-6, max - min);
    const y = padding + (1 - normalized) * innerHeight;
    return {
      x,
      y,
      value,
      label: labels[index] ?? `S${index + 1}`,
    };
  });

  const linePath = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${(height - padding).toFixed(2)} L ${points[0].x.toFixed(2)} ${(height - padding).toFixed(2)} Z`
      : "";

  return {
    width,
    height,
    padding,
    min,
    max,
    points,
    linePath,
    areaPath,
  };
}

function SpeedMetricChart({
  title,
  values,
  labels,
  unit,
  lineColor,
  areaColor,
}: {
  title: string;
  values: number[];
  labels: string[];
  unit: string;
  lineColor: string;
  areaColor: string;
}) {
  const chart = useMemo(() => buildSpeedChartModel(values, labels), [labels, values]);
  if (!chart) return null;

  const latestValue = values[values.length - 1] ?? 0;
  const startValue = values[0] ?? 0;
  const delta = latestValue - startValue;
  const deltaSign = delta > 0 ? "+" : "";
  const deltaLabel = `${deltaSign}${delta.toFixed(2)} ${unit}`;

  return (
    <article className="mini-panel" style={{ margin: 0 }}>
      <div className="panel-head">
        <h3>{title}</h3>
        <span className="supporting-text">
          Min {chart.min.toFixed(2)} {unit} | Max {chart.max.toFixed(2)} {unit}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        width="100%"
        height="180"
        role="img"
        aria-label={`${title} chart`}
      >
        <rect x={0} y={0} width={chart.width} height={chart.height} fill="transparent" rx={10} />
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = chart.padding + ratio * (chart.height - chart.padding * 2);
          return (
            <line
              key={`grid-${ratio}`}
              x1={chart.padding}
              y1={y}
              x2={chart.width - chart.padding}
              y2={y}
              stroke="rgba(148, 163, 184, 0.35)"
              strokeWidth={1}
              strokeDasharray="4 6"
            />
          );
        })}
        <path d={chart.areaPath} fill={areaColor} stroke="none" />
        <path d={chart.linePath} fill="none" stroke={lineColor} strokeWidth={2.8} strokeLinecap="round" />
        {chart.points.map((point) => (
          <g key={`${point.label}-${point.x}`}>
            <circle cx={point.x} cy={point.y} r={3.8} fill={lineColor} />
            <title>
              {point.label}: {point.value.toFixed(2)} {unit}
            </title>
          </g>
        ))}
      </svg>
      <p className="supporting-text">
        Latest: {latestValue.toFixed(2)} {unit} | Trend from first sample: {deltaLabel}
      </p>
    </article>
  );
}

export function InternetSpeedTestTool() {
  const historyStorageKey = "utiliora-internet-speed-history-v1";
  const abortRef = useRef<AbortController | null>(null);
  const [bytesPerSample, setBytesPerSample] = useState(1_000_000);
  const [iterations, setIterations] = useState(4);
  const [samples, setSamples] = useState<InternetSpeedSample[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Run a test to measure download speed and latency.");
  const [lastRunAt, setLastRunAt] = useState<number | null>(null);
  const [history, setHistory] = useState<InternetSpeedHistoryEntry[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(historyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as InternetSpeedHistoryEntry[];
      if (Array.isArray(parsed)) {
        setHistory(parsed.slice(0, 15));
      }
    } catch {
      // Ignore malformed history.
    }
  }, [historyStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(history.slice(0, 15)));
    } catch {
      // Ignore storage failures.
    }
  }, [history, historyStorageKey]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      abortRef.current = null;
    },
    [],
  );

  const averageMbps = useMemo(() => {
    if (!samples.length) return 0;
    return samples.reduce((sum, sample) => sum + sample.mbps, 0) / samples.length;
  }, [samples]);

  const bestMbps = useMemo(() => {
    if (!samples.length) return 0;
    return Math.max(...samples.map((sample) => sample.mbps));
  }, [samples]);

  const worstMbps = useMemo(() => {
    if (!samples.length) return 0;
    return Math.min(...samples.map((sample) => sample.mbps));
  }, [samples]);

  const averageLatencyMs = useMemo(() => {
    if (!samples.length) return 0;
    return samples.reduce((sum, sample) => sum + sample.latencyMs, 0) / samples.length;
  }, [samples]);

  const jitterMs = useMemo(() => {
    if (samples.length < 2) return 0;
    const variance =
      samples.reduce((sum, sample) => sum + Math.pow(sample.latencyMs - averageLatencyMs, 2), 0) / samples.length;
    return Math.sqrt(variance);
  }, [averageLatencyMs, samples]);

  const consistencyScore = useMemo(() => {
    if (samples.length < 2 || averageMbps <= 0) return samples.length ? 100 : 0;
    const variance =
      samples.reduce((sum, sample) => sum + Math.pow(sample.mbps - averageMbps, 2), 0) / samples.length;
    const stdDev = Math.sqrt(variance);
    return Math.max(0, Math.min(100, 100 - (stdDev / averageMbps) * 100));
  }, [averageMbps, samples]);

  const sampleLabels = useMemo(
    () => samples.map((sample) => `S${sample.iteration}`),
    [samples],
  );

  const networkProfile = useMemo(() => {
    if (!samples.length) {
      return { label: "No test data yet", tone: "info" as const };
    }

    if (averageMbps >= 120 && averageLatencyMs <= 20 && jitterMs <= 8) {
      return { label: "Excellent network profile", tone: "ok" as const };
    }
    if (averageMbps >= 50 && averageLatencyMs <= 40 && jitterMs <= 16) {
      return { label: "Strong network profile", tone: "info" as const };
    }
    if (averageMbps >= 15 && averageLatencyMs <= 80) {
      return { label: "Moderate network profile", tone: "warn" as const };
    }
    return { label: "Weak network profile", tone: "bad" as const };
  }, [averageLatencyMs, averageMbps, jitterMs, samples.length]);

  const runSpeedTest = useCallback(async () => {
    const safeBytes = Math.max(128_000, Math.min(5_000_000, Math.round(bytesPerSample)));
    const safeIterations = Math.max(1, Math.min(10, Math.round(iterations)));

    setRunning(true);
    setProgress(2);
    setStatus("Starting speed test...");
    setSamples([]);
    const nextSamples: InternetSpeedSample[] = [];
    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = Date.now();

    try {
      for (let index = 0; index < safeIterations; index += 1) {
        setStatus(`Measuring latency (${index + 1}/${safeIterations})...`);
        const pingStart = performance.now();
        const pingResponse = await fetch(`/api/speed-test?bytes=16000&t=${Date.now()}-${index}-ping`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!pingResponse.ok) {
          throw new Error("Latency probe failed.");
        }
        await pingResponse.arrayBuffer();
        const latencyMs = performance.now() - pingStart;

        setStatus(`Downloading sample ${index + 1}/${safeIterations}...`);
        const downloadStart = performance.now();
        const response = await fetch(`/api/speed-test?bytes=${safeBytes}&t=${Date.now()}-${index}-dl`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("Download request failed.");
        }
        const buffer = await response.arrayBuffer();
        const durationMs = Math.max(1, performance.now() - downloadStart);
        const mbps = (buffer.byteLength * 8) / (durationMs / 1000) / 1_000_000;

        nextSamples.push({
          id: `${Date.now()}-${index}`,
          iteration: index + 1,
          bytes: buffer.byteLength,
          durationMs,
          latencyMs,
          mbps,
        });
        setSamples([...nextSamples]);
        setProgress(Math.round(((index + 1) / safeIterations) * 100));
      }

      setLastRunAt(Date.now());
      const avg = nextSamples.reduce((sum, sample) => sum + sample.mbps, 0) / Math.max(1, nextSamples.length);
      const best = Math.max(...nextSamples.map((sample) => sample.mbps));
      const avgLatency =
        nextSamples.reduce((sum, sample) => sum + sample.latencyMs, 0) / Math.max(1, nextSamples.length);
      setHistory((current) => [
        {
          id: crypto.randomUUID(),
          checkedAt: Date.now(),
          avgMbps: avg,
          bestMbps: best,
          avgLatencyMs: avgLatency,
          sampleCount: nextSamples.length,
          bytesPerSample: safeBytes,
        },
        ...current,
      ].slice(0, 15));

      const elapsedMs = Date.now() - startedAt;
      setStatus(
        `Speed test complete: ${avg.toFixed(2)} Mbps average over ${safeIterations} sample(s) in ${(elapsedMs / 1000).toFixed(1)}s.`,
      );
      trackEvent("tool_internet_speed_test", {
        success: true,
        samples: safeIterations,
        bytesPerSample: safeBytes,
        avgMbps: Number(avg.toFixed(2)),
      });
    } catch (error) {
      const aborted =
        typeof error === "object" &&
        error !== null &&
        "name" in error &&
        (error as { name?: string }).name === "AbortError";
      setStatus(aborted ? "Speed test stopped." : "Speed test failed. Try again.");
      trackEvent("tool_internet_speed_test", { success: false });
      if (!nextSamples.length) {
        setProgress(0);
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }, [bytesPerSample, iterations]);

  const stopSpeedTest = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const exportCsv = useCallback(() => {
    if (!samples.length) return;
    const rows = samples.map((sample) => [
      String(sample.iteration),
      formatBytes(sample.bytes),
      sample.durationMs.toFixed(1),
      sample.latencyMs.toFixed(1),
      sample.mbps.toFixed(2),
    ]);
    downloadCsv("internet-speed-test.csv", ["Sample", "Payload", "Download ms", "Latency ms", "Mbps"], rows);
  }, [samples]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={MonitorUp}
        title="Internet speed test"
        subtitle="Measure download throughput, latency, jitter, and consistency using repeated in-browser samples."
      />

      <div className="field-grid">
        <label className="field">
          <span>Payload per sample (bytes)</span>
          <input
            type="number"
            min={128000}
            max={5000000}
            step={64000}
            value={bytesPerSample}
            onChange={(event) => setBytesPerSample(Number(event.target.value))}
          />
          <small className="supporting-text">
            Recommended: 500,000 to 2,000,000 bytes per sample.
          </small>
        </label>
        <label className="field">
          <span>Samples per test</span>
          <input type="number" min={1} max={10} value={iterations} onChange={(event) => setIterations(Number(event.target.value))} />
        </label>
      </div>

      <div className="button-row">
        <button className="action-button" type="button" onClick={() => void runSpeedTest()} disabled={running}>
          {running ? "Running..." : "Run speed test"}
        </button>
        <button className="action-button secondary" type="button" onClick={stopSpeedTest} disabled={!running}>
          Stop
        </button>
        <button className="action-button secondary" type="button" onClick={exportCsv} disabled={!samples.length}>
          <Download size={15} />
          Export CSV
        </button>
      </div>

      <div className="progress-panel" aria-live="polite">
        <p className="supporting-text">{status}</p>
        <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <small className="supporting-text">{progress}% complete</small>
      </div>

      <ResultList
        rows={[
          { label: "Average speed", value: samples.length ? `${averageMbps.toFixed(2)} Mbps` : "-" },
          { label: "Best speed", value: samples.length ? `${bestMbps.toFixed(2)} Mbps` : "-" },
          { label: "Worst speed", value: samples.length ? `${worstMbps.toFixed(2)} Mbps` : "-" },
          { label: "Average latency", value: samples.length ? `${averageLatencyMs.toFixed(1)} ms` : "-" },
          { label: "Jitter", value: samples.length ? `${jitterMs.toFixed(1)} ms` : "-" },
          { label: "Consistency", value: samples.length ? `${consistencyScore.toFixed(1)} / 100` : "-" },
          { label: "Last run", value: lastRunAt ? new Date(lastRunAt).toLocaleString("en-US") : "-" },
        ]}
      />

      {samples.length ? (
        <>
          <p className={`status-badge ${networkProfile.tone}`}>{networkProfile.label}</p>
          <div
            style={{
              display: "grid",
              gap: "0.9rem",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            }}
          >
            <SpeedMetricChart
              title="Download speed trend"
              values={samples.map((sample) => sample.mbps)}
              labels={sampleLabels}
              unit="Mbps"
              lineColor="#4aa3ff"
              areaColor="rgba(74, 163, 255, 0.18)"
            />
            <SpeedMetricChart
              title="Latency trend"
              values={samples.map((sample) => sample.latencyMs)}
              labels={sampleLabels}
              unit="ms"
              lineColor="#f59e0b"
              areaColor="rgba(245, 158, 11, 0.18)"
            />
          </div>
        </>
      ) : null}

      {samples.length ? (
        <div className="mini-panel">
          <h3>Sample breakdown</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Payload</th>
                  <th>Download (ms)</th>
                  <th>Latency (ms)</th>
                  <th>Speed (Mbps)</th>
                </tr>
              </thead>
              <tbody>
                {samples.map((sample) => (
                  <tr key={sample.id}>
                    <td>{sample.iteration}</td>
                    <td>{formatBytes(sample.bytes)}</td>
                    <td>{sample.durationMs.toFixed(1)}</td>
                    <td>{sample.latencyMs.toFixed(1)}</td>
                    <td>{sample.mbps.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Recent speed tests</h3>
          <button className="action-button secondary" type="button" onClick={() => setHistory([])} disabled={!history.length}>
            Clear history
          </button>
        </div>
        {history.length === 0 ? (
          <p className="supporting-text">No speed test history yet.</p>
        ) : (
          <ul className="plain-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <div className="history-line">
                  <strong>{entry.avgMbps.toFixed(2)} Mbps average</strong>
                  <span className="supporting-text">
                    Best {entry.bestMbps.toFixed(2)} Mbps | Latency {entry.avgLatencyMs.toFixed(1)} ms |{" "}
                    {entry.sampleCount} sample(s) at {formatBytes(entry.bytesPerSample)} |{" "}
                    {new Date(entry.checkedAt).toLocaleString("en-US")}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
