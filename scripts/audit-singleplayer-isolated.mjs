import { load } from "./audit-league-season.mjs";
const { careerCatalog, generateCohort, newGeneration } = load("../src/lib/players/generation.ts");
const { evaluate, levels } = load("../src/lib/scouting.ts");
const { scouts } = load("../src/data/scouts.ts");
const { ACADEMY } = load("../src/data/youth-academy.ts");
const { upgradePrice } = load("../src/data/club-upgrades.ts");
const { createBaseCampaign } = load("../src/lib/career-state.ts");
const { purchaseUpgrade } = load("../src/lib/club-development.ts");
const { academyDay, academyRoster } = load("../src/lib/youth-academy.ts");
const { graduationQuote } = load("../src/lib/academy-graduation.ts");
const { signingAssessment } = load("../src/lib/players/economy.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");
const { CLUB_ECONOMY } = load("../src/data/club-economy.ts");

const sample = Array.from({length:500},(_,index)=>generateCohort(newGeneration(`sbl75-scout:${index}`,2027),2027));
const recruitment = [undefined,scouts[5],scouts[23]].map((scout,index)=>{
  const level = index===2 ? 2 : 0;
  let regret = 0, optimal = 0;
  for (const cohort of sample) {
    // All candidates receive the same report tier. The benchmark holds the
    // recruitment score fixed and substitutes internal ratings only to score decisions.
    const real = player=>player.overallRating*.65+player.generated.ceiling*.35-player.marketValueEUR/2000;
    const projected = player=>{
      const view=evaluate(player,"levice",21100,scout,level);
      return view.overall*.65+(view.low+view.high)*.175-player.marketValueEUR/2000;
    };
    const best = [...cohort].sort((a,b)=>real(b)-real(a))[0];
    const chosen = [...cohort].sort((a,b)=>projected(b)-projected(a))[0];
    regret+=real(best)-real(chosen);
    optimal+=Number(best.id===chosen.id);
  }
  return {tier:index, picks:sample.length, optimal, meanRegret:regret/sample.length,
    reportFeesPerCohort:scout?6*levels[level].cost:0,
    scoutFirstTerm:scout?scout.signingFeeEUR+scout.contractMonths*scout.monthlyWageEUR:0};
});
const facility = ACADEMY.capacities.map((capacity,i)=>({level:i+1,capacity,
  build: Array.from({length:i+1},(_,n)=>upgradePrice("academy",n+1).costEUR).reduce((a,b)=>a+b,0),
  annualOperations: ACADEMY.operatingFees[i]*365/ACADEMY.operatingDays,
}));
const forfeit = {
  loserHome:CLUB_ECONOMY.appearanceEUR+CLUB_ECONOMY.lossEUR-CLUB_ECONOMY.homeCostEUR,
  loserAway:CLUB_ECONOMY.appearanceEUR+CLUB_ECONOMY.lossEUR-CLUB_ECONOMY.awayCostEUR,
  winnerHome:CLUB_ECONOMY.appearanceEUR+CLUB_ECONOMY.winEUR-CLUB_ECONOMY.homeCostEUR,
  winnerAway:CLUB_ECONOMY.appearanceEUR+CLUB_ECONOMY.winEUR-CLUB_ECONOMY.awayCostEUR,
};
const comparisons=[];
let ready=0;
for(let seed=0;seed<500;seed++){
  const draft=createBaseCampaign("levice",`sbl75-graduation:${seed}`);
  const base={...draft,economyRules:2,season:"2036/37",generation:newGeneration(draft.careerId,2027),
    calendar:{...draft.calendar,day:Math.floor(Date.parse("2036-09-24")/86400000)}};
  const day=base.calendar.day+1;
  const club=academyDay(purchaseUpgrade(base,"academy",0),day);
  for(const {profile} of academyRoster(club)){
    const pro=graduationQuote(club,profile.id,day);
    if(!pro.allowed) continue;
    ready++;
    const external=careerCatalog(club).filter(p=>Math.abs(p.overallRating-profile.overallRating)<=2
      && gameForeignStatus(p)===gameForeignStatus(profile) && p.positions.includes(profile.positions[0]))
      .map(p=>signingAssessment(club,p)).filter(q=>q.allowed)
      .sort((a,b)=>a.feeEUR+a.monthlyWageEUR*18-b.feeEUR-b.monthlyWageEUR*18)[0];
    if(external) comparisons.push([external.feeEUR-pro.terms.signingFeeEUR,external.monthlyWageEUR-pro.terms.monthlyWageEUR]);
  }
}
const average=(index)=>comparisons.reduce((n,row)=>n+row[index],0)/comparisons.length;
const replacement={ready,matched:comparisons.length,feeSaving:average(0),monthlyWageSaving:average(1),
  annualizedOver18MonthHorizon:(average(0)+18*average(1))*(12/18)};
console.log(JSON.stringify({recruitment,facility,forfeit,replacement},null,2));
