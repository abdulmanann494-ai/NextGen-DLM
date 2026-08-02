import type { Metadata } from "next";
import Link from "next/link";
import { AppIcon } from "../components/AppIcon";
import { absoluteUrl, jsonLd } from "../lib/site";

export const metadata: Metadata = {
  title: "FAQ", description: "Answers about Nextgen DLM file processing, supported formats, privacy, and downloads.",
  alternates: { canonical: "/faq" },
  openGraph: { url: absoluteUrl("/faq"), type: "website" },
};

const faqs = [
  ["Do my files upload to a server?", "File tools in this build process their bytes in the browser. Text utilities send only the entered text to the application API for validation and transformation."],
  ["Why does an unsupported format show an error?", "The site does not create fake results. If the browser cannot decode, convert, or encrypt a format safely, the tool explains that limitation and preserves the original file."],
  ["Where is the upload button?", "Every file tool begins with the same dashed drop zone and a compact Choose file button. After selection, the action button stays in the bottom action bar rather than floating in the center."],
  ["Can I add more than one file?", "Tools such as Merge PDF, Image to PDF, Photo Collage, GIF Maker, and Merge Word allow multiple file selection."],
  ["What happens after processing?", "The workspace switches to a result state with status details, preview when available, and a clear download or copy action."],
  ["Are every category and navigation link available?", "Yes. The site includes hubs for Image, PDF, Video, Audio, Document, Developer, Text, Calculator, Social, and Archive tools, plus all static pages in the design inventory."],
  ["Do I need an account?", "No. The current application has no sign-up or file history requirement."],
  ["How do I report a broken workflow?", "Use the contact page and include the exact tool, file format, browser, and visible error message."],
];

/* FAQPage markup is what lets these questions appear as expandable answers
   directly in search results. */
const faqGraph = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": `${absoluteUrl("/faq")}#faq`,
  mainEntity: faqs.map(([question, answer]) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
};

export default function FaqPage() {
  return <div className="faq-page page-shell"><script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(faqGraph)} /><section className="faq-hero"><span className="faq-icon"><AppIcon name="question" /></span><span className="eyebrow">Frequently asked questions</span><h1>Clear answers about every tool workflow.</h1><p>Understand uploads, local processing, results, format support, and what the backend does.</p></section><section className="faq-grid">{faqs.map(([question, answer], index) => <details key={question} open={index === 0}><summary><span>{String(index + 1).padStart(2, "0")}</span>{question}<AppIcon name="sparkle" /></summary><p>{answer}</p></details>)}</section><section className="faq-bottom"><div><AppIcon name="fileCheck" /><h2>Still need help?</h2><p>Send the tool name and exact error so the workflow can be reproduced.</p><Link className="primary-cta" href="/contact">Contact support <AppIcon name="arrowRight" /></Link></div><div><AppIcon name="shield" /><h2>Read the privacy details</h2><p>See which content stays local and which small APIs receive text.</p><Link className="outline-cta" href="/privacy">Privacy policy <AppIcon name="arrowRight" /></Link></div></section></div>;
}
