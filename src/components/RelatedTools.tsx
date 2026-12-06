"use client";

import type { ToolDefinition } from "@/lib/types";
import { useLocale } from "@/components/LocaleProvider";
import { ToolIcon } from "@/components/icons/ToolIcon";

interface RelatedToolsProps {
  tools: ToolDefinition[];
}

export function RelatedTools({ tools }: RelatedToolsProps) {
  const { t } = useLocale();
  if (!tools.length) return null;

  return (
    <section className="related-tools">
      <h2>{t("related_tools.title", undefined, "Related tools")}</h2>
      <ul>
        {tools.map((tool) => (
          <li key={`${tool.category}-${tool.slug}`}>
            <a className="related-tool-link u-related" href={`/${tool.category}/${tool.slug}`}>
              <ToolIcon slug={tool.slug} category={tool.category} size={38} />
              <span>
                <strong>{tool.title}</strong>
                <p>{tool.summary}</p>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
