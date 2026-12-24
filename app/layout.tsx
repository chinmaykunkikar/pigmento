import type { Metadata } from "next";
import { DM_Mono, Hanken_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import Providers from "./providers";
import "./globals.css";

const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-hanken",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-dm-mono",
});

export const metadata: Metadata = {
  title: {
    default: "pigmento · do we already have this icon?",
    template: "%s · pigmento",
  },
  description:
    "See every image in your repo, and find out whether you already have an icon before you add another.",
  applicationName: "pigmento",
  authors: [{ name: "Pigmento" }],
  keywords: ["icons", "images", "duplicates", "codebase"],
  openGraph: {
    title: "pigmento",
    description:
      "See every image in your repo, and find out whether you already have an icon before you add another.",
    siteName: "pigmento",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "pigmento",
    description:
      "See every image in your repo, and find out whether you already have an icon before you add another.",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${dmMono.variable}`}>
      <body className="bg-bg text-text font-sans">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
