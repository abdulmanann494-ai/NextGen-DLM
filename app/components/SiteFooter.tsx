import Link from "next/link";
import { categories } from "../data/tools";
import { AppIcon } from "./AppIcon";
import { BrandLogo } from "./BrandLogo";

const bySlug = new Map(categories.map((category) => [category.slug, category]));

function CategoryLinks({ slugs }: { slugs: string[] }) {
  return slugs.map((slug) => {
    const category = bySlug.get(slug);
    return category ? <Link href={`/tools/${category.slug}`} key={category.slug}>{category.name}</Link> : null;
  });
}

export function SiteFooter() {
  return (
    <footer className="site-footer clean-site-footer">
      <div className="clean-footer-grid">
        <div className="clean-footer-brand">
          <Link className="brand footer-brand brand-logo-link" href="/" aria-label="Nextgen DLM home"><BrandLogo className="footer-brand-logo" /></Link>
          <p>Purpose-built browser tools for files, media, content, code, calculations, and career work.</p>
          <span>Browser-first tools</span>
        </div>
        <div><h3>Files &amp; media</h3><CategoryLinks slugs={["image", "pdf", "video", "audio", "document", "archive"]} /></div>
        <div><h3>Content &amp; build</h3><CategoryLinks slugs={["text", "developer", "calculators", "social"]} /></div>
        <div><h3>Career &amp; company</h3><CategoryLinks slugs={["career"]} /><Link href="/about">About Nextgen DLM</Link><Link href="/blog">Blog</Link><Link href="/contact">Contact</Link><Link href="/faq">FAQ</Link></div>
        <div className="clean-footer-evidence">
          <span><AppIcon name="shield" size={20} /><b>Privacy by default<small>Each tool explains how your input is handled.</small></b></span>
          <span><AppIcon name="userCheck" size={20} /><b>Useful without an account<small>Start any tool without creating a profile.</small></b></span>
          <Link href="/privacy">Read our privacy approach <AppIcon name="arrowRight" size={15} /></Link>
        </div>
      </div>
      <div className="clean-footer-bottom">
        <span>© {new Date().getFullYear()} Nextgen DLM. All rights reserved.</span>
        <nav aria-label="Footer policies"><Link href="/privacy">Privacy</Link><Link href="/faq">Help</Link><Link href="/contact">Contact</Link></nav>
      </div>
    </footer>
  );
}
