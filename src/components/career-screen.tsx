"use client";

import Link from "next/link";
import { useCareer } from "../lib/career";
import { draftMarket } from "../lib/players/market-ownership";
import type { CampaignCareer } from "../lib/career-state";
import type { Club } from "../data/clubs";
import { CareerStorageStatus } from "./career-storage-status";
import { CareerHud } from "./career-hud";
import { GameSidebar, type GameSection } from "./game-sidebar";

export function CareerScreen({ children, active = "squad" }: { active?: GameSection; children: (career: CampaignCareer, club: Club) => React.ReactNode }) {
  const { state, career, club } = useCareer();
  return (
    <div className="game-shell manager-shell">
      <GameSidebar club={club} active={active} />
      <div className="min-w-0 flex-1">{career && club && <CareerHud career={career} club={club} overview={active === "overview"} />}<main style={{ backgroundColor: "#080d16", color: "#edf2fc", colorScheme: "dark" }} id="obsah" data-game-screen={active} className="game-content">
        <CareerStorageStatus state={state} />

        {career&&!draftMarket(career)&&active==="overview"&&<p className="mb-4 text-xs text-muted">Táto kariéra používa pôvodné pravidlá trhu. Pre spoločný draft a nový register hráčov <Link href="/kampan" className="underline">začni novú kariéru</Link>.</p>}
        {state.phase === "empty" ? (
          <section className="mx-auto max-w-xl border border-line bg-panel p-7"><h1 className="section-title">Najprv si vyber klub</h1><p className="mt-4 text-sm leading-7 text-muted">Otvor uloženú kariéru alebo si vyber klub pre novú.</p><Link href="/kariery" className="button-primary mt-6">Správca kariér →</Link></section>
        ) : career && club ? children(career, club) : null}
      </main></div>
    </div>
  );
}
