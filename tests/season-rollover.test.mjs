import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer } from "../scripts/audit-league-season.mjs";
const { rollSeason } = load("../src/lib/competition/season-rollover.ts");
const { advanceGameTime, processGameDay } = load("../src/lib/daily-events.ts");
const { gameDate, createCalendar } = load("../src/lib/game-calendar.ts");
const { payrollSummary } = load("../src/lib/payroll.ts");
const { carryCommercial, commercialEntries, sponsorAgreement } = load("../src/lib/commercial-state.ts");
const { sponsorCatalog } = load("../src/data/commercial.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");
const { expireStaff } = load("../src/lib/coaching-staff.ts");
const { coachContractEnd } = load("../src/lib/coaching-staff-state.ts");

const day = date => Date.parse(date) / 86_400_000;

test("promotion to the next season requires a completed final", () => {
  assert.throws(() => rollSeason(preparedCareer("levice","guard")), /finále/);
});

test("offseason calendar jump services a December salary with no rescue money and never replays a day", () => {
  const opening = day("2027-12-20"), throughDay = day("2027-12-29"), next = day("2028-01-03");
  const source = preparedCareer("levice","winter-payroll");
  const player = { ...source.contracts[0], signedAt:"2027-12-20", monthlyWageEUR:3100, contractMonths:1 };
  const offseason = {
    ...source, world:undefined, contracts:[player], confirmedMatchday:[], budgetEur:20,
    seasonOpening:{ordinal:2,startYear:2027,endYear:2028,startDay:next},
    seasonAccounting:{previousSeasonId:"2026/27",throughDay,sourceRevision:0,openingCashEUR:20},
    calendar:{...createCalendar(0,90,next),day:throughDay+1},
    payroll:{version:1,startDay:opening,through:throughDay+1,openingCashEUR:20,payments:[]},
  };
  const advanced = advanceGameTime(offseason,"event");
  assert.equal(advanced.calendar.day,next);
  assert.equal(advanced.budgetEur,0);
  assert.deepEqual(advanced.payroll.payments,[[day("2028-01-01"),20,0]]);
  assert.equal(payrollSummary(advanced).arrears[0],1180);
  assert.equal(processGameDay(advanced,advanced.calendar.day),advanced);
  assert.equal(gameDate(advanced.calendar.day),"2028-01-03");
});

test("staff expiration frees its role and leaves the original wage term intact", () => {
  const coach=coachCatalog[0];
  const hire=[coach.id,coach.signingFeeEUR,coach.monthlyWageEUR,coach.contractMonths,day("2026-09-30")];
  const club={staff:{version:1,hires:[hire]},contracts:[]};
  const end=coachContractEnd(hire);
  assert.equal(expireStaff(club,end-1),club);
  const closed=expireStaff(club,end);
  assert.deepEqual(closed.staff.hires,[]);
  assert.deepEqual(closed.staff.expired,[hire]);
  assert.equal(expireStaff(closed,end+1),closed);
});

test("active sponsors carry prior wins and suppress already-paid milestones", () => {
  const sponsor=sponsorCatalog.find(row=>row.style==="performance");
  const signed=day("2027-03-01"), until=signed+75, club="levice";
  const contract=sponsorAgreement(sponsor,signed);
  const wins=Array.from({length:contract[4]-1},(_,i)=>({phase:"league",winner:club,day:signed+i+1}));
  const oldSport={byClub:new Map([[club,[...wins,{phase:"quarterfinal",day:until-2}]]])};
  const state={version:1,startDay:signed,price:8,fans:900,reputation:52,form:60,promotions:[until-1],sponsors:[contract],gates:[]};
  const carried=carryCommercial(state,club,until,oldSport);
  assert.deepEqual(carried.openingAudience,[900,52]);
  assert.deepEqual(carried.sponsors,[contract]);
  assert.deepEqual(carried.promotions,[until-1]);
  const newSport={byClub:new Map([[club,[{phase:"league",winner:club,day:until+2},{phase:"quarterfinal",day:until+3}]]])};
  const next= commercialEntries(carried,club,until+4,newSport).filter(row=>row.day>until);
  assert.ok(next.some(row=>row.source.endsWith(":wins")));
  assert.ok(!next.some(row=>row.source.endsWith(":playoffs")));
});
