import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const { playerCatalog }=load("../src/data/players/catalog.ts");
const { createCampaign,parseCampaign }=load("../src/lib/career-state.ts");
const { signPlayer,confirmMatchday }=load("../src/lib/players/campaign-actions.ts");
const { POSITIONS }=load("../src/lib/players/types.ts");
const { emptyTactics,emptyMinutes,saveTactics }=load("../src/lib/tactics.ts");
const { MATCH_CONFIG }=load("../src/lib/simulation/energy.ts");
const { playNextMatch }=load("../src/lib/simulation/campaign.ts");
const { fixtureFor }=load("../src/lib/simulation/fixtures.ts");
const T0=Date.UTC(2026,10,11,12);
function fixture() {
 let c=createCampaign("levice");c.startedAt=new Date(T0).toISOString();c.careerId="simulation-test";
 const players=playerCatalog.slice(0,7);
 for(const p of players)c=signPlayer(c,p,new Date(T0).toISOString());
 c=confirmMatchday(c,players.slice(0,6).map(p=>p.id),playerCatalog);
 const plan=emptyTactics();POSITIONS.forEach((role,i)=>{plan.starters[role]=players[i].id;plan.rotation.push({playerId:players[i].id,minutes:{...emptyMinutes(),[role]:40}});});
 return saveTactics(c,plan,playerCatalog);
}
const play=(c,time=T0)=>playNextMatch(c,fixtureFor(c,(c.simulation?.results.length??0)+1)?.fixtureId??"finished",playerCatalog,time);

const {CLUB_ECONOMY}=load("../src/data/club-economy.ts");
const {matchSettlement,settleCompletedTournament}=load("../src/lib/club-economy.ts");
const {preseasonCompetition}=load("../src/lib/competition/preseason.ts");
const {financialSummary}=load("../src/lib/players/economy.ts");
const {purchaseUpgrade}=load("../src/lib/club-development.ts");
test("win and loss rewards have exact home/away costs and never double captain/player wages",()=>{
 const r=play(fixture()).simulation.results[0];
 for(const [home,win,net] of [[true,true,6000],[true,false,500],[false,true,7500],[false,false,2000]]){const receipt=matchSettlement({...r,home,ownScore:win?90:60,opponentScore:70});assert.equal(receipt.netEUR,net);assert.equal(receipt.appearanceEUR,1500);assert.equal(receipt.resultAwardEUR,win?8000:2500);}
 const c=fixture(),a=play(c);assert.deepEqual(a.contracts.map(p=>p.monthlyWageEUR),c.contracts.map(p=>p.monthlyWageEUR));assert.deepEqual(a.transactions,c.transactions);assert.equal(a.initialBudgetEur,750000);
});
test("twenty games produce a balanced 110-game career tournament and one exact placement payment",()=>{
 let c=fixture();const initial=c.budgetEur,original=structuredClone(c);let payments=0;
 for(let round=1;round<=20;round++){c=play(c,T0+(round-1)*86400000);payments+=c.economy.settlements.at(-1).netEUR;assert.deepEqual(parseCampaign(JSON.stringify(c)),c);const t=preseasonCompetition(c.clubId,c.season,c.simulation.results);assert.equal(t.games.filter(g=>g.source==="career").length,round);assert.equal(t.standings.find(r=>r.club.id===c.clubId).played,round);if(round<20)assert.equal(c.economy.placement,undefined);}
 const t=preseasonCompetition(c.clubId,c.season,c.simulation.results);assert.ok(t.complete);assert.equal(t.games.length,110);assert.equal(new Set(t.games.map(g=>g.id)).size,110);for(const row of t.standings)assert.equal(row.played,20);
 assert.equal(t.standings.reduce((n,r)=>n+r.wins,0),110);assert.equal(t.standings.reduce((n,r)=>n+r.losses,0),110);assert.equal(t.standings.reduce((n,r)=>n+r.scored,0),t.standings.reduce((n,r)=>n+r.conceded,0));
 const rank=t.standings.find(r=>r.club.id===c.clubId).rank;assert.equal(c.economy.placement.rank,rank);assert.equal(c.budgetEur,initial+payments+CLUB_ECONOMY.placementEUR[rank-1]);assert.throws(()=>settleCompletedTournament(c,T0+30*86400000));assert.throws(()=>play(c,T0+30*86400000));assert.deepEqual(c.confirmedMatchday,original.confirmedMatchday);
 const finance=financialSummary(c);assert.equal(finance.matchRevenueEUR-finance.matchCostsEUR,payments);assert.equal(finance.placementRevenueEUR,c.economy.placement.amountEUR);
});
test("legacy careers keep old cash/results; only subsequent games are settled",()=>{
 const a=play(fixture());const legacy=structuredClone(a);legacy.budgetEur-=legacy.economy.settlements[0].netEUR;delete legacy.economy;const raw=JSON.stringify(legacy);assert.deepEqual(parseCampaign(raw),legacy);assert.equal(JSON.stringify(parseCampaign(raw)),raw);
 const resumed=play(legacy,T0+86400000);assert.equal(resumed.economy.startsAtRound,2);assert.equal(resumed.economy.settlements.length,1);assert.equal(resumed.budgetEur,legacy.budgetEur+resumed.economy.settlements[0].netEUR);assert.deepEqual(resumed.simulation.results[0],legacy.simulation.results[0]);assert.deepEqual(parseCampaign(JSON.stringify(resumed)),resumed);
});
test("completed legacy series can claim only placement once without changing energy or old matches",()=>{
 let c=fixture();for(let i=0;i<20;i++)c=play(c,T0+i*86400000);c.budgetEur-=c.economy.settlements.reduce((n,r)=>n+r.netEUR,0)+c.economy.placement.amountEUR;delete c.economy;assert.ok(parseCampaign(JSON.stringify(c)));
 const a=settleCompletedTournament(c,T0+21*86400000);assert.equal(a.economy.startsAtRound,21);assert.equal(a.economy.settlements.length,0);assert.equal(a.budgetEur,c.budgetEur+a.economy.placement.amountEUR);assert.deepEqual(a.simulation,c.simulation);assert.deepEqual(a.contracts,c.contracts);assert.deepEqual(a.condition,c.condition);assert.deepEqual(parseCampaign(JSON.stringify(a)),a);assert.throws(()=>settleCompletedTournament(a,T0+22*86400000));assert.throws(()=>settleCompletedTournament(fixture(),T0));
});
test("receipt tampering, duplicate/missing settlements, wrong ranks and corrupt cash are rejected",()=>{
 const good=play(fixture());for(const tamper of [c=>c.budgetEur++,c=>c.economy.settlements.push(c.economy.settlements[0]),c=>c.economy.settlements=[],c=>c.economy.settlements[0].resultAwardEUR++,c=>c.economy.settlements[0].fixtureId="bad",c=>c.economy.settlements[0].settledAt++,c=>c.economy.placement={rank:1,amountEUR:150000},c=>c.economy.modelVersion="wrong"]){const bad=structuredClone(good);tamper(bad);assert.equal(parseCampaign(JSON.stringify(bad)),null);}
 const upgraded=purchaseUpgrade(good,"nutrition",0,T0);assert.deepEqual(parseCampaign(JSON.stringify(upgraded)),upgraded);assert.equal(upgraded.budgetEur,good.budgetEur-12000);
 assert.throws(()=>play(good,T0+MATCH_CONFIG.cooldownMs-1));
});
test("every selectable club has a balanced home/away tournament with its actual saved scores",()=>{
 const {clubs}=load("../src/data/clubs.ts");
 for(const club of clubs){const career=createCampaign(club.id);const results=Array.from({length:20},(_,i)=>({...fixtureFor(career,i+1),ownScore:80+i,opponentScore:60}));const t=preseasonCompetition(club.id,career.season,results);assert.equal(t.games.length,110);const own=t.games.filter(game=>game.source==="career");assert.equal(own.length,20);assert.equal(own.filter(game=>game.homeId===club.id).length,10);assert.equal(own.filter(game=>game.awayId===club.id).length,10);for(const row of t.standings)assert.equal(row.played,20);const ownRow=t.standings.find(row=>row.club.id===club.id);assert.equal(ownRow.wins,20);assert.equal(ownRow.scored,results.reduce((sum,r)=>sum+r.ownScore,0));assert.equal(ownRow.rank,1);}
});
