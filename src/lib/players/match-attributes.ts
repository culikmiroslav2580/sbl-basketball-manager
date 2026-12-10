import { stableHash } from "./ratings";
import type { PerformanceRating, SeasonStats } from "./performance-types";
import type { AttributeKey, GameAttribute, StatKey } from "./types";

type Input = { id: string; statsSeason?: SeasonStats | null; statsPreviousSeason?: SeasonStats | null };
type Skill = Exclude<AttributeKey, "potential">;
type Reading = { value: number; strength: number };
const clamp = (value: number, low = 1, high = 99) => Math.min(high, Math.max(low, value));

// Per-36 priors are game inputs on a league-average rotation scale, never player statistics.
const profilePriors = { usage: 14, threeShare: .38, foulDraw: .26, offShare: .28 } as const;
type Tendencies = Record<keyof typeof profilePriors, number>;
const tendency = (value: number, strength: number) => ({ value, strength });
const attemptRate = (made: number | null | undefined, tries: number | null | undefined, prior: number, weight: number) =>
  made != null && tries && made <= tries ? tendency((made + weight * prior) / (tries + weight), tries / (tries + weight)) : null;
const per36 = (value: number | null | undefined, stats: SeasonStats) =>
  value != null && stats.minutes ? value * 36 / stats.minutes : null;
const withRate = (value: number | null, stats: SeasonStats) =>
  value === null ? null : tendency(value, (stats.minutes ?? 0) / ((stats.minutes ?? 0) + 115));

function blend(input: Input, read: (stats: SeasonStats) => Reading | null, prior: number) {
  const curr = input.statsSeason && read(input.statsSeason);
  const old = input.statsPreviousSeason && read(input.statsPreviousSeason);
  const oldWeight = .65 * (old?.strength ?? 0);
  const past = prior + ((old?.value ?? prior) - prior) * oldWeight;
  // Each underlying estimate already has a metric-specific prior when samples are binomial.
  const currentWeight = curr?.strength ?? 0;
  return { value: past + ((curr?.value ?? past) - past) * currentWeight,
    confidence: Math.round(100 * (currentWeight + (1 - currentWeight) * oldWeight)) };
}

function rateAttribute(input: Input, key: Skill, evidence: StatKey[], read: (stats: SeasonStats) => Reading | null,
  scale: number, prior: number, evidenceLabel: string, estimated = false, shift = 0): GameAttribute {
  const reading = blend(input, read, prior);
  const basis = !estimated && reading.confidence >= 50 ? "statistical" : "estimate";
  const fallback = ((stableHash(`${input.id}:match:${key}`) % 11) - 5) * (1 - reading.confidence / 100);
  return {
    value: Math.round(clamp(60 + (reading.value - prior) * scale * 1.1 + fallback + shift)),
    basis, evidence: reading.confidence ? evidence : [],
    explanation: `${evidenceLabel} Herný model · istota vstupu ${reading.confidence} %. ${basis === "estimate" ? "Predbežný herný odhad." : "Herné hodnotenie odvodené z boxscore."}`,
  };
}

export function matchPlayerAttributes(input: Input, performance: PerformanceRating): Record<AttributeKey, GameAttribute> {
  const parts = new Map(performance.components.map((component) => [component.key, component.stabilized]));
  const score = (key: typeof performance.components[number]["key"]) => (parts.get(key) ?? 50) - 50;
  // A bounded shared scouting prior handles production that a single boxscore skill misses.
  const quality = (performance.overall - 70) * .52;
  const rate = (key: Skill, evidence: StatKey[], read: (stats: SeasonStats) => Reading | null,
    scale: number, prior: number, label: string, estimated = false, shift = quality) =>
    rateAttribute(input, key, evidence, read, scale, prior, label, estimated, shift);
  const production = (key: "assists" | "rebounds" | "blocks" | "steals") =>
    (stats: SeasonStats) => withRate(per36(stats[key], stats), stats);
  const estimate = (key: Skill, value: number, explanation: string, evidence: StatKey[] = []): GameAttribute => ({
    value: Math.round(clamp(value + stableHash(`${input.id}:match:${key}`) % 9 - 4)),
    basis: "estimate", evidence, explanation,
  });
  const control = (s: SeasonStats) => {
    if (s.turnovers === null || s.FGA === null || s.FTA === null || s.assists === null) return null;
    const chances = s.FGA + .44 * s.FTA + s.turnovers + s.assists;
    return chances ? tendency(1 - s.turnovers / chances, chances / (chances + 55)) : null;
  };
  return {
    twoPointShooting: rate("twoPointShooting", ["twoPointMade", "twoPointAttempted"], s =>
      attemptRate(s.FGM == null || s.threePM == null ? null : s.FGM - s.threePM, s.twoPA, .54, 18), 180, .54, "Úspešnosť dvojok so zohľadnením pokusov."),
    threePointShooting: rate("threePointShooting", ["threePointMade", "threePointAttempted"], s =>
      attemptRate(s.threePM, s.threePA, .34, 22), 220, .34, "Úspešnosť trojok so zohľadnením pokusov."),
    freeThrows: rate("freeThrows", ["freeThrowMade", "freeThrowAttempted"], s =>
      attemptRate(s.FTM, s.FTA, .73, 16), 175, .73, "Úspešnosť trestných hodov so zohľadnením pokusov.", false, quality * .35),
    ballHandling: rate("ballHandling", ["turnovers", "assists", "freeThrowAttempted", "twoPointAttempted", "threePointAttempted"], control, 170, .86,
      "Kontrola strát vzhľadom na strely, trestné hody a asistencie.", true, quality + .12 * score("assists")),
    passing: rate("passing", ["assists", "minutes"], production("assists"), 5, 3.4, "Asistencie na 36 minút."),
    rebounding: rate("rebounding", ["offensiveRebounds", "defensiveRebounds", "minutes"], production("rebounds"), 4, 5.7, "Celkové doskoky na 36 minút."),
    perimeterDefense: rate("perimeterDefense", ["steals", "minutes"], production("steals"), 12, 1.3, "Zisky na 36 minút ako čiastkový signál obrany.", true),
    interiorDefense: rate("interiorDefense", ["blocks", "defensiveRebounds", "minutes"], production("blocks"), 9, .55,
      "Bloky a výkonnosť na doskoku ako čiastkové signály obrany.", true, quality + .17 * score("rebounds")),
    blocking: rate("blocking", ["blocks", "minutes"], production("blocks"), 16, .55, "Bloky na 36 minút."),
    speed: estimate("speed", 60, "Predbežný herný odhad zo stabilného ID. Boxscore nemeria rýchlosť."),
    stamina: rate("stamina", ["games", "minutes"], s =>
      s.gamesPlayed && s.minutes ? withRate(s.minutes / s.gamesPlayed, s) : null, .82, 23,
      "Minutáž a konzistentnosť sú herný odhad výdrže, nie meranie.", true, .12 * score("consistency")),
    teamwork: estimate("teamwork", 60 + .23 * score("assists") + .12 * score("consistency"),
      "Herný odhad z asistencií a stability výkonu. Boxscore nemeria tímovosť.", input.statsSeason || input.statsPreviousSeason ? ["assists", "games"] : []),
    basketballIQ: estimate("basketballIQ", 60 + quality + .20 * score("turnovers") + .16 * score("consistency"),
      "Herný odhad z kontroly strát a stability výkonu. Boxscore nemeria rozhodovanie.", input.statsSeason || input.statsPreviousSeason ? ["turnovers", "games"] : []),
    potential: { value: performance.potential ?? 60, basis: "estimate", evidence: [],
      explanation: "Herný potenciál sa vedie oddelene. Hodnota 60 je neutrálny atribút pri neznámom potenciáli." },
  };
}

export function matchTendencies(input: Input): Tendencies {
  const shots = (s: SeasonStats, value: number | null | undefined) =>
    value != null && s.FGA ? tendency(value / s.FGA, s.FGA / (s.FGA + 55)) : null;
  return {
    usage: clamp(blend(input, s => withRate(per36(s.FGA, s), s), profilePriors.usage).value, 4, 23),
    threeShare: clamp(blend(input, s => shots(s, s.threePA), profilePriors.threeShare).value, .05, .86),
    foulDraw: clamp(blend(input, s => shots(s, s.FTA), profilePriors.foulDraw).value, .08, .55),
    offShare: clamp(blend(input, s => s.offensiveRebounds != null && s.rebounds
      ? tendency(s.offensiveRebounds / s.rebounds, s.rebounds / (s.rebounds + 28)) : null, profilePriors.offShare).value, .10, .45),
  };
}
