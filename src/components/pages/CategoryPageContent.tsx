"use client";

import { useMemo, useState } from "react";
import { AffiliateCard } from "@/components/AffiliateCard";
import { ToolCard } from "@/components/ToolCard";
import { ToolIcon } from "@/components/icons/ToolIcon";
import { useLocale } from "@/components/LocaleProvider";
import { getCategories } from "@/lib/categories";
import type { CategoryContent } from "@/lib/category-content";
import { getToolsByCategory } from "@/lib/tools";
import type { AffiliateOffer, ToolCategory, ToolDefinition } from "@/lib/types";
import type { UnitPairDefinition } from "@/lib/unit-pairs";

interface CategoryPageContentProps {
  category: ToolCategory;
  tools: ToolDefinition[];
  categoryAffiliateOffer: AffiliateOffer | null;
  unitPairs?: UnitPairDefinition[];
  content: CategoryContent;
}

export function CategoryPageContent({ category, tools, categoryAffiliateOffer, unitPairs, content }: CategoryPageContentProps) {
  const { t } = useLocale();
  const [filter, setFilter] = useState("");
  const title = t(`category.${category.slug}.title`, undefined, category.title);
  const description = t(`category.${category.slug}.description`, undefined, category.description);

  const popular = useMemo(
    () =>
      content.popular
        .map((slug) => tools.find((tool) => tool.slug === slug))
        .filter((tool): tool is ToolDefinition => Boolean(tool)),
    [content.popular, tools],
  );

  const filtered = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const sorted = [...tools].sort((a, b) => a.title.localeCompare(b.title));
    if (!needle) return sorted;
    return sorted.filter((tool) =>
      `${tool.title} ${tool.summary} ${tool.keywords.join(" ")}`.toLowerCase().includes(needle),
    );
  }, [filter, tools]);

  const otherCategories = getCategories().filter((item) => item.slug !== category.slug);
  const showPopular = popular.length > 1 && tools.length > 8;

  return (
    <div className="site-container page-stack u-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{t("tool.breadcrumb_home", undefined, "Home")}</a>
        <span>/</span>
        <span aria-current="page">{title}</span>
      </nav>

      <section className={`u-page-hero cat-${category.slug}`}>
        <div className="u-page-hero-glow" aria-hidden="true" />
        <ToolIcon category={category.slug} size={76} className="u-page-hero-icon" />
        <div className="u-page-hero-body">
          <p className="u-hero-pill">
            <span className="u-pulse" aria-hidden="true" />
            {tools.length} free {tools.length === 1 ? "tool" : "tools"} · no signup
          </p>
          <h1>{title}</h1>
          <p className="u-page-hero-headline">{content.headline}</p>
          <p className="u-hero-lede">{description}</p>
        </div>
      </section>

      {showPopular ? (
        <section aria-labelledby="popular-heading">
          <div className="section-head">
            <h2 id="popular-heading">Most popular {title.toLowerCase()}</h2>
          </div>
          <div className="tool-grid">
            {popular.slice(0, 8).map((tool) => (
              <ToolCard key={`popular-${tool.slug}`} tool={tool} />
            ))}
          </div>
        </section>
      ) : null}

      {categoryAffiliateOffer ? <AffiliateCard offer={categoryAffiliateOffer} /> : null}

      <section aria-labelledby="all-heading">
        <div className="section-head u-filter-head">
          <h2 id="all-heading">
            All {title.toLowerCase()} <span className="u-count">{tools.length}</span>
          </h2>
          {tools.length > 6 ? (
            <label className="u-inline-filter">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="7" />
                <path d="m15.5 15.5 5 5" />
              </svg>
              <span className="sr-only">Filter {title}</span>
              <input
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder={`Filter ${tools.length} tools…`}
              />
            </label>
          ) : null}
        </div>
        {filtered.length ? (
          <div className="tool-grid">
            {filtered.map((tool) => (
              <ToolCard key={`${tool.category}-${tool.slug}`} tool={tool} />
            ))}
          </div>
        ) : (
          <p className="supporting-text">
            No {title.toLowerCase()} match “{filter}”. <a href={`/tools?q=${encodeURIComponent(filter)}`}>Search all tools</a>
          </p>
        )}
      </section>

      {unitPairs?.length ? (
        <section className="content-block u-band">
          <h2>Popular conversions</h2>
          <p>Jump straight to a dedicated converter with the formula and a full conversion table.</p>
          <div className="chip-row">
            {unitPairs.map((pairDef) => (
              <a key={pairDef.slug} className="chip-link" href={`/converters/${pairDef.slug}`}>
                {pairDef.fromAbbr} to {pairDef.toAbbr}
              </a>
            ))}
          </div>
        </section>
      ) : null}

      <section className="content-block u-prose">
        <h2>About Utiliora {title.toLowerCase()}</h2>
        {content.intro.map((paragraph) => (
          <p key={paragraph.slice(0, 32)}>{paragraph}</p>
        ))}
      </section>

      <section className="faq" aria-label="Frequently asked questions">
        <h2>{title}: frequently asked questions</h2>
        {content.faq.map((item) => (
          <details key={item.question}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </section>

      <section aria-labelledby="explore-heading">
        <div className="section-head">
          <h2 id="explore-heading">Explore other categories</h2>
        </div>
        <div className="u-cat-rail">
          {otherCategories.map((item) => {
            const count = getToolsByCategory(item.slug).length;
            return (
              <a key={`rail-${item.slug}`} href={`/${item.slug}`} className={`u-cat-pill cat-${item.slug}`}>
                <ToolIcon category={item.slug} size={36} />
                <span>
                  <strong>{t(`category.${item.slug}.title`, undefined, item.title)}</strong>
                  <small>{t("home.tools_available", { count }, `${count} tools available`)}</small>
                </span>
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}
