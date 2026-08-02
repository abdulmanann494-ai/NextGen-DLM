import type { Metadata } from "next";
import "@fontsource-variable/inter-tight";
import "./globals.css";
import { AnimatedMain, MotionProvider } from "./components/MotionSystem";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { categories, toolRouteCount } from "./data/tools";
import { absoluteUrl, jsonLd, SITE_NAME, SITE_URL } from "./lib/site";

const socialImage = absoluteUrl("/og.png");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `Nextgen DLM — ${toolRouteCount}+ Useful Browser Tools`,
    template: "%s | Nextgen DLM",
  },
  description: `Explore ${toolRouteCount}+ free browser-first tools for images, PDFs, video, audio, documents, development, text, social content, archives, and everyday calculations.`,
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/app-icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.svg",
    apple: "/brand/app-icon.svg",
    other: [{ rel: "mask-icon", url: "/brand/dock-icon.svg" }],
  },
  other: {
    "msapplication-TileColor": "#001AF7",
    "msapplication-TileImage": "/brand/dock-icon.svg",
  },
  alternates: { canonical: "/" },
  openGraph: {
    siteName: SITE_NAME,
    url: SITE_URL,
    locale: "en_US",
    title: `Nextgen DLM — ${toolRouteCount}+ Useful Browser Tools`,
    description: "Convert, compress, calculate, format, edit, and create with clear privacy-friendly workflows.",
    type: "website",
    images: [{ url: socialImage, width: 1536, height: 1024, alt: "Nextgen DLM useful browser tools" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `Nextgen DLM — ${toolRouteCount}+ Useful Browser Tools`,
    description: "Convert, compress, calculate, format, edit, and create with clear privacy-friendly workflows.",
    images: [socialImage],
  },
};

/* Site-wide graph: who publishes the site, the search box Google can surface in
   results, and the top-level categories as a navigation hint. */
const siteGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": absoluteUrl("/#organization"),
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl("/brand/main-logo.svg"),
        width: 1089,
        height: 199,
      },
      image: absoluteUrl("/brand/social-media-icon.svg"),
      description: "Browser-first tools for files, media, documents, code, and everyday calculations.",
    },
    {
      "@type": "WebSite",
      "@id": absoluteUrl("/#website"),
      url: SITE_URL,
      name: SITE_NAME,
      publisher: { "@id": absoluteUrl("/#organization") },
      inLanguage: "en",
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: absoluteUrl("/all-tools?q={search_term_string}") },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "SiteNavigationElement",
      name: categories.map((category) => category.name),
      url: categories.map((category) => absoluteUrl(`/tools/${category.slug}`)),
    },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <script src="/engine-config.js" />
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(siteGraph)} />
      </head>
      <body>
        <MotionProvider>
          <SiteHeader />
          <AnimatedMain>{children}</AnimatedMain>
          <SiteFooter />
        </MotionProvider>
      </body>
    </html>
  );
}
