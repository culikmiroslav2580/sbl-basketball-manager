import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, preparedCareer } from "./audit-league-season.mjs";
const { parseCampaign } = load("../src/lib/career-state.ts");
const { rollSeason, followsSeason } = load("../src/lib/competition/season-rollover.ts");
const { initializeCommercial } = load("../src/lib/commercial.ts");
const { coachContractEnd } = load("../src/lib/coaching-staff-state.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { initializeTransfers, contractActionQuote, transactContract } = load("../src/lib/players/transfers.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { signPlayer, repairMatchday } = load("../src/lib/players/campaign-actions.ts");
const { availableMatchday, validateMatchday } = load("../src/lib/players/roster.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { leagueClubIds, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { byeId } = load("../src/lib/competition/league-play.ts");
const { postseasonDayId, enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { commercialCompetition } = load("../src/lib/commercial-fixtures.ts");
const { checksum, makeSnapshot } = load("../src/lib/storage/career-transfer.ts");
const { makeSeasonArchive, restoreSeasonState } = load("../src/lib/storage/season-archive.ts");

const teams = career => [career, ...career.world.clubs];
const assertValid = (career, context) => {
  const validated = parseCampaign(JSON.stringify(career));
  assert.ok(validated, `${context} ${career.clubId} ${career.season} day ${career.calendar.day}`);
  assert.deepEqual(validated,career,context);
};
function accounting(career) {
  const books = financialLedgers(career);
  for (const team of teams(career)) {
    const book = books.get(team.clubId);
    const start = team.seasonAccounting?.openingCashEUR ?? team.initialBudgetEur;
    assert.equal(start + book.entries.reduce((sum,row) => sum + (row.direction === "income" ? row.amountEUR : -row.amountEUR), 0),team.budgetEur);
    assert.equal(new Set(book.entries.map(row => row.id)).size,book.entries.length);
  }
  return books;
}
function repair(career) {
  const ids = availableMatchday(career.contracts,playerCatalog);
  return ids.length >= 5 ? repairMatchday(career,playerCatalog) : career;
}
export function orderPlayers(career) {
  for (const player of [...playerCatalog].sort((a,b) => a.marketValueEUR-b.marketValueEUR || a.id.localeCompare(b.id))) {
    if (career.contracts.length >= 10) break;
    if (signingAssessment(career,player).allowed) career = signPlayer(career,player);
  }
  return repair(career);
}
function renew(career) {
  const row = career.contracts.find(contract => {
    const quote = contractActionQuote(career,contract,career.calendar.day);
    return !contract.extensions?.some(extension => extension.day > (career.seasonAccounting?.throughDay ?? 0)) && quote.canExtendAt(quote.request);
  });
  return row ? transactContract(career,row.instance.id,"extend",contractActionQuote(career,row,career.calendar.day).request) : career;
}
export function playCurrent(career) {
  for (let i=0;i<20;i++) {
    career=advanceGameTime(career,"event");
    career=playNextMatch(repair(career),nextScheduledMatch(career).fixtureId,playerCatalog);
  }
  assertValid(career,"preparation end");
  career=enterLeague(career);
  for (let i=0;i<totalRounds;i++) {
    career=advanceGameTime(career,"event");
    const id=nextScheduledMatch(career)?.fixtureId ?? byeId(career.league.competitionId,career.league.nextRound);
    career=playNextMatch(repair(career),id,playerCatalog);
  }
  assert.equal(career.league.games.length,165);
  assertValid(career,"league end");
  career=renew(career);
  career=enterPostseason(career);
  while (!postseasonView(career).champion) {
    career=advanceGameTime(career,"event");
    const expected=nextScheduledMatch(career)?.fixtureId ?? postseasonDayId(postseasonView(career).pending[0]);
    career=playNextMatch(repair(career),expected,playerCatalog);
  }
  assertValid(career,"season end");
  return career;
}
async function audit(index, count) {
  const club=leagueClubIds[index % leagueClubIds.length];
  let career=initializeTransfers(initializeCommercial(initializeAccounting(preparedCareer(club,`sbl-rollover:${index}`,2))));
  career=assignTraining(career,[career.contracts[0].playerId],{plan:"balanced",intensity:"medium"});
  const years=[], matchKeys=new Set(), playerKeys=new Set(), summaries=[];
  for (let year=1;year<=count;year++) {
    const opening=career.budgetEur;
    career=playCurrent(career);
    const books=accounting(career);
    for (const match of commercialCompetition(career).fixtures) {
      assert.ok(!matchKeys.has(match.id), match.id);
      matchKeys.add(match.id);
    }
    const season = await makeSeasonArchive(career);
    assert.equal(await restoreSeasonState(season),makeSnapshot(career).payload);
    assert.match(await checksum(season.core),/^[a-f0-9]{64}$/);
    const values=teams(career).map(team=>({cash:team.budgetEur, free:financialSummary(team).uncommittedCashEUR,
      arrears:financialSummary(team).unpaidWagesEUR, wage:financialSummary(team).monthlyPayrollEUR,
      roster:team.contracts.length, available:availableMatchday(team.contracts,playerCatalog).length,
      expired:(team.departed??[]).filter(row=>row.reason==="expired"&&row.day>(team.seasonAccounting?.throughDay??0)).length,
      staffExpired:(team.staff?.expired??[]).filter(row=>coachContractEnd(row)>(team.seasonAccounting?.throughDay??0)).length,
      signedExtensions:team.contracts.reduce((sum,row)=>sum+(row.extensions??[]).filter(item=>item.day>(team.seasonAccounting?.throughDay??0)).length,0)}));
    summaries.push({year, opening, cash:career.budgetEur, season:career.season, clubs:values,
      accounts:books.size, administrative:commercialCompetition(career).fixtures.filter(row=>row.administrative).length});
    years.push(career.season);
    if (year===count) break;
    const before = career;
    career=rollSeason(before);
    assert.ok(followsSeason(career,before));
    assert.equal(career.calendar.day,before.calendar.day+1);
    assertValid(career,"summer opening");
    for (const team of teams(career)) {
      const was=teams(before).find(row=>row.clubId===team.clubId);
      assert.equal(team.seasonAccounting.openingCashEUR,was.budgetEur);
      for (const row of team.contracts) {
        const old = was.contracts.find(item=>item.instance?.id===row.instance?.id);
        if (!old) continue;
        assert.deepEqual(row.instance.base,old.instance.base);
        assert.equal(row.instance.baseOVR,old.instance.baseOVR);
        assert.equal(row.monthlyWageEUR,old.monthlyWageEUR);
        assert.ok((row.instance.development?.training?.trainingXp??0)>=(old.instance.development?.training?.trainingXp??0));
        playerKeys.add(row.instance.id);
      }
    }
    career=orderPlayers(renew(career));
    accounting(career);
    career=advanceGameTime(career,"event");
    assert.equal(career.calendar.day,career.seasonOpening.startDay);
    assertValid(career,"summer closing");
    const end=accounting(career);
    const wages = (book)=>book.entries.filter(row=>row.category==="playerWages" || row.category==="staffWages").reduce((n,row)=>n+row.amountEUR,0);
    summaries.at(-1).offseasonWages=teams(career).map(team=>wages(end.get(team.clubId)));
    summaries.at(-1).offseasonDays=career.calendar.day-before.calendar.day;
    for (const team of teams(career)) {
      const nominees=availableMatchday(team.contracts,playerCatalog);
      if (nominees.length>=5) assert.ok(validateMatchday(nominees,team.contracts,playerCatalog).valid);
    }
    career=orderPlayers(career);
  }
  return {club,count,years, matches:matchKeys.size, stableInstances:playerKeys.size,summaries};
}
if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const limit=Number(process.env.SBL_ROLLOVER_CLUBS ?? 11);
  const five=process.env.SBL_ROLLOVER_FIVE !== "0";
  const jobs=Array.from({length:limit},(_,index)=>({index,count:2})).concat(five?[{index:0,count:5}]:[]);
  const workers=Math.min(availableParallelism(),5,jobs.length);
  const output=(await Promise.all(Array.from({length:workers},(_,slot)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,index)=>index%workers===slot)});
    worker.once("error",reject);
    worker.once("exit",code=>{ if(code) reject(new Error(`Worker exited ${code}`)); });
    worker.once("message",resolve);
  })))).flat();
  console.log(JSON.stringify({ seasons:output.reduce((sum,row)=>sum+row.count,0), runs:output },null,2));
} else if (!isMainThread) {
  const output=[];
  for (const {index,count} of workerData) output.push(await audit(index,count));
  parentPort.postMessage(output);
}
