import type { CampaignCareer } from "./career-state";
import { validateMatchday } from "./players/roster";
import { POSITIONS, type Position, type Player } from "./players/types";

export const TACTICS_OPTIONS = {
  tempo: [{ value: "slow", label: "Pomalé" }, { value: "balanced", label: "Vyvážené" }, { value: "fast", label: "Rýchle" }],
  offense: [{ value: "inside", label: "Pod kôš" }, { value: "balanced", label: "Vyvážené" }, { value: "threes", label: "Trojky" }],
  defense: [{ value: "man", label: "Osobná" }, { value: "zone", label: "Zónová" }],
  intensity: [{ value: "conserve", label: "Šetriaca" }, { value: "standard", label: "Štandardná" }, { value: "high", label: "Vysoká" }],
} as const;
export type TacticsSettings = { [K in keyof typeof TACTICS_OPTIONS]: typeof TACTICS_OPTIONS[K][number]["value"] };
export type RotationRow = { playerId: string; minutes: Record<Position, number> };
export type TacticsPlan = {
  version: 1;
  starters: Record<Position, string>;
  rotation: RotationRow[];
  settings: TacticsSettings;
};
export function emptyMinutes(): Record<Position, number> { return { PG: 0, SG: 0, SF: 0, PF: 0, C: 0 }; }
export function emptyTactics(): TacticsPlan {
  return { version: 1, starters: { PG: "", SG: "", SF: "", PF: "", C: "" }, rotation: [], settings: { tempo: "balanced", offense: "balanced", defense: "man", intensity: "standard" } };
}
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
/** Structural save guard. Contextual validity is checked again against the current nomination. */
export function isTacticsPlan(value: unknown): value is TacticsPlan {
  if (!object(value) || value.version !== 1 || !object(value.starters) || !object(value.settings) || !Array.isArray(value.rotation) || value.rotation.length > 12) return false;
  const { starters, settings, rotation } = value;
  return Object.keys(starters).length === 5 && POSITIONS.every(role => typeof starters[role] === "string")
    && Object.keys(TACTICS_OPTIONS).every(key => (TACTICS_OPTIONS[key as keyof TacticsSettings] as readonly { value: string }[]).some(option => option.value === settings[key]))
    && new Set(rotation.map(row => object(row) ? row.playerId : null)).size === rotation.length
    && rotation.every(row => {
      if (!object(row) || typeof row.playerId !== "string" || !row.playerId || !object(row.minutes)) return false;
      const minutes = row.minutes;
      return Object.keys(minutes).length === 5 && POSITIONS.every(role => typeof minutes[role] === "number" && Number.isInteger(minutes[role]) && minutes[role] >= 0 && minutes[role] <= 40);
    });
}
export function validateTactics(plan: TacticsPlan, career: Pick<CampaignCareer, "confirmedMatchday" | "contracts">, catalog: Player[]) {
  const nomination = validateMatchday(career.confirmedMatchday, career.contracts, catalog);
  const errors = [...nomination.errors];
  const roleMinutes = emptyMinutes();
  const playerMinutes: Record<string, number> = {};
  if (!isTacticsPlan(plan)) return { valid: false, errors: [...errors, "Taktický plán má neplatný formát alebo minúty mimo celého rozsahu 0–40."], roleMinutes, playerMinutes, totalMinutes: 0, slots: nomination.slots };
  for (const row of plan.rotation) {
    playerMinutes[row.playerId] = POSITIONS.reduce((sum, role) => sum + row.minutes[role], 0);
    for (const role of POSITIONS) roleMinutes[role] += row.minutes[role];
    if (!career.confirmedMatchday.includes(row.playerId)) errors.push("Rotácia obsahuje hráča mimo aktuálnej nominácie. Uprav alebo odstráň jeho minúty.");
    if (playerMinutes[row.playerId] > 40) errors.push(`${career.contracts.find(c => c.playerId === row.playerId)?.fullName ?? row.playerId}: súčet minút prekračuje 40.`);
  }
  const starterIds = POSITIONS.map(role => plan.starters[role]);
  if (new Set(starterIds.filter(Boolean)).size !== starterIds.filter(Boolean).length) errors.push("Jeden hráč nemôže obsadiť viac miest v základnej päťke.");
  for (const role of POSITIONS) {
    const id = plan.starters[role];
    if (!id) errors.push(`${role}: vyber hráča základnej päťky.`);
    else if (!career.confirmedMatchday.includes(id)) errors.push(`${role}: hráč základnej päťky nie je v aktuálnej nominácii.`);
    else if (!(plan.rotation.find(row => row.playerId === id)?.minutes[role])) errors.push(`${role}: hráč základnej päťky musí mať na tomto mieste aspoň jednu minútu.`);
    if (roleMinutes[role] !== 40) errors.push(`${role}: rozdeľ presne 40 minút (teraz ${roleMinutes[role]}).`);
  }
  return { valid: errors.length === 0, errors: Array.from(new Set(errors)), roleMinutes, playerMinutes, totalMinutes: Object.values(roleMinutes).reduce((sum, n) => sum + n, 0), slots: nomination.slots };
}
export function saveTactics(career: CampaignCareer, plan: TacticsPlan, catalog: Player[]): CampaignCareer {
  const result = validateTactics(plan, career, catalog);
  if (!result.valid) throw new Error(result.errors.join(" "));
  return { ...career, revision: career.revision + 1, tactics: structuredClone(plan) };
}

/** Explicit manager recommendations; never writes factual player positions. */
export function recommendStarters(ids: string[], catalog: Player[], energy: Record<string, number>) {
  const starters = emptyTactics().starters;
  const used = new Set<string>();
  const rested = ids.filter(id => (energy[id] ?? 90) >= 35);
  const pool = rested.length >= 5 ? rested : ids;
  for (const role of POSITIONS) {
    const candidates = pool.filter(id => !used.has(id) && catalog.some(p => p.id === id));
    candidates.sort((a, b) => {
      const score = (id: string) => {
        const p = catalog.find(p => p.id === id)!;
        return p.overallRating * (.65 + .35 * (energy[id] ?? 90) / 99) + (p.positions.includes(role) ? 8 : 0);
      };
      return score(b) - score(a) || a.localeCompare(b);
    });
    starters[role] = candidates[0] ?? "";
    if (starters[role]) used.add(starters[role]);
  }
  return starters;
}

export type RotationPreference = "balanced" | "rest" | "strong";
/** Cover 40 minutes per role, preserve five distinct starters and each player's 40-minute cap. */
export function automaticRotation(starters: Record<Position, string>, ids: string[], preference: RotationPreference = "balanced", energy: Record<string, number> = {}): RotationRow[] {
  const starterIds = POSITIONS.map(role => starters[role]);
  if (starterIds.some(id => !id || !ids.includes(id)) || new Set(starterIds).size !== 5) return [];
  const uniqueIds = Array.from(new Set(ids));
  const rows = uniqueIds.map(playerId => ({ playerId, minutes: emptyMinutes() }));
  const bench = uniqueIds.filter(id => !starterIds.includes(id) && (energy[id] ?? 90) >= 35);
  const target = bench.length ? preference === "rest" ? 24 : preference === "strong" ? 36 : 30 : 40;
  const total = (row: RotationRow) => POSITIONS.reduce((sum, role) => sum + row.minutes[role], 0);
  for (const role of POSITIONS) rows.find(row => row.playerId === starters[role])!.minutes[role] = target;
  for (const role of POSITIONS) {
    let remaining = 40 - target;
    // Spread bench workload first, then use spare starter capacity when the bench is small.
    const order = [...bench, ...starterIds.filter(id => id !== starters[role]), starters[role]];
    while (remaining > 0) {
      const available = order.map(id => rows.find(row => row.playerId === id)!).filter(row => total(row) < 40);
      if (!available.length) throw new Error("Minúty sa nepodarilo rozdeliť.");
      available.sort((a, b) => (bench.includes(a.playerId) ? 0 : 1) - (bench.includes(b.playerId) ? 0 : 1) || total(a) - total(b) || order.indexOf(a.playerId) - order.indexOf(b.playerId));
      available[0].minutes[role]++; remaining--;
    }
  }
  return rows;
}
