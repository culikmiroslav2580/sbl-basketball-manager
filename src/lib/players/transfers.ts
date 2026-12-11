import { TRANSFERS as rules } from "../../data/transfers";
import type { CampaignCareer } from "../career-state";
import type { AIClub } from "../ai-manager";
import { GAME_START_DAY, isGameDay } from "../game-calendar";
import { contractBudgetWage, contractEnd, contractualDay, currentWage, playerTerms, type Payroll } from "../payroll";
import { emptyTactics, automaticRotation, recommendStarters } from "../tactics";
import { allContracts, type ContractMarket, type Departure, type MarketOffer, type ValuePoint } from "./contract-history";
import type { OwnedContract } from "./types";
import { financialSummary, signingAssessment } from "./economy";
import { availableMatchday, gameForeignStatus, MATCHDAY_RULES } from "./roster";
import { catalogById, playerValuation } from "./valuation";
import { instanceOverall } from "./instances";
import { stableHash } from "./ratings";
import { playerWellbeing, unavailable } from "./wellbeing-state";

type Team = Pick<CampaignCareer, "clubId" | "contracts" | "departed" | "transferStartDay" | "budgetEur" | "initialBudgetEur"
  | "staff" | "payroll" | "confirmedMatchday" | "tactics">;
type Action = "list" | "withdraw" | "reject" | "accept" | "release" | "extend";

function activated<T extends Team>(team: T, day: number): T {
  return team.transferStartDay === undefined ? { ...team, transferStartDay: day } : team;
}

export function initializeTransfers(career: CampaignCareer): CampaignCareer {
  if (career.transferStartDay !== undefined) return career;
  const day = career.calendar.day;
  const current = activated(career, day);
  return career.world ? { ...current, world: { ...career.world, clubs: career.world.clubs.map(team => activated(team, day)) } } : current;
}

const key = (contract: OwnedContract) => contract.instance?.id ?? contract.playerId;
const openMarket = (team: Team, day: number) => team.transferStartDay !== undefined && day >= team.transferStartDay
  && day <= GAME_START_DAY + rules.marketCloseDay;
const idFor = (clubId: string, contract: OwnedContract, window: number) => JSON.stringify([clubId, contract.playerId, contract.generation ?? 0, window]);
const opening = (team: Team, contract: OwnedContract) => playerTerms(team, contract, team.payroll?.startDay ?? team.transferStartDay ?? GAME_START_DAY)[0].start;
export const transferFee = (gross: number) => Math.round(gross * rules.levy);
export const extensionFee = (wage: number) => Math.round(wage * rules.extensionFeeRate);
export const releaseFee = (team: Team, contract: OwnedContract, day: number) => contractEnd(team, contract, day) <= day ? 0
  : currentWage(team, contract, day) * rules.releaseMonths;

export function currentOffer(contract: OwnedContract, day: number) {
  const market = contract.market;
  return market?.listed !== undefined && market.offer && day >= market.offer.created && day <= market.offer.expires ? market.offer : undefined;
}

function offerPrice(clubId: string, row: OwnedContract, window: number, rights: number) {
  const draw = (stableHash(`price:${idFor(clubId, row, window)}`) % 1000) / 999;
  return Math.floor(Math.min(row.signingFeeEUR * rules.resaleCap, rights * (rules.minimumOfferFactor + draw * (rules.maximumOfferFactor - rules.minimumOfferFactor))));
}

function marketDemand(clubId: string, row: OwnedContract, window: number, rights: number) {
  const demand = Math.min(rules.maxDemand, rules.minDemand + rights / 180000);
  return (stableHash(`demand:${idFor(clubId, row, window)}`) % 1000) / 1000 < demand;
}

function updateMarket(team: Team, row: OwnedContract, day: number): OwnedContract {
  if (!row.instance) return row;
  let market: ContractMarket = row.market ?? { history: [] };
  const last = market.history.at(-1);
  if (!last || day - last[0] >= rules.valuationDays) {
    const { market: value, rights } = playerValuation(team, row, day, true);
    market = { ...market, history: [...market.history, [day, value, rights] as ValuePoint].slice(-32) };
  }
  const window = Math.floor((day - GAME_START_DAY) / rules.offerDays);
  if (market.listed !== undefined && market.listed < day && market.reviewed !== window && openMarket(team, day)) {
    const value = playerValuation(team, { ...row, market }, day);
    const price = offerPrice(team.clubId, row, window, value.rights);
    const requested = !unavailable(row) && price > 0 && marketDemand(team.clubId, row, window, value.rights);
    market = { ...market, reviewed: window, offered: (market.offered ?? 0) + Number(requested) };
    if (requested) market.offer = { id: idFor(team.clubId, row, window), created: day,
      expires: day + rules.offerLifetime, price, fee: transferFee(price), market: value.market, rights: value.rights };
    else delete market.offer;
  }
  return market === row.market ? row : { ...row, market };
}

function selectable(team: Team, row: OwnedContract) {
  return availableMatchday(team.contracts.filter(contract => contract !== row), [...catalogById.values()]).length >= MATCHDAY_RULES.minimumPlayers;
}

function rotate<T extends Team>(team: T): T {
  const catalog = [...catalogById.values()];
  const confirmedMatchday = availableMatchday(team.contracts, catalog);
  const tactics = emptyTactics();
  if (confirmedMatchday.length < MATCHDAY_RULES.minimumPlayers) return { ...team, confirmedMatchday: [], tactics };
  tactics.settings = team.tactics?.settings ?? tactics.settings;
  const energy = Object.fromEntries(team.contracts.map(row => [row.playerId, row.fitness]));
  tactics.starters = recommendStarters(confirmedMatchday, catalog, energy);
  tactics.rotation = automaticRotation(tactics.starters, confirmedMatchday, "rest", energy);
  return { ...team, confirmedMatchday, tactics };
}

function depart<T extends Team>(team: T, row: OwnedContract, day: number, reason: Departure["reason"]): T {
  const offer = reason === "sale" ? currentOffer(row, day)! : undefined;
  const fee = reason === "release" ? releaseFee(team, row, day) : offer?.fee ?? 0;
  return rotate({ ...team, contracts: team.contracts.filter(contract => contract !== row),
    departed: [...(team.departed ?? []), { contract: row, day, reason, fee }], budgetEur: team.budgetEur + (offer?.price ?? 0) - fee });
}

export function contractActionQuote(team: Team, row: OwnedContract, day: number) {
  const value = playerValuation(team, row, day);
  const finance = financialSummary(team);
  const termEnd = contractEnd(team, row, day);
  const rate = value.request;
  const peak = contractBudgetWage(team, row, day);
  const extensionReady = openMarket(team, day) && row.instance !== undefined && termEnd > day && termEnd - day <= rules.extensionWindow
    && (row.extensions?.length ?? 0) < rules.maxExtensions && finance.unpaidWagesEUR === 0;
  const canExtendAt = (wage: number) => extensionReady && Number.isSafeInteger(wage) && wage >= rate
    && finance.uncommittedCashEUR >= wage * rules.extensionMonths + extensionFee(wage)
    && finance.budgetedMonthlyPayrollEUR + Math.max(0, wage - peak) <= finance.monthlyWageCapacityEUR;
  const offer = currentOffer(row, day);
  const eligible = selectable(team, row);
  return { ...value, termEnd, currentWage: currentWage(team, row, day), offer, eligible,
    severance: releaseFee(team, row, day), canExtendAt,
    canRelease: openMarket(team, day) && eligible && finance.unpaidWagesEUR === 0
      && finance.uncommittedCashEUR >= releaseFee(team, row, day),
    canAccept: openMarket(team, day) && eligible && !!offer && day < termEnd,
    canList: openMarket(team, day) && row.instance !== undefined && day - opening(team, row) >= rules.holdingDays
      && termEnd > day && row.market?.listed === undefined && team.contracts.filter(c => c.market?.listed !== undefined).length < rules.listingLimit };
}

function act<T extends Team>(team: T, row: OwnedContract, day: number, action: Action, value?: number | string): T {
  const quote = contractActionQuote(team, row, day);
  const market: ContractMarket = row.market ? { ...row.market } : { history: [] };
  let next: OwnedContract;
  switch (action) {
    case "list":
      if (!quote.canList) throw new Error("Hráča teraz nemožno zaradiť na prestupový zoznam.");
      next = { ...row, market: { ...market, listed: day } }; break;
    case "withdraw":
      delete market.listed; delete market.offer;
      next = { ...row, market }; break;
    case "reject":
      if (!quote.offer || quote.offer.id !== value) throw new Error("Ponuka už nie je aktuálna.");
      delete market.offer;
      next = { ...row, market }; break;
    case "accept":
      if (!quote.canAccept || quote.offer?.id !== value) throw new Error("Ponuka už neplatí alebo by klub nemal legálnu nomináciu.");
      return depart(team, row, day, "sale");
    case "release":
      if (!quote.canRelease) throw new Error("Ukončenie by porušilo rozpočet, nevyrovnané mzdy alebo legálnu nomináciu.");
      return depart(team, row, day, "release");
    case "extend": {
      if (typeof value !== "number" || !quote.canExtendAt(value)) throw new Error("Mzda nezodpovedá požiadavke, obdobiu alebo voľnému rozpočtu.");
      const extension = { day, months: rules.extensionMonths, wage: value, fee: extensionFee(value) };
      next = { ...row, extensions: [...(row.extensions ?? []), extension] };
      return { ...team, contracts: team.contracts.map(item => item === row ? next : item), budgetEur: team.budgetEur - extension.fee };
    }
  }
  return { ...team, contracts: team.contracts.map(item => item === row ? next : item) };
}

export function transactContract(career: CampaignCareer, id: string, action: Action, value?: number | string) {
  const row = career.contracts.find(contract => key(contract) === id);
  if (!row || career.transferStartDay === undefined) throw new Error("Aktívna hráčska inštancia už nie je dostupná.");
  return { ...act(career, row, career.calendar.day, action, value), revision: career.revision + 1 };
}

function daily<T extends Team>(team: T, day: number): T {
  if (team.transferStartDay === undefined) return team;
  let next = team;
  for (const row of team.contracts) if (contractEnd(team, row, day) <= day) next = depart(next, row, day, "expired");
  if (day > GAME_START_DAY + rules.marketCloseDay) return next;
  return { ...next, contracts: next.contracts.map(row => updateMarket(next, row, day)) };
}

function automatic(club: AIClub, day: number): AIClub {
  let team = daily(club, day);
  if (!openMarket(team, day) || day % rules.offerDays !== 0) return team;
  const archetype = team.manager.archetype;
  const value = (row: OwnedContract) => row.instance ? instanceOverall(row.instance) : 60;
  const rank = (row: OwnedContract) => {
    const [, , , , , , , , minutes] = playerWellbeing(row);
    const quality = value(row), salary = currentWage(team, row, day);
    const market = playerValuation(team, row, day).market;
    if (archetype === "budget") return 2 * salary / 120 + quality * -.4 - Math.max(0, minutes) * .8;
    if (archetype === "moneyball") return 1.4 * salary / 120 - market / 2500 - Math.max(0, minutes) * .7;
    const age = row.instance?.potential?.[3] ? row.instance.potential[2] - quality : 0;
    const source = catalogById.get(row.playerId);
    const tactic = archetype === "defensive" ? source?.attributes.interiorDefense.value
      : archetype === "offensive" ? source?.attributes.threePointShooting.value : undefined;
    return salary / 240 - quality * (archetype === "star" ? 1 : .65) - Math.max(0, minutes)
      - (archetype === "youth" ? age * 1.6 : 0) - (tactic ?? 0) * .23;
  };
  if (team.contracts.length >= rules.aiMinRoster && (team.departed ?? []).filter(row => row.reason === "sale").length < rules.aiSales) {
    const listed = team.contracts.find(row => row.market?.listed !== undefined);
    if (listed) {
      const offer = currentOffer(listed, day);
      if (offer && contractActionQuote(team, listed, day).canAccept) {
        const projected = act(team, listed, day, "accept", offer.id);
        const foreign = projected.contracts.filter(row => gameForeignStatus(catalogById.get(row.playerId)!) !== "domestic").length;
        if ([...catalogById.values()].some(player => (foreign < MATCHDAY_RULES.maximumForeignPlayers || gameForeignStatus(player) === "domestic")
          && signingAssessment({ ...projected, calendar: { day } }, player).allowed)) team = projected;
      }
    } else {
      const candidate = [...team.contracts].sort((a, b) => rank(b) - rank(a) || a.playerId.localeCompare(b.playerId))
        .find(row => !unavailable(row) && contractActionQuote(team, row, day).canList && selectable(team, row));
      if (candidate) team = act(team, candidate, day, "list");
    }
  }
  const candidate = [...team.contracts].sort((a, b) => rank(a) - rank(b)).find(row => {
    if (row.market?.listed !== undefined || (row.extensions?.length ?? 0) > 0 || value(row) < (archetype === "budget" ? 79 : 74)) return false;
    const quote = contractActionQuote(team, row, day);
    return quote.canExtendAt(quote.request);
  });
  return candidate ? act(team, candidate, day, "extend", playerValuation(team, candidate, day).request) : team;
}

export function runTransferDay(career: CampaignCareer, day: number): CampaignCareer {
  if (career.transferStartDay === undefined || day <= career.calendar.day) return career;
  const next = daily(career, day);
  return career.world ? { ...next, world: { ...career.world, clubs: career.world.clubs.map(club => automatic(club, day)) } } : next;
}

export type TransferCategory = "playerSale" | "transferFee" | "severance" | "extensionFee";
export function transferEntries(team: Team) {
  const entries: { category: TransferCategory; day: number; source: string; amount: number; description: string }[] = [];
  for (const row of allContracts(team)) for (const extension of row.extensions ?? []) {
    entries.push({ category: "extensionFee", day: extension.day, source: `${key(row)}:extension:${extension.day}`,
      amount: -extension.fee, description: `Predĺženie · ${row.fullName}` });
  }
  for (const departure of team.departed ?? []) {
    const { contract, day, reason, fee } = departure;
    if (reason === "sale") {
      const offer = contract.market!.offer!;
      entries.push({ category: "playerSale", day, source: offer.id, amount: offer.price, description: `Predaj · ${contract.fullName}` },
        { category: "transferFee", day, source: offer.id, amount: -fee, description: `Poplatok za predaj · ${contract.fullName}` });
    }
    if (reason === "release") entries.push({ category: "severance", day, source: key(contract),
      amount: -fee, description: `Odstupné · ${contract.fullName}` });
  }
  return entries;
}

export const transferNet = (team: Team) => transferEntries(team).reduce((sum, entry) => sum + entry.amount, 0);

const integer = (n: unknown, min: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && Number(n) >= min && Number(n) <= max;

function validOffer(team: Team, row: OwnedContract, offer: MarketOffer, day: number) {
  const window = Math.floor((offer.created - GAME_START_DAY) / rules.offerDays);
  return offer.id === idFor(team.clubId, row, window) && isGameDay(offer.created) && offer.created <= day
    && offer.created <= GAME_START_DAY + rules.marketCloseDay && row.market?.reviewed === window
    && offer.created > (row.market?.listed ?? Infinity) && offer.created >= opening(team, row) + rules.holdingDays
    && offer.expires === offer.created + rules.offerLifetime && integer(offer.market, 1)
    && integer(offer.rights, 1, offer.market) && integer(offer.price, 1) && offerPrice(team.clubId, row, window, offer.rights) === offer.price
    && offer.fee === transferFee(offer.price) && marketDemand(team.clubId, row, window, offer.rights);
}

export function validTransferState(team: Team & { payroll?: Payroll }, day: number, initial: number | undefined,
  validContract: (value: unknown) => value is OwnedContract) {
  if (initial === undefined) return team.transferStartDay === undefined && team.departed === undefined
    && team.contracts.every(row => row.generation === undefined && row.extensions === undefined && row.market === undefined);
  if (team.transferStartDay !== initial || !isGameDay(initial) || initial > day || !team.payroll
    || (team.departed !== undefined && (!Array.isArray(team.departed) || team.departed.length > 200))) return false;
  const archive = team.departed ?? [];
  if (!archive.every((row, i) => row && validContract(row.contract) && isGameDay(row.day) && row.day >= initial
    && row.day >= (archive[i - 1]?.day ?? initial) && row.day <= day
    && ["sale", "release", "expired"].includes(row.reason) && (row.reason === "expired" || row.day <= GAME_START_DAY + rules.marketCloseDay))) return false;
  if (team.contracts.filter(row => row.market?.listed !== undefined).length > rules.listingLimit) return false;
  const byPlayer = new Map<string, number>();
  for (const row of [...archive.map(record => record.contract), ...team.contracts]) {
    const generation = byPlayer.get(row.playerId) ?? 0;
    if ((row.generation ?? 0) !== generation || (row.generation !== undefined && !integer(row.generation, 1, 200))) return false;
    byPlayer.set(row.playerId, generation + 1);
    const end = archive.find(record => record.contract === row)?.day ?? day;
    const previous = archive.find(record => record.contract.playerId === row.playerId && (record.contract.generation ?? 0) === generation - 1);
    const started = contractualDay(row.signedAt);
    if (generation && (!previous || started === undefined || started > end || started - previous.day < rules.returnDays)) return false;
    if (row.extensions !== undefined) {
      if (!Array.isArray(row.extensions) || row.extensions.length > rules.maxExtensions) return false;
      for (const [i, extension] of row.extensions.entries()) {
        if (!extension || !isGameDay(extension.day) || extension.day < initial || extension.day > end
          || extension.months !== rules.extensionMonths || !integer(extension.wage, 1, 20_000)
          || extension.fee !== extensionFee(extension.wage)) return false;
        const priorEnd = contractEnd(team, { ...row, extensions: row.extensions.slice(0, i) }, extension.day);
        if (extension.day >= priorEnd || priorEnd - extension.day > rules.extensionWindow) return false;
      }
    }
    const market = row.market;
    if (market !== undefined && (!market || !Array.isArray(market.history) || market.history.length > 32
      || !market.history.every((point, i, all) => Array.isArray(point) && point.length === 3 && integer(point[0], initial, end)
        && (!i || point[0] - all[i - 1][0] >= rules.valuationDays) && integer(point[1], 0) && integer(point[2], 0, point[1]))
      || (market.listed !== undefined && !integer(market.listed, initial, end))
      || (market.reviewed !== undefined && !integer(market.reviewed, 0, Math.floor((end - GAME_START_DAY) / rules.offerDays)))
      || (market.offered !== undefined && !integer(market.offered, 0, 100))
      || (market.offer !== undefined && (!market.offer || !validOffer(team, row, market.offer, end))))) return false;
  }
  return archive.every(({ contract, day, reason, fee }) => {
    const termEnd = contractEnd(team, contract, day);
    if (reason === "sale") return day < termEnd && fee === currentOffer(contract, day)?.fee && integer(fee, 0);
    if (reason === "release") return day < termEnd && fee === releaseFee(team, contract, day);
    return day >= termEnd && fee === 0;
  });
}
