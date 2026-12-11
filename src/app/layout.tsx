import type { Metadata, Viewport } from "next";
import "@fontsource/noto-sans-coptic/400.css";
import "@fontsource/literata/400.css";
import "@fontsource/literata/400-italic.css";
import "@fontsource/literata/600.css";
import "@fontsource/gentium-plus/400.css";
import "@fontsource/gentium-plus/700.css";
import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { SWRegister } from "@/components/SWRegister";

export const metadata: Metadata = {
  title: "Tiaspi",
  description: "Learn to read Bohairic Coptic as it is prayed in the Coptic Orthodox Church.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Tiaspi", statusBarStyle: "default" },
  // the public test site shows unreviewed content: keep it out of search engines (D-51)
  ...(process.env.NEXT_PUBLIC_TEST_SITE === "1" ? { robots: { index: false, follow: false } } : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#1d1712" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:p-2">
          Skip to content
        </a>
        <Nav />
        <main id="main">{children}</main>
        <SWRegister />
      </body>
    </html>
  );
}
