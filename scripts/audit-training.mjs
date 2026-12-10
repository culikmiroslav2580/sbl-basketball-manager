import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, playLeague, preparedCareer, preseason } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const { playerCatalog } = load("../src/data/players/catalog.ts");
const { TRAINABLE_ATTRIBUTES } = load("../src/data/player-development.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { assessUpgrade, purchaseUpgrade } = load("../src/lib/club-development.ts");
const { leagueClubIds, leagueStandings, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague, leagueScores } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { leagueMatchReports } = load("../src/lib/competition/league-play.ts");
const { instanceAttribute, instanceOverall } = load("../src/lib/players/instances.ts");
const { isDocumentedYouth } = load("../src/lib/players/ai-training.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { simulateMatch } = load("../src/lib/simulation/engine.ts");
const { matchTeam } = load("../src/lib/simulation/team.ts");
const { ATTRIBUTE_KEYS } = load("../src/lib/players/types.ts");

const strategies = {
  low: { plan: "balanced", intensity: "low" },
  medium: { plan: "balanced", intensity: "medium" },
  high: { plan: "balanced", intensity: "high" },
  facilities: { plan: "balanced", intensity: "medium" },
  defense: { plan: "defense", intensity: "medium" },
  matchOnly: null,
};
const catalogById = new Map(playerCatalog.map(player => [player.id, player]));
const mean = values => values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null;
const summary = values => ({ mean: mean(values), max: values.length ? Math.max(...values) : null });

function facilities(state) {
  for (const id of ["coaches", "gym"]) {
    for (let level = 0; level < 2; level++) {
      const offer = assessUpgrade(state, id);
      assert.equal(offer.allowed, true, offer.reasons.join(" "));
      state = purchaseUpgrade(state, id, level);
    }
  }
  return state;
}

function development(contract) {
  const { instance } = contract;
  const training = instance.development?.training;
  return { playerId: contract.playerId, base: instance.baseOVR, gain: instanceOverall(instance) - instance.baseOVR,
    final: instanceOverall(instance), trainXp: (training?.trainingXp ?? 0) / 100, matchXp: (training?.matchXp ?? 0) / 100,
    youth: isDocumentedYouth(contract.playerId), documentedAge: catalogById.get(contract.playerId).birthDate !== null,
    attributes: TRAINABLE_ATTRIBUTES.map(key => instanceAttribute(instance, key) - instance.base[ATTRIBUTE_KEYS.indexOf(key)]) };
}

function fatiguePair(state, seed) {
  const full = { ...state, teamEnergy: 99, contracts: state.contracts.map(contract => ({ ...contract, fitness: 99 })) };
  const tired = { ...full, contracts: full.contracts.map(contract => ({ ...contract, fitness: 84 })) };
  const opponent = state.world.clubs[0];
  const guest = matchTeam({ ...opponent, teamEnergy: 99, contracts: opponent.contracts.map(contract => ({ ...contract, fitness: 99 })) }, playerCatalog, false);
  return [full, tired].map(team => {
    const host = matchTeam(team, playerCatalog, true);
    const result = simulateMatch(host.participants, host.settings, seed, host.bonuses, undefined, guest);
    return result.ownScore - result.opponentScore;
  });
}

function season(start, strategy) {
  const assignment = strategies[strategy];
  let career = assignment ? assignTraining(start, start.contracts.map(c => c.playerId), assignment) : start;
  career = preseason(career);
  if (strategy === "facilities") career = facilities(career);
  const beforeLeague = JSON.stringify(career);
  career = enterLeague(career);
  for (let round = 0; round < totalRounds; round++) career = playLeague(career);
  assert.equal(career.league.games.length, 165);
  const standings = leagueStandings(leagueScores(career), career.careerId);
  const fatigue = strategy === "medium" ? fatiguePair(career, `${career.careerId}:fatigue`) : null;
  const beforePostseason = JSON.stringify(career);
  career = enterPostseason(career);
  while (!postseasonView(career).champion) career = playoffDay(career);

  const raw = JSON.stringify(career);
  assert.deepEqual(parseCampaign(raw), career);
  const reports = [...career.simulation.results, ...leagueMatchReports(career)];
  const user = career.contracts.map(contract => ({ ...development(contract), minutesPerGame:
    reports.reduce((sum, game) => sum + (game.players.find(row => row.playerId === contract.playerId)?.minutes ?? 0), 0) / reports.length }));
  const ai = career.world.clubs.map(team => ({
    type: team.manager.archetype, team: team.clubId, ...standings.find(row => row.clubId === team.clubId),
    champion: postseasonView(career).champion === team.clubId, players: team.contracts.map(development),
  }));
  assert.ok(ai.every(team => team.players.some(player => player.trainXp > 0)));
  const allContracts = [...career.contracts, ...career.world.clubs.flatMap(team => team.contracts)];
  const overhead = allContracts.reduce((sum, c) => {
    const value = c.instance.development;
    return sum + (value ? Buffer.byteLength(JSON.stringify({ development: value })) + 1 : 0);
  }, 0);
  const own = standings.find(row => row.clubId === career.clubId);
  const stores = [raw, beforeLeague, beforePostseason, JSON.stringify(start)];
  return { strategy, user, ai, fatigue, startClub: start.clubId, postseasonGames: career.postseason.games.length,
    condition: mean(reports.flatMap(game => game.players.map(line => line.energyBefore))),
    wins: own.wins, rank: own.rank, averageMargin: mean(reports.map(game => game.ownScore - game.opponentScore)),
    utf8: Buffer.byteLength(raw), utf16: raw.length * 2, overhead,
    withBackupsUtf8: stores.reduce((sum, value) => sum + Buffer.byteLength(value), 0),
    withBackupsUtf16: stores.reduce((sum, value) => sum + value.length * 2, 0) };
}

function run(index) {
  const start = preparedCareer(leagueClubIds[index % leagueClubIds.length], `sbl-training-5.0:${index}`);
  return Object.keys(strategies).map(strategy => season(start, strategy));
}

function report(samples) {
  const seasons = samples.flat();
  const byStrategy = Object.fromEntries(Object.keys(strategies).map(strategy => {
    const rows = seasons.filter(row => row.strategy === strategy);
    const players = rows.flatMap(row => row.user);
    const active = players.filter(player => player.minutesPerGame >= 10);
    return [strategy, { count: rows.length, players: players.length, growth: summary(players.map(p => p.gain)),
      activeGrowth: summary(active.map(p => p.gain)), eliteGrowth: summary(players.filter(p => p.base >= 80).map(p => p.gain)),
      withoutPlay: summary(players.filter(p => p.matchXp === 0).map(p => p.gain)),
      peakOVR: Math.max(...players.map(p => p.final)), trainXp: mean(players.map(p => p.trainXp)), matchXp: mean(players.map(p => p.matchXp)),
      fitness: mean(rows.map(row => row.condition)), wins: mean(rows.map(row => row.wins)), margin: mean(rows.map(row => row.averageMargin)),
      attributes: Object.fromEntries(TRAINABLE_ATTRIBUTES.map((key, index) => [key, mean(players.map(p => p.attributes[index]))])),
    }];
  }));
  const reference = seasons.filter(row => row.strategy === "medium");
  const clubs = reference.flatMap(row => row.ai);
  const byArchetype = Object.fromEntries([...new Set(clubs.map(row => row.type))].sort().map(type => {
    const teams = clubs.filter(club => club.type === type);
    const players = teams.flatMap(team => team.players);
    return [type, { teams: teams.length, titles: teams.filter(team => team.champion).length, wins: mean(teams.map(team => team.wins)),
      rank: mean(teams.map(team => team.rank)), growth: summary(players.map(player => player.gain)) }];
  }));
  const youthPlayers = clubs.filter(club => club.type === "youth").flatMap(club => club.players);
  const youth = Object.fromEntries(Object.entries({ documentedYouth: youthPlayers.filter(p => p.youth),
    knownOlder: youthPlayers.filter(p => p.documentedAge && !p.youth), unknownAge: youthPlayers.filter(p => !p.documentedAge) })
    .map(([group, players]) => [group, { instances: players.length, unique: new Set(players.map(p => p.playerId)).size,
      growth: summary(players.map(p => p.gain)), trainingXp: mean(players.map(p => p.trainXp)) }]));
  const fatigue = reference.map(row => row.fatigue);
  const players = seasons.flatMap(row => [...row.user, ...row.ai.flatMap(club => club.players)]);
  const paired = Object.fromEntries(["high", "facilities", "defense", "matchOnly"].map(strategy => [strategy, {
    wins: mean(samples.map(pair => pair.find(row => row.strategy === strategy).wins - pair.find(row => row.strategy === "medium").wins)),
    margin: mean(samples.map(pair => pair.find(row => row.strategy === strategy).averageMargin - pair.find(row => row.strategy === "medium").averageMargin)),
    growth: mean(samples.map(pair => mean(pair.find(row => row.strategy === strategy).user.map(p => p.gain))
      - mean(pair.find(row => row.strategy === "medium").user.map(p => p.gain)))),
  }]));
  return { pairedSeeds: samples.length, seasons: seasons.length, activeUserSeasons: seasons.length - samples.length,
    games: seasons.reduce((sum, row) => sum + 110 + 165 + row.postseasonGames, 0),
    byStrategy, byArchetype, youth, pairedVersusMedium: paired,
    overall: { growth: summary(players.map(p => p.gain)), peakOVR: Math.max(...players.map(p => p.final)) },
    fatiguePair: { count: fatigue.length, fullMargin: mean(fatigue.map(([full]) => full)), lowMargin: mean(fatigue.map(([, low]) => low)),
      difference: mean(fatigue.map(([full, low]) => low - full)), fullWins: fatigue.filter(([full]) => full > 0).length,
      lowWins: fatigue.filter(([, low]) => low > 0).length },
    save: { utf8: summary(seasons.map(row => row.utf8)), utf16: summary(seasons.map(row => row.utf16)),
      withBackupsUtf8: summary(seasons.map(row => row.withBackupsUtf8)),
      withBackupsUtf16: summary(seasons.map(row => row.withBackupsUtf16)),
      developmentBytes: summary(seasons.map(row => row.overhead)) },
  };
}

if (isMainThread) {
  const count = Number(process.argv[2] ?? 22);
  assert.ok(Number.isInteger(count) && count > 0);
  const workers = Math.min(availableParallelism(), 4, count);
  const samples = await Promise.all(Array.from({ length: workers }, (_, offset) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { count, workers, offset } });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", code => { if (code) reject(new Error(`Worker exited with code ${code}`)); });
  })));
  console.log(JSON.stringify(report(samples.flat().sort((a, b) => a.index - b.index).map(row => row.seasons)), null, 2));
} else {
  const { count, workers, offset } = workerData;
  const samples = [];
  for (let index = offset; index < count; index += workers) {
    samples.push({ index, seasons: run(index) });
    console.error(`Paired seed ${index + 1}/${count} completed`);
  }
  parentPort.postMessage(samples);
}
