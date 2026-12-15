import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Online účet | SBL Basketball Manager",
  robots: { index: false, follow: false },
  referrer: "strict-origin",
};

export default function OnlineLayout({children}: {children:ReactNode}) {
  return (
    <div className="game-shell min-h-dvh">
      <header className="border-b border-line bg-surface">
        <nav className="page-container flex flex-wrap items-center justify-between gap-3 py-4" aria-label="Online účet">
          <Link href="/online" className="display-font text-xl font-extrabold tracking-wide text-primary sm:text-2xl">SBL BASKETBALL MANAGER</Link>
          <div className="flex flex-wrap gap-4">
            <Link href="/online/ligy" prefetch={false} className="py-2 text-sm font-bold text-primary-light">Moje ligy</Link>
            <Link href="/kariery" className="py-2 text-sm font-bold text-primary-light">Lokálne kariéry</Link>
          </div>
        </nav>
      </header>
      <main id="obsah" className="page-container py-8 sm:py-14">{children}</main>
    </div>
  );
}
