import type { Metadata } from "next";
import { headers } from "next/headers";
import "@fontsource-variable/inter-tight";
import "./globals.css";
import { AnimatedMain, MotionProvider } from "./components/MotionSystem";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { toolRouteCount } from "./data/tools";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const metadataBase = new URL(`${protocol}://${host}`);
  const socialImage = new URL("/tool-universe.png", metadataBase).toString();
  return {
    metadataBase,
    title: {
      default: `Nextgen DLM — ${toolRouteCount}+ Useful Browser Tools`,
      template: "%s | Nextgen DLM",
    },
    description: `Explore ${toolRouteCount}+ free browser-first tools for images, PDFs, video, audio, documents, development, text, social content, archives, and everyday calculations.`,
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      title: `Nextgen DLM — ${toolRouteCount}+ Useful Browser Tools`,
      description: "Convert, compress, calculate, format, edit, and create with clear privacy-friendly workflows.",
      type: "website",
      images: [{ url: socialImage, width: 1672, height: 941, alt: "Nextgen DLM tool universe artwork" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `Nextgen DLM — ${toolRouteCount}+ Useful Browser Tools`,
      description: "Convert, compress, calculate, format, edit, and create with clear privacy-friendly workflows.",
      images: [socialImage],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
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
