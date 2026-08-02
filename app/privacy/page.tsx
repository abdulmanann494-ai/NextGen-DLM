import type { Metadata } from "next";
import { AppIcon } from "../components/AppIcon";
import { absoluteUrl } from "../lib/site";

const AppWindow = () => <AppIcon name="window" />;
const CloudOff = () => <AppIcon name="cloud-minus-bold-duotone" />;
const Cookie = () => <AppIcon name="settings" />;
const Database = () => <AppIcon name="database" />;
const FileCheck2 = () => <AppIcon name="fileCheck" />;
const LockKeyhole = () => <AppIcon name="lock" />;
const ShieldCheck = () => <AppIcon name="shield" />;

export const metadata: Metadata = {
  title: "Privacy", description: "How Nextgen DLM handles files, form data, and local processing.",
  alternates: { canonical: "/privacy" },
  openGraph: { url: absoluteUrl("/privacy"), type: "website" },
};

const sections = [
  { icon: AppWindow, title: "Browser-first file processing", text: "File tools are designed to process content inside your current browser tab whenever the format and browser APIs support it." },
  { icon: CloudOff, title: "No uploaded-file library", text: "We do not provide accounts or a server-side file history. Closing or resetting a tool clears its active in-page state." },
  { icon: Database, title: "Backend requests", text: "Text utilities and validated contact submissions may send the text you enter to the application API. File bytes are not sent by those endpoints." },
  { icon: Cookie, title: "Essential preferences", text: "The site may use browser storage only for device-local preferences. It does not require advertising trackers to operate." },
  { icon: FileCheck2, title: "Downloads", text: "Generated files are created for your download. The browser controls where downloaded results are saved." },
  { icon: LockKeyhole, title: "Your control", text: "You choose what to open, process, copy, or download. Unsupported operations stop with a visible message and preserve the source file." },
];

export default function PrivacyPage() {
  return <div className="policy-page page-shell"><section className="policy-hero"><ShieldCheck /><span className="eyebrow">Privacy policy</span><h1>Your files. Your data. Your control.</h1><p>This page describes the behavior of the current Nextgen DLM application, including the difference between local file tools and small backend text APIs.</p><small>Last updated: July 15, 2026</small></section><section className="policy-grid">{sections.map(({ icon: Icon, title, text }) => <article key={title}><Icon /><div><h2>{title}</h2><p>{text}</p></div></article>)}</section><section className="policy-callout"><ShieldCheck /><div><h2>Plain-language promise</h2><p>We do not pretend an unsupported conversion succeeded. We show what worked, what stayed local, and what still needs a dedicated processing engine.</p></div></section></div>;
}
