import { ACADEMY } from "../../data/youth-academy";
import { playerCatalog } from "../../data/players/catalog";
import { quotePlayer } from "./pricing";
import { positionOverall, RATING_MODEL_VERSION, stableHash } from "./ratings";
import { ATTRIBUTE_KEYS, POSITIONS, STAT_KEYS, type AttributeKey, type GameAttribute, type Player, type Position, type RawStats } from "./types";

export const GENERATION = {
  version: 1, count: 6, domesticShare: .67, secondaryChance: .42,
  ages: [17,18,18,18,19,19,19,19,20,20,20,21,22,23],
  quality: [[.83,50,65],[.98,66,72],[1,73,76]],
  potential: [[.65,3,9],[.90,8,14],[1,12,18]],
  nations: ["CZE","POL","SRB","CRO","HUN","USA","LAT"],
} as const;
export const EXCLUSIVE_GENERATION = { openingCount: 60, annualCount: 18 } as const;
export type GenerationState = { version: 1 | 2 | 3; seed: string; firstYear: number };
export type GenerationContext = { generation?: GenerationState; season?: string };
export const ARCHETYPES = {
  Playmaker: { passing:14, ballHandling:9, basketballIQ:5, rebounding:-10, blocking:-10 },
  Sharpshooter: { threePointShooting:14, freeThrows:10, twoPointShooting:3, interiorDefense:-9, rebounding:-7 },
  Slasher: { twoPointShooting:11, speed:10, ballHandling:5, threePointShooting:-9, blocking:-6 },
  "Two-Way Player": { perimeterDefense:9, interiorDefense:5, twoPointShooting:5, passing:-7, freeThrows:-5 },
  "Defensive Anchor": { interiorDefense:13, blocking:12, basketballIQ:5, ballHandling:-9, threePointShooting:-10 },
  Rebounder: { rebounding:14, stamina:7, interiorDefense:6, passing:-8, freeThrows:-7 },
  "Stretch Big": { threePointShooting:13, twoPointShooting:6, freeThrows:6, blocking:-8, speed:-7 },
  "All-Rounder": { teamwork:6, basketballIQ:5, stamina:4, blocking:-4, freeThrows:-3 },
} satisfies Record<string, Partial<Record<AttributeKey, number>>>;
type Archetype = keyof typeof ARCHETYPES;
export type GeneratedIdentity = { version: 1; entryYear: number; archetype: Archetype; potentialBand: 0 | 1 | 2; ceiling: number };
const options: Record<Position, Archetype[]> = {
  PG:["Playmaker","Sharpshooter","Slasher","All-Rounder"], SG:["Sharpshooter","Slasher","Two-Way Player","Playmaker"],
  SF:["Slasher","Two-Way Player","Sharpshooter","All-Rounder"], PF:["Stretch Big","Rebounder","Defensive Anchor","Two-Way Player"],
  C:["Defensive Anchor","Rebounder","Stretch Big","All-Rounder"],
};
const firstNames = ["Alven","Branik","Cavor","Darven","Elvar","Ferin","Goranek","Harven","Ivarn","Joren","Kaven","Lorin","Miranek","Noren","Orven","Pavren","Radanek","Sorenik","Tavren","Varen"];
const lastNames = ["Aldarek","Belvor","Cendral","Dravik","Eldanor","Falven","Galorin","Havrek","Iskar","Jandor","Kelmor","Ladren","Marevik","Neroval","Ostrek","Predan","Ravik","Saldor","Tervan","Veldrak"];
const original = new Map(playerCatalog.map(player => [player.id, player]));
const nullStats = Object.fromEntries(STAT_KEYS.map(key => [key,null])) as RawStats;
const idPattern = /^gen1-([0-9a-f]{24})-(\d{4})-(\d{1,2})$/;
const profileCache = new Map<string, Player>();
const catalogCache = new Map<string, Player[]>();
const token = (source: string) => [0,1,2].map(n => stableHash(`generation:${n}:${source}`).toString(16).padStart(8,"0")).join("");
const positionBias = (key: AttributeKey, position: Position) => {
  const guard = position === "PG" || position === "SG";
  const big = position === "PF" || position === "C";
  if (["rebounding","blocking","interiorDefense"].includes(key)) return big ? 7 : guard ? -7 : 0;
  if (["speed","ballHandling","passing"].includes(key)) return guard ? 7 : big ? -7 : 0;
  return 0;
};
const clamp = (value: number) => Math.min(99,Math.max(1,value));

export function newGeneration(careerId: string, firstYear: number): GenerationState {
  return {version:GENERATION.version, seed:token(careerId), firstYear};
}

export function newExclusiveGeneration(careerId:string):GenerationState {
  return {version:2,seed:token(careerId),firstYear:2026};
}
/** New draft worlds start with the actual catalog, then replenish annually. */
export function newDraftGeneration(careerId:string):GenerationState {
  return {...newExclusiveGeneration(careerId),version:3};
}
export function cohortSize(state:GenerationState,year:number) {
  if(state.version===3)return year===state.firstYear?0:EXCLUSIVE_GENERATION.annualCount;
  return state.version===2?(year===state.firstYear?EXCLUSIVE_GENERATION.openingCount:EXCLUSIVE_GENERATION.annualCount):GENERATION.count;
}

export function generatedProfile(id: string): Player | undefined {
  const saved = profileCache.get(id);
  if (saved) return saved;
  const match = idPattern.exec(id);
  if (!match) return undefined;
  const [,seed,yearText,slotText] = match;
  const year=Number(yearText), slot=Number(slotText);
  if (year<2026 || year>9998 || slot>=EXCLUSIVE_GENERATION.openingCount || String(slot)!==slotText) return undefined;
  return fictionalProfile(id, seed, year, slot);
}

export function youthProfile(seed: string, clubId: string, seasonYear: number, entryDate: string, slot: number, level: number) {
  const id = `youth1:${seed}:${clubId}:${seasonYear}:${slot}`;
  const key = `${id}:${entryDate}:${level}`;
  const cached = profileCache.get(key);
  if (cached) return cached;
  const profile = fictionalProfile(id, seed, seasonYear, slot, { entryDate, level });
  if (profileCache.size>=8192) profileCache.clear();
  profileCache.set(key, profile);
  return profile;
}

function fictionalProfile(id: string, seed: string, year: number, slot: number, youth?: { entryDate: string; level: number }): Player {
  let state = stableHash(id);
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let n = Math.imul(state ^ state >>> 15, state | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
  const integer = (a: number,b: number) => a+Math.floor(random()*(b-a+1));
  const pick = <T>(list: readonly T[]) => list[integer(0,list.length-1)];
  const positionIndex = (stableHash(seed)%5 + year + slot)%5;
  const position = POSITIONS[positionIndex];
  const positions = random()<GENERATION.secondaryChance
    ? [position, POSITIONS[positionIndex===0?1:positionIndex===4?3:positionIndex+(random()<.5?-1:1)]] : [position];
  const archetype = pick(options[position]);
  const strengths: Partial<Record<AttributeKey, number>> = ARCHETYPES[archetype];
  const sampleQuality = random();
  const [,minimum,maximum] = youth
    ? (sampleQuality < .04 + .025 * (youth.level - 1) ? [1, 58, 64]
      : sampleQuality < .25 + .05 * (youth.level - 1) ? [1, 50, 57] : [1, 42, 49])
    : GENERATION.quality.find(([limit])=>sampleQuality<limit)!;
  const target = integer(minimum,maximum);
  const attributes = Object.fromEntries(ATTRIBUTE_KEYS.map((key): [AttributeKey,GameAttribute]=>[key,{value:target+integer(-5,5)+positionBias(key,position)+(strengths[key]??0),
    basis:"estimate", evidence:[], explanation:"Modelový atribút fiktívneho hráča."}])) as Record<AttributeKey,GameAttribute>;
  const derived = () => Math.max(...positions.map(pos=>positionOverall(attributes,pos)));
  const shift = target-derived();
  for (const key of ATTRIBUTE_KEYS) attributes[key].value=clamp(attributes[key].value+shift);
  const overallRating = derived();
  const potentialRoll = random();
  const band = GENERATION.potential.findIndex(([limit])=>potentialRoll<limit) as 0|1|2;
  const [,lower,upper] = GENERATION.potential[band];
  const potential = Math.min(96,overallRating+integer(lower,upper));
  attributes.potential.value=potential;
  const age=pick(youth ? ACADEMY.ages : GENERATION.ages), month=integer(1,9), day=integer(1,23);
  const birthday = `${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
  const birthYear = youth ? Number(youth.entryDate.slice(0,4)) - age - Number(birthday > youth.entryDate.slice(5)) : year-age;
  const birthDate=`${birthYear}-${birthday}`;
  const nationality = random()<(youth ? ACADEMY.domesticShare : GENERATION.domesticShare) ? "SVK" : pick(GENERATION.nations);
  const season=`${year}/${String(year+1).slice(-2)}`;
  const profile: Player={ id, fullName:`${pick(firstNames)} ${pick(lastNames)}`, birthDate, nationality, positions,
    foreignPlayerStatus:{status:nationality==="SVK"?"domestic":"foreign",sourceReferenceId:null}, heightCm:null,realWorldClubId:null,
    season,sourceReferences:[],stats:nullStats,statsContext:null,notes:["Fiktívna herná identita. Meno, národnosť aj dátum narodenia sú modelové údaje."],
    generated:{version:GENERATION.version,entryYear:year,archetype,potentialBand:band,ceiling:potential},
    modelVersion:RATING_MODEL_VERSION,catalogVersion:youth ? "youth-v1" : "generated-v1",ratingAsOf:`${year}-09-24`,
    attributes,overallRating,potential,...quotePlayer({overallRating,potential,birthDate,positions}),
    morale:65,fitness:90,injuryStatus:"healthy" };
  if (!youth) {
    if (profileCache.size>=8192) profileCache.clear();
    profileCache.set(id,profile);
  }
  return profile;
}

export function generateCohort(state: GenerationState, year: number, count: number = cohortSize(state,year)): Player[] {
  return Array.from({length:count},(_,slot)=>generatedProfile(`gen1-${state.seed}-${year}-${slot}`)!);
}

export const resolveCatalogPlayer = (id: string) => original.get(id) ?? generatedProfile(id);
export function generatedInCareer(context: GenerationContext, id: string) {
  const parts=idPattern.exec(id);
  return !!parts && !!context.generation && parts[1]===context.generation.seed && Number(parts[3])<cohortSize(context.generation,Number(parts[2]))
    && Number(parts[2])>=context.generation.firstYear && Number(parts[2])<=Number(context.season?.slice(0,4))
    && !!generatedProfile(id);
}

export function careerCatalog(context: GenerationContext): Player[] {
  const {generation,season}=context;
  if (!generation || !season) return playerCatalog;
  const key=`${generation.version}:${generation.seed}:${generation.firstYear}:${season}`;
  const saved=catalogCache.get(key);
  if (saved) return saved;
  const year=Number(season.slice(0,4));
  const players=[...playerCatalog,...Array.from({length:year-generation.firstYear+1},(_,i)=>generateCohort(generation,generation.firstYear+i)).flat()];
  if (catalogCache.size>=256) catalogCache.clear();
  catalogCache.set(key,players);
  return players;
}

export function validGeneration(value: unknown, season: string): value is GenerationState {
  if (!value || typeof value!=="object") return false;
  const row=value as GenerationState;
  return (row.version===1||row.version===2||row.version===3) && /^[0-9a-f]{24}$/.test(row.seed)
    && Number.isInteger(row.firstYear) && (row.version>=2?row.firstYear===2026:row.firstYear>=2027) && row.firstYear<=Number(season.slice(0,4));
}

export function withGenerated(context: GenerationContext, catalog: Player[]) {
  return context.generation && catalog !== careerCatalog(context)
    ? [...catalog.filter(player=>!player.generated),...careerCatalog(context).slice(original.size)] : catalog;
}

export function validGeneratedContract(context: GenerationContext, contract: import("./types").OwnedContract) {
  if (!contract.playerId.startsWith("gen1-")) return true;
  if (!generatedInCareer(context,contract.playerId)) return false;
  const profile=generatedProfile(contract.playerId)!;
  return !!contract.instance && contract.catalogVersion===profile.catalogVersion && contract.fullName===profile.fullName
    && Number(contract.signedAt.slice(0,4))>=profile.generated!.entryYear
    && contract.instance.baseOVR===profile.overallRating
    && ATTRIBUTE_KEYS.every((key,index)=>contract.instance!.base[index]===profile.attributes[key].value);
}

export function resolveContractPlayer(contract: Pick<import("./types").OwnedContract, "playerId" | "academyOrigin">) {
  const match = /^youth1:([a-f0-9]{24}):([a-z0-9-]+):(\d{4}):(\d{1,2})$/.exec(contract.playerId);
  if (!match) return resolveCatalogPlayer(contract.playerId);
  if (!contract.academyOrigin) return undefined;
  const [, seed, club, year, slot] = match;
  const { entryDate, level } = contract.academyOrigin;
  return youthProfile(seed, club, Number(year), entryDate, Number(slot), level);
}

export function withOwned(catalog: Player[], contracts: readonly import("./types").OwnedContract[]) {
  const youth = contracts.filter(row => row.academyOrigin && !catalog.some(player => player.id === row.playerId))
    .flatMap(row => resolveContractPlayer(row) ?? []);
  return youth.length ? [...catalog, ...youth] : catalog;
}

export function careerRosterCatalog(team: GenerationContext & { contracts: import("./types").OwnedContract[]; departed?: import("./contract-history").Departure[] }) {
  return withOwned(careerCatalog(team), [...team.contracts, ...(team.departed ?? []).map(row=>row.contract)]);
}

export function careerPlayerName(career: Pick<import("../career-state").CampaignCareer, "contracts" | "world" | "departed">, id: string) {
  if (id.startsWith("youth1:")) {
    for (const team of [career, ...(career.world?.clubs ?? [])]) {
      const row = team.contracts.find(row=>row.playerId===id) ?? team.departed?.find(row=>row.contract.playerId===id)?.contract;
      if (row) return row.fullName;
    }
  }
  return resolveCatalogPlayer(id)?.fullName ?? id;
}
