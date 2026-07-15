import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolWorkspace } from "../../../components/ToolWorkspace";
import { getCategory, getTool, tools } from "../../../data/tools";

export function generateStaticParams() {
  return tools.map((tool) => ({ category: tool.category, tool: tool.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string; tool: string }> }): Promise<Metadata> {
  const { category, tool: slug } = await params;
  const definition = getTool(category, slug);
  if (!definition) return {};
  return { title: definition.title, description: definition.description };
}

export default async function ToolPage({ params }: { params: Promise<{ category: string; tool: string }> }) {
  const { category: categorySlug, tool: toolSlug } = await params;
  const category = getCategory(categorySlug);
  const tool = getTool(categorySlug, toolSlug);
  if (!category || !tool) notFound();
  return <ToolWorkspace category={category} tool={tool} />;
}
