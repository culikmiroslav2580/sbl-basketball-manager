import { createHash } from "node:crypto";
import { parseCampaign } from "../../lib/career-state";
import {
  executeGameCommand,
  validCommandEnvelope,
  type CommandEnvelope,
} from "../../lib/domain/game-commands";
import { financialLedgers } from "../../lib/financial-ledger";
import { financialSummary } from "../../lib/players/economy";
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

const fail = (code: FailureCode): ServerCommandResult => ({ ok: false, code });
const uuid = (value: string) =>
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);

function digestRequest(clubId: string, envelope: CommandEnvelope) {
  // Sort property names recursively and preserve array order (lineup order is meaningful).
  const normalized = JSON.stringify(
    { clubId, ...envelope },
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
      !uuid(actorId) ||
      !uuid(scope.leagueId) ||
      !uuid(scope.clubId)
    )
      return fail("forbidden");
    if (
      !validCommandEnvelope(input) ||
      input.requestId.includes("\0") ||
      input.expectedRevision >= Number.MAX_SAFE_INTEGER ||
      !["signPlayer", "submitLineup", "setTrainingPlan"].includes(
        input.command.type,
      )
    ) {
      return fail("invalid-command");
    }
    const envelope = structuredClone(input);
    const target = {
      actorId,
      leagueId: scope.leagueId.toLowerCase(),
      clubId: scope.clubId.toLowerCase(),
    };
    const digest = digestRequest(target.clubId, envelope);

    try {
      return await this.store.transaction(target, async (transaction) => {
        const receipt = await transaction.receipt(envelope.requestId);
        if (receipt) {
          if (
            receipt.club_id !== target.clubId ||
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

        const stored = await transaction.load();
        if (!stored) return fail("forbidden");
        if (stored.phase !== "preparation" || stored.season_status !== "active")
          return fail("phase-closed");
        const state = parseCampaign(JSON.stringify(stored.state));
        if (
          !state?.world ||
          !state.payroll ||
          !state.commercial ||
          state.transferStartDay === undefined
        ) {
          throw new Error("Invalid authoritative command snapshot");
        }
        const label = `${stored.first_year}/${String(stored.first_year + 1).slice(-2)}`;
        if (
          state.calendar.day !== stored.virtual_day ||
          state.season !== label ||
          state.league ||
          state.postseason
        ) {
          throw new Error("Command snapshot does not match the pilot calendar");
        }
        if (state.revision !== envelope.expectedRevision)
          return fail("conflict");

        const result = executeGameCommand(state, envelope, {
          ...target,
          careerId: state.careerId,
          clubId: state.clubId,
          role: "manager",
        });
        if (!result.ok) return fail(result.code);

        const prior = new Set(
          financialLedgers(state)
            .get(state.clubId)
            ?.entries.map((row) => row.id),
        );
        const entries = (
          financialLedgers(result.state).get(state.clubId)?.entries ?? []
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
        const finance = financialSummary(result.state);
        await transaction.save(envelope, digest, {
          state: result.state,
          entries,
          events: result.events,
          seasonId: stored.season_id,
          reservedMinor: minorUnits(
            finance.committedWagesEUR + finance.staffCommittedWagesEUR,
          ).toString(),
          arrearsMinor: minorUnits(finance.unpaidWagesEUR).toString(),
        });
        return {
          ok: true,
          requestId: envelope.requestId,
          revision: result.revision,
        };
      });
    } catch (error) {
      if (error instanceof MandateDenied) return fail("forbidden");
      throw error;
    }
  }
}
