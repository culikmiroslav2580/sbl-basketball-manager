import { validGraduations } from "./academy-graduation";
import { academyCosts, validAcademy, type Academy } from "./youth-academy";
import { taskCosts, validScouting, type Scouting } from "./scouting";
import { newDraftGeneration, resolveContractPlayer, validGeneratedContract, validGeneration, type GenerationState } from "./players/generation";
import { validPeriod, type SeasonPeriod } from "./competition/season-period";
import { financialLedgers } from "./financial-ledger";
import { validSeasonOpening } from "./competition/season-identity";
import { type EconomyRuleState } from "../data/economy-calibration";
import { transferNet, validTransferState } from "./players/transfers";
import { allContracts, type Departure } from "./players/contract-history";
import { commercialCompetition, type CommercialCompetition } from "./commercial-fixtures";
import { commercialEntries, commercialNet, validCommercial, type CommercialState } from "./commercial-state";
import { paidWages, validPayroll, type Payroll } from "./payroll";
import { staffFinances, validStaff, type CoachingStaff } from "./coaching-staff-state";
import { ECONOMY_CONFIG } from "./players/economy";
import { validPlayerMarket, type PlayerMarketState } from "./players/market-rounds";
import type { ClubEconomy } from "../data/club-economy";
import { isClubEconomy } from "./club-economy-state";
import type { ClubDevelopment, CareerCondition } from "../data/club-upgrades";
import { isClubDevelopment, isCareerCondition } from "./club-development-state";
import { isSimulationState } from "./simulation/validation";
import type { SimulationState } from "./simulation/types";
import { isTacticsPlan, type TacticsPlan } from "./tactics";
import { findClub } from "../data/clubs";
import { CAMPAIGN_SEASON, INITIAL_BUDGET_EUR } from "../data/game-config";
import { PLAYER_CATALOG_VERSION } from "../data/players/catalog";
import { createCalendar, GAME_START_DAY, isGameDay, validCalendar, type GameCalendar } from "./game-calendar";
import { draftMarket, exclusiveMarket, validExclusiveOwnership } from "./players/market-ownership";
import { createDraftCareer, createWorld, type GameWorld } from "./game-world";
import { validWorld } from "./game-world-validation";
import { validLifecycleTeam } from "./players/lifecycle";
import { validInstance, instanceId, createInstance } from "./players/instances";
import { competitionIncome, leagueIncome, validLeague, validPostseason } from "./competition/league-validation";
import { postseasonView, type Postseason } from "./competition/postseason";
import type { LeagueState } from "./competition/league-state";
import type { OwnedContract, SigningTransaction } from "./players/types";

// Keep the existing key; the envelope version handles the non-destructive migration.
export const CAMPAIGN_STORAGE_KEY = "sbl-manager:campaign:v2";
export const LEGACY_STORAGE_KEY = "sbl-manager:demo-club:v1";

export type CampaignCareer = EconomyRuleState & SeasonPeriod & {
  version: 3;
  mode: "campaign";
  careerId: string;
  name?: string;
  standingsSeed?: string;
  revision: number;
  clubId: string;
  season: string;
  budgetEur: number;
  payroll?: Payroll;
  commercial?: CommercialState;
  initialBudgetEur: number;
  startedAt: string;
  catalogVersion: string;
  contracts: OwnedContract[];
  departed?: Departure[];
  transferStartDay?: number;
  lifecycleStart?: number;
  generation?: GenerationState;
  matchRules?: 2;
  transactions: SigningTransaction[];
  confirmedMatchday: string[];
  tactics?: TacticsPlan;
  simulation?: SimulationState;
  development?: ClubDevelopment;
  academy?: Academy;
  scouting?: Scouting;
  staff?: CoachingStaff;
  economy?: ClubEconomy;
  playerMarket?: PlayerMarketState;
  condition?: CareerCondition;
  calendar: GameCalendar;
  world?: GameWorld;
  league?: LeagueState;
  postseason?: Postseason;
};

const legacyBalances: Record<string, number> = {
  levice: 850000, prievidza: 650000, inter: 700000,
  "spisski-rytieri": 600000, handlova: 480000, komarno: 520000,
};

function emptySquad(base: { clubId: string; season: string; budgetEur: number; startedAt: string }, careerId: string): CampaignCareer {
  return {
    ...base, version: 3, mode: "campaign", careerId, revision: 0,
    initialBudgetEur: base.budgetEur, catalogVersion: PLAYER_CATALOG_VERSION,
    contracts: [], transactions: [], confirmedMatchday: [], calendar: createCalendar(),
  };
}

export function createBaseCampaign(clubId: string, careerId = globalThis.crypto.randomUUID(), startedAt = new Date().toISOString()): CampaignCareer {
  if (!findClub(clubId)) throw new Error("Neplatný klub.");
  return emptySquad({ clubId, season: CAMPAIGN_SEASON, budgetEur: INITIAL_BUDGET_EUR, startedAt }, careerId);
}

export function createCampaign(clubId: string, careerId?: string, startedAt?: string): CampaignCareer {
  return initializeWorld(createBaseCampaign(clubId, careerId, startedAt));
}

/** Current local career rules; historical saves and server club aggregates remain unchanged. */
export function createSingleplayerBase(clubId:string,careerId?:string,startedAt?:string):CampaignCareer {
  const base=createBaseCampaign(clubId,careerId,startedAt);
  return {...base,generation:newDraftGeneration(base.careerId),matchRules:2};
}

export function initializeWorld(career: CampaignCareer): CampaignCareer {
  if (career.world) return career;
  if(draftMarket(career))return createDraftCareer(career);
  const contracts = career.contracts.map(contract => {
    const source = resolveContractPlayer(contract);
    return source && !contract.instance
      ? { ...contract, instance: createInstance(career.careerId, career.clubId, source) } : contract;
  });
  return { ...career, contracts, world: createWorld(career) };
}

function isObject(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === "object" && !Array.isArray(value)); }
function money(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0; }
function string(value: unknown): value is string { return typeof value === "string" && value.length > 0; }
export function validContract(value: unknown): value is OwnedContract {
  if (!isObject(value)) return false;
  return ["playerId", "fullName", "signedAt", "ratingModelVersion", "economyModelVersion", "catalogVersion"].every((key) => string(value[key]))
    && (value.transferFrom === undefined || typeof value.transferFrom === "string" && !!findClub(value.transferFrom))
    && ((value.playerId as string).startsWith("youth1:") === (value.academyOrigin !== undefined))
    && (value.seasonOVR === undefined || (typeof value.seasonOVR === "number" && Number.isInteger(value.seasonOVR) && value.seasonOVR >= 1 && value.seasonOVR <= 99))
    && (value.weeklyWageEUR === undefined || money(value.weeklyWageEUR))
    && money(value.signingFeeEUR) && money(value.monthlyWageEUR)
    && typeof value.contractMonths === "number" && Number.isInteger(value.contractMonths) && value.contractMonths >= 1 && value.contractMonths <= 60
    && [value.morale, value.fitness].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 1 && n <= 99)
    && ["healthy", "injured"].includes(String(value.injuryStatus));
}

/** Server-only callers may validate shared competition receipts from PostgreSQL. */
export type SharedCareerCompetition = { sport: CommercialCompetition; matchCashEUR: number };

export function parseCampaign(raw: string | null, shared?: SharedCareerCompetition): CampaignCareer | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObject(data) || data.mode !== "campaign" || !findClub(typeof data.clubId === "string" ? data.clubId : null)
      || !money(data.budgetEur) || !string(data.season) || typeof data.startedAt !== "string") return null;
    if (data.version === 2) {
      return emptySquad({ clubId: data.clubId as string, season: data.season, budgetEur: data.budgetEur, startedAt: data.startedAt }, `v2:${data.clubId}:${data.startedAt}`);
    }
    if (data.version !== 3 || !string(data.careerId) || !money(data.revision) || !money(data.initialBudgetEur)
      || !string(data.catalogVersion) || !Array.isArray(data.contracts) || !data.contracts.every(validContract)
      || new Set(data.contracts.map((c) => c.playerId)).size !== data.contracts.length
      || !Array.isArray(data.transactions) || !Array.isArray(data.confirmedMatchday)) return null;
    if ((data.name !== undefined && (!string(data.name) || data.name.length > 60 || data.name.trim() !== data.name))
      || (data.standingsSeed !== undefined && !string(data.standingsSeed))) return null;
    const contracts = data.contracts as OwnedContract[];
    if (!data.transactions.every((t) => isObject(t) && t.type === "signing" && string(t.playerId) && money(t.amountEUR) && string(t.date))) return null;
    const transferClub = data as unknown as CampaignCareer;
    if (data.generation !== undefined && !validGeneration(data.generation, data.season)) return null;
    if (exclusiveMarket(transferClub) && (shared || !data.world)) return null;
    if (draftMarket(transferClub) && data.matchRules!==2) return null;
    if (data.matchRules !== undefined && (data.matchRules !== 2 || !exclusiveMarket(transferClub) || shared)) return null;
    if (data.economyRules !== undefined && data.economyRules !== 2) return null;
    const transferDay = isObject(data.calendar) ? Number(data.calendar.day) : 0;
    if (!validTransferState(transferClub, transferDay, transferClub.transferStartDay, validContract)) return null;
    const historical = allContracts(transferClub);
    if (historical.some(c => !validGeneratedContract(transferClub,c))) return null;
    if (historical.some(c => (c.generation && !c.instance) || (c.instance !== undefined
      && !validInstance(c.instance, instanceId(transferClub.careerId, transferClub.clubId, c.playerId, c.generation))))) return null;
    if (!validLifecycleTeam(transferClub, transferDay)) return null;
    const transactions = data.transactions as SigningTransaction[];
    if (transactions.length !== historical.length || historical.some((c) => transactions.filter((t) => t.playerId === c.playerId && t.amountEUR === c.signingFeeEUR && t.date === c.signedAt).length !== 1)) return null;
    if (data.development !== undefined && !isClubDevelopment(data.development)) return null;
    const development = data.development as ClubDevelopment | undefined;

    const ids = data.confirmedMatchday;
    if (ids.length > 12 || new Set(ids).size !== ids.length || ids.some((id) => typeof id !== "string" || !contracts.some((c) => c.playerId === id))) return null;
    if (data.tactics !== undefined && !isTacticsPlan(data.tactics)) return null;
    if (data.simulation !== undefined && !isSimulationState(data.simulation, transferClub)) return null;
    const simulationResults = (data.simulation as SimulationState | undefined)?.results ?? [];
    if (data.playerMarket !== undefined && !validPlayerMarket(data.playerMarket, simulationResults)) return null;

    const aiGames = (data.world as GameWorld | undefined)?.games;
    if (data.economy !== undefined && !isClubEconomy(data.economy, { clubId: data.clubId as string, season: data.season }, simulationResults, aiGames)) return null;
    const economy = data.economy as ClubEconomy | undefined;
    const matchIncome = economy?.settlements.reduce((sum, receipt) => sum + receipt.netEUR, 0) ?? 0;
    const league = data.league as LeagueState | undefined;
    if (league !== undefined && (!validCalendar(data.calendar, simulationResults.length)
      || !data.world || !validLeague(data as unknown as CampaignCareer, league))) return null;
    const leagueNet = leagueIncome({ season: data.season, league });
    if (data.postseason !== undefined) {
      const current = data as unknown as CampaignCareer;
      if (!league || !validPostseason(current)) return null;
      const games = postseasonView(current)!.played.map(({fixture,game}) => ({...fixture,...game}));
      for (const [id,net] of competitionIncome(games)) leagueNet.set(id,(leagueNet.get(id) ?? 0)+net);
    }
    const opening = data.seasonOpening;
    if (opening !== undefined && (!validSeasonOpening(opening)
      || !isObject(data.calendar) || (data.seasonAccounting === undefined && Number(data.calendar.day) < opening.startDay)
      || !Array.isArray(data.calendar.matchDays) || data.calendar.matchDays.some(day => day < opening.startDay))) return null;
    const day = isObject(data.calendar) && typeof data.calendar.day === "number" ? data.calendar.day : 0;
    if (data.seasonAccounting !== undefined && (!validPeriod(data.seasonAccounting, day, transferClub.seasonOpening)
      || data.economyRules !== 2 || !data.world || !data.payroll || !data.commercial || transferClub.seasonAccounting!.sourceRevision >= transferClub.revision
      || transferClub.season !== `${transferClub.seasonOpening!.startYear}/${String(transferClub.seasonOpening!.endYear).slice(-2)}`
      || (day < transferClub.seasonOpening!.startDay && (simulationResults.length > 0 || data.league !== undefined || data.postseason !== undefined)))) return null;
    const staff = data.staff;
    if (staff !== undefined && !validStaff(staff, data.initialBudgetEur, day)) return null;
    const staffTotals = staffFinances(staff, data.initialBudgetEur);
    const accounting = data as unknown as CampaignCareer;
    if (!validAcademy(accounting, day) || !validGraduations(accounting) || !validScouting(accounting,day) || !validPayroll(accounting, day)) return null;
    const sport = shared?.sport ?? (accounting.commercial && data.calendar ? commercialCompetition(accounting) : undefined);
    if (accounting.commercial !== undefined && (!sport || !validCommercial(accounting.commercial, day, accounting.commercial?.startDay, accounting.clubId, sport, accounting.economyRules, accounting))) return null;
    const commerce = accounting.commercial && sport ? commercialNet(commercialEntries(accounting.commercial, accounting.clubId, day, sport)) : 0;
    if (data.payroll === undefined && staff && data.budgetEur - staffTotals.staffCommittedWagesEUR - ECONOMY_CONFIG.operatingReserveEUR
      < contracts.reduce((sum, c) => sum + c.monthlyWageEUR * c.contractMonths, 0)) return null;
    if (data.world !== undefined && !validWorld(data.world, data.careerId, data.clubId as string, data.season, simulationResults, leagueNet, day, accounting.payroll?.startDay, sport, accounting.commercial?.startDay, transferClub.transferStartDay, transferClub.economyRules, transferClub)) return null;
    if (!validExclusiveOwnership(accounting)) return null;
    if (accounting.seasonAccounting) {
      const ledger = financialLedgers(accounting);
      if ([accounting, ...accounting.world!.clubs].some(team => {
        const book = ledger.get(team.clubId)!;
        return team.budgetEur !== book.openingCashEUR + book.entries.reduce((sum, row) =>
          sum + (row.direction === "income" ? row.amountEUR : -row.amountEUR), 0);
      })) return null;
    } else if (data.budgetEur !== data.initialBudgetEur - historical.reduce((sum, c) => sum + c.signingFeeEUR, 0) - staffTotals.staffSigningFeesEUR - (development?.purchases.reduce((sum, purchase) => sum + purchase.costEUR, 0) ?? 0) + matchIncome + (economy?.placement?.amountEUR ?? 0) + (leagueNet.get(data.clubId as string) ?? 0) - paidWages(accounting.payroll) + commerce + transferNet(transferClub) - taskCosts(accounting) - academyCosts(accounting) + (shared?.matchCashEUR ?? 0)) return null;
    if (data.condition !== undefined) {
      if (!isCareerCondition(data.condition)) return null;
      const lastPurchase = development?.purchases.at(-1);
      const simulation = data.simulation as SimulationState | undefined;
      const latestTime = Math.max(lastPurchase?.purchasedAt ?? 0, simulation?.energyUpdatedAt ?? 0);
      if (data.condition.updatedAt !== latestTime) return null;
      if (data.condition.kind === "upgrade" && (!lastPurchase || data.condition.updatedAt !== lastPurchase.purchasedAt || data.condition.teamEnergy !== lastPurchase.teamEnergyAfter)) return null;
      if (data.condition.kind === "match" && (!simulation || data.condition.updatedAt !== simulation.energyUpdatedAt || data.condition.teamEnergy !== simulation.teamEnergy)) return null;
    } else if (development?.purchases.some(p => (p.gameDay ?? 0) > (accounting.seasonAccounting?.throughDay ?? -1))) return null;
    const career = data as unknown as Omit<CampaignCareer, "calendar">;
    if (data.calendar === undefined) {
      if (data.world !== undefined) return null;
      // Legacy fitness is the last persisted snapshot. Offline elapsed time is intentionally excluded.
      const energy = career.condition?.teamEnergy ?? career.simulation?.teamEnergy;
      return { ...career, calendar: createCalendar(simulationResults.length, energy) };
    }
    // Shared fixtures govern the virtual day. The legacy preparation dates
    // are still validated for structure, without imposing its next-match cap.
    if (shared && (!isObject(data.calendar) || !isGameDay(data.calendar.day)
      || !validCalendar({ ...data.calendar, day: GAME_START_DAY }, 0))) return null;
    if (!shared && !validCalendar(data.calendar, simulationResults.length)) return null;
    const calendar = data.calendar as CampaignCareer["calendar"];
    if (development?.purchases.some(purchase => purchase.gameDay !== undefined && purchase.gameDay > calendar.day)) return null;
    return { ...career, calendar };
  } catch { /* Preserve malformed saves for explicit user-approved replacement. */ }
  return null;
}

export function legacyCampaign(id: string | null): CampaignCareer | null {
  if (!id || !findClub(id) || !Object.hasOwn(legacyBalances, id)) return null;
  return emptySquad({ clubId: id, season: CAMPAIGN_SEASON, budgetEur: legacyBalances[id], startedAt: "" }, `legacy:${id}`);
}
