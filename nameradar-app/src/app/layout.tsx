import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { PrefsBoot } from "@/components/PrefsBoot";

const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-plex", display: "swap" });

export const metadata: Metadata = {
  title: "NameRadar by Sogz — Discover. Track. Claim.",
  description: "Discover rare Minecraft usernames, monitor upcoming releases and manage your collection from one platform. Built by Sogz.",
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' fill='%2308090b'/><circle cx='16' cy='16' r='11' fill='none' stroke='%233dff8f' stroke-width='2'/><path d='M16 16 L25 9' stroke='%233dff8f' stroke-width='2'/><circle cx='16' cy='16' r='2' fill='%233dff8f'/></svg>" },
};
export const viewport: Viewport = { themeColor: "#08090b", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plex.variable} data-theme="phosphor" suppressHydrationWarning>
      <body className="min-h-dvh font-mono">
        <PrefsBoot />
        {children}
        <div className="crt-scan" aria-hidden />
        <div className="crt-grain" aria-hidden />
      </body>
    </html>
  );
}
