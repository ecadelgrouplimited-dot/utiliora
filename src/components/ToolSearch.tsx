"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import type { ToolCategorySlug, ToolDefinition } from "@/lib/types";
import { buildPairTitle, getUnitRate, searchUnitPairs } from "@/lib/unit-pairs";

interface ToolSearchProps {
  tools: ToolDefinition[];
}

const CATEGORY_FILTERS: Array<{ value: "all" | ToolCategorySlug; label: string }> = [
  { value: "all", label: "All tools" },
  { value: "calculators", label: "Calculators" },
  { value: "converters", label: "Converters" },
  { value: "image-tools", label: "Image & PDF" },
  { value: "developer-tools", label: "Developer" },
  { value: "seo-tools", label: "SEO & Text" },
  { value: "productivity-tools", label: "Productivity" },
  { value: "branding-tools", label: "Branding" },
];

const QUICK_SEARCH_CHIPS = [
  "Percentage",
  "WebP to PNG",
  "JWT Decoder",
  "Subtitle Studio",
  "Regex Tester",
  "Case Converter",
  "Auto Loan",
  "cm to feet",
];

export function ToolSearch({ tools }: ToolSearchProps) {
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"all" | ToolCategorySlug>("all");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q");
    if (initial) setQuery(initial);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
      if (
        event.key === "/" &&
        document.activeElement &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName) &&
        !(document.activeElement as HTMLElement).isContentEditable
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const results = useMemo(() => {
    const filteredByCategory =
      activeCategory === "all" ? tools : tools.filter((tool) => tool.category === activeCategory);
    const normalized = query.trim().toLowerCase();
    if (!normalized) return filteredByCategory.slice(0, 18);

    const tokens = normalized.split(/[\s\-_/]+/).filter(Boolean);
    if (tokens.length === 0) return filteredByCategory.slice(0, 18);

    const scored: Array<{ tool: ToolDefinition; score: number }> = [];
    for (const tool of filteredByCategory) {
      const titleLower = tool.title.toLowerCase();
      const slugLower = tool.slug.replace(/-/g, " ").toLowerCase();
      const keywordsLower = tool.keywords.join(" ").toLowerCase();
      const summaryLower = tool.summary.toLowerCase();
      const haystack = `${titleLower} ${slugLower} ${summaryLower} ${tool.description.toLowerCase()} ${keywordsLower}`;

      if (!tokens.every((token) => haystack.includes(token))) continue;

      let score = 10;
      if (titleLower === normalized || slugLower === normalized) score += 100;
      if (titleLower.startsWith(normalized)) score += 60;
      if (titleLower.includes(normalized)) score += 45;
      if (tool.keywords.some((kw) => kw.toLowerCase() === normalized)) score += 55;
      if (keywordsLower.includes(normalized)) score += 30;
      if (summaryLower.includes(normalized)) score += 18;
      for (const token of tokens) {
        if (titleLower.includes(token)) score += 14;
        if (keywordsLower.includes(token)) score += 8;
      }
      scored.push({ tool, score });
    }

    return scored
      .sort((a, b) => b.score - a.score || a.tool.title.localeCompare(b.tool.title))
      .slice(0, 24)
      .map((item) => item.tool);
  }, [activeCategory, query, tools]);

  const unitPairMatches = useMemo(() => {
    if (activeCategory !== "all" && activeCategory !== "converters") return [];
    return searchUnitPairs(query, 6);
  }, [activeCategory, query]);

  const totalCount = results.length + unitPairMatches.length;

  return (
    <section className="search-panel" aria-label="Tool search">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
        <label className="field-label" htmlFor="tool-search-input" style={{ margin: 0 }}>
          {t("tool_search.label", undefined, "Search 95+ tools & 90+ unit converters")}
        </label>
        <span className="pill" style={{ fontSize: "0.72rem" }} aria-hidden="true">
          Press / or ⌘K to search
        </span>
      </div>
      <div style={{ position: "relative" }}>
        <input
          ref={inputRef}
          id="tool-search-input"
          className="text-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(
            "tool_search.placeholder",
            undefined,
            "Search: Percentage, WebP to PNG, JWT, Regex, Subtitle, cm to feet...",
          )}
        />
      </div>
      <div className="hero-badges" style={{ marginTop: "0.15rem", gap: "0.35rem" }}>
        {CATEGORY_FILTERS.map((cat) => (
          <button
            key={cat.value}
            type="button"
            className="action-button"
            onClick={() => setActiveCategory(cat.value)}
            style={{
              padding: "0.26rem 0.62rem",
              fontSize: "0.76rem",
              background: activeCategory === cat.value ? "var(--accent)" : undefined,
              color: activeCategory === cat.value ? "#fff" : undefined,
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>
      {!query && (
        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
          <span className="supporting-text" style={{ fontSize: "0.76rem" }}>Trending:</span>
          {QUICK_SEARCH_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="pill"
              onClick={() => setQuery(chip)}
              style={{ cursor: "pointer", background: "var(--surface)", fontSize: "0.74rem" }}
            >
              {chip}
            </button>
          ))}
        </div>
      )}
      <p className="supporting-text">
        {query
          ? t("tool_search.results_found", { count: totalCount }, `${totalCount} result(s) found.`)
          : t("tool_search.popular_tools", undefined, "Popular & featured tools:")}
      </p>
      <ul className="search-results" role="list">
        {unitPairMatches.map((pair) => (
          <li key={`pair-${pair.slug}`}>
            <Link href={`/converters/${pair.slug}`}>
              <span>{buildPairTitle(pair)}</span>
              <small>
                Instant unit converter · 1 {pair.fromAbbr} = {getUnitRate(pair)} {pair.toAbbr}
              </small>
            </Link>
          </li>
        ))}
        {results.map((tool) => (
          <li key={`${tool.category}-${tool.slug}`}>
            <Link href={`/${tool.category}/${tool.slug}`}>
              <span>{tool.title}</span>
              <small>{tool.summary}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
