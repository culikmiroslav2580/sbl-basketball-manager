import Link from "next/link";
import { useState } from "react";
import type { CampaignCareer } from "../lib/career-state";
import { formatBudget } from "../data/clubs";
import { dispatchCareerCommand } from "../lib/career";
import { naturalLineupPlan, recruitmentTargets, rosterDepth } from "../lib/players/roster-intelligence";
import type { Position } from "../lib/players/types";
import { PlayerJersey } from "./player-jersey";

export function RosterIntelligence({career,onMarket,onCompare,selected}:{career:CampaignCareer;onMarket:(position:Position)=>void;onCompare:(id:string)=>void;selected:string[]}) {
  const depth=rosterDepth(career);
  const [focus,setFocus]=useState<Position|null>(null);
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const plan=depth.covered===5?naturalLineupPlan(career):null;
  async function apply() {
    if(!plan||pending)return;
    setPending(true);setError("");setMessage("");
    try { await dispatchCareerCommand(career,{type:"submitLineup",...plan});setMessage("Prirodzená päťka, nominácia a rotácia boli uložené."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Zostavu sa nepodarilo uložiť.");}
    finally{setPending(false);}
  }
  const position=focus??depth.priority;
  const targets=recruitmentTargets(career,position);
  const selectedPosition=depth.rows.find(row=>row.position===position)!;
  return <section className="game-panel p-4 sm:p-6" aria-labelledby="depth-heading">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 id="depth-heading" className="text-2xl font-extrabold text-white">Analýza tímu</h2><p className="mt-2 text-sm text-muted">Prirodzená päťka, dostupná konkurencia na pozíciách a náborové priority.</p></div>
      <div className="depth-counter"><strong>{depth.covered}/5</strong><span>prirodzených pozícií</span></div>
    </div>
    <div className="depth-court mt-5" aria-label="Návrh prirodzenej základnej päťky">
      {depth.rows.map(row=><button type="button" className="depth-position" key={row.position} data-covered={!!row.starter} aria-pressed={position===row.position} onClick={()=>setFocus(row.position)}>
        <span className="depth-role">{row.position}</span>
        {row.starter?<><strong>{row.starter.name}</strong><span>OVR {row.starter.overall} · energia {row.starter.fitness}</span></>:<><strong>Neobsadená pozícia</strong><span>{row.eligible?"Hráč chýba v unikátnej päťke":"Bez dostupného hráča"}</span></>}
        <span className="depth-count">{row.eligible} dostupných · {row.unavailable} mimo hry</span>
      </button>)}
    </div>
    <p className="mt-3 text-xs leading-6 text-muted">Návrh využíva každý dostupný profil len raz, preferuje vyššie OVR a kondíciu. Počty kandidátov pri pozíciách sa môžu prekrývať. Nejde o uloženú zostavu ani zákaz hry mimo prirodzenej pozície.{depth.unknown>0&&` Hráči bez overenej pozície: ${depth.unknown}.`}{depth.missingProfile>0&&` Profily mimo katalógu: ${depth.missingProfile}.`}</p>
    {plan&&<div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" className="button-primary" disabled={pending} onClick={apply}>{pending?"Ukladám…":"Použiť prirodzenú päťku"}</button><span className="text-xs text-muted">Uloží {plan.playerIds.length} nominovaných a 200 minút. Herný štýl zachová.</span></div>}
    {!plan&&depth.healthy>=5&&<p className="mt-3 text-xs text-muted">Legálnu zostavu môžeš vytvoriť aj mimo prirodzených pozícií: <Link href="/hra/taktika" className="underline">taktika a rotácia</Link>.</p>}
    {message&&<p role="status" className="mt-3 text-sm text-success">{message}</p>}
    {error&&<p role="alert" className="mt-3 text-sm text-accent-light">{error}</p>}
    <div className="mt-6 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-bold text-white">Vlastní hráči · {position}</h3><Link href="/hra/taktika" className="text-sm font-bold text-primary-light underline">Upraviť rotáciu</Link></div>
      {(selectedPosition.candidates.length+selectedPosition.unavailablePlayers.length)>0?<ul className="depth-own-list mt-3">{[...selectedPosition.candidates,...selectedPosition.unavailablePlayers].map(player=><li className="depth-own-player" key={player.id}>
        <div><Link href={`/hra/hraci/${player.id}`} className="font-bold text-white hover:underline">{player.name}</Link><p className="mt-1 text-xs text-muted">{player.positions.join(" / ")} · OVR {player.overall}</p></div>
        <div><span className="text-xs text-muted">Energia {player.fitness}/99</span><div className="compare-meter" aria-hidden="true"><i style={{width:`${player.fitness/99*100}%`}}/></div></div>
        <div className="depth-role-status" data-status={player.unavailable?"out":player.nominated?"active":"outside"}><strong>{player.unavailable?"Zranený":player.nominated?player.starterRole?`Základ · ${player.starterRole}`:"Lavička":"Mimo nominácie"}</strong><small>{player.nominated?`${player.plannedMinutes} plán. min`:"—"}{selectedPosition.starter?.id===player.id?" · odporúčaný":""}</small></div>
      </li>)}</ul>:<p className="mt-3 text-sm text-muted">Na tejto prirodzenej pozícii nemáš hráčov.</p>}
      <p className="mt-2 text-xs text-muted">Úlohy a minúty sú podľa poslednej uloženej nominácie a taktiky, nie podľa návrhu vyššie.</p>
    </div>
    <div className="mt-6 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-xl font-bold text-white">Dostupní kandidáti · {position}</h3><p className="mt-1 text-xs text-muted">Najvyššie zobrazené OVR z finančne dostupných podpisov, jednotlivo.</p></div><button type="button" className="button-secondary" onClick={()=>onMarket(position)}>Trh · {position} →</button></div>
      {targets.length ? <ul className="mt-3 divide-y divide-line">{targets.map(({player,terms,eligibility})=><li className="depth-target" key={player.id}>
        <PlayerJersey name={player.fullName}/>
        <div className="min-w-0"><Link className="font-bold text-white hover:underline" href={`/hra/hraci/${player.id}`}>{player.fullName}</Link><p className="mt-1 text-xs text-muted">{player.positions.join(" / ")} · OVR {player.overallRating} · {eligibility==="domestic"?"Domáci":eligibility==="foreign"?"Legionár":"Neoverená spôsobilosť"}</p><p className="mt-1 text-xs text-primary">Celá zmluva {formatBudget(terms.totalCostEUR)} · {formatBudget(terms.monthlyWageEUR)}/mes.</p></div>
        <button type="button" className="button-secondary" aria-pressed={selected.includes(player.id)} disabled={!selected.includes(player.id)&&selected.length===3} onClick={()=>onCompare(player.id)}>{selected.includes(player.id)?"Odobrať":"Porovnať"}</button>
      </li>)}</ul>:<p className="mt-4 text-sm text-muted">Na túto pozíciu momentálne nie je finančne dostupný podpis. Skús inú pozíciu alebo pozri financie.</p>}
    </div>
  </section>;
}
