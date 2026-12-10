"use client";

import Link from "next/link";
import { useCareer } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import type { Club } from "../data/clubs";
import { CareerHud } from "./career-hud";
import { GameSidebar } from "./game-sidebar";

export function CareerScreen({ children, active = "squad" }: { active?: "overview" | "squad" | "tactics" | "matches" | "standings" | "finance" | "club" | "calendar" | "playoffs"; children: (career: CampaignCareer, club: Club) => React.ReactNode }) {
  const { ready, career, club } = useCareer();
  return (
    <div style={{ backgroundColor: "#080d16", colorScheme: "dark" }} className="game-shell min-h-screen text-foreground lg:flex">
      <GameSidebar clubName={club?.name} active={active} />
      <div className="min-w-0 flex-1">{career && club && <CareerHud career={career} club={club} />}<main style={{ backgroundColor: "#080d16", color: "#edf2fc", colorScheme: "dark" }} id="obsah" data-game-screen={active} className="game-content">
        {!ready ? <p role="status" className="text-muted">Načítavam kariéru…</p> : !career || !club ? (
          <section className="mx-auto max-w-xl border border-line bg-panel p-7"><h1 className="section-title">Najprv si vyber klub</h1><p className="mt-4 text-sm leading-7 text-muted">Nenašli sme platnú uloženú kariéru. Existujúce údaje zostávajú nezmenené.</p><Link href="/kampan" className="button-primary mt-6">Vybrať klub →</Link></section>
        ) : children(career, club)}
      </main></div>
    </div>
  );
}
