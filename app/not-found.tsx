import Link from "next/link";
import { ArrowLeft, Grid2X2, SearchX } from "lucide-react";

export default function NotFound() {
  return <div className="not-found page-shell"><span><SearchX /></span><p className="eyebrow">404</p><h1>This page is not in the tool library.</h1><p>The link may be outdated. Use the complete directory to find the correct tool or return home.</p><div><Link className="primary-cta" href="/all-tools"><Grid2X2 />Browse all tools</Link><Link className="outline-cta" href="/"><ArrowLeft />Return home</Link></div></div>;
}
