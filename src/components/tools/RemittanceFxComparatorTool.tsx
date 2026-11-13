"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  CreditCard,
  Copy,
  Download,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  compareRemittanceRoutes,
  createDefaultRemittanceProviders,
  estimateMonthlySavings,
  formatDeliveryLabel,
  REMITTANCE_CORRIDOR_PRESETS,
  type RemittanceProviderInput,
} from "@/lib/remittance";
import {
  CurrencyOption,
  INVOICE_AFRICAN_PRIORITY,
  INVOICE_LOCAL_CURRENCIES,
  ResultList,
  ToolHeading,
  copyTextToClipboard,
  downloadCsv,
  downloadTextFile,
  formatCurrencyWithCode,
  formatNumericValue,
  mergeCurrencyOptions,
  safeNumberValue,
} from "./shared";

type RemittanceRateMode = "live" | "manual";

export function RemittanceFxComparatorTool() {
  const [sendCountry, setSendCountry] = useState("United States");
  const [receiveCountry, setReceiveCountry] = useState("Nigeria");
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("NGN");
  const [sendAmount, setSendAmount] = useState("300");
  const [transfersPerMonth, setTransfersPerMonth] = useState("2");
  const [rateMode, setRateMode] = useState<RemittanceRateMode>("live");
  const [manualRate, setManualRate] = useState("");
  const [marketRate, setMarketRate] = useState(0);
  const [rateDate, setRateDate] = useState("");
  const [rateSource, setRateSource] = useState("pending");
  const [loadingRate, setLoadingRate] = useState(false);
  const [status, setStatus] = useState("Choose a corridor, confirm the FX rate, and compare routes.");
  const [providers, setProviders] = useState<RemittanceProviderInput[]>(() => createDefaultRemittanceProviders());
  const [currencyOptions, setCurrencyOptions] = useState<CurrencyOption[]>(INVOICE_LOCAL_CURRENCIES);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const loadCurrencies = async () => {
      try {
        const response = await fetch("/api/currencies", { signal: controller.signal });
        if (!response.ok) throw new Error("Currency API unavailable");
        const payload = (await response.json()) as {
          currencies?: Array<{ code?: string; name?: string }>;
        };
        const normalized = (payload.currencies ?? [])
          .filter((item) => item && typeof item === "object")
          .map((item) => ({
            code: typeof item.code === "string" ? item.code.trim().toUpperCase() : "",
            name: typeof item.name === "string" ? item.name.trim() : "",
          }))
          .filter((item) => /^[A-Z]{3}$/.test(item.code) && item.name)
          .sort((left, right) => left.code.localeCompare(right.code));
        if (!normalized.length) throw new Error("No currencies returned");
        if (!cancelled) {
          setCurrencyOptions(mergeCurrencyOptions(normalized, INVOICE_AFRICAN_PRIORITY));
        }
      } catch {
        if (!cancelled) {
          setCurrencyOptions(INVOICE_LOCAL_CURRENCIES);
        }
      }
    };

    void loadCurrencies();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const refreshRate = useCallback(async () => {
    if (fromCurrency === toCurrency) {
      setMarketRate(1);
      setRateDate(new Date().toISOString().slice(0, 10));
      setRateSource("identity");
      return;
    }

    setLoadingRate(true);
    try {
      const response = await fetch(`/api/exchange-rate?from=${encodeURIComponent(fromCurrency)}&to=${encodeURIComponent(toCurrency)}`);
      const payload = (await response.json()) as {
        ok?: boolean;
        rate?: number;
        source?: string;
        date?: string;
        message?: string;
      };
      if (!response.ok || !payload.ok || typeof payload.rate !== "number" || payload.rate <= 0) {
        throw new Error(payload.message || "Could not load exchange rate.");
      }
      setMarketRate(payload.rate);
      setRateSource(payload.source || "live");
      setRateDate(payload.date || "");
      setStatus(`Loaded live reference rate for ${fromCurrency}/${toCurrency}.`);
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Could not load exchange rate.";
      setStatus(message);
    } finally {
      setLoadingRate(false);
    }
  }, [fromCurrency, toCurrency]);

  useEffect(() => {
    if (rateMode !== "live") return;
    void refreshRate();
  }, [fromCurrency, rateMode, refreshRate, toCurrency]);

  const applyCorridorPreset = useCallback((presetId: string) => {
    const preset = REMITTANCE_CORRIDOR_PRESETS.find((entry) => entry.id === presetId);
    if (!preset) return;
    setSendCountry(preset.sendCountry);
    setReceiveCountry(preset.receiveCountry);
    setFromCurrency(preset.fromCurrency);
    setToCurrency(preset.toCurrency);
    setSendAmount(String(preset.suggestedAmount));
    setStatus(`Loaded ${preset.label}.`);
  }, []);

  const updateProvider = useCallback((id: string, patch: Partial<RemittanceProviderInput>) => {
    setProviders((current) => current.map((provider) => (provider.id === id ? { ...provider, ...patch } : provider)));
  }, []);

  const removeProvider = useCallback((id: string) => {
    setProviders((current) => {
      if (current.length <= 2) return current;
      return current.filter((provider) => provider.id !== id);
    });
  }, []);

  const addProvider = useCallback(() => {
    const nextId = `custom-${Date.now()}`;
    setProviders((current) => [
      ...current,
      {
        id: nextId,
        name: `Custom route ${current.length + 1}`,
        fixedFee: 3,
        percentFee: 0.8,
        fxSpreadPercent: 1.3,
        deliveryHours: 12,
        payoutType: "bank",
        note: "Editable comparison scenario.",
      },
    ]);
    setStatus("Added a new provider scenario.");
  }, []);

  const safeSendAmount = Math.max(0, safeNumberValue(sendAmount));
  const safeTransfersPerMonth = Math.max(1, Math.round(safeNumberValue(transfersPerMonth) || 1));
  const effectiveRate = rateMode === "manual" ? Math.max(0, safeNumberValue(manualRate)) : marketRate;
  const comparison = useMemo(
    () =>
      compareRemittanceRoutes({
        sendAmount: safeSendAmount,
        marketRate: effectiveRate,
        providers,
      }),
    [effectiveRate, providers, safeSendAmount],
  );
  const worstRoute = useMemo(
    () => [...comparison.rows].sort((left, right) => left.recipientAmount - right.recipientAmount)[0] ?? null,
    [comparison.rows],
  );
  const monthlyBoost = useMemo(
    () => estimateMonthlySavings(comparison.bestRoute, worstRoute, safeTransfersPerMonth),
    [comparison.bestRoute, safeTransfersPerMonth, worstRoute],
  );
  const bestRoute = comparison.bestRoute;
  const lowestCostRoute = comparison.lowestCostRoute;
  const fastestRoute = comparison.fastestRoute;
  const maxRecipient = Math.max(1, ...comparison.rows.map((row) => row.recipientAmount));
  const maxCost = Math.max(1, ...comparison.rows.map((row) => row.totalCostInSendCurrency));
  const maxHours = Math.max(1, ...comparison.rows.map((row) => row.deliveryHours));

  const exportRows = useMemo(
    () =>
      comparison.rows.map((row) => [
        row.name,
        row.payoutType,
        String(row.deliveryHours),
        String(row.fixedFee),
        String(row.percentFee),
        String(row.feeAmount),
        String(row.fxSpreadPercent),
        String(row.appliedRate),
        String(row.recipientAmount),
        String(row.totalCostInSendCurrency),
        String(row.overallScore),
        row.note,
      ]),
    [comparison.rows],
  );

  const summaryText = useMemo(() => {
    if (!bestRoute) return "No remittance comparison results yet.";
    return [
      `Corridor: ${sendCountry} (${fromCurrency}) to ${receiveCountry} (${toCurrency})`,
      `Send amount: ${formatCurrencyWithCode(safeSendAmount, fromCurrency)}`,
      `Reference rate: ${effectiveRate > 0 ? formatNumericValue(effectiveRate) : "Not available"}`,
      `Best route today: ${bestRoute.name}`,
      `Recipient gets: ${formatCurrencyWithCode(bestRoute.recipientAmount, toCurrency)}`,
      `Total cost: ${formatCurrencyWithCode(bestRoute.totalCostInSendCurrency, fromCurrency)}`,
      `Delivery: ${formatDeliveryLabel(bestRoute.deliveryHours)}`,
      `Monthly boost vs worst route (${safeTransfersPerMonth}x/month): ${formatCurrencyWithCode(monthlyBoost, toCurrency)}`,
    ].join("\n");
  }, [bestRoute, effectiveRate, fromCurrency, monthlyBoost, receiveCountry, safeSendAmount, safeTransfersPerMonth, sendCountry, toCurrency]);

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={CreditCard}
        title="Remittance fee & FX comparator"
        subtitle="Compare transfer routes by fee, FX spread, payout type, delivery speed, and recipient amount using live reference rates."
      />

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Corridor presets</h3>
          <span className="supporting-text">Start from a common transfer route, then edit currencies or provider assumptions.</span>
        </div>
        <div className="chip-list">
          {REMITTANCE_CORRIDOR_PRESETS.map((preset) => (
            <button key={preset.id} className="chip-button" type="button" onClick={() => applyCorridorPreset(preset.id)}>
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field-grid">
        <label className="field">
          <span>Send country / corridor label</span>
          <input type="text" value={sendCountry} onChange={(event) => setSendCountry(event.target.value)} />
        </label>
        <label className="field">
          <span>Receive country / corridor label</span>
          <input type="text" value={receiveCountry} onChange={(event) => setReceiveCountry(event.target.value)} />
        </label>
        <label className="field">
          <span>Send amount</span>
          <input type="number" min={0} step={1} value={sendAmount} onChange={(event) => setSendAmount(event.target.value)} />
        </label>
        <label className="field">
          <span>Transfers per month</span>
          <input
            type="number"
            min={1}
            step={1}
            value={transfersPerMonth}
            onChange={(event) => setTransfersPerMonth(event.target.value)}
          />
        </label>
        <label className="field">
          <span>From currency</span>
          <select value={fromCurrency} onChange={(event) => setFromCurrency(event.target.value)}>
            {currencyOptions.map((option) => (
              <option key={`send-${option.code}`} value={option.code}>
                {option.code} - {option.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>To currency</span>
          <select value={toCurrency} onChange={(event) => setToCurrency(event.target.value)}>
            {currencyOptions.map((option) => (
              <option key={`receive-${option.code}`} value={option.code}>
                {option.code} - {option.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="button-row">
        <button
          className={`chip-button${rateMode === "live" ? " active" : ""}`}
          type="button"
          onClick={() => setRateMode("live")}
          aria-pressed={rateMode === "live"}
        >
          Live rate
        </button>
        <button
          className={`chip-button${rateMode === "manual" ? " active" : ""}`}
          type="button"
          onClick={() => setRateMode("manual")}
          aria-pressed={rateMode === "manual"}
        >
          Manual rate
        </button>
        <button className="action-button secondary" type="button" onClick={() => void refreshRate()} disabled={loadingRate}>
          <RefreshCw size={15} />
          {loadingRate ? "Refreshing..." : "Refresh rate"}
        </button>
        <button className="action-button secondary" type="button" onClick={() => setProviders(createDefaultRemittanceProviders())}>
          Reset providers
        </button>
        <button className="action-button secondary" type="button" onClick={addProvider}>
          <Plus size={15} />
          Add route
        </button>
      </div>

      <div className="field-grid">
        {rateMode === "manual" ? (
          <label className="field">
            <span>Manual FX rate (1 {fromCurrency} = ? {toCurrency})</span>
            <input type="number" min={0} step={0.0001} value={manualRate} onChange={(event) => setManualRate(event.target.value)} />
          </label>
        ) : (
          <div className="mini-panel">
            <h3>Live reference rate</h3>
            <p className="supporting-text">
              {effectiveRate > 0
                ? `1 ${fromCurrency} = ${formatNumericValue(effectiveRate)} ${toCurrency}`
                : "Live rate unavailable. Refresh or switch to manual mode."}
            </p>
            <p className="supporting-text">Source: {rateSource}{rateDate ? ` | Date: ${rateDate}` : ""}</p>
          </div>
        )}
        <div className="mini-panel">
          <h3>What this compares</h3>
          <p className="supporting-text">
            Each route assumes the same send amount, then subtracts transfer fees and FX spread before calculating what the recipient actually gets.
          </p>
        </div>
      </div>

      {status ? <p className="supporting-text">{status}</p> : null}

      {bestRoute ? (
        <ResultList
          rows={[
            { label: "Best route today", value: bestRoute.name, hint: `${formatCurrencyWithCode(bestRoute.recipientAmount, toCurrency)} received` },
            {
              label: "Lowest cost route",
              value: lowestCostRoute?.name ?? "N/A",
              hint: lowestCostRoute ? formatCurrencyWithCode(lowestCostRoute.totalCostInSendCurrency, fromCurrency) : undefined,
            },
            {
              label: "Fastest payout",
              value: fastestRoute?.name ?? "N/A",
              hint: fastestRoute ? formatDeliveryLabel(fastestRoute.deliveryHours) : undefined,
            },
            {
              label: "Family-budget impact",
              value: formatCurrencyWithCode(monthlyBoost, toCurrency),
              hint: `${safeTransfersPerMonth} transfer${safeTransfersPerMonth === 1 ? "" : "s"} per month versus the weakest route`,
            },
          ]}
        />
      ) : null}

      <div className="mini-panel">
        <div className="panel-head">
          <h3>Route assumptions</h3>
          <span className="supporting-text">Edit fee, spread, speed, and payout type for each route.</span>
        </div>
        <div className="plain-list">
          {providers.map((provider) => (
            <div key={provider.id} className="mini-panel" style={{ marginBottom: 12 }}>
              <div className="field-grid">
                <label className="field">
                  <span>Route name</span>
                  <input type="text" value={provider.name} onChange={(event) => updateProvider(provider.id, { name: event.target.value })} />
                </label>
                <label className="field">
                  <span>Fixed fee ({fromCurrency})</span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={provider.fixedFee}
                    onChange={(event) => updateProvider(provider.id, { fixedFee: Math.max(0, safeNumberValue(event.target.value)) })}
                  />
                </label>
                <label className="field">
                  <span>Percent fee (%)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={provider.percentFee}
                    onChange={(event) => updateProvider(provider.id, { percentFee: Math.max(0, safeNumberValue(event.target.value)) })}
                  />
                </label>
                <label className="field">
                  <span>FX spread (%)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={provider.fxSpreadPercent}
                    onChange={(event) => updateProvider(provider.id, { fxSpreadPercent: Math.max(0, safeNumberValue(event.target.value)) })}
                  />
                </label>
                <label className="field">
                  <span>Delivery time (hours)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.25}
                    value={provider.deliveryHours}
                    onChange={(event) => updateProvider(provider.id, { deliveryHours: Math.max(0, safeNumberValue(event.target.value)) })}
                  />
                </label>
                <label className="field">
                  <span>Payout type</span>
                  <select
                    value={provider.payoutType}
                    onChange={(event) =>
                      updateProvider(provider.id, {
                        payoutType: event.target.value as RemittanceProviderInput["payoutType"],
                      })
                    }
                  >
                    <option value="bank">Bank deposit</option>
                    <option value="mobile-wallet">Mobile wallet</option>
                    <option value="cash-pickup">Cash pickup</option>
                    <option value="card">Card payout</option>
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Scenario note</span>
                <input type="text" value={provider.note} onChange={(event) => updateProvider(provider.id, { note: event.target.value })} />
              </label>
              <div className="button-row">
                <button className="action-button secondary" type="button" onClick={() => removeProvider(provider.id)} disabled={providers.length <= 2}>
                  <Trash2 size={15} />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {comparison.rows.length ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>Best route today</h3>
            <span className="supporting-text">
              {bestRoute ? `${bestRoute.name} sends the highest recipient amount on these assumptions.` : "No comparison yet."}
            </span>
          </div>
          {bestRoute ? (
            <p className="supporting-text">
              Recipient gets {formatCurrencyWithCode(bestRoute.recipientAmount, toCurrency)} with {formatDeliveryLabel(bestRoute.deliveryHours)} delivery and
              total send-side cost of {formatCurrencyWithCode(bestRoute.totalCostInSendCurrency, fromCurrency)}.
            </p>
          ) : null}
        </div>
      ) : null}

      {comparison.rows.length ? (
        <div className="mini-panel">
          <div className="panel-head">
            <h3>Comparison table</h3>
            <span className="supporting-text">Fee vs speed vs payout tradeoff chart</span>
          </div>
          <ul className="plain-list">
            {comparison.rows.map((row) => (
              <li key={row.id}>
                <div className="history-line">
                  <strong>{row.name}</strong>
                  <span className={`status-badge ${bestRoute?.id === row.id ? "ok" : row === lowestCostRoute ? "info" : "warn"}`}>
                    Score {formatNumericValue(row.overallScore)}
                  </span>
                </div>
                <small className="supporting-text">
                  Recipient: {formatCurrencyWithCode(row.recipientAmount, toCurrency)} | Cost: {formatCurrencyWithCode(row.totalCostInSendCurrency, fromCurrency)} | Delivery: {formatDeliveryLabel(row.deliveryHours)} | Payout: {row.payoutType}
                </small>
                <div className="field-grid">
                  <div>
                    <small className="supporting-text">Recipient amount</small>
                    <div className="limit-meter">
                      <div className="limit-meter-fill" style={{ width: `${(row.recipientAmount / maxRecipient) * 100}%` }} />
                    </div>
                  </div>
                  <div>
                    <small className="supporting-text">Total cost</small>
                    <div className="limit-meter">
                      <div className="limit-meter-fill" style={{ width: `${(row.totalCostInSendCurrency / maxCost) * 100}%` }} />
                    </div>
                  </div>
                  <div>
                    <small className="supporting-text">Delivery time</small>
                    <div className="limit-meter">
                      <div className="limit-meter-fill" style={{ width: `${(row.deliveryHours / maxHours) * 100}%` }} />
                    </div>
                  </div>
                </div>
                <small className="supporting-text">
                  Fee: {formatCurrencyWithCode(row.feeAmount, fromCurrency)} | FX spread cost: {formatCurrencyWithCode(row.spreadCostInSendCurrency, fromCurrency)} | Applied rate: {formatNumericValue(row.appliedRate)}
                </small>
                {row.note ? <small className="supporting-text">{row.note}</small> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="button-row">
        <button className="action-button secondary" type="button" disabled={!comparison.rows.length} onClick={() => downloadTextFile("remittance-comparison.json", JSON.stringify({
          sendCountry,
          receiveCountry,
          fromCurrency,
          toCurrency,
          sendAmount: safeSendAmount,
          transfersPerMonth: safeTransfersPerMonth,
          rateMode,
          effectiveRate,
          rateSource,
          rateDate,
          providers,
          comparison,
        }, null, 2), "application/json;charset=utf-8;")}>
          <Download size={15} />
          JSON
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!exportRows.length}
          onClick={() =>
            downloadCsv(
              "remittance-comparison.csv",
              ["Route", "Payout", "Hours", "Fixed Fee", "Percent Fee", "Fee Amount", "FX Spread %", "Applied Rate", "Recipient Amount", "Total Cost", "Score", "Note"],
              exportRows,
            )
          }
        >
          <Download size={15} />
          CSV
        </button>
        <button
          className="action-button secondary"
          type="button"
          disabled={!comparison.rows.length}
          onClick={async () => {
            const ok = await copyTextToClipboard(summaryText);
            setStatus(ok ? "Comparison summary copied." : "Could not copy summary.");
          }}
        >
          <Copy size={15} />
          Copy summary
        </button>
      </div>
    </section>
  );
}
