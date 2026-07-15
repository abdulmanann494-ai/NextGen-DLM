import { NextResponse } from "next/server";
import { categories, distinctToolCount, tools, toolHref } from "../../data/tools";

export function GET() {
  return NextResponse.json({
    ok: true,
    categoryCount: categories.length,
    distinctToolCount,
    categories: categories.map((category) => ({ slug: category.slug, name: category.name, route: `/tools/${category.slug}` })),
    tools: tools.map((tool) => ({ slug: tool.slug, category: tool.category, title: tool.title, route: toolHref(tool) })),
  });
}
