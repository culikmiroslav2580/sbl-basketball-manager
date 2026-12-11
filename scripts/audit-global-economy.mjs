import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, playLeague, preparedCareer, repairInjuryLineup } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";
const { initializeCommercial, buyPromotion, setTicketPrice, signSponsor, sponsorshipOffers } = load("../src/lib/commercial.ts");
const { initializeAccounting, playerTerms, wageSchedule } = load("../src/lib/payroll.ts");
const { initializeTransfers, transactContract, contractActionQuote } = load("../src/lib/players/transfers.ts");
const { allContracts } = load("../src/lib/players/contract-history.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { GAME_START_DAY, nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { instanceOverall } = load("../src/lib/players/instances.ts");
const { isDocumentedYoung } = load("../src/lib/players/potential.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { leagueClubIds, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { playerStatistics } = load("../src/lib/competition/statistics.ts");
const { seasonHistory } = load("../src/lib/competition/season-history.ts");
const { cannotField, gameForeignStatus, validateMatchday } = load("../src/lib/players/roster.ts");
const { hireCoach } = load("../src/lib/coaching-staff.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");
const { assessUpgrade, purchaseUpgrade } = load("../src/lib/club-development.ts");
const players = new Map(playerCatalog.map(player => [player.id, player]));
const strategies = [
  { id: "conservative", archetype: "budget", price: 7, sponsor: "guaranteed", training: null, list: 59 },
  { id: "regularDevelopment", archetype: "balanced", price: 8, sponsor: "performance", training: "medium", list: 109 },
  { id: "intensiveProspect", archetype: "youth", price: 8, sponsor: "performance", training: "high", list: 142 },
  { id: "developmentStaff", archetype: "youth", price: 8, sponsor: "performance", training: "high", list: 142, staff: true },
  { id: "immediateQuality", archetype: "star", price: 11, sponsor: "ambitious", training: null, list: 106 },
  { id: "highSpending", archetype: "star", price: 3, sponsor: "ambitious", training: "high", list: 143, staff: true, spending: true },
];

const strategyFor = seed => strategies[seed % strategies.length];
const sum = values => values.reduce((a,b) => a+b,0);

function wageCosts(team, contract, exit) {
  return sum(playerTerms(team, contract, team.payroll.startDay).flatMap(term =>
    wageSchedule({ ...term, cutoff: exit }, team.payroll.startDay)).map(item => item.amount));
}

function simulate(seed, version) {
  const strategy = strategyFor(seed);
  const primary = leagueClubIds[seed % leagueClubIds.length];
  let career = initializeTransfers(initializeCommercial(initializeAccounting(
    preparedCareer(primary, `sbl-commercial-6.0.2:${seed}`, version === 2 ? 2 : undefined, strategy.archetype))));
  career = setTicketPrice(career, strategy.price);
  const first = career.contracts;
  const byQuality = (a,b) => b.instance.baseOVR - a.instance.baseOVR;
  const youth = first.filter(c => isDocumentedYoung(players.get(c.playerId)) && c.instance.potential[3] === 1).sort(byQuality);
  const target = strategy.id === "immediateQuality" || strategy.spending ? [...first].sort(byQuality)[0]
    : youth[0] ?? [...first].filter(c => c.instance.baseOVR >= 60).sort((a,b) => byQuality(b,a))[0] ?? first[0];
  const tracked = target.instance.id;
  if (strategy.training) {
    const group = [target.playerId, ...first.filter(c => c !== target).slice(-5).map(c => c.playerId)];
    career = assignTraining(career, group, { plan:"shooting", intensity:strategy.training });
  }
  if (strategy.staff) {
    const roleList = strategy.spending ? ["shooting","defense","fitness","physiotherapist","youth","head"] : ["shooting","youth"];
    for (const role of roleList) {
      const hire = coachCatalog.filter(item => item.role === role && item.quality >= 75).sort((a,b) => b.quality-a.quality)[0];
      if (!hire) continue;
      try { career = hireCoach(career, hire.id, career.calendar.day); } catch { /* The same reserve and wage caps stop spending. */ }
    }
  }

  let failedSpending = 0;
  let firstLeague;
  const short = new Set(), insufficient = new Set();
  function observe() {
    for (const team of [career, ...career.world.clubs]) {
      if (!validateMatchday(team.confirmedMatchday,team.contracts,playerCatalog).valid) short.add(team.clubId);
      if (cannotField(team.contracts,playerCatalog)) insufficient.add(team.clubId);
    }
  }
  function manage() {
    const day = career.calendar.day;
    const age = day - GAME_START_DAY;
    const offers = sponsorshipOffers(career, day).filter(offer => offer.style === strategy.sponsor);
    if (offers.length) career = signSponsor(career, offers[0].id);
    if (strategy.spending) {
      try { career = buyPromotion(career); } catch { /* Normal campaign cooldown, cutoff or reserve check. */ }
      if (!firstLeague && age >= 57) {
        firstLeague = true;
        for (const player of [...playerCatalog].sort((a,b) => b.marketValueEUR-a.marketValueEUR).slice(0,12)) {
          if (!signingAssessment(career,player).allowed) failedSpending++;
        }
        for (const id of ["arena","coaches","gym","recovery"]) {
          const quote = assessUpgrade(career,id);
          if (quote.allowed) career = purchaseUpgrade(career,id,quote.level);
          else failedSpending++;
        }
      }
    }
    const row = career.contracts.find(c => c.instance.id === tracked);
    if (row && age >= strategy.list) {
      const quote = contractActionQuote(career,row,day);
      if (quote.canList) career = transactContract(career,tracked,"list");
      else if (quote.canAccept) {
        const fees = sum((row.extensions ?? []).map(item => item.fee));
        const profit = quote.offer.price - quote.offer.fee - row.signingFeeEUR - wageCosts(career,row,day) - fees;
        const patient = ["intensiveProspect","developmentStaff","immediateQuality"].includes(strategy.id);
        if (!patient || profit > 0 || age > 218) {
          career = transactContract(career, tracked, "accept", quote.offer.id);
        }
      }
    }
    observe();
  }
  while ((career.simulation?.results.length ?? 0) < 20) {
    career = advanceGameTime(career,"event");
    career = playNextMatch(repairInjuryLineup(career),nextScheduledMatch(career).fixtureId,playerCatalog);
    manage();
  }
  career = enterLeague(career);
  for (let round=0; round<totalRounds; round++) { career = playLeague(career); manage(); }
  career = enterPostseason(career);
  while (!postseasonView(career).champion) { career = playoffDay(career); manage(); }
  const raw = JSON.stringify(career);
  assert.deepEqual(parseCampaign(raw),career,`${seed}/${version}`);
  const ledgers = financialLedgers(career);
  const stats = new Map(playerStatistics(career,"all").map(item => [item.id,item]));
  const season = seasonHistory(career);
  return [career, ...career.world.clubs].map(team => {
    const user = team.clubId === primary;
    const entries = ledgers.get(team.clubId).entries;
    const amount = (category, direction = "income") => sum(entries.filter(row => (!category || row.category === category) && row.direction === direction).map(row => row.amountEUR));
    assert.equal(team.initialBudgetEur + amount() - amount(null,"expense"),team.budgetEur);
    assert.equal(new Set(entries.map(row => row.id)).size,entries.length);
    const sales = (team.departed ?? []).filter(row => row.reason === "sale").map(({ contract, day }) => {
      const {price,fee,market,rights} = contract.market.offer;
      const wages = wageCosts(team,contract,day);
      const full = sum(playerTerms(team,contract,team.payroll.startDay).map(term => term.rate * term.months));
      const margin = price - fee - contract.signingFeeEUR;
      const renewal = sum((contract.extensions ?? []).map(item => item.fee));
      const sporting = stats.get(contract.instance.id);
      return { price,market,rights,margin,total:margin-wages-renewal,wages,remaining:full-wages,minutes:sporting?.minutes ?? 0,
        points:sporting?.points ?? 0, development: instanceOverall(contract.instance) - contract.instance.baseOVR };
    });
    const contracts = allContracts(team);
    const growth = trained => contracts.filter(row => Boolean(row.instance?.development?.training?.trainingXp) === trained
      && (row.market?.history.length ?? 0) >= 2).map(row => row.market.history.at(-1)[1] - row.market.history[0][1]);
    const domestic = contracts.filter(row => gameForeignStatus(players.get(row.playerId)) === "domestic");
    const finances = financialSummary(team);
    const focus = user && contracts.find(c=>c.instance.id===tracked);
    return { club:team.clubId, manager:team.manager?.archetype ?? "user", user, strategy:strategy.id, sales,
      cash:team.budgetEur, free:finances.uncommittedCashEUR,
      liabilities:finances.committedWagesEUR + finances.staffCommittedWagesEUR, arrears:finances.unpaidWagesEUR,
      profit:team.budgetEur-team.initialBudgetEur, income:amount(), expense:amount(null,"expense"),
      payroll:amount("playerWages","expense"), staff:amount("staffWages","expense")+amount("staffSigning","expense"),
      gate:amount("tickets"), sponsorship:amount("sponsorGuarantee")+amount("sponsorBonus"),
      merch:amount("merchandise")-amount("merchandise","expense"), marketing:amount("marketing","expense"),
      upgrades:amount("upgrade","expense"), staffLiabilities:finances.staffCommittedWagesEUR,
      offers:sum(contracts.map(c=>c.market?.offered ?? 0)), trained:growth(true), untrained:growth(false),
      domesticFees:domestic.map(c=>c.signingFeeEUR), domesticWages:domestic.map(c=>c.monthlyWageEUR), unconfirmed:short.has(team.clubId), insufficient:insufficient.has(team.clubId),
      ...(user ? { wins:season.wins, rank:season.rank, failedSpending, bytes:Buffer.byteLength(raw),
        focusOVR:instanceOverall(focus.instance)-focus.instance.baseOVR, focusMinutes:stats.get(tracked)?.minutes ?? 0,
        focusPoints:stats.get(tracked)?.points ?? 0, verifiedPotential:focus.instance.potential[3] } : {}) };
  });
}
function distribution(values) {
  const sorted=[...values].sort((a,b)=>a-b);
  if (!sorted.length) return null;
  const at=q=>sorted[Math.round((sorted.length-1)*q)];
  return { n:sorted.length, mean:Math.round(sum(sorted)/sorted.length), p10:at(.1), median:at(.5), p90:at(.9), min:sorted[0], max:sorted.at(-1) };
}
function summarize(rows) {
  const sales=rows.flatMap(row=>row.sales), byMetric=(data,keys)=>Object.fromEntries(keys.map(key=>[key,distribution(data.map(row=>row[key]).filter(n=>n!==undefined))]));
  return { clubs:rows.length, sales:sales.length, offers:sum(rows.map(r=>r.offers)), positiveMargin:sales.filter(s=>s.margin>0).length,
    positiveTotal:sales.filter(s=>s.total>0).length, losses:rows.filter(r=>r.profit<0).length,
    deficits:rows.filter(r=>r.free<0).length, arrears:rows.filter(r=>r.arrears>0).length,
    flaggedNominations:rows.filter(r=>r.unconfirmed).length, unfieldable:rows.filter(r=>r.insufficient).length, trained:distribution(rows.flatMap(r=>r.trained)),
    untrained:distribution(rows.flatMap(r=>r.untrained)), domesticFees:distribution(rows.flatMap(r=>r.domesticFees)),
    domesticWages:distribution(rows.flatMap(r=>r.domesticWages)), priorities:byMetric(rows.filter(r=>r.user),
      ["wins","rank","focusOVR","focusMinutes","focusPoints","failedSpending","verifiedPotential","bytes"]),
    saleStats:byMetric(sales,["price","market","rights","margin","total","remaining","wages","minutes","points","development"]),
    finance:byMetric(rows,["cash","free","liabilities","income","expense","profit","payroll","staff","gate","sponsorship","merch","marketing","upgrades","staffLiabilities"]) };
}
if (isMainThread) {
  const count=Number(process.env.SBL_ECONOMY_PAIRS ?? 33), offset=Number(process.env.SBL_ECONOMY_OFFSET ?? 0);
  const countWorkers=Math.min(availableParallelism(), Number(process.env.SBL_ECONOMY_WORKERS ?? 6), count);
  const pairs=(await Promise.all(Array.from({length:countWorkers},(_,slot)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{slot,countWorkers,count,offset}});
    worker.once("error",reject);
    worker.once("exit",code=>{ if(code) reject(new Error(`Worker exited ${code}`)); });
    worker.once("message",resolve);
  })))).flat().sort((a,b)=>a.seed-b.seed);
  const entries = v=>pairs.flatMap(pair=>pair[v]);
  const report = rows=>({ total:summarize(rows), managers:Object.fromEntries([...new Set(rows.map(r=>r.manager))].map(id=>[id,summarize(rows.filter(r=>r.manager===id))])),
    strategies:Object.fromEntries(strategies.map(({id})=>[id,summarize(rows.filter(r=>r.user&&r.strategy===id))])) });
  const paired=pairs.flatMap(({previous,current})=>previous.map(a=>[a,current.find(b=>b.club===a.club)]));
  const result={count,offset,pairedCash:distribution(paired.map(([a,b])=>b.cash-a.cash)),
    pairedFree:distribution(paired.map(([a,b])=>b.free-a.free)),
    pairedPlayerWins:distribution(paired.filter(([a])=>a.user).map(([a,b])=>b.wins-a.wins)),
    previous:report(entries("previous")),current:report(entries("current"))};
  console.log(JSON.stringify(result,null,2));
} else {
  const {slot,countWorkers,count,offset}=workerData;
  const pairs=[];
  for (let i=slot;i<count;i+=countWorkers) {
    const seed=offset+i;
    pairs.push({seed,previous:simulate(seed,1),current:simulate(seed,2)});
  }
  parentPort.postMessage(pairs);
}
