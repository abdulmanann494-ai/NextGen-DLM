import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolGuideSection } from "../../../components/ToolGuideSection";
import { ToolWorkspace } from "../../../components/ToolWorkspace";
import { CareerResumeBuilderStudio } from "../../../components/CareerResumeBuilderStudio";
import { getCategory, getTool, tools } from "../../../data/tools";
import { getToolGuide } from "../../../data/toolGuides";
import { absoluteUrl, jsonLd, metaDescription, SITE_NAME } from "../../../lib/site";

export function generateStaticParams() {
  return tools.map((tool) => ({ category: tool.category, tool: tool.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string; tool: string }> }): Promise<Metadata> {
  const { category, tool: slug } = await params;
  const definition = getTool(category, slug);
  if (!definition) return {};
  const path = `/tools/${category}/${slug}`;
  const description = metaDescription(definition.title, definition.description);
  return {
    title: definition.title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: definition.title,
      description,
      url: absoluteUrl(path),
      type: "website",
    },
  };
}

export default async function ToolPage({ params }: { params: Promise<{ category: string; tool: string }> }) {
  const { category: categorySlug, tool: toolSlug } = await params;
  const category = getCategory(categorySlug);
  const tool = getTool(categorySlug, toolSlug);
  if (!category || !tool) notFound();

  const path = `/tools/${categorySlug}/${toolSlug}`;
  const guide = getToolGuide(categorySlug, toolSlug);
  const description = metaDescription(tool.title, tool.description);
  /* WebApplication describes what the tool is and that it is free to use;
     BreadcrumbList gives search results the Home › Category › Tool trail;
     FAQPage makes the questions eligible to appear directly in results. */
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      ...(guide
        ? [
            {
              "@type": "FAQPage",
              "@id": `${absoluteUrl(path)}#faq`,
              mainEntity: guide.faqs.map((faq) => ({
                "@type": "Question",
                name: faq.question,
                acceptedAnswer: { "@type": "Answer", text: faq.answer },
              })),
            },
          ]
        : []),
      {
        "@type": "WebApplication",
        "@id": `${absoluteUrl(path)}#app`,
        name: tool.title,
        url: absoluteUrl(path),
        description,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any modern web browser",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@id": absoluteUrl("/#organization") },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: category.name, item: absoluteUrl(`/tools/${categorySlug}`) },
          { "@type": "ListItem", position: 3, name: tool.title, item: absoluteUrl(path) },
        ],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(graph)} />
      {categorySlug === "career" && toolSlug === "resume-builder" ? (
        <CareerResumeBuilderStudio />
      ) : (
        <>
          <ToolWorkspace category={category} tool={tool} />
          {guide ? <ToolGuideSection guide={guide} toolTitle={tool.title} /> : null}
        </>
      )}
    </>
  );
}
