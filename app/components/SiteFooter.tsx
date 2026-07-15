import Link from "next/link";
import { categories } from "../data/tools";
import { AppIcon } from "./AppIcon";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div>
          <Link className="brand footer-brand" href="/"><span className="brand-mark">N</span><span>Nextgen DLM</span></Link>
          <p>Useful browser-first tools with clear workflows and no unnecessary storage.</p>
          <span className="footer-trust"><AppIcon name="lock" size={17} /> Your files stay under your control.</span>
        </div>
        <div>
          <h3>Tools</h3>
          {categories.slice(0, 5).map((category) => <Link href={`/tools/${category.slug}`} key={category.slug}>{category.name}</Link>)}
        </div>
        <div>
          <h3>More tools</h3>
          {categories.slice(5).map((category) => <Link href={`/tools/${category.slug}`} key={category.slug}>{category.name}</Link>)}
        </div>
        <div>
          <h3>Company</h3>
          <Link href="/about">About</Link><Link href="/blog">Blog</Link><Link href="/privacy">Privacy</Link><Link href="/faq">FAQ</Link><Link href="/contact">Contact</Link>
        </div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} Nextgen DLM</span><span>Built with <AppIcon name="heart" size={14} /> for useful, private tools. Icons by <a href="https://iconify.design" target="_blank" rel="noreferrer">Iconify</a>.</span></div>
    </footer>
  );
}
