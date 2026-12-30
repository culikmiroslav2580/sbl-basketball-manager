import { validPlayingTime, wantsTransfer } from "./playing-time";
import { signPlayer } from "./campaign-actions";
import { gameDate } from "../game-calendar";
import { findClub } from "../../data/clubs";
import { draftMarket,ownershipIndex } from "./market-ownership";
import { GRADUATION } from "../../data/youth-academy";
import { careerCatalog, resolveContractPlayer, withOwned } from "./generation";
import { AGING } from "../../data/player-aging";
import { activeLifecycleNotice, retirementNotice, retirementDecision } from "./lifecycle";
import { seasonStart } from "../competition/season-period";
import { ECONOMY_CALIBRATION, MARKET_RULES, type EconomyRules } from "../../data/economy-calibration";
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
import { playerValuation } from "./valuation";
import { instanceOverall } from "./instances";
import { stableHash } from "./ratings";
import { playerWellbeing, unavailable } from "./wellbeing-state";

type Team = Pick<CampaignCareer, "clubId" | "contracts" | "departed" | "transferStartDay" | "budgetEur" | "initialBudgetEur"
  | "season" | "generation" | "matchRules" | "seasonOpening" | "seasonAccounting" | "staff" | "economyRules" | "payroll" | "confirmedMatchday" | "tactics">;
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
  && day <= seasonStart(team) + rules.marketCloseDay;
const idFor = (clubId: string, contract: OwnedContract, window: number) => JSON.stringify([clubId, contract.playerId, contract.generation ?? 0, window]);
const holdingDays = (row: OwnedContract) => row.academyOrigin ? GRADUATION.holdingDays : rules.holdingDays;
const opening = (team: Team, contract: OwnedContract) => playerTerms(team, contract, team.payroll?.startDay ?? team.transferStartDay ?? GAME_START_DAY)[0].start;
const transferFee = (gross: number, version: 1 | EconomyRules) => Math.round(gross * MARKET_RULES[version].levy);
export const extensionFee = (wage: number) => Math.round(wage * rules.extensionFeeRate);
export const releaseFee = (team: Team, contract: OwnedContract, day: number) => contractEnd(team, contract, day) <= day ? 0
  : currentWage(team, contract, day) * rules.releaseMonths;

export function currentOffer(contract: OwnedContract, day: number) {
  const market = contract.market;
  return market?.listed !== undefined && market.offer && day >= market.offer.created && day <= market.offer.expires ? market.offer : undefined;
}

export function transferOfferEconomics(signingFee: number, rights: number, draw: number, development: number, version: 1 | EconomyRules) {
  const config = MARKET_RULES[version];
  const cap = version === 1 ? config.resaleCap : Math.min(config.resaleCap, ECONOMY_CALIBRATION.listedHoldingCap + development / 100);
  const price = Math.floor(Math.min(signingFee * cap, rights * (config.offerMin + draw * (config.offerMax - config.offerMin))));
  return { price, fee: transferFee(price, version), demand: Math.min(config.demandCap, config.demandBase + rights / config.demandDivisor) };
}

function quoteOffer(clubId: string, row: OwnedContract, window: number, rights: number, development: number, version: 1 | EconomyRules) {
  const id = idFor(clubId, row, window);
  const draw = (stableHash(`price:${id}`) % 1000) / 999;
  const { price, fee, demand } = transferOfferEconomics(row.academyOrigin ? resolveContractPlayer(row)?.marketValueEUR ?? 0 : row.signingFeeEUR, rights, draw, development, version);
  return { id, price, fee, requested: (stableHash(`demand:${id}`) % 1000) / 1000 < demand };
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
  if (!draftMarket(team) && market.listed !== undefined && market.listed < day && market.reviewed !== window && openMarket(team, day)
    && (!team.seasonAccounting || !currentOffer(row, day))) {
    const value = playerValuation(team, { ...row, market }, day);
    const version = team.economyRules ?? 1;
    const { id, price, fee, requested: interest } = quoteOffer(team.clubId, row, window, value.rights, value.development, version);
    const requested = !unavailable(row) && price > 0 && interest;
    market = { ...market, reviewed: window, offered: (market.offered ?? 0) + Number(requested) };
    if (requested) market.offer = { id, created: day,
      expires: day + rules.offerLifetime, price, fee, market: value.market, rights: value.rights,
      ...(version === 2 ? { rulesVersion: version, development: value.development } : {}) };
    else delete market.offer;
  }
  return market === row.market ? row : { ...row, market };
}

function selectable(team: Team, row: OwnedContract) {
  return availableMatchday(team.contracts.filter(contract => contract !== row), careerCatalog(team)).length >= MATCHDAY_RULES.minimumPlayers;
}

export function rotate<T extends Team>(team: T): T {
  const catalog = withOwned(careerCatalog(team),team.contracts);
  const confirmedMatchday = availableMatchday(team.contracts, catalog);
  const tactics = emptyTactics();
  if (confirmedMatchday.length < MATCHDAY_RULES.minimumPlayers) return { ...team, confirmedMatchday: [], tactics };
  tactics.settings = team.tactics?.settings ?? tactics.settings;
  const energy = Object.fromEntries(team.contracts.map(row => [row.playerId, row.fitness]));
  tactics.starters = recommendStarters(confirmedMatchday, catalog, energy,team.matchRules===2);
  tactics.rotation = automaticRotation(tactics.starters, confirmedMatchday, "rest", energy,team.matchRules===2?catalog:undefined);
  return { ...team, confirmedMatchday, tactics };
}

function depart<T extends Team>(team: T, row: OwnedContract, day: number, reason: Departure["reason"]): T {
  const offer = reason === "sale" ? currentOffer(row, day)! : undefined;
  const fee = reason === "release" ? releaseFee(team, row, day) : offer?.fee ?? 0;
  return rotate({ ...team, contracts: team.contracts.filter(contract => contract.playerId !== row.playerId),
    departed: [...(team.departed ?? []), { contract: row, day, reason, fee }], budgetEur: team.budgetEur + (offer?.price ?? 0) - fee });
}

export function contractActionQuote(team: Team, row: OwnedContract, day: number) {
  const value = playerValuation(team, row, day);
  const finance = financialSummary(team);
  const termEnd = contractEnd(team, row, day);
  const rate = value.request;
  const peak = contractBudgetWage(team, row, day);
  const extensionsThisSeason = row.extensions?.filter(extension => extension.day > (team.seasonAccounting?.throughDay ?? 0)).length ?? 0;
  const extensionReady = openMarket(team, day) && row.instance !== undefined && termEnd > day && termEnd - day <= rules.extensionWindow
    && !activeLifecycleNotice(row) && !wantsTransfer(row) && extensionsThisSeason < rules.maxExtensions && finance.unpaidWagesEUR === 0;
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
    canList: openMarket(team, day) && row.instance !== undefined && day - opening(team, row) >= holdingDays(row)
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
      if (draftMarket(team)) throw new Error("Vyber konkrétny klub, ktorý hráča kupuje.");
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
  for (const row of team.contracts) if (contractEnd(team, row, day) <= day) {
    const decision = retirementDecision(next, row, day);
    next = depart(next, decision.row, day, decision.retired ? "retired" : "expired");
  }
  if (team.contracts.some(row => row.instance?.lifecycle)) {
    next = { ...next, contracts: next.contracts.map(row => retirementNotice(row, day, contractEnd(next, row, day))) };
  }
  if (day > seasonStart(team) + rules.marketCloseDay) return next;
  return { ...next, contracts: next.contracts.map(row => updateMarket(next, row, day)) };
}

function rowSaleFloor(row: OwnedContract, development: number, floor: number, developedFloor: number) {
  return row.signingFeeEUR * (development >= ECONOMY_CALIBRATION.ai.youthMinGain ? developedFloor : floor);
}

function automatic(club: AIClub, day: number, blocked?:ReadonlySet<string>): AIClub {
  let team = daily(club, day);
  if (!openMarket(team, day) || day % rules.offerDays !== 0) return team;
  const archetype = team.manager.archetype;
  const value = (row: OwnedContract) => row.instance ? instanceOverall(row.instance) : 60;
  const policy = ECONOMY_CALIBRATION.ai;
  const qualified = (row: OwnedContract) => {
    const [, , , , , , , , minutes] = playerWellbeing(row);
    const market = playerValuation(team, row, day);
    if (archetype === "star" && (minutes >= policy.protectedMinutes || value(row) >= policy.starOVR)) return false;
    return archetype !== "youth" || market.development >= policy.youthMinGain || minutes < policy.protectedMinutes / 2;
  };
  const rank = (row: OwnedContract) => {
    const [, , , , , , , , minutes] = playerWellbeing(row);
    const quality = value(row), salary = currentWage(team, row, day);
    const appraisal = playerValuation(team, row, day);
    const market = appraisal.market;
    if (team.economyRules && archetype === "youth") {
      const headroom = row.instance?.potential?.[3] ? Math.max(0, row.instance.potential[2] - quality) : 0;
      return appraisal.development * policy.youthRealization - headroom * policy.youthUpside - minutes * policy.rotationGain;
    }
    if (team.economyRules && archetype === "budget") return salary * Math.min(policy.budgetWageMonths, appraisal.remaining / 30) / 100 - minutes;
    if (team.economyRules && archetype === "moneyball") return (market - row.signingFeeEUR + salary * 2) / 750 - minutes * policy.rotationGain;

    if (archetype === "budget") return 2 * salary / 120 + quality * -.4 - Math.max(0, minutes) * .8;
    if (archetype === "moneyball") return 1.4 * salary / 120 - market / 2500 - Math.max(0, minutes) * .7;
    const age = row.instance?.potential?.[3] ? row.instance.potential[2] - quality : 0;
    const source = resolveContractPlayer(row);
    const tactic = archetype === "defensive" ? source?.attributes.interiorDefense.value
      : archetype === "offensive" ? source?.attributes.threePointShooting.value : undefined;
    return salary / 240 - quality * (archetype === "star" ? 1 : .65) - Math.max(0, minutes)
      - (archetype === "youth" ? age * 1.6 : 0) - (tactic ?? 0) * .23;
  };
  const future = (current: Team) => current.contracts.filter(row => contractEnd(current,row,day)>day+rules.extensionWindow);
  const buffer = 8;
  if (team.contracts.length >= rules.aiMinRoster && (team.departed ?? []).filter(row => (row.reason === "sale" || row.reason === "transfer") && row.day > (team.seasonAccounting?.throughDay ?? -Infinity)).length < rules.aiSales) {
    const request = draftMarket(team)?team.contracts.find(row=>wantsTransfer(row)&&!unavailable(row)&&contractActionQuote(team,row,day).canList&&selectable(team,row)):undefined;
    if(request)team=act(team,request,day,"list");
    let listed = draftMarket(team)?team.contracts.filter(row=>row.market?.listed!==undefined).sort((a,b)=>Number(wantsTransfer(b))-Number(wantsTransfer(a))||a.playerId.localeCompare(b.playerId))[0]:team.contracts.find(row=>row.market?.listed!==undefined);
    if (team.economyRules && listed?.market?.listed !== undefined
      && day - listed.market.listed >= rules.offerDays * policy.reviewWeeks && !currentOffer(listed, day) && !wantsTransfer(listed)) {
      team = act(team, listed, day, "withdraw");
      listed = undefined;
    }
    if (listed) {
      const offer = currentOffer(listed, day);
      const valueQuote = playerValuation(team, listed, day);
      const floor = !team.economyRules ? 0 : rowSaleFloor(listed, valueQuote.development, policy.saleFloor, policy.highValueReserve);
      if (!draftMarket(team) && offer && offer.price - offer.fee >= floor && contractActionQuote(team, listed, day).canAccept) {
        const projected = act(team, listed, day, "accept", offer.id);
        const foreign = projected.contracts.filter(row => gameForeignStatus(resolveContractPlayer(row)!) !== "domestic").length;
        const canKeepRotation = !team.generation || availableMatchday(future(projected),careerCatalog(projected),true).length>=buffer;
        if (canKeepRotation && careerCatalog(team).some(player => !blocked?.has(player.id)&&(foreign < MATCHDAY_RULES.maximumForeignPlayers || gameForeignStatus(player) === "domestic")
          && signingAssessment({ ...projected, calendar: { day } }, player).allowed)) team = projected;
      }
    } else {
      const candidate = [...team.contracts].sort((a, b) => Number(wantsTransfer(b))-Number(wantsTransfer(a)) || rank(b) - rank(a) || a.playerId.localeCompare(b.playerId))
        .find(row => (!team.economyRules || wantsTransfer(row) || qualified(row)) && !unavailable(row) && contractActionQuote(team, row, day).canList && selectable(team, row));
      if (candidate) team = act(team, candidate, day, "list");
    }
  }
  const needDepth = !!team.generation && availableMatchday(future(team),careerCatalog(team),true).length<buffer;
  const candidate = [...team.contracts].sort((a, b) => rank(a) - rank(b)).find(row => {
    if (row.market?.listed !== undefined || row.extensions?.some(extension => extension.day > (team.seasonAccounting?.throughDay ?? 0)) || !needDepth && value(row) < (archetype === "budget" ? 79 : 74)) return false;
    const quote = contractActionQuote(team, row, day);
    return quote.canExtendAt(quote.request);
  });
  return candidate ? act(team, candidate, day, "extend", playerValuation(team, candidate, day).request) : team;
}

export function runTransferDay(career: CampaignCareer, day: number): CampaignCareer {
  if (career.transferStartDay === undefined || day <= career.calendar.day) return career;
  const next = daily(career, day);
  const index=career.world&&draftMarket(career)?ownershipIndex([next,...career.world.clubs]):undefined;
  const blocked=index?new Set([...index.owners.keys(),...index.retired]):undefined;
  return career.world ? { ...next, world: { ...career.world, clubs: career.world.clubs.map(club => automatic(club, day,blocked)) } } : next;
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
    if (reason === "transfer") {
      const source = `${key(contract)}:transfer:${day}`;
      entries.push({ category:"playerSale", day, source, amount:departure.gross!, description:`Prestup do ${departure.destination} · ${contract.fullName}` },
        { category:"transferFee", day, source, amount:-fee, description:`Prestupový poplatok · ${contract.fullName}` });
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
  const version = offer.rulesVersion ?? 1;
  if (version === 2 ? team.economyRules !== 2 || !integer(offer.development, 0, ECONOMY_CALIBRATION.developmentCap)
    : offer.rulesVersion !== undefined || offer.development !== undefined) return false;
  const premium = version === 2 ? ECONOMY_CALIBRATION.domestic.rights : 0;
  const quote = quoteOffer(team.clubId, row, window, offer.rights, offer.development ?? 0, version);
  return offer.id === quote.id && isGameDay(offer.created) && offer.created <= day
    && offer.created <= seasonStart(team) + rules.marketCloseDay && row.market?.reviewed === window
    && offer.created > (row.market?.listed ?? Infinity) && offer.created >= opening(team, row) + holdingDays(row)
    && offer.expires === offer.created + rules.offerLifetime && integer(offer.market, 1)
    && integer(offer.rights, 1, Math.round(offer.market * (1 + premium))) && integer(offer.price, 1) && quote.price === offer.price
    && offer.fee === quote.fee && quote.requested;
}

export function validTransferState(team: Team & { payroll?: Payroll }, day: number, initial: number | undefined,
  validContract: (value: unknown) => value is OwnedContract) {
  if (initial === undefined) return team.transferStartDay === undefined && team.departed === undefined
    && team.contracts.every(row => row.generation === undefined && row.extensions === undefined && row.market === undefined && row.playingTime===undefined);
  if (team.transferStartDay !== initial || !isGameDay(initial) || initial > day || !team.payroll
    || (team.departed !== undefined && !Array.isArray(team.departed))) return false;
  const archive = team.departed ?? [];
  if (!archive.every((row, i) => row && validContract(row.contract) && isGameDay(row.day) && row.day >= initial
    && row.day >= (archive[i - 1]?.day ?? initial) && row.day <= day
    && ["sale", "release", "expired", "retired", "transfer"].includes(row.reason) && (row.reason === "expired" || row.reason === "retired" || row.day <= seasonStart(team) + rules.marketCloseDay))) return false;
  if (team.contracts.filter(row => row.market?.listed !== undefined).length > rules.listingLimit) return false;
  const byPlayer = new Map<string, number>();
  for (const row of [...archive.map(record => record.contract), ...team.contracts]) {
    if(row.transferFrom!==undefined&&(!draftMarket(team)||row.transferFrom===team.clubId))return false;
    const generation = byPlayer.get(row.playerId) ?? 0;
    if ((row.generation ?? 0) !== generation || (row.generation !== undefined && !integer(row.generation, 1))) return false;
    byPlayer.set(row.playerId, generation + 1);
    const end = archive.find(record => record.contract === row)?.day ?? day;
    const previous = archive.find(record => record.contract.playerId === row.playerId && (record.contract.generation ?? 0) === generation - 1);
    const started = contractualDay(row.signedAt);
    if(row.playingTime!==undefined&&(!draftMarket(team)||started===undefined||!validPlayingTime(row.playingTime,started,end)))return false;
    if (generation && (!previous || previous.reason === "retired" || started === undefined || started > end || started - previous.day < rules.returnDays)) return false;
    if (row.extensions !== undefined) {
      if (!Array.isArray(row.extensions) || row.extensions.length > (team.seasonOpening?.ordinal ?? 1) * rules.maxExtensions) return false;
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
        && (!i || point[0] - all[i - 1][0] >= rules.valuationDays) && integer(point[1], 0) && integer(point[2], 0, Math.round(point[1] * (1 + (team.economyRules ? ECONOMY_CALIBRATION.domestic.rights : 0)))))
      || (market.listed !== undefined && !integer(market.listed, initial, end))
      || (market.reviewed !== undefined && !integer(market.reviewed, 0, Math.floor((end - GAME_START_DAY) / rules.offerDays)))
      || (market.offered !== undefined && !integer(market.offered, 0, Math.ceil((end - GAME_START_DAY) / rules.offerDays) + 1))
      || (market.offer !== undefined && (!market.offer || !validOffer(team, row, market.offer, end))))) return false;
  }
  return archive.every(({ contract, day, reason, fee, destination, gross }) => {
    if (reason !== "transfer" && (destination !== undefined || gross !== undefined)) return false;
    const termEnd = contractEnd(team, contract, day);
    if (reason === "transfer") return draftMarket(team) && !contract.academyOrigin && day < termEnd && !!destination && destination !== team.clubId && !!findClub(destination) && integer(gross, 1) && fee === transferFee(gross!, team.economyRules ?? 1) && contract.market?.listed !== undefined && contract.market.listed>=opening(team,contract)+holdingDays(contract);
    if (reason === "sale") return day < termEnd && fee === currentOffer(contract, day)?.fee && integer(fee, 0);
    if (reason === "release") return day < termEnd && fee === releaseFee(team, contract, day);
    if (reason === "retired") {
      const notice = contract.instance?.lifecycle?.notice;
      if (notice === undefined || day - notice < AGING.retirement.noticeDays || contract.instance?.lifecycle?.deferred !== undefined) return false;
    }
    return day >= termEnd && fee === 0;
  });
}

/** Actual club-to-club purchase: seller receives the same amount debited from buyer, less levy. */
type DealTeam = CampaignCareer | AIClub;
export function clubTransferQuote(seller:DealTeam,buyer:DealTeam,playerId:string,day:number,offeredPrice?:number) {
  const row=seller.contracts.find(c=>c.playerId===playerId);
  const player=row&&resolveContractPlayer(row);
  if(!row||!player||row.academyOrigin||!row.instance||!draftMarket(seller)||!draftMarket(buyer)||seller.clubId===buyer.clubId) return undefined;
  if(!openMarket(seller,day)||!openMarket(buyer,day)||row.market?.listed===undefined||row.market.listed<opening(seller,row)+holdingDays(row)||!selectable(seller,row)
    ||contractEnd(seller,row,day)<=day||activeLifecycleNotice(row)) return undefined;
  const role=player.positions[0],depth=role?buyer.contracts.filter(c=>resolveContractPlayer(c)?.positions.includes(role)).length:2;
  const average=buyer.contracts.length?buyer.contracts.reduce((sum,c)=>sum+(c.instance?instanceOverall(c.instance):60),0)/buyer.contracts.length:60;
  if("manager" in buyer && buyer.contracts.length>=10){
    if(depth>=2&&instanceOverall(row.instance)<average)return undefined;
  }
  const referencePrice=Math.max(100,Math.round(playerValuation(seller,row,day).rights/100)*100);
  const requested=wantsTransfer(row);
  // A requested departure weakens the AI seller's bargaining position; short rosters are protected.
  const reserve="manager" in seller?(requested ? .75 : seller.contracts.length<=9 ? .95 : .85):.65;
  const ceiling="manager" in buyer?Math.min(1.25,1.05+(depth<2 ? .08 : 0)+(instanceOverall(row.instance)>average+5 ? .07 : 0)
    +(buyer.manager.archetype==="star" ? .05 : 0)-(buyer.manager.archetype==="budget" ? .05 : 0)):1.25;
  const minimumPrice=Math.max(100,Math.ceil(referencePrice*reserve/100)*100);
  const maximumBid=Math.max(100,Math.floor(referencePrice*ceiling/100)*100);
  const context={...buyer,world:undefined,calendar:{day}};
  // At least the fee and all contractual wages must be secured. The cap comes from actual cash and payroll reserves.
  const base=signingAssessment(context,player,{feeEUR:referencePrice});
  const affordable=Math.floor(Math.min(base.cashAfterEUR+referencePrice,base.freeAfterEUR+referencePrice)/100)*100;
  const maximumPrice=Math.min(maximumBid,affordable);
  const price=offeredPrice??referencePrice;
  const validPrice=Number.isSafeInteger(price)&&price>=100&&price%100===0&&price>=minimumPrice&&price<=maximumPrice;
  const assessment=validPrice&&price!==referencePrice?signingAssessment(context,player,{feeEUR:price}):base;
  const candidate=Math.min(maximumPrice,Math.max(minimumPrice,Number.isFinite(price)?Math.round(price/100)*100:referencePrice));
  const counteroffer=!validPrice&&candidate>=minimumPrice&&signingAssessment(context,player,{feeEUR:candidate}).allowed?candidate:undefined;
  const reasons=validPrice?assessment.reasons:counteroffer!==undefined
    ?[price<minimumPrice?"Predávajúci odmietol nízku cenu.":"Kupujúci neakceptuje takúto cenu."]
    :[...assessment.reasons,"Na dohodu nie je dostupná prijateľná cena."];
  return {referencePrice,price,levy:validPrice?transferFee(price,seller.economyRules??1):0,monthlyWage:assessment.monthlyWageEUR,
    allowed:validPrice&&assessment.allowed,reasons,minimumPrice,maximumPrice,counteroffer,requested};
}

export function executeClubTransfer(career:CampaignCareer,sellerId:string,buyerId:string,playerId:string,expectedPrice:number,offeredPrice?:number):CampaignCareer {
  if(!draftMarket(career)||!career.world)throw new Error("Prestup medzi klubmi je dostupný v kariére s draftom.");
  const day=career.calendar.day;
  const teams:DealTeam[]=[career,...career.world.clubs];
  const seller=teams.find(t=>t.clubId===sellerId),buyer=teams.find(t=>t.clubId===buyerId);
  if(!seller||!buyer)throw new Error("Klub neexistuje.");
  const quote=clubTransferQuote(seller,buyer,playerId,day,offeredPrice);
  if(!quote||quote.referencePrice!==expectedPrice)throw new Error("Prestup nie je možný alebo sa zmenila referenčná cena.");
  if(!quote.allowed)throw new Error(quote.reasons.join(" ")+(quote.counteroffer!==undefined?` Protinávrh: ${quote.counteroffer} €.`:""));
  const row=seller.contracts.find(c=>c.playerId===playerId)!;
  const departed=rotate({...seller,contracts:seller.contracts.filter(c=>c!==row),
    departed:[...(seller.departed??[]),{contract:row,day,reason:"transfer" as const,fee:quote.levy,gross:quote.price,destination:buyerId}],
    budgetEur:seller.budgetEur+quote.price-quote.levy,revision:seller.revision+1});
  const signed=signPlayer({...buyer,world:undefined,calendar:career.calendar},resolveContractPlayer(row)!,gameDate(day),{feeEUR:quote.price});
  const incoming=signed.contracts.at(-1)!;
  // Contract identity and wages restart; player development, aging and fitness travel with the athlete.
  const received=rotate({...buyer,budgetEur:signed.budgetEur,transactions:signed.transactions,revision:signed.revision,
    contracts:[...buyer.contracts,{...incoming,transferFrom:sellerId,morale:row.morale,fitness:row.fitness,injuryStatus:row.injuryStatus,
      instance:{...row.instance!,id:incoming.instance!.id}}]});
  const own=career.clubId===sellerId?departed:career.clubId===buyerId?received:career;
  return {...career,...own,revision:career.revision+1,world:{...career.world,
    clubs:career.world.clubs.map(t=>t.clubId===sellerId?departed as AIClub:t.clubId===buyerId?received as AIClub:t)}};
}

/** One AI-to-AI transaction per market week, before free-agent recruitment. */
export function tradeBetweenAI(career:CampaignCareer,day:number) {
  if(!draftMarket(career)||!career.world||day%rules.offerDays!==0)return career.world;
  const teams=career.world.clubs;
  const current={...career,calendar:{...career.calendar,day}};
  for(const buyer of [...teams].sort((a,b)=>a.contracts.length-b.contracts.length||a.clubId.localeCompare(b.clubId))){
    if(buyer.contracts.length>=12)continue;
    const offers=teams.filter(s=>s.clubId!==buyer.clubId&&s.contracts.length>=rules.aiMinRoster).flatMap(seller=>
      seller.contracts.flatMap(row=>{
        const reference=clubTransferQuote(seller,buyer,row.playerId,day);
        const quote=reference&&clubTransferQuote(seller,buyer,row.playerId,day,reference.minimumPrice);
        return quote?.allowed?[{seller,row,quote}]:[];
      })).sort((a,b)=>Number(b.quote.requested)-Number(a.quote.requested)||a.quote.price-b.quote.price||a.row.playerId.localeCompare(b.row.playerId));
    if(offers.length){const {seller,row,quote}=offers[0];return executeClubTransfer(current,seller.clubId,buyer.clubId,row.playerId,quote.referencePrice,quote.price).world;}
  }
  return career.world;
}
