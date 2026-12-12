"use client";
import Link from "next/link";
import type { CampaignCareer } from "../lib/career-state";
import { findClub, venueLabel, type Club } from "../data/clubs";
import { resolveCatalogPlayer } from "../lib/players/generation";
import { energySnapshot } from "../lib/simulation/energy";
import { currentProfile } from "../lib/players/instances";
import { CareerPlayerHighlights, ClubPlayerHighlights } from "./club-player-highlights";
import { ClubLogo } from "./club-logo";
import { CareerScreen } from "./career-screen";
import { ClubDepartments } from "./club-facility-screen";
import { ClubUpgrades } from "./club-upgrades";
import { WorldClubs } from "./world-clubs";
import { Icon } from "./ui";
function ClubOverview({ career, club }: { career: CampaignCareer; club: Club }) {
  const energy=energySnapshot(career);
  const results=career.simulation?.results??[];
  const wins=results.filter(result=>result.ownScore>result.opponentScore).length;
  const owned=career.contracts.flatMap(contract=>{const player=resolveCatalogPlayer(contract.playerId);return player?[currentProfile(player,contract.instance)]:[];});
  const average=owned.length?Math.round(owned.reduce((sum,p)=>sum+p.overallRating,0)/owned.length):null;
  const captains=owned.filter(player=>player.captain?.selected);
  return <>
    <header className="arena-hero arena-backdrop p-6 sm:p-9"><span className="broadcast-label">KLUBOVÁ IDENTITA · {career.season}</span><div className="mt-6 flex flex-wrap items-center gap-5"><ClubLogo club={club} variant="detail" decorative /><div className="min-w-0"><p className="eyebrow text-accent-light">TVOJE FARBY. TVOJA ÉRA.</p><h1 className="section-title mt-3 text-white">Klub</h1><p className="mt-3 display-font text-3xl font-bold uppercase text-white sm:text-4xl">{club.name}</p><p className="mt-2 text-xs text-subtle">{club.city} · {career.season}</p></div></div><p className="mt-5 max-w-150 text-sm leading-7 text-subtle">{club.ambition}</p></header>
    <CareerPlayerHighlights career={career} />
    <ClubPlayerHighlights clubId={club.id} />
    <WorldClubs key={career.careerId} career={career} />
    <ClubDepartments />
    <ClubUpgrades career={career} />
    <section aria-label="Prehľad klubu" className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">{[[String(career.contracts.length),"VLASTNÍ HRÁČI"],[average===null?"—":String(average),"PRIEMERNÉ HERNÉ OVR"],[String(energy.team),"ENERGIA TÍMU"],[`${wins} – ${results.length-wins}`,"PRÍPRAVA: VÝHRY – PREHRY"]].map(([value,label])=><div key={label} className="game-panel p-5 text-center"><p className="score-number text-4xl text-white">{value}</p><p className="mt-2 text-[9px] font-extrabold tracking-wide text-muted">{label}</p></div>)}</section>
    <div className="mt-6 grid gap-5 xl:grid-cols-2"><section className="game-panel p-5 sm:p-7"><div className="flex items-center gap-3"><Icon name="club" className="size-6 text-primary-light"/><h2 className="text-2xl font-bold uppercase text-white">Domáca aréna</h2></div><p className="mt-5 display-font text-3xl font-bold text-white">{venueLabel(club)}</p><dl className="mt-5 divide-y divide-line text-xs">{[["Mesto",club.city],["Sezóna",career.season],["Kapacita","Zatiaľ nedoplnená"],["Rozšírenia arény","Dostupné vyššie v rozvoji klubu"]].map(([label,value])=><div key={label} className="flex flex-wrap justify-between gap-3 py-3"><dt className="text-muted">{label}</dt><dd className="font-bold text-primary">{value}</dd></div>)}</dl><a href={club.venue.source} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex min-h-11 items-center text-xs font-bold text-primary-light underline underline-offset-4">Podklad názvu arény ↗</a><p className="mt-2 text-[11px] leading-6 text-muted">Zobrazená grafika je atmosféra hry, nie fotografia tejto konkrétnej haly.</p></section>
      <section className="game-panel p-5 sm:p-7"><h2 className="text-2xl font-bold uppercase text-white">Tvoj tím</h2><p className="mt-3 text-xs leading-7 text-muted">Toto je súpiska tvojej kariéry. Hráči pribúdajú podpisovaním na spoločnom trhu; značka klubu nepridáva skryté bonusy.</p><dl className="mt-4 divide-y divide-line text-xs">{[["Podpísaní hráči",String(career.contracts.length)],["Potvrdená nominácia",`${career.confirmedMatchday.length} / 12`],["Uložená taktika",career.tactics?"Pripravená na kontrolu pred zápasom":"Zatiaľ neuložená"],["Kapitánske označenie v hre",captains.length?captains.map(player=>player.fullName).join(", "):"Na súpiske zatiaľ nie je"]].map(([label,value])=><div key={label} className="flex flex-wrap justify-between gap-3 py-3"><dt className="text-muted">{label}</dt><dd className="max-w-full text-right font-bold text-primary sm:max-w-[65%]">{value}</dd></div>)}</dl><p className="mt-4 text-[11px] leading-6 text-muted">OVR je priemer dostupných profilov vlastných hráčov, vrátane predbežných herných odhadov. Kapitánske označenie je pôvodný údaj hráča v hre; nejde o nové zvolenie kapitána klubu.</p><Link href="/hra/supiska" className="button-secondary mt-5">OTVORIŤ SÚPISKU →</Link></section></div>
    <section className="game-panel mt-6 p-5 sm:p-7"><h2 className="text-2xl font-bold uppercase text-white">Príbeh tvojej kariéry</h2><p className="mt-3 text-xs leading-7 text-muted">Odohrané prípravné zápasy a ich výsledky patria iba tejto kariére. Výsledky vstupujú do tabuľky herného prípravného turnaja a konečnej odmeny.</p>{!results.length?<p className="mt-5 text-sm text-primary">Prvý prípravný zápas ešte len príde.</p>:<ul className="mt-5 divide-y divide-line">{results.slice(-5).reverse().map(result=><li key={result.fixtureId} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="text-xs text-muted">{result.round}. prípravný zápas · {findClub(result.opponentClubId)?.name} · {result.home?"Doma":"Vonku"}</span><strong className={`score-number text-2xl ${result.ownScore>result.opponentScore?"text-success":"text-accent-light"}`}>{result.ownScore} : {result.opponentScore}</strong></li>)}</ul>}<Link href="/hra/zapasy" className="mt-4 inline-flex min-h-11 items-center text-xs font-bold text-primary-light underline underline-offset-4">Zápisy a energia hráčov →</Link></section>

  </>;
}
export function ClubScreen(){return <CareerScreen active="club">{(career,club)=><ClubOverview career={career} club={club}/>}</CareerScreen>;}
