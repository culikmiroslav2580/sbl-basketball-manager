"use client";

import Link from "next/link";
import type { CampaignCareer } from "../lib/career-state";
import type { Club } from "../data/clubs";
import { energySnapshot } from "../lib/simulation/energy";
import { useGameTime } from "../lib/use-game-time";
import { ClubLogo } from "./club-logo";

export function CareerHud({ career, club }: { career: CampaignCareer; club: Club }) {
  const now = useGameTime();
  const energy = energySnapshot(career, now).team;
  return <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-background/80 px-5 py-4 sm:px-8 xl:px-10">
    <div className="flex min-w-0 items-center gap-3"><ClubLogo club={club} variant="list" decorative /><div><p className="text-[9px] font-extrabold tracking-[.2em] text-muted">MOJA KARIÉRA / {career.season}</p><p className="mt-1 text-xs font-extrabold text-primary">{club.name}</p></div></div>
    <div className="flex items-center gap-5"><div className="hidden sm:block"><p className="text-[9px] font-bold tracking-wider text-muted">ENERGIA TÍMU</p><div className="mt-1 flex items-center gap-2"><span className="h-1.5 w-20 overflow-hidden bg-line"><span className="block h-full bg-success" style={{width:`${energy/99*100}%`}} /></span><strong className="text-[11px] text-primary">{energy}</strong></div></div><Link href="/hra/zapasy" className="flex min-h-10 items-center gap-2 border border-line px-3 text-[10px] font-extrabold tracking-wide text-primary hover:border-accent"><span className="size-1.5 bg-accent" />ZÁPASOVÉ CENTRUM →</Link></div>
  </div>;
}
