import type { Metadata } from "next";
import { HomeExperience, type HomeCategoryCard } from "./components/HomeExperience";
import { categories, getToolsByCategory, toolRouteCount } from "./data/tools";
import { absoluteUrl } from "./lib/site";

export const metadata: Metadata = {
  title: "Useful Private Browser Tools",
  description: `${toolRouteCount} purpose-built browser tools for images, PDFs, video, audio, documents, code, text, calculations, social content, archives, and career work.`,
  alternates: { canonical: "/" },
  openGraph: { url: absoluteUrl("/"), type: "website" },
};

export default function Home() {
  const categoryCards: HomeCategoryCard[] = categories.map((category) => ({
    ...category,
    count: getToolsByCategory(category.slug).length,
  }));

  return <HomeExperience categories={categoryCards} toolCount={toolRouteCount} />;
}
