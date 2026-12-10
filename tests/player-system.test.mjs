import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {clubs}=load("../src/data/clubs.ts");
const {percentile,trueShooting,ratePerformance}=load("../src/lib/players/performance.ts");
const {bandQuote,monthlyFromWeekly,smoothPrice,PLAYER_PRICE_CONFIG}=load("../src/lib/players/pricing.ts");
const {processMarketRound,marketCatalog,validPlayerMarket,recalculateMarketCatalog}=load("../src/lib/players/market-rounds.ts");
const {clubHighlights}=load("../src/lib/players/club-highlights.ts");
const {createBaseCampaign:createCampaign,parseCampaign}=load("../src/lib/career-state.ts");
const {signPlayer,confirmMatchday}=load("../src/lib/players/campaign-actions.ts");
const {financialSummary}=load("../src/lib/players/economy.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const stats=(overrides={})=>({season:"2026/27",units:"totals",gamesPlayed:10,gamesAvailable:12,minutes:300,points:100,assists:30,rebounds:40,steals:10,blocks:5,turnovers:20,FGA:80,FTA:30,FGM:40,threePM:10,FTM:10,gameLogs:null,source:"https://example.test/fixture",sourceDate:"2026-12-10",throughDate:"2026-12-01",minutesPrecision:"rounded",...overrides});
const input=(id,s,overrides={})=>({id,positions:["PG"],birthDate:null,current:s,previous:null,...overrides});
test("tied percentile is average rank, missing and zero-denominator data are neutral and finite",()=>{
 assert.equal(percentile(2,[1,2,2,3]),50);assert.equal(percentile(1,[1,2,3]),0);assert.equal(percentile(3,[1,2,3]),100);assert.equal(percentile(null,[1,2]),50);assert.equal(trueShooting(stats({FGA:0,FTA:0})),null);
 const missing=input("none",null),r=ratePerformance(missing,[missing]);assert.equal(r.overall,70);assert.equal(r.confidence,0);assert.equal(r.potential,null);assert.ok(r.provisional);assert.ok(r.components.every(c=>c.current===50));
 const zero=input("zero",stats({minutes:0,gamesPlayed:0}));assert.ok(ratePerformance(zero,[zero]).provisional);
});
test("production is monotonic within a fixed cohort and small samples are provisional",()=>{
 const pool=Array.from({length:10},(_,i)=>input(String(i),stats({points:20+i*20,minutes:300,assists:10+i*3,rebounds:20+i*4})));const rated=pool.map(p=>ratePerformance(p,pool));assert.ok(rated.slice(1).every((r,i)=>r.overall>=rated[i].overall));
 const tiny=input("tiny",stats({gamesPlayed:4,minutes:99}));assert.ok(ratePerformance(tiny,[...pool,tiny]).provisional);
 const injured=input("injured",null,{previous:stats({season:"2025/26"})});const r=ratePerformance(injured,[injured]);assert.equal(r.sampleWeight,0);assert.equal(r.potential,null);assert.ok(Number.isFinite(r.overall));
});
test("OVR80 captain and noncaptain satisfy exact acceptance prices at multiplier one",()=>{
 const base=bandQuote(80,false,1),captain=bandQuote(80,true,1);assert.equal(base.transferValue,100000);assert.equal(base.weeklyWage,2000);assert.equal(captain.transferValue,110000);assert.equal(captain.weeklyWage,2600);assert.equal(monthlyFromWeekly(2600),11267);assert.equal(PLAYER_PRICE_CONFIG.multiplier,.25);
 for(let ovr=41;ovr<=99;ovr++){assert.ok(bandQuote(ovr,false,1).transferValue>=bandQuote(ovr-1,false,1).transferValue);assert.ok(bandQuote(ovr,false,1).weeklyWage>=bandQuote(ovr-1,false,1).weeklyWage);}
});
test("official snapshots reconcile made shots, totals, units, log provenance and unchanged 146 identities",()=>{
 assert.equal(playerCatalog.length,146);assert.equal(new Set(playerCatalog.map(p=>p.id)).size,146);assert.equal(playerCatalog.filter(p=>p.captain.selected).length,11);
 assert.equal(playerCatalog.filter(p=>p.sourceReferences.some(ref=>ref.id==="sba-current")).length,134);
 for(const p of playerCatalog){assert.equal(p.overall,p.overallRating);assert.equal(p.playerId,p.id);assert.equal(p.clubId,p.realWorldClubId);assert.equal(p["3PM"],p.statsSeason?.threePM??null);assert.ok(p.overallRating>=40&&p.overallRating<=99);assert.ok(p.performance);assert.ok(p.performance.provisional||p.statsSeason.gamesPlayed>=5);assert.ok(p.potential===null||p.birthDate!==null);for(const s of [p.statsSeason,p.statsPreviousSeason])if(s?.gameLogs){assert.equal(s.units,"totals");assert.equal(s.gamesPlayed,s.gameLogs.length);assert.equal(s.points,s.gameLogs.reduce((sum,g)=>sum+g.points,0));for(const g of s.gameLogs){assert.equal(g.points,2*(g.FGM-g.threePM)+3*g.threePM+g.FTM);assert.ok(g.date<=s.throughDate);assert.ok(g.source.startsWith('https://slovakbasket.sk/'));}}}
});
test("every club can afford a legal twelve-player roster with preserved operating and wage reserves",()=>{
 const squad=[...playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").sort((a,b)=>a.marketValueEUR-b.marketValueEUR).slice(0,6),...playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").sort((a,b)=>a.marketValueEUR-b.marketValueEUR).slice(0,6)];
 for(const club of clubs){let c=createCampaign(club.id);assert.equal(c.budgetEur,750000);for(const p of squad)c=signPlayer(c,p);c=confirmMatchday(c,squad.map(p=>p.id),playerCatalog);assert.equal(c.contracts.length,12);assert.ok(financialSummary(c).uncommittedCashEUR>0);assert.deepEqual(parseCampaign(JSON.stringify(c)),c);}
});
test("round processing is idempotent and preserves fixed existing wages while prices approach new targets",()=>{
 const first=processMarketRound(undefined,"round1",playerCatalog,1);assert.equal(processMarketRound(first,"round1",playerCatalog,999),first);
 const updated=playerCatalog.map(p=>({...p,marketValueEUR:p.marketValueEUR*2,weeklyWage:p.weeklyWage*2}));const second=processMarketRound(first,"round2",updated,2);for(let i=0;i<second.rounds[1].players.length;i++)assert.equal(second.rounds[1].players[i].transferValue,smoothPrice(first.rounds[0].players[i].transferValue,updated[i].marketValueEUR));
 assert.ok(validPlayerMarket(second,[{fixtureId:"round1",playedAt:1},{fixtureId:"round2",playedAt:2}]));const duplicate=structuredClone(second);duplicate.rounds.push(duplicate.rounds[0]);assert.equal(validPlayerMarket(duplicate,[{fixtureId:"round1",playedAt:1},{fixtureId:"round2",playedAt:2}]),false);
 const c=signPlayer(createCampaign("inter"),playerCatalog[0]);const contracts=JSON.stringify(c.contracts);const priced=marketCatalog({...c,playerMarket:second},updated);assert.equal(JSON.stringify(c.contracts),contracts);assert.equal(priced[0].monthlyWageEUR,monthlyFromWeekly(second.rounds[1].players[0].weeklyWage));
});
test("all clubs have separate star/prospect or honest empty states, without inferred ages",()=>{
 for(const club of clubs){const h=clubHighlights(club.id,playerCatalog);assert.ok(!h.star||h.star.realWorldClubId===club.id);assert.ok(!h.prospect||h.prospect.id!==h.star?.id);assert.ok(!h.prospect||h.prospect.birthDate!==null);}
 const base = { ...playerCatalog[0], realWorldClubId: "inter", birthDate: null, performance: { ...playerCatalog[0].performance, provisional: false }, confidence: 90 };
 const star = { ...base, id: "star", overallRating: 85 };
 const prospect = { ...base, id: "prospect", overallRating: 75, birthDate: "2005-01-01",
   statsSeason: stats({ gamesPlayed: 10, minutes: 220 }), sourceReferences: [{ fields: ["birthDate", "stats"] }] };
 const h = clubHighlights("inter", [star, prospect]);
 assert.equal(h.star.id, "star"); assert.equal(h.prospect.id, "prospect");
 assert.equal(clubHighlights("inter", [star, { ...prospect, sourceReferences: [] }]).prospect, null);
 assert.equal(clubHighlights("empty", []).star, null);
});
test("potential requires verified young age/history; trend estimate uses only played chronological logs",()=>{
 const logs=Array.from({length:10},(_,i)=>({gameId:String(i),date:`2026-10-${String(i+1).padStart(2,'0')}`,minutes:30,points:5+i,assists:2,rebounds:4,steals:1,blocks:0,turnovers:1}));
 const player=input("young",stats({gameLogs:[...logs].reverse()}),{birthDate:"2005-01-01"});const r=ratePerformance(player,[player]);assert.notEqual(r.potential,null);assert.ok(r.potential>=r.overall&&r.potential<=99);assert.equal(r.trendPercentile,50);assert.equal(ratePerformance({...player,birthDate:null},[player]).potential,null);assert.equal(ratePerformance({...player,current:stats({gamesPlayed:4,minutes:99})},[player]).potential,null);
 assert.equal(trueShooting(stats()),100/(2*(80+.44*30)));
});
test("unknown potential sorts last in both market directions without using legacy estimated attribute",()=>{
 const { searchPlayers, EMPTY_FILTERS } = load("../src/lib/players/search.ts");
 const base = { ...playerCatalog[0], birthDate: "2005-01-01", confidence: 90,
   statsSeason: stats({ gamesPlayed: 10, minutes: 220 }), sourceReferences: [{ fields: ["birthDate", "stats"] }] };
 const items = [{ ...base, id: "a", fullName: "A", birthDate: null, potential: 99 },
   { ...base, id: "b", fullName: "B", overallRating: 75 }, { ...base, id: "c", fullName: "C", overallRating: 60 }];
 assert.deepEqual(searchPlayers(items, [], { ...EMPTY_FILTERS, sort: "potential:desc" }).map(p => p.id), ["b", "c", "a"]);
 assert.deepEqual(searchPlayers(items, [], { ...EMPTY_FILTERS, sort: "potential:asc" }).map(p => p.id), ["c", "b", "a"]);
});

test("closing-round targets re-run sourced ratings instead of trusting a stale cached OVR or price",()=>{
 const altered=playerCatalog.map((p,index)=>index===0?{...p,overallRating:40,marketValueEUR:500}:p);const rated=recalculateMarketCatalog(altered);assert.equal(rated[0].overallRating,playerCatalog[0].overallRating);assert.equal(rated[0].marketValueEUR,playerCatalog[0].marketValueEUR);assert.equal(rated[0].weeklyWage,playerCatalog[0].weeklyWage);assert.equal(altered[0].overallRating,40);
});
