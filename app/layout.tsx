import type { Metadata } from "next";
import { Familjen_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import Providers from "./providers";
import "./globals.css";

const familjen = Familjen_Grotesk({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-familjen",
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
    <html lang="en" className={familjen.variable}>
      <body className="bg-bg text-text font-sans">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
