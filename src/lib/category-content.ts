import type { ToolCategorySlug, ToolFaq } from "@/lib/types";

export interface CategoryContent {
  /** Page-specific title (layout appends " | Utiliora"). {count} is replaced. */
  seoTitle: string;
  /** Meta description. {count} is replaced. */
  seoDescription: string;
  /** Hero headline shown on the page. */
  headline: string;
  intro: string[];
  /** Slugs shown first as "most popular". */
  popular: string[];
  faq: ToolFaq[];
}

const CONTENT: Record<ToolCategorySlug, CategoryContent> = {
  calculators: {
    seoTitle: "Free Online Calculators – {count} Finance, Health & Math Tools",
    seoDescription:
      "{count} free online calculators for loans, mortgages, BMI, age, percentages, tax, tips and more. Instant results, clear formulas, no signup.",
    headline: "Calculators that show their working",
    intro: [
      "Utiliora calculators cover the numbers people check most: loan and mortgage payments, compound interest, salary after tax, BMI and calorie needs, exact age, percentages, discounts and tips. Every result updates as you type, and the inputs that produced it stay visible so you can sanity-check the answer.",
      "Finance calculators break results into the parts that matter – principal versus interest, monthly versus lifetime cost – while health calculators place your number in its standard reference range. Nothing is hidden behind an email gate.",
    ],
    popular: [
      "percentage-calculator",
      "bmi-calculator",
      "age-calculator",
      "loan-emi-calculator",
      "mortgage-calculator",
      "compound-interest-calculator",
      "salary-after-tax-calculator",
      "discount-calculator",
    ],
    faq: [
      {
        question: "Are Utiliora calculators free?",
        answer: "Yes. Every calculator is free, needs no account, and works on phones, tablets and desktops.",
      },
      {
        question: "How accurate are the financial calculators?",
        answer:
          "They use the standard amortization and compound-interest formulas lenders use. Real offers can differ because of fees, rounding rules and local taxes, so treat results as planning estimates, not quotes.",
      },
      {
        question: "Do you store the numbers I enter?",
        answer: "No. Calculations run in your browser; inputs are not sent to a server or saved to an account.",
      },
      {
        question: "Can I use the health calculators for children?",
        answer:
          "Adult formulas such as BMI categories do not apply to children and teens, who are assessed with age- and sex-specific growth percentiles. Use the results for adults only and ask a clinician for anything medical.",
      },
    ],
  },
  converters: {
    seoTitle: "Unit Converters – {count} Free Length, Weight & Temperature Tools",
    seoDescription:
      "Convert length, weight, temperature, area, volume, speed, data and more with {count} free unit converters plus dozens of one-click pairs like cm to feet and kg to lbs.",
    headline: "Every unit, converted instantly",
    intro: [
      "Convert between metric and imperial units without opening a spreadsheet: length, weight, temperature, area, volume, speed, time, pressure, energy and digital storage. Each converter shows the exact factor it uses, so results are reproducible.",
      "For the most common jobs there are dedicated pair pages – cm to feet, kg to lbs, °C to °F – with the formula and a ready-made conversion table. Number converters handle binary, hexadecimal, Roman numerals and numbers written as words.",
    ],
    popular: [
      "length-converter",
      "weight-converter",
      "temperature-converter",
      "area-converter",
      "volume-converter",
      "data-storage-converter",
      "binary-decimal-converter",
      "roman-numeral-converter",
    ],
    faq: [
      {
        question: "Which conversion factors do the converters use?",
        answer:
          "International standard definitions, such as 1 inch = 2.54 cm exactly and 1 lb = 0.45359237 kg exactly. Temperature uses the exact offset formulas rather than a factor.",
      },
      {
        question: "Is a gigabyte 1000 or 1024 megabytes?",
        answer:
          "Both conventions exist. Utiliora's data storage converter uses the binary convention (1 GB = 1024 MB), which matches how Windows and RAM sizes are reported. Drive makers advertise decimal sizes (1 GB = 1000 MB), which is why a new drive looks smaller than the box says.",
      },
      {
        question: "Do the converters work offline?",
        answer: "Once the page has loaded, conversions are calculated in your browser and keep working without a connection.",
      },
    ],
  },
  "seo-tools": {
    seoTitle: "Free SEO & Text Tools – {count} Writing, Meta & Content Tools",
    seoDescription:
      "{count} free SEO and writing tools: word counter, meta tag and schema generators, keyword density, readability, AI detector, paraphraser, case converter and more.",
    headline: "Write it, optimize it, ship it",
    intro: [
      "These tools cover the full path from draft to published page: count words and characters, check readability, measure keyword density, then generate meta tags, Open Graph cards, FAQ schema, XML sitemaps and robots.txt files that search engines can read.",
      "Writers get a case converter, paraphrasing and humanizing assistants, an AI-likeness detector and a plagiarism checker. Everything runs on text you paste in, with no account required.",
    ],
    popular: [
      "word-counter",
      "case-converter",
      "meta-tag-generator",
      "password-generator",
      "ai-detector",
      "paraphrasing-tool",
      "json-formatter",
      "faq-schema-generator",
    ],
    faq: [
      {
        question: "Will these tools improve my Google rankings?",
        answer:
          "They fix the technical and on-page basics – titles, descriptions, structured data, readability and crawl files. Rankings still depend on content quality, links and how well a page answers the searcher's question.",
      },
      {
        question: "Is my text sent anywhere?",
        answer:
          "Most text tools process everything in your browser. Tools that need a server, such as translation, say so on the page and do not store your text.",
      },
      {
        question: "How reliable is the AI detector?",
        answer:
          "No AI detector is fully reliable. It estimates AI-likeness from statistical signals and should be one input to a human judgement, never the only evidence.",
      },
    ],
  },
  "image-tools": {
    seoTitle: "Free Image & PDF Tools – {count} Tools, No Upload Required",
    seoDescription:
      "Compress, resize, crop and convert images, remove backgrounds, make QR codes and merge, split or compress PDFs – {count} free tools that run in your browser.",
    headline: "Images and PDFs, handled in your browser",
    intro: [
      "Resize, compress, crop and convert images between JPG, PNG, WebP and SVG, remove backgrounds with an on-device AI model, and generate QR codes and barcodes. On the PDF side you can merge, split, compress and edit files, or turn images and HTML into PDFs.",
      "Most of these tools process files locally, so photos and documents never leave your device – faster for you, and safer for anything confidential.",
    ],
    popular: [
      "background-remover",
      "image-compressor",
      "image-resizer",
      "qr-code-generator",
      "pdf-merge",
      "webp-to-png-converter",
      "image-cropper",
      "pdf-compressor",
    ],
    faq: [
      {
        question: "Are my images uploaded to a server?",
        answer:
          "The image converters, compressor, resizer, cropper and background remover run locally in your browser. Files stay on your device.",
      },
      {
        question: "Is there a file size limit?",
        answer:
          "Limits depend on your device's memory rather than a server quota. Very large images or long PDFs may be slower on older phones.",
      },
      {
        question: "Can I use the QR codes commercially?",
        answer: "Yes. Generated QR codes are static, never expire and carry no Utiliora branding.",
      },
    ],
  },
  "branding-tools": {
    seoTitle: "Free Branding Tools – Business Card Designer & Brand Assets",
    seoDescription:
      "Design print-ready business cards and brand assets online for free. Drag-and-drop layouts, front and back designs, templates and high-resolution export.",
    headline: "Brand assets without design software",
    intro: [
      "Create professional business cards with a drag-and-drop editor: front and back layouts, templates, typography and colour controls, and print-ready export at standard card sizes.",
      "Pair it with the color picker, QR code generator and background remover to build a consistent set of brand assets in one sitting.",
    ],
    popular: ["business-cards-design"],
    faq: [
      {
        question: "Can I print business cards designed here?",
        answer: "Yes. Export at high resolution and send the file to any print shop or online printer.",
      },
      {
        question: "Do I need design experience?",
        answer: "No. Start from a template, swap in your details and adjust colours – the layout guides keep everything aligned.",
      },
    ],
  },
  "developer-tools": {
    seoTitle: "Free Developer Tools – {count} Debug, Encode & Network Tools",
    seoDescription:
      "{count} free developer tools: JWT decoder, regex tester, hash generator, UUID, URL encoder, cron builder, DNS, SSL and WHOIS lookups, timestamps and more.",
    headline: "The everyday developer toolbox",
    intro: [
      "Decode JWTs, test regular expressions, generate hashes and UUIDs, encode URLs, build cron expressions and convert timestamps and time zones – all client-side, so tokens and payloads never leave your machine.",
      "Network diagnostics cover DNS lookups and propagation, SSL certificates, WHOIS, HTTP status codes, IP addresses, user agents and an internet speed test.",
    ],
    popular: [
      "jwt-decoder",
      "regex-tester",
      "hash-generator",
      "uuid-generator",
      "timestamp-converter",
      "dns-lookup",
      "ssl-checker",
      "internet-speed-test",
    ],
    faq: [
      {
        question: "Is it safe to paste production JWTs here?",
        answer:
          "The JWT decoder runs entirely in your browser and never sends the token anywhere. Even so, rotate any secret you suspect has been exposed.",
      },
      {
        question: "Why do network checks need a server?",
        answer:
          "Browsers cannot run raw DNS, WHOIS or TLS queries, so those lookups go through Utiliora's API. Results are not stored.",
      },
    ],
  },
  "productivity-tools": {
    seoTitle: "Free Productivity Tools – {count} Document, PDF & Focus Tools",
    seoDescription:
      "{count} free productivity tools: resume builder, invoice generator, OCR, translator, PDF form filler, document compare, Pomodoro timer, notes and more.",
    headline: "Finish the job, not just the step",
    intro: [
      "Build a resume and job application kit, generate invoices, extract text with OCR, translate documents, fill and sign PDF forms, compare document versions and redact personal data before you share.",
      "For focus and planning there is a Pomodoro timer, a to-do list, a notes pad and a meeting planner that finds overlapping hours across time zones.",
    ],
    popular: [
      "resume-builder",
      "invoice-generator",
      "ocr-workbench",
      "text-translator",
      "pdf-form-filler-signature-pack",
      "pomodoro-timer",
      "document-compare-redline",
      "meeting-time-planner",
    ],
    faq: [
      {
        question: "Do I need an account to save my work?",
        answer: "No. Drafts are kept in your browser's local storage on this device. Export a file to move work between devices.",
      },
      {
        question: "Are resumes and invoices watermarked?",
        answer: "No. Exports contain only your content, with no watermark.",
      },
    ],
  },
};

export function getCategoryContent(slug: ToolCategorySlug, count: number): CategoryContent {
  const content = CONTENT[slug];
  const fill = (text: string) => text.replace(/\{count\}/g, String(count));
  return { ...content, seoTitle: fill(content.seoTitle), seoDescription: fill(content.seoDescription) };
}
