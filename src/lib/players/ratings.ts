import { ATTRIBUTE_KEYS, type AttributeKey, type GameAttribute, type Position, type RawPlayer, type RawStats, type StatKey } from "./types";

export const RATING_MODEL_VERSION = "sbl-ratings-2.1";
export const RATING_AS_OF = "2026-11-01";
export const RATING_CONFIG = { baseline: 50, minutesPrior: 300, shootingPrior: 50, defaultAge: 27 } as const;
/** Stable identity-only seed, never interprets names, nationality or club reputation. */
export function stableHash(value: string): number {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
const clamp = (n: number) => Math.max(1, Math.min(99, Math.round(n)));

export function ageOn(birthDate: string | null, date = RATING_AS_OF): number | null {
  if (!birthDate) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  const [refYear, refMonth, refDay] = date.split("-").map(Number);
  return refYear - year - (refMonth < month || (refMonth === month && refDay < day) ? 1 : 0);
}

export function perMinute(stats: RawStats, key: StatKey) {
  return stats.minutes !== null && stats.minutes > 0 && stats[key] !== null ? stats[key]! / stats.minutes : null;
}
export function per36(stats: RawStats, key: StatKey) {
  const value = perMinute(stats, key);
  return value === null ? null : value * 36;
}

const weights: Record<Position, Partial<Record<AttributeKey, number>>> = {
  PG: { passing: 22, ballHandling: 18, threePointShooting: 13, speed: 10, basketballIQ: 10, perimeterDefense: 9, twoPointShooting: 6, stamina: 6, freeThrows: 6 },
  SG: { threePointShooting: 24, twoPointShooting: 12, ballHandling: 12, perimeterDefense: 12, passing: 8, freeThrows: 8, speed: 6, stamina: 6 },
  SF: { twoPointShooting: 18, threePointShooting: 17, perimeterDefense: 15, rebounding: 12, speed: 8, passing: 8, stamina: 6, basketballIQ: 6 },
  PF: { twoPointShooting: 22, rebounding: 22, interiorDefense: 16, blocking: 10, threePointShooting: 8, stamina: 8, passing: 6, basketballIQ: 8 },
  C: { twoPointShooting: 25, rebounding: 25, interiorDefense: 20, blocking: 15, stamina: 8, passing: 7 },
};

export function positionOverall(attributes: Record<AttributeKey, GameAttribute>, position: Position) {
  const entries = Object.entries(weights[position]) as [AttributeKey, number][];
  return clamp(entries.reduce((sum, [key, weight]) => sum + attributes[key].value * weight, 0) / entries.reduce((sum, [, weight]) => sum + weight, 0));
}

export function ratePlayer(raw: RawPlayer) {
  const s = raw.stats;
  const attrs = Object.fromEntries(ATTRIBUTE_KEYS.map((key): [AttributeKey, GameAttribute] => [key, {
    value: 40 + stableHash(`${raw.id}:${key}:2.1`) % 26, basis: "estimate", evidence: [],
    explanation: "PREDBEŽNÝ HERNÝ ODHAD podľa stabilného ID a atribútu. Nejde o overené skautské údaje.",
  }])) as Record<AttributeKey, GameAttribute>;
  function set(key: AttributeKey, value: number, evidence: StatKey[], explanation: string, basis: GameAttribute["basis"] = "statistical") {
    attrs[key] = { value: clamp(value), basis, evidence, explanation };
  }
  function production(key: AttributeKey, stat: StatKey, target: number, prior = 50, basis: GameAttribute["basis"] = "statistical") {
    const rate = per36(s, stat);
    if (rate === null) return;
    const reliability = s.minutes! / (s.minutes! + RATING_CONFIG.minutesPrior);
    const observed = clamp(25 + rate / target * 55);
    set(key, prior * (1 - reliability) + observed * reliability, ["minutes", stat], `Produkcia na 36 minút, zjemnená priorom ${RATING_CONFIG.minutesPrior} minút. Herná kalibrácia, nie meraná schopnosť.`, basis);
  }
  function shooting(key: AttributeKey, made: StatKey, attempted: StatKey, prior: number, volumeTarget: number) {
    const makes = s[made], tries = s[attempted];
    if (makes === null || tries === null || tries === 0 || per36(s, attempted) === null) return;
    const efficiency = (makes + prior * RATING_CONFIG.shootingPrior) / (tries + RATING_CONFIG.shootingPrior);
    const volume = Math.min(1, per36(s, attempted)! / volumeTarget);
    set(key, 20 + efficiency * 65 + volume * 10, ["minutes", made, attempted], "Efektivita zjemnená 50 pokusmi herného prioru a obmedzený príspevok objemu streľby.", "statistical");
  }
  shooting("twoPointShooting", "twoPointMade", "twoPointAttempted", .52, 12);
  // 2PT shooting cannot identify mid-range attempts: never present that as measured.
  shooting("threePointShooting", "threePointMade", "threePointAttempted", .34, 8);
  shooting("freeThrows", "freeThrowMade", "freeThrowAttempted", .72, 6);
  production("passing", "assists", 8);
  production("perimeterDefense", "steals", 2.5, 50, "estimate");
  production("blocking", "blocks", 3);
  if (s.offensiveRebounds !== null && s.defensiveRebounds !== null && s.minutes !== null && s.minutes > 0) {
    const rate = (s.offensiveRebounds + s.defensiveRebounds) / s.minutes * 36;
    const reliability = s.minutes / (s.minutes + RATING_CONFIG.minutesPrior);
    set("rebounding", 50 * (1 - reliability) + clamp(25 + rate / 12 * 55) * reliability, ["minutes", "offensiveRebounds", "defensiveRebounds"], "Útočné a obranné doskoky na 36 minút so zjemnením malej vzorky.");
  }
  if (s.blocks !== null && s.minutes !== null && s.minutes > 0) set("interiorDefense", (attrs.blocking.value + 50) / 2, ["minutes", "blocks"], "Odhad z blokov; bloky samy osebe nemerajú obrannú kvalitu.", "estimate");
  const overallRating = raw.positions.length ? Math.max(...raw.positions.map((position) => positionOverall(attrs, position))) : clamp(ATTRIBUTE_KEYS.filter(key => key !== "potential").reduce((sum, key) => sum + attrs[key].value, 0) / (ATTRIBUTE_KEYS.length - 1));
  const age = ageOn(raw.birthDate);
  const potential = clamp(overallRating + (age === null ? 4 : age < 24 ? (24 - age) * 2 + 4 : age < 29 ? 4 : 1));
  set("potential", potential, [], age === null ? "Herný odhad; vek nie je overený." : "Herný odhad podľa veku a OVR. Nie prognóza skutočnej kariéry.", "estimate");
  return { attributes: attrs, overallRating, potential };
}
