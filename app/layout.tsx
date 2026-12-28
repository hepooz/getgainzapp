import type { Metadata, Viewport } from "next";
import { Open_Sans } from "next/font/google";
import { Nav } from "@/components/Nav";
import { SyncProvider } from "@/components/SyncProvider";
import "./globals.css";

const openSans = Open_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "Get Gainz",
  description: "Follow your routine, log sets, track progress, and build routines with a coach.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={openSans.variable}>
      <body>
        <main>{children}</main>
        <Nav />
        <SyncProvider />
      </body>
    </html>
  );
}
