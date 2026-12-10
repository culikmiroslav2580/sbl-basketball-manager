"use client";
import { ClubPlayerHighlights } from "../../components/club-player-highlights";

import Link from "next/link";
import { findClub, formatBudget, type Club } from "@/src/data/clubs";
import { ClubLogo } from "@/src/components/club-logo";
import { CareerScreen } from "@/src/components/career-screen";
import { Icon } from "@/src/components/ui";
import type { CampaignCareer } from "@/src/lib/career-state";
import { financialSummary } from "@/src/lib/players/economy";
import { energySnapshot } from "@/src/lib/simulation/energy";
import { gameDateLabel, nextScheduledMatch } from "@/src/lib/game-calendar";
import { UpcomingWeek } from "@/src/components/game-calendar";
import { LeagueOverview } from "@/src/components/league-season";
import { CalendarControls } from "@/src/components/calendar-controls";

function CareerOverview({ career, club }: { career: CampaignCareer; club: Club }) {
  const finance = financialSummary(career);
  const results = career.simulation?.results ?? [];
  const next = nextScheduledMatch(career);
  const opponent = findClub(next?.opponentClubId);
  const teamEnergy = energySnapshot(career).team;
  return <>
    <section className="arena-hero arena-backdrop flex min-h-90 flex-col justify-end p-6 sm:min-h-105 sm:p-9">
      <div className="relative z-10"><span className="broadcast-label">MOJA KARIÉRA · {career.season}</span><div className="mt-6 flex flex-wrap items-center gap-5"><div className="hidden sm:block"><ClubLogo club={club} variant="detail" decorative /></div><div className="min-w-0"><p className="eyebrow text-accent-light">TVOJE MESTO. TVOJA LAVIČKA.</p><h1 className="mt-2 max-w-160 text-4xl leading-[.95] font-extrabold uppercase tracking-tight text-white sm:text-6xl xl:text-7xl">{club.name}</h1><p className="mt-3 text-xs font-semibold text-subtle">{club.city} · {club.venue.name}</p></div></div><div className="mt-7 flex flex-wrap gap-3"><Link href="/hra/zapasy" className="button-primary">ZÁPASY A ENERGIA →</Link><Link href="/hra/taktika" className="button-secondary border-white/25 bg-black/30">PRIPRAVIŤ HERNÝ PLÁN</Link></div></div>
    </section>
    <CalendarControls career={career} />
    <LeagueOverview career={career} />
    <UpcomingWeek career={career} />
    <ClubPlayerHighlights clubId={club.id} career={career}/>
    <section className="mt-5 grid grid-cols-3 gap-3" aria-label="Základné údaje klubu">{[[String(career.contracts.length),"HRÁČOV V TÍME"],[`${teamEnergy}`,"ENERGIA TÍMU"],[`${results.length} / 20`,"ODOHRANÉ ZÁPASY"]].map(([value,label])=><div key={label} className="game-panel px-3 py-5 text-center sm:px-5"><p className="score-number text-3xl text-white sm:text-5xl">{value}</p><p className="mt-2 text-[8px] font-extrabold tracking-wider text-muted sm:text-[10px]">{label}</p></div>)}</section>
    {!career.league && <div className="mt-6 grid gap-5 xl:grid-cols-[1.25fr_1fr]">
      <section className="game-panel p-6 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><p className="eyebrow text-accent-light">ĎALŠÍ NA PALUBOVKE</p><span className="text-[9px] font-bold tracking-wider text-muted">PRÍPRAVNÁ SÉRIA</span></div>{opponent ? <><div className="mt-7 grid grid-cols-[1fr_auto_1fr] items-center gap-3"><div data-match-team className="flex min-w-0 flex-col items-center text-center"><ClubLogo club={club} variant="grid" decorative /><p className="mt-3 text-xs font-bold text-primary">{club.name}</p></div><span className="display-font text-3xl font-extrabold italic text-muted">VS</span><div data-match-team className="flex min-w-0 flex-col items-center text-center"><ClubLogo club={opponent} variant="grid" decorative /><p className="mt-3 text-xs font-bold text-primary">{opponent.name}</p></div></div><p className="mt-6 text-center text-[10px] font-bold tracking-wide text-muted">ZÁPAS {next!.round} / 20 · {next!.home ? "DOMÁCA PALUBOVKA" : "VONKU"} · {gameDateLabel(next!.day)}</p><Link href="/hra/zapasy" className="button-secondary mt-5 w-full">VSTÚPIŤ DO ZÁPASOVÉHO CENTRA →</Link></> : <p className="mt-6 text-lg text-primary">Prípravná séria je dokončená.</p>}</section>
      <section className="game-panel p-6 sm:p-7"><h2 className="text-2xl font-bold uppercase text-white">Posledné výsledky</h2><p className="mt-2 text-[10px] text-muted">Simulované prípravné zápasy · skóre tvojho klubu</p>{!results.length ? <div className="mt-8 border border-dashed border-line p-6"><Icon name="court" className="size-9 text-primary-light" /><p className="mt-4 text-sm font-bold text-white">Prvý hvizd ešte len príde.</p><p className="mt-3 text-xs leading-6 text-muted">Podpíš hráčov, potvrď nomináciu a ulož taktiku. Tvoja história začína prvým zápasom.</p></div> : <ul className="mt-5 divide-y divide-line">{results.slice(-4).reverse().map(result=><li key={result.fixtureId} className="flex items-center justify-between gap-3 py-4"><div className="flex min-w-0 items-center gap-3"><span className={`flex size-7 shrink-0 items-center justify-center text-[10px] font-extrabold ${result.ownScore>result.opponentScore?"bg-success/10 text-success":"bg-accent/10 text-accent-light"}`}>{result.ownScore>result.opponentScore?"V":"P"}</span><span className="text-xs font-bold text-primary">{findClub(result.opponentClubId)?.name}</span></div><strong className="score-number shrink-0 text-2xl text-white">{result.ownScore} : {result.opponentScore}</strong></li>)}</ul>}</section>
    </div>}
    <section className="mt-6 grid gap-3 md:grid-cols-3" aria-label="Ovládanie kariéry">{[{href:"/hra/supiska",icon:"people" as const,title:"MÔJ TÍM",description:"Hráči, kontrakty a prestupový trh."},{href:"/hra/taktika",icon:"tactics" as const,title:"HERNÝ PLÁN",description:"Základná päťka, lavička a tvoj štýl."},{href:"/hra/zapasy",icon:"court" as const,title:"ZÁPASOVÉ CENTRUM",description:"Výsledky, výkony a regenerácia."}].map(item=><Link key={item.href} href={item.href} className="game-panel group flex items-center gap-4 p-5 transition hover:border-primary-light"><span className="flex size-11 shrink-0 items-center justify-center bg-brand/15 text-primary-light"><Icon name={item.icon} /></span><span><strong className="display-font text-xl text-white">{item.title}</strong><span className="mt-1 block text-[10px] text-muted">{item.description}</span></span><Icon name="arrow" className="ml-auto shrink-0 text-muted group-hover:text-white" /></Link>)}</section>
    <Link href="/hra/tabulka" className="game-panel mt-6 flex flex-wrap items-center justify-between gap-3 p-5 hover:border-primary-light"><span><strong className="display-font text-2xl uppercase text-white">Ligová tabuľka</strong><span className="mt-1 block text-[10px] text-muted">Program, výsledky a štatistiky súťaží</span></span><span className="text-xs font-extrabold text-primary-light">ZOBRAZIŤ TABUĽKU →</span></Link>
    <section className="game-panel mt-6 p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold uppercase text-primary">Tvoja súpiska a zmluvy</h2><Link href="/hra/supiska" className="text-[10px] font-extrabold tracking-wide text-primary-light hover:text-white">OTVORIŤ SÚPISKU A TRH →</Link></div><div className="mt-6 grid grid-cols-2 gap-5 xl:grid-cols-4">{[["Hotovosť kampane",formatBudget(career.budgetEur)],["Mesačné mzdy",formatBudget(finance.monthlyPayrollEUR)],["Rezervované mzdy",formatBudget(finance.committedWagesEUR)],["Nominácia",`${career.confirmedMatchday.length} hráčov`]].map(([label,value])=><div key={label}><p className="text-[10px] text-muted">{label}</p><p className="mt-2 text-base font-extrabold text-primary">{value}</p></div>)}</div><p className="mt-5 border-t border-line pt-4 text-[11px] leading-6 text-muted">{career.contracts.length?"Tvoj tím a zmluvy platia iba v tejto kariére.":"Začínaš s prázdnym tímom. Vyber hráčov zo spoločného katalógu."} Mzdy sa rezervujú, zatiaľ sa nevyplácajú.</p></section>
    <div className="mt-5 flex flex-wrap gap-3"><Link href="/hra/financie" className="button-secondary">FINANCIE KLUBU →</Link><Link href="/hra/klub" className="button-secondary">MÔJ KLUB →</Link></div>
    <footer className="mt-7 text-[10px] leading-6 text-muted">Lokálna demo kariéra · Herné hodnoty a výsledky · Údaje zostávajú v tomto prehliadači.</footer>
  </>;
}
export default function DashboardPage() { return <CareerScreen active="overview">{(career,club)=><CareerOverview career={career} club={club} />}</CareerScreen>; }
