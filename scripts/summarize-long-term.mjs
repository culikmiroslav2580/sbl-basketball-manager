import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

/** Combine disjoint runs and replace a partial career only with a verified continuation of the same seed. */
const [, , target, ...inputs] = process.argv;
if (!target || !inputs.length) throw new Error("Usage: node scripts/summarize-long-term.mjs output.json run1.json [run2.json ...]");
const byId=new Map();
for(const file of inputs) for(const run of JSON.parse(await readFile(file,"utf8")).runs) {
  const prior=byId.get(run.id);
  if(prior) {
    assert.equal(run.seed,prior.seed);
    assert.deepEqual(run.seasons.slice(0,prior.seasons.length),prior.seasons,run.id);
  }
  byId.set(run.id,run);
}
const runs=[...byId.values()].sort((a,b)=>a.id.localeCompare(b.id));
const example=runs.flatMap(run=>run.seasons).at(0)?.clubs[0];
assert.ok(example,"No verified seasons");
const clubColumns=Object.keys(example);
const distribution=values=>{
  const rows=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!rows.length) return null;
  const at=p=>rows[Math.max(0,Math.ceil(p*rows.length)-1)];
  return {min:rows[0],p10:at(.1),median:(at(.5)+rows[Math.floor(rows.length/2)])/2,
    mean:Math.round(rows.reduce((a,b)=>a+b)/rows.length*100)/100,p90:at(.9),max:rows.at(-1),n:rows.length};
};
const sum=(rows,key)=>rows.reduce((n,row)=>n+(row[key]??0),0);
const cohorts=runs.flatMap(run=>run.seasons.map(season=>({run,season})));
const clubs=cohorts.flatMap(({season})=>season.clubs);
const seasonTitles=Object.fromEntries([...new Set(cohorts.map(({season})=>season.champion))].sort().map(id=>[id,cohorts.filter(({season})=>season.champion===id).length]));
const details=(rows)=>({
  cash:distribution(rows.map(row=>row.cash)),free:distribution(rows.map(row=>row.free)),
  net:distribution(rows.map(row=>row.cash-row.opening)), salaries:sum(rows,"playerWages")+sum(rows,"staffWages"),
  playerWages:sum(rows,"playerWages"),staffWages:sum(rows,"staffWages"),
  arrears:rows.filter(row=>row.arrears>0).length,
  negativeFree:rows.filter(row=>row.free<0).length,lowCash:rows.filter(row=>row.cash<120000).length,
  market:distribution(rows.map(row=>row.marketMedian)),highestPrice:Math.max(...rows.map(row=>row.top)),
  wages:distribution(rows.map(row=>row.wageMedian)),meanOVR:distribution(rows.map(row=>row.meanOVR)),
  age:distribution(rows.map(row=>row.averageAge)),losses:distribution(rows.map(row=>row.losses)),
  domestic:distribution(rows.map(row=>row.domesticValue)),foreign:distribution(rows.map(row=>row.foreignValue)),
  retired:sum(rows,"retired"),deferred:sum(rows,"deferred"),injuries:sum(rows,"injuries"),
  minimum:Math.min(...rows.map(row=>row.minimum)),minDomestic:Math.min(...rows.map(row=>row.pool.domestic)),
  minForeign:Math.min(...rows.map(row=>row.pool.other)),
});
const stats={
  planned:sum(runs,"count"),seasons:cohorts.length, games:cohorts.reduce((sum,{season})=>sum+season.games,0),clubs:clubs.length,
  administrative:cohorts.reduce((sum,{season})=>sum+season.administrative,0),
  score:distribution(cohorts.map(({season})=>season.averageScore)),
  titles:seasonTitles, overall:details(clubs),
  byYear:Object.fromEntries([...new Set(cohorts.map(({season})=>season.year))].map(year=>{
    const seasons=cohorts.filter(({season})=>season.year===year).map(({season})=>season);
    const rows=seasons.flatMap(season=>season.clubs);
    return [year,{...details(rows),seasons:seasons.length,administrative:sum(seasons,"administrative"),score:distribution(seasons.map(season=>season.averageScore))}];
  })),
  archetypes:Object.fromEntries([...new Set(clubs.map(row=>row.manager))].map(manager=>{
    const rows=clubs.filter(row=>row.manager===manager);
    const titles=cohorts.filter(({season})=>season.clubs.find(row=>row.club===season.champion).manager===manager).length;
    return [manager,{seasons:rows.length,titles,rank:distribution(rows.map(row=>row.rank)),...details(rows)}];
  })),
  strategies:Object.fromEntries([...new Set(runs.map(run=>run.policy))].sort().map(policy=>{
    const own=cohorts.filter(({run})=>run.policy===policy).map(({run,season})=>season.clubs.find(row=>row.club===run.club));
    return [policy,{seasons:own.length,titles:own.filter(row=>row.rank===1).length,rank:distribution(own.map(row=>row.rank)),
      upgrades:sum(own,"upgrades"),marketing:sum(own,"marketing"),transfer:sum(own,"transfer"),
      saleMargin:distribution(own.flatMap(row=>row.sales.map(([price,fee,basis])=>price-fee-basis))),
      ...details(own)}];
  })),
  sales:{price:distribution(clubs.flatMap(row=>row.sales.map(([price])=>price))),
    grossMargin:distribution(clubs.flatMap(row=>row.sales.map(([price,fee,basis])=>price-fee-basis))),
    appraisalGap:distribution(clubs.flatMap(row=>row.sales.map(([price,, ,market])=>price-market))),
    profit:clubs.flatMap(row=>row.sales).filter(([price,fee,basis])=>price-fee-basis>0).length},
};
const output={version:1,stats,clubColumns,saleColumns:["price","fee","accruedCost","appraisedMarket","domestic"],
  runs:runs.map(run=>({...run,seasons:run.seasons.map(season=>({...season,clubs:season.clubs.map(row=>clubColumns.map(key=>row[key]))}))}))};
await writeFile(target,JSON.stringify(output)+"\n");
console.log(JSON.stringify(stats,null,2));
