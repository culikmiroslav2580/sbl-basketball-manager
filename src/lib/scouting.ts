import { academyRoster } from "./youth-academy";
import { findScout, scoutSlots, type Scout } from "../data/scouts";
import type { CampaignCareer } from "./career-state";
import {
  allStaffContracts,
  coachContractEnd,
  type CoachContract,
} from "./coaching-staff-state";
import { upgradeLevel } from "./club-bonuses";
import { financialSummary } from "./players/economy";
import { careerCatalog, resolveCatalogPlayer } from "./players/generation";
import { playerAge } from "./players/lifecycle-age";
import { resolvePotential, type Potential } from "./players/potential";
import { gameForeignStatus } from "./players/roster";
import { stableHash } from "./players/ratings";
import { ATTRIBUTE_KEYS, type Player } from "./players/types";
import { marketCatalog } from "./players/market-rounds";
import { GAME_START_DAY, isGameDay } from "./game-calendar";

export const levels = [
  { name: "Základné hodnotenie", days: 5, cost: 150, error: 8 },
  { name: "Detailná analýza", days: 11, cost: 400, error: 6 },
  { name: "Komplexný report", days: 20, cost: 850, error: 4 },
] as const;
type Estimate = {
  overall: number;
  low: number;
  high: number;
  margin: number;
  attributes: number[];
  price: number;
  age: number | null;
};
type Task = {
  id: string;
  playerId: string;
  scoutId: string;
  start: number;
  due: number;
  cost: number;
  level: number;
  facility: number;
  report?: Estimate;
};
type Watch = {
  playerId: string;
  note: string;
  priority: number;
  prices: [number, number][];
};
export type Scouting = {
  version: 1;
  tasks: Task[];
  shortlist: Watch[];
  readThrough: number;
};
type Team = Pick<
  CampaignCareer,
  | "clubId"
  | "generation"
  | "season"
  | "staff"
  | "scouting"
  | "academy"
  | "contracts"
  | "budgetEur"
  | "initialBudgetEur"
  | "revision"
  | "development"
  | "payroll"
  | "departed"
>;
const office = (team: Team): Scouting =>
  team.scouting ?? { version: 1, tasks: [], shortlist: [], readThrough: 0 };
export const taskCosts = (team: Team) =>
  office(team).tasks.reduce((sum, row) => sum + row.cost, 0);
export const activeScouts = (team: Team) =>
  (team.staff?.hires ?? []).filter((row) => findScout(row[0]));
export const unread = (team: Team) =>
  office(team).tasks.filter((t) => t.report && t.due > office(team).readThrough)
    .length;
export function acknowledge(team: CampaignCareer) {
  return {
    ...team,
    revision: team.revision + 1,
    scouting: { ...office(team), readThrough: team.calendar.day },
  };
}
function target(team: Team, id: string) {
  const player = id.startsWith("youth1:") ? academyRoster(team, true).find(row=>row.profile.id === id)?.profile : careerCatalog(team).find((p) => p.id === id);
  if (!player) throw new Error("Hráč nie je v tejto kariére.");
  return player;
}
function afford(team: Team, fee: number, wage = 0, months = 0) {
  const f = financialSummary(team);
  return (
    !f.unpaidWagesEUR &&
    f.uncommittedCashEUR >= fee + wage * months &&
    f.staffMonthlyPayrollEUR + wage <= f.staffMonthlyCapacityEUR
  );
}
export function hireScout<T extends Team>(team: T, id: string, day: number): T {
  const s = findScout(id);
  if (
    !s ||
    !isGameDay(day) ||
    activeScouts(team).length >= scoutSlots ||
    activeScouts(team).some((row) => row[0] === id)
  )
    throw new Error("Skaut nie je dostupný alebo sú obe miesta obsadené.");
  if (!afford(team, s.signingFeeEUR, s.monthlyWageEUR, s.contractMonths))
    throw new Error("Chýba voľná rezerva alebo kapacita miezd personálu.");
  const row: CoachContract = [
    id,
    s.signingFeeEUR,
    s.monthlyWageEUR,
    s.contractMonths,
    day,
  ];
  return {
    ...team,
    revision: team.revision + 1,
    budgetEur: team.budgetEur - row[1],
    staff: {
      ...team.staff,
      version: 1,
      hires: [...(team.staff?.hires ?? []), row],
    },
  };
}

const clamp = (n: number) => Math.max(1, Math.min(99, Math.round(n)));
// Stable signed errors. A second observation narrows the uncertainty without rerolling the player.
export function evaluate(
  player: Player,
  club: string,
  day: number,
  scout?: Scout,
  level = 0,
  previous = 0,
): Estimate {
  const age = playerAge(player, day);
  const local = gameForeignStatus(player) === "domestic";
  const specialist =
    scout &&
    ((scout.specialty === "Slovensko" && local) ||
      (scout.specialty === "Zahraničie" && !local) ||
      (scout.specialty === "Mládež" && age.age <= 23) ||
      (scout.specialty === "Profesionáli" && age.age > 23));
  const scale = (skill: number) =>
    scout
      ? (levels[level].error *
          (1.34 -
            (skill * 0.7 + scout.analysis * 0.3) / 100 -
            (specialist ? 0.08 : 0))) /
        Math.sqrt(1 + Math.min(3, previous) * 0.35)
      : 12;
  const margin = Math.max(1, Math.round(scale(scout?.ability ?? 0)));
  const spread = Math.max(2, Math.round(scale(scout?.insight ?? 0) * 1.25));
  function error(key: string, width: number) {
    const hash = stableHash(`report1:${key}:${club}:${player.id}`);
    return Math.round(((hash % 10007) / 5003 - 1) * width * 1.15);
  }
  const overall = player.generated
    ? clamp(player.overallRating + error("overall", margin))
    : player.overallRating;
  const ceiling = resolvePotential(player)[2];
  const center = clamp(ceiling + error("projection", spread));
  return {
    overall,
    margin: player.generated ? margin : 0,
    low: clamp(center - spread),
    high: clamp(center + spread),
    attributes: ATTRIBUTE_KEYS.map((key) =>
      key === "potential"
        ? center
        : clamp(
            player.attributes[key].value +
              (player.generated ? error(key, margin * 1.4) : 0),
          ),
    ),
    price: player.marketValueEUR,
    age: age.basis === "simulated" ? null : age.age,
  };
}
export function latest(team: Team, id: string) {
  return office(team).tasks.findLast((t) => t.playerId === id && t.report);
}
export function visiblePotential(team: Team, player: Player): Potential {
  player = resolveCatalogPlayer(player.id) ?? player;
  const report = latest(team, player.id)?.report;
  if (!report && !player.generated) return resolvePotential(player);
  const estimate = report ?? evaluate(player, team.clubId, GAME_START_DAY);
  return [1, estimate.low, estimate.high, 1];
}
export function visiblePlayer(team: Team, p: Player): Player {
  const report = latest(team, p.id)?.report;
  if (!p.generated && !report) return p;
  const e = report ?? evaluate(p, team.clubId, GAME_START_DAY);
  const known = !p.generated || team.contracts.some((c) => c.playerId === p.id);
  const overall = known ? p.overallRating : e.overall;
  const attributes = { ...p.attributes };
  ATTRIBUTE_KEYS.forEach((key, i) => {
    if (!known || key === "potential")
      attributes[key] = { ...attributes[key], value: e.attributes[i] };
  });
  const potential = attributes.potential.value;
  return {
    ...p,
    overallRating: overall,
    overall,
    potential,
    attributes,
    scoutRange: [1, e.low, e.high, 1],
    ...(p.generated
      ? {
          generated: {
            ...p.generated,
            ceiling: potential,
            potentialBand: 0 as const,
          },
        }
      : {}),
  };
}
export const duration = (team: Team, s: Scout, level: number) =>
  reportDays(s, level, upgradeLevel(team.development, "coaches"));
const reportDays = (s: Scout, level: number, facility: number) =>
  Math.ceil(levels[level].days * (1.25 - s.speed / 200 - facility * 0.025));
export function orderReport<T extends Team>(
  team: T,
  id: string,
  scoutId: string,
  level: number,
  day: number,
): T {
  target(team, id);
  if (id.startsWith("youth1:") && !academyRoster(team).some(row=>row.profile.id===id)) throw new Error("Talent už nie je v akadémii.");
  const state = office(team),
    contract = activeScouts(team).find((row) => row[0] === scoutId);
  if (
    !contract ||
    !Number.isInteger(level) ||
    !levels[level] ||
    !isGameDay(day) ||
    day < contract[4]
  )
    throw new Error("Neplatná úloha.");
  const due = day + duration(team, findScout(scoutId)!, level);
  if (!isGameDay(due) || due >= coachContractEnd(contract))
    throw new Error("Zmluva skauta skončí pred odovzdaním reportu.");
  if (
    state.tasks.some(
      (t) => !t.report && (t.scoutId === scoutId || t.playerId === id),
    )
  )
    throw new Error("Skaut alebo hráč už má aktívnu úlohu.");
  const cost = levels[level].cost;
  if (!afford(team, cost))
    throw new Error("Nedostatok disponibilných financií.");
  const task = {
    id: [team.clubId, scoutId, day].join(":"),
    playerId: id,
    scoutId,
    start: day,
    facility: upgradeLevel(team.development, "coaches"),
    due,
    cost,
    level,
  };
  return {
    ...team,
    budgetEur: team.budgetEur - cost,
    revision: team.revision + 1,
    scouting: { ...state, tasks: [...state.tasks, task] },
  };
}
export function completeReports<T extends Team>(team: T, day: number): T {
  const state = office(team);
  if (!state.tasks.some((t) => !t.report && t.due <= day)) return team;
  return {
    ...team,
    scouting: {
      ...state,
      tasks: state.tasks.map((t) => {
        if (t.report || t.due > day) return t;
        const previous = state.tasks.filter(
          (x) => x.playerId === t.playerId && x.report,
        );
        const result = evaluate(
          target(team, t.playerId),
          team.clubId,
          t.due,
          findScout(t.scoutId),
          t.level,
          previous.length,
        );
        return { ...t, report: result };
      }),
    },
  };
}
export function watch(
  team: CampaignCareer,
  id: string,
  note = "",
  priority = 1,
) {
  if (id.startsWith("youth1:")) throw new Error("Zoznam sledovaných je určený pre hráčsky trh.");
  const player = marketCatalog(team, [target(team, id)])[0],
    state = office(team);
  if (
    !Number.isInteger(priority) ||
    priority < 0 ||
    priority > 3 ||
    note.length > 500
  )
    throw new Error("Neplatná priorita alebo poznámka.");
  const prices = [
    ...(state.shortlist.find((w) => w.playerId === id)?.prices ?? []),
  ];
  if (prices.at(-1)?.[1] !== player.marketValueEUR)
    prices.push([team.calendar.day, player.marketValueEUR]);
  const shortlist = state.shortlist.filter((w) => w.playerId !== id);
  if (priority) shortlist.push({ playerId: id, note, priority, prices });
  return {
    ...team,
    revision: team.revision + 1,
    scouting: { ...state, shortlist },
  };
}

export function trackPrices(team: CampaignCareer) {
  const state = team.scouting;
  if (!state?.shortlist.length) return team;
  const prices = new Map(
    team.playerMarket?.rounds
      .at(-1)
      ?.players.map((row) => [row.playerId, row.transferValue]),
  );
  const shortlist = state.shortlist.map((row) => {
    const price =
      prices.get(row.playerId) ?? target(team, row.playerId).marketValueEUR;
    if (price === row.prices.at(-1)?.[1]) return row;
    const point: [number, number] = [team.calendar.day, price];
    return { ...row, prices: [...row.prices, point] };
  });
  return { ...team, scouting: { ...state, shortlist } };
}

export function validScouting(team: Team, day: number) {
  const state = team.scouting;
  if (state === undefined) return true;
  if (
    !state ||
    state.version !== 1 ||
    !Array.isArray(state.tasks) ||
    !Array.isArray(state.shortlist) ||
    !Number.isInteger(state.readThrough) ||
    state.readThrough < 0 ||
    state.readThrough > day
  )
    return false;
  const catalog = new Map(careerCatalog(team).map((p) => [p.id, p]));
  const busy = new Map<string, number>(),
    counts = new Map<string, number>();
  for (const t of state.tasks) {
    const scout = findScout(t.scoutId),
      player = catalog.get(t.playerId) ?? academyRoster(team, true).find(row=>row.profile.id===t.playerId)?.profile;
    if (
      !scout ||
      !player ||
      t.id !== [team.clubId, t.scoutId, t.start].join(":") ||
      !Number.isInteger(t.level) ||
      !levels[t.level] ||
      t.cost !== levels[t.level].cost ||
      !isGameDay(t.start) ||
      t.start > day ||
      !isGameDay(t.due) ||
      !Number.isInteger(t.facility) ||
      t.facility < 0 ||
      t.facility > upgradeLevel(team.development, "coaches") ||
      t.due !== t.start + reportDays(scout, t.level, t.facility) ||
      t.due <= day !== !!t.report ||
      !allStaffContracts(team.staff).some(
        (row) =>
          row[0] === t.scoutId &&
          row[4] <= t.start &&
          coachContractEnd(row) > t.due,
      )
    )
      return false;
    for (const key of [t.scoutId, t.playerId]) {
      if ((busy.get(key) ?? 0) > t.start) return false;
      busy.set(key, t.due);
    }
    const previous = counts.get(t.playerId) ?? 0;
    if (
      t.report &&
      JSON.stringify(t.report) !==
        JSON.stringify(
          evaluate(player, team.clubId, t.due, scout, t.level, previous),
        )
    )
      return false;
    counts.set(t.playerId, previous + 1);
  }
  return (
    new Set(state.shortlist.map((w) => w.playerId)).size ===
      state.shortlist.length &&
    state.shortlist.every(
      (w) =>
        catalog.has(w.playerId) &&
        typeof w.note === "string" &&
        w.note.length <= 500 &&
        [1, 2, 3].includes(w.priority) &&
        Array.isArray(w.prices) &&
        w.prices.length &&
        w.prices.every(
          ([d, p]) =>
            isGameDay(d) && d <= day && Number.isSafeInteger(p) && p >= 0,
        ),
    )
  );
}
