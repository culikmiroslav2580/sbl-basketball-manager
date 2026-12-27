import Link from "next/link";
import type { CampaignCareer } from "../lib/career-state";
import { findClub } from "../data/clubs";
import { gameDateLabel } from "../lib/game-calendar";
import { trainingReadiness, trainingWeek } from "../lib/players/training-planner";
import { TRAINING_PLANS, TRAINING_INTENSITIES } from "../data/player-development";

export function TrainingPlanner({career,pending,onRecovery}:{career:CampaignCareer;pending:boolean;onRecovery:(ids:string[])=>void}) {
  const info=trainingReadiness(career);
  const week=trainingWeek(career);
  const date=(day:number)=>gameDateLabel(day,{weekday:"short",day:"numeric",month:"numeric"});
  return <section className="game-panel mb-5 p-4 sm:p-6" aria-labelledby="training-planner-heading">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="training-planner-heading" className="text-xl font-extrabold text-white">Tréningový plán týždňa</h2><p className="mt-1 text-xs text-muted">Najbližších sedem dní podľa známeho rozpisu a aktuálnej kondície.</p></div><Link href="/hra/zdravie" className="text-sm font-bold text-primary-light underline">Zdravie hráčov</Link></div>
    <ol className="training-week mt-4" aria-label="Najbližších sedem herných dní">{week.map(row=><li key={row.day} data-day-kind={row.kind}><span>{date(row.day)}</span><strong>{row.kind==="match"?"Zápas":row.kind==="training"?"Tréning":"Voľný deň"}</strong><small>{row.kind==="match"?findClub(row.opponentId)?.name:row.kind==="training"?row.summer?"Letný · nízka intenzita":"Atribútový":"Regenerácia"}</small></li>)}</ol>
    <p className="mt-2 text-xs text-muted">Budúci rozpis sa môže zmeniť po spracovaní kola či prechode do ďalšej súťaže. Regeneračný plán môže pôsobiť aj mimo tréningových dní.</p>
    <div className="training-readiness mt-5">
      <div data-status="ready"><strong>{info.counts.ready}</strong><span>Pripravení</span></div>
      <div data-status="monitor"><strong>{info.counts.monitor}</strong><span>Sledovať záťaž</span></div>
      <div data-status="recovery"><strong>{info.counts.recovery}</strong><span>Odporúčaná regenerácia</span></div>
    </div>
    <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted">
      {info.plans.map(row=><span className="border border-line bg-surface px-2 py-1" key={row.id}>{row.label}: <strong className="text-primary">{row.count}</strong></span>)}
      {!!info.noPlan&&<span className="border border-line bg-surface px-2 py-1">Bez plánu: {info.noPlan}</span>}
      {!!info.withoutProfile&&<span>Bez herného profilu: {info.withoutProfile}</span>}
    </div>
    {info.counts.recovery>0&&<div className="mt-5 border-t border-line pt-4">
      <h3 className="font-bold text-white">Hráči odporučení na regeneráciu</h3>
      <ul className="mt-2 divide-y divide-line">{info.rows.filter(row=>row.status==="recovery").map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><Link href={`/hra/hraci/${row.id}`} className="text-sm font-bold text-primary hover:underline">{row.name}</Link><p className="mt-1 text-xs text-muted">{row.reasons.join(" · ")}</p></div><span className="text-right text-xs text-muted">Energia {row.fitness}/99 · záťaž {row.load}/100<br/>{row.assignment?TRAINING_PLANS[row.assignment.plan].label:"Bez plánu"}{row.assignment?.plan==="recovery"&&" ✓"}</span></li>)}</ul>
      <button type="button" className="button-primary mt-3" disabled={pending||!info.recoveryIds.length} onClick={()=>onRecovery(info.recoveryIds)}>{pending?"Ukladám…":info.recoveryIds.length?`Nastaviť regeneráciu (${info.recoveryIds.length})`:"Regenerácia už nastavená"}</button>
      <p className="mt-2 text-xs text-muted">Nahradí ich aktuálne tréningové plány; ostatným sa nič nezmení. Regenerácia zostane uložená až do ďalšej zmeny.</p>
    </div>}
    <details className="mt-4 border-t border-line pt-3"><summary className="cursor-pointer text-xs font-bold text-primary-light">Porovnanie intenzít a pravidlá odporúčania</summary>
      <div className="mt-3 grid grid-cols-3 gap-2">{info.intensities.map(row=><div key={row.id} className="border border-line bg-surface p-3"><strong className="text-sm text-white">{TRAINING_INTENSITIES[row.id as keyof typeof TRAINING_INTENSITIES].label}</strong><p className="mt-2 text-xs text-muted">{row.xp} XP<br/>−{row.energy} energie</p></div>)}</div>
      <p className="mt-3 text-xs leading-6 text-muted">Základné hodnoty pred bonusmi a úpravami herného modelu. Odporúčanie regenerácie vychádza z aktuálnych herných zranení, návratu, kondície pod 81 alebo záťaže od 57. Sledovanie: kondícia pod 92 alebo záťaž nad 18. Nejde o predpoveď zranenia.</p>
    </details>
  </section>;
}
