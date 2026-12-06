import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "IPON — Save Smart. Spend Wisely. Live Better.", template: "%s · IPON" },
  description:
    "IPON is your all-in-one personal finance companion: track income and expenses, set budgets, build savings goals and complete savings challenges with PIPO the piggy bank.",
  applicationName: "IPON",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "IPON", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1120" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
