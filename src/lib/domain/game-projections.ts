import type { CampaignCareer } from "../career-state";
import { commercialCompetition } from "../commercial-fixtures";
import { seasonPhase } from "../competition/league-state";
import { financialLedgers, type LedgerCategory } from "../financial-ledger";
import { financialSummary } from "../players/economy";
import { careerCatalog, resolveContractPlayer } from "../players/generation";
import { instanceOverall } from "../players/instances";
import type { Position } from "../players/types";
import { evaluate, latest } from "../scouting";
import { academyRoster } from "../youth-academy";

export type PublicLeagueProjection = {
  season: string;
  day: number;
  phase: ReturnType<typeof seasonPhase>;
  championClubId: string | null;
  standings: { clubId: string; rank: number }[];
  results: {
    homeClubId: string;
    awayClubId: string;
    day: number;
    phase: string;
    winnerClubId: string;
    administrative: boolean;
    homeScore: number;
    awayScore: number;
  }[];
};
export type OwnRosterProjection = {
  revision: number;
  players: {
    reference: string;
    name: string;
    positions: Position[];
    overall: number | null;
    fitness: number;
    injured: boolean;
    academyGraduate: boolean;
  }[];
};
export type OwnFinanceProjection = {
  revision: number;
  cashEUR: number;
  availableEUR: number;
  committedPlayerWagesEUR: number;
  committedStaffWagesEUR: number;
  unpaidWagesEUR: number;
  recentEntries: {
    day: number;
    category: LedgerCategory;
    direction: "income" | "expense";
    amountEUR: number;
  }[];
};
export type ScoutingEstimateProjection = {
  reference: string;
  name: string;
  positions: Position[];
  overallEstimate: number;
  potentialEstimate: { lower: number; upper: number };
  reportDay: number | null;
};

/** Scope and reference mapping are established by a trusted adapter after access checks. */
export type ClubReadScope = { careerId: string; clubId: string };
export type PublicReference = (internalId: string) => string;

function ownScope(state: CampaignCareer, scope: ClubReadScope) {
  return scope.careerId === state.careerId && scope.clubId === state.clubId;
}

/** Call only after league visibility or membership is checked. */
export function projectPublicLeague(
  state: CampaignCareer,
): PublicLeagueProjection {
  const league = commercialCompetition(state);
  // Commercial fixtures identify participants, while the result stores retain the scores.
  const scores = new Map<string, [number, number]>();
  for (const row of state.simulation?.results ?? [])
    scores.set(
      row.fixtureId,
      row.home
        ? [row.ownScore, row.opponentScore]
        : [row.opponentScore, row.ownScore],
    );
  for (const row of [
    ...(state.world?.games ?? []),
    ...(state.league?.games ?? []),
    ...(state.postseason?.games ?? []),
  ])
    scores.set(row.id, [row.homeScore, row.awayScore]);
  return {
    season: state.season,
    day: state.calendar.day,
    phase: seasonPhase(state),
    championClubId: league.champion ?? null,
    standings: Array.from(league.ranks, ([clubId, rank]) => ({ clubId, rank })),
    results: league.fixtures.flatMap((row) => {
      const score = scores.get(row.id);
      return score
        ? [
            {
              day: row.day,
              phase: row.phase,
              homeClubId: row.homeId,
              awayClubId: row.awayId,
              winnerClubId: row.winner,
              administrative: row.administrative,
              homeScore: score[0],
              awayScore: score[1],
            },
          ]
        : [];
    }),
  };
}

export function projectOwnRoster(
  state: CampaignCareer,
  scope: ClubReadScope,
  publicReference: PublicReference,
): OwnRosterProjection | null {
  if (!ownScope(state, scope)) return null;
  return {
    revision: state.revision,
    players: state.contracts.map((row) => {
      const source = resolveContractPlayer(row);
      return {
        reference: publicReference(row.instance?.id ?? row.playerId),
        name: row.fullName,
        positions: [...(source?.positions ?? [])],
        overall: row.instance
          ? instanceOverall(row.instance)
          : (source?.overallRating ?? null),
        fitness: row.fitness,
        injured: row.injuryStatus === "injured",
        academyGraduate: !!row.academyOrigin,
      };
    }),
  };
}

export function projectOwnFinances(
  state: CampaignCareer,
  scope: ClubReadScope,
): OwnFinanceProjection | null {
  if (!ownScope(state, scope)) return null;
  const totals = financialSummary(state);
  return {
    revision: state.revision,
    cashEUR: totals.cashEUR,
    availableEUR: totals.uncommittedCashEUR,
    committedPlayerWagesEUR: totals.committedWagesEUR,
    committedStaffWagesEUR: totals.staffCommittedWagesEUR,
    unpaidWagesEUR: totals.unpaidWagesEUR,
    recentEntries: (financialLedgers(state).get(state.clubId)?.entries ?? [])
      .slice(-50)
      .map(({ day, category, direction, amountEUR }) => ({
        day,
        category,
        direction,
        amountEUR,
      })),
  };
}

export function projectScoutingEstimate(
  state: CampaignCareer,
  scope: ClubReadScope,
  playerId: string,
  publicReference: PublicReference,
): ScoutingEstimateProjection | null {
  if (!ownScope(state, scope)) return null;
  const player = playerId.startsWith("youth1:")
    ? academyRoster(state).find((row) => row.profile.id === playerId)?.profile
    : careerCatalog(state).find((row) => row.id === playerId);
  if (!player) return null;
  const report = latest(state, playerId);
  const estimate =
    report?.report ?? evaluate(player, state.clubId, state.calendar.day);
  return {
    reference: publicReference(player.id),
    name: player.fullName,
    positions: [...player.positions],
    overallEstimate: estimate.overall,
    potentialEstimate: { lower: estimate.low, upper: estimate.high },
    reportDay: report?.due ?? null,
  };
}
