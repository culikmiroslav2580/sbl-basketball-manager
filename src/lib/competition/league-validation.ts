import { engineVersionFor } from "../simulation/engine-version";
import { allContracts } from "../players/contract-history";
import { validAdministrative } from "../simulation/fixture-result";
import { WELLBEING } from "../../data/player-wellbeing";
import type { CampaignCareer } from "../career-state";
import { isGameDay } from "../game-calendar";
import { matchNet } from "../game-world";
import { TACTICS_OPTIONS } from "../tactics";
import { competitionId, firstRounds, gamesPerRound, leagueClubIds, leagueFixtures, leagueStandings, totalRounds } from "./league-rules";
import { POSTSEASON_RULES, postseasonView, validPostseasonStart } from "./postseason";
import { eventKinds, leagueScores, type LeagueGame, type LeagueLine, type LeagueState } from "./league-state";

const int = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const rules = (settings: Record<string, unknown> | undefined) => !!settings &&
  Object.entries(TACTICS_OPTIONS).every(([key, options]) => options.some(option => option.value === settings[key]));

function validLines(lines: LeagueLine[], ids: Set<string>, score: number,duration:number,live:boolean) {
  return Array.isArray(lines) && lines.length >= 5 && lines.length <= 12
    && new Set(lines.map(row => row?.[0])).size === lines.length
    && lines.every(row => Array.isArray(row) && row.length === (live?17:16) && ids.has(row[0])
      && int(row[1], 1, 40) && (!live || int(row[16],1,duration) && (duration!==40||row[16]===row[1])) && row.slice(2, 14).every(n => int(n, 0, 1000))
      && int(row[14], 1, 99) && int(row[15], 1, row[14])
      && row[8] <= row[9] && row[10] <= row[11] && row[12] <= row[13]
      && row[2] === 2 * row[8] + 3 * row[10] + row[12])
    && lines.reduce((n, row) => n + row[1], 0) === 200
    && (!live||lines.reduce((n,row)=>n+(row[16]??0),0)===5*duration)
    && lines.reduce((n, row) => n + row[2], 0) === score;
}

export function leagueIncome(career: Pick<CampaignCareer, "season" | "league">) {
  return competitionIncome(leagueScores(career));
}

export function competitionIncome(games: readonly {homeId: string; awayId: string; homeScore: number; awayScore: number}[]) {
  const net = new Map<string, number>();
  for (const game of games) {
    const homeWon = game.homeScore > game.awayScore;
    net.set(game.homeId, (net.get(game.homeId) ?? 0) + matchNet(homeWon, true));
    net.set(game.awayId, (net.get(game.awayId) ?? 0) + matchNet(!homeWon, false));
  }
  return net;
}

export function validLeague(career: CampaignCareer, league: LeagueState) {
  if (!league || league.version !== 1 || league.competitionId !== competitionId(career.season) || league.engineVersion !== engineVersionFor(career)
    || !career.world || !career.economy?.placement || career.simulation?.results.length !== 20
    || !isGameDay(league.startDay) || league.startDay <= career.calendar.matchDays.at(-1)!
    || !int(league.nextRound, 1, totalRounds + 1) || !Array.isArray(league.finalSeeds) || !Array.isArray(league.games)
    || league.games.length !== (league.nextRound - 1) * gamesPerRound) return false;
  const final = league.nextRound > firstRounds;
  if (final ? league.finalSeeds.length !== leagueClubIds.length || new Set(league.finalSeeds).size !== leagueClubIds.length
    || !league.finalSeeds.every(id => leagueClubIds.includes(id)) : league.finalSeeds.length !== 0) return false;
  const fixtures = leagueFixtures(career.season, league.startDay, league.finalSeeds);
  if (!isGameDay(fixtures.at(-1)!.day) || career.calendar.day < (fixtures[league.games.length - 1]?.day ?? 0)
    || career.calendar.day > (fixtures[league.games.length]?.day ?? Infinity)) return false;
  if (!validBoxScores(career,league.games.map((game,i) => ({game,fixture:fixtures[i]})))) return false;
  if (final) {
    const first = leagueScores(career, league).slice(0, firstRounds * gamesPerRound);
    if (leagueStandings(first, career.standingsSeed ?? career.careerId).some((row, index) => row.clubId !== league.finalSeeds[index])) return false;
  }
  return true;
}

export function validPostseason(career: CampaignCareer) {
  if (!validPostseasonStart(career) || !isGameDay(career.postseason!.startDay + 20 * POSTSEASON_RULES.interval)) return false;
  const view = postseasonView(career)!;
  return view.valid && career.calendar.day >= (view.played.at(-1)?.fixture.day ?? career.postseason!.startDay - POSTSEASON_RULES.interval)
    && career.calendar.day <= (view.pending[0]?.day ?? view.played.at(-1)!.fixture.day)
    && validBoxScores(career,view.played);
}

function validBoxScores(career: CampaignCareer, entries: readonly {fixture: {id:string;homeId:string;awayId:string}; game: LeagueGame}[]) {
  const rosters = new Map([career, ...career.world!.clubs].map(club => [club.clubId, new Set(allContracts(club).map(c => c.playerId))]));
  for (const {fixture,game} of entries) {
    if (!game || game.id !== fixture.id || !int(game.homeScore, 0, 5000) || !int(game.awayScore, 0, 5000)
      || game.homeScore === game.awayScore || (game.wellbeingVersion !== undefined && game.wellbeingVersion !== WELLBEING.version)) return false;
    if (game.administrative !== undefined) {
      if (game.wellbeingVersion !== WELLBEING.version || !validAdministrative(game.administrative, game.homeScore, game.awayScore) || game.duration !== 0
        || !Array.isArray(game.home) || game.home.length || !Array.isArray(game.away) || game.away.length || game.replay !== undefined) return false;
      continue;
    }
    if (!int(game.duration, 40, 80) || game.duration % 5 || !validLines(game.home, rosters.get(fixture.homeId)!, game.homeScore,game.duration,career.matchRules===2)
      || !validLines(game.away, rosters.get(fixture.awayId)!, game.awayScore,game.duration,career.matchRules===2)) return false;
    const userHome = fixture.homeId === career.clubId;
    const replay = game.replay;
    if (!!replay !== (userHome || fixture.awayId === career.clubId)) return false;
    if (!replay) continue;
    if (!rules(replay.ownSettings) || !rules(replay.opponentSettings)
      || !int(replay.teamEnergyBefore, 0, 99) || !int(replay.teamEnergyAfter, 0, replay.teamEnergyBefore)
      || !Array.isArray(replay.events) || !replay.events.length || replay.events.length > 1000) return false;
    const rows = userHome ? [game.home, game.away] : [game.away, game.home];
    const totals = rows.map(side => side.map(() => 0));
    let lastPeriod = 0, lastSecond = 0;
    const last = 3 + (game.duration - 40) / 5;
    for (const event of replay.events) {
      if (!Array.isArray(event) || event.length !== 6) return false;
      const [period, second, side, kind, points, actor] = event;
      if (!int(period, lastPeriod, Math.min(last, lastPeriod + 1)) || !int(second, 0, period < 4 ? 600 : 300)
        || (period === lastPeriod ? second < lastSecond : lastSecond !== (lastPeriod < 4 ? 600 : 300))
        || !int(side, 0, 1) || !int(kind, 0, career.matchRules===2?eventKinds.length-1:6) || !int(actor, 0, rows[side].length - 1)
        || ![[0], [0,1,2], [2], [3], [2], [0], [1], [0,1,2,3], [2,3], [3,4], [0,1,2]][kind].includes(points)) return false;
      totals[side][actor] += points;
      lastPeriod = period; lastSecond = second;
    }
    if (lastPeriod !== last || lastSecond !== (last < 4 ? 600 : 300)) return false;
    if (rows.some((side, i) => side.some((row, j) => row[2] !== totals[i][j]))) return false;
  }
  return true;
}
