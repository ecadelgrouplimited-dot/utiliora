import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPageContent } from "@/components/pages/CategoryPageContent";
import { getAffiliateOfferForCategory } from "@/lib/affiliates";
import { getCategory, orderedCategorySlugs } from "@/lib/categories";
import { absoluteUrl, ogImages, SITE_NAME } from "@/lib/site";
import { getToolsByCategory } from "@/lib/tools";
import { getAllUnitPairs } from "@/lib/unit-pairs";
import { getCategoryContent } from "@/lib/category-content";
import { ORGANIZATION_SCHEMA, WEBSITE_REF } from "@/lib/seo";

interface CategoryPageProps {
  params: Promise<{
    category: string;
  }>;
}

export function generateStaticParams() {
  return orderedCategorySlugs().map((category) => ({ category }));
}

export async function generateMetadata({ params: paramsPromise }: CategoryPageProps): Promise<Metadata> {
  const params = await paramsPromise;
  const category = getCategory(params.category);
  if (!category) return {};
  const tools = getToolsByCategory(category.slug);
  const keywords = Array.from(
    new Set([
      category.title.toLowerCase(),
      `${category.shortTitle.toLowerCase()} tools`,
      ...tools.flatMap((tool) => tool.keywords),
    ]),
  ).slice(0, 20);

  const content = getCategoryContent(category.slug, tools.length);
  return {
    title: content.seoTitle,
    description: content.seoDescription,
    keywords,
    alternates: {
      canonical: `/${category.slug}`,
    },
    openGraph: {
      title: `${content.seoTitle} | ${SITE_NAME}`,
      description: content.seoDescription,
      url: absoluteUrl(`/${category.slug}`),
      type: "website",
      siteName: SITE_NAME,
      images: ogImages(`/${category.slug}/opengraph-image`),
    },
    twitter: {
      card: "summary_large_image",
      title: `${content.seoTitle} | ${SITE_NAME}`,
      description: content.seoDescription,
      images: ogImages(`/${category.slug}/opengraph-image`),
    },
  };
}

export default async function CategoryPage({ params: paramsPromise }: CategoryPageProps) {
  const params = await paramsPromise;
  const category = getCategory(params.category);
  if (!category) notFound();

  const tools = getToolsByCategory(category.slug);
  const categoryAffiliateOffer = getAffiliateOfferForCategory(category.slug);
  const unitPairs = category.slug === "converters" ? getAllUnitPairs() : undefined;
  const content = getCategoryContent(category.slug, tools.length);
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: content.faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
  const categorySchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: content.seoTitle,
    description: content.seoDescription,
    url: absoluteUrl(`/${category.slug}`),
    inLanguage: "en",
    isPartOf: WEBSITE_REF,
    publisher: ORGANIZATION_SCHEMA,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: tools.map((tool, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: tool.title,
        url: absoluteUrl(`/${tool.category}/${tool.slug}`),
      })),
    },
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: absoluteUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: category.title,
        item: absoluteUrl(`/${category.slug}`),
      },
    ],
  };

  return (
    <>
      <CategoryPageContent
        category={category}
        tools={tools}
        categoryAffiliateOffer={categoryAffiliateOffer}
        unitPairs={unitPairs}
        content={content}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([categorySchema, breadcrumbSchema, faqSchema]) }}
      />
    </>
  );
}
