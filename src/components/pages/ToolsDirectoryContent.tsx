"use client";

import { ToolCard } from "@/components/ToolCard";
import { ToolSearch } from "@/components/ToolSearch";
import { ToolIcon } from "@/components/icons/ToolIcon";
import { useLocale } from "@/components/LocaleProvider";
import { getCategories } from "@/lib/categories";
import type { ToolDefinition } from "@/lib/types";

interface ToolsDirectoryContentProps {
  tools: ToolDefinition[];
}

export function ToolsDirectoryContent({ tools }: ToolsDirectoryContentProps) {
  const { t } = useLocale();
  const groups = getCategories()
    .map((category) => ({
      category,
      tools: tools.filter((tool) => tool.category === category.slug).sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .filter((group) => group.tools.length > 0);

  return (
    <div className="site-container page-stack u-page">
      <section className="u-page-hero u-page-hero-brand">
        <div className="u-page-hero-glow" aria-hidden="true" />
        <div className="u-page-hero-body">
          <p className="u-hero-pill">
            <span className="u-pulse" aria-hidden="true" />
            {tools.length} free tools · {groups.length} categories · no signup
          </p>
          <h1>
            {t("all_tools.title", undefined, "All Utiliora tools")}
          </h1>
          <p className="u-hero-lede">
            {t("all_tools.desc", undefined, "Use search to jump directly to the utility you need.")} Every tool is free, works in
            your browser and needs no account.
          </p>
        </div>
      </section>

      <ToolSearch tools={tools} />

      <nav className="u-jump-nav" aria-label="Jump to category">
        {groups.map(({ category, tools: groupTools }) => (
          <a key={`jump-${category.slug}`} href={`#cat-${category.slug}`} className={`u-filter cat-${category.slug}`}>
            <ToolIcon category={category.slug} size={20} variant="soft" />
            {t(`category.${category.slug}.title`, undefined, category.title)}
            <span className="u-count">{groupTools.length}</span>
          </a>
        ))}
      </nav>

      {groups.map(({ category, tools: groupTools }) => (
        <section key={category.slug} id={`cat-${category.slug}`} className="u-dir-group" aria-labelledby={`h-${category.slug}`}>
          <div className="section-head">
            <h2 id={`h-${category.slug}`} className="u-dir-heading">
              <ToolIcon category={category.slug} size={34} />
              {t(`category.${category.slug}.title`, undefined, category.title)}
              <span className="u-count">{groupTools.length}</span>
            </h2>
            <a href={`/${category.slug}`}>View category</a>
          </div>
          <div className="tool-grid">
            {groupTools.map((tool) => (
              <ToolCard key={`${tool.category}-${tool.slug}`} tool={tool} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
