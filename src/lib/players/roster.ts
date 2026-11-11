import type { ForeignStatus, OwnedContract, Player } from "./types";

export const MATCHDAY_RULES = { minimumPlayers: 5, maximumPlayers: 12, maximumForeignPlayers: 6 } as const;

/** Verified eligibility overrides the explicit user-confirmed GAME roster classification. */
export function gameForeignStatus(player: Player | undefined): ForeignStatus {
  if (!player) return "unknown";
  return player.foreignPlayerStatus.status !== "unknown" ? player.foreignPlayerStatus.status : player.gameEligibility?.status ?? "unknown";
}

/** Unknown future imports reserve a slot; known Slovak game players do not. */
export function validateForeignSlots(statuses: ForeignStatus[]) {
  const domestic = statuses.filter((status) => status === "domestic").length;
  const foreign = statuses.filter((status) => status === "foreign").length;
  const unknown = statuses.filter((status) => status === "unknown").length;
  // Reserve a foreign slot for every unknown eligibility; never assume domestic.
  return { domestic, foreign, unknown, used: foreign + unknown, limit: MATCHDAY_RULES.maximumForeignPlayers, valid: foreign + unknown <= MATCHDAY_RULES.maximumForeignPlayers };
}

export function validateMatchday(ids: string[], contracts: OwnedContract[], catalog: Player[]) {
  const players = ids.map((id) => catalog.find((p) => p.id === id));
  const slots = validateForeignSlots(players.map((p) => gameForeignStatus(p)));
  const errors: string[] = [];
  if (new Set(ids).size !== ids.length) errors.push("Hráč nesmie byť nominovaný dvakrát.");
  if (ids.length < MATCHDAY_RULES.minimumPlayers || ids.length > MATCHDAY_RULES.maximumPlayers) errors.push("Nominácia musí obsahovať 5 až 12 hráčov.");
  if (ids.some((id) => !contracts.some((c) => c.playerId === id))) errors.push("Nominovať môžeš iba vlastných hráčov.");
  if (players.some((p) => !p)) errors.push("Niektorí hráči už nie sú v aktuálnom katalógu.");
  if (ids.some((id) => contracts.some((c) => c.playerId === id && c.injuryStatus === "injured"))) errors.push("Zranený hráč nemôže byť nominovaný.");
  if (!slots.valid) errors.push("Nominácia prekračuje šesť legionárskych miest. Neoverená spôsobilosť tiež rezervuje miesto.");
  return { valid: errors.length === 0, errors, slots };
}
