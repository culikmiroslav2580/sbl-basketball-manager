import verifiedFields from "./imports/verified-player-fields.json";
import officialStats from "./imports/official-stats.json";
import type { SeasonStats } from "../../lib/players/performance-types";
import { ratePerformance, PERFORMANCE_VERSION, PERFORMANCE_AS_OF } from "../../lib/players/performance";
import { seasonFromRaw, rawFromSeason } from "../../lib/players/season-data";
import gameEligibility from "./game-eligibility.json";
import { verifiedSeed } from "./verified-seed";
import { workingRoster } from "./working-roster";
import { matchPlayerAttributes } from "../../lib/players/match-attributes";
import { quotePlayer } from "../../lib/players/economy";
import type { Player, RawPlayer, Position } from "../../lib/players/types";

export const PLAYER_CATALOG_VERSION = "sbl-2026-27-roster-3.2";
// User-confirmed roster facts are separate from publicly sourced statistics.
// Existing profile/contract IDs win; original CSV IDs remain available as sourceRosterId.
const identities = workingRoster.candidates.map((candidate) => {
  const sourced = verifiedSeed.players.find(player => player.id === candidate.linkedPlayerId);
  const raw: RawPlayer = sourced ?? {
    id: candidate.sourceId, fullName: candidate.reported.fullName,
    birthDate: null, nationality: candidate.reported.nationality || null,
    foreignPlayerStatus: { status: "unknown", sourceReferenceId: null },
    heightCm: null, positions: [], realWorldClubId: candidate.mappedClubId, season: "2026/27",
    sourceReferences: [], stats: candidate.stats, statsContext: null,
    notes: ["Meno, klub a národnosť: používateľom potvrdený CSV podklad. Verejné zdroje štatistík zatiaľ nedoplnené."],
  };
  const review = (verifiedFields as Record<string, {
    birthDate?: { value: string; url: string; verifiedAt: string; uncertainty: string };
    positions?: { value: string[]; url: string; verifiedAt: string; uncertainty: string };
  }>)[candidate.sourceId];
  const birthDate = raw.birthDate === null ? review?.birthDate : undefined;
  const positions = raw.positions.length === 0 ? review?.positions : undefined;
  const fieldReferences = Object.entries({ birthDate, positions }).flatMap(([field, source]) =>
    source ? [{ id: `phase32-${field}`, title: source.uncertainty, url: source.url, accessedAt: source.verifiedAt, fields: [field] }] : [],
  );
  const identity = {
    ...raw, fullName: candidate.reported.fullName, realWorldClubId: candidate.mappedClubId,
    birthDate: birthDate?.value ?? raw.birthDate,
    positions: (positions?.value as Position[] | undefined) ?? raw.positions,
    sourceReferences: [...raw.sourceReferences, ...fieldReferences],
    gameEligibility: gameEligibility[candidate.sourceId as keyof typeof gameEligibility] as Player["gameEligibility"],
    sourceRosterId: candidate.sourceId, rosterConfidence: "user-confirmed" as const,
    // Preserve publicly sourced nationality on existing profiles; retain CSV spelling in the source artifact.
    captain: { selected: candidate.captainMetadata.selected, origin: candidate.captainMetadata.origin },
  };
  const official = officialStats.players.find(row => row.sourceRosterId === candidate.sourceId);
  const current = (official?.current as SeasonStats | null | undefined) ?? seasonFromRaw(identity);
  const previous = (official?.previous as SeasonStats | null | undefined) ?? null;
  return { ...identity, stats: current ? rawFromSeason(current) : identity.stats,
    statsContext: current ? { competition: `TIPOS SBL ${current.season}`,throughDate:current.throughDate,sample:`Oficiálna vzorka: ${current.gamesPlayed} zápasov; súčty, nie priemery.`,minutesPrecision:current.minutesPrecision } : identity.statsContext,
    notes: official?.current ? identity.notes.filter(note=>!note.includes("Verejn\u00e9 zdroje")) : identity.notes,
    sourceReferences: [
      ...identity.sourceReferences,
      ...(official?.current && current ? [{id:"sba-current",title:`SBA – oficiálne zápisy ${current.season}`,url:current.source,accessedAt:current.sourceDate,fields:["stats"]}] : []),
      ...(previous ? [{id:"sba-previous",title:`SBA – zápisy ${previous.season}`,url:previous.source,accessedAt:previous.sourceDate,fields:["statsPreviousSeason"]}] : []),
    ],
    statsSeason:current,statsPreviousSeason:previous };
});
const pool=identities.map(player=>({id:player.id,positions:player.positions,birthDate:player.birthDate,current:player.statsSeason,previous:player.statsPreviousSeason}));
export const playerCatalog:Player[]=identities.map((identity,index)=>{
 const performance=ratePerformance(pool[index],pool);
 const attributes=matchPlayerAttributes(identity,performance);
 const ratings={attributes,overallRating:performance.overall,potential:performance.potential};
 return {...identity,...ratings,...quotePlayer({...identity,...ratings}),performance,
  statsUnits:"totals" as const,position:identity.positions[0]??null,
  gamesPlayed:identity.statsSeason?.gamesPlayed??null,gamesAvailable:identity.statsSeason?.gamesAvailable??null,minutesPerGame:identity.statsSeason?.gamesPlayed&&identity.statsSeason.minutes!==null?identity.statsSeason.minutes/identity.statsSeason.gamesPlayed:null,
  ...Object.fromEntries((["points","assists","rebounds","steals","blocks","turnovers","FGA","FTA","FGM","threePM","FTM"] as const).map(key=>[key,identity.statsSeason?.[key]??null])),gameLogs:identity.statsSeason?.gameLogs??null,
  overall:performance.overall,isActive:true,"3PM":identity.statsSeason?.threePM??null,
  playerId:identity.id,clubId:identity.realWorldClubId,isCaptain:identity.captain.selected,
  source:identity.statsSeason?.source??null,sourceDate:identity.statsSeason?.sourceDate??null,
  confidence:performance.confidence,ratingUpdatedAt:PERFORMANCE_AS_OF,
  modelVersion:PERFORMANCE_VERSION,catalogVersion:PLAYER_CATALOG_VERSION,ratingAsOf:PERFORMANCE_AS_OF,
  morale:70,fitness:90,injuryStatus:"unknown" as const};
}).sort((a,b)=>a.id.localeCompare(b.id,"en"));
