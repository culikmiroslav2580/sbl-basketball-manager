import { WELLBEING } from "../../data/player-wellbeing";
import { stableHash } from "../players/ratings";
import { emptyTactics } from "../tactics";
import { simulateMatch } from "./engine";
import type { matchTeam } from "./team";
import type { MatchEvent, MatchPeriod, MatchPlayer } from "./types";

/** Identifies the unavailable side in the same orientation as the stored score. */
export type Administrative = "first" | "second" | "both";
export const reverseAdministrative = (value: Administrative) => value === "first" ? "second" : value === "second" ? "first" : value;

export function validAdministrative(value: unknown, firstScore: number, secondScore: number) {
  const wins = WELLBEING.forfeitScore;
  return firstScore === wins && secondScore === 0 && (value === "second" || value === "both")
    || firstScore === 0 && secondScore === wins && (value === "first" || value === "both");
}

export function administrativeLabel(value: Administrative) {
  return value === "both" ? "Oba kluby bez legálnej nominácie. Víťaza určil deterministický žreb."
    : "Kontumácia pre nedostupnosť hráčov.";
}

type Prepared = ReturnType<typeof matchTeam> | null;

/** Null means unable to field a team. Undefined second team is the pre-world model opponent. */
export function resolveFixture(first: Prepared, second: Prepared | undefined, seed: string) {
  const defaults = emptyTactics().settings;
  const settings = first?.settings ?? defaults;
  const opponentSettings = second?.settings ?? defaults;
  if (!first || second === null) {
    const administrative: Administrative = !first && second === null ? "both" : !first ? "first" : "second";
    const firstWins = administrative === "both" ? (stableHash(`${seed}:unavailable`) & 1) === 0 : administrative === "second";
    return { administrative, ownScore: firstWins ? WELLBEING.forfeitScore : 0, opponentScore: firstWins ? 0 : WELLBEING.forfeitScore,
      duration: 0, events: undefined as MatchEvent[] | undefined, periods: [] as MatchPeriod[], players: [] as MatchPlayer[],
      opponentPlayers: [] as MatchPlayer[], settings, opponentSettings };
  }
  const game = simulateMatch(first.participants, settings, seed, first.bonuses, undefined, second);
  return { ...game, administrative: undefined, players: first.resultRows(game.players),
    opponentPlayers: second?.resultRows(game.opponentPlayers!), settings, opponentSettings: second ? opponentSettings : undefined };
}
