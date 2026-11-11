import type { Metadata } from "next";
import { Manrope, Barlow_Condensed } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const display = Barlow_Condensed({ variable: "--font-display", weight: ["700", "800"], subsets: ["latin", "latin-ext"], display: "swap" });

export const metadata: Metadata = {
  title: "SBL Basketball Manager",
  description: "Vybuduj svoj klub v slovenskom basketbalovom manažéri. Lokálna demo kariéra.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="sk"
      className={`${manrope.variable} ${display.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><a href="#obsah" className="sr-only z-50 bg-panel p-4 font-bold text-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Preskočiť na obsah</a>{children}</body>
    </html>
  );
}
