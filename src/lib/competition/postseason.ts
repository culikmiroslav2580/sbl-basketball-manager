import type { CampaignCareer } from "../career-state";
import { LEAGUE_RULES, leagueStandings, totalRounds } from "./league-rules";
import { leagueScores, type LeagueGame } from "./league-state";

export const POSTSEASON_RULES = { version: 1, interval: 3, quarterfinal: 3, semifinal: 4, final: 4 } as const;
export type PlayoffStage = "play-in" | "quarterfinal" | "semifinal" | "final";
export const playoffLabels: Record<PlayoffStage,string> = {
  "play-in": "Play-in", quarterfinal: "Štvrťfinále", semifinal: "Semifinále", final: "Finále",
};
export type Postseason = { version: 1; startDay: number; games: LeagueGame[] };
export type PlayoffFixture = { id: string; round: number; day: number; homeId: string; awayId: string; stage: PlayoffStage; seriesId: string };
type Entry = { fixture: PlayoffFixture; game: LeagueGame };
type Series = { id: string; stage: PlayoffStage; teams: [string,string]; target: number; wins: [number,number]; games: Entry[]; winner?: string };
type Career = Pick<CampaignCareer,"careerId"|"standingsSeed"|"season"|"clubId"|"league"|"postseason">;

export function playoffBracket(seeds: string[], prefix: string, startDay: number, games: readonly LeagueGame[]) {
  const rank = new Map(seeds.map((id,i) => [id,i+1]));
  const series: Series[] = [], played: Entry[] = [];
  let day = startDay, index = 0, pending: PlayoffFixture[] = [], valid = true;
  function make(stage: PlayoffStage, key: string, a: string, b: string): Series {
    const teams: [string,string] = rank.get(a)! < rank.get(b)! ? [a,b] : [b,a];
    const row: Series = { id: `${prefix}:${stage}:${key}`, stage, teams,
      target: stage === "play-in" ? 1 : POSTSEASON_RULES[stage], wins: [0,0], games: [] };
    series.push(row);
    return row;
  }
  function stage(rows: Series[]) {
    for (let round = 1; rows.some(row => !row.winner); round++, day += POSTSEASON_RULES.interval) {
      const active = rows.filter(row => !row.winner);
      const fixtures = active.map(row => {
        const [homeId,awayId] = round % 2 ? row.teams : [...row.teams].reverse();
        return { id: `${row.id}:${round}:${homeId}:${awayId}`, round, day, homeId, awayId, stage: row.stage, seriesId: row.id };
      });
      if (index === games.length) { pending = fixtures; return false; }
      if (index + fixtures.length > games.length) { valid = false; return false; }
      for (const [i,fixture] of fixtures.entries()) {
        const game = games[index++];
        if (game?.id !== fixture.id || game.homeScore === game.awayScore
          || !Number.isInteger(game.homeScore) || !Number.isInteger(game.awayScore)) { valid = false; return false; }
        const row = active[i];
        const winner = game.homeScore > game.awayScore ? fixture.homeId : fixture.awayId;
        const entry = { fixture, game };
        played.push(entry);
        row.games.push(entry);
        if (++row.wins[row.teams[0] === winner ? 0 : 1] === row.target) row.winner = winner;
      }
    }
    return true;
  }
  const upper = make("play-in","upper",seeds[6],seeds[7]);
  const lower = make("play-in","lower",seeds[8],seeds[9]);
  let champion: string | undefined, runnerUp: string | undefined, third: string | undefined;
  const loser = (row: Series) => row.teams.find(id => id !== row.winner)!;
  if (stage([upper,lower])) {
    const last = make("play-in","last",loser(upper),lower.winner!);
    if (stage([last])) {
      const quarters = [
        make("quarterfinal","q1",seeds[0],last.winner!), make("quarterfinal","q2",seeds[3],seeds[4]),
        make("quarterfinal","q3",seeds[1],upper.winner!), make("quarterfinal","q4",seeds[2],seeds[5]),
      ];
      if (stage(quarters)) {
        const semis = [make("semifinal","s1",quarters[0].winner!,quarters[1].winner!), make("semifinal","s2",quarters[2].winner!,quarters[3].winner!)];
        if (stage(semis)) {
          third = semis.map(loser).sort((a,b) => rank.get(a)!-rank.get(b)!)[0];
          const final = make("final","title",semis[0].winner!,semis[1].winner!);
          if (stage([final])) { champion = final.winner; runnerUp = loser(final); }
        }
      }
    }
  }
  return { rank, series, played, pending, champion, runnerUp, third, valid: valid && index === games.length };
}

export function postseasonView(career: Career) {
  if (!career.postseason || !career.league) return null;
  const seeds = leagueStandings(leagueScores(career),career.standingsSeed ?? career.careerId).map(row => row.clubId);
  return playoffBracket(seeds,`${career.league.competitionId}:postseason:v${POSTSEASON_RULES.version}`,career.postseason.startDay,career.postseason.games);
}

export function enterPostseason(career: CampaignCareer): CampaignCareer {
  if (career.postseason || career.league?.nextRound !== totalRounds + 1)
    throw new Error("Play-in sa otvorí po dokončení základnej časti.");
  const startDay = career.calendar.day + POSTSEASON_RULES.interval;
  // Reserve the largest possible schedule in the four-digit virtual calendar.
  if (startDay + 20 * POSTSEASON_RULES.interval > Date.parse("9999-12-31") / 86400000)
    throw new Error("Vyraďovacia časť presahuje podporovaný kalendár.");
  return { ...career, revision: career.revision + 1, postseason: { version: 1, startDay, games: [] } };
}

export function validPostseasonStart(career: CampaignCareer) {
  const state = career.postseason;
  return !!state && state.version === POSTSEASON_RULES.version && Array.isArray(state.games)
    && state.games.length <= 44 && career.league?.nextRound === totalRounds + 1
    && Number.isInteger(state.startDay) && state.startDay >= career.league.startDay + (totalRounds-1)*LEAGUE_RULES.gapDays + POSTSEASON_RULES.interval;
}

export function eliminated(view: NonNullable<ReturnType<typeof postseasonView>>, clubId: string) {
  if (view.rank.get(clubId) === 11) return true;
  return view.series.some(row => row.teams.includes(clubId) && row.winner && row.winner !== clubId
    && !row.id.endsWith(":upper"));
}

export const postseasonDayId = (fixture: PlayoffFixture) => `${fixture.id}:ai-day`;
