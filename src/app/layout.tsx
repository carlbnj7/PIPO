import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import { LiquidFilter, GLASS_BOOT_SCRIPT } from "@/components/pwa/liquid-filter";
import { IntroSplash, INTRO_BOOT_SCRIPT } from "@/components/pwa/intro-splash";
import { COLOR_THEME_BOOT_SCRIPT } from "@/lib/color-themes";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PIPO — Save Smart. Spend Wisely. Live Better.", template: "%s · PIPO" },
  description:
    "PIPO is your all-in-one personal finance companion: track income and expenses, set budgets, build ipon goals and complete savings challenges with PIPO the piggy bank.",
  applicationName: "PIPO",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "PIPO", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  other: { "mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1120" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Android: the on-screen keyboard shrinks the layout so bottom sheets and inputs stay visible.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: GLASS_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: COLOR_THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-dvh font-sans">
        <LiquidFilter />
        <Providers>
          {/* Inside Providers so the theme (light or dark) is set before the intro paints. */}
          <IntroSplash />
          {children}
        </Providers>
      </body>
    </html>
  );
}
