import type { CampaignCareer } from "../lib/career-state";
import type { TacticsSettings } from "../lib/tactics";
import { matchdayEnergyForecast, matchdayPresets, sameSettings } from "../lib/matchday-presets";
import Link from "next/link";

export function MatchdayStrategy({career,disabled,onApply}:{career:CampaignCareer;disabled:boolean;onApply:(settings:TacticsSettings)=>void}) {
  if(!career.tactics)return null;
  const settings=career.tactics.settings;
  const forecast=matchdayEnergyForecast(career,settings);
  const selected=matchdayPresets.find(preset=>sameSettings(settings,preset.settings));
  return <section className="game-panel mt-6 p-4 sm:p-6" aria-labelledby="matchday-strategy-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="matchday-strategy-heading" className="text-xl font-extrabold text-white">Herný plán na zápas</h2>
      <p className="mt-1 text-xs text-muted">Uložené: {selected?.title??"Vlastné nastavenie"} · odhad pri dnešnej energii po 40 min. {forecast.remaining}/99</p></div>
      <Link href="/hra/taktika" className="text-xs font-bold text-primary-light underline">Detailná taktika</Link>
    </div>
    <div className="matchday-presets mt-4">
      {matchdayPresets.map(preset=>{
        const active=sameSettings(settings,preset.settings);
        const estimate=matchdayEnergyForecast(career,preset.settings);
        return <article className="matchday-preset" data-active={active} key={preset.id}>
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-white">{preset.title}</h3>{active&&<span className="text-xs font-bold text-success">Aktívne</span>}</div>
          <p className="mt-2 text-xs leading-5 text-muted">{preset.description}</p>
          <p className="mt-3 text-xs text-muted">Spotreba <strong className="text-primary">{estimate.cost}</strong> · potom <strong className="text-primary">{estimate.remaining}/99</strong></p>
          <button type="button" className={active?"button-secondary mt-3 w-full":"button-primary mt-3 w-full"} disabled={disabled||active} onClick={()=>onApply(preset.settings)}>{active?"Uložené":`Použiť: ${preset.title}`}</button>
        </article>;
      })}
    </div>
    <p className="mt-3 text-xs leading-6 text-muted">Zmena sa uloží hneď a ponechá päťku aj rotáciu. Ide o herný odhad pri 40 minútach, nie predpoveď víťazstva. Predĺženie môže spotrebu zvýšiť.</p>
  </section>;
}
