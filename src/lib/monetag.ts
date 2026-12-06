/**
 * Monetag configuration.
 *
 * Fill these in from the Monetag dashboard (Sites → your site → Get code).
 * Anything left empty is simply not rendered, so this is safe to ship blank.
 *
 * - verification: the `content` value of Monetag's site-verification meta tag
 *   (<meta name="monetag" content="...">).
 * - tagSrc + zoneId: the MultiTag / In-Page Push / Vignette script, e.g.
 *   <script src="https://xxxx.com/88/tag.min.js" data-zone="1234567" async data-cfasync="false"></script>
 *   → tagSrc = "https://xxxx.com/88/tag.min.js", zoneId = "1234567"
 *
 * Do NOT drop Monetag's push-notification `sw.js` into /public: it would replace
 * Utiliora's PWA service worker. Merge it into public/sw.js via importScripts instead.
 */
export const MONETAG = {
  verification: "",
  tagSrc: "https://quge5.com/88/tag.min.js",
  zoneId: "321593",
} as const;

/** Paths where ads must never load. */
export const MONETAG_EXCLUDED_PREFIXES = ["/admin"];
