"use client";
import { useState } from "react";
import type { CampaignCareer } from "../lib/career-state";
import type { TacticsPlan } from "../lib/tactics";
import { POSITIONS, type Position } from "../lib/players/types";
import { careerRosterCatalog } from "../lib/players/generation";
import { PlayerJersey } from "./player-jersey";

const roles:Record<Position,string>={PG:"Rozohrávač",SG:"Strieľajúci rozohrávač",SF:"Krídlo",PF:"Silové krídlo",C:"Pivot"};
export function LineupCourt({career,plan,energy,onAssign,disabled=false}:{career:CampaignCareer;plan:TacticsPlan;energy:Record<string,number>;onAssign?:(role:Position,id:string)=>void;disabled?:boolean}) {
  const [selected,setSelected]=useState<Position>("PG");
  const name=(id:string)=>career.contracts.find(player=>player.playerId===id)?.fullName ?? "Vyber hráča";
  const minutes=(id:string)=>plan.rotation.filter(row=>row.playerId===id).reduce((sum,row)=>sum+POSITIONS.reduce((n,role)=>n+row.minutes[role],0),0);
  const bench=career.confirmedMatchday.filter(id=>!POSITIONS.some(role=>plan.starters[role]===id));
  const catalog=careerRosterCatalog(career);
  return <div className="mt-5 grid min-w-0 gap-5 2xl:grid-cols-[1.4fr_1fr]">
    <div className="min-w-0"><div className="manager-court" aria-label={onAssign?"Výber základnej päťky na palubovke":"Uložená základná päťka na palubovke"}>
      <svg viewBox="0 0 600 650" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 20h560v610H20zM200 20v190h200V20M220 20v120h160V20M20 20v140a280 280 0 0 0 560 0V20"/><circle cx="300" cy="210" r="65"/><path d="M235 630a65 65 0 0 1 130 0M270 65h60"/><circle cx="300" cy="80" r="12"/></svg><span className="court-wordmark" aria-hidden="true">SBL · MOJA PÄŤKA</span>
      {POSITIONS.map(role=>{const id=plan.starters[role],player=catalog.find(player=>player.id===id);const body=<><span className="flex items-center justify-between gap-1"><span className="text-[10px] font-extrabold text-primary-light">{role}</span><span className="text-[9px] font-bold text-muted">{player?`OVR ${player.overallRating}`:"—"}</span></span><PlayerJersey name={id?name(id):role}/><span className="block text-[11px] font-bold leading-4 text-white">{name(id)}</span><span className="mt-2 block text-[10px] text-subtle">{id?`${energy[id]??"—"} energie · ${minutes(id)} min`:roles[role]}</span>{id&&<span className="mt-2 block h-1 bg-line"><span className={`block h-full ${(energy[id]??0)<35?"bg-accent":"bg-success"}`} style={{width:`${(energy[id]??0)/99*100}%`}}/></span>}</>;
        return onAssign ? <button key={role} data-court-slot={role} data-player-id={id} type="button" aria-label={`Vybrať miesto ${role}: ${name(id)}`} aria-pressed={selected===role} disabled={disabled} onClick={()=>setSelected(role)} className={`court-player court-${role.toLowerCase()} ${selected===role?"court-player-selected":""}`}>{body}</button> : <div key={role} data-court-slot={role} data-player-id={id} className={`court-player court-${role.toLowerCase()}`}>{body}</div>;
      })}
    </div><p className="mt-3 text-[11px] leading-6 text-muted">{onAssign?`Vybrané miesto: ${selected} – ${roles[selected]}. Klikni na hráča lavičky a nasadíš ho sem. `:"Zostava vychádza z uloženého taktického plánu. "}Miesta na ihrisku sú herné úlohy; nepotvrdzujú skutočné pozície hráčov.</p></div>
    <aside className="min-w-0 border border-line bg-surface p-4" aria-label="Lavička"><div className="flex items-center justify-between gap-3"><h3 className="text-2xl font-bold uppercase text-white">Lavička</h3><span className="text-[10px] font-bold text-muted">{bench.length} HRÁČOV</span></div><p className="mt-2 text-[11px] leading-6 text-muted">{onAssign?"Najprv vyber miesto na palubovke, potom náhradníka. Minúty sa prepočítajú automaticky.":"Náhradníci z potvrdenej nominácie a ich naplánovaná záťaž."}</p><div className="mt-4 space-y-2">{bench.map(id=>{const player=catalog.find(player=>player.id===id);const content=<><span className="flex min-w-0 items-center gap-3"><PlayerJersey name={name(id)}/><span className="min-w-0"><strong className="block text-xs leading-5 text-primary">{name(id)}</strong><span className="mt-1 block text-[10px] text-muted">OVR {player?.overallRating??"—"} · {minutes(id)} min</span></span></span><span className={`shrink-0 text-xs font-bold ${(energy[id]??0)<35?"text-accent-light":"text-success"}`}>{energy[id]??"—"}<span className="block text-[9px] font-normal text-muted">energia</span></span></>;
        return onAssign?<button key={id} data-bench-player={id} type="button" disabled={disabled} onClick={()=>onAssign(selected,id)} aria-label={`Nasadiť ${name(id)} na ${selected}`} className="bench-player w-full text-left hover:border-brand">{content}</button>:<div key={id} data-bench-player={id} className="bench-player">{content}</div>;
      })}</div>{!bench.length&&<p className="mt-5 border-t border-line pt-4 text-xs leading-7 text-muted">{career.confirmedMatchday.length?"Všetci nominovaní hráči sú v základnej päťke. Rozšír nomináciu, ak chceš viac možností striedania.":"Najprv potvrď hráčov v zápasovej nominácii."}</p>}</aside>
  </div>;
}
