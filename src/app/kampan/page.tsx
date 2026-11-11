import type { Metadata } from "next";
import { ClubSelector } from "@/src/components/club-selector";
import { SiteFooter, SiteHeader } from "@/src/components/ui";

export const metadata: Metadata = {
  title: "Vyber si svoj klub | SBL Manager",
  description: "Jedenásť klubov na mape Slovenska. Vyber si klub a začni lokálnu demo kariéru v sezóne 2026/27.",
};

export default function CampaignPage() {
  return (
    <>
      <SiteHeader campaign />
      <main id="obsah" className="page-container flex-1 py-10 sm:py-14">
        <header className="arena-hero arena-backdrop mb-9 flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-end sm:p-9"><div><p className="eyebrow text-accent-light">KAMPAŇ / TVOJ PRVÝ KROK</p><h1 className="mt-4 text-4xl leading-none font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">VYBER SI SVOJ KLUB<span className="text-accent">.</span></h1><p className="mt-4 max-w-140 text-sm leading-7 text-muted">Jedenásť klubov. Rovnaký začiatok. O budúcnosti rozhoduješ ty.</p></div><p className="eyebrow shrink-0 text-muted">01 <span className="mx-2 text-line">/</span> VÝBER KLUBU</p></header>
        <ClubSelector />
      </main>
      <SiteFooter />
    </>
  );
}
