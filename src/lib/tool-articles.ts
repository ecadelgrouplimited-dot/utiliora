import { buildEnhancedToolFaq } from "@/lib/tool-content";
import type { ToolDefinition, ToolFaq } from "@/lib/types";

/**
 * Hand-written, per-tool editorial content for high-priority tools.
 * Unlike the category-templated guidance in tool-content.ts, every string
 * here is unique to one tool — this is what lets individual tool pages rank
 * on their own merits instead of sharing boilerplate with 80 siblings.
 */
export interface ToolArticle {
  intro: string[];
  useCases: string[];
  tips: string[];
  faq: ToolFaq[];
}

const ARTICLES: Record<string, ToolArticle> = {
  "calculators/age-calculator": {
    intro: [
      "The Age Calculator turns a birth date into a complete age breakdown: years, months, and days, plus total days lived and a countdown to the next birthday. Because you can also set a custom target date, it doubles as a date-difference calculator for anniversaries, contracts, visa windows, and eligibility cut-offs.",
      "Everything runs instantly in your browser. There is no form to submit and no account to create — change either date and the result updates as you type.",
    ],
    useCases: [
      "Check exact age in years, months, and days for school enrollment, sports leagues, or visa and retirement eligibility rules that use precise cut-off dates.",
      "Work out someone's age on a specific past or future date, such as the first day of a school year or the date of a scheduled exam.",
      "Count the exact number of days between two dates for notice periods, probation windows, or medication schedules.",
      "Find out which weekday you were born on and how many days remain until your next birthday.",
    ],
    tips: [
      "Set the target date to something other than today to answer questions like \"how old will I be on June 1, 2030?\"",
      "For eligibility rules phrased as \"must be 18 by the start date\", enter the start date as the target date rather than checking today's age.",
      "Total days lived is handy for 10,000-day and 20,000-day milestone celebrations — a fun alternative to birthdays.",
    ],
    faq: [
      {
        question: "How does the Age Calculator handle leap years?",
        answer:
          "The calculation uses real calendar arithmetic, so February 29 birthdays and leap-year day counts are handled exactly rather than approximated with a 365-day year.",
      },
      {
        question: "Can I calculate age at a date in the past or future?",
        answer:
          "Yes. Set the target date field to any date and the tool reports the exact age on that day — useful for eligibility rules, historical records, and planning ahead.",
      },
    ],
  },
  "calculators/bmi-calculator": {
    intro: [
      "The BMI Calculator computes Body Mass Index from your height and weight and places the result in the standard World Health Organization categories: underweight (below 18.5), healthy range (18.5–24.9), overweight (25–29.9), and obesity (30 and above).",
      "BMI is a screening number, not a diagnosis — it cannot distinguish muscle from fat. Use it as a quick trend indicator, and pair it with the Body Fat Calculator on Utiliora for a more complete picture.",
    ],
    useCases: [
      "Track how your BMI moves over a training or nutrition block by re-checking with the same conditions each month.",
      "Convert between the metric and imperial mindsets quickly — enter kg and cm, or use the pound and inch conversions from the converters section first.",
      "Pre-fill health, insurance, or fitness program forms that ask for a current BMI value.",
      "Sanity-check a weight goal: enter the target weight with your height to see which category the goal would land in.",
    ],
    tips: [
      "Weigh yourself at the same time of day for comparable readings — morning after waking is the most repeatable.",
      "Athletes with high muscle mass often read as overweight on BMI; a body-fat estimate is the better indicator in that case.",
      "For children and teens, BMI is interpreted against age-specific percentiles, not these adult ranges — ask a pediatrician for the right chart.",
    ],
    faq: [
      {
        question: "What formula does the BMI Calculator use?",
        answer:
          "BMI = weight in kilograms divided by height in meters squared (kg/m²). Imperial inputs are converted internally, equivalent to 703 × weight in pounds / height in inches squared.",
      },
      {
        question: "Is BMI accurate for athletes and older adults?",
        answer:
          "BMI over-reads for muscular athletes and can under-read for older adults with reduced muscle mass. Treat it as a population-level screening number and use body-fat percentage or waist measurements for individual decisions.",
      },
    ],
  },
  "calculators/body-fat-calculator": {
    intro: [
      "This Body Fat Calculator implements the U.S. Navy circumference method: it estimates body-fat percentage from your height, neck, and waist measurements (plus hips for women), with no calipers, scales, or lab equipment required.",
      "The Navy method is used for military fitness standards because it is fast, repeatable, and requires only a tape measure. Expect results within a few percentage points of a DEXA scan when measurements are taken carefully.",
    ],
    useCases: [
      "Track a cut or bulk with a metric that separates fat change from total weight change — something a bathroom scale cannot do.",
      "Estimate lean body mass to set protein targets, since common recommendations are expressed per kilogram of lean mass.",
      "Check against military, police, or fire service body-composition standards that use the same circumference formula.",
      "Get a starting body-fat estimate before investing in a smart scale or a DEXA scan.",
    ],
    tips: [
      "Measure the waist at the navel, relaxed, without pulling the tape tight — tape tension is the biggest source of error.",
      "Take each measurement twice and average them; re-measure at the same time of day for trend tracking.",
      "Track the trend over weeks rather than reacting to a single reading — day-to-day water shifts move circumference measurements noticeably.",
    ],
    faq: [
      {
        question: "How accurate is the U.S. Navy body-fat method?",
        answer:
          "Studies place it within roughly 3–4 percentage points of DEXA for most people when measurements are taken correctly. Its real strength is consistency: measured the same way each time, it tracks changes reliably.",
      },
      {
        question: "Why does the calculation differ for men and women?",
        answer:
          "The Navy formula uses waist minus neck for men, and waist plus hips minus neck for women, reflecting typical differences in fat distribution. Height enters both versions logarithmically.",
      },
    ],
  },
  "calculators/water-intake-calculator": {
    intro: [
      "The Water Intake Calculator gives you a personalized daily hydration target in both milliliters and liters, based on body weight and activity level rather than the one-size-fits-all \"8 glasses\" rule.",
      "Hydration needs scale with body mass and sweat loss. A 90 kg runner in summer needs far more than a 55 kg office worker in winter — this tool reflects that instead of guessing.",
    ],
    useCases: [
      "Set a realistic daily water goal for a fitness app, smart bottle, or habit tracker instead of accepting the default.",
      "Adjust intake targets for training days versus rest days by re-running the calculation with a different activity level.",
      "Plan fluid supplies for hikes, long runs, or travel days where water access is limited.",
      "Help kids or older family members establish an age- and weight-appropriate baseline.",
    ],
    tips: [
      "Roughly 20% of daily fluid typically comes from food, so treat the target as total intake, not just plain water.",
      "Spread intake through the day; very large amounts in a short window are neither comfortable nor useful.",
      "Urine color is a practical live indicator: pale straw suggests you are on track, dark yellow suggests you are behind.",
    ],
    faq: [
      {
        question: "Is the \"8 glasses of water a day\" rule accurate?",
        answer:
          "It is a rough population average, not a personal target. Body weight, activity, climate, and diet change individual needs substantially — a weight-based calculation is a much better starting point.",
      },
      {
        question: "Does coffee or tea count toward daily water intake?",
        answer:
          "Yes. The mild diuretic effect of caffeine does not cancel out the fluid consumed, so caffeinated drinks still contribute positively to daily hydration totals.",
      },
    ],
  },
  "seo-tools/meta-tag-generator": {
    intro: [
      "The Meta Tag Generator builds a complete, copy-paste-ready head section for any page: title and description tags, Open Graph tags for Facebook, WhatsApp, and LinkedIn previews, and Twitter Card tags — all validated for length as you type.",
      "Titles and descriptions are the first thing searchers see in results, and Open Graph tags decide whether a shared link shows a rich preview or a bare URL. Getting them right is the cheapest click-through improvement in SEO.",
    ],
    useCases: [
      "Generate correct meta tags for a landing page, portfolio, or product page without memorizing tag syntax.",
      "Fix pages that show broken or empty previews when shared in WhatsApp, Slack, or social feeds.",
      "Draft title and description variants and check pixel-length limits before handing them to a developer.",
      "Add Twitter Card and Open Graph coverage to older pages that only have basic title tags.",
    ],
    tips: [
      "Keep titles under about 60 characters and descriptions under about 160 so they do not truncate in search results.",
      "Write the description as ad copy for the click — state the benefit and include the primary phrase naturally once.",
      "Set og:image to a 1200×630 image; smaller images get cropped or ignored by most platforms.",
    ],
    faq: [
      {
        question: "Do meta keywords still matter for SEO?",
        answer:
          "No — Google has ignored the keywords meta tag since 2009. Spend the effort on the title tag, meta description, and Open Graph tags instead, which affect both rankings presentation and click-through rate.",
      },
      {
        question: "What is the difference between Open Graph and Twitter Card tags?",
        answer:
          "Open Graph (og:) tags control previews on Facebook, WhatsApp, LinkedIn, and most chat apps. Twitter Cards (twitter:) do the same for X/Twitter, which falls back to Open Graph when its own tags are missing. Including both guarantees consistent previews everywhere.",
      },
    ],
  },
  "seo-tools/adsense-readiness-auditor": {
    intro: [
      "The AdSense Readiness Auditor runs the practical checklist reviewers actually apply before your site is approved: presence and quality of About, Contact, Privacy Policy, and Terms pages, robots.txt and sitemap availability, ads.txt setup, and on-page quality signals — then prioritizes exactly what to fix first.",
      "Most AdSense rejections cite \"low value content\" or missing policy pages, and applicants often cannot tell which specific item failed. Auditing before you apply turns a weeks-long rejection loop into a single pass.",
    ],
    useCases: [
      "Audit a site before its first AdSense application to catch missing policy pages and crawlability problems.",
      "Diagnose a rejection: re-run the audit and work through the prioritized fixes instead of guessing what reviewers disliked.",
      "Pre-check client sites before agreeing to monetization work, so you can quote the real scope.",
      "Re-verify after a redesign or domain move that robots.txt, sitemap, and ads.txt still resolve correctly.",
    ],
    tips: [
      "Publish genuinely distinct About, Contact, Privacy, and Terms pages — thin single-line placeholders are treated the same as missing pages.",
      "Make sure robots.txt does not block the pages you want reviewed, and that your sitemap only lists canonical, indexable URLs.",
      "Apply after the site has a base of substantial, original pages; a handful of thin posts is the most common rejection cause.",
    ],
    faq: [
      {
        question: "Why was my AdSense application rejected for low value content?",
        answer:
          "\"Low value content\" usually means thin pages, duplicated or templated text, or missing trust pages (About, Contact, Privacy). Fix the prioritized items from the audit, add substantial original content, and reapply — there is no penalty for reapplying after improvements.",
      },
      {
        question: "Do I need ads.txt before applying to AdSense?",
        answer:
          "It is not required for approval, but publishing ads.txt with your publisher ID immediately after approval protects your ad revenue from unauthorized inventory resale, so it is worth preparing during the audit.",
      },
    ],
  },
  "developer-tools/accessibility-auditor-fix-planner": {
    intro: [
      "The Accessibility Auditor & Fix Planner runs a structured audit across the checks that matter most in practice — heading order, landmarks, image alt text, form labels, button and link names, dialogs, tables, media, and duplicate IDs — and turns the findings into a prioritized remediation plan you can hand to a team.",
      "Accessibility is both a legal exposure (ADA, EAA, Section 508) and a quality signal: the same missing labels and broken heading structures that block screen readers also degrade SEO and conversion. Fixing them is rarely hard once they are found and ranked.",
    ],
    useCases: [
      "Audit a page before launch and export prioritized findings for the sprint backlog.",
      "Triage an accessibility complaint by identifying which failures are critical (unlabeled forms, missing button names) versus cosmetic.",
      "Generate reusable remediation notes for recurring patterns so future pages avoid the same mistakes.",
      "Verify a fix pass actually resolved the issues by re-running the audit and comparing counts.",
    ],
    tips: [
      "Fix unlabeled form fields and nameless buttons first — they block task completion for assistive technology users completely.",
      "Maintain one h1 per page with a logical h2/h3 hierarchy; skipped levels confuse both screen readers and search crawlers.",
      "Automated checks catch roughly a third of WCAG issues; pair the audit with a keyboard-only walkthrough of your critical flow.",
    ],
    faq: [
      {
        question: "Can an automated audit make my site WCAG compliant?",
        answer:
          "No automated tool can certify compliance — automated checks reliably detect roughly 30–40% of WCAG failures. What they do well is eliminate the whole class of structural issues (labels, headings, alt text, duplicate IDs) so human review can focus on judgment calls like focus order and content clarity.",
      },
      {
        question: "Which accessibility issues should I fix first?",
        answer:
          "Prioritize failures that block task completion: unlabeled form inputs, buttons and links without accessible names, keyboard traps, and missing dialog semantics. Then address perception issues like alt text and contrast, and structural polish like landmark and heading order last.",
      },
    ],
  },
  "image-tools/background-remover": {
    intro: [
      "The Background Remover isolates the subject of a photo and exports a transparent PNG or WebP — entirely in your browser. The image never uploads to a server, which makes it safe for product shots, ID photos, and anything you would not post publicly.",
      "Most online background removers are upload services with watermarks, resolution caps, or per-image credits. Running the model locally removes all three limitations: your hardware does the work, so the tool stays free at full resolution.",
    ],
    useCases: [
      "Create clean product photos with transparent or white backgrounds for marketplaces like Etsy, eBay, Jumia, or Shopify stores.",
      "Cut out portraits for CVs, ID-style photos, team pages, and social profile pictures.",
      "Prepare logos and subjects for flyers, thumbnails, and business cards — then continue in the Business Cards Designer without leaving Utiliora.",
      "Batch-produce transparent PNGs for presentation decks and picture-in-picture video overlays.",
    ],
    tips: [
      "Photos with clear subject-background contrast and even lighting cut most cleanly; busy backgrounds behind hair or fur are the hardest case.",
      "Export WebP for the web when you need smaller files, and PNG when the design tool downstream requires it.",
      "The first run downloads the model, so it takes longer — subsequent images process much faster.",
    ],
    faq: [
      {
        question: "Are my photos uploaded to a server?",
        answer:
          "No. The segmentation model runs inside your browser, so the image never leaves your device. That is different from most background-removal sites, which process photos on their servers.",
      },
      {
        question: "Why is the free background remover not watermarking or limiting resolution?",
        answer:
          "Because processing happens on your own hardware, there is no per-image server cost to recover — so there is no reason for watermarks, credits, or resolution caps. The tool is open source and free.",
      },
    ],
  },
  "branding-tools/business-cards-design": {
    intro: [
      "The Business Cards Designer is a full design workspace in your browser: layered text, shapes, and images with snap-grid positioning, side-by-side front and back editing, ready-made template starters, and high-resolution PNG export for print or digital sharing.",
      "Your work saves to local session storage automatically, so you can close the tab and continue later — without an account, and without your design ever leaving your device.",
    ],
    useCases: [
      "Design and export print-ready cards for a new business without buying design software or hiring out a one-off job.",
      "Produce consistent cards for a whole team by duplicating a layout and swapping names and roles.",
      "Create digital business cards to attach in email signatures or share as images in chat.",
      "Start from a template, drop in a logo cut out with the Background Remover, and export both sides in minutes.",
    ],
    tips: [
      "Standard card size is 3.5 × 2 inches (89 × 51 mm); keep text at least 3 mm from the edges so nothing is clipped when printed and cut.",
      "Limit a card to two fonts and give the back a single job — a QR code, tagline, or service list — rather than repeating the front.",
      "Generate a QR code with Utiliora's QR tool linking to your site or contact page and place it on the back.",
    ],
    faq: [
      {
        question: "Can I print cards designed with this tool at a print shop?",
        answer:
          "Yes. Export the front and back as high-resolution PNGs and hand them to any print service. Design at the standard 3.5 × 2 inch ratio and keep important elements away from the edges to survive trimming.",
      },
      {
        question: "Will I lose my design if I close the browser?",
        answer:
          "The workspace persists your layers to local storage in your browser, so the design survives tab closes and restarts on the same device. Export a PNG (or keep source assets) as your permanent backup.",
      },
    ],
  },
  "productivity-tools/bank-statement-normalizer-expense-intelligence": {
    intro: [
      "The Bank Statement Normalizer imports statements as CSV, TSV, PDF, or pasted text and turns them into clean, analyzable data: standardized dates, normalized merchant names, corrected debit/credit polarity, and spend grouped by merchant.",
      "On top of the cleaned data it runs expense intelligence: recurring-charge detection for subscriptions you forgot about, spike and duplicate flags, and hidden-fee surfacing. Statements are processed in your browser — financial data never uploads to a server.",
    ],
    useCases: [
      "Consolidate statements from different banks into one consistent format for budgeting or a spreadsheet pipeline.",
      "Find every recurring subscription across months of transactions — the classic source of silent budget leaks.",
      "Prepare clean expense data for an accountant, a tax return, or a small-business bookkeeping handoff.",
      "Spot duplicate charges and unusual fee patterns before disputing them with your bank.",
    ],
    tips: [
      "CSV exports from your bank parse more reliably than PDFs; use the PDF path only when CSV is not offered.",
      "Review the debit/credit polarity preview before analyzing — banks disagree on sign conventions, and one wrong assumption inverts every total.",
      "Run three or more months at once for recurring-charge detection to distinguish true subscriptions from one-off purchases.",
    ],
    faq: [
      {
        question: "Is it safe to analyze bank statements in an online tool?",
        answer:
          "In this tool, yes: parsing and analysis run entirely in your browser and the statement never leaves your device. That is a critical difference from upload-based services — verify that property before using any tool on financial documents.",
      },
      {
        question: "Which statement formats can be imported?",
        answer:
          "CSV and TSV exports work best, PDFs are parsed with layout heuristics, and you can paste transaction text directly. After import, dates, merchants, and amounts are normalized to one consistent schema regardless of the source bank.",
      },
    ],
  },
  "seo-tools/password-generator": {
    intro: [
      "The Password Generator creates cryptographically random passwords at whatever length and character mix you need — lowercase, uppercase, digits, and symbols — directly in your browser. Nothing is transmitted or stored, so the password exists only on your screen until you copy it.",
      "Human-invented passwords follow patterns attackers know intimately: a capitalized word, a year, an exclamation mark. Random generation is the only reliable defense, and length beats cleverness — every added character multiplies cracking time.",
    ],
    useCases: [
      "Generate strong unique passwords when opening accounts, instead of reusing a variation of the same one.",
      "Create temporary credentials for team members, contractors, or test accounts that are strong from day one.",
      "Produce Wi-Fi passphrases that guests can type but attackers cannot guess.",
      "Meet a specific site's password policy quickly by toggling character sets to match its rules.",
    ],
    tips: [
      "Use 16+ characters wherever the site allows; length adds far more strength than symbol tricks.",
      "Generate a different password for every account — password reuse is how a single breach cascades into many.",
      "Store generated passwords in a password manager rather than a notes app; the generator pairs naturally with one.",
    ],
    faq: [
      {
        question: "Is it safe to use an online password generator?",
        answer:
          "It is when generation happens client-side, as it does here: the password is produced by your browser's cryptographic random number generator and never leaves your device. Avoid generators that create the password on a server.",
      },
      {
        question: "How long should a password be in 2026?",
        answer:
          "16 characters of mixed random characters is a sound default; 20+ for email, banking, and password-manager master passwords. Below 12 characters, modern GPU cracking makes offline attacks practical.",
      },
    ],
  },
  "seo-tools/word-counter": {
    intro: [
      "The Word Counter gives you live word, character, sentence, and paragraph counts as you type or paste — with no length limits and no upload, since counting happens in your browser.",
      "Almost every writing surface has a hard or soft length constraint: meta descriptions truncate near 160 characters, tweets cap at 280, college essays specify word ranges, and ad platforms enforce exact limits. Counting before you paste saves the rejection-edit-retry loop.",
    ],
    useCases: [
      "Keep essays, abstracts, and application statements inside required word ranges before submission.",
      "Check article and blog-post length against content briefs that specify minimum word counts.",
      "Fit copy into character-limited fields: meta descriptions, ad headlines, app store listings, and social bios.",
      "Track daily writing output for NaNoWriMo-style goals or client billing based on word count.",
    ],
    tips: [
      "For SEO, match length to intent rather than chasing a magic number — competitive informational queries usually take 1,000+ words, but a converter page can rank with 300 well-structured ones.",
      "Character counts include spaces unless stated otherwise — check which definition your platform uses.",
      "Long sentences drag readability down; if your average sentence passes 25 words, split them.",
    ],
    faq: [
      {
        question: "How many words should a blog post be for SEO?",
        answer:
          "There is no ranking bonus for length itself. Look at what currently ranks for your target query and match its depth — often 800–1,500 words for informational topics. Padding beyond what the topic needs hurts engagement metrics.",
      },
      {
        question: "Does the word counter store or send my text anywhere?",
        answer: "No. Counting runs entirely in your browser; the text never leaves your device, so it is safe for confidential drafts.",
      },
    ],
  },
  "seo-tools/json-formatter": {
    intro: [
      "The JSON Formatter takes raw, minified, or messy JSON and returns a properly indented, readable structure — and because it must parse the input to format it, it doubles as a validator that pinpoints syntax errors like trailing commas, single quotes, and unquoted keys.",
      "Formatting runs in your browser, which matters more for JSON than almost any other format: API responses and config files routinely contain tokens, keys, and customer data that should never be pasted into a server-side tool.",
    ],
    useCases: [
      "Prettify a minified API response so you can actually read the structure while debugging.",
      "Validate JSON config files (package.json, tsconfig, CI manifests) before committing, catching the trailing comma before the pipeline does.",
      "Inspect webhook payloads from Stripe, GitHub, or Slack to find the field you need.",
      "Clean up JSON before pasting it into documentation, bug reports, or Postman collections.",
    ],
    tips: [
      "JSON requires double quotes around keys and strings — single quotes are the most common paste-from-JavaScript error.",
      "Trailing commas are valid in modern JavaScript but never in JSON; they are the second most common failure.",
      "For huge payloads, format once and collapse to the branch you need rather than scrolling — structure first, values second.",
    ],
    faq: [
      {
        question: "Why is my JSON invalid even though it works in JavaScript?",
        answer:
          "JavaScript object literals allow single quotes, unquoted keys, trailing commas, and comments — JSON allows none of these. The formatter's error position points at the first construct that JSON's stricter grammar rejects.",
      },
      {
        question: "Is it safe to paste API responses with tokens into this formatter?",
        answer:
          "Yes — parsing and formatting run entirely in your browser with no network request, so the payload never leaves your machine. That is exactly why a client-side formatter is the right choice for production data.",
      },
    ],
  },
  "image-tools/qr-code-generator": {
    intro: [
      "The QR Code Generator creates scannable codes for URLs, text, Wi-Fi credentials, and contact details, with control over size and error correction, plus PNG and SVG export. A batch mode generates whole lists of codes in one pass.",
      "Because generation is client-side, there are no accounts, no watermarks, and — critically — no third-party redirect: the QR encodes your destination directly, so codes keep working forever instead of dying when a link-shortening service retires them.",
    ],
    useCases: [
      "Put a scannable link to your menu, catalog, or payment page on printed flyers, packaging, table tents, and posters.",
      "Share Wi-Fi access with guests via a printable code instead of reading out a password.",
      "Add a QR to business cards (pairs with Utiliora's Business Cards Designer) linking to your site or vCard.",
      "Batch-generate codes for event tickets, asset labels, or per-location signage from a list.",
    ],
    tips: [
      "Export SVG for print — it scales to any size without blurring; use PNG for screens and documents.",
      "Choose higher error correction (Q or H) when the code will be printed small or might get scuffed; it adds redundancy that survives damage.",
      "Always test-scan from an arm's length before mass printing — contrast and quiet-zone margins matter more than size.",
    ],
    faq: [
      {
        question: "Do these QR codes expire or stop working?",
        answer:
          "No. The code encodes your URL or text directly with no intermediary service, so it works as long as the destination exists. \"Expiring\" QR codes are an artifact of services that route scans through their own tracking domain.",
      },
      {
        question: "PNG or SVG — which QR format should I download?",
        answer:
          "SVG for anything going to print or professional design tools, since it is vector and infinitely scalable. PNG for web pages, chat, and slide decks. When in doubt, keep both — they encode the identical code.",
      },
    ],
  },
  "image-tools/image-compressor": {
    intro: [
      "The Image Compressor reduces file sizes right in your browser with an adjustable quality slider and instant before/after comparison — no uploads, no file-count limits, no watermarks.",
      "Oversized images are the number-one cause of slow pages, and page speed feeds directly into Core Web Vitals, search rankings, and bounce rate. Compressing a 4 MB photo to 300 KB is usually invisible to the eye and transformative for load time.",
    ],
    useCases: [
      "Compress hero and product images before uploading to a website or store to protect page speed.",
      "Shrink photos to fit email attachment limits and form upload caps (many portals cap at 1–2 MB).",
      "Reduce screenshots for documentation, tickets, and READMEs where repositories penalize large binaries.",
      "Prepare batches of listing photos for marketplaces that recompress aggressively anyway — send them lean.",
    ],
    tips: [
      "Quality 75–85% is the sweet spot for photos: substantial size reduction with differences the eye cannot resolve.",
      "Resize before you compress — a 4000px image displayed at 800px wastes bytes no quality setting can recover. The Image Resizer pairs well here.",
      "Keep original files for anything you may re-edit; recompressing an already-compressed JPG compounds artifacts.",
    ],
    faq: [
      {
        question: "How much can I compress an image without visible quality loss?",
        answer:
          "For photographs, 60–80% file-size reduction is typically invisible at normal viewing sizes, especially with correct dimensions. Graphics with sharp edges and text show artifacts sooner — inspect the preview before downloading.",
      },
      {
        question: "Are my images uploaded to a server for compression?",
        answer: "No — compression runs in your browser, so images never leave your device. That makes it safe for private photos, IDs, and unreleased product shots.",
      },
    ],
  },
  "calculators/loan-emi-calculator": {
    intro: [
      "The Loan EMI Calculator computes your Equated Monthly Installment from principal, interest rate, and tenure, and splits the total repayment into principal versus interest so you can see what the loan actually costs.",
      "The EMI formula is the same for personal, auto, home, and business loans everywhere: P × r × (1+r)ⁿ / ((1+r)ⁿ − 1). What changes your payment is the three inputs — and this calculator makes it effortless to test how each one moves the number before you sign anything.",
    ],
    useCases: [
      "Check whether a loan offer's quoted EMI matches the math before signing — discrepancies usually reveal fees baked into the rate.",
      "Compare tenure options: see exactly how much total interest a 5-year term saves versus 7 years for the same principal.",
      "Work backwards from an affordable monthly payment to the loan size you can realistically take.",
      "Model a rate negotiation: even 0.5% off the rate on a long tenure is often worth more than a processing-fee waiver.",
    ],
    tips: [
      "Compare loans on total interest paid, not EMI — a lower EMI over a longer tenure almost always costs more overall.",
      "Ask whether the quoted rate is flat or reducing-balance; a flat 8% costs roughly the same as a reducing-balance 14–15%.",
      "Keep EMI commitments under about 40% of net income — lenders check this debt-to-income line, and so should you.",
    ],
    faq: [
      {
        question: "How is EMI calculated?",
        answer:
          "EMI = P × r × (1+r)ⁿ / ((1+r)ⁿ − 1), where P is principal, r the monthly interest rate (annual ÷ 12), and n the number of monthly payments. The calculator applies this exact reducing-balance formula.",
      },
      {
        question: "Why is total interest so high even with a modest rate?",
        answer:
          "Interest accrues on the outstanding balance every month, and early EMIs are mostly interest. Long tenures multiply this: a 20-year loan can cost more in interest than the principal itself. Shortening tenure or prepaying early cuts it disproportionately.",
      },
    ],
  },
  "calculators/mortgage-calculator": {
    intro: [
      "The Mortgage Calculator estimates your true monthly housing cost: principal and interest from loan amount, rate, and term, plus the extras that lenders and first-time buyers routinely underestimate — property tax, insurance, and other recurring charges.",
      "The principal-and-interest figure alone understates real cost by 20–40% in most markets. Seeing the all-in number before you shop for homes prevents the classic mistake of qualifying for a payment you cannot comfortably live with.",
    ],
    useCases: [
      "Set a realistic home-shopping budget from the all-in monthly payment, not just the loan payment.",
      "Compare a 15-year versus 30-year term side by side — payment difference versus lifetime interest difference.",
      "Estimate how much a larger down payment lowers both the monthly payment and total interest.",
      "Stress-test affordability: re-run the numbers 1–2% above today's rate to see if a refinance-era budget survives.",
    ],
    tips: [
      "Include property tax and insurance from day one — they typically add hundreds per month and rise over time.",
      "A 20% down payment usually avoids mortgage insurance, which is pure cost with no equity benefit.",
      "Compare lender offers on APR rather than the headline rate; APR folds in most fees.",
    ],
    faq: [
      {
        question: "How much house can I afford?",
        answer:
          "A common guideline keeps total housing costs (payment, tax, insurance) under 28% of gross monthly income, with all debt under 36%. Work backwards: enter rates and terms until the all-in payment lands inside that band, and that is your price range.",
      },
      {
        question: "Is a 15-year or 30-year mortgage better?",
        answer:
          "A 15-year term costs dramatically less interest but demands a higher payment; a 30-year keeps payments manageable and flexible. Many buyers take the 30-year and prepay like a 15 — keeping the lower obligation while capturing most of the interest savings.",
      },
    ],
  },
  "calculators/compound-interest-calculator": {
    intro: [
      "The Compound Interest Calculator models how money grows when returns earn returns: set a starting principal, rate, time horizon, and compounding frequency, and see the year-by-year outcome.",
      "Compounding is unintuitive because it is exponential — growth looks slow for years and then accelerates sharply. Watching the curve for your own numbers is the fastest way to internalize why starting early beats contributing more later.",
    ],
    useCases: [
      "Project long-term savings or investment outcomes for retirement and education goals.",
      "Compare offers with different compounding frequencies — annual, quarterly, monthly, daily — on equal footing.",
      "Show the cost of delay: run the same plan starting today versus in five years and compare the endpoints.",
      "Understand debt from the other side: the same mathematics is why unpaid credit-card balances balloon.",
    ],
    tips: [
      "Time in the market dominates: doubling the horizon does far more than doubling the rate in most realistic ranges.",
      "Use a real (inflation-adjusted) rate — subtract expected inflation of 2–3% — to see results in today's purchasing power.",
      "The Rule of 72 gives a quick sanity check: 72 ÷ rate ≈ years to double. At 8%, money doubles roughly every 9 years.",
    ],
    faq: [
      {
        question: "What is the difference between simple and compound interest?",
        answer:
          "Simple interest is earned only on the original principal; compound interest is earned on principal plus all previously earned interest. Over 30 years at 8%, $10,000 grows to $34,000 with simple interest but over $100,000 with annual compounding.",
      },
      {
        question: "How much does compounding frequency actually matter?",
        answer:
          "Less than most people expect: at 8% annual, monthly compounding yields an effective 8.30% versus 8.00% for annual. Frequency is a refinement — rate and time are the levers that matter.",
      },
    ],
  },
  "calculators/calorie-needs-calculator": {
    intro: [
      "The Calorie Needs Calculator estimates your daily energy requirement from body metrics and activity level: first your basal metabolic rate (BMR), then your total daily energy expenditure (TDEE) after activity is applied.",
      "Every diet that works — regardless of branding — works through energy balance. Knowing your TDEE turns vague goals like \"eat less\" into a concrete daily target you can actually track against.",
    ],
    useCases: [
      "Set a calorie target for fat loss (typically TDEE minus 300–500) or muscle gain (TDEE plus 200–300).",
      "Calibrate a food-tracking app with a starting budget based on your body, not a generic 2,000-calorie default.",
      "Recalculate after significant weight change — TDEE moves with body mass, and a stalled diet often just needs updated numbers.",
      "Plan fueling for heavy training blocks where under-eating undermines recovery.",
    ],
    tips: [
      "Most people overestimate activity level; if you sit most of the day and train three times a week, \"lightly active\" is usually the honest pick.",
      "Treat the output as a starting estimate: track weight for two to three weeks and adjust ±150 calories based on the trend.",
      "Prefer moderate deficits — aggressive cuts lose muscle, tank energy, and rebound. 0.5–1% of body weight per week is sustainable.",
    ],
    faq: [
      {
        question: "What is the difference between BMR and TDEE?",
        answer:
          "BMR is the energy your body burns at complete rest just staying alive. TDEE adds movement, exercise, and digestion — it is BMR multiplied by an activity factor between roughly 1.2 (sedentary) and 1.9 (very active), and it is the number to plan intake around.",
      },
      {
        question: "How many calories should I eat to lose weight?",
        answer:
          "A deficit of 300–500 calories below TDEE produces roughly 0.3–0.5 kg of loss per week for most adults, which preserves muscle and adherence. Larger deficits work faster but fail more often; consult a professional for medical conditions.",
      },
    ],
  },
  "calculators/pregnancy-due-date-calculator": {
    intro: [
      "The Pregnancy Due Date Calculator estimates the expected delivery date from the first day of your last menstrual period using the standard method clinicians use (Naegele's rule: LMP plus 280 days), and shows current gestational progress in weeks and days.",
      "Knowing gestational age week by week anchors everything in early pregnancy: when tests and scans are scheduled, how symptoms map to development stages, and how care guidelines apply. This calculator is for orientation — your provider's dating scan is the medical reference.",
    ],
    useCases: [
      "Get an estimated due date immediately after a positive test, before the first prenatal appointment.",
      "Track the current week of pregnancy to follow along with week-by-week development guides.",
      "Plan work leave, travel cut-offs, and family logistics around the expected window rather than a single date.",
      "Adjust the cycle-length input if your cycles are longer or shorter than 28 days for a better estimate.",
    ],
    tips: [
      "Only about 4–5% of babies arrive on their exact due date; think of it as the midpoint of a window from 37 to 42 weeks.",
      "A first-trimester ultrasound dates pregnancy more accurately than LMP, particularly with irregular cycles — expect your provider to possibly revise the date.",
      "Count from the first day of the last period, not from conception; gestational age runs about two weeks ahead of embryonic age by convention.",
    ],
    faq: [
      {
        question: "How accurate is a due date calculated from my last period?",
        answer:
          "For regular 28-day cycles it is a good estimate, but ovulation timing varies — which is why an early ultrasound may shift the date by several days to two weeks. Treat the LMP-based date as provisional until your dating scan.",
      },
      {
        question: "What if I don't remember my last menstrual period?",
        answer:
          "Use your best estimate to get an approximate window, then rely on the first-trimester ultrasound for accurate dating — it measures the embryo directly and is the standard method when LMP is uncertain.",
      },
    ],
  },
  "calculators/currency-converter-calculator": {
    intro: [
      "This Currency Converter works with a rate you enter — the actual rate you were quoted by your bank, card, or transfer service — plus an optional fee, so the result reflects what you will really pay or receive rather than an idealized mid-market number.",
      "Most online converters show the interbank rate no consumer actually gets. The spread between that and your provider's rate, plus fees, is the true cost of exchange — and making it visible is exactly what this calculator is for.",
    ],
    useCases: [
      "Compare two remittance or transfer services by entering each one's real quoted rate and fee for the same amount.",
      "Check what an international invoice or purchase actually costs after your card's exchange rate and foreign-transaction fee.",
      "Budget for travel with the rate from your actual exchange source, not the newspaper rate.",
      "Price cross-border freelance work so the fee and spread don't silently eat your margin.",
    ],
    tips: [
      "Find the mid-market rate from a search engine, then compare it against your provider's quote — the difference is the hidden margin.",
      "A \"zero-fee\" transfer usually recovers costs in the exchange-rate spread; always compare the amount received, not the fee line.",
      "For recurring transfers, small rate differences compound — a 1% better rate on monthly remittances is an extra payment every eight years.",
    ],
    faq: [
      {
        question: "Why does my bank's exchange rate differ from the rate I see online?",
        answer:
          "Published rates are interbank mid-market rates. Banks and transfer services add a margin of typically 1–4% to that rate, sometimes alongside an explicit fee. Comparing the final received amount across providers is the only honest comparison.",
      },
      {
        question: "Why doesn't this tool fetch live exchange rates?",
        answer:
          "Because the live mid-market rate is not the rate you get. Entering your provider's actual quote — with their fee — produces the number that matches your statement, which is more useful for real decisions than an unattainable reference rate.",
      },
    ],
  },
  "calculators/salary-after-tax-calculator": {
    intro: [
      "The Salary After Tax Calculator turns a gross salary into a realistic take-home estimate by applying federal and state tax rates plus your recurring deductions — retirement contributions, insurance premiums, and anything else that comes off the top.",
      "Job offers, raises, and budgets all talk in gross numbers, but rent and groceries are paid from net. The gap routinely surprises people by 20–35%, and knowing your actual monthly landing amount is the foundation of any budget that works.",
    ],
    useCases: [
      "Evaluate a job offer by comparing net take-home, not gross — especially across states or countries with different tax burdens.",
      "See what a raise actually adds per month after taxes and percentage-based deductions scale with it.",
      "Budget from your true monthly net when planning rent, loan EMIs, and savings targets.",
      "Model how increasing retirement contributions changes take-home pay versus long-term savings.",
    ],
    tips: [
      "Marginal rates apply to slices of income, not the whole salary — a raise into a higher bracket never reduces your net pay.",
      "Pre-tax retirement contributions lower taxable income, so the take-home cost of contributing is less than the contribution itself.",
      "Re-check after any life change (marriage, dependents, second income) — withholding assumptions shift more than people expect.",
    ],
    faq: [
      {
        question: "Why is my take-home pay so much lower than my salary?",
        answer:
          "Income tax is only part of it: payroll/social contributions, health premiums, and retirement deductions stack on top. A 30% total gap between gross and net is normal in many jurisdictions — itemizing each deduction in the calculator shows exactly where it goes.",
      },
      {
        question: "Will a raise push me into a higher tax bracket and reduce my pay?",
        answer:
          "No — this is the most persistent tax myth. Brackets are marginal: only the income above each threshold is taxed at the higher rate. A raise always increases net pay, just by somewhat less than the gross amount.",
      },
    ],
  },
  "image-tools/pdf-merge": {
    intro: [
      "PDF Merge combines multiple PDFs into a single document in the order you choose, with page-count validation and export — processed entirely in your browser, so contracts and statements never upload to anyone's server.",
      "Combining PDFs is one of the most common document tasks there is, and most \"free\" merge sites route your files through their servers with file-size caps and watermarks. Client-side merging removes the privacy question entirely.",
    ],
    useCases: [
      "Combine a cover letter, resume, and certificates into one application PDF as portals frequently require.",
      "Assemble contracts, annexes, and signature pages into a single file for sending or archiving.",
      "Merge monthly statements or invoices into one document per quarter for bookkeeping.",
      "Stitch scanned chapters or handouts into a single readable course pack.",
    ],
    tips: [
      "Order files before merging — drag them into sequence rather than merging twice.",
      "Merging preserves each page as-is; to shrink the combined file afterwards, run it through the PDF Compressor.",
      "Keep the source PDFs until you have verified the merged output opens correctly and pages are complete.",
    ],
    faq: [
      {
        question: "Are my PDFs uploaded when I merge them?",
        answer:
          "No. Files are read and combined by your browser locally; nothing is transmitted. That makes this merge safe for contracts, financial statements, and anything confidential.",
      },
      {
        question: "Is there a limit on how many PDFs I can merge?",
        answer:
          "No fixed limit — the practical constraint is your device's memory for very large documents. Typical use (dozens of files, hundreds of pages) is comfortably in range.",
      },
    ],
  },
  "image-tools/image-resizer": {
    intro: [
      "The Image Resizer changes image dimensions to exact pixel sizes in your browser, with instant download and no server upload — no watermarks, accounts, or file limits.",
      "Platforms are strict about dimensions: profile pictures, cover images, ad creatives, and print sizes each have expected pixel dimensions, and letting a platform auto-crop rarely ends well. Resizing to spec keeps composition under your control.",
    ],
    useCases: [
      "Resize photos to a platform's exact spec — profile and cover images, YouTube thumbnails (1280×720), OG images (1200×630).",
      "Downscale phone photos (often 4000px+) to sensible web dimensions before compressing and uploading.",
      "Meet upload requirements for portals that reject images above fixed dimensions or below minimums.",
      "Produce multiple size variants of one asset for responsive web use.",
    ],
    tips: [
      "Always downscale rather than upscale — enlarging cannot create detail and produces visible softness.",
      "Keep the aspect ratio locked unless the target spec genuinely differs; distorted faces and logos are instantly noticeable.",
      "Resize first, then compress (the Image Compressor pairs naturally) — that order yields the smallest clean files.",
    ],
    faq: [
      {
        question: "How do I resize an image without losing quality?",
        answer:
          "Downscaling with good interpolation preserves apparent quality — a 4000px photo reduced to 1200px looks sharp at normal viewing sizes. Quality loss becomes visible when enlarging, or when compressing too aggressively after resizing.",
      },
      {
        question: "What is the difference between resizing and cropping?",
        answer:
          "Resizing scales the whole image to new dimensions; cropping cuts a region out at its original scale. To hit an exact aspect ratio without squashing the subject, crop to the ratio first, then resize — the Image Cropper handles the first step.",
      },
    ],
  },
  "productivity-tools/invoice-generator": {
    intro: [
      "The Invoice Generator produces client-ready invoices with your logo, full itemization, taxes and totals, and export for sending — with multiple saved invoice workspaces so repeat billing does not start from scratch each time.",
      "It supports a full range of currencies including African currencies that mainstream invoice tools often omit — built for freelancers and small businesses billing across borders. Everything stays in your browser: client names, amounts, and terms are yours alone.",
    ],
    useCases: [
      "Send a first professional invoice as a new freelancer without subscribing to accounting software.",
      "Bill international clients in their currency — USD, EUR, GBP, NGN, KES, UGX, ZAR, and more.",
      "Keep separate workspaces per client so recurring monthly invoices take a minute to issue.",
      "Produce clean itemized invoices that satisfy client accounting departments and reduce payment-query delays.",
    ],
    tips: [
      "Number invoices sequentially and never reuse a number — it is the backbone of clean bookkeeping and tax records.",
      "State payment terms explicitly (e.g. \"Net 14\") and the accepted payment methods; vague invoices get paid last.",
      "Include your tax/registration ID where applicable — many corporate clients cannot process invoices without it.",
    ],
    faq: [
      {
        question: "What must an invoice include to be valid?",
        answer:
          "Core elements: your business name and contact details, the client's, a unique invoice number, issue date, itemized description with quantities and rates, total with any tax broken out, and payment terms. Jurisdictions with VAT/GST add tax IDs and rates.",
      },
      {
        question: "Is my client and billing data stored on a server?",
        answer:
          "No — invoice workspaces persist in your browser's local storage on your device. Nothing about your clients or amounts is transmitted, which is exactly what you want for billing data.",
      },
    ],
  },
  "productivity-tools/resume-builder": {
    intro: [
      "The Resume Builder creates polished resumes from role-based starter templates with profile-photo support, one-click improvement actions, and ATS keyword alignment checks — then exports to PDF, DOC, HTML, Markdown, or plain text.",
      "Most resumes are first read by software, not people: applicant tracking systems filter on structure and keywords before a recruiter sees anything. Building with ATS alignment checked as you write beats discovering the problem after fifty silent rejections.",
    ],
    useCases: [
      "Build a first professional resume from a role-based template instead of fighting a word processor's formatting.",
      "Tailor an existing resume to a specific job posting using the keyword alignment check against the job description.",
      "Maintain master and role-specific variants, exporting PDF for applications and DOC where portals demand it.",
      "Refresh an outdated resume's structure and phrasing with the one-click improvement suggestions.",
    ],
    tips: [
      "Mirror the job posting's exact terminology for skills — ATS matching is often literal, and \"PostgreSQL\" does not match \"Postgres\".",
      "Lead bullets with outcomes and numbers (\"cut processing time 40%\") rather than duties (\"responsible for processing\").",
      "Export PDF unless the posting says otherwise; it preserves layout everywhere. Keep a plain-text export for paste-into-form portals.",
    ],
    faq: [
      {
        question: "What makes a resume ATS-friendly?",
        answer:
          "Standard section headings (Experience, Education, Skills), a single-column layout without tables or text boxes, real text rather than images, and keywords that mirror the job description. The builder's templates and alignment check are designed around exactly these constraints.",
      },
      {
        question: "Should I put a photo on my resume?",
        answer:
          "It depends on region: photos are customary in much of Europe, Africa, and Asia, but discouraged in the US, UK, and Canada where they can trigger bias-screening removal. The builder supports both — check the norm for the market you are applying in.",
      },
    ],
  },
  "productivity-tools/document-compare-redline": {
    intro: [
      "This document redline software compares two texts or files and highlights every addition, removal, and modification at the block level — the same job legal and business teams pay for in dedicated redlining tools, run free in your browser.",
      "Beyond a generic diff, it specifically flags changes to payment terms, deadlines, cancellation clauses, and obligations — the categories of edit most likely to matter in a contract, so a reviewer's eye goes straight to what changed in substance, not just in wording.",
    ],
    useCases: [
      "Review a contract's redlined return from a counterparty and confirm exactly what changed before signing.",
      "Compare two drafts of a policy, SOW, or proposal to produce a clean change summary for stakeholders.",
      "Catch a slipped clause change — a shifted deadline or altered cancellation term — that a plain read-through can miss.",
      "Audit versioned documents (terms of service, employee handbooks, pricing sheets) between releases.",
    ],
    tips: [
      "Paste or import the earlier version as the first document and the newer version as the second so additions and removals are labeled correctly.",
      "Scan the flagged payment, deadline, cancellation, and obligation changes first — they carry the most real-world risk per edit.",
      "For long contracts, compare section by section; block-level diffing is easiest to review in focused chunks rather than one giant document.",
    ],
    faq: [
      {
        question: "What is document redline software used for?",
        answer:
          "Redline software compares two versions of a document and highlights what changed — additions, deletions, and edits — so a reviewer does not have to manually reread the whole document to find differences. It is standard practice for contracts, policies, and any document that goes through multiple negotiated drafts.",
      },
      {
        question: "Can this tool compare PDF and Word documents, not just plain text?",
        answer:
          "Yes — import files directly or paste text, and the comparison runs at the block level so restructured paragraphs are still matched sensibly rather than showing as one giant unreadable diff.",
      },
      {
        question: "Is my contract data uploaded anywhere when I compare documents?",
        answer:
          "No — comparison runs in your browser, so contract text and file contents are not sent to a server. That matters for confidential agreements, which is exactly the kind of document this tool is built to handle.",
      },
    ],
  },
  "productivity-tools/transcript-subtitle-studio": {
    intro: [
      "Transcript & Subtitle Studio cleans up raw transcripts, converts between SRT, VTT, and timed text formats, shifts subtitle timestamps when audio drifts, and highlights filler words and reading-speed violations — all inside your browser.",
      "Auto-generated captions from Whisper, YouTube, or Zoom almost always need a cleanup pass before publishing: broken line breaks, drifted timecodes, or cue blocks that flash too fast to read. Fixing them here avoids opening a heavyweight video editor just to repair a caption file.",
    ],
    useCases: [
      "Convert SRT subtitles to WebVTT (or back) for HTML5 video players, YouTube, Vimeo, and course platforms.",
      "Shift all subtitle timestamps forward or backward by milliseconds or seconds when an intro bumper is added or trimmed.",
      "Strip timestamps and speaker tags from a VTT/SRT file to produce a clean readable article, show notes, or meeting transcript.",
      "Audit characters-per-second (CPS) and line length so captions stay comfortable to read on mobile and TV screens.",
    ],
    tips: [
      "Keep subtitle cues under 42 characters per line and at most 2 lines per cue so viewers don't spend their attention scanning text.",
      "Aim for 15–20 characters per second (CPS); anything above 22 CPS feels rushed for most readers.",
      "When syncing drifted subtitles, check both the first and last spoken lines — a constant offset means a simple time shift, whereas growing drift means a frame-rate mismatch.",
    ],
    faq: [
      {
        question: "What is the difference between SRT and VTT subtitle files?",
        answer:
          "SRT (SubRip) uses comma-separated milliseconds (00:01:20,500) and numbered cues, while WebVTT starts with a WEBVTT header, uses period-separated milliseconds (00:01:20.500), and supports styling and positioning for web video players.",
      },
      {
        question: "Can I extract plain text from an SRT or VTT file?",
        answer:
          "Yes — import your subtitle file and export or copy the cleaned transcript view, which strips cue numbers and timecodes while preserving paragraph flow.",
      },
    ],
  },
  "calculators/auto-loan-calculator": {
    intro: [
      "The Auto Loan Calculator models the complete cost of financing a vehicle: monthly payment, sales tax on the purchase price, down payment and trade-in credits, dealer fees, and total interest over the loan term.",
      "Dealerships love negotiating on monthly payment because stretching a loan from 48 to 72 or 84 months makes almost any car look affordable per month while quietly adding thousands in interest. Seeing the principal, tax, and interest side by side puts you back in control of the math.",
    ],
    useCases: [
      "Calculate your real monthly car payment before visiting a dealership so you can spot payment-packing add-ons immediately.",
      "Compare 36-, 48-, 60-, and 72-month loan terms to see the exact trade-off between monthly cash flow and total interest paid.",
      "Compare a manufacturer low-APR financing promo against a cash-back rebate financed with a credit-union loan.",
      "See how much putting an extra down payment or higher trade-in value lowers both sales tax and monthly payments.",
    ],
    tips: [
      "Negotiate the out-the-door price of the car first, never the monthly payment — otherwise term length and add-ons get muddled together.",
      "Get pre-approved by your bank or credit union before walking into the dealership; it gives you a hard rate ceiling the dealer has to beat.",
      "Avoid 72- and 84-month terms unless the promotional APR is near zero — cars depreciate faster than long loans pay down principal, leaving you underwater.",
    ],
    faq: [
      {
        question: "What is a good loan term for buying a car?",
        answer:
          "Financial planners generally recommend the 20/4/10 guideline: at least 20% down, a loan term no longer than 4 years (48 months), and total monthly vehicle expenses under 10% of gross income. A 60-month term is common, but shorter terms save substantial interest.",
      },
      {
        question: "Does a trade-in reduce the sales tax on a car?",
        answer:
          "In most jurisdictions, yes — sales tax is calculated on the difference between the new vehicle's price and your trade-in value, though a few states tax the full purchase price regardless.",
      },
    ],
  },
  "calculators/percentage-calculator": {
    intro: [
      "The Percentage Calculator solves all seven everyday percentage formulas in one instant workbench: X% of Y, percentage increase and decrease, what percent X is of Y, percentage change between two numbers, symmetric percentage difference, and reverse percentage before a markup or tax.",
      "Most people know the basic percentage formula, but switching between forward markup, percentage change, and reverse pre-tax calculations is where spreadsheet mistakes happen. Computing all seven views simultaneously makes it impossible to pick the wrong direction.",
    ],
    useCases: [
      "Calculate exact percentage growth or decline between two periods for revenue, traffic, weight, or portfolio performance.",
      "Find what percentage a line item represents of a total budget, invoice, or exam score.",
      "Work backward from a tax-inclusive or marked-up total to recover the original base amount (reverse percentage).",
      "Apply a quick percentage markup or markdown to a price list without opening a spreadsheet.",
    ],
    tips: [
      "Percentage change and percentage difference are not the same: percentage change measures movement from an old value to a new one, while percentage difference compares two peers against their average.",
      "To reverse a 20% addition (like VAT or markup), divide by 1.20 rather than subtracting 20% of the final number — subtracting 20% from 120 gives 96, not 100.",
      "A 50% drop requires a 100% gain just to get back to break-even because the base shrinks after the first change.",
    ],
    faq: [
      {
        question: "How do I calculate percentage increase between two numbers?",
        answer:
          "Subtract the original value from the new value, divide that difference by the original value, and multiply by 100: ((New − Old) ÷ Old) × 100.",
      },
      {
        question: "How do I find the original price before a percentage increase?",
        answer:
          "Divide the final number by (1 + percentage/100). For example, if an item costs $115 after a 15% tax, divide 115 by 1.15 to get the $100 pre-tax price.",
      },
    ],
  },
  "calculators/discount-calculator": {
    intro: [
      "The Discount Calculator computes your final checkout price and total savings after a primary percentage sale, an optional stacked second percentage discount, a flat promo coupon code, and sales tax — plus per-item unit cost.",
      "Retailers frequently advertise \"30% off plus an extra 20% off\" knowing shoppers instinctively read that as 50% off. In reality, stacked discounts apply sequentially (30% off leaves 70%, and 20% off that 70% equals 44% total off). This calculator shows the true effective discount rate immediately.",
    ],
    useCases: [
      "Check the real out-the-door price during Black Friday, clearance, or seasonal stacked promotions.",
      "Compare whether a percentage-off code or a flat dollar-off coupon saves more on your cart total.",
      "Verify per-unit cost when buying multi-packs or wholesale bundles with tiered discounts.",
      "Model promotional pricing for your own ecommerce store to ensure stacked coupons don't erase margin.",
    ],
    tips: [
      "Stacked percentage discounts multiply the remaining price factors: 25% off followed by 10% off is 1 − (0.75 × 0.90) = 32.5% total discount, not 35%.",
      "When a store applies a flat coupon before a percentage discount, you save less than if the percentage discount runs first — check the checkout breakdown.",
      "Include your local sales tax rate so you compare the true cash outlay against online competitors.",
    ],
    faq: [
      {
        question: "Why isn't 20% off plus an extra 20% off equal to 40% off?",
        answer:
          "Because the second 20% discount is taken off the already-reduced price (80% of original), not the original tag price. 20% of 80% is 16%, so the combined discount is 36% off.",
      },
      {
        question: "Should sales tax be calculated before or after the discount?",
        answer:
          "For store discounts and seller coupons, sales tax is almost always calculated on the discounted net price you actually pay.",
      },
    ],
  },
  "calculators/tip-calculator": {
    intro: [
      "The Tip Calculator works out the exact gratuity, total bill with tax, and per-person split for any group size — while letting you compare tipping on the pre-tax subtotal versus the post-tax bill.",
      "Whether you are splitting a dinner check across six people, checking how much extra you pay when a POS screen calculates tip on top of sales tax, or rounding up so nobody deals with loose change, the numbers update live.",
    ],
    useCases: [
      "Split a restaurant bill, bar tab, or group delivery order evenly down to the cent.",
      "See the dollar difference between tipping on the pre-tax food subtotal versus the post-tax total.",
      "Use the rounded-up per-person figure when settling up in cash or quick peer-to-peer transfers.",
      "Check standard 15%, 18%, 20%, or 25% service tips in seconds without mental math at the table.",
    ],
    tips: [
      "Etiquette standards traditionally calculate restaurant tips on the pre-tax subtotal, though payment terminals often default to post-tax percentages.",
      "When splitting a bill in cash, use the rounded-up per-person amount so the table never comes up short after rounding.",
      "Double the tax is a common mental shortcut in areas with an 8–10% sales tax, but an exact calculator avoids under- or over-tipping when tax rates vary.",
    ],
    faq: [
      {
        question: "Should I tip on the pre-tax subtotal or the total after tax?",
        answer:
          "Standard tipping etiquette bases the tip on the pre-tax subtotal of food and drinks, because sales tax goes to the government rather than representing service value.",
      },
      {
        question: "How do you split a bill with tip evenly among friends?",
        answer:
          "Enter the subtotal, tip percentage, tax rate, and number of people in the party; the calculator divides both the tip and the grand total equally per person.",
      },
    ],
  },
  "calculators/gpa-calculator": {
    intro: [
      "The GPA Calculator computes your weighted 4.0-scale semester GPA, combines it with your prior credits and cumulative GPA, and calculates the exact average grade you need in upcoming credits to hit a target GPA.",
      "Because different credit hours carry different weights — a 4-credit lab moves your GPA four times as much as a 1-credit seminar — eyeing letter grades alone can be misleading. Planning with credit-weighted math shows exactly which courses move the needle for honors, scholarships, or academic standing.",
    ],
    useCases: [
      "Calculate your semester GPA from credit hours across A, B, C, D, and F courses.",
      "Combine your current semester's grades with your existing cumulative GPA and completed credits.",
      "Find out what GPA you must average over your next 12–30 credits to reach a 3.0, 3.5, or 3.8 cumulative target.",
      "Test \"what-if\" scenarios before drop/pass-fail deadlines to see how a single course grade affects your cumulative standing.",
    ],
    tips: [
      "High-credit courses dominate your GPA: raising a B to an A in a 4-credit course adds 4 quality points, the same as raising four separate 1-credit courses.",
      "As total completed credits grow, your cumulative GPA becomes harder to move — check the Target GPA required-grade metric early in your degree.",
      "Pass/Fail courses usually count toward graduation credits without entering the GPA denominator, which can protect your GPA in tough electives.",
    ],
    faq: [
      {
        question: "How is GPA calculated on a 4.0 scale?",
        answer:
          "Multiply each course's credit hours by its grade points (A = 4.0, B = 3.0, C = 2.0, D = 1.0, F = 0.0), sum those quality points, and divide by the total graded credit hours.",
      },
      {
        question: "How can I find what grades I need to raise my cumulative GPA?",
        answer:
          "Enter your prior cumulative GPA, prior credits, Target GPA, and future planned credits; the Required Future GPA metric shows the exact grade-point average needed across those upcoming credits.",
      },
    ],
  },
  "seo-tools/case-converter": {
    intro: [
      "The Case Converter transforms text instantly across 13 typography and programming cases — including smart Title Case, Sentence case, UPPERCASE, lowercase, camelCase, PascalCase, snake_case, kebab-case, and CONSTANT_CASE — plus one-click text cleanup tools.",
      "Whether you accidentally typed a paragraph with Caps Lock on, need AP-style headline capitalization for blog titles and meta tags, or are converting a list of human labels into database column names (`snake_case`) or URL slugs (`kebab-case`), everything updates in one click in your browser.",
    ],
    useCases: [
      "Format article headlines, YouTube titles, and SEO meta titles into clean Title Case where minor prepositions stay lowercase.",
      "Convert ALL CAPS pasted text from PDFs, legal notices, or spreadsheets back into natural Sentence case.",
      "Transform variable names and API fields between `camelCase`, `PascalCase`, `snake_case`, `kebab-case`, and `CONSTANT_CASE`.",
      "Clean up messy lists with one-click duplicate line removal, whitespace normalization, and A–Z sorting.",
    ],
    tips: [
      "Smart Title Case automatically keeps short conjunctions and prepositions (`and`, `in`, `of`, `to`, `for`) lowercase unless they start or end the title.",
      "Converting between developer cases (`camelCase` ↔ `snake_case` ↔ `kebab-case`) automatically splits word boundaries so `userProfileId` becomes `user_profile_id` cleanly.",
      "Use the Undo button anytime if you apply a cleanup utility like deduplication or sorting and want to step back.",
    ],
    faq: [
      {
        question: "What is the difference between Title Case and Capitalized Case?",
        answer:
          "Capitalized Case (Start Case) capitalizes the first letter of every single word, whereas smart Title Case keeps minor articles, conjunctions, and short prepositions (like 'and', 'of', 'in', 'the') lowercase unless they are the first or last word.",
      },
      {
        question: "Can this tool convert between camelCase, snake_case, and kebab-case?",
        answer:
          "Yes — the tokenizer detects existing camelCase humps, underscores, hyphens, dots, and spaces so you can switch directly between any programming or URL naming convention.",
      },
    ],
  },
  "image-tools/webp-to-png-converter": {
    intro: [
      "The WebP to PNG Converter turns Google WebP images into lossless, universally compatible PNG files right in your browser — preserving full alpha transparency with zero server uploads.",
      "Modern websites serve images in WebP because it is small, but when you save an image from the web and try to drop it into older editors, print workflows, or document portals, WebP is still frequently rejected. Converting locally to PNG fixes compatibility in a second.",
    ],
    useCases: [
      "Convert WebP images saved from websites into standard PNGs that open in any desktop app, presentation deck, or print portal.",
      "Preserve transparent backgrounds on logos, icons, and product cutouts when moving from WebP to PNG.",
      "Resize or scale the image dimensions during the same conversion pass without opening a second tool.",
      "Convert sensitive or proprietary graphics privately without uploading files to a cloud conversion queue.",
    ],
    tips: [
      "PNG is lossless and supports full alpha transparency, making it the right target for logos, UI screenshots, and cutouts.",
      "If you don't need transparency and want a smaller file for photos, use the WebP to JPG Converter instead.",
      "Leave width and height at 0 to preserve the exact original pixel dimensions of your WebP file.",
    ],
    faq: [
      {
        question: "Does converting WebP to PNG preserve transparent backgrounds?",
        answer:
          "Yes — both WebP and PNG support full alpha channels, and our browser-canvas conversion preserves transparency pixel for pixel.",
      },
      {
        question: "Are my WebP files uploaded to a server?",
        answer:
          "No. Your browser decodes the WebP image and encodes the PNG locally on your device, so conversion is instant and completely private.",
      },
    ],
  },
  "image-tools/webp-to-jpg-converter": {
    intro: [
      "The WebP to JPG Converter transforms `.webp` images into standard `.jpg` files directly in your browser, with adjustable JPEG quality and clean white background compositing for transparent sources.",
      "Many government portals, job boards, legacy CMS platforms, and print kiosks only accept `.jpg` or `.jpeg` uploads. Converting locally lets you meet those strict upload rules without sending personal photos or IDs to a third-party server.",
    ],
    useCases: [
      "Convert `.webp` photos downloaded from the web into `.jpg` for upload portals that only accept JPEG files.",
      "Dial in the exact JPEG quality slider (from compact web size to 95%+ archival quality) while watching the live file-size delta.",
      "Automatically composite transparent WebP graphics onto a clean white background instead of getting black-filled artifacts.",
      "Optionally resize oversized dimensions in the same step to stay under strict portal megabyte caps.",
    ],
    tips: [
      "A JPEG quality setting between 0.82 and 0.90 delivers visually lossless photography at a fraction of an uncompressed file's size.",
      "Because JPG does not support transparency, transparent areas in your WebP are automatically filled with crisp white rather than black.",
      "Need to keep a transparent background? Switch to the WebP to PNG Converter with one click in the workflow bar.",
    ],
    faq: [
      {
        question: "What happens to transparent areas when converting WebP to JPG?",
        answer:
          "JPEG does not support transparency. Unlike basic converters that let transparent pixels turn black, this tool composites transparent regions onto a clean white background before encoding.",
      },
      {
        question: "Is WebP to JPG conversion free and private?",
        answer:
          "Yes — it runs 100% locally in your browser with no file limits, watermarks, or server uploads.",
      },
    ],
  },
  "image-tools/svg-to-png-converter": {
    intro: [
      "The SVG to PNG Converter rasterizes vector `.svg` files or raw `<svg>` code into crisp, high-resolution PNG, WebP, or JPG images at 1x to 4x Retina scale — entirely in your browser.",
      "Because SVG is vector math rather than fixed pixels, you can render a 24×24 icon at 1024×1024 or 4x DPI without a hint of blurriness. You can upload an `.svg` file or paste and edit `<svg>` markup live before exporting.",
    ],
    useCases: [
      "Export vector logos and icons as high-DPI PNGs for social profiles, app icons, slide decks, and email signatures that reject SVG.",
      "Paste raw `<svg>` code from Figma, Lucide, Heroicons, or AI generators and render it directly to a downloadable PNG.",
      "Generate 2x, 3x, or 4x Retina assets from a single vector file with locked aspect ratio.",
      "Preview and export icons on either a transparent checkerboard or a custom solid brand background color.",
    ],
    tips: [
      "Use the 2x or 4x DPI scale multiplier when exporting logos for presentations or high-density displays so edges stay razor-sharp.",
      "Keep Aspect Ratio locked when typing a custom width so the height scales proportionally from the SVG's `viewBox`.",
      "If your SVG uses `currentColor`, edit the `stroke` or `fill` attribute directly in the live SVG markup box to set any hex color before exporting.",
    ],
    faq: [
      {
        question: "Can I upscale a small SVG to a large PNG without losing quality?",
        answer:
          "Yes! Because SVG graphics are defined by mathematical paths rather than pixels, scaling an SVG to 2000px or 4x DPI renders crisp vector edges at the target resolution before saving to PNG.",
      },
      {
        question: "Can I paste raw SVG code instead of uploading a file?",
        answer:
          "Yes — paste or edit `<svg>...</svg>` markup directly in the editor and the live preview and rasterizer update immediately.",
      },
    ],
  },
  "developer-tools/jwt-decoder": {
    intro: [
      "The JWT Decoder & Inspector unpacks JSON Web Tokens (JWS) into their JOSE Header, Payload claims, and Signature, translates Unix timestamps (`exp`, `iat`, `nbf`) into human-readable dates with a live countdown, and verifies HMAC signatures locally via Web Crypto.",
      "Debugging authentication bugs often tempts developers to paste production bearer tokens into third-party websites. Because a live JWT grants whoever holds it access to the user's session, decoding and verifying tokens 100% client-side in your browser with zero network requests is the only safe way to inspect them.",
    ],
    useCases: [
      "Inspect OAuth2, OIDC, Auth0, Clerk, Supabase, or custom API bearer tokens during local and staging debugging.",
      "Check immediately whether a 401 Unauthorized error is caused by an expired `exp` claim or a clock-skew `nbf` timestamp.",
      "Verify `HS256`, `HS384`, or `HS512` token signatures against your signing secret right in the browser.",
      "Audit tokens for security antipatterns like `alg: none`, missing expiration claims, or PII leaked inside unencrypted payloads.",
    ],
    tips: [
      "You can paste a full `Authorization: Bearer eyJ...` header string — the tool automatically strips the `Bearer` prefix.",
      "Remember that standard JWTs (JWS) are Base64URL-encoded and signed, not encrypted: anyone who can read the token can read every field in its payload.",
      "When verifying HMAC signatures, compare the expected Base64URL signature output if your backend claims a signature mismatch.",
    ],
    faq: [
      {
        question: "Is it safe to paste a production JWT into this decoder?",
        answer:
          "Yes — decoding and Web Crypto HMAC verification execute entirely inside your browser's JavaScript runtime with zero network calls. Still, as general security hygiene, avoid sharing screenshots of unexpired production tokens.",
      },
      {
        question: "Can I decode a JWT without the secret key?",
        answer:
          "Yes. The header and payload of a signed JWT (JWS) are Base64URL-encoded JSON, so anyone can decode and read them without the secret key. The secret or public key is only required to verify that the signature was not tampered with.",
      },
    ],
  },
  "developer-tools/regex-tester": {
    intro: [
      "The Regex Tester & Debugger evaluates regular expressions in real time against your test strings, highlights every match and capture group inline, previews string replacements, and generates ready-to-paste code snippets for JavaScript, Python, and Go.",
      "Writing regular expressions blind in application code means re-running tests for every escaped slash or greedy quantifier. Testing interactively with live capture-group inspection and one-click common patterns turns a 20-minute regex struggle into a 30-second check.",
    ],
    useCases: [
      "Build and test validation patterns for emails, URLs, IPv4 addresses, slugs, dates, and log lines.",
      "Inspect numbered (`$1`, `$2`) and named (`(?<name>...)`) capture groups across every match in a multi-line sample.",
      "Preview `.replace()` transformations using `$1` or `$<name>` backreferences before running bulk find-and-replace in code.",
      "Copy ready-to-run regex boilerplate for JavaScript/TypeScript, Python `re`, or Go `regexp`.",
    ],
    tips: [
      "Enable the `m` (multiline) flag when you want `^` and `$` to match the start and end of each line rather than the entire text block.",
      "Use named capture groups like `(?<year>\\d{4})` to make complex extraction patterns self-documenting in both the match table and your code.",
      "Watch out for greedy quantifiers (`.*`) matching across multiple tokens; add `?` (`.*?`) or use negated character classes (`[^\"\\n]+`) for tight matches.",
    ],
    faq: [
      {
        question: "What do the regex flags g, i, m, and s mean?",
        answer:
          "'g' (global) finds all matches rather than stopping after the first; 'i' makes matching case-insensitive; 'm' (multiline) makes ^ and $ match line boundaries; and 's' (dotAll) allows the dot (.) to match newline characters.",
      },
      {
        question: "How do I reference capture groups in the Replacement preview?",
        answer:
          "Use $1, $2, etc. for numbered capture groups, $& for the entire match, or $<name> for named capture groups — the exact syntax used by JavaScript's String.prototype.replace().",
      },
    ],
  },
  "developer-tools/hash-generator": {
    intro: [
      "The Cryptographic Hash & HMAC Generator computes SHA-256, SHA-512, SHA-384, SHA-1, and CRC-32 digests simultaneously as you type or drop a local file, with built-in HMAC secret signing and a constant-style hash comparison verifier.",
      "Powered by the native browser Web Crypto API (`crypto.subtle`), it hashes text and local binaries at native speed without uploading a single byte — ideal for verifying downloaded installer checksums, debugging webhook signatures, or generating content digests.",
    ],
    useCases: [
      "Verify the SHA-256 or SHA-512 checksum of a downloaded ISO, archive, or binary against the publisher's official hash.",
      "Generate or debug `HMAC-SHA256` webhook signatures for Stripe, GitHub, Shopify, or Slack integrations.",
      "Produce Subresource Integrity (SRI) Base64 digests (`sha256-...`, `sha384-...`, `sha512-...`) for CDN script tags.",
      "Compare an expected checksum against all computed algorithms at once to instantly confirm a match.",
    ],
    tips: [
      "Use the Verify / Compare Hash input to paste a checksum from a release page — the tool automatically highlights which algorithm matches.",
      "Switch output encoding to Base64 when generating Subresource Integrity (`integrity=\"sha384-...\"`) attributes for HTML `<script>` tags.",
      "Prefer SHA-256 or SHA-512 for security and integrity checks; SHA-1 and CRC-32 are included for legacy compatibility and non-cryptographic checksums.",
    ],
    faq: [
      {
        question: "Can I hash a file without uploading it to the internet?",
        answer:
          "Yes — when you select a file in this tool, your browser reads the bytes from disk into memory and runs `crypto.subtle.digest` locally. The file is never transmitted over the network.",
      },
      {
        question: "What is the difference between a SHA-256 hash and an HMAC-SHA256?",
        answer:
          "A plain SHA-256 hash only verifies data integrity (anyone can recompute the hash if they alter the message). An HMAC-SHA256 mixes in a secret key, proving both that the payload wasn't altered and that it was signed by a party holding the secret.",
      },
    ],
  },
  "developer-tools/json-csv-converter": {
    intro: [
      "The JSON ↔ CSV Converter transforms nested JSON arrays into flat, spreadsheet-ready CSV/TSV tables — and parses CSV files back into typed JSON arrays — with live table preview and RFC 4180 quote handling.",
      "Real-world API responses rarely come as flat key-value objects; they contain nested objects (`user.address.city`) and arrays. This converter flattens nested keys using dot notation on the way to CSV and reconstructs nested JSON objects and primitive types (`number`, `boolean`, `null`) on the way back.",
    ],
    useCases: [
      "Convert JSON API responses or database exports into CSV files that open cleanly in Excel, Google Sheets, or Numbers.",
      "Turn a spreadsheet CSV export into a clean JSON array for seeding databases, mock fixtures, or API bulk imports.",
      "Flatten deeply nested JSON objects into dot-notation columns (`customer.plan.tier`) without writing a custom script.",
      "Switch delimiters between comma (CSV), semicolon (European Excel), tab (TSV), or pipe (`|`) in one click.",
    ],
    tips: [
      "If you give the JSON → CSV converter a wrapper object like `{ \"data\": [...] }`, it automatically locates and extracts the array of records.",
      "Enable dot-notation unflattening in CSV → JSON mode to turn columns like `address.city` and `address.zip` back into `{ address: { city, zip } }`.",
      "Use the Tab (TSV) delimiter when you want to copy the output and paste it directly into an open Google Sheet or Excel grid.",
    ],
    faq: [
      {
        question: "How does the converter handle nested JSON objects when exporting to CSV?",
        answer:
          "When nested flattening is enabled, nested keys are joined with dots (for example, `user.name` and `user.email`) so every leaf property gets its own clean column in the CSV header.",
      },
      {
        question: "Does CSV to JSON keep numbers and booleans as proper types?",
        answer:
          "Yes — with primitive type parsing enabled (the default), numeric cells become JSON numbers, `true`/`false` become booleans, and empty cells can become `null` instead of everything turning into strings.",
      },
    ],
  },
  "productivity-tools/pii-redaction-studio": {
    intro: [
      "PII Redaction Studio detects and masks personally identifiable information — emails, phone numbers, credit card numbers, SSNs/national IDs, IP addresses, and custom names or secrets — before you share text with AI prompts, support tickets, or external vendors.",
      "Pasting raw customer logs, contracts, or support transcripts into cloud LLMs or bug trackers is one of the fastest ways to leak sensitive data. Redacting locally in your browser with reversible token placeholders (`[EMAIL_1]`, `[PHONE_1]`) lets you get outside help without exposing real identities.",
    ],
    useCases: [
      "Sanitize logs, stack traces, and database dumps before pasting them into AI coding assistants or public GitHub issues.",
      "Redact customer names, emails, and phone numbers from support transcripts before using them in training materials.",
      "Clean contracts and financial text before sharing drafts with external consultants.",
      "Use consistent numbered placeholders so the structure and relationships in a conversation remain clear after redaction.",
    ],
    tips: [
      "Add project-specific client names, internal domains, or codenames to the custom redaction list before running the pass.",
      "Numbered tokens (like `[EMAIL_1]` and `[EMAIL_2]`) preserve who-said-what context across multi-turn logs better than uniform black bars.",
      "Always scan the highlighted preview before copying to catch domain-specific identifiers that don't follow standard regex patterns.",
    ],
    faq: [
      {
        question: "Does PII Redaction Studio send my unredacted text to a server?",
        answer:
          "No — all detection and masking happen 100% locally in your browser, so your raw text never leaves your device.",
      },
      {
        question: "What types of sensitive data are detected automatically?",
        answer:
          "It detects email addresses, international and local phone numbers, payment card numbers, national ID / SSN patterns, IPv4/IPv6 addresses, URLs, and any custom terms you specify.",
      },
    ],
  },
};

export function getToolArticle(tool: ToolDefinition): ToolArticle | null {
  return ARTICLES[`${tool.category}/${tool.slug}`] ?? null;
}

/** Article FAQs first (unique content), then the generated ones, capped for readability. */
export function buildToolFaqWithArticle(tool: ToolDefinition, article: ToolArticle | null): ToolFaq[] {
  const generated = buildEnhancedToolFaq(tool);
  if (!article) return generated;
  const merged = [...article.faq, ...generated];
  return merged
    .filter((item, index, list) => list.findIndex((other) => other.question === item.question) === index)
    .slice(0, 8);
}
