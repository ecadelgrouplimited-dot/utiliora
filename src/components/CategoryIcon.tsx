import { Glyph } from "@/components/icons/ToolIcon";
import type { ToolCategorySlug } from "@/lib/types";

const CATEGORY_GLYPH: Record<ToolCategorySlug, string> = {
  calculators: "cat-calculators",
  converters: "cat-converters",
  "seo-tools": "cat-seo",
  "image-tools": "cat-image",
  "branding-tools": "cat-branding",
  "developer-tools": "cat-developer",
  "productivity-tools": "cat-productivity",
};

interface CategoryIconProps {
  category: ToolCategorySlug;
  size?: number;
  className?: string;
}

/** Inline category glyph from the Utiliora icon library (inherits text colour). */
export function CategoryIcon({ category, size = 16, className }: CategoryIconProps) {
  return <Glyph name={CATEGORY_GLYPH[category] ?? "spark"} size={size} className={className} />;
}
