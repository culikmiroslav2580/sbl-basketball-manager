import Link from "next/link";
import type { CampaignCareer } from "../lib/career-state";
import { formatBudget } from "../data/clubs";
import { marketDecision } from "../lib/players/roster-intelligence";
import type { Player, AttributeKey } from "../lib/players/types";
import { attributeLabels } from "../lib/players/labels";
import { SigningControl } from "./signing-control";

const metrics:AttributeKey[]=["twoPointShooting","threePointShooting","freeThrows","passing","ballHandling","rebounding","perimeterDefense","interiorDefense","blocking","speed","stamina","teamwork","basketballIQ"];

export function PlayerComparison({career,players,onRemove,onClear,onSigned}:{career:CampaignCareer;players:Player[];onRemove:(id:string)=>void;onClear:()=>void;onSigned:(name:string)=>void}) {
  if(!players.length)return null;
  const rows=players.map(p=>marketDecision(career,p));
  return <section className="game-panel mt-4 p-4 sm:p-6" aria-labelledby="compare-heading">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="compare-heading" className="text-xl font-extrabold text-white">Porovnanie hráčov ({rows.length}/3)</h2><p className="mt-1 text-xs text-muted">Zobrazené herné ratingy a podmienky podpisu. Každý podpis samostatne.</p></div><button type="button" className="button-secondary" onClick={onClear}>Vymazať výber</button></div>
    <div className="compare-scroll mt-4" tabIndex={0} role="region" aria-label="Tabuľka porovnania hráčov">
      <table className="player-comparison-table"><thead><tr><th scope="col">Parameter</th>{rows.map(({player})=><th scope="col" key={player.id}><Link href={`/hra/hraci/${player.id}`} className="font-bold text-white underline underline-offset-2">{player.fullName}</Link><button type="button" className="compare-remove" onClick={()=>onRemove(player.id)} aria-label={`Odobrať ${player.fullName}`}>×</button></th>)}</tr></thead>
      <tbody>
        <tr><th scope="row">Pozície</th>{rows.map(({player})=><td key={player.id}>{player.positions.join(" / ")||"Neoverená"}</td>)}</tr>
        <tr><th scope="row">Výška</th>{rows.map(({player})=><td key={player.id}>{player.heightCm?`${player.heightCm} cm`:"Neoverená"}</td>)}</tr>
        <tr><th scope="row">OVR</th>{rows.map(({player})=><td key={player.id} className={rows.length>1&&player.overallRating===Math.max(...rows.map(r=>r.player.overallRating))?"compare-high":""}>{player.overallRating}</td>)}</tr>
        <tr><th scope="row">Potenciál</th>{rows.map(({player,potential})=><td key={player.id}>{potential[1]}–{potential[2]}</td>)}</tr>
        <tr><th scope="row">Zaradenie</th>{rows.map(({player,eligibility})=><td key={player.id}>{eligibility==="domestic"?"Domáci":eligibility==="foreign"?"Legionár":"Neoverené"}</td>)}</tr>
        {metrics.map(key=><tr key={key}><th scope="row">{attributeLabels[key]}</th>{rows.map(({player})=>{const value=player.attributes[key].value;return <td key={player.id} className={rows.length>1&&value===Math.max(...rows.map(r=>r.player.attributes[key].value))?"compare-high":""}><span>{value}</span><div className="compare-meter" aria-hidden="true"><i style={{width:`${value/99*100}%`}}/></div></td>})}</tr>)}
        <tr><th scope="row">Podpisový poplatok</th>{rows.map(({player,terms})=><td key={player.id}>{formatBudget(terms.feeEUR)}</td>)}</tr>
        <tr><th scope="row">Mesačná mzda</th>{rows.map(({player,terms})=><td key={player.id}>{formatBudget(terms.monthlyWageEUR)}</td>)}</tr>
        <tr><th scope="row">Celá zmluva</th>{rows.map(({player,terms})=><td key={player.id} className={rows.length>1&&terms.totalCostEUR===Math.min(...rows.map(r=>r.terms.totalCostEUR))?"compare-high":""}>{formatBudget(terms.totalCostEUR)}</td>)}</tr>
        <tr><th scope="row">Voľné po rezervách</th>{rows.map(({player,terms})=><td key={player.id}>{formatBudget(terms.freeAfterEUR)}</td>)}</tr>
        <tr><th scope="row">Podpis teraz</th>{rows.map(({player,terms})=><td key={player.id}>{terms.allowed?<><span className="text-success">Dostupný</span><div className="mt-2"><SigningControl player={player} career={career} onSigned={onSigned}/></div></>:<span className="text-accent-light">{terms.reasons.join(" ")}</span>}</td>)}</tr>
      </tbody></table>
    </div>
    <p className="mt-3 text-xs text-muted">Zelené hodnoty označujú najvyšší rating alebo najnižšiu cenu v aktuálnom výbere. Nejde o automatický výber najlepšieho hráča. Podpisy nie sú súčasne rezervované.</p>
  </section>;
}
