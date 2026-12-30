import { competitiveAssessment } from "../players/competitive-offers";
import { draftMarket, validExclusiveOwnership } from "../players/market-ownership";
import { CLUB_UPGRADES, type UpgradeId } from "../../data/club-upgrades";
import { initializeWorld, type CampaignCareer } from "../career-state";
import { activateEconomyRules } from "../economy-version";
import {
  buyPromotion,
  initializeCommercial,
  setTicketPrice,
  signSponsor,
} from "../commercial";
import { initializeAccounting } from "../payroll";
import { initializeTransfers, transactContract, executeClubTransfer } from "../players/transfers";
import { careerCatalog, careerRosterCatalog } from "../players/generation";
import { MATCHDAY_RULES } from "../players/roster";
import { marketCatalog } from "../players/market-rounds";
import {
  confirmMatchday,
  repairMatchday,
  signPlayer,
} from "../players/campaign-actions";
import { assignTraining } from "../players/training";
import {
  validAssignment,
  type TrainingAssignment,
} from "../players/training-state";
import { advanceGameTime, type AdvanceMode } from "../daily-events";
import { playNextMatch } from "../simulation/campaign";
import { isTacticsPlan, saveTactics, type TacticsPlan } from "../tactics";
import { acknowledge, hireScout, orderReport, watch } from "../scouting";
import { assignAcademyTraining } from "../youth-academy";
import { graduatePlayer } from "../academy-graduation";
import { purchaseUpgrade } from "../club-development";
import { hireCoach } from "../coaching-staff";
import { settleCompletedTournament } from "../club-economy";
import { enterLeague } from "../competition/league-state";
import { enterPostseason } from "../competition/postseason";
import { finishPostseason } from "../competition/postseason-actions";
import { rollSeason } from "../competition/season-rollover";

export type GameCommand =
  | { type: "signPlayer"; playerId: string; wagePremium?: number }
  | { type: "promoteAcademyPlayer"; playerId: string }
  | { type: "clubTransfer"; sellerId: string; buyerId: string; playerId: string; expectedPrice: number; offeredPrice?:number }
  | { type: "submitLineup"; playerIds: string[]; tactics?: TacticsPlan }
  | { type: "saveTactics"; tactics: TacticsPlan }
  | {
      type: "setTrainingPlan";
      playerIds: string[];
      assignment: TrainingAssignment | null;
    }
  | {
      type: "setAcademyTraining";
      playerId: string;
      assignment: TrainingAssignment;
    }
  | { type: "acceptTransferOffer"; instanceId: string; offerId: string }
  | {
      type: "manageContract";
      instanceId: string;
      action: "list" | "withdraw" | "release";
      value?: never;
    }
  | {
      type: "manageContract";
      instanceId: string;
      action: "reject";
      value: string;
    }
  | {
      type: "manageContract";
      instanceId: string;
      action: "extend";
      value: number;
    }
  | { type: "startScouting"; playerId: string; scoutId: string; level: number }
  | { type: "watchPlayer"; playerId: string; note: string; priority: number }
  | { type: "hireScout" | "hireCoach"; staffId: string }
  | { type: "advanceGameDay"; mode: AdvanceMode }
  | { type: "playFixture"; fixtureId: string }
  | { type: "purchaseUpgrade"; upgradeId: UpgradeId; expectedLevel: number }
  | { type: "setTicketPrice"; price: number }
  | { type: "signSponsor"; sponsorId: string }
  | {
      type:
        | "repairLineup"
        | "markScoutingRead"
        | "buyPromotion"
        | "claimTournamentPrize"
        | "enterLeague"
        | "enterPostseason"
        | "finishPostseason"
        | "rolloverSeason";
    };

export type CommandEnvelope = {
  version: 1;
  requestId: string;
  expectedRevision: number;
  command: GameCommand;
};

/** Trusted context supplied by the adapter. These fields are never read from the command. */
export type CommandAuthority = {
  actorId: string;
  careerId: string;
  clubId: string;
  role: "local" | "manager" | "scheduler";
};

export type DomainEvent =
  | {
      type: "commandApplied";
      command: GameCommand["type"];
      clubId: string;
      revision: number;
    }
  | { type: "calendarAdvanced"; fromDay: number; toDay: number }
  | { type: "seasonChanged"; previousSeason: string; season: string }
  | { type: "fixturesResolved"; fixtureIds: string[] }
  | { type: "clubCashChanged"; clubId: string; differenceEUR: number };

export type CommandFailure = {
  ok: false;
  code: "invalid-command" | "forbidden" | "conflict" | "rule-rejected";
  message: string;
};
export type CommandResult =
  | CommandFailure
  | {
      ok: true;
      requestId: string;
      revision: number;
      state: CampaignCareer;
      events: DomainEvent[];
    };

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const keys = (value: object, allowed: readonly string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));
const id = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 512;
const integer = (
  value: unknown,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= min &&
  value <= max;
const ids = (value: unknown, max: number) =>
  Array.isArray(value) && value.length <= max && Array.from(value).every(id);
const assignment = (value: unknown) =>
  validAssignment(value) && keys(value, ["plan", "intensity"]);
const tactics = (value: unknown) =>
  isTacticsPlan(value) &&
  keys(value, ["version", "starters", "rotation", "settings"]) &&
  keys(value.settings, ["tempo", "offense", "defense", "intensity"]) &&
  Object.values(value.starters).every(id) &&
  Array.from(value.rotation).every(
    (row) => row && id(row.playerId) && keys(row, ["playerId", "minutes"]),
  );

function validCommand(value: unknown): value is GameCommand {
  if (!record(value)) return false;
  const has = (...fields: string[]) => keys(value, ["type", ...fields]);
  switch (value.type) {
    case "signPlayer":
      return has("playerId","wagePremium") && id(value.playerId) && (value.wagePremium===undefined || typeof value.wagePremium==="number" && Number.isInteger(value.wagePremium) && value.wagePremium>=0 && value.wagePremium<=30);
    case "clubTransfer":
      return has("sellerId","buyerId","playerId","expectedPrice","offeredPrice") && id(value.sellerId) && id(value.buyerId) && id(value.playerId) && typeof value.expectedPrice==="number" && Number.isSafeInteger(value.expectedPrice) && value.expectedPrice>0 && (value.offeredPrice===undefined||typeof value.offeredPrice==="number"&&Number.isSafeInteger(value.offeredPrice)&&value.offeredPrice>=100&&value.offeredPrice%100===0);
    case "promoteAcademyPlayer":
      return has("playerId") && id(value.playerId);
    case "submitLineup":
      return (
        has("playerIds", "tactics") &&
        ids(value.playerIds, MATCHDAY_RULES.maximumPlayers) &&
        (value.tactics === undefined || tactics(value.tactics))
      );
    case "saveTactics":
      return has("tactics") && tactics(value.tactics);
    case "setTrainingPlan":
      return (
        has("playerIds", "assignment") &&
        ids(value.playerIds, 512) &&
        (value.assignment === null || assignment(value.assignment))
      );
    case "setAcademyTraining":
      return (
        has("playerId", "assignment") &&
        id(value.playerId) &&
        assignment(value.assignment)
      );
    case "acceptTransferOffer":
      return (
        has("instanceId", "offerId") &&
        id(value.instanceId) &&
        id(value.offerId)
      );
    case "manageContract":
      if (!id(value.instanceId) || !has("instanceId", "action", "value"))
        return false;
      switch (value.action) {
        case "list":
        case "withdraw":
        case "release":
          return value.value === undefined;
        case "reject":
          return id(value.value);
        case "extend":
          return integer(value.value, 1);
        default:
          return false;
      }
    case "startScouting":
      return (
        has("playerId", "scoutId", "level") &&
        id(value.playerId) &&
        id(value.scoutId) &&
        integer(value.level, 0, 2)
      );
    case "watchPlayer":
      return (
        has("playerId", "note", "priority") &&
        id(value.playerId) &&
        typeof value.note === "string" &&
        value.note.length <= 500 &&
        integer(value.priority, 0, 3)
      );
    case "hireScout":
    case "hireCoach":
      return has("staffId") && id(value.staffId);
    case "advanceGameDay":
      return has("mode") && (value.mode === "day" || value.mode === "event");
    case "playFixture":
      return has("fixtureId") && id(value.fixtureId);
    case "purchaseUpgrade":
      return (
        has("upgradeId", "expectedLevel") &&
        CLUB_UPGRADES.some((row) => row.id === value.upgradeId) &&
        integer(value.expectedLevel, 0, 5)
      );
    case "setTicketPrice":
      return has("price") && integer(value.price, 0);
    case "signSponsor":
      return has("sponsorId") && id(value.sponsorId);
    case "repairLineup":
    case "markScoutingRead":
    case "buyPromotion":
    case "claimTournamentPrize":
    case "enterLeague":
    case "enterPostseason":
    case "finishPostseason":
    case "rolloverSeason":
      return has();
    default:
      return false;
  }
}

export function validCommandEnvelope(value: unknown): value is CommandEnvelope {
  return (
    record(value) &&
    keys(value, ["version", "requestId", "expectedRevision", "command"]) &&
    value.version === 1 &&
    id(value.requestId) &&
    integer(value.expectedRevision, 0) &&
    validCommand(value.command)
  );
}

export function prepareClubForCommands(state: CampaignCareer) {
  return initializeTransfers(initializeCommercial(initializeAccounting(activateEconomyRules(state))));
}

export function isClubAggregateCommand(command: GameCommand) {
  return command.type === "signPlayer" || command.type === "submitLineup" || command.type === "setTrainingPlan";
}

export function prepareCareerForCommands(state: CampaignCareer) {
  return initializeTransfers(
    initializeCommercial(
      initializeAccounting(initializeWorld(activateEconomyRules(state))),
    ),
  );
}

function apply(state: CampaignCareer, command: GameCommand): CampaignCareer {
  const day = state.calendar.day;
  switch (command.type) {
    case "signPlayer": {
      const player = careerCatalog(state).find(
        (row) => row.id === command.playerId,
      );
      if (!player) throw new Error("Hráč nie je dostupný v tejto kariére.");
      const priced=marketCatalog(state, [player])[0];
      if(!draftMarket(state))return signPlayer(state,priced);
      const wagePremium=command.wagePremium??0;
      const assessment=competitiveAssessment(state,priced,wagePremium);
      if(!assessment.allowed)throw new Error(assessment.reasons.join(" "));
      return signPlayer(state,priced,undefined,{wagePremium});
    }
    case "clubTransfer":
      if(command.sellerId!==state.clubId&&command.buyerId!==state.clubId)throw new Error("Prestup sa musí týkať tvojho klubu.");
      return executeClubTransfer(state,command.sellerId,command.buyerId,command.playerId,command.expectedPrice,command.offeredPrice);
    case "submitLineup": {
      const catalog = careerCatalog(state);
      const nominated = confirmMatchday(state, command.playerIds, catalog);
      return command.tactics
        ? {
            ...saveTactics(nominated, command.tactics, catalog),
            revision: nominated.revision,
          }
        : nominated;
    }
    case "saveTactics":
      return saveTactics(state, command.tactics, careerRosterCatalog(state));
    case "repairLineup":
      return repairMatchday(state, careerCatalog(state));
    case "setTrainingPlan":
      return assignTraining(state, command.playerIds, command.assignment);
    case "setAcademyTraining":
      return assignAcademyTraining(state, command.playerId, command.assignment);
    case "acceptTransferOffer":
      return transactContract(
        state,
        command.instanceId,
        "accept",
        command.offerId,
      );
    case "manageContract":
      return transactContract(
        state,
        command.instanceId,
        command.action,
        command.value,
      );
    case "startScouting":
      return orderReport(
        state,
        command.playerId,
        command.scoutId,
        command.level,
        day,
      );
    case "watchPlayer":
      return watch(state, command.playerId, command.note, command.priority);
    case "markScoutingRead":
      return acknowledge(state);
    case "hireScout":
      return hireScout(state, command.staffId, day);
    case "hireCoach":
      return hireCoach(state, command.staffId, day);
    case "promoteAcademyPlayer":
      return graduatePlayer(state, command.playerId, day);
    case "advanceGameDay":
      return advanceGameTime(state, command.mode);
    case "playFixture":
      return playNextMatch(state, command.fixtureId, careerCatalog(state));
    case "purchaseUpgrade":
      return purchaseUpgrade(state, command.upgradeId, command.expectedLevel);
    case "setTicketPrice":
      return setTicketPrice(state, command.price);
    case "signSponsor":
      return signSponsor(state, command.sponsorId);
    case "buyPromotion":
      return buyPromotion(state);
    case "claimTournamentPrize":
      return settleCompletedTournament(state);
    case "enterLeague":
      return enterLeague(state);
    case "enterPostseason":
      return enterPostseason(state);
    case "finishPostseason":
      return finishPostseason(state);
    case "rolloverSeason":
      return rollSeason(state);
  }
}

function observedEvents(
  previous: CampaignCareer,
  next: CampaignCareer,
  command: GameCommand["type"],
): DomainEvent[] {
  const events: DomainEvent[] = [
    {
      type: "commandApplied",
      command,
      revision: next.revision,
      clubId: next.clubId,
    },
  ];
  if (next.calendar.day !== previous.calendar.day)
    events.push({
      type: "calendarAdvanced",
      fromDay: previous.calendar.day,
      toDay: next.calendar.day,
    });
  if (next.season !== previous.season)
    events.push({
      type: "seasonChanged",
      previousSeason: previous.season,
      season: next.season,
    });
  if (command === "playFixture" || command === "finishPostseason") {
    const fixtureIds = [
      ...(next.simulation?.results
        .slice(previous.simulation?.results.length ?? 0)
        .map((row) => row.fixtureId) ?? []),
      ...(next.world?.games
        .slice(previous.world?.games.length ?? 0)
        .map((row) => row.id) ?? []),
      ...(next.league?.games
        .slice(previous.league?.games.length ?? 0)
        .map((row) => row.id) ?? []),
      ...(next.postseason?.games
        .slice(previous.postseason?.games.length ?? 0)
        .map((row) => row.id) ?? []),
    ];
    if (fixtureIds.length)
      events.push({ type: "fixturesResolved", fixtureIds });
  }
  const priorCash = new Map(
    [previous, ...(previous.world?.clubs ?? [])].map((team) => [
      team.clubId,
      team.budgetEur,
    ]),
  );
  for (const team of [next, ...(next.world?.clubs ?? [])]) {
    const differenceEUR =
      team.budgetEur - (priorCash.get(team.clubId) ?? team.budgetEur);
    if (differenceEUR)
      events.push({
        type: "clubCashChanged",
        clubId: team.clubId,
        differenceEUR,
      });
  }
  return events;
}

const scheduled = new Set<GameCommand["type"]>([
  "advanceGameDay",
  "playFixture",
  "enterLeague",
  "enterPostseason",
  "finishPostseason",
  "rolloverSeason",
  "claimTournamentPrize",
]);

export function executeGameCommand(
  previous: CampaignCareer,
  envelope: unknown,
  authority: CommandAuthority,
  scope: "career" | "league-club" = "career",
): CommandResult {
  if (!validCommandEnvelope(envelope) || (scope === "league-club" && !isClubAggregateCommand(envelope.command)))
    return {
      ok: false,
      code: "invalid-command",
      message: "Neplatný herný príkaz.",
    };
  const { command, requestId, expectedRevision } = envelope;
  if (
    !id(authority.actorId) ||
    authority.careerId !== previous.careerId ||
    authority.clubId !== previous.clubId ||
    (authority.role !== "local" &&
      authority.role !==
        (scheduled.has(command.type) ? "scheduler" : "manager"))
  ) {
    return {
      ok: false,
      code: "forbidden",
      message: "Herná operácia nie je povolená.",
    };
  }
  if (previous.revision !== expectedRevision)
    return {
      ok: false,
      code: "conflict",
      message: "Kariéra sa zmenila. Načítaj aktuálnu verziu.",
    };
  try {
    // Rollovers have their own legacy activation order. Keep it as part of the existing operation.
    const state = apply(
      command.type === "rolloverSeason"
        ? previous
        : scope === "league-club" ? prepareClubForCommands(previous) : prepareCareerForCommands(previous),
      structuredClone(command),
    );
    if(scope==="career"&&draftMarket(state)&&!validExclusiveOwnership(state))throw new Error("Operácia porušuje vlastníctvo hráčov v kampani.");
    if (state.revision !== expectedRevision + 1)
      throw new Error("Príkaz nevytvoril očakávanú revíziu.");
    return {
      ok: true,
      requestId,
      revision: state.revision,
      state,
      events: observedEvents(previous, state, command.type),
    };
  } catch (issue) {
    return {
      ok: false,
      code: "rule-rejected",
      message:
        issue instanceof Error ? issue.message : "Herná operácia zlyhala.",
    };
  }
}
