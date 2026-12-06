"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ToolIcon } from "@/components/icons/ToolIcon";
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
    <section className="search-panel u-search" aria-label="Tool search">
      <div className="u-search-head">
        <label className="field-label" htmlFor="tool-search-input">
          {t("tool_search.label", undefined, "Search tools & unit converters")}
        </label>
        <span className="u-kbd-hint" aria-hidden="true">
          Press <kbd>/</kbd> or <kbd>⌘</kbd>
          <kbd>K</kbd>
        </span>
      </div>
      <div className="u-search-box">
        <svg className="u-search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="7" />
          <path d="m15.5 15.5 5 5" />
        </svg>
        <input
          ref={inputRef}
          id="tool-search-input"
          className="text-input u-search-input"
          type="search"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(
            "tool_search.placeholder",
            undefined,
            "Search: Percentage, WebP to PNG, JWT, Regex, Subtitle, cm to feet...",
          )}
        />
      </div>
      <div className="u-filter-row" role="group" aria-label="Filter by category">
        {CATEGORY_FILTERS.map((cat) => (
          <button
            key={cat.value}
            type="button"
            className={`u-filter${activeCategory === cat.value ? " is-active" : ""}${cat.value !== "all" ? ` cat-${cat.value}` : ""}`}
            aria-pressed={activeCategory === cat.value}
            onClick={() => setActiveCategory(cat.value)}
          >
            {cat.value !== "all" ? <CategoryIcon category={cat.value} size={14} /> : null}
            {cat.label}
          </button>
        ))}
      </div>
      {!query && (
        <div className="u-trending">
          <span>Trending</span>
          {QUICK_SEARCH_CHIPS.map((chip) => (
            <button key={chip} type="button" className="u-trend-chip" onClick={() => setQuery(chip)}>
              {chip}
            </button>
          ))}
        </div>
      )}
      <p className="supporting-text u-search-count">
        {query
          ? t("tool_search.results_found", { count: totalCount }, `${totalCount} result(s) found.`)
          : t("tool_search.popular_tools", undefined, "Popular & featured tools")}
      </p>
      <ul className="search-results u-results" role="list">
        {unitPairMatches.map((pair) => (
          <li key={`pair-${pair.slug}`}>
            <a href={`/converters/${pair.slug}`} className="u-result">
              <ToolIcon category="converters" size={40} variant="soft" />
              <span className="u-result-text">
                <span className="u-result-title">{buildPairTitle(pair)}</span>
                <small>
                  Instant unit converter · 1 {pair.fromAbbr} = {getUnitRate(pair)} {pair.toAbbr}
                </small>
              </span>
            </a>
          </li>
        ))}
        {results.map((tool) => (
          <li key={`${tool.category}-${tool.slug}`}>
            <a href={`/${tool.category}/${tool.slug}`} className="u-result">
              <ToolIcon slug={tool.slug} category={tool.category} size={40} />
              <span className="u-result-text">
                <span className="u-result-title">{tool.title}</span>
                <small>{tool.summary}</small>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
