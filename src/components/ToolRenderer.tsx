"use client";

import type { ToolDefinition } from "@/lib/types";
import { ToolRenderer as ToolRendererImpl } from "@/components/ToolRendererImpl";

/*
 * ToolRendererImpl is now only the dispatchers; each tool's implementation
 * lives in src/components/tools/<Tool>.tsx and is loaded with next/dynamic
 * (SSR kept), so a tool page ships only its own tool's code.
 */
interface ToolRendererProps {
  tool: ToolDefinition;
}

export function ToolRenderer({ tool }: ToolRendererProps) {
  return <ToolRendererImpl tool={tool} />;
}
