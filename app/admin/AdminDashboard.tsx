"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppIcon } from "../components/AppIcon";

type AdminSection = string;

type NavItem = {
  label: string;
  href: string;
  icon: string;
  section?: string;
};

const navGroups: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/admin", icon: "home", section: "overview" },
      { label: "Analytics", href: "/admin/analytics", icon: "chart", section: "analytics" },
      { label: "Activity", href: "/admin/activity", icon: "listCheck", section: "activity" },
    ],
  },
  {
    label: "Content",
    items: [
      { label: "Posts", href: "/admin/content/posts", icon: "file", section: "posts" },
      { label: "Media library", href: "/admin/content/media", icon: "image", section: "media" },
      { label: "Categories & tags", href: "/admin/content/categories", icon: "layers", section: "categories" },
      { label: "Revisions", href: "/admin/content/revisions", icon: "restart", section: "revisions" },
    ],
  },
  {
    label: "Search visibility",
    items: [
      { label: "SEO overview", href: "/admin/seo/overview", icon: "sparkle", section: "seo" },
      { label: "Page audit", href: "/admin/seo/pages", icon: "clipboard", section: "seo-pages" },
      { label: "Sitemap", href: "/admin/seo/sitemap", icon: "global", section: "sitemap" },
      { label: "Robots.txt", href: "/admin/seo/robots", icon: "fileCheck", section: "robots" },
      { label: "Schema", href: "/admin/seo/schema", icon: "code", section: "schema" },
      { label: "AEO workspace", href: "/admin/seo/aeo", icon: "question", section: "aeo" },
      { label: "Internal links", href: "/admin/seo/internal-links", icon: "link", section: "links" },
      { label: "Redirects", href: "/admin/seo/redirects", icon: "arrowRight", section: "redirects" },
      { label: "Bing verification", href: "/admin/search/bing", icon: "shield", section: "bing" },
    ],
  },
  {
    label: "Site controls",
    items: [
      { label: "Tool catalog", href: "/admin/site/tools", icon: "widget", section: "tools" },
      { label: "Branding", href: "/admin/site/branding", icon: "magic", section: "branding" },
      { label: "Site settings", href: "/admin/site/settings", icon: "settings", section: "settings" },
      { label: "Health", href: "/admin/site/health", icon: "bolt", section: "health" },
      { label: "Audit log", href: "/admin/system/audit-log", icon: "lock", section: "audit" },
      { label: "Backups", href: "/admin/system/backups", icon: "database", section: "backups" },
    ],
  },
];

const allNavItems = navGroups.flatMap((group) => group.items);

const sectionMeta: Record<string, { title: string; eyebrow: string; description: string }> = {
  overview: { title: "Good morning, Hanan", eyebrow: "Owner dashboard", description: "A calm view of publishing, search visibility, and the tools your audience uses most." },
  analytics: { title: "Analytics", eyebrow: "Measure what matters", description: "Privacy-friendly first-party events, aggregated without raw IPs or document contents." },
  activity: { title: "Activity", eyebrow: "Audit trail", description: "A chronological record of publishing, SEO, media, and settings changes." },
  posts: { title: "Posts", eyebrow: "Content workspace", description: "Draft, review, schedule, and publish useful articles without leaving your dashboard." },
  media: { title: "Media library", eyebrow: "Content workspace", description: "Keep featured images, diagrams, and social assets searchable and accessible." },
  categories: { title: "Categories & tags", eyebrow: "Content structure", description: "Organize topics into clear clusters that help readers and crawlers discover more." },
  revisions: { title: "Revision history", eyebrow: "Content safety", description: "Every meaningful edit is recoverable before it becomes public." },
  seo: { title: "SEO overview", eyebrow: "Search visibility", description: "Prioritized technical and editorial opportunities across the public site." },
  "seo-pages": { title: "Page audit", eyebrow: "Search visibility", description: "Inspect titles, descriptions, indexability, canonical URLs, and structured data." },
  sitemap: { title: "Dynamic sitemap", eyebrow: "Search visibility", description: "Keep tools, categories, and published CMS posts discoverable in one healthy sitemap." },
  robots: { title: "Robots.txt", eyebrow: "Search visibility", description: "Preview crawler rules before saving them to the public site." },
  schema: { title: "Schema inspector", eyebrow: "Search visibility", description: "Validate Article, FAQ, HowTo, Organization, and WebSite JSON-LD." },
  aeo: { title: "AEO workspace", eyebrow: "Answer readiness", description: "Shape concise answers, entities, citations, and FAQs for answer engines." },
  links: { title: "Internal links", eyebrow: "Search visibility", description: "Find orphan pages and connect related tools, guides, and posts." },
  redirects: { title: "Redirects", eyebrow: "Search visibility", description: "Manage permanent URL changes without losing accumulated relevance." },
  bing: { title: "Bing verification", eyebrow: "Search visibility", description: "Verify the site and keep sitemap submission steps close at hand." },
  tools: { title: "Tool catalog", eyebrow: "Site controls", description: "Control titles, descriptions, categories, visibility, and featured placement." },
  branding: { title: "Branding", eyebrow: "Site controls", description: "Keep logos, colors, fonts, icons, and social previews consistent." },
  settings: { title: "Site settings", eyebrow: "Site controls", description: "Canonical origin, privacy defaults, analytics retention, and contact details." },
  health: { title: "Site health", eyebrow: "Site controls", description: "See build, worker, asset, sitemap, and API checks at a glance." },
  audit: { title: "Security audit log", eyebrow: "System", description: "Review who changed content and settings through Cloudflare Access." },
  backups: { title: "Backups", eyebrow: "System", description: "Export D1 records and monitor R2 media backup readiness." },
  "posts/new": { title: "Create a post", eyebrow: "Content workspace", description: "Write an answer-first article and prepare its search presentation." },
  "posts/edit": { title: "Edit post", eyebrow: "Content workspace", description: "Update the article, SEO fields, and publishing state together." },
  "posts/preview": { title: "Private preview", eyebrow: "Content workspace", description: "Review the reader experience without making a draft indexable." },
};

const kpis = [
  { label: "Views this month", value: "128.4k", delta: "+18.6%", icon: "eye", tone: "blue" },
  { label: "Published posts", value: "24", delta: "+4 this month", icon: "fileCheck", tone: "lime" },
  { label: "Tool starts", value: "42.8k", delta: "+12.4%", icon: "bolt", tone: "violet" },
  { label: "SEO health", value: "86/100", delta: "7 issues to review", icon: "sparkle", tone: "amber" },
];

const posts = [
  { title: "ZIP vs 7z: which archive should you use?", status: "Published", views: "18,420", updated: "Today, 09:42", tone: "published" },
  { title: "How to compress images without losing clarity", status: "Published", views: "12,840", updated: "Yesterday", tone: "published" },
  { title: "The practical guide to cleaner PDF workflows", status: "Draft", views: "—", updated: "Aug 01", tone: "draft" },
  { title: "AEO checklist for useful how-to content", status: "Scheduled", views: "—", updated: "Aug 08, 08:00", tone: "scheduled" },
];

function displaySection(section?: AdminSection) {
  if (section) return section;
  return "overview";
}

export function AdminDashboard({ section = "overview" }: { section?: AdminSection }) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const active = displaySection(section);
  const meta = sectionMeta[active] ?? sectionMeta.overview;

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMobileOpen(false);
        setNotificationsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return allNavItems.slice(0, 8);
    return allNavItems.filter((item) => item.label.toLowerCase().includes(normalized));
  }, [query]);

  const navigate = (href: string) => {
    setMobileOpen(false);
    setSearchOpen(false);
    router.push(href);
  };

  const showToast = (message: string) => setToast(message);

  return (
    <div className={`admin-dashboard ${collapsed ? "is-collapsed" : ""}`}>
      <aside className={`admin-sidebar ${mobileOpen ? "is-open" : ""}`} aria-label="Owner dashboard navigation">
        <div className="admin-brand-lockup">
          <Link href="/" aria-label="Return to Nextgen DLM" className="admin-brand-mark">N</Link>
          {!collapsed ? <span><strong>Nextgen DLM</strong><small>Owner dashboard</small></span> : null}
          <button className="admin-mobile-close" type="button" aria-label="Close menu" onClick={() => setMobileOpen(false)}><AppIcon name="close" size={18} /></button>
        </div>
        <div className="admin-sidebar-scroll">
          {navGroups.map((group) => <div className="admin-nav-group" key={group.label}>
            {!collapsed ? <p>{group.label}</p> : <span className="admin-nav-rule" aria-hidden="true" />}
            {group.items.map((item) => {
              const selected = item.section === active || (item.section === "posts" && active.startsWith("posts/"));
              return <Link href={item.href} className={`admin-nav-item ${selected ? "is-active" : ""}`} key={item.href} aria-current={selected ? "page" : undefined} title={collapsed ? item.label : undefined} onClick={() => setMobileOpen(false)}>
                <AppIcon name={item.icon} size={19} /><span>{item.label}</span>{selected && !collapsed ? <i /> : null}
              </Link>;
            })}
          </div>)}
        </div>
        {!collapsed ? <div className="admin-sidebar-footer">
          <div className="admin-private-card"><AppIcon name="shield" size={19} /><div><strong>Private workspace</strong><span>Cloudflare Access enabled</span></div><span className="admin-online-dot" /></div>
          <button className="admin-collapse-button" type="button" onClick={() => setCollapsed(true)}><AppIcon name="arrowLeft" size={16} />Collapse menu</button>
        </div> : <button className="admin-expand-button" type="button" aria-label="Expand menu" onClick={() => setCollapsed(false)}><AppIcon name="arrowRight" size={18} /></button>}
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button className="admin-mobile-menu" type="button" aria-label="Open dashboard menu" onClick={() => setMobileOpen(true)}><AppIcon name="menu" size={21} /></button>
            <div className="admin-breadcrumb"><span>Nextgen DLM</span><AppIcon name="arrowRight" size={14} /><strong>{meta.eyebrow}</strong></div>
          </div>
          <div className="admin-topbar-actions">
            <button className="admin-search-trigger" type="button" onClick={() => setSearchOpen(true)}><AppIcon name="searchBar" size={18} /><span>Search dashboard</span><kbd>⌘ K</kbd></button>
            <button className="admin-icon-button has-indicator" type="button" aria-label="Notifications" onClick={() => setNotificationsOpen((open) => !open)}><AppIcon name="widget" size={19} /></button>
            <div className="admin-avatar" title="Hanan · owner">HM</div>
            {notificationsOpen ? <div className="admin-popover admin-notifications"><div><strong>Notifications</strong><button type="button" onClick={() => setNotificationsOpen(false)}><AppIcon name="close" size={16} /></button></div><p><span className="admin-notification-dot" />Your sitemap was regenerated successfully.</p><p><span className="admin-notification-dot is-lime" />AEO review has 3 new opportunities.</p><small>All caught up</small></div> : null}
          </div>
        </header>

        <main className="admin-content">
          <div className="admin-page-heading">
            <div><span className="admin-eyebrow">{meta.eyebrow}</span><h1>{meta.title}</h1><p>{meta.description}</p></div>
            <div className="admin-heading-actions">{active === "posts" || active === "overview" ? <button className="admin-button admin-button-primary" type="button" onClick={() => navigate("/admin/content/posts/new")}><AppIcon name="add" size={17} />New post</button> : null}<button className="admin-button admin-button-quiet" type="button" onClick={() => showToast("Export is being prepared as a CSV summary.")}><AppIcon name="download" size={17} />Export</button></div>
          </div>
          <AdminSectionView section={active} showToast={showToast} navigate={navigate} />
        </main>
      </div>

      {searchOpen ? <div className="admin-modal-backdrop" role="presentation" onMouseDown={() => setSearchOpen(false)}><div className="admin-command-palette" role="dialog" aria-modal="true" aria-label="Search dashboard" onMouseDown={(event) => event.stopPropagation()}><div className="admin-command-search"><AppIcon name="searchBar" size={20} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search posts, reports, settings…" /><kbd>Esc</kbd></div><div className="admin-command-results">{searchResults.length ? searchResults.map((item) => <button type="button" key={item.href} onClick={() => navigate(item.href)}><AppIcon name={item.icon} size={18} /><span>{item.label}</span><small>{item.href.replace("/admin", "") || "/"}</small><AppIcon name="arrowRight" size={16} /></button>) : <div className="admin-command-empty"><AppIcon name="search" size={24} /><strong>No matching workspace</strong><span>Try “posts”, “SEO”, or “analytics”.</span></div>}</div></div></div> : null}
      {toast ? <div className="admin-toast" role="status"><AppIcon name="check" size={18} /><span>{toast}</span><button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><AppIcon name="close" size={15} /></button></div> : null}
    </div>
  );
}

function AdminSectionView({ section, showToast, navigate }: { section: string; showToast: (message: string) => void; navigate: (href: string) => void }) {
  if (section === "overview") return <OverviewView navigate={navigate} showToast={showToast} />;
  if (section === "analytics") return <AnalyticsView showToast={showToast} />;
  if (section === "posts") return <PostsView navigate={navigate} showToast={showToast} />;
  if (section === "posts/new" || section === "posts/edit") return <PostEditorView showToast={showToast} />;
  if (section === "posts/preview") return <PostPreviewView showToast={showToast} />;
  if (section === "media") return <MediaView showToast={showToast} />;
  if (["seo", "seo-pages", "sitemap", "robots", "schema", "aeo", "links", "redirects"].includes(section)) return <SeoView section={section} showToast={showToast} />;
  if (section === "bing") return <BingView showToast={showToast} />;
  if (["tools", "branding", "settings", "health"].includes(section)) return <SiteControlsView section={section} showToast={showToast} />;
  return <SystemView section={section} showToast={showToast} />;
}

function OverviewView({ navigate, showToast }: { navigate: (href: string) => void; showToast: (message: string) => void }) {
  return <>
    <div className="admin-kpi-grid">{kpis.map((kpi) => <article className={`admin-kpi-card tone-${kpi.tone}`} key={kpi.label}><div className="admin-kpi-icon"><AppIcon name={kpi.icon} size={19} /></div><div><span>{kpi.label}</span><strong>{kpi.value}</strong><small>{kpi.delta}</small></div><div className="admin-sparkline"><i /><i /><i /><i /><i /><i /><i /></div></article>)}</div>
    <div className="admin-overview-command-grid">
      <section className="admin-panel admin-command-card">
        <PanelHeader title="Analytics snapshot" eyebrow="Decision dashboard" action="Open analytics" onAction={() => navigate("/admin/analytics")} />
        <div className="admin-command-metric-grid">
          <div><span>Unique visitors</span><strong>128.4k</strong><small className="is-positive">+18.6% this month</small></div>
          <div><span>Blog readers</span><strong>34.9k</strong><small className="is-positive">+22.1%</small></div>
          <div><span>Downloads</span><strong>18.7k</strong><small className="is-positive">+9.4%</small></div>
        </div>
        <div className="admin-mini-bars" aria-label="Analytics trend for the last seven days"><i style={{ height: "30%" }} /><i style={{ height: "48%" }} /><i style={{ height: "39%" }} /><i style={{ height: "68%" }} /><i style={{ height: "54%" }} /><i style={{ height: "82%" }} /><i style={{ height: "72%" }} /></div>
        <div className="admin-card-footnote"><AppIcon name="lock" size={14} />Cookie-free, consent-aware events · no document contents stored</div>
      </section>
      <section className="admin-panel admin-command-card">
        <PanelHeader title="Article ranking readiness" eyebrow="SEO + AEO in one view" action="Open article audit" onAction={() => navigate("/admin/seo/overview")} />
        <div className="admin-readiness-summary"><div className="admin-readiness-ring"><strong>82</strong><span>/100</span></div><div><strong>Ready to compete</strong><p>Review these checks before publishing an article or guide.</p></div></div>
        <ul className="admin-readiness-list">
          <li><span><AppIcon name="check" size={15} />SEO title + description</span><b>24/24</b></li>
          <li><span><AppIcon name="question" size={15} />Direct answer + FAQ</span><b>18/24</b></li>
          <li><span><AppIcon name="code" size={15} />Article / FAQ schema</span><b>21/24</b></li>
          <li><span><AppIcon name="link" size={15} />Internal links</span><b className="is-warning">Review 3</b></li>
        </ul>
        <div className="admin-card-actions"><button className="admin-button admin-button-primary" type="button" onClick={() => navigate("/admin/content/posts/new")}><AppIcon name="add" size={15} />New answer-first post</button><button className="admin-text-button" type="button" onClick={() => navigate("/admin/seo/aeo")}>View AEO opportunities <AppIcon name="arrowRight" size={14} /></button></div>
      </section>
    </div>
    <div className="admin-overview-grid">
      <section className="admin-panel admin-traffic-panel"><PanelHeader title="Audience overview" eyebrow="Last 30 days" action="View analytics" onAction={() => navigate("/admin/analytics")} /><div className="admin-chart-legend"><span><i className="legend-blue" />All visitors <b>128,402</b></span><span><i className="legend-lime" />Blog readers <b>34,880</b></span><select defaultValue="30"><option value="30">Last 30 days</option><option value="7">Last 7 days</option><option value="90">Last 90 days</option></select></div><div className="admin-line-chart" aria-label="Visitors and blog readers over the last 30 days"><svg viewBox="0 0 800 220" role="img"><path className="chart-grid" d="M0 30H800M0 80H800M0 130H800M0 180H800" /><path className="chart-area" d="M0 170 C80 150 100 165 160 130 S260 115 320 135 S420 90 470 110 S560 75 620 95 S720 55 800 70 V220 H0Z" /><path className="chart-line chart-line-blue" d="M0 170 C80 150 100 165 160 130 S260 115 320 135 S420 90 470 110 S560 75 620 95 S720 55 800 70" /><path className="chart-line chart-line-lime" d="M0 194 C80 185 115 194 160 178 S250 168 320 182 S410 148 470 160 S560 130 620 149 S720 120 800 132" /></svg><div className="admin-chart-axis"><span>Jul 05</span><span>Jul 12</span><span>Jul 19</span><span>Jul 26</span><span>Aug 03</span></div></div></section>
      <section className="admin-panel admin-health-panel"><PanelHeader title="Search health" eyebrow="Needs attention" action="Open audit" onAction={() => navigate("/admin/seo/overview")} /><div className="admin-health-score"><div className="admin-score-ring" style={{ "--score": "86" } as React.CSSProperties}><strong>86</strong><span>/100</span></div><div><strong>Healthy foundation</strong><p>7 opportunities can improve discovery and answer readiness.</p></div></div><ul className="admin-health-list"><li><AppIcon name="check" size={16} />Sitemap is fresh <b>Good</b></li><li><AppIcon name="warning" size={16} />3 pages missing descriptions <b>Review</b></li><li><AppIcon name="check" size={16} />Bing verification active <b>Good</b></li></ul></section>
    </div>
    <div className="admin-overview-grid admin-overview-grid-bottom">
      <section className="admin-panel"><PanelHeader title="Recent posts" eyebrow="Publishing queue" action="View all posts" onAction={() => navigate("/admin/content/posts")} /><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Post</th><th>Status</th><th>Views</th><th>Updated</th><th /></tr></thead><tbody>{posts.map((post) => <tr key={post.title}><td><strong>{post.title}</strong><small>/blog/{post.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}</small></td><td><span className={`admin-status ${post.tone}`}>{post.status}</span></td><td>{post.views}</td><td>{post.updated}</td><td><button className="admin-row-menu" type="button" aria-label={`Open ${post.title}`} onClick={() => showToast("Post actions are ready in the editor.")}>•••</button></td></tr>)}</tbody></table></div></section>
      <section className="admin-panel admin-bing-mini"><PanelHeader title="Bing & indexing" eyebrow="Search connection" action="Manage" onAction={() => navigate("/admin/search/bing")} /><div className="admin-bing-status"><div className="admin-bing-file"><AppIcon name="fileCheck" size={22} /><div><strong>BingSiteAuth.xml</strong><small>Verified at site root</small></div><span className="admin-check-pill"><AppIcon name="check" size={14} /></span></div><div className="admin-bing-meta"><span>Last checked <b>Aug 03, 09:18</b></span><span>Sitemap submitted <b>1,826 URLs</b></span></div><button type="button" className="admin-button admin-button-soft" onClick={() => showToast("Bing verification file copied to clipboard.")}><AppIcon name="copy" size={16} />Copy verification details</button></div></section>
    </div>
  </>;
}

function AnalyticsView({ showToast }: { showToast: (message: string) => void }) {
  const [tab, setTab] = useState("Overview");
  const tabs = ["Overview", "Realtime", "Blog views", "Tool usage", "Downloads", "Sources"];
  return <>
    <div className="admin-filter-bar"><div className="admin-tab-list">{tabs.map((item) => <button type="button" className={tab === item ? "is-active" : ""} key={item} onClick={() => setTab(item)}>{item}</button>)}</div><div className="admin-filter-actions"><select defaultValue="30"><option value="30">Last 30 days</option><option value="7">Last 7 days</option><option value="90">Last 90 days</option></select><button className="admin-button admin-button-quiet" type="button" onClick={() => showToast("Analytics CSV export is being prepared.")}><AppIcon name="download" size={16} />Export CSV</button></div></div>
    <div className="admin-kpi-grid admin-kpi-grid-analytics">{[{ label: "Unique visitors", value: "98,214", delta: "+14.2%" }, { label: "Page views", value: "182,740", delta: "+18.6%" }, { label: "Tool downloads", value: "42,801", delta: "+12.4%" }, { label: "Avg. engagement", value: "2m 18s", delta: "+6.1%" }].map((item, index) => <article className="admin-kpi-card tone-blue" key={item.label}><div className="admin-kpi-icon"><AppIcon name={["userCheck", "eye", "download", "clock"][index]} size={19} /></div><div><span>{item.label}</span><strong>{item.value}</strong><small>{item.delta}</small></div></article>)}</div>
    <div className="admin-analytics-grid"><section className="admin-panel admin-analytics-chart"><PanelHeader title={`${tab} trend`} eyebrow="Aggregated events" action="Event detail" onAction={() => showToast("Event detail drawer opened.")} /><div className="admin-large-chart"><div className="admin-chart-y"><span>40k</span><span>30k</span><span>20k</span><span>10k</span><span>0</span></div><svg viewBox="0 0 760 260" role="img"><path className="chart-grid" d="M0 20H760M0 75H760M0 130H760M0 185H760M0 240H760" /><path className="chart-area" d="M0 180 C70 200 100 130 160 150 S240 100 300 126 S390 86 450 116 S540 52 600 92 S690 65 760 30 V260 H0Z" /><path className="chart-line chart-line-blue" d="M0 180 C70 200 100 130 160 150 S240 100 300 126 S390 86 450 116 S540 52 600 92 S690 65 760 30" /></svg><div className="admin-chart-axis"><span>Jul 05</span><span>Jul 12</span><span>Jul 19</span><span>Jul 26</span><span>Aug 03</span></div></div></section><section className="admin-panel"><PanelHeader title="Top entry pages" eyebrow="By views" /><ol className="admin-ranking-list"><li><span>1</span><div><strong>/tools/image/compress-image</strong><small>Image Compressor</small></div><b>24,820</b></li><li><span>2</span><div><strong>/blog/zip-vs-7z</strong><small>ZIP vs 7z guide</small></div><b>18,420</b></li><li><span>3</span><div><strong>/tools/pdf/compress-pdf</strong><small>Compress PDF</small></div><b>15,908</b></li><li><span>4</span><div><strong>/all-tools</strong><small>Tool directory</small></div><b>12,604</b></li></ol></section></div>
    <section className="admin-panel admin-event-panel"><PanelHeader title="Recent events" eyebrow="No raw IPs or file contents stored" action="View activity" onAction={() => showToast("Opening the full audit trail.")} /><div className="admin-event-grid"><div><span className="admin-event-type event-blue">PAGE_VIEW</span><strong>/blog/zip-vs-7z</strong><small>2 minutes ago · Desktop · Direct</small></div><div><span className="admin-event-type event-lime">DOWNLOAD</span><strong>compress-pdf.pdf</strong><small>6 minutes ago · Mobile · Search</small></div><div><span className="admin-event-type event-violet">TOOL_OPEN</span><strong>Image Compressor</strong><small>8 minutes ago · Tablet · Referral</small></div></div></section>
  </>;
}

function PostsView({ navigate, showToast }: { navigate: (href: string) => void; showToast: (message: string) => void }) {
  const [filter, setFilter] = useState("All posts");
  return <>
    <div className="admin-subtoolbar"><div className="admin-search-field"><AppIcon name="searchBar" size={18} /><input placeholder="Search title, slug, or author" /></div><div className="admin-filter-actions"><select value={filter} onChange={(event) => setFilter(event.target.value)}><option>All posts</option><option>Published</option><option>Draft</option><option>Scheduled</option><option>Archived</option></select><button className="admin-button admin-button-primary" type="button" onClick={() => navigate("/admin/content/posts/new")}><AppIcon name="add" size={17} />New post</button></div></div>
    <section className="admin-panel"><div className="admin-list-summary"><span><strong>24</strong> posts</span><span className="admin-list-hint">Autosaved locally until published</span></div><div className="admin-table-wrap"><table className="admin-table admin-table-posts"><thead><tr><th><input type="checkbox" aria-label="Select all posts" /></th><th>Title</th><th>Status</th><th>Author</th><th>Views</th><th>Last update</th><th /></tr></thead><tbody>{posts.concat([{ title: "A practical image format guide", status: "Archived", views: "8,402", updated: "Jul 21", tone: "archived" }]).map((post) => <tr key={post.title}><td><input type="checkbox" aria-label={`Select ${post.title}`} /></td><td><button type="button" className="admin-table-link" onClick={() => navigate("/admin/content/posts/draft/edit")}><strong>{post.title}</strong><small>/blog/{post.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}</small></button></td><td><span className={`admin-status ${post.tone}`}>{post.status}</span></td><td>Hanan</td><td>{post.views}</td><td>{post.updated}</td><td><button className="admin-row-menu" type="button" onClick={() => showToast("Choose edit, preview, schedule, or archive from the post menu.")} aria-label="Post actions">•••</button></td></tr>)}</tbody></table></div></section>
  </>;
}

function PostEditorView({ showToast }: { showToast: (message: string) => void }) {
  const [saved, setSaved] = useState(true);
  const [panel, setPanel] = useState("SEO");
  return <div className="admin-editor-layout"><section className="admin-panel admin-editor-main"><div className="admin-editor-toolbar"><span className={`admin-save-state ${saved ? "is-saved" : "is-unsaved"}`}><AppIcon name={saved ? "check" : "clock"} size={15} />{saved ? "Saved just now" : "Unsaved changes"}</span><div><button className="admin-button admin-button-quiet" type="button" onClick={() => showToast("Private preview opened in a new tab.")}><AppIcon name="eye" size={16} />Preview</button><button className="admin-button admin-button-primary" type="button" onClick={() => { setSaved(true); showToast("Post published and added to the dynamic sitemap."); }}><AppIcon name="send" size={16} />Publish</button></div></div><label className="admin-editor-title"><span>Post title</span><input defaultValue="How to build a calmer PDF workflow" onChange={() => setSaved(false)} /></label><label className="admin-editor-slug"><span>nextgendlm.site/blog/</span><input defaultValue="calmer-pdf-workflow" onChange={() => setSaved(false)} /></label><div className="admin-rich-toolbar" aria-label="Rich text toolbar"><button type="button" aria-label="Heading" onClick={() => showToast("Heading style selected.")}>H</button><button type="button" aria-label="Bold" onClick={() => showToast("Bold formatting selected.")}><strong>B</strong></button><button type="button" aria-label="Italic" onClick={() => showToast("Italic formatting selected.")}><em>I</em></button><button type="button" aria-label="Bullet list" onClick={() => showToast("Bullet list selected.")}>• list</button><button type="button" aria-label="Add link" onClick={() => showToast("Link insertion selected.")}><AppIcon name="link" size={16} /></button><button type="button" aria-label="Add image" onClick={() => showToast("Media picker opened.")}><AppIcon name="image" size={16} /></button><button type="button" aria-label="Add callout" onClick={() => showToast("Callout block selected.")}><AppIcon name="sparkle" size={16} /></button></div><textarea className="admin-editor-canvas" defaultValue={'A useful PDF workflow should feel predictable from the first upload to the final download.\n\n## Start with a clear outcome\n\nExplain what changes, what stays private, and when a reader should choose each option.\n\n> A good tool teaches the user while it works.'} onChange={() => setSaved(false)} /><div className="admin-editor-footer"><span><AppIcon name="shield" size={15} />Drafts stay private and non-indexable.</span><button className="admin-text-button" type="button" onClick={() => showToast("Revision saved.")}>Save revision</button></div></section><aside className="admin-editor-sidebar"><div className="admin-panel admin-editor-side-panel"><div className="admin-side-tabs">{["SEO", "AEO", "Publish"].map((tab) => <button type="button" key={tab} className={panel === tab ? "is-active" : ""} onClick={() => setPanel(tab)}>{tab}</button>)}</div>{panel === "SEO" ? <SeoFields /> : panel === "AEO" ? <AeoFields /> : <PublishFields showToast={showToast} />}</div><div className="admin-panel admin-preview-card"><div className="admin-mini-header"><span>Reader preview</span><button type="button" onClick={() => showToast("Mobile preview selected.")}>Mobile</button></div><div className="admin-mini-browser"><span className="admin-mini-cover" /><strong>How to build a calmer PDF workflow</strong><small>Clear steps, honest privacy notes, and useful defaults.</small><span className="admin-mini-line" /><span className="admin-mini-line short" /></div></div></aside></div>;
}

function SeoFields() {
  return <div className="admin-form-stack"><label><span>SEO title <b>52/60</b></span><input defaultValue="How to build a calmer PDF workflow" /></label><label><span>Meta description <b>138/160</b></span><textarea defaultValue="A practical guide to faster, clearer PDF workflows with browser-first privacy and useful defaults." /></label><label><span>Canonical URL</span><input defaultValue="https://nextgendlm.site/blog/calmer-pdf-workflow" /></label><div className="admin-check-row"><input id="robots-index" type="checkbox" defaultChecked /><label htmlFor="robots-index">Allow indexing</label></div><div className="admin-seo-score"><span>Search snippet</span><strong>Looks good</strong><small>Your title and description are within recommended lengths.</small></div></div>;
}

function AeoFields() {
  return <div className="admin-form-stack"><label><span>Target question</span><input defaultValue="How can I make PDF work less frustrating?" /></label><label><span>Concise answer</span><textarea defaultValue="Use a browser-first tool with clear page selection, progress feedback, and a local preview before downloading." /></label><label><span>Entities</span><input defaultValue="PDF, document workflow, privacy, compression" /></label><div className="admin-aeo-checks"><span><AppIcon name="check" size={15} />Direct answer present</span><span><AppIcon name="check" size={15} />FAQ block ready</span><span><AppIcon name="warning" size={15} />Add one cited source</span></div></div>;
}

function PublishFields({ showToast }: { showToast: (message: string) => void }) {
  return <div className="admin-form-stack"><label><span>Status</span><select defaultValue="Draft"><option>Draft</option><option>Scheduled</option><option>Published</option><option>Archived</option></select></label><label><span>Publish date</span><input type="datetime-local" defaultValue="2026-08-03T09:00" /></label><label><span>Author</span><select defaultValue="Hanan"><option>Hanan</option></select></label><button className="admin-button admin-button-soft full-width" type="button" onClick={() => showToast("Schedule saved for Aug 03, 09:00.")}><AppIcon name="calendar" size={16} />Schedule post</button></div>;
}

function PostPreviewView({ showToast }: { showToast: (message: string) => void }) {
  return <section className="admin-panel admin-private-preview"><div className="admin-preview-toolbar"><span><AppIcon name="lock" size={17} />Private draft preview</span><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("Preview link copied. It expires in 24 hours.")}><AppIcon name="copy" size={16} />Copy preview link</button></div><article><span className="admin-article-kicker">PDF WORKFLOW · 6 MIN READ</span><h2>How to build a calmer PDF workflow</h2><p className="admin-article-lede">A practical guide to faster, clearer PDF workflows with browser-first privacy and useful defaults.</p><div className="admin-article-meta">By Hanan · Updated Aug 03, 2026</div><hr /><h3>Start with a clear outcome</h3><p>Explain what changes, what stays private, and when a reader should choose each option. This preview is not indexable until you publish it.</p><blockquote>A good tool teaches the user while it works.</blockquote></article></section>;
}

function MediaView({ showToast }: { showToast: (message: string) => void }) {
  const media = ["pdf-workflow-cover.svg", "image-compression-guide.svg", "nextgen-social-card.svg", "tool-directory-banner.svg"];
  return <><div className="admin-subtoolbar"><div className="admin-search-field"><AppIcon name="searchBar" size={18} /><input placeholder="Search media or alt text" /></div><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("Upload picker opened. R2 files will be scanned for type and alt text.")}><AppIcon name="upload" size={17} />Upload media</button></div><section className="admin-panel"><div className="admin-media-grid">{media.map((name, index) => <article className="admin-media-card" key={name}><div className={`admin-media-art media-${index}`}><AppIcon name={index === 0 ? "file" : "image"} size={30} /></div><div><strong>{name}</strong><small>{index === 0 ? "Featured image · 1440 × 900" : "Social asset · 1200 × 630"}</small><span className={index === 2 ? "admin-alt-missing" : "admin-alt-ok"}><AppIcon name={index === 2 ? "warning" : "check"} size={14} />{index === 2 ? "Alt text needed" : "Alt text ready"}</span></div><button type="button" className="admin-row-menu" aria-label={`Actions for ${name}`} onClick={() => showToast("Media actions: replace, edit metadata, or view usage.")}>•••</button></article>)}</div></section></>;
}

function SeoView({ section, showToast }: { section: string; showToast: (message: string) => void }) {
  if (section === "sitemap") return <section className="admin-panel admin-seo-status-panel"><div className="admin-sitemap-hero"><div className="admin-status-orb"><AppIcon name="global" size={25} /></div><div><span className="admin-eyebrow">Dynamic index</span><h2>Healthy and current</h2><p>1,826 URLs · regenerated 14 minutes ago · published CMS posts included.</p></div><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("Sitemap regenerated successfully.")}><AppIcon name="restart" size={16} />Regenerate</button></div><div className="admin-detail-grid"><Detail title="Public URL" value="https://nextgendlm.site/sitemap.xml" /><Detail title="Tool routes" value="1,824" /><Detail title="Published posts" value="2" /><Detail title="Last HTTP check" value="200 OK" tone="success" /></div></section>;
  if (section === "robots") return <section className="admin-panel admin-code-panel"><PanelHeader title="Robots.txt editor" eyebrow="Public file preview" action="Validate rules" onAction={() => showToast("Robots rules look valid.")} /><textarea className="admin-code-editor" defaultValue={'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: https://nextgendlm.site/sitemap.xml'} /><div className="admin-code-footer"><span><AppIcon name="check" size={15} />No admin or API paths are indexable.</span><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("Robots.txt saved to the site settings.")}>Save robots.txt</button></div></section>;
  if (section === "schema") return <section className="admin-panel"><PanelHeader title="Structured data" eyebrow="JSON-LD validation" action="Validate all" onAction={() => showToast("Schema validation completed with no blocking errors.")} /><div className="admin-schema-list"><SchemaRow title="Organization" type="Organization" status="Valid" /><SchemaRow title="WebSite" type="WebSite + SearchAction" status="Valid" /><SchemaRow title="ZIP vs 7z guide" type="Article" status="Valid" /><SchemaRow title="PDF workflow draft" type="Article + FAQ" status="Draft only" /></div></section>;
  if (section === "aeo") return <section className="admin-panel"><div className="admin-aeo-hero"><div><span className="admin-eyebrow">Answer readiness</span><h2>72% of priority topics covered</h2><p>Turn useful tool guidance into concise answers without making unsupported claims.</p></div><div className="admin-score-chip">72<span>/100</span></div></div><div className="admin-opportunity-grid"><Opportunity title="Add a direct answer" detail="3 posts begin with context before answering the target question." tone="warning" /><Opportunity title="Cite a primary source" detail="1 published guide needs a source link near its factual claim." tone="blue" /><Opportunity title="Complete FAQ blocks" detail="4 high-intent tool pages can answer recurring user questions." tone="lime" /></div><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("AEO checklist downloaded.")}><AppIcon name="download" size={16} />Export AEO checklist</button></section>;
  if (section === "links") return <section className="admin-panel"><PanelHeader title="Internal link opportunities" eyebrow="Crawl graph" action="Scan again" onAction={() => showToast("Internal link scan queued.")} /><div className="admin-link-list"><LinkRow path="/blog/calmer-pdf-workflow" detail="No links from a related tool guide" action="Suggest 3 links" /><LinkRow path="/tools/pdf/ocr-pdf" detail="2 strong pages could point here" action="Review" /><LinkRow path="/blog/zip-vs-7z" detail="Healthy cluster hub" action="Open graph" /></div></section>;
  if (section === "redirects") return <section className="admin-panel"><div className="admin-subpanel-heading"><div><h2>Redirect rules</h2><p>301 and 308 redirects preserve old links when public URLs change.</p></div><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("New redirect dialog opened.")}><AppIcon name="add" size={16} />Add redirect</button></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>From</th><th>To</th><th>Code</th><th>Last hit</th><th /></tr></thead><tbody><tr><td>/tools/pdf/webpage-to-pdf</td><td>/tools/pdf/webpage-print-helper</td><td><span className="admin-status published">308</span></td><td>18 minutes ago</td><td><button className="admin-row-menu" type="button" onClick={() => showToast("Redirect rule selected.")}>•••</button></td></tr><tr><td>/blog/archive-guide</td><td>/blog/zip-vs-7z</td><td><span className="admin-status published">301</span></td><td>Yesterday</td><td><button className="admin-row-menu" type="button" onClick={() => showToast("Redirect rule selected.")}>•••</button></td></tr></tbody></table></div></section>;
  return <><div className="admin-seo-score-banner"><div className="admin-score-ring" style={{ "--score": "86" } as React.CSSProperties}><strong>86</strong><span>/100</span></div><div><span className="admin-eyebrow">Priority score</span><h2>Strong foundation, clear next steps</h2><p>Resolve the highest-impact issues first, then re-run the audit before publishing new clusters.</p></div><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("SEO report downloaded.")}><AppIcon name="download" size={16} />Download report</button></div><div className="admin-opportunity-grid"><Opportunity title="Missing meta descriptions" detail="3 public pages need a unique, useful description." tone="warning" /><Opportunity title="Schema coverage" detail="Article and FAQ schema are ready on 86% of eligible pages." tone="lime" /><Opportunity title="Orphaned content" detail="2 draft candidates need internal links before publishing." tone="blue" /></div><section className="admin-panel"><PanelHeader title="Indexability checks" eyebrow="Last crawl · 14 minutes ago" /><div className="admin-check-grid"><CheckStat label="Canonical URLs" value="1,826" detail="All unique" good /><CheckStat label="HTTPS responses" value="1,826" detail="200 OK" good /><CheckStat label="Missing titles" value="0" detail="No issues" good /><CheckStat label="Description gaps" value="3" detail="Review" /></div></section></>;
}

function BingView({ showToast }: { showToast: (message: string) => void }) {
  return <><section className="admin-panel admin-bing-hero"><div className="admin-status-orb is-green"><AppIcon name="shield" size={25} /></div><div><span className="admin-eyebrow">Bing Webmaster Tools</span><h2>Verification is active</h2><p>Your verification file is served from the site root and the current sitemap is ready to submit manually.</p></div><span className="admin-status published">Verified</span></section><div className="admin-detail-grid"><Detail title="Verification file" value="/BingSiteAuth.xml" tone="success" /><Detail title="Verification token" value="91C5…BE07DD" /><Detail title="Sitemap URL" value="/sitemap.xml" /><Detail title="Last checked" value="Aug 03, 09:18" /></div><section className="admin-panel admin-bing-steps"><PanelHeader title="Next steps" eyebrow="Manual webmaster actions" /><ol><li><span>1</span><div><strong>Copy the sitemap URL</strong><p>Submit the public sitemap in Bing Webmaster Tools.</p></div><button className="admin-button admin-button-soft" type="button" onClick={() => showToast("Sitemap URL copied.")}><AppIcon name="copy" size={15} />Copy URL</button></li><li><span>2</span><div><strong>Open Bing Webmaster Tools</strong><p>Use your verified account to request a crawl or inspect a URL.</p></div><a className="admin-button admin-button-soft" href="https://www.bing.com/webmasters" target="_blank" rel="noreferrer">Open Bing <AppIcon name="arrowUpRight" size={15} /></a></li><li><span>3</span><div><strong>Recheck the file</strong><p>Use this dashboard after changes to confirm the root response.</p></div><button className="admin-button admin-button-soft" type="button" onClick={() => showToast("Bing verification rechecked: 200 OK.")}><AppIcon name="restart" size={15} />Check again</button></li></ol></section></>;
}

function SiteControlsView({ section, showToast }: { section: string; showToast: (message: string) => void }) {
  if (section === "health") return <><div className="admin-health-banner"><div className="admin-status-orb is-green"><AppIcon name="check" size={24} /></div><div><span className="admin-eyebrow">All systems operational</span><h2>Nextgen DLM is healthy</h2><p>Build 2026.08.03 · Cloudflare Worker status checked 2 minutes ago.</p></div><span className="admin-status published">Operational</span></div><div className="admin-check-grid admin-check-grid-four"><CheckStat label="Worker" value="Online" detail="38 ms" good /><CheckStat label="D1 database" value="Connected" detail="Read/write ready" good /><CheckStat label="R2 media" value="Connected" detail="4.8 GB used" good /><CheckStat label="Sitemap" value="200 OK" detail="1,826 URLs" good /></div><section className="admin-panel"><PanelHeader title="Asset checks" eyebrow="Last verified 2 minutes ago" /><div className="admin-health-list"><li><AppIcon name="check" size={16} />PDF.js worker <b>Loaded</b></li><li><AppIcon name="check" size={16} />OCR assets <b>Loaded</b></li><li><AppIcon name="warning" size={16} />One optional social image is missing <b>Review</b></li></div></section></>;
  if (section === "branding") return <section className="admin-panel"><PanelHeader title="Brand kit" eyebrow="Reusable public assets" action="Save changes" onAction={() => showToast("Brand settings saved.")} /><div className="admin-brand-preview"><div className="admin-brand-preview-logo">N<span>Nextgen</span><small>DLM</small></div><div><strong>Electric blue + navy + lime</strong><p>Inter Tight headings with a calm neutral surface.</p></div></div><div className="admin-form-grid"><label><span>Site name</span><input defaultValue="Nextgen DLM" /></label><label><span>Canonical origin</span><input defaultValue="https://nextgendlm.site" /></label><label><span>Primary color</span><div className="admin-color-input"><i style={{ background: "#001af7" }} /><input defaultValue="#001AF7" /></div></label><label><span>Accent color</span><div className="admin-color-input"><i style={{ background: "#a9e34b" }} /><input defaultValue="#A9E34B" /></div></label></div></section>;
  if (section === "settings") return <section className="admin-panel"><PanelHeader title="Site settings" eyebrow="Privacy and defaults" action="Save settings" onAction={() => showToast("Site settings saved.")} /><div className="admin-form-grid"><label><span>Site name</span><input defaultValue="Nextgen DLM" /></label><label><span>Contact email</span><input defaultValue="hello@nextgendlm.site" /></label><label><span>Analytics retention</span><select defaultValue="90 days"><option>30 days</option><option>90 days</option><option>365 days</option></select></label><label><span>Default robots mode</span><select defaultValue="Index public pages"><option>Index public pages</option><option>Noindex until reviewed</option></select></label></div><div className="admin-settings-toggles"><ToggleRow title="Consent-aware analytics" detail="Only send first-party events after consent." checked /><ToggleRow title="Public draft previews" detail="Keep previews private and non-indexable." checked /><ToggleRow title="Email publishing alerts" detail="Send a notice after scheduled posts publish." /></div></section>;
  if (section === "tools") return <section className="admin-panel"><PanelHeader title="Tool catalog" eyebrow="164 routes · 11 categories" action="Save catalog" onAction={() => showToast("Tool catalog settings saved.")} /><div className="admin-tool-list">{[{ name: "Image Compressor", category: "Image", state: "Featured", count: "25 routes" }, { name: "PDF Suite", category: "PDF", state: "Featured", count: "21 routes" }, { name: "YouTube Downloader", category: "Video", state: "Visible", count: "22 routes" }, { name: "Career Studio", category: "Career", state: "Paused", count: "9 routes" }].map((tool) => <div key={tool.name}><span className="admin-tool-icon"><AppIcon name={tool.category === "PDF" ? "file" : tool.category === "Career" ? "briefcase" : "widget"} size={18} /></span><div><strong>{tool.name}</strong><small>{tool.category} · {tool.count}</small></div><select defaultValue={tool.state}><option>Featured</option><option>Visible</option><option>Hidden</option><option>Paused</option></select><button className="admin-row-menu" type="button" onClick={() => showToast(`${tool.name} settings opened.`)}>•••</button></div>)}</div></section>;
  return null;
}

function SystemView({ section, showToast }: { section: string; showToast: (message: string) => void }) {
  if (section === "backups") return <><section className="admin-panel admin-backup-hero"><div className="admin-status-orb is-green"><AppIcon name="database" size={24} /></div><div><span className="admin-eyebrow">Recovery readiness</span><h2>Last export completed successfully</h2><p>D1 export · Aug 03, 08:55 · Media backup status is ready to configure.</p></div><button className="admin-button admin-button-primary" type="button" onClick={() => showToast("A new D1 export has been queued.")}><AppIcon name="download" size={16} />Export now</button></section><div className="admin-check-grid admin-check-grid-three"><CheckStat label="Database export" value="Ready" detail="2.4 MB" good /><CheckStat label="Media backup" value="Not configured" detail="Connect R2 policy" /><CheckStat label="Restore test" value="Passed" detail="Jul 28, 2026" good /></div></>;
  return <section className="admin-panel"><PanelHeader title="Audit log" eyebrow="Cloudflare Access owner actions" action="Export log" onAction={() => showToast("Audit log CSV export is being prepared.")} /><div className="admin-audit-list"><AuditRow action="Published post" detail="ZIP vs 7z: which archive should you use?" time="Today, 09:42" icon="send" /><AuditRow action="Regenerated sitemap" detail="1,826 URLs included" time="Today, 09:18" icon="global" /><AuditRow action="Updated branding" detail="Social preview image replaced" time="Yesterday, 16:05" icon="magic" /><AuditRow action="Created revision" detail="Calmer PDF workflow · v3" time="Yesterday, 11:21" icon="restart" /></div></section>;
}

function PanelHeader({ title, eyebrow, action, onAction }: { title: string; eyebrow: string; action?: string; onAction?: () => void }) {
  return <div className="admin-panel-header"><div><span>{eyebrow}</span><h2>{title}</h2></div>{action ? <button className="admin-text-button" type="button" onClick={onAction}>{action}<AppIcon name="arrowRight" size={15} /></button> : null}</div>;
}

function Detail({ title, value, tone }: { title: string; value: string; tone?: "success" }) { return <div className="admin-detail-card"><span>{title}</span><strong className={tone === "success" ? "is-success" : ""}>{value}</strong></div>; }
function Opportunity({ title, detail, tone }: { title: string; detail: string; tone: string }) { return <article className={`admin-opportunity tone-${tone}`}><div><AppIcon name={tone === "warning" ? "warning" : tone === "lime" ? "check" : "sparkle"} size={18} /><span>{tone === "warning" ? "Priority" : "Opportunity"}</span></div><strong>{title}</strong><p>{detail}</p><button type="button" onClick={() => window.location.assign("/admin/seo/pages")}>Review <AppIcon name="arrowRight" size={14} /></button></article>; }
function CheckStat({ label, value, detail, good }: { label: string; value: string; detail: string; good?: boolean }) { return <div className="admin-check-stat"><span>{label}</span><strong className={good ? "is-success" : ""}>{value}</strong><small>{detail}</small></div>; }
function SchemaRow({ title, type, status }: { title: string; type: string; status: string }) { return <div className="admin-schema-row"><span className="admin-schema-icon"><AppIcon name="code" size={18} /></span><div><strong>{title}</strong><small>{type}</small></div><span className={`admin-status ${status === "Valid" ? "published" : "draft"}`}>{status}</span><button className="admin-text-button" type="button" onClick={() => window.location.assign("/admin/seo/schema")}>Inspect <AppIcon name="arrowRight" size={14} /></button></div>; }
function LinkRow({ path, detail, action }: { path: string; detail: string; action: string }) { return <div className="admin-link-row"><span className="admin-link-icon"><AppIcon name="link" size={17} /></span><div><strong>{path}</strong><small>{detail}</small></div><button className="admin-button admin-button-soft" type="button" onClick={() => window.location.assign("/admin/seo/internal-links")}>{action}</button></div>; }
function ToggleRow({ title, detail, checked }: { title: string; detail: string; checked?: boolean }) { return <label className="admin-toggle-row"><span><strong>{title}</strong><small>{detail}</small></span><input type="checkbox" defaultChecked={checked} /><i /></label>; }
function AuditRow({ action, detail, time, icon }: { action: string; detail: string; time: string; icon: string }) { return <div className="admin-audit-row"><span className="admin-audit-icon"><AppIcon name={icon} size={18} /></span><div><strong>{action}</strong><small>{detail}</small></div><time>{time}</time><button className="admin-row-menu" type="button" onClick={() => window.location.assign("/admin/activity")}>•••</button></div>; }
