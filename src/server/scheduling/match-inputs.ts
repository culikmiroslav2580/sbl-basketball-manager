import { createHash, createHmac } from "node:crypto";
import type { CampaignCareer } from "../../lib/career-state";
import { careerCatalog, withOwned } from "../../lib/players/generation";
import { cannotField } from "../../lib/players/roster";
import { repairMatchday } from "../../lib/players/campaign-actions";
import { validateTactics } from "../../lib/tactics";
import { matchTeam, type TeamInput } from "../../lib/simulation/team";
import { resolveFixture } from "../../lib/simulation/fixture-result";
import type { Player } from "../../lib/players/types";
import { MATCH_ENGINE_VERSION } from "../../lib/simulation/engine";

export type LockedTeam = { team: TeamInput; players: Player[] };
export type LockedSide = {
  snapshot: LockedTeam | null;
  default_reason: string | null;
  repair_reason: string | null;
  digest: Buffer;
};

export function digest(value: unknown): Buffer {
  const canonical = JSON.stringify(value, (_key, data: unknown) =>
    data && typeof data === "object" && !Array.isArray(data)
      ? Object.fromEntries(
          Object.entries(data).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : data,
  );
  return createHash("sha256").update(canonical).digest();
}

export function lockSide(career: CampaignCareer): LockedSide {
  const catalog = careerCatalog(career);
  if (cannotField(career.contracts, catalog)) {
    const reason = cannotField(career.contracts, catalog, true)
      ? "insufficient-eligible-roster"
      : "medical-unavailability";
    return {
      snapshot: null,
      default_reason: reason,
      repair_reason: null,
      digest: digest({ status: reason }),
    };
  }
  const validation =
    career.tactics &&
    validateTactics(
      career.tactics,
      career,
      withOwned(catalog, career.contracts),
    );
  const prepared = validation?.valid ? career : repairMatchday(career, catalog);
  const selected = new Set(prepared.confirmedMatchday);
  const contracts = prepared.contracts.filter((row) =>
    selected.has(row.playerId),
  );
  const team: TeamInput = {
    contracts,
    confirmedMatchday: prepared.confirmedMatchday,
    tactics: prepared.tactics!,
    teamEnergy: prepared.calendar.teamEnergy,
    ...(career.development && { development: career.development }),
  };
  const snapshot = {
    team,
    players: withOwned(catalog, contracts).filter((player) =>
      selected.has(player.id),
    ),
  };
  return {
    snapshot,
    default_reason: null,
    repair_reason: validation?.valid
      ? null
      : "invalid-or-missing-lineup-repaired",
    digest: digest(snapshot),
  };
}

export function simulateLocked(
  matchSecret: Buffer,
  key: {
    leagueId: string;
    seasonId: string;
    fixtureId: string;
    ruleset: string;
  },
  home: LockedSide,
  away: LockedSide,
) {
  function prepare(side: LockedSide, host: boolean) {
    const snapshot = side.snapshot;
    if (
      !digest(snapshot ?? { status: side.default_reason }).equals(side.digest)
    )
      throw new Error("Locked input digest mismatch");
    return snapshot ? matchTeam(snapshot.team, snapshot.players, host) : null;
  }
  const inputDigest = digest({
    ...key,
    engineVersion: MATCH_ENGINE_VERSION,
    home: home.digest.toString("hex"),
    away: away.digest.toString("hex"),
  });
  const seed = createHmac("sha256", matchSecret)
    .update("sbl:multiplayer:fixture:v1:")
    .update(inputDigest)
    .digest();
  const host = prepare(home, true),
    guest = prepare(away, false);
  const result = resolveFixture(host, guest, seed.toString("hex"));
  return {
    seed,
    inputDigest,
    result,
    homeEnergy: result.administrative
      ? undefined
      : host!.teamAfter(result.duration),
    awayEnergy: result.administrative
      ? undefined
      : guest!.teamAfter(result.duration),
  };
}
