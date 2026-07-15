import type { Metadata } from "next";
import { Suspense } from "react";
import { ToolsDirectory } from "../components/ToolsDirectory";

export const metadata: Metadata = {
  title: "All Tools",
  description: "Browse every Nextgen Dlm file, document, media, developer, text, and calculator tool.",
};

export default function AllToolsPage() {
  return <Suspense fallback={<div className="page-shell loading-card">Loading tools…</div>}><ToolsDirectory /></Suspense>;
}
