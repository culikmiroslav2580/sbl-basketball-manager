import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./audit-league-season.mjs";
const { generateCohort,newGeneration,GENERATION } = load("../src/lib/players/generation.ts");
const { positionOverall, ageOn }=load("../src/lib/players/ratings.ts");
const { playerSigningTerms }=load("../src/lib/players/domestic-value.ts");
const prior=JSON.parse(readFileSync(new URL("./data/long-term-career-results.json",import.meta.url),"utf8"));
const history=prior.runs.find(run=>run.id==="stress").seasons;
const unique=new Set(), totals={age:{},ovr:{},potential:{},position:{},archetype:{},nation:{},fees:[],wages:[]};
const increment=(bucket,value)=>bucket[value]=(bucket[value]??0)+1;
for(let sample=0;sample<2000;sample++){
  const state=newGeneration(`isolated:${sample}`,2027);
  const year=2027+sample%19, players=generateCohort(state,year);
  assert.deepEqual(players,generateCohort(state,year));
  for (const p of players) {
    assert.ok(!unique.has(p.id));
    unique.add(p.id);
    assert.equal(p.overallRating,Math.max(...p.positions.map(pos=>positionOverall(p.attributes,pos))));
    const age=ageOn(p.birthDate,`${year}-09-24`);
    increment(totals.age,age);
    increment(totals.ovr,p.overallRating<=65?"50–65":p.overallRating<=72?"66–72":"73+");
    increment(totals.potential,p.generated.potentialBand);
    increment(totals.position,p.positions[0]);increment(totals.archetype,p.generated.archetype);increment(totals.nation,p.nationality);
    const terms=playerSigningTerms({economyRules:2},p);
    totals.fees.push(terms.feeEUR);totals.wages.push(terms.monthlyWageEUR);
  }
}
function distribution(values){
  const sorted=values.sort((a,b)=>a-b);
  return [sorted[0],sorted[Math.floor(sorted.length/2)],sorted.at(-1)];
}
const populations=[4,6,8,12].map(count=>{
  const worlds=Array.from({length:100},(_,seed)=>{
    const state=newGeneration(`population:${seed}`,2027);
    const retained=[];
    return history.map((season,index)=>{
      if(index) retained.push(...generateCohort(state,2026+index,count));
      const eligible=retained.filter(row=>ageOn(row.birthDate,`${2026+index}-09-24`)<36);
      const positions=Object.fromEntries(["PG","SG","SF","PF","C"].map(pos=>[pos,eligible.filter(p=>p.positions[0]===pos&&p.nationality==="SVK").length]));
      const domestic=eligible.filter(row=>row.nationality==="SVK").length;
      const baseline=season.clubs.map(row=>row[prior.clubColumns.indexOf("pool")]);
      return {domestic:Math.min(...baseline.map(p=>p.domestic))+domestic,
        foreign:Math.min(...baseline.map(p=>p.other))+eligible.length-domestic, positionFloor:Math.min(...Object.values(positions)),
        rookies:retained.length};
    });
  });
  return {count,checkpoint:[5,10,20].map(year=>{
    const rows=worlds.map(world=>world[year-1]);
    return [year,distribution(rows.map(row=>row.domestic)),distribution(rows.map(row=>row.foreign)),
      distribution(rows.map(row=>row.positionFloor)),rows[0].rookies];
  })};
});
console.log(JSON.stringify({version:GENERATION.version,sample:unique.size,...totals,fees:distribution(totals.fees),wages:distribution(totals.wages),populations},null,2));
