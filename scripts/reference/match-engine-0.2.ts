// Frozen phase 3.3 baseline from commit 55329a3. Audit only.
import type { clubBonuses } from "../../src/lib/club-bonuses";
import type { Player, AttributeKey } from "../../src/lib/players/types";
import { stableHash } from "../../src/lib/players/ratings";
import type { TacticsSettings } from "../../src/lib/tactics";
import type { MatchPlayer, MatchPeriod, MatchEvent } from "../../src/lib/simulation/types";
import { playerEnergyCost } from "../../src/lib/simulation/energy";
export const MATCH_ENGINE_VERSION = "sbl-match-0.2";
type Participant = { player: Player; minutes: number; energy: number };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export function seededRandom(seed: string) {
  let state = stableHash(seed) || 1;
  return () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
}
/** Model opponent has no fabricated real player identities, statistics or club-strength bonus. */
export function simulateMatch(participants: Participant[], settings: TacticsSettings, seed: string, bonuses?: ReturnType<typeof clubBonuses> & { home: boolean }) {
  if (participants.filter(p => p.minutes > 0).length < 5 || new Set(participants.map(p => p.player.id)).size !== participants.length || participants.reduce((sum, p) => sum + p.minutes, 0) !== 200 || participants.some(p => !Number.isInteger(p.minutes) || p.minutes < 0 || p.minutes > 40 || !Number.isFinite(p.energy) || p.energy < 1 || p.energy > 99)) throw new Error("Neplatná rotácia pre simuláciu.");
  const random = seededRandom(seed);
  const rows: MatchPlayer[] = participants.filter(p => p.minutes > 0).map(({ player, minutes, energy }) => ({
    playerId: player.id, fullName: player.fullName, plannedMinutes: minutes, minutes,
    points: 0, twoMade: 0, twoAttempted: 0, threeMade: 0, threeAttempted: 0, freeMade: 0, freeAttempted: 0,
    rebounds: 0, assists: 0, turnovers: 0, steals: 0, blocks: 0, energyBefore: energy, energyAfter: energy,
  }));
  const byId = new Map(participants.map(p => [p.player.id, p]));
  const opponent = (attribute: AttributeKey) => 48 + stableHash(`${seed}:ai:${attribute}`) % 13;
  function own(attribute: AttributeKey, fraction: number) {
    return rows.reduce((sum, row) => {
      const p = byId.get(row.playerId)!;
      const inGameEnergy = Math.max(1, p.energy - playerEnergyCost(p.player, p.minutes, settings, bonuses?.playerEnergyReduction ?? 0) * fraction);
      return sum + p.minutes / 200 * Math.min(99, p.player.attributes[attribute].value + ((attribute === "passing" || attribute === "basketballIQ") ? bonuses?.coaching ?? 0 : 0) + ((attribute === "ballHandling" || attribute === "teamwork") ? bonuses?.academy ?? 0 : 0)) * (.65 + .35 * inGameEnergy / 99);
    }, 0);
  }
  function pick(attribute?: AttributeKey, exclude?: string) {
    const candidates = rows.filter(row => row.playerId !== exclude);
    const weight = (row: MatchPlayer) => row.plannedMinutes * (attribute ? byId.get(row.playerId)!.player.attributes[attribute].value : 1);
    let value = random() * candidates.reduce((sum, row) => sum + weight(row), 0);
    for (const row of candidates) { value -= weight(row); if (value < 0) return row; }
    return candidates[candidates.length - 1];
  }
  let ownScore = 0, opponentScore = 0;
  const periods: MatchPeriod[] = [];
  const events: MatchEvent[] = [];
  type Possession = Pick<MatchEvent, "kind" | "points" | "playerId">;
  function possession(isOwn: boolean, fraction: number): Possession {
    const attack = (key: AttributeKey) => isOwn ? own(key, fraction) : opponent(key);
    const defense = (key: AttributeKey) => isOwn ? opponent(key) : own(key, fraction);
    const fast = isOwn && settings.tempo === "fast";
    const defenseIntensity = !isOwn && settings.intensity === "high" ? 3 : !isOwn && settings.intensity === "conserve" ? -2 : 0;
    const row = isOwn ? pick("ballHandling") : null;
    const turnover = clamp(.14 + (defense("perimeterDefense") + defenseIntensity - attack("ballHandling")) * .002 + (fast ? .02 : 0), .06, .30);
    if (random() < turnover) { if (row) row.turnovers++; else if (random() < .55) pick("perimeterDefense").steals++; return { points: 0, kind: "turnover", ...(row ? { playerId: row.playerId } : {}) }; }
    const shooter = isOwn ? pick(settings.offense === "threes" ? "threePointShooting" : "twoPointShooting") : null;
    if (random() < .13 + (!isOwn && settings.intensity === "high" ? .035 : 0)) {
      let points = 0;
      for (let i = 0; i < 2; i++) {
        if (shooter) shooter.freeAttempted++;
        const rating = shooter ? byId.get(shooter.playerId)!.player.attributes.freeThrows.value * (.65 + .35 * shooter.energyBefore / 99) : attack("freeThrows");
        if (random() < clamp(.58 + rating * .003, .50, .92)) { points++; if (shooter) { shooter.freeMade++; shooter.points++; } }
      }
      return { points, kind: "freeThrows", ...(shooter ? { playerId: shooter.playerId } : {}) };
    }
    const three = random() < (isOwn ? settings.offense === "threes" ? .52 : settings.offense === "inside" ? .20 : .35 : .35);
    const key = three ? "threePointShooting" : "twoPointShooting";
    const defender = three ? "perimeterDefense" : "interiorDefense";
    const zoneEffect = !isOwn && settings.defense === "zone" ? (three ? -.025 : .025) : 0;
    const chemistry = (attack("passing") + attack("teamwork") + attack("basketballIQ")) / 3;
    const chance = clamp((three ? .30 : .46) + (attack(key) - 50) * .004 + (chemistry - defense(defender) - defenseIntensity) * .001 + (attack("speed") - defense("speed")) * (fast ? .001 : .0003) - zoneEffect + (isOwn && bonuses?.home ? bonuses.homeShootingBonus : 0), three ? .15 : .28, three ? .52 : .70);
    if (shooter) { if (three) shooter.threeAttempted++; else shooter.twoAttempted++; }
    if (random() < chance) {
      const points = three ? 3 : 2;
      if (shooter) { shooter.points += points; if (three) shooter.threeMade++; else shooter.twoMade++; if (random() < clamp(.3 + attack("passing") * .005, .3, .8)) pick("passing", shooter.playerId).assists++; }
      return { points, kind: three ? "three" : "two", ...(shooter ? { playerId: shooter.playerId } : {}) };
    }
    if (!isOwn && random() < clamp(own("blocking", fraction) / 600, .02, .20)) pick("blocking").blocks++;
    if (random() < clamp(.22 + (attack("rebounding") - defense("rebounding")) * .002, .10, .40)) {
      if (isOwn) pick("rebounding").rebounds++;
      // One put-back per possession; no unbounded possession loops.
      const putback = isOwn ? pick("twoPointShooting") : null;
      if (putback) putback.twoAttempted++;
      if (random() < chance) { if (putback) { putback.twoMade++; putback.points += 2; } return { points: 2, kind: "putback", ...(putback ? { playerId: putback.playerId } : {}) }; }
    }
    if (!isOwn) pick("rebounding").rebounds++;
    return { points: 0, kind: "miss", ...(shooter ? { playerId: shooter.playerId } : {}) };
  }
  const pace = settings.tempo === "fast" ? 78 : settings.tempo === "slow" ? 62 : 70;
  function period(index: number, overtime: boolean) {
    const count = Math.round((pace + 70) / 2 / (overtime ? 8 : 4)) + Math.floor(random() * 3) - 1;
    const beforeOwn = ownScore, beforeOpponent = opponentScore;
    for (let i = 0; i < count; i++) {
      const fraction = overtime ? 1 : (index + i / count) / 4;
      for (const isOwn of [true, false]) {
        const action = possession(isOwn, fraction);
        if (isOwn) ownScore += action.points; else opponentScore += action.points;
        events.push({ ...action, period: index, elapsedSeconds: Math.round((i * 2 + (isOwn ? 1 : 2)) / (count * 2) * (overtime ? 300 : 600)), side: isOwn ? "own" : "opponent", ownScore, opponentScore });
      }
    }
    periods.push({ label: overtime ? `P${index - 3}` : `${index + 1}. štvrtina`, own: ownScore - beforeOwn, opponent: opponentScore - beforeOpponent });
  }
  for (let q = 0; q < 4; q++) period(q, false);
  for (let extra = 0; ownScore === opponentScore && extra < 8; extra++) period(4 + extra, true);
  // Bounded numerical safeguard for eight consecutive tied overtimes: one deciding free throw.
  if (ownScore === opponentScore) {
    const last = periods[periods.length - 1];
    if (random() < .5) { const row = pick("freeThrows"); row.freeAttempted++; row.freeMade++; row.points++; last.own++; ownScore++; events.push({kind:"decider",points:1,playerId:row.playerId,period:periods.length-1,elapsedSeconds:300,side:"own",ownScore,opponentScore}); }
    else { last.opponent++; opponentScore++; events.push({kind:"decider",points:1,period:periods.length-1,elapsedSeconds:300,side:"opponent",ownScore,opponentScore}); }
  }
  const duration = 40 + (periods.length - 4) * 5;
  for (const row of rows) {
    row.minutes = row.plannedMinutes * duration / 40;
    row.energyAfter = Math.max(1, row.energyBefore - playerEnergyCost(byId.get(row.playerId)!.player, row.minutes, settings, bonuses?.playerEnergyReduction ?? 0));
  }
  return { ownScore, opponentScore, periods, events, players: rows, duration };
}
