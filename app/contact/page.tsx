import type { Metadata } from "next";
import { AppIcon } from "../components/AppIcon";
import { ContactForm } from "../components/ContactForm";
import { absoluteUrl } from "../lib/site";

export const metadata: Metadata = {
  title: "Contact", description: "Contact Nextgen DLM about a tool, bug, feature request, or partnership.",
  alternates: { canonical: "/contact" },
  openGraph: { url: absoluteUrl("/contact"), type: "website" },
};

export default function ContactPage() {
  return <div className="contact-page page-shell"><section className="contact-hero"><div><span className="eyebrow">Contact us</span><h1>We’re here to help.<br />Let’s build better tools together.</h1><p>Found a broken workflow, need a new format, or want to partner with us? Send a clear message below.</p><div className="contact-points"><span><AppIcon name="clock-circle-bold-duotone" /><strong>Clear responses</strong><small>Include the tool and browser you used.</small></span><span><AppIcon name="shield" /><strong>Privacy matters</strong><small>Do not send confidential files.</small></span><span><AppIcon name="handshake" /><strong>Open to partnerships</strong><small>Tell us what you want to build.</small></span></div></div><div className="contact-art"><AppIcon name="mail" /><span><AppIcon name="send" /></span><i><AppIcon name="chat-round-dots-bold-duotone" /></i></div></section><section className="contact-card"><div><h2>Send us a message</h2><p>The form validates your message, delivers it to the support inbox, and returns a tracking reference.</p><ContactForm /></div><aside><div className="contact-aside-card green"><AppIcon name="shield" /><h3>100% clear handling</h3><p>Only the contact details you submit are sent through the Hostinger mail endpoint. File-processing tools do not use it.</p></div><div className="contact-aside-card"><AppIcon name="mail" /><h3>Email us</h3><p>support@nextgendlm.site</p></div><div className="contact-aside-card"><AppIcon name="bug" /><h3>Useful bug reports include</h3><ul><li>Tool name</li><li>Input format</li><li>Browser and device</li><li>Exact error message</li></ul></div></aside></section></div>;
}
