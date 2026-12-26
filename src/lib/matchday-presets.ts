import type { CampaignCareer } from "./career-state";
import type { TacticsSettings } from "./tactics";
import { teamEnergyCost } from "./simulation/energy";
import { clubBonuses } from "./club-bonuses";

export const matchdayPresets = [
  { id:"conserve", title:"Šetriť sily", description:"Menej držaní, útok pod kôš a šetriaca intenzita.", settings:{tempo:"slow",offense:"inside",defense:"zone",intensity:"conserve"} },
  { id:"balanced", title:"Vyvážená hra", description:"Štandardné tempo a intenzita, osobná obrana.", settings:{tempo:"balanced",offense:"balanced",defense:"man",intensity:"standard"} },
  { id:"pressure", title:"Vysoký tlak", description:"Viac držaní, dôraz na trojky a vyššia intenzita.", settings:{tempo:"fast",offense:"threes",defense:"man",intensity:"high"} },
] as const satisfies readonly {id:string;title:string;description:string;settings:TacticsSettings}[];

export function matchdayEnergyForecast(career: Pick<CampaignCareer,"calendar"|"development">, settings:TacticsSettings) {
  const cost=teamEnergyCost(settings,40,clubBonuses(career).teamEnergyReduction);
  return {cost, remaining:Math.max(0,career.calendar.teamEnergy-cost)};
}

export function sameSettings(a:TacticsSettings,b:TacticsSettings) {
  return a.tempo===b.tempo&&a.offense===b.offense&&a.defense===b.defense&&a.intensity===b.intensity;
}
