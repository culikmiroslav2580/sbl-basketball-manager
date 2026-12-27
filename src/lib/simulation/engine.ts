import type { clubBonuses } from "../club-bonuses";
import { matchTendencies } from "../players/match-attributes";
import { stableHash } from "../players/ratings";
import type { Player, AttributeKey } from "../players/types";
import type { TacticsSettings } from "../tactics";
import { playerEnergyCost } from "./energy";
import { seededRandom } from "./random";
import type { MatchEvent, MatchPeriod, MatchPlayer } from "./types";

export { MATCH_ENGINE_VERSION, POSITION_ENGINE_VERSION, engineVersionFor } from "./engine-version";
export type Participant = { player: Player; minutes: number; energy: number; instanceId?: string; positionPenalty?:number };
export type Bonuses = ReturnType<typeof clubBonuses> & { home: boolean; baselineHomeBonus?:number };
type Line = ReturnType<typeof boxScore>;
type Possession = Pick<MatchEvent, "kind" | "points">;
type Random = () => number;
type WeightedRow = { row: MatchPlayer; weight: number };
export type MatchTelemetry = { own: Line; opponent: Line };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
function finish(kind: Possession["kind"], points: number, row?: MatchPlayer) {
  return { kind, points, ...(row ? { playerId: row.playerId, ...(row.instanceId ? { instanceId: row.instanceId } : {}) } : {}) };
}
function boxScore() {
  return { possessions: 0, twoMade: 0, twoAttempted: 0, threeMade: 0, threeAttempted: 0, freeMade: 0, freeAttempted: 0,
    offRebounds: 0, defRebounds: 0, assists: 0, turnovers: 0, steals: 0, blocks: 0 };
}

type Side = { participants: Participant[]; settings: TacticsSettings; bonuses?: Bonuses };

function prepareSide({ participants, settings, bonuses }: Side) {
  if (participants.filter(p => p.minutes > 0).length < 5
    || new Set(participants.map(p => p.player.id)).size !== participants.length
    || participants.reduce((sum, p) => sum + p.minutes, 0) !== 200
    || participants.some(p => !Number.isInteger(p.minutes) || p.minutes < 0 || p.minutes > 40
      || !Number.isFinite(p.energy) || p.energy < 1 || p.energy > 99
      || p.positionPenalty!==undefined&&(!Number.isFinite(p.positionPenalty)||p.positionPenalty<0||p.positionPenalty>11))) throw new Error("Neplatná rotácia pre simuláciu.");

  const roster = participants.filter(p => p.minutes > 0).map(({ player, minutes, energy, instanceId, positionPenalty }) => {
    const row: MatchPlayer = {
      ...(instanceId ? { instanceId } : {}), playerId: player.id, fullName: player.fullName, plannedMinutes: minutes, minutes,
      points: 0, twoMade: 0, twoAttempted: 0, threeMade: 0, threeAttempted: 0, freeMade: 0, freeAttempted: 0,
      rebounds: 0, assists: 0, turnovers: 0, steals: 0, blocks: 0, energyBefore: energy, energyAfter: energy,
    };
    return { player, row, positionPenalty:positionPenalty??0, habits: matchTendencies(player), cost: playerEnergyCost(player, minutes, settings, bonuses?.playerEnergyReduction) };
  });
  const homeBonus = bonuses?.home ? bonuses.homeShootingBonus+(bonuses.baselineHomeBonus??0) : 0;
  const intensity = settings.intensity === "high" ? 1 : settings.intensity === "conserve" ? -1 : 0;
  const style = settings.offense === "threes" ? .105 : settings.offense === "inside" ? -.105 : 0;
  const zone = settings.defense === "zone";

  const ability = (entry: typeof roster[number], key: AttributeKey, progress: number) => {
    const bonus = key === "passing" || key === "basketballIQ" ? bonuses?.coaching
      : key === "ballHandling" || key === "teamwork" ? bonuses?.academy : 0;
    const energy = Math.max(1, entry.row.energyBefore - progress * entry.cost);
    const roleCost=key==="freeThrows"||key==="stamina"?0:key==="teamwork"||key==="basketballIQ"?entry.positionPenalty*.6:entry.positionPenalty;
    return Math.min(99, entry.player.attributes[key].value + (bonus ?? 0)) - (90 - energy) * .19 - roleCost;
  };
  const average = (key: AttributeKey, progress: number) =>
    roster.reduce((total, entry) => total + entry.row.plannedMinutes * ability(entry, key, progress), 0) / 200;
  const weight = (entry: typeof roster[number], value: number): WeightedRow => ({ row: entry.row, weight: entry.row.plannedMinutes * value });
  const byRow = new Map(roster.map(entry => [entry.row, entry]));
  const pools = {
    two: roster.map(entry => weight(entry, entry.habits.usage * (1 - entry.habits.threeShare))),
    three: roster.map(entry => weight(entry, entry.habits.usage * entry.habits.threeShare)),
    free: roster.map(entry => weight(entry, entry.habits.usage * entry.habits.foulDraw)),
    handle: roster.map(entry => weight(entry, entry.habits.usage * (.7 + entry.player.attributes.passing.value / 150))),
    assists: roster.map(entry => weight(entry, (entry.player.attributes.passing.value / 60) ** 2)),
    offensive: roster.map(entry => weight(entry, (entry.player.attributes.rebounding.value / 60) ** 2 * entry.habits.offShare)),
    defensive: roster.map(entry => weight(entry, (entry.player.attributes.rebounding.value / 60) ** 2 * (1 - entry.habits.offShare))),
    steals: roster.map(entry => weight(entry, (entry.player.attributes.perimeterDefense.value / 60) ** 2)),
    blocks: roster.map(entry => weight(entry, (entry.player.attributes.blocking.value / 60) ** 3)),
  };
  const habits = (key: "threeShare" | "foulDraw") => {
    let volume = 0, total = 0;
    for (const entry of roster) {
      const usage = entry.habits.usage * entry.row.plannedMinutes;
      volume += usage;
      total += entry.habits[key] * usage;
    }
    return total / volume;
  };
  const threeShare = habits("threeShare"), foulDraw = habits("foulDraw");
  const finalize = (duration: number) => roster.map(({ player, row }) => {
    row.minutes = row.plannedMinutes * duration / 40;
    row.energyAfter = Math.max(1, row.energyBefore - playerEnergyCost(player, row.minutes, settings, bonuses?.playerEnergyReduction));
    return row;
  });
  return { settings, intensity, zone, homeBonus, style, pools, byRow, ability, average, threeShare, foulDraw, finalize };
}

function choose(random: Random, pool: WeightedRow[], excluded?: MatchPlayer) {
  const candidates = excluded ? pool.filter(entry => entry.row !== excluded) : pool;
  let threshold = random() * candidates.reduce((total, entry) => total + entry.weight, 0);
  for (const entry of candidates) {
    threshold -= entry.weight;
    if (threshold < 0) return entry.row;
  }
  return candidates[candidates.length - 1].row;
}

export function simulateMatch(participants: Participant[], settings: TacticsSettings, seed: string,
  bonuses?: Bonuses, observe?: (box: MatchTelemetry) => void, rival?: Side) {
  const firstSide = prepareSide({ participants, settings, bonuses });
  const secondSide = rival ? prepareSide(rival) : undefined;
  const matchup = seededRandom(`${seed}:matchup`);
  const opponentStrength = (matchup() + matchup() + matchup() - 1.5) * 8;
  const opponentAbility = (key: AttributeKey) => 58 + stableHash(`${seed}:opponent:${key}`) % 8 + opponentStrength;
  const own = boxScore(), opponent = boxScore();
  let ownScore = 0, opponentScore = 0;
  const periods: MatchPeriod[] = [], events: MatchEvent[] = [];

  function possession(isOwn: boolean, progress: number, random: Random) {
    const attack = isOwn ? own : opponent;
    const defense = isOwn ? opponent : own;
    const attacking = isOwn ? firstSide : secondSide;
    const defending = isOwn ? secondSide : firstSide;
    const atk = (key: AttributeKey) => attacking ? attacking.average(key, progress) : opponentAbility(key);
    const def = (key: AttributeKey) => defending ? defending.average(key, progress) : opponentAbility(key);
    const shooterAbility = (row: MatchPlayer | undefined, key: AttributeKey) => row && attacking
      ? attacking.ability(attacking.byRow.get(row)!, key, progress) : opponentAbility(key);
    attack.possessions++;
    const turnoverRate = clamp(.184 + (def("perimeterDefense") - 60) * .0028 - (atk("ballHandling") - 60) * .0036
      + ((defending?.intensity ?? 0) * .022 + (attacking?.settings.tempo === "fast" ? .012 : 0)), .075, .29);
    if (random() < turnoverRate) {
      const row = attacking ? choose(random, attacking.pools.handle) : undefined;
      if (row) row.turnovers++;
      attack.turnovers++;
      if (random() < .51) {
        defense.steals++;
        if (defending) choose(random, defending.pools.steals).steals++;
      }
      return finish("turnover", 0, row);
    }

    // A possession can continue after its offensive rebound. Playback shows only its final outcome.
    for (let shot = 0; shot < 5; shot++) {
      if (random() < clamp(.125 + ((attacking ? (attacking.foulDraw - .26) * .29 : 0) + (defending?.intensity ?? 0) * .014), .075, .22)) {
        const row = attacking ? choose(random, attacking.pools.free) : undefined;
        const shooter = shooterAbility(row, "freeThrows");
        const chance = clamp(.746 + (shooter - 60) * .004, .43, .94);
        const first = Number(random() < chance), last = Number(random() < chance);
        const points = first + last;
        attack.freeAttempted += 2;
        attack.freeMade += points;
        if (row) { row.freeAttempted += 2; row.freeMade += points; row.points += points; }
        // Keep the free-throw finish as one replay event, with a defensive rebound on most live misses.
        if (!last && random() < .83) {
          defense.defRebounds++;
          if (defending) choose(random, defending.pools.defensive).rebounds++;
        }
        return finish("freeThrows", points, row);
      }
      const three = random() < clamp((attacking ? attacking.threeShare + attacking.style + .027 : .39) + (defending?.zone ? .05 : 0), .15, .65);
      const skill = three ? "threePointShooting" : "twoPointShooting";
      const row = attacking ? choose(random, shot > 0 && !three ? attacking.pools.offensive : three ? attacking.pools.three : attacking.pools.two) : undefined;
      const shooter = shooterAbility(row, skill);
      const defenseSkill = def(three ? "perimeterDefense" : "interiorDefense");
      const creation = .43 * atk("passing") + .23 * atk("teamwork") + .24 * atk("basketballIQ") + .10 * atk("speed");
      const shape = defending?.zone ? (three ? .015 : -.025) : 0;
      const chance = clamp((three ? .350 : .533) + (shooter - 60) * (three ? .0044 : .0050) +
        (creation - 60) * .002 - (defenseSkill - 60) * .0035 + (shot > 0 && !three ? .024 : 0)
        + ((attacking?.homeBonus ?? 0) + shape - (defending?.intensity ?? 0) * .01), three ? .14 : .25, three ? .59 : .80);

      if (three) { attack.threeAttempted++; if (row) row.threeAttempted++; }
      else { attack.twoAttempted++; if (row) row.twoAttempted++; }
      if (random() < chance) {
        if (three) { attack.threeMade++; if (row) row.threeMade++; }
        else { attack.twoMade++; if (row) row.twoMade++; }
        const points = three ? 3 : 2;
        if (row) row.points += points;
        if (random() < clamp((shot === 0 ? .55 : .32) + (atk("passing") - 60) * .006 + (three ? .06 : 0), .2, .8)) {
          attack.assists++;
          if (row && attacking) choose(random, attacking.pools.assists, row).assists++;
        }
        return finish(three ? "three" : shot ? "putback" : "two", points, row);
      }
      if (!three && random() < clamp(.151 + (def("blocking") - 60) * .004, .035, .30)) {
        defense.blocks++;
        if (defending) choose(random, defending.pools.blocks).blocks++;
      }
      // A small share of misses goes out of play without an individual rebound.
      const rebound = random();
      const offChance = clamp(.325 + (atk("rebounding") - def("rebounding")) * .0045, .10, .45);
      if (rebound < offChance && shot < 4) {
        attack.offRebounds++;
        if (attacking) choose(random, attacking.pools.offensive).rebounds++;
        continue;
      }
      if (rebound >= offChance && rebound < .99) {
        defense.defRebounds++;
        if (defending) choose(random, defending.pools.defensive).rebounds++;
      }
      return finish("miss", 0, row);
    }
    throw new Error("Neuzavreté držanie lopty.");
  }

  const clock = seededRandom(`${seed}:clock`);
  const pace = (tempo: TacticsSettings["tempo"]) => tempo === "fast" ? 7 : tempo === "slow" ? -7 : 0;
  const gamePace = 77 + (rival ? (pace(settings.tempo) + pace(rival.settings.tempo)) / 2 : pace(settings.tempo))
    + (clock() + clock() + clock() - 1.5) * 11;
  function period(index: number) {
    const overtime = index >= 4;
    const turns = Math.round(gamePace / (overtime ? 8 : 4) + (clock() - .5) * 3);
    const beforeOwn = ownScore, beforeOpponent = opponentScore;
    for (let i = 0; i < turns; i++) {
      const progress = overtime ? 1 : (index + i / turns) / 4;
      for (const isOwn of [true, false]) {
        const side = isOwn ? "own" : "opponent";
        // Keep separate random streams per possession for paired lineup comparisons.
        const action = possession(isOwn, progress, seededRandom(`${seed}:${index}:${i}:${side}`));
        if (isOwn) ownScore += action.points;
        else opponentScore += action.points;
        events.push({ ...action, side, period: index,
          elapsedSeconds: Math.round((i * 2 + (isOwn ? 1 : 2)) / (turns * 2) * (overtime ? 300 : 600)), ownScore, opponentScore });
      }
    }
    periods.push({ label: overtime ? `P${index - 3}` : `${index + 1}. štvrtina`, own: ownScore - beforeOwn, opponent: opponentScore - beforeOpponent });
  }
  for (let q = 0; q < 4; q++) period(q);
  for (let extra = 0; ownScore === opponentScore && extra < 8; extra++) period(extra + 4);
  if (ownScore === opponentScore) {
    const last = periods[periods.length - 1], isOwn = clock() < .5;
    const side = isOwn ? firstSide : secondSide;
    const row = side ? choose(clock, side.pools.free) : undefined;
    const attack = isOwn ? own : opponent;
    attack.freeAttempted++; attack.freeMade++;
    if (row) { row.freeAttempted++; row.freeMade++; row.points++; }
    if (isOwn) { ownScore++; last.own++; }
    else { opponentScore++; last.opponent++; }
    events.push({ ...finish("decider", 1, row), side: isOwn ? "own" : "opponent",
      period: periods.length - 1, elapsedSeconds: 300, ownScore, opponentScore });
  }
  const duration = 40 + (periods.length - 4) * 5;
  const players = firstSide.finalize(duration);
  const opponentPlayers = secondSide?.finalize(duration);
  observe?.({ own, opponent });
  return { ownScore, opponentScore, duration, periods, events, players, ...(opponentPlayers ? { opponentPlayers } : {}) };
}
