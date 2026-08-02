import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPageClient } from "../../components/CategoryPageClient";
import { categories, getCategory, getToolsByCategory } from "../../data/tools";
import { absoluteUrl, jsonLd, SITE_NAME } from "../../lib/site";

export function generateStaticParams() {
  return categories.map((category) => ({ category: category.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) return {};
  const path = `/tools/${slug}`;
  return {
    title: category.name,
    description: category.description,
    alternates: { canonical: path },
    openGraph: {
      title: category.name,
      description: category.description,
      url: absoluteUrl(path),
      type: "website",
    },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) notFound();

  const path = `/tools/${slug}`;
  const categoryTools = getToolsByCategory(slug);
  /* CollectionPage + ItemList tells search engines this page indexes the tools
     below it, which helps them surface the individual tools. */
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${absoluteUrl(path)}#collection`,
        name: category.name,
        url: absoluteUrl(path),
        description: category.description,
        isPartOf: { "@id": absoluteUrl("/#website") },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: categoryTools.length,
          itemListElement: categoryTools.map((tool, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: tool.title,
            url: absoluteUrl(`/tools/${slug}/${tool.slug}`),
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: category.name, item: absoluteUrl(path) },
        ],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(graph)} />
      <CategoryPageClient slug={category.slug} />
    </>
  );
}
