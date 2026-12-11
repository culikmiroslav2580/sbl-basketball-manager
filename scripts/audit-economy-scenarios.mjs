import { load, preparedCareer } from "./audit-league-season.mjs";
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { MARKET_RULES, ECONOMY_CALIBRATION } = load("../src/data/economy-calibration.ts");
const { GAME_START_DAY } = load("../src/lib/game-calendar.ts");
const { POSITIONS } = load("../src/lib/players/types.ts");
const { gameForeignStatus, validateMatchday } = load("../src/lib/players/roster.ts");
const { domesticScarcity } = load("../src/lib/players/domestic-value.ts");
const { createBaseCampaign } = load("../src/lib/career-state.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { signingAssessment, financialSummary } = load("../src/lib/players/economy.ts");
const { leagueClubIds } = load("../src/lib/competition/league-rules.ts");
const { playerValuation } = load("../src/lib/players/valuation.ts");
const { assignTraining, trainContracts } = load("../src/lib/players/training.ts");
const { instanceOverall } = load("../src/lib/players/instances.ts");
const { recoverPlayers } = load("../src/lib/players/wellbeing.ts");
const { isDocumentedYoung } = load("../src/lib/players/potential.ts");
const { playerTerms, wageSchedule, payClub, payrollSummary } = load("../src/lib/payroll.ts");
const { gateQuote, sponsorAgreement, commercialEntries, commercialNet } = load("../src/lib/commercial-state.ts");
const { COMMERCIAL, sponsorCatalog } = load("../src/data/commercial.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");
const { hireCoach } = load("../src/lib/coaching-staff.ts");

const start = GAME_START_DAY;
const mean = xs => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
const domestic = playerCatalog.filter(p => gameForeignStatus(p) === "domestic");
const roster = preparedCareer("levice", "calibration", 2, "youth");
const players = new Map(playerCatalog.map(p => [p.id, p]));
const noData = player => !player.positions.length;
const roles = POSITIONS.map(role => [role, domestic.filter(p => p.positions.includes(role)).length,
  domestic.filter(p => p.positions.includes(role) && p.overallRating >= 70).length]);
const rates = [0, .10, .15, .20, .30];
const premiums = rates.map(rate => ({
  rate, fee: mean(domestic.map(p => Math.round(p.marketValueEUR * rate * domesticScarcity(p)))),
  wage: mean(domestic.map(p => Math.round(p.monthlyWageEUR * rate * domesticScarcity(p)))),
  rights: mean(domestic.map(p => Math.round(p.marketValueEUR * rate * domesticScarcity(p)))),
  topSixFee: [...domestic].sort((a, b) => b.overallRating - a.overallRating).slice(0, 6)
    .reduce((a, p) => a + Math.round(p.marketValueEUR * rate * domesticScarcity(p)), 0),
  topSixWage: [...domestic].sort((a, b) => b.overallRating - a.overallRating).slice(0, 6)
    .reduce((a, p) => a + Math.round(p.monthlyWageEUR * rate * domesticScarcity(p)), 0),
}));
const draftCases = [];
for (const club of leagueClubIds) {
  const opening = preparedCareer(club, `isolated-draft:${club}`);
  const original = opening.contracts.map(row => players.get(row.playerId));
  for (const rate of rates) for (const channel of ["signing","wage","rights"]) {
    const quote = player => ({
      ...player,
      marketValueEUR: channel === "signing" ? Math.round(player.marketValueEUR * (1 + rate * domesticScarcity(player))) : player.marketValueEUR,
      monthlyWageEUR: channel === "wage" ? Math.round(player.monthlyWageEUR * (1 + rate * domesticScarcity(player))) : player.monthlyWageEUR,
    });
    let draft = createBaseCampaign(club, `draft:${club}`, "2026-09-24T00:00:00.000Z");
    const chosen = [];
    let foreign = 0, replacements = 0;
    const bench = [...playerCatalog].sort((a,b) => a.monthlyWageEUR - b.monthlyWageEUR);
    for (const firstChoice of original) {
      const eligible = player => !chosen.includes(player.id)
        && (foreign < 6 || gameForeignStatus(player) === "domestic") && signingAssessment(draft,quote(player)).allowed;
      const player = eligible(firstChoice) ? firstChoice : bench.find(eligible);
      if (!player) break;
      if (player !== firstChoice) replacements++;
      draft = signPlayer(draft,quote(player));
      chosen.push(player.id);
      if (gameForeignStatus(player) !== "domestic") foreign++;
    }
    draftCases.push({ club,rate,channel,replacements,full:chosen.length === 12 && validateMatchday(chosen,draft.contracts,playerCatalog).valid,
      free:financialSummary(draft).uncommittedCashEUR });
  }
}
const drafts = rates.flatMap(rate => ["signing","wage","rights"].map(channel => {
  const cases = draftCases.filter(row => row.rate === rate && row.channel === channel);
  return { rate,channel,legalFull:cases.filter(row => row.full).length, replacements:cases.reduce((sum,row) => sum + row.replacements,0),
    free:mean(cases.map(row=>row.free)) };
}));
const variants = {
  legacy: MARKET_RULES[1],
  cautious: { ...MARKET_RULES[2], levy: .08, offerMin: .68, offerMax: .96, resaleCap: 1.9, rightsDays: 175 },
  selected: MARKET_RULES[2],
  generous: { ...MARKET_RULES[2], levy: .04, offerMin: .81, offerMax: 1.08, resaleCap: 2.45, rightsDays: 150 },
};
const youth = roster.contracts.find(row => isDocumentedYoung(players.get(row.playerId)) && row.instance.potential[3]);
const target = youth ?? [...roster.contracts].sort((a,b) => a.instance.baseOVR - b.instance.baseOVR)[0];
const elite = [...roster.contracts].sort((a,b) => b.instance.baseOVR - a.instance.baseOVR)[0];
const through = start + 168;
const comparison = {};
for (const strategy of ["noTraining", "regular", "intensive", "staff", "quality"]) {
  const focus = strategy === "quality" ? elite : target;
  let state = roster;
  let coachCost = 0;
  if (strategy === "staff") {
    const coach = coachCatalog.filter(item => item.role === "shooting" && item.quality >= 75).sort((a,b) => a.quality - b.quality)[0];
    state = hireCoach(state, coach.id, start);
    const [, fee, wage] = state.staff.hires[0];
    coachCost = fee + wage * 6;
  }
  if (["regular", "intensive", "staff"].includes(strategy)) state = assignTraining(state, [focus.playerId],
    { plan:"shooting", intensity: strategy === "regular" ? "medium" : "high" });
  state = { ...state, contracts: state.contracts.filter(c => c === focus || c.playerId === focus.playerId) };
  for (let day = start + 1; day <= through; day++) {
    state = { ...state, contracts: recoverPlayers(state, day, 7) };
    state = { ...state, contracts: trainContracts(state, day, [3, 6].includes((day + 4) % 7)) };
  }
  const row = state.contracts[0];
  const signedWages = playerTerms(state,row,start).flatMap(term => wageSchedule({ ...term, cutoff: through }, start)).reduce((acc, due) => acc + due.amount, 0);
  const old = playerValuation({}, row, through, true);
  const next = playerValuation(state, row, through, true);
  const quotes = Object.fromEntries(Object.entries(variants).map(([name, config]) => {
    const isLegacy = name === "legacy";
    const market = isLegacy ? old.market : next.market;
    const player = players.get(row.playerId);
    const strategic = isLegacy ? 0 : ECONOMY_CALIBRATION.domestic.rights * domesticScarcity(player);
    const rights = Math.round(market * (1 + strategic) * Math.min(1, next.remaining / config.rightsDays));
    const cap = isLegacy ? config.resaleCap : Math.min(config.resaleCap, ECONOMY_CALIBRATION.listedHoldingCap + next.development / 100);
    // 21 equally spaced conditional buyer quotes, not 21 guaranteed sale opportunities.
    const prices = Array.from({length:21},(_, i) => Math.floor(Math.min(row.signingFeeEUR * cap, rights * (config.offerMin + i / 20 * (config.offerMax - config.offerMin)))));
    const balances = prices.map(price => price - Math.round(price * config.levy) - row.signingFeeEUR - signedWages);
    return [name, { median: prices[10], tradeMargin: prices[10] - Math.round(prices[10] * config.levy) - row.signingFeeEUR,
      totalMedian: balances[10], totalMaximum: balances.at(-1), positive: balances.filter(n => n > 0).length }];
  }));
  comparison[strategy] = { player:row.fullName, modeledPotential:row.instance.potential[3], ovr: instanceOverall(row.instance), startOVR: row.instance.baseOVR, injured: row.injuryStatus,
    fee: row.signingFeeEUR, signedWages, coachCost, oldMarket: old.market, market: next.market, prices: quotes };
}

const gates = [];
for (const [label, fans, form, arena, phase, home] of [
  ["small", 450, 35, 0, "preparation", "levice"], ["middle", 800, 50, 0, "league", "levice"],
  ["strong", 1350, 70, 2, "league", "levice"], ["derby", 1200, 65, 1, "league", "inter"],
  ["final", 1750, 80, 3, "final", "levice"], ["finalNoArena", 1750, 80, 0, "final", "levice"],
]) {
  const fixture = { homeId: home, awayId: "slovan", phase, day: start + 150, winner: home, administrative: false };
  for (const version of [1,2]) {
    const rows = Array.from({ length: 13 }, (_, i) => {
      const price = i + 3;
      const gate = ["isolated", price, fans, 57, form, 75, arena, ...(version === 2 ? [2] : [])];
      const plain = gateQuote(gate, fixture, []);
      const promoted = gateQuote(gate, fixture, [fixture.day - 1]);
      return { price, attendance: plain.attendance, capacity: plain.capacity, merchandise: plain.gross - plain.costs,
        net: plain.tickets + plain.gross - plain.costs,
        campaignDelta: promoted.tickets + promoted.gross - promoted.costs - (plain.tickets + plain.gross - plain.costs) };
    });
    const best = rows.reduce((a,b) => a.net >= b.net ? a : b);
    gates.push({ label,version,best, at6: rows[3], at11: rows[8], campaign2: best.campaignDelta * 2 - COMMERCIAL.marketing.cost,
      campaign5: best.campaignDelta * 5 - COMMERCIAL.marketing.cost });
  }
}
const sponsorCases = [];
for (const window of [63, 119]) for (const success of ["losing","playoffs","champion"]) {
  const through = start + 237, signed = start + window, count = success === "losing" ? 4 : success === "playoffs" ? 8 : 12;
  const matches = Array.from({length:count}, (_,i) => ({phase:"league",day:signed + 5 + i * 7,winner:"levice",homeId:"levice"}));
  if (success !== "losing") matches.push({phase:"quarterfinal",day:start+205,winner:"levice",homeId:"levice"});
  if (success === "champion") matches.push({phase:"final",day:start+227,winner:"levice",homeId:"levice"});
  const sport = { byClub:new Map([["levice",matches]]), champion:success === "champion" ? "levice" : "other", championshipDay:start+235 };
  const sum = name => commercialNet(commercialEntries({sponsors:[sponsorAgreement(sponsorCatalog.find(x => x.slot === "main" && x.tier === 3 && x.style === name), signed)], promotions:[], gates:[]}, "levice", through, sport));
  sponsorCases.push({window,success,guaranteed:sum("guaranteed"),performance:sum("performance"),ambitious:sum("ambitious")});
}
const liquidityStress = { budgetEur: 2500, initialBudgetEur: 750000,
  contracts: [{ playerId:"sample", signedAt:"2026-09-24", monthlyWageEUR:18000, contractMonths:12 }], staff:{hires:[]},
  payroll:{ version:1, startDay:start, through:start, openingCashEUR:2500, payments:[] } };
let missed = liquidityStress;
for (let day = start + 1; day <= start + 7; day++) missed = payClub(missed, day);
console.log(JSON.stringify({ domestic: { players:domestic.length, unknownPosition:domestic.filter(noData).length, roles,premiums,drafts },
  comparison, gates, sponsorCases, stress: { cash:missed.budgetEur, arrears:payrollSummary(missed).arrears[0] } },null,2));
