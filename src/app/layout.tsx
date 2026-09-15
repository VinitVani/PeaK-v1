import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

// Every page reads local files / SQLite, so render on each request rather than at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  // OPS-04: each page sets its own title, e.g. "Holdings · PeaK".
  title: { default: "PeaK · Portfolio", template: "%s · PeaK" },
  description: "Personal net-worth and investment dashboard",
  appleWebApp: { capable: true, title: "PeaK", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-icon.png" },
};

// UI-12: let content extend under the iOS status bar; layouts pad with safe-area insets.
export const viewport: Viewport = { themeColor: "#0b1526", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full ${inter.variable}`}>
      <body className="min-h-full bg-page text-ink font-sans">{children}</body>
    </html>
  );
}
