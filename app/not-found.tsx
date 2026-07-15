import Link from "next/link";
import { AppIcon } from "./components/AppIcon";

export default function NotFound() {
  return <div className="not-found page-shell"><span><AppIcon name="search" /></span><p className="eyebrow">404</p><h1>This page is not in the tool library.</h1><p>The link may be outdated. Use the complete directory to find the correct tool or return home.</p><div><Link className="primary-cta" href="/all-tools"><AppIcon name="widget" />Browse all tools</Link><Link className="outline-cta" href="/"><AppIcon name="arrowLeft" />Return home</Link></div></div>;
}
