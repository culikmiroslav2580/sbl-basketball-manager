"use client";
import { potentialLabel, resolvePotential } from "../lib/players/potential";
import Link from "next/link";
import { findClub, formatBudget } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import type { Player } from "../lib/players/types";
import { gameForeignStatus } from "../lib/players/roster";
import { nationalityLabel } from "../lib/players/labels";
import { PlayerJersey } from "./player-jersey";
import { SigningControl } from "./signing-control";
export function PlayerMarketCard({ player, career, onSigned, onCompare, compared, compareFull }: { player: Player; career: CampaignCareer; onSigned: (name: string) => void; onCompare?: () => void; compared?: boolean; compareFull?: boolean }) {
  return <li className="player-game-card relative min-w-0 overflow-hidden border border-line p-5 transition-colors" data-market-player={player.id}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"><span className="text-[9px] font-extrabold tracking-wide text-primary-light">{player.generated ? `FIKTÍVNY HRÁČ · VSTUP ${player.generated.entryYear}` : findClub(player.realWorldClubId)?.name}</span><span className="text-[9px] font-bold text-muted">{gameForeignStatus(player)==="domestic"?"DOMÁCI HRÁČ":gameForeignStatus(player)==="foreign"?"LEGIONÁR":"ZARADENIE NEZNÁME"}{player.captain?.selected&&" · KAPITÁN V HRE"}</span></div>
    <div className="mt-5 flex items-center gap-4"><PlayerJersey name={player.fullName} /><div className="min-w-0 flex-1"><Link href={`/hra/hraci/${player.id}`} className="display-font break-words text-2xl leading-tight font-bold uppercase text-white hover:text-primary-light">{player.fullName}</Link><p className="mt-2 text-[10px] text-muted">{player.positions.join(" / ")||"Pozícia neoverená"} · {nationalityLabel(player.nationality)}</p></div><span className="rating-badge"><strong className="display-font text-3xl leading-none">{player.overallRating}</strong><span className="mt-1 text-[8px] font-bold tracking-widest">{player.generated?"ODHAD OVR":"OVR"}</span></span></div>
    <p className="mt-4 text-[10px] leading-6 text-muted">{player.generated ? player.generated.archetype : `${player.performance?.provisional ? "PREDBEŽNÝ RATING" : "VÝPOČET Z OFICIÁLNEJ VZORKY"} · istota ${player.confidence ?? 0} %`} · Potenciál {potentialLabel(resolvePotential(player))} · {formatBudget(player.weeklyWage ?? 0)} / týždeň</p>
    <div className="mt-5 grid grid-cols-3 divide-x divide-line border-y border-line py-3">{[["2 BODY",player.attributes.twoPointShooting.value],["3 BODY",player.attributes.threePointShooting.value],["PRIHRÁVKY",player.attributes.passing.value]].map(([label,value])=><div key={label} className="text-center"><strong className="display-font text-2xl leading-none text-primary">{value}</strong><p className="mt-1 text-[8px] font-bold tracking-wide text-muted">{label}</p></div>)}</div>
    <p className="mt-3 text-[9px] font-bold tracking-wide text-muted">{player.generated ? "ODHAD ATRIBÚTOV" : player.statsContext?"Čiastočne odvodené zo štatistík":"PREDBEŽNÉ HERNÉ ODHADY"}</p>
    <dl className="mt-4 grid grid-cols-2 gap-3 text-xs"><div><dt className="text-[10px] text-muted">Herná hodnota</dt><dd className="mt-1 font-extrabold text-primary">{formatBudget(player.marketValueEUR)}</dd></div><div><dt className="text-[10px] text-muted">Požadovaná mzda</dt><dd className="mt-1 font-extrabold text-primary">{formatBudget(player.monthlyWageEUR)} / mes.</dd></div></dl>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><Link href={`/hra/hraci/${player.id}`} className="py-2 text-[10px] font-extrabold tracking-wide text-primary-light hover:text-white">Profil a zdroje →</Link>{onCompare&&<button type="button" className="button-secondary" aria-pressed={compared} disabled={!compared&&compareFull} onClick={onCompare}>{compared?"Odobrať z porovnania":"Porovnať"}</button>}<SigningControl player={player} career={career} onSigned={onSigned} /></div>
  </li>;
}
