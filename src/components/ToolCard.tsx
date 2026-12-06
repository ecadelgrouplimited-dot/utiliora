"use client";

import { getCategory } from "@/lib/categories";
import { useLocale } from "@/components/LocaleProvider";
import type { ToolDefinition } from "@/lib/types";
import { ToolIcon } from "@/components/icons/ToolIcon";

interface ToolCardProps {
  tool: ToolDefinition;
}

export function ToolCard({ tool }: ToolCardProps) {
  const { t } = useLocale();
  const category = getCategory(tool.category);
  const categoryShort = category
    ? t(`category.${category.slug}.short`, undefined, category.shortTitle)
    : t("tool_card.tool", undefined, "Tool");
  const href = `/${tool.category}/${tool.slug}`;

  return (
    <article className={`tool-card u-card cat-${tool.category}`}>
      <div className="u-card-top">
        <ToolIcon slug={tool.slug} category={tool.category} size={46} />
        <span className="u-card-cat">{categoryShort}</span>
      </div>
      <h3 className="tool-card-title">
        <a href={href} className="u-card-link">
          {tool.title}
        </a>
      </h3>
      <p className="tool-card-summary">{tool.summary}</p>
      <span className="u-card-cta" aria-hidden="true">
        {t("tool_card.open_tool", undefined, "Open tool")}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </article>
  );
}
