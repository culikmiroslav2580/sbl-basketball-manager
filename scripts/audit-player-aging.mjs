import assert from "node:assert/strict";
import { load } from "./audit-league-season.mjs";
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");
const { GAME_START_DAY } = load("../src/lib/game-calendar.ts");
const { annualLifecycle, instanceAge, lifecyclePool, retirementNotice, retirementDecision } = load("../src/lib/players/lifecycle.ts");
const { playerAge } = load("../src/lib/players/lifecycle-age.ts");
const { createInstance, instanceOverall, instanceAttribute } = load("../src/lib/players/instances.ts");
const { recoverPlayers } = load("../src/lib/players/wellbeing.ts");
const { trainContracts } = load("../src/lib/players/training.ts");
const { ATTRIBUTE_KEYS } = load("../src/lib/players/types.ts");

const group = (position, basis, older) => playerCatalog.find(player => {
  const age = playerAge(player,GAME_START_DAY);
  return player.positions[0] === position && age.basis === basis && (older ? age.age >= 29 : age.age <= 23);
});
const cohorts = [
  group("PG","documented",false), group("SF","documented",true), group("PG","simulated",true),
  playerCatalog.find(player => player.positions.includes("C")), group("PF","simulated",true), group("SG","documented",false),
];
assert.ok(cohorts.every(Boolean));
function staff(quality) {
  const roles = [...new Set(coachCatalog.map(coach => coach.role))];
  return {version:1, hires:roles.map(role => {
    const list = coachCatalog.filter(coach=>coach.role===role).sort((a,b)=>a.quality-b.quality);
    const coach = quality === "expert" ? list.at(-1) : list[0];
    return [coach.id,coach.signingFeeEUR,coach.monthlyWageEUR,coach.contractMonths,GAME_START_DAY];
  })};
}
const rows=[];
for (const player of cohorts) {
  for (const potential of ["low","high"]) for (const intensity of ["low","medium","high"]) for (const quality of ["basic","expert"]) {
    const instance=createInstance("isolated","levice",player);
    instance.potential=[1,Math.min(96,instance.baseOVR+(potential==="high"?9:1)),Math.min(96,instance.baseOVR+(potential==="high"?16:3)),1];
    let team={contracts:[{instance,playerId:player.id,fitness:90,injuryStatus:"healthy"}],staff:staff(quality)};
    const row={position:player.positions[0],player:player.id,...playerAge(player,GAME_START_DAY),potential,intensity,quality,
      opening:instanceOverall(instance), checkpoints:[]};
    for (let year=0;year<=20;year++) {
      const day=GAME_START_DAY+Math.round(year*365.2425);
      team=annualLifecycle(team,day);
      assert.deepEqual(annualLifecycle(team,day),team);
      let contract=team.contracts[0];
      if ([5,10,20].includes(year)) {
        const {instance} = contract;
        row.checkpoints.push({year,age:instanceAge(contract,day),ovr:instanceOverall(instance),
          losses:instance.lifecycle.reviews.at(-1)[2],
          attributes:ATTRIBUTE_KEYS.map(key=>instanceAttribute(instance,key)),
          xp:instance.development?.training?.trainingXp??0,
          retires:retirementDecision(team,retirementNotice(contract,day,day+60),day+60).retired});
      }
      if (year === 20) break;
      // Keep observing the curves even after a hypothetical retirement signal.
      // Replay 243 days of the production recovery/training path per year. No match minutes here.
      team.seasonOpening={startDay:day};
      for (let offset=1;offset<=243;offset++) {
        const date=day+offset;
        const contracts=recoverPlayers(team,date,4);
        team={...team,contracts:trainContracts({...team,contracts},date,false,()=>({plan:"physical",intensity}))};
      }
    }
    rows.push(row);
  }
}
console.log(JSON.stringify({scenarios:rows.length,pool:lifecyclePool({}),rows},null,2));
