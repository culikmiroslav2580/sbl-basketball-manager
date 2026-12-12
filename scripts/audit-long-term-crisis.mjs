import assert from "node:assert/strict";
import { load, preparedCareer } from "./audit-league-season.mjs";
const { advanceGameTime, processGameDay } = load("../src/lib/daily-events.ts");
const { initializeAccounting, payrollSummary } = load("../src/lib/payroll.ts");
const { initializeCommercial, signSponsor, sponsorshipOffers } = load("../src/lib/commercial.ts");
const { initializeTransfers, transferOfferEconomics } = load("../src/lib/players/transfers.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { makeSnapshot } = load("../src/lib/storage/career-transfer.ts");
const { createCalendar, nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { availableMatchday } = load("../src/lib/players/roster.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");

const day = value => Date.parse(value)/86_400_000;
const opening=day("2027-07-18"), camp=day("2027-09-24");
const seed=initializeTransfers(initializeCommercial(initializeAccounting(preparedCareer("levice","long-term-crisis",2))));
const player=playerCatalog.find(row=>!seed.contracts.some(contract=>contract.playerId===row.id));
const empty={
  ...seed, world:undefined, development:undefined, staff:undefined, contracts:[], transactions:[], confirmedMatchday:[], tactics:undefined,
  budgetEur:9, calendar:{...createCalendar(0,98,camp),day:opening},
  payroll:{version:1,startDay:opening,through:opening,openingCashEUR:9,payments:[]},
  commercial:{...seed.commercial,startDay:opening}, transferStartDay:opening,
  season:"2027/28",seasonOpening:{ordinal:2,startYear:2027,endYear:2028,startDay:camp},
  seasonAccounting:{previousSeasonId:"2026/27",throughDay:opening-1,sourceRevision:seed.revision,openingCashEUR:9},
};
function summer(sponsored) {
  const contracts=seed.contracts.slice(0,5).map(row=>({...row,signedAt:"2027-07-18",contractMonths:1,monthlyWageEUR:1000}));
  let state={...empty,contracts,confirmedMatchday:contracts.map(row=>row.playerId)};
  const advance = (to) => { while(state.calendar.day<to) state=processGameDay(state,state.calendar.day+1); };
  advance(day("2027-08-03"));
  const debt=financialSummary(state).unpaidWagesEUR;
  assert.ok(debt>0);
  assert.equal(state.budgetEur,0);
  const assessment=signingAssessment(state,player);
  assert.ok(!assessment.allowed && assessment.reasons.some(reason=>reason.includes("dlžné")));
  if (sponsored) {
    for (const slot of ["main","local","local"]) {
      const offer=sponsorshipOffers(state,state.calendar.day).find(row=>row.slot===slot && row.style==="guaranteed");
      assert.ok(offer);
      state=signSponsor(state,offer.id);
    }
  }
  state=advanceGameTime(state,"event");
  assert.equal(state.calendar.day,camp);
  assert.equal(state.contracts.length,0);
  assert.equal(state.departed.length,5);
  const closing=payrollSummary(state).arrears[0];
  assert.ok(sponsored ? closing<5000-9 : closing===5000-9);
  const campState = {sponsored,debt,closing,cash:state.budgetEur,expired:state.departed.length,
    available:availableMatchday(state.contracts,playerCatalog).length,canRecruit:signingAssessment(state,player).allowed};
  while(nextScheduledMatch(state)) {
    if(nextScheduledMatch(state).day!==state.calendar.day) state=advanceGameTime(state,"event");
    state=playNextMatch(state,nextScheduledMatch(state).fixtureId,playerCatalog);
  }
  assert.equal(state.simulation.results.length,20);
  assert.ok(financialSummary(state).unpaidWagesEUR < closing);
  return {...campState,afterPreparation:{debt:financialSummary(state).unpaidWagesEUR,cash:state.budgetEur,
    canRecruit:signingAssessment(state,player).allowed,forfeits:state.simulation.results.filter(row=>row.administrative).length}};
}
const sponsorCases=[summer(false),summer(true)];

// Use a real fresh season with an unaffordable roster and record the actual administrative match result.
const noRoster={...empty,calendar:{...empty.calendar,day:camp},commercial:{...empty.commercial},
  payroll:{...empty.payroll,through:camp}};
const due=advanceGameTime(noRoster,"event");
const finished=playNextMatch(due,nextScheduledMatch(due).fixtureId,playerCatalog);
const match=finished.simulation.results[0];
assert.ok(match.administrative);
const playable=advanceGameTime(finished,"event");
assert.ok(playable.calendar.day>finished.calendar.day);
assert.ok(!signingAssessment(playable,player).allowed);
assert.ok(makeSnapshot(seed).career);

let cases=0, highestMargin=-Infinity, repeatedMargin=0;
for(const signing of [2000,10000,50000]) for(let draw=0;draw<100;draw++) {
  for(const rights of [signing/2,signing,signing*3]) {
    const offer=transferOfferEconomics(signing,rights,draw/99,0,2);
    highestMargin=Math.max(highestMargin,offer.price-offer.fee-signing);
    assert.ok(offer.price-offer.fee<signing);
    cases++;
  }
}
for(let cycle=0;cycle<20;cycle++) {
  const quote=transferOfferEconomics(2000,6000,1,0,2);
  repeatedMargin+=quote.price-quote.fee-2000;
}
assert.ok(repeatedMargin<0);
console.log(JSON.stringify({sponsorCases,forfeit:{cash:finished.budgetEur,score:[match.ownScore,match.opponentScore],
  day:finished.calendar.day,next:playable.calendar.day}, marketLoop:{cases,cycles:20, highestMargin,repeatedMargin,wageIncluded:false}},null,2));
