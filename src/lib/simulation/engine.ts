import type { clubBonuses } from "../club-bonuses";
import { matchTendencies } from "../players/match-attributes";
import { stableHash } from "../players/ratings";
import { courtSchedule } from "./lineup";
import type { Player, AttributeKey, Position } from "../players/types";
import type { TacticsSettings } from "../tactics";
import { playerEnergyCost } from "./energy";
import { seededRandom } from "./random";
import type { MatchEvent, MatchPeriod, MatchPlayer } from "./types";

export { MATCH_ENGINE_VERSION, POSITION_ENGINE_VERSION, TACTICAL_ENGINE_VERSION, engineVersionFor } from "./engine-version";
export type Participant = { player: Player; minutes: number; energy: number; instanceId?: string; positionPenalty?:number; roleMinutes?:Record<Position,number>; starter?:Position; rolePenalties?:Record<Position,number> };
export type Bonuses = ReturnType<typeof clubBonuses> & { home: boolean; baselineHomeBonus?:number; liveLineups?:boolean };
type Line = ReturnType<typeof boxScore>;
type Possession = Pick<MatchEvent, "kind" | "points">;
type Random = () => number;
type WeightedRow = { row: MatchPlayer; weight: number };
export type MatchTelemetry = { own: Line; opponent: Line; fouls?:{own:number;opponent:number;ownBonusTrips:number;opponentBonusTrips:number} };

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

  const live=bonuses?.liveLineups===true;
  const schedule=live?courtSchedule(participants):undefined;
  const roster = participants.filter(p => p.minutes > 0).map(({ player, minutes, energy, instanceId, positionPenalty, rolePenalties }) => {
    const row: MatchPlayer = {
      ...(instanceId ? { instanceId } : {}), ...(live?{rotationVersion:1 as const}:{}), playerId: player.id, fullName: player.fullName, plannedMinutes: minutes, minutes:live?0:minutes,
      points: 0, twoMade: 0, twoAttempted: 0, threeMade: 0, threeAttempted: 0, freeMade: 0, freeAttempted: 0,
      rebounds: 0, assists: 0, turnovers: 0, steals: 0, blocks: 0, energyBefore: energy, energyAfter: energy,
    };
    return { player, row, positionPenalty:positionPenalty??0, rolePenalties, role:undefined as Position|undefined, habits: matchTendencies(player), cost: playerEnergyCost(player, minutes, settings, bonuses?.playerEnergyReduction,live) };
  });
  const homeBonus = bonuses?.home ? bonuses.homeShootingBonus+(bonuses.baselineHomeBonus??0) : 0;
  const intensity = settings.intensity === "high" ? 1 : settings.intensity === "conserve" ? -1 : 0;
  const style = settings.offense === "threes" ? .105 : settings.offense === "inside" ? -.105 : 0;
  const zone = settings.defense === "zone";

  let active=roster, currentMinute=-1;
  const byPlayer=new Map(roster.map(entry=>[entry.player.id,entry]));
  const fatigueAt=(entry:typeof roster[number],progress:number)=>Math.max(1,entry.row.energyBefore-(live?entry.cost*entry.row.minutes/entry.row.plannedMinutes:progress*entry.cost));
  const ability = (entry: typeof roster[number], key: AttributeKey, progress: number) => {
    const bonus = key === "passing" || key === "basketballIQ" ? bonuses?.coaching
      : key === "ballHandling" || key === "teamwork" ? bonuses?.academy : 0;
    const energy = fatigueAt(entry,progress);
    const penalty=live&&entry.role?entry.rolePenalties?.[entry.role]??entry.positionPenalty:entry.positionPenalty;
    const roleCost=key==="freeThrows"||key==="stamina"?0:key==="teamwork"||key==="basketballIQ"?penalty*.6:penalty;
    return Math.min(99, entry.player.attributes[key].value + (bonus ?? 0)) - (90 - energy) * .19 - roleCost;
  };
  const average = (key: AttributeKey, progress: number) =>
    active.reduce((total, entry) => total + (live?1:entry.row.plannedMinutes) * ability(entry, key, progress), 0) / (live?5:200);
  const weight = (entry: typeof roster[number], value: number): WeightedRow => ({ row: entry.row, weight: (live?1:entry.row.plannedMinutes) * value });
  const byRow = new Map(roster.map(entry => [entry.row, entry]));
  const buildPools = () => ({
    two: active.map(entry => weight(entry, entry.habits.usage * (1 - entry.habits.threeShare))),
    three: active.map(entry => weight(entry, entry.habits.usage * entry.habits.threeShare)),
    free: active.map(entry => weight(entry, entry.habits.usage * entry.habits.foulDraw)),
    handle: active.map(entry => weight(entry, entry.habits.usage * (.7 + entry.player.attributes.passing.value / 150))),
    assists: active.map(entry => weight(entry, (entry.player.attributes.passing.value / 60) ** 2)),
    offensive: active.map(entry => weight(entry, (entry.player.attributes.rebounding.value / 60) ** 2 * entry.habits.offShare)),
    defensive: active.map(entry => weight(entry, (entry.player.attributes.rebounding.value / 60) ** 2 * (1 - entry.habits.offShare))),
    steals: active.map(entry => weight(entry, (entry.player.attributes.perimeterDefense.value / 60) ** 2)),
    blocks: active.map(entry => weight(entry, (entry.player.attributes.blocking.value / 60) ** 3)),
  });
  let pools=buildPools();
  const habits = (key: "threeShare" | "foulDraw") => {
    let volume = 0, total = 0;
    for (const entry of active) {
      const usage = entry.habits.usage * (live?1:entry.row.plannedMinutes);
      volume += usage;
      total += entry.habits[key] * usage;
    }
    return total / volume;
  };
  let threeShare = habits("threeShare"), foulDraw = habits("foulDraw");
  const advanceTo=(minute:number)=>{
    if(!schedule||minute<=currentMinute)return;
    for(let n=currentMinute+1;n<=minute;n++){
      // Regulation uses the exact user plan; overtime repeats the closing five minutes.
      const slots=schedule[n<40?n:35+(n-40)%5];
      active=slots.map(({playerId,role})=>{const entry=byPlayer.get(playerId)!;entry.role=role;entry.row.minutes++;return entry;});
      currentMinute=n;
    }
    pools=buildPools();threeShare=habits("threeShare");foulDraw=habits("foulDraw");
  };
  const averageEnergy=(progress:number)=>active.reduce((sum,entry)=>sum+fatigueAt(entry,progress),0)/active.length;
  const finalize = (duration: number) => roster.map(({ player, row }) => {
    if(!live)row.minutes = row.plannedMinutes * duration / 40;
    row.energyAfter = Math.max(1, row.energyBefore - playerEnergyCost(player, row.minutes, settings, bonuses?.playerEnergyReduction,live));
    return row;
  });
  return { settings, intensity, zone, homeBonus, style, get pools(){return pools;}, byRow, ability, average, get threeShare(){return threeShare;}, get foulDraw(){return foulDraw;}, finalize, live, advanceTo, averageEnergy };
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
  const live=firstSide.live;
  if(secondSide&&secondSide.live!==live)throw new Error("Nekompatibilné verzie zápasového enginu.");
  const matchup = seededRandom(`${seed}:matchup`);
  const opponentStrength = (matchup() + matchup() + matchup() - 1.5) * 8;
  const opponentAbility = (key: AttributeKey) => 58 + stableHash(`${seed}:opponent:${key}`) % 8 + opponentStrength;
  const own = boxScore(), opponent = boxScore();
  const teamFouls=[0,0],totalFouls=[0,0],bonusTrips=[0,0];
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
    const defenseIndex=isOwn?1:0,attackIndex=isOwn?0:1;
    const commitFoul=()=>{teamFouls[defenseIndex]++;totalFouls[defenseIndex]++;};
    const freeTrip=(count:number,kind:Possession["kind"],row?:MatchPlayer)=>{
      const shooter=shooterAbility(row,"freeThrows");
      const chance=clamp(.746+(shooter-60)*.004,.43,.94);
      const throws=Array.from({length:count},()=>Number(random()<chance));
      const last=throws[count-1],points=throws.reduce((sum,n)=>sum+n,0);
      attack.freeAttempted+=count;attack.freeMade+=points;
      if(row){row.freeAttempted+=count;row.freeMade+=points;row.points+=points;}
      if(!last&&random()<.83){defense.defRebounds++;if(defending)choose(random,defending.pools.defensive).rebounds++;}
      return finish(kind,points,row);
    };
    // A non-shooting defensive foul gives two free throws after four team fouls.
    // The below-bonus inbound continues this possession; replay shows its final outcome.
    if(live&&random()<clamp(.04+(defending?.intensity??0)*.023,.015,.09)){
      commitFoul();
      if(teamFouls[defenseIndex]>4){
        bonusTrips[attackIndex]++;
        return freeTrip(2,"bonusThrows",attacking?choose(random,attacking.pools.free):undefined);
      }
    }
    // Style efficiency is contextual: compare the five players on court, not a fixed bonus.
    const transitionEdge=live?(atk("speed")*.45+atk("ballHandling")*.35+atk("stamina")*.2)
      -(def("speed")*.45+def("perimeterDefense")*.35+def("stamina")*.2):0;
    const paceEdge=live&&attacking?.settings.tempo==="fast"?clamp(transitionEdge*.0016,-.035,.035):0;
    const pressure=live&&defending?.intensity===1?clamp((defending.averageEnergy(progress)-45)/35,0,1.15):1;
    const turnoverRate = clamp(.184 + (def("perimeterDefense") - 60) * .0028 - (atk("ballHandling") - 60) * .0036
      + ((defending?.intensity ?? 0) * (live?.017*pressure:.022) + (attacking?.settings.tempo === "fast" ? .012-paceEdge : 0)), .075, .29);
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
      if (random() < clamp(.125 + ((attacking ? (attacking.foulDraw - .26) * .29 : 0) + (defending?.intensity ?? 0) * (live?.032:.014)), .075, .22)) {
        if(live)commitFoul();
        // Keep the 0.3/0.4 random stream exactly intact.
        const count=live&&random()<clamp((attacking?.threeShare??.4)*.42+(attacking?.style??0)*.35,.04,.32)?3:2;
        const row=attacking?choose(random,count===3?attacking.pools.three:attacking.pools.free):undefined;
        return freeTrip(count,count===3?"freeThrows3":"freeThrows",row);
      }
      const three = random() < clamp((attacking ? attacking.threeShare + attacking.style + .027 : .39) + (defending?.zone ? .05 : 0), .15, .65);
      const skill = three ? "threePointShooting" : "twoPointShooting";
      const row = attacking ? choose(random, shot > 0 && !three ? attacking.pools.offensive : three ? attacking.pools.three : attacking.pools.two) : undefined;
      const shooter = shooterAbility(row, skill);
      const defenseSkill = def(three ? "perimeterDefense" : "interiorDefense");
      const creation = .43 * atk("passing") + .23 * atk("teamwork") + .24 * atk("basketballIQ") + .10 * atk("speed");
      const shape = defending?.zone ? (live?(three?.035:-.035-clamp((def("teamwork")-60)*.001,-.012,.012)):(three ? .015 : -.025)) : 0;
      const outsideEdge=live?(atk("threePointShooting")-def("perimeterDefense"))-(atk("twoPointShooting")-def("interiorDefense")):0;
      const focus=attacking?.settings.offense==="threes"?1:attacking?.settings.offense==="inside"?-1:0;
      const styleFit=live&&focus!==0&&((three&&focus===1)||(!three&&focus===-1))
        ?clamp((outsideEdge*focus)*.0035+(attacking?.settings.offense==="threes"&&defending?.zone?.018:0),-.055,.07):0;
      const slowEdge=live&&attacking?.settings.tempo==="slow"?clamp((creation-def("basketballIQ"))*.0012,-.025,.025):0;
      const chance = clamp((three ? .350 : .533) + (shooter - 60) * (three ? .0044 : .0050) +
        (creation - 60) * .002 - (defenseSkill - 60) * .0035 + (shot > 0 && !three ? .024 : 0)
        + ((attacking?.homeBonus ?? 0) + shape - (defending?.intensity ?? 0) * (live?.009*pressure:.01)+styleFit+paceEdge+slowEdge), three ? .14 : .25, three ? .59 : .80);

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
        if(live&&random()<clamp(.05+(defending?.intensity??0)*.025,.015,.1)){
          commitFoul();
          const extra=Number(random()<clamp(.746+(shooterAbility(row,"freeThrows")-60)*.004,.43,.94));
          attack.freeAttempted++;attack.freeMade+=extra;
          if(row){row.freeAttempted++;row.freeMade+=extra;row.points+=extra;}
          return finish(three?"andOneThree":"andOneTwo",points+extra,row);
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
    if(live&&!overtime)teamFouls.fill(0);
    const turns = Math.round(gamePace / (overtime ? 8 : 4) + (clock() - .5) * 3);
    const beforeOwn = ownScore, beforeOpponent = opponentScore;
    for (let i = 0; i < turns; i++) {
      const progress = overtime ? 1 : (index + i / turns) / 4;
      for (const isOwn of [true, false]) {
        const side = isOwn ? "own" : "opponent";
        const elapsedSeconds=Math.round((i*2+(isOwn?1:2))/(turns*2)*(overtime?300:600));
        if(live){
          const start=overtime?40+(index-4)*5:index*10;
          const minute=start+Math.max(0,Math.floor((elapsedSeconds-1)/60));
          firstSide.advanceTo(minute);secondSide?.advanceTo(minute);
        }
        // Keep separate random streams per possession for paired lineup comparisons.
        const action = possession(isOwn, progress, seededRandom(`${seed}:${index}:${i}:${side}`));
        if (isOwn) ownScore += action.points;
        else opponentScore += action.points;
        events.push({ ...action, side, period: index,
          elapsedSeconds, ownScore, opponentScore });
      }
    }
    if(live){const end=overtime?40+(index-3)*5-1:(index+1)*10-1;firstSide.advanceTo(end);secondSide?.advanceTo(end);}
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
  observe?.({ own, opponent,...(live?{fouls:{own:totalFouls[0],opponent:totalFouls[1],ownBonusTrips:bonusTrips[0],opponentBonusTrips:bonusTrips[1]}}:{}) });
  return { ownScore, opponentScore, duration, periods, events, players, ...(opponentPlayers ? { opponentPlayers } : {}) };
}
