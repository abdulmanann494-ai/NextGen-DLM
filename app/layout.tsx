import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const metadataBase = new URL(`${protocol}://${host}`);
  const socialImage = new URL("/og.png", metadataBase).toString();
  return {
    metadataBase,
    title: {
      default: "Nextgen Dlm — Private Browser File Tools",
      template: "%s | Nextgen Dlm",
    },
    description: "Free browser-first tools for images, PDFs, video, audio, documents, text, and everyday calculations.",
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      title: "Nextgen Dlm — Private Browser File Tools",
      description: "Convert, compress, edit, and create files with clear private workflows.",
      type: "website",
      images: [{ url: socialImage, width: 1731, height: 909, alt: "Nextgen Dlm private browser file tools" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Nextgen Dlm — Private Browser File Tools",
      description: "Convert, compress, edit, and create files with clear private workflows.",
      images: [socialImage],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
