import type { Metadata } from "next";
import { Suspense } from "react";
import { ToolsDirectory } from "../components/ToolsDirectory";
import { absoluteUrl } from "../lib/site";

export const metadata: Metadata = {
  title: "All Tools",
  description: "Browse every Nextgen DLM file, document, media, developer, text, and calculator tool.",
  alternates: { canonical: "/all-tools" },
  openGraph: { url: absoluteUrl("/all-tools"), type: "website" },
};

export default function AllToolsPage() {
  return <Suspense fallback={<div className="page-shell loading-card">Loading tools…</div>}><ToolsDirectory /></Suspense>;
}
