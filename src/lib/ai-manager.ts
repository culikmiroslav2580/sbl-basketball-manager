import { playingTimeStatus } from "./players/playing-time";
import { exclusiveMarket } from "./players/market-ownership";
import { visiblePlayer } from "./scouting";
import { careerCatalog, resolveCatalogPlayer, resolveContractPlayer } from "./players/generation";
import { AGING } from "../data/player-aging";
import { playerAge } from "./players/lifecycle-age";
import { canSignAgain } from "./players/contract-history";
import { ECONOMY_CALIBRATION, type EconomyRules } from "../data/economy-calibration";
import { playerSigningTerms } from "./players/domestic-value";
import { INITIAL_BUDGET_EUR } from "../data/game-config";
import { playerCatalog } from "../data/players/catalog";
import type { CampaignCareer } from "./career-state";
import { estimatePotential, isDocumentedYoung } from "./players/potential";
import { positionOverall, stableHash } from "./players/ratings";
import { financialSummary, signingAssessment } from "./players/economy";
import { signPlayer } from "./players/campaign-actions";
import { currentProfile } from "./players/instances";
import { WELLBEING } from "../data/player-wellbeing";
import { performanceModifier } from "./players/wellbeing";
import { playerWellbeing, returning } from "./players/wellbeing-state";
import { availableMatchday, MATCHDAY_RULES, gameForeignStatus } from "./players/roster";
import { POSITIONS, type Player } from "./players/types";
import { automaticRotation, emptyTactics, recommendStarters, validateTactics, type TacticsPlan } from "./tactics";

export const MANAGERS = {
  star: ["Staviteľ hviezd", "Investuje do kvality základnej päťky."],
  moneyball: ["Dátový analytik", "Hľadá prínos v zápase vzhľadom na celý zmluvný záväzok."],
  youth: ["Rozvoj mladých", "Uprednostňuje doloženú mladosť a potenciál. Pri chýbajúcich údajoch hodnotí prínos a cenu."],
  defensive: ["Defenzívny tréner", "Uprednostňuje doskok, obranu a kontrolu tempa."],
  offensive: ["Ofenzívny tréner", "Hľadá streľbu, tvorbu šancí a kontrolu lopty."],
  balanced: ["Vyvážený manažér", "Kombinuje kvalitu, hĺbku súpisky a stabilnú hotovosť."],
  budget: ["Strážca rozpočtu", "Chráni hotovosť a hľadá cenovo dostupnú konkurencieschopnú rotáciu."],
} as const;
export type Archetype = keyof typeof MANAGERS;
export type Manager = { archetype: Archetype; risk: number; preference: number };
export type AIClub = Pick<CampaignCareer, "careerId" | "clubId" | "season" | "budgetEur" | "initialBudgetEur" | "contracts"
  | "matchRules" | "seasonAccounting" | "seasonOpening" | "lifecycleStart" | "academy" | "scouting" | "generation" | "transactions" | "confirmedMatchday" | "revision" | "development" | "staff" | "payroll" | "commercial" | "departed" | "transferStartDay" | "economyRules"> & {
  teamEnergy: number;
  manager: Manager;
  tactics: TacticsPlan;
};
export const ROSTER_SIZE = 12;
const archetypes = Object.keys(MANAGERS) as Archetype[];
const foreign = (player: Player) => Number(gameForeignStatus(player) !== "domestic");
const total = (p: Player, economyRules?: EconomyRules) => {
  const terms = playerSigningTerms({ economyRules }, p);
  return terms.feeEUR + terms.monthlyWageEUR * p.contractMonths;
};
const cheapest = (version?: EconomyRules) => [...playerCatalog].sort((a, b) => total(a, version) - total(b, version) || a.id.localeCompare(b.id));
const signingPools = { 1: cheapest(), 2: cheapest(2) };
const profile = (p: Player) => {
  const a = p.attributes;
  const offense = (3*a.twoPointShooting.value + 3*a.threePointShooting.value + 4*a.ballHandling.value + a.passing.value) / 11;
  const defense = (5*a.perimeterDefense.value + 2*a.interiorDefense.value + 4*a.rebounding.value + a.blocking.value) / 12;
  return { offense, defense };
};
const profiles = new Map(playerCatalog.map(p => [p.id, profile(p)]));

export function managerFor(careerId: string, clubId: string, index: number): Manager {
  const seed = stableHash(`${careerId}:manager:${clubId}`);
  return { archetype: archetypes[(stableHash(careerId) + index) % archetypes.length],
    risk: 35 + seed % 56, preference: (seed >>> 9) % 101 };
}

function score(player: Player, club: AIClub, count: number, day: number) {
  const { archetype, risk, preference } = club.manager;
  const { offense, defense } = profiles.get(player.id) ?? profile(player);
  const fit = .53 * offense + .47 * defense;
  const price = total(resolveCatalogPlayer(player.id)!, club.economyRules) / 10000;
  const noise = stableHash(`${club.careerId}:${club.clubId}:${player.id}`) % 100 / 100 * (3 + preference / 25);
  const penalty = price * (1 - risk / 200);
  let rating: number;
  switch (archetype) {
    case "star": rating = player.overallRating - penalty * (count < 5 ? .25 : 4.1); break;
    case "moneyball": {
      const potential = club.economyRules && estimatePotential(player, player.overallRating);
      rating = fit - 2.2 * penalty + (potential && potential[3] ? Math.max(0, potential[2] - player.overallRating) * ECONOMY_CALIBRATION.ai.moneyballPotential : 0);
      break;
    }
    case "youth": {
      const young = player.generated ? playerAge(player,day).age<=23 : isDocumentedYoung(player);
      const potential = young && estimatePotential(player, player.overallRating);
      rating = fit - 1.7 * penalty + (potential ? 3 + (potential[3] ? (potential[1] - player.overallRating) * .5 : 0) : 0);
      break;
    }
    case "defensive": rating = defense * .75 + offense * .25 - penalty * 1.65; break;
    case "offensive": rating = offense * .75 + defense * .25 - penalty * 1.65; break;
    case "budget": rating = .75 * fit + .25 * player.overallRating - 3.8 * penalty; break;
    default: rating = .50 * fit + .50 * player.overallRating - 2.9 * penalty;
  }
  if (club.lifecycleStart !== undefined) {
    const age = playerAge(player, day).age;
    const longevity = Math.max(-1, Math.min(1, (AGING.market.veteranAge - age) / AGING.recruiting.window));
    switch (archetype) {
      case "youth": rating += longevity * AGING.recruiting.youth; break;
      case "star": rating += Math.max(-1, 1 - Math.abs(age - AGING.groups.technical.peak) / AGING.recruiting.window) * AGING.recruiting.star; break;
      case "moneyball": rating += longevity * AGING.recruiting.moneyball; break;
      case "budget": rating += longevity * AGING.recruiting.budget; break;
      default: rating += longevity * AGING.recruiting.other;
    }
  }
  return rating + noise + (player.positions.length ? preference / 100 : 0);
}

export type OpponentScout = { shootingGap: number; attack: number; defense: number; overall: number; trailing?: boolean; interiorDefense?:number; speed?:number; stamina?:number; basketballIQ?:number };

export function scoutOpponent(team:Pick<CampaignCareer,"contracts"|"confirmedMatchday">,catalog:Player[]):OpponentScout {
  const members=team.contracts.filter(c=>team.confirmedMatchday.includes(c.playerId)).flatMap(c=>{
    const source=catalog.find(p=>p.id===c.playerId);return source?[currentProfile(source,c.instance)]:[];
  });
  const mean=(fn:(p:Player)=>number)=>members.length?members.reduce((sum,p)=>sum+fn(p),0)/members.length:60;
  return {shootingGap:mean(p=>p.attributes.threePointShooting.value-p.attributes.twoPointShooting.value),
    attack:mean(p=>(p.attributes.ballHandling.value+p.attributes.passing.value)/2),defense:mean(p=>p.attributes.perimeterDefense.value),
    overall:mean(p=>p.overallRating),interiorDefense:mean(p=>p.attributes.interiorDefense.value),speed:mean(p=>p.attributes.speed.value),
    stamina:mean(p=>p.attributes.stamina.value),basketballIQ:mean(p=>p.attributes.basketballIQ.value)};
}

/** Draft-only estimate of game-role suitability, never modifies documented player positions. */
export function draftGameRole(player:Player) {
  return player.positions[0]??[...POSITIONS].sort((a,b)=>positionOverall(player.attributes,b)-positionOverall(player.attributes,a)||a.localeCompare(b))[0];
}

export type RecruitmentTurn={blocked:ReadonlySet<string>;maxSignings:number;economical?:boolean;target?:number;opening?:boolean};
export function prepareAI(club: AIClub, day: number, opponent?: OpponentScout, turn?:RecruitmentTurn): AIClub {
  let team = club;
  const available = careerCatalog(club);
  const target=turn?.target??ROSTER_SIZE;
  if (team.contracts.length < target && (!exclusiveMarket(club)||turn)) {
    const candidates=turn?available.filter(p=>!turn.blocked.has(p.id)):available;
    const calendar = { version: 1 as const, day, teamEnergy: club.teamEnergy, matchDays: [] };
    const pool = new Set(team.contracts.map(c => c.playerId));
    let slots = 6 - team.contracts.reduce((n, c) => n + foreign(resolveContractPlayer(c)!), 0);
    const roles=turn?.opening?club.contracts.flatMap(row=>{
      const p=resolveContractPlayer(row);return p?[draftGameRole(p)]:[];
    }):[];
    const positional=(p:Player)=>turn?.opening?Math.max(...(p.positions.length?p.positions:[draftGameRole(p)]).map(role=>
      20/(1+roles.filter(r=>r===role).length)),0):0;
    const rank = (count: number) => candidates.map(p => ({ p, score: score(visiblePlayer(club,p), club, count, day)+positional(p) }))
      .sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id)).map(row => row.p);
    const supply = club.generation || turn ? [...candidates].sort((a,b)=>total(a,club.economyRules)-total(b,club.economyRules) || a.id.localeCompare(b.id)) : signingPools[club.economyRules ?? 1];
    const first = turn?.economical ? [...supply].sort((a,b)=>playerSigningTerms(club,a).monthlyWageEUR-playerSigningTerms(club,b).monthlyWageEUR || total(a,club.economyRules)-total(b,club.economyRules) || a.id.localeCompare(b.id)) : rank(turn?.opening?club.contracts.length:0), bench = club.manager.archetype === "star"&&!turn?.economical ? rank(5) : first;
    const limit=turn?Math.min(target,team.contracts.length+turn.maxSignings):target;
    for (let count = team.contracts.length; count < limit; count++) {
      const room = financialSummary(team);
      const ranking = count < 5 ? first : bench;
      const emergency = !!club.seasonAccounting && count < MATCHDAY_RULES.minimumPlayers;
      const need = (emergency ? MATCHDAY_RULES.minimumPlayers : target) - count - 1;
      const selectable=(need:number,protectBuffer=true)=>ranking.find(p => {
        if (pool.has(p.id) || foreign(p) > slots || !signingAssessment({ ...team, calendar }, p).allowed) return false;
        let remaining = slots - foreign(p), cost = total(p, club.economyRules), wages = playerSigningTerms(club, p).monthlyWageEUR, found = 0;
        for (const candidate of supply) {
          if (found === need) break;
          if (candidate.id === p.id || pool.has(candidate.id) || foreign(candidate) > remaining
            || club.lifecycleStart !== undefined && !canSignAgain(team, candidate.id, day)) continue;
          remaining -= foreign(candidate); cost += total(candidate, club.economyRules); wages += playerSigningTerms(club, candidate).monthlyWageEUR; found++;
        }
        const buffer = protectBuffer && !emergency && team.manager.archetype === "budget" ? 210000 : 0;
        return found === need && cost <= room.uncommittedCashEUR - buffer && wages + room.budgetedMonthlyPayrollEUR <= room.monthlyWageCapacityEUR;
      });
      const chosen=selectable(need)??(turn&&count<target?selectable(need,false)??(!turn.opening?selectable(0,false):undefined):undefined);
      if (!chosen) break;
      const { calendar: discarded, ...signed } = signPlayer({ ...team, calendar }, chosen);
      void discarded;
      team = signed;
      slots -= foreign(chosen);
      pool.add(chosen.id);
    }
  }
  if(turn?.opening)return team;
  const ids = availableMatchday(team.contracts, available);
  if (ids.length < MATCHDAY_RULES.minimumPlayers) return { ...team, confirmedMatchday: [], tactics: emptyTactics() };
  const idSet = new Set(ids);
  const eligible = team.contracts.filter(c => idSet.has(c.playerId));
  const catalog = eligible.map(c => currentProfile(resolveContractPlayer(c)!, c.instance));
  const energy = Object.fromEntries(eligible.map(c => [c.playerId, c.fitness]));
  const readiness = Object.fromEntries(eligible.map(c => [c.playerId, c.fitness
    + (c.fitness>=70 && (playingTimeStatus(c)?.score??100)<60 ? 4 : 0)
    + (c.academyOrigin && team.manager.archetype === "youth" ? 6 : 0) + performanceModifier(c) * WELLBEING.performance.aiRotationWeight - (returning(c, day) ? WELLBEING.ai.returnRotationPenalty : 0)]));
  const plan = emptyTactics();
  plan.starters = recommendStarters(ids, catalog, readiness,team.matchRules===2);
  const type = team.manager.archetype;
  const tired = team.teamEnergy < 65 || Object.values(plan.starters).some(id => energy[id] < 60)
    || eligible.some(c => returning(c, day) || playerWellbeing(c)[3] >= WELLBEING.ai.restLoad);
  plan.rotation = automaticRotation(plan.starters, ids, tired || type === "youth" ? "rest" : (opponent?.trailing || type === "star") ? "strong" : "balanced", readiness,team.matchRules===2?catalog:undefined);
  const starters = Object.values(plan.starters).map(id => catalog.find(p => p.id === id)!);
  const mean = (key: "twoPointShooting" | "threePointShooting") => starters.reduce((sum, p) => sum + p.attributes[key].value / 5, 0);
  const spacing = mean("threePointShooting") - mean("twoPointShooting");
  plan.settings = {
    tempo: type === "offensive" && !tired ? "fast" : type === "defensive" || tired ? "slow" : "balanced",
    offense: spacing > 3 ? "threes" : spacing < -4 ? "inside" : "balanced",
    defense: type === "defensive" && starters.reduce((s,p)=>s+p.attributes.interiorDefense.value-p.attributes.perimeterDefense.value,0) > 0 ? "zone" : "man",
    intensity: tired ? "conserve" : type === "defensive" && team.manager.risk >= 65 ? "high" : "standard",
  };
  if (opponent) {
    const ownOVR = starters.reduce((sum, player) => sum + player.overallRating / 5, 0);
    const current = plan.settings;
    plan.settings = {
      defense: opponent.shootingGap > 4 ? "man" : opponent.shootingGap < -4 ? "zone" : current.defense,
      offense: opponent.defense > 67 && spacing < 2 ? "inside" : current.offense,
      tempo: opponent.overall > ownOVR + 4 ? "slow" : opponent.trailing && !tired ? "fast" : current.tempo,
      intensity: !tired && opponent.attack < 56 && team.manager.risk >= 65 ? "high" : current.intensity,
    };
  }
  if(team.matchRules===2){
    const average=(key: keyof Player["attributes"])=>starters.reduce((sum,p)=>sum+p.attributes[key].value/5,0);
    const perimeterEdge=average("threePointShooting")-(opponent?.defense??60);
    const interiorEdge=average("twoPointShooting")-(opponent?.interiorDefense??60);
    const transition=(average("speed")-(opponent?.speed??60))*.55+(average("ballHandling")-(opponent?.attack??60))*.3+(average("stamina")-(opponent?.stamina??60))*.15;
    const fresh=team.teamEnergy>=85&&Object.values(plan.starters).every(id=>energy[id]>=82);
    plan.settings={
      offense:perimeterEdge-interiorEdge>4?"threes":interiorEdge-perimeterEdge>4?"inside":"balanced",
      defense:(opponent?.shootingGap??0)<-4&&average("interiorDefense")>=average("perimeterDefense")-4?"zone":"man",
      tempo:!tired&&transition>5?"fast":tired||transition< -4?"slow":"balanced",
      intensity:tired?"conserve":fresh&&team.manager.risk>=72&&(opponent?.attack??65)<average("perimeterDefense")-4?"high":"standard",
    };
  }
  if (!validateTactics(plan, { ...team, confirmedMatchday: ids }, catalog).valid)
    throw new Error("AI nedokázala pripraviť platnú rotáciu.");
  return { ...team, confirmedMatchday: ids, tactics: plan };
}

export function createAI(careerId: string, clubId: string, season: string, index: number, day: number, economyRules?: EconomyRules, generation?:AIClub["generation"],matchRules?:AIClub["matchRules"]): AIClub {
  return prepareAI({ careerId, clubId, season, revision: 0, budgetEur: INITIAL_BUDGET_EUR, initialBudgetEur: INITIAL_BUDGET_EUR,
    contracts: [], transactions: [], confirmedMatchday: [], tactics: emptyTactics(), teamEnergy: 90,
    manager: managerFor(careerId, clubId, index), ...(economyRules ? { economyRules } : {}), ...(generation?{ generation }:{}), ...(matchRules?{matchRules}:{}) }, day);
}
