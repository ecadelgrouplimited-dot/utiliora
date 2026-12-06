"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { MONETAG, MONETAG_EXCLUDED_PREFIXES } from "@/lib/monetag";

/** Loads the Monetag ad tag site-wide (except excluded paths) once configured. */
export function MonetagScript() {
  const pathname = usePathname() ?? "";

  if (!MONETAG.tagSrc || !MONETAG.zoneId) return null;
  if (MONETAG_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;

  return (
    <Script
      id="monetag-tag"
      src={MONETAG.tagSrc}
      data-zone={MONETAG.zoneId}
      data-cfasync="false"
      strategy="afterInteractive"
    />
  );
}
