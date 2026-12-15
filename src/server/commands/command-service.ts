import { createHash } from "node:crypto";
import type { CampaignCareer } from "../../lib/career-state";
import { POSITIONS } from "../../lib/players/types";
import { materializeClub } from "./league-club-state";
import {
  executeGameCommand,
  isClubAggregateCommand,
  validCommandEnvelope,
  type CommandEnvelope,
  type GameCommand,
} from "../../lib/domain/game-commands";
import { financialLedgers } from "../../lib/financial-ledger";
import {
  MandateDenied,
  minorUnits,
  type ClubScope,
  type PostgresCommandStore,
} from "./postgres-command-store";

/** Only a server adapter may construct the context and resolve a principal. */
export type ActorResolver<Context> = (
  context: Context,
) => Promise<string | null>;

type FailureCode =
  | "invalid-command"
  | "forbidden"
  | "conflict"
  | "phase-closed"
  | "rule-rejected";
export type ServerCommandResult =
  | { ok: true; requestId: string; revision: number }
  | { ok: false; code: FailureCode };

class CommandDeadlinePassed extends Error {}

const fail = (code: FailureCode): ServerCommandResult => ({ ok: false, code });
export const isUuid = (value: string) =>
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);

function digestRequest(
  clubId: string,
  envelope: CommandEnvelope,
  expectedCalendarRevision?: number,
) {
  // Sort property names recursively and preserve array order (lineup order is meaningful).
  const normalized = JSON.stringify(
    { clubId, ...envelope, expectedCalendarRevision },
    (_key, value: unknown) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value).sort(([a], [b]) =>
              a < b ? -1 : a > b ? 1 : 0,
            ),
          )
        : value,
  );
  return createHash("sha256").update(normalized).digest();
}

/**
 * Offline commands identify catalogue players. A league command selects a
 * particular owned instance for training and tactical roles.
 */
function translateOwnedPlayers(
  career: CampaignCareer,
  command: GameCommand,
): GameCommand | null {
  if (command.type !== "submitLineup" && command.type !== "setTrainingPlan")
    return command;
  const owned = new Map(
    career.contracts.flatMap((row) =>
      row.instance ? [[row.instance.id, row.playerId] as const] : [],
    ),
  );
  const tactics = command.type === "submitLineup" ? command.tactics : undefined;
  const references = tactics
    ? [
        ...command.playerIds,
        ...Object.values(tactics.starters),
        ...tactics.rotation.map((row) => row.playerId),
      ]
    : command.playerIds;
  if (references.some((reference) => !owned.has(reference))) return null;

  const playerIds = command.playerIds.map((reference) => owned.get(reference)!);
  if (!tactics) return { ...command, playerIds };
  return {
    type: "submitLineup",
    playerIds,
    tactics: {
      ...tactics,
      starters: Object.fromEntries(
        POSITIONS.map((position) => [
          position,
          owned.get(tactics.starters[position])!,
        ]),
      ) as typeof tactics.starters,
      rotation: tactics.rotation.map((row) => ({
        ...row,
        playerId: owned.get(row.playerId)!,
      })),
    },
  };
}

export class CommandService<Context> {
  constructor(
    private readonly store: Pick<PostgresCommandStore, "transaction">,
    private readonly resolveActor: ActorResolver<Context>,
  ) {}

  async execute(
    context: Context,
    scope: ClubScope,
    input: unknown,
  ): Promise<ServerCommandResult> {
    const actorId = await this.resolveActor(context);
    if (
      !actorId ||
      !isUuid(actorId) ||
      !isUuid(scope.leagueId) ||
      !isUuid(scope.clubId)
    )
      return fail("forbidden");
    if (!input || typeof input !== "object") return fail("invalid-command");
    const { expectedCalendarRevision, ...envelopeInput } = input as Record<
      string,
      unknown
    >;
    if (
      !validCommandEnvelope(envelopeInput) ||
      envelopeInput.requestId.includes("\0") ||
      envelopeInput.expectedRevision >= Number.MAX_SAFE_INTEGER ||
      !isClubAggregateCommand(envelopeInput.command) ||
      (Object.hasOwn(input, "expectedCalendarRevision") &&
        (typeof expectedCalendarRevision !== "number" ||
          !Number.isSafeInteger(expectedCalendarRevision) ||
          expectedCalendarRevision < 0))
    )
      return fail("invalid-command");
    const calendarRevision = expectedCalendarRevision as number | undefined;
    const envelope = structuredClone(envelopeInput);
    const target = {
      actorId,
      leagueId: scope.leagueId.toLowerCase(),
      clubId: scope.clubId.toLowerCase(),
    };
    const digest = digestRequest(target.clubId, envelope, calendarRevision);

    try {
      return await this.store.transaction(target, async (transaction) => {
        const receipt = await transaction.receipt(envelope.requestId);
        if (receipt) {
          if (
            receipt.club_id !== target.clubId ||
            receipt.expected_calendar_revision !==
              (calendarRevision === undefined
                ? null
                : String(calendarRevision)) ||
            !receipt.input_digest.equals(digest)
          )
            return fail("conflict");
          if (receipt.result_code !== "committed")
            throw new Error("Unexpected command receipt result");
          return {
            ok: true,
            requestId: envelope.requestId,
            revision: Number(receipt.committed_revision),
          };
        }

        // A pre-upgrade envelope may replay its existing receipt, but can no
        // longer execute against the league aggregate.
        if (calendarRevision === undefined) return fail("invalid-command");
        const loaded = await transaction.load();
        if (!loaded) return fail("forbidden");
        const { source: stored, competition } = loaded;
        if (!["preparation","league","postseason"].includes(stored.phase) || !stored.season_id)
          return fail("phase-closed");
        if (
          stored.calendar_revision !== String(calendarRevision) ||
          stored.club_revision !== String(envelope.expectedRevision)
        )
          return fail("conflict");

        if (await transaction.deadlinePassed(stored.season_id)) return fail("phase-closed");
        const sport = competition?.sport;
        const state = materializeClub(stored, sport);
        const command = translateOwnedPlayers(state, envelope.command);
        if (!command) return fail("rule-rejected");
        const result = executeGameCommand(
          state,
          { ...envelope, command },
          {
            actorId: target.actorId,
            careerId: state.careerId,
            clubId: state.clubId,
            role: "manager",
          },
          "league-club",
        );
        if (!result.ok) return fail(result.code);

        const prior = new Set(
          financialLedgers(state, sport)
            .get(state.clubId)
            ?.entries.map((row) => row.id),
        );
        const entries = (
          financialLedgers(result.state, sport).get(state.clubId)?.entries ?? []
        ).filter((row) => !prior.has(row.id));
        if (
          entries.some(
            (row) =>
              envelope.command.type !== "signPlayer" ||
              row.category !== "playerSigning" ||
              row.direction !== "expense" ||
              row.day !== state.calendar.day,
          ) ||
          entries.reduce(
            (sum, row) => sum - minorUnits(row.amountEUR),
            BigInt(0),
          ) !== minorUnits(result.state.budgetEur - state.budgetEur)
        ) {
          throw new Error(
            "Command cash does not reconcile with the domain ledger",
          );
        }
        if (await transaction.deadlinePassed(stored.season_id)) return fail("phase-closed");
        await transaction.save(envelope, digest, calendarRevision, {
          state: result.state,
          entries,
          events: result.events,
          seasonId: stored.season_id,
        });
        // Persistence may wait on the database. If the cutoff passed during
        // that wait, roll back the state, ledger, receipt and outbox together.
        if (await transaction.deadlinePassed(stored.season_id))
          throw new CommandDeadlinePassed();
        return {
          ok: true,
          requestId: envelope.requestId,
          revision: result.revision,
        };
      });
    } catch (error) {
      if (error instanceof CommandDeadlinePassed) return fail("phase-closed");
      if (error instanceof MandateDenied) return fail("forbidden");
      throw error;
    }
  }
}
