import { engineVersionFor } from "../simulation/engine-version";
import type { Administrative } from "../simulation/fixture-result";
import { isGameDay } from "../game-calendar";
import type { CampaignCareer } from "../career-state";
import type { MatchEvent, MatchPlayer, MatchResult } from "../simulation/types";
import { competitionId, LEAGUE_RULES, firstRounds, leagueFixtures, leagueStandings, totalRounds, qualification, type SeasonPhase } from "./league-rules";

export type LeagueLine = [string, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number?];
export type ReplayEvent = [number, number, number, number, number, number];
export type LeagueGame = {
  id: string;
  homeScore: number;
  awayScore: number;
  duration: number;
  administrative?: Administrative;
  wellbeingVersion?: 1;
  home: LeagueLine[];
  away: LeagueLine[];
  replay?: {
    events: ReplayEvent[];
    ownSettings: MatchResult["settings"];
    opponentSettings: NonNullable<MatchResult["opponentSettings"]>;
    teamEnergyBefore: number;
    teamEnergyAfter: number;
  };
};
export type LeagueState = { version: 1; competitionId: string; engineVersion: string; startDay: number; nextRound: number; finalSeeds: string[]; games: LeagueGame[] };
type LeagueCareer = Pick<CampaignCareer, "season" | "clubId" | "careerId" | "standingsSeed" | "league">;

export function line(p:MatchPlayer):LeagueLine {
  const result:LeagueLine=[p.playerId,p.plannedMinutes,p.points,p.assists,p.rebounds,p.steals,p.blocks,p.turnovers,
    p.twoMade,p.twoAttempted,p.threeMade,p.threeAttempted,p.freeMade,p.freeAttempted,p.energyBefore,p.energyAfter];
  if(p.rotationVersion===1)result[16]=p.minutes;
  return result;
}
export const eventKinds: MatchEvent["kind"][] = ["turnover","freeThrows","two","three","putback","miss","decider","freeThrows3","andOneTwo","andOneThree","bonusThrows"];
export function leagueScores(career: Pick<LeagueCareer, "season" | "league">, league = career.league) {
  if (!league) return [];
  const fixtures = new Map(leagueFixtures(career.season, league.startDay, league.finalSeeds).map(f => [f.id, f]));
  return league.games.map(game => ({ ...fixtures.get(game.id)!, homeScore: game.homeScore, awayScore: game.awayScore }));
}

export function seasonPhase(career: LeagueCareer): SeasonPhase {
  const league = career.league;
  if (!league) return "preseason";
  if (league.nextRound <= firstRounds) return "first";
  if (league.nextRound <= totalRounds) return "final";
  return qualification(leagueStandings(leagueScores(career), career.standingsSeed ?? career.careerId).find(row => row.clubId === career.clubId)!.rank);
}

export function nextLeagueRound(career: LeagueCareer) {
  const league = career.league;
  if (!league || league.nextRound > totalRounds) return [];
  return leagueFixtures(career.season, league.startDay, league.finalSeeds).filter(f => f.round === league.nextRound);
}

export function enterLeague(career: CampaignCareer): CampaignCareer {
  if (career.league || !career.world || career.simulation?.results.length !== career.calendar.matchDays.length)
    throw new Error("Vstup do ligy je dostupný po dokončení prípravy.");
  if (!career.economy?.placement) throw new Error("Najprv pripíš odmenu za prípravu vo financiách.");
  if (!isGameDay(career.calendar.day + totalRounds * LEAGUE_RULES.gapDays)) throw new Error("Rozpis presahuje podporovaný herný kalendár.");
  return { ...career, revision: career.revision + 1, league: { version: 1, competitionId: competitionId(career.season), engineVersion: engineVersionFor(career),
    startDay: career.calendar.day + LEAGUE_RULES.gapDays, nextRound: 1, games: [], finalSeeds: [] } };
}
