"use client";

import dynamic from "next/dynamic";
import {
  useEffect,
  useState,
} from "react";
import {
  useLocale,
} from "@/components/LocaleProvider";
import type {
  DeveloperToolId,
  ImageToolId,
  ProductivityToolId,
  TextToolId,
} from "@/lib/types";
import {
  ImageWorkflowIncomingFile,
  ToolRendererProps,
  consumeImageWorkflowHandoff,
} from "@/components/tools/shared";

/*
 * Each tool lives in its own module under src/components/tools/ and is loaded
 * with next/dynamic, so a tool page only downloads the code for that tool
 * (plus tools/shared.tsx) instead of every tool on the site.
 */
function ToolLoading() {
  return (
    <section className="content-block" aria-busy="true">
      <p>Loading tool…</p>
    </section>
  );
}
const PercentageStudio = dynamic(() => import("@/components/tools/flagship/PercentageStudio").then((m) => m.PercentageStudio), { loading: ToolLoading });
const BmiStudio = dynamic(() => import("@/components/tools/flagship/BmiStudio").then((m) => m.BmiStudio), { loading: ToolLoading });
const AgeStudio = dynamic(() => import("@/components/tools/flagship/AgeStudio").then((m) => m.AgeStudio), { loading: ToolLoading });
const PasswordStudio = dynamic(() => import("@/components/tools/flagship/PasswordStudio").then((m) => m.PasswordStudio), { loading: ToolLoading });
const AccessibilityAuditorTool = dynamic(() => import("@/components/tools/AccessibilityAuditorTool").then((m) => m.AccessibilityAuditorTool), { loading: ToolLoading });
const AdSenseReadinessAuditorTool = dynamic(() => import("@/components/tools/AdSenseReadinessAuditorTool").then((m) => m.AdSenseReadinessAuditorTool), { loading: ToolLoading });
const AiDetectorTool = dynamic(() => import("@/components/tools/AiDetectorTool").then((m) => m.AiDetectorTool), { loading: ToolLoading });
const AiHumanizerTool = dynamic(() => import("@/components/tools/AiHumanizerTool").then((m) => m.AiHumanizerTool), { loading: ToolLoading });
const BackgroundRemoverTool = dynamic(() => import("@/components/tools/BackgroundRemoverTool").then((m) => m.BackgroundRemoverTool), { loading: ToolLoading });
const BankStatementNormalizerExpenseIntelligenceTool = dynamic(() => import("@/components/tools/BankStatementNormalizerExpenseIntelligenceTool").then((m) => m.BankStatementNormalizerExpenseIntelligenceTool), { loading: ToolLoading });
const BarcodeGeneratorTool = dynamic(() => import("@/components/tools/BarcodeGeneratorTool").then((m) => m.BarcodeGeneratorTool), { loading: ToolLoading });
const Base64Tool = dynamic(() => import("@/components/tools/Base64Tool").then((m) => m.Base64Tool), { loading: ToolLoading });
const BusinessCardsDesignerTool = dynamic(() => import("@/components/tools/BusinessCardsDesignerTool").then((m) => m.BusinessCardsDesignerTool), { loading: ToolLoading });
const CalculatorTool = dynamic(() => import("@/components/tools/CalculatorTool").then((m) => m.CalculatorTool), { loading: ToolLoading });
const CaseConverterTool = dynamic(() => import("@/components/tools/CaseConverterTool").then((m) => m.CaseConverterTool), { loading: ToolLoading });
const CharacterCounterTool = dynamic(() => import("@/components/tools/CharacterCounterTool").then((m) => m.CharacterCounterTool), { loading: ToolLoading });
const ColorPickerTool = dynamic(() => import("@/components/tools/ColorPickerTool").then((m) => m.ColorPickerTool), { loading: ToolLoading });
const CronGeneratorTool = dynamic(() => import("@/components/tools/CronGeneratorTool").then((m) => m.CronGeneratorTool), { loading: ToolLoading });
const CsvCleanupMappingStudioTool = dynamic(() => import("@/components/tools/CsvCleanupMappingStudioTool").then((m) => m.CsvCleanupMappingStudioTool), { loading: ToolLoading });
const DnsLookupTool = dynamic(() => import("@/components/tools/DnsLookupTool").then((m) => m.DnsLookupTool), { loading: ToolLoading });
const DnsPropagationCheckerTool = dynamic(() => import("@/components/tools/DnsPropagationCheckerTool").then((m) => m.DnsPropagationCheckerTool), { loading: ToolLoading });
const DocumentCompareRedlineTool = dynamic(() => import("@/components/tools/DocumentCompareRedlineTool").then((m) => m.DocumentCompareRedlineTool), { loading: ToolLoading });
const DocumentTranslatorTool = dynamic(() => import("@/components/tools/DocumentTranslatorTool").then((m) => m.DocumentTranslatorTool), { loading: ToolLoading });
const FaqSchemaGeneratorTool = dynamic(() => import("@/components/tools/FaqSchemaGeneratorTool").then((m) => m.FaqSchemaGeneratorTool), { loading: ToolLoading });
const HashGeneratorTool = dynamic(() => import("@/components/tools/HashGeneratorTool").then((m) => m.HashGeneratorTool), { loading: ToolLoading });
const HexRgbConverterTool = dynamic(() => import("@/components/tools/HexRgbConverterTool").then((m) => m.HexRgbConverterTool), { loading: ToolLoading });
const HtmlBeautifierTool = dynamic(() => import("@/components/tools/HtmlBeautifierTool").then((m) => m.HtmlBeautifierTool), { loading: ToolLoading });
const HttpStatusCheckerTool = dynamic(() => import("@/components/tools/HttpStatusCheckerTool").then((m) => m.HttpStatusCheckerTool), { loading: ToolLoading });
const ImageCropperTool = dynamic(() => import("@/components/tools/ImageCropperTool").then((m) => m.ImageCropperTool), { loading: ToolLoading });
const ImageToPdfTool = dynamic(() => import("@/components/tools/ImageToPdfTool").then((m) => m.ImageToPdfTool), { loading: ToolLoading });
const ImageTransformTool = dynamic(() => import("@/components/tools/ImageTransformTool").then((m) => m.ImageTransformTool), { loading: ToolLoading });
const InternalLinkMapHelperTool = dynamic(() => import("@/components/tools/InternalLinkMapHelperTool").then((m) => m.InternalLinkMapHelperTool), { loading: ToolLoading });
const InternetSpeedTestTool = dynamic(() => import("@/components/tools/InternetSpeedTestTool").then((m) => m.InternetSpeedTestTool), { loading: ToolLoading });
const InvoiceGeneratorTool = dynamic(() => import("@/components/tools/InvoiceGeneratorTool").then((m) => m.InvoiceGeneratorTool), { loading: ToolLoading });
const IpAddressCheckerTool = dynamic(() => import("@/components/tools/IpAddressCheckerTool").then((m) => m.IpAddressCheckerTool), { loading: ToolLoading });
const JobApplicationKitBuilderTool = dynamic(() => import("@/components/tools/JobApplicationKitBuilderTool").then((m) => m.JobApplicationKitBuilderTool), { loading: ToolLoading });
const JsonCsvConverterTool = dynamic(() => import("@/components/tools/JsonCsvConverterTool").then((m) => m.JsonCsvConverterTool), { loading: ToolLoading });
const JsonFormatterTool = dynamic(() => import("@/components/tools/JsonFormatterTool").then((m) => m.JsonFormatterTool), { loading: ToolLoading });
const JwtDecoderTool = dynamic(() => import("@/components/tools/JwtDecoderTool").then((m) => m.JwtDecoderTool), { loading: ToolLoading });
const KeywordCannibalizationCheckerTool = dynamic(() => import("@/components/tools/KeywordCannibalizationCheckerTool").then((m) => m.KeywordCannibalizationCheckerTool), { loading: ToolLoading });
const KeywordClusteringTool = dynamic(() => import("@/components/tools/KeywordClusteringTool").then((m) => m.KeywordClusteringTool), { loading: ToolLoading });
const KeywordDensityTool = dynamic(() => import("@/components/tools/KeywordDensityTool").then((m) => m.KeywordDensityTool), { loading: ToolLoading });
const LoremIpsumTool = dynamic(() => import("@/components/tools/LoremIpsumTool").then((m) => m.LoremIpsumTool), { loading: ToolLoading });
const MarkdownToHtmlTool = dynamic(() => import("@/components/tools/MarkdownToHtmlTool").then((m) => m.MarkdownToHtmlTool), { loading: ToolLoading });
const MeetingTimePlannerTool = dynamic(() => import("@/components/tools/MeetingTimePlannerTool").then((m) => m.MeetingTimePlannerTool), { loading: ToolLoading });
const MetaTagGeneratorTool = dynamic(() => import("@/components/tools/MetaTagGeneratorTool").then((m) => m.MetaTagGeneratorTool), { loading: ToolLoading });
const MinifierTool = dynamic(() => import("@/components/tools/MinifierTool").then((m) => m.MinifierTool), { loading: ToolLoading });
const NotesPadTool = dynamic(() => import("@/components/tools/NotesPadTool").then((m) => m.NotesPadTool), { loading: ToolLoading });
const NumberConverterTool = dynamic(() => import("@/components/tools/NumberConverterTool").then((m) => m.NumberConverterTool), { loading: ToolLoading });
const OcrWorkbenchTool = dynamic(() => import("@/components/tools/OcrWorkbenchTool").then((m) => m.OcrWorkbenchTool), { loading: ToolLoading });
const OpenGraphGeneratorTool = dynamic(() => import("@/components/tools/OpenGraphGeneratorTool").then((m) => m.OpenGraphGeneratorTool), { loading: ToolLoading });
const ParaphrasingTool = dynamic(() => import("@/components/tools/ParaphrasingTool").then((m) => m.ParaphrasingTool), { loading: ToolLoading });
const PasswordGeneratorTool = dynamic(() => import("@/components/tools/PasswordGeneratorTool").then((m) => m.PasswordGeneratorTool), { loading: ToolLoading });
const PdfCompressorTool = dynamic(() => import("@/components/tools/PdfCompressorTool").then((m) => m.PdfCompressorTool), { loading: ToolLoading });
const PdfEditorTool = dynamic(() => import("@/components/tools/PdfEditorTool").then((m) => m.PdfEditorTool), { loading: ToolLoading });
const PdfFormFillerSignaturePackTool = dynamic(() => import("@/components/tools/PdfFormFillerSignaturePackTool").then((m) => m.PdfFormFillerSignaturePackTool), { loading: ToolLoading });
const PdfMergeTool = dynamic(() => import("@/components/tools/PdfMergeTool").then((m) => m.PdfMergeTool), { loading: ToolLoading });
const PdfSplitTool = dynamic(() => import("@/components/tools/PdfSplitTool").then((m) => m.PdfSplitTool), { loading: ToolLoading });
const PdfToJpgTool = dynamic(() => import("@/components/tools/PdfToJpgTool").then((m) => m.PdfToJpgTool), { loading: ToolLoading });
const PdfToWordTool = dynamic(() => import("@/components/tools/PdfToWordTool").then((m) => m.PdfToWordTool), { loading: ToolLoading });
const PiiRedactionStudioTool = dynamic(() => import("@/components/tools/PiiRedactionStudioTool").then((m) => m.PiiRedactionStudioTool), { loading: ToolLoading });
const PlagiarismCheckerTool = dynamic(() => import("@/components/tools/PlagiarismCheckerTool").then((m) => m.PlagiarismCheckerTool), { loading: ToolLoading });
const PolicyGeneratorSuiteTool = dynamic(() => import("@/components/tools/PolicyGeneratorSuiteTool").then((m) => m.PolicyGeneratorSuiteTool), { loading: ToolLoading });
const PomodoroTool = dynamic(() => import("@/components/tools/PomodoroTool").then((m) => m.PomodoroTool), { loading: ToolLoading });
const ProgrammaticMetaDescriptionGeneratorTool = dynamic(() => import("@/components/tools/ProgrammaticMetaDescriptionGeneratorTool").then((m) => m.ProgrammaticMetaDescriptionGeneratorTool), { loading: ToolLoading });
const QrCodeGeneratorTool = dynamic(() => import("@/components/tools/QrCodeGeneratorTool").then((m) => m.QrCodeGeneratorTool), { loading: ToolLoading });
const ReadabilityGradeCheckerTool = dynamic(() => import("@/components/tools/ReadabilityGradeCheckerTool").then((m) => m.ReadabilityGradeCheckerTool), { loading: ToolLoading });
const ReceiptInvoiceExtractorTool = dynamic(() => import("@/components/tools/ReceiptInvoiceExtractorTool").then((m) => m.ReceiptInvoiceExtractorTool), { loading: ToolLoading });
const RegexTesterTool = dynamic(() => import("@/components/tools/RegexTesterTool").then((m) => m.RegexTesterTool), { loading: ToolLoading });
const RemittanceFxComparatorTool = dynamic(() => import("@/components/tools/RemittanceFxComparatorTool").then((m) => m.RemittanceFxComparatorTool), { loading: ToolLoading });
const ResumeBuilderTool = dynamic(() => import("@/components/tools/ResumeBuilderTool").then((m) => m.ResumeBuilderTool), { loading: ToolLoading });
const ResumeCheckerTool = dynamic(() => import("@/components/tools/ResumeCheckerTool").then((m) => m.ResumeCheckerTool), { loading: ToolLoading });
const RobotsTxtGeneratorTool = dynamic(() => import("@/components/tools/RobotsTxtGeneratorTool").then((m) => m.RobotsTxtGeneratorTool), { loading: ToolLoading });
const ScamShieldTool = dynamic(() => import("@/components/tools/ScamShieldTool").then((m) => m.ScamShieldTool), { loading: ToolLoading });
const SlugGeneratorTool = dynamic(() => import("@/components/tools/SlugGeneratorTool").then((m) => m.SlugGeneratorTool), { loading: ToolLoading });
const SslCheckerTool = dynamic(() => import("@/components/tools/SslCheckerTool").then((m) => m.SslCheckerTool), { loading: ToolLoading });
const StructuredDataValidatorTool = dynamic(() => import("@/components/tools/StructuredDataValidatorTool").then((m) => m.StructuredDataValidatorTool), { loading: ToolLoading });
const SvgToPngTool = dynamic(() => import("@/components/tools/SvgToPngTool").then((m) => m.SvgToPngTool), { loading: ToolLoading });
const TextTranslatorTool = dynamic(() => import("@/components/tools/TextTranslatorTool").then((m) => m.TextTranslatorTool), { loading: ToolLoading });
const TimeZoneConverterTool = dynamic(() => import("@/components/tools/TimeZoneConverterTool").then((m) => m.TimeZoneConverterTool), { loading: ToolLoading });
const TimestampConverterTool = dynamic(() => import("@/components/tools/TimestampConverterTool").then((m) => m.TimestampConverterTool), { loading: ToolLoading });
const TodoListTool = dynamic(() => import("@/components/tools/TodoListTool").then((m) => m.TodoListTool), { loading: ToolLoading });
const TranscriptSubtitleStudioTool = dynamic(() => import("@/components/tools/TranscriptSubtitleStudioTool").then((m) => m.TranscriptSubtitleStudioTool), { loading: ToolLoading });
const UnitConverterTool = dynamic(() => import("@/components/tools/UnitConverterTool").then((m) => m.UnitConverterTool), { loading: ToolLoading });
const UrlEncoderDecoderTool = dynamic(() => import("@/components/tools/UrlEncoderDecoderTool").then((m) => m.UrlEncoderDecoderTool), { loading: ToolLoading });
const UserAgentCheckerTool = dynamic(() => import("@/components/tools/UserAgentCheckerTool").then((m) => m.UserAgentCheckerTool), { loading: ToolLoading });
const UtmLinkBuilderTool = dynamic(() => import("@/components/tools/UtmLinkBuilderTool").then((m) => m.UtmLinkBuilderTool), { loading: ToolLoading });
const UuidGeneratorTool = dynamic(() => import("@/components/tools/UuidGeneratorTool").then((m) => m.UuidGeneratorTool), { loading: ToolLoading });
const WhoisLookupTool = dynamic(() => import("@/components/tools/WhoisLookupTool").then((m) => m.WhoisLookupTool), { loading: ToolLoading });
const WordCounterTool = dynamic(() => import("@/components/tools/WordCounterTool").then((m) => m.WordCounterTool), { loading: ToolLoading });
const WordToPdfTool = dynamic(() => import("@/components/tools/WordToPdfTool").then((m) => m.WordToPdfTool), { loading: ToolLoading });
const XmlSitemapGeneratorTool = dynamic(() => import("@/components/tools/XmlSitemapGeneratorTool").then((m) => m.XmlSitemapGeneratorTool), { loading: ToolLoading });


function TextTool({ id }: { id: TextToolId }) {
  switch (id) {
    case "word-counter":
      return <WordCounterTool />;
    case "character-counter":
      return <CharacterCounterTool />;
    case "keyword-density-checker":
      return <KeywordDensityTool />;
    case "slug-generator":
      return <SlugGeneratorTool />;
    case "meta-tag-generator":
      return <MetaTagGeneratorTool />;
    case "open-graph-generator":
      return <OpenGraphGeneratorTool />;
    case "html-beautifier":
      return <HtmlBeautifierTool />;
    case "json-formatter":
      return <JsonFormatterTool />;
    case "xml-sitemap-generator":
      return <XmlSitemapGeneratorTool />;
    case "robots-txt-generator":
      return <RobotsTxtGeneratorTool />;
    case "structured-data-validator":
      return <StructuredDataValidatorTool />;
    case "internal-link-map-helper":
      return <InternalLinkMapHelperTool />;
    case "css-minifier":
      return <MinifierTool mode="css" />;
    case "js-minifier":
      return <MinifierTool mode="js" />;
    case "base64-encoder-decoder":
      return <Base64Tool />;
    case "policy-generator-suite":
      return <PolicyGeneratorSuiteTool />;
    case "adsense-readiness-auditor":
      return <AdSenseReadinessAuditorTool />;
    case "keyword-clustering-tool":
      return <KeywordClusteringTool />;
    case "utm-link-builder":
      return <UtmLinkBuilderTool />;
    case "readability-grade-checker":
      return <ReadabilityGradeCheckerTool />;
    case "keyword-cannibalization-checker":
      return <KeywordCannibalizationCheckerTool />;
    case "faq-schema-generator":
      return <FaqSchemaGeneratorTool />;
    case "programmatic-meta-description-generator":
      return <ProgrammaticMetaDescriptionGeneratorTool />;
    case "resume-checker":
      return <ResumeCheckerTool />;
    case "ai-detector":
      return <AiDetectorTool />;
    case "ai-humanizer":
      return <AiHumanizerTool />;
    case "paraphrasing-tool":
      return <ParaphrasingTool />;
    case "plagiarism-checker":
      return <PlagiarismCheckerTool />;
    case "password-generator":
      return <PasswordGeneratorTool />;
    case "lorem-ipsum-generator":
      return <LoremIpsumTool />;
    case "case-converter":
      return <CaseConverterTool />;
    default:
      return <p>Text tool unavailable.</p>;
  }
}

function DeveloperTool({ id }: { id: DeveloperToolId }) {
  switch (id) {
    case "accessibility-auditor":
      return <AccessibilityAuditorTool />;
    case "scam-shield":
      return <ScamShieldTool />;
    case "jwt-decoder":
      return <JwtDecoderTool />;
    case "regex-tester":
      return <RegexTesterTool />;
    case "hash-generator":
      return <HashGeneratorTool />;
    case "json-csv-converter":
      return <JsonCsvConverterTool />;
    case "uuid-generator":
      return <UuidGeneratorTool />;
    case "url-encoder-decoder":
      return <UrlEncoderDecoderTool />;
    case "timestamp-converter":
      return <TimestampConverterTool />;
    case "time-zone-converter":
      return <TimeZoneConverterTool />;
    case "internet-speed-test":
      return <InternetSpeedTestTool />;
    case "markdown-to-html":
      return <MarkdownToHtmlTool />;
    case "user-agent-checker":
      return <UserAgentCheckerTool />;
    case "ip-address-checker":
      return <IpAddressCheckerTool />;
    case "cron-expression-generator":
      return <CronGeneratorTool />;
    case "http-status-checker":
      return <HttpStatusCheckerTool />;
    case "dns-lookup":
      return <DnsLookupTool />;
    case "ssl-checker":
      return <SslCheckerTool />;
    case "whois-lookup":
      return <WhoisLookupTool />;
    case "dns-propagation-checker":
      return <DnsPropagationCheckerTool />;
    default:
      return <p>Developer tool unavailable.</p>;
  }
}

function ImageTool({ id }: { id: ImageToolId }) {
  const [incomingFile, setIncomingFile] = useState<ImageWorkflowIncomingFile | null>(null);

  useEffect(() => {
    const handoff = consumeImageWorkflowHandoff(id);
    setIncomingFile(handoff);
  }, [id]);

  switch (id) {
    case "qr-code-generator":
      return <QrCodeGeneratorTool />;
    case "color-picker":
      return <ColorPickerTool />;
    case "hex-rgb-converter":
      return <HexRgbConverterTool />;
    case "background-remover":
      return <BackgroundRemoverTool incomingFile={incomingFile} />;
    case "image-resizer":
      return <ImageTransformTool mode="resize" incomingFile={incomingFile} />;
    case "image-compressor":
      return <ImageTransformTool mode="compress" incomingFile={incomingFile} />;
    case "jpg-to-png":
      return <ImageTransformTool mode="jpg-to-png" incomingFile={incomingFile} />;
    case "png-to-webp":
      return <ImageTransformTool mode="png-to-webp" incomingFile={incomingFile} />;
    case "webp-to-png":
      return <ImageTransformTool mode="webp-to-png" incomingFile={incomingFile} />;
    case "webp-to-jpg":
      return <ImageTransformTool mode="webp-to-jpg" incomingFile={incomingFile} />;
    case "svg-to-png":
      return <SvgToPngTool />;
    case "image-cropper":
      return <ImageCropperTool incomingFile={incomingFile} />;
    case "barcode-generator":
      return <BarcodeGeneratorTool />;
    case "image-to-pdf":
      return <ImageToPdfTool incomingFile={incomingFile} />;
    case "pdf-editor":
      return <PdfEditorTool />;
    case "pdf-merge":
      return <PdfMergeTool />;
    case "pdf-split":
      return <PdfSplitTool />;
    case "pdf-compressor":
      return <PdfCompressorTool />;
    case "pdf-to-word":
      return <PdfToWordTool />;
    case "word-to-pdf":
      return <WordToPdfTool />;
    case "pdf-to-jpg":
      return <PdfToJpgTool />;
    default:
      return <p>Image tool unavailable.</p>;
  }
}

function ProductivityTool({ id }: { id: ProductivityToolId }) {
  const { t } = useLocale();
  switch (id) {
    case "business-cards-designer":
      return <BusinessCardsDesignerTool />;
    case "pomodoro-timer":
      return <PomodoroTool />;
    case "meeting-time-planner":
      return <MeetingTimePlannerTool />;
    case "simple-todo-list":
      return <TodoListTool />;
    case "notes-pad":
      return <NotesPadTool />;
    case "text-translator":
      return <TextTranslatorTool />;
    case "document-translator":
      return <DocumentTranslatorTool />;
    case "pii-redaction-studio":
      return <PiiRedactionStudioTool />;
    case "receipt-invoice-extractor":
      return <ReceiptInvoiceExtractorTool />;
    case "remittance-fx-comparator":
      return <RemittanceFxComparatorTool />;
    case "transcript-subtitle-studio":
      return <TranscriptSubtitleStudioTool />;
    case "csv-cleanup-mapping-studio":
      return <CsvCleanupMappingStudioTool />;
    case "bank-statement-normalizer-expense-intelligence":
      return <BankStatementNormalizerExpenseIntelligenceTool />;
    case "document-compare-redline":
      return <DocumentCompareRedlineTool />;
    case "pdf-form-filler-signature-pack":
      return <PdfFormFillerSignaturePackTool />;
    case "resume-builder":
      return <ResumeBuilderTool />;
    case "job-application-kit-builder":
      return <JobApplicationKitBuilderTool />;
    case "ocr-workbench":
      return <OcrWorkbenchTool />;
    case "invoice-generator":
      return <InvoiceGeneratorTool />;
    default:
      return <p>{t("tool.productivity_unavailable", undefined, "Productivity tool unavailable.")}</p>;
  }
}

/** Flagship tools with a purpose-built interface, keyed by slug. */
function renderFlagship(slug: string) {
  switch (slug) {
    case "percentage-calculator":
      return <PercentageStudio />;
    case "bmi-calculator":
      return <BmiStudio />;
    case "age-calculator":
      return <AgeStudio />;
    case "password-generator":
      return <PasswordStudio />;
    default:
      return null;
  }
}

export function ToolRenderer({ tool }: ToolRendererProps) {
  const { t } = useLocale();
  const engine = tool.engine;
  const flagship = renderFlagship(tool.slug);
  if (flagship) return flagship;
  switch (engine.kind) {
    case "calculator":
      return <CalculatorTool id={engine.id} />;
    case "unit-converter":
      return <UnitConverterTool quantity={engine.quantity} />;
    case "number-converter":
      return <NumberConverterTool mode={engine.mode} />;
    case "text-tool":
      return <TextTool id={engine.id} />;
    case "developer-tool":
      return <DeveloperTool id={engine.id} />;
    case "image-tool":
      return <ImageTool id={engine.id} />;
    case "productivity-tool":
      return <ProductivityTool id={engine.id} />;
    default:
      return <p>{t("tool.renderer_unavailable", undefined, "Tool renderer unavailable.")}</p>;
  }
}
