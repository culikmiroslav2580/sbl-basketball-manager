import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename,"utf8"), {compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { verifiedSeed } = load("../src/data/players/verified-seed.ts");
const { workingRoster } = load("../src/data/players/working-roster.ts");
const { ATTRIBUTE_KEYS } = load("../src/lib/players/types.ts");
const { matchPlayerAttributes } = load("../src/lib/players/match-attributes.ts");
const { ratePlayer } = load("../src/lib/players/ratings.ts");
const { quotePlayer, signingAssessment, financialSummary } = load("../src/lib/players/economy.ts");
const { createBaseCampaign: createCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { searchPlayers, EMPTY_FILTERS } = load("../src/lib/players/search.ts");
test("146 original identities and eleven captain choices are preserved exactly", () => {
  assert.equal(playerCatalog.length,146);
  assert.equal(new Set(playerCatalog.map(p => p.id)).size,146);
  assert.ok(playerCatalog.every(p=>p.marketValueEUR%100===0));
  assert.ok(playerCatalog.every(p=>p.weeklyWage%10===0));
  for(const candidate of workingRoster.candidates) {
    const p = playerCatalog.find(p => p.sourceRosterId === candidate.sourceId);
    assert.equal(p.id,candidate.linkedPlayerId ?? candidate.sourceId);
    assert.equal(p.fullName,candidate.reported.fullName);
    assert.equal(p.realWorldClubId,candidate.mappedClubId);
    assert.equal(p.captain.selected,candidate.captainMetadata.selected);
    assert.equal(p.captain.origin,candidate.captainMetadata.origin);
    const sourced = verifiedSeed.players.find(raw => raw.id === p.id);
    assert.equal(p.nationality,sourced ? sourced.nationality : candidate.reported.nationality);
    if (!p.sourceReferences.some(ref=>ref.id==="sba-current")) assert.deepEqual(p.stats,sourced?.stats ?? candidate.stats);
    else assert.ok(p.statsSeason.gameLogs.length>0);
    const reviewed = load("../src/data/players/imports/verified-player-fields.json")[candidate.sourceId];
    assert.deepEqual(p.positions, sourced?.positions.length ? sourced.positions : reviewed?.positions?.value ?? []);
    assert.equal(p.birthDate, sourced?.birthDate ?? reviewed?.birthDate?.value ?? null);
    for (const [field, evidence] of Object.entries(reviewed ?? {})) {
      assert.ok(p.sourceReferences.some(ref => ref.fields.includes(field) && ref.url === evidence.url && ref.accessedAt === evidence.verifiedAt));
    }
  }
  assert.equal(playerCatalog.filter(p => p.captain.selected).length,11);
});
test("all fourteen attributes are stable bounded game values, independent of names clubs and captaincy", () => {
  assert.equal(ATTRIBUTE_KEYS.length,14);
  for(const p of playerCatalog) {
    const result = matchPlayerAttributes(p,p.performance);
    assert.deepEqual(result,p.attributes);
    assert.deepEqual(matchPlayerAttributes({...p,fullName:"Iné meno",realWorldClubId:"inter",captain:{selected:!p.captain.selected}},p.performance),result);
    for(const a of Object.values(p.attributes)) assert.ok(Number.isInteger(a.value) && a.value>=1 && a.value<=99);
    assert.ok(p.overallRating>=1 && p.overallRating<=99);
    assert.deepEqual(quotePlayer(p),quotePlayer(JSON.parse(JSON.stringify(p))));
    if(!p.statsSeason && !p.statsPreviousSeason) assert.ok(Object.values(p.attributes).every(a => a.basis === "estimate" && a.evidence.length === 0));
  }
});
test("captain premiums follow rounded OVR bands exactly once and monthly conversion is explicit", () => {
 const {bandQuote,monthlyFromWeekly}=load("../src/lib/players/pricing.ts");
 for(const p of playerCatalog){const quote=bandQuote(p.overallRating,p.captain.selected);assert.equal(p.marketValueEUR,quote.transferValue);assert.equal(p.weeklyWage,quote.weeklyWage);assert.equal(p.monthlyWageEUR,monthlyFromWeekly(quote.weeklyWage));assert.deepEqual(quotePlayer(p),quotePlayer({...p,marketValueEUR:999999,weeklyWage:999999}));}
});
test("unknown verified age gives neutral potential price factor; imported positions can replace estimates", () => {
  const p = playerCatalog.find(p => !p.birthDate);
  assert.deepEqual(quotePlayer({...p,potential:99}),quotePlayer({...p,potential:1}));
  const upgraded = {...p,positions:["PG"],stats:{...p.stats,minutes:1000,assists:200}};
  assert.equal(upgraded.id,p.id);
  assert.equal(ratePlayer(upgraded).attributes.passing.basis,"statistical");
  assert.ok(["estimate","statistical"].includes(p.attributes.passing.basis));
});
test("a twelve-player squad retains operating funds and keeps saved legacy contract prices", () => {
  let career = createCampaign("levice");
  for(const p of [...playerCatalog].sort((a,b)=>a.marketValueEUR-b.marketValueEUR).slice(0,12)) {
    assert.ok(signingAssessment(career,p).allowed); career = signPlayer(career,p);
  }
  assert.equal(career.contracts.length,12);
  assert.ok(financialSummary(career).uncommittedCashEUR>0);
  const old = createCampaign("nitra");
  old.catalogVersion="old"; old.budgetEur-=11000;
  old.contracts=[{playerId:"lukas-bolek",fullName:"Lukáš Bolek",signedAt:"2026-11-01",signingFeeEUR:11000,monthlyWageEUR:400,contractMonths:12,ratingModelVersion:"sbl-ratings-1.0",economyModelVersion:"sbl-economy-1.0",catalogVersion:"old",morale:70,fitness:90,injuryStatus:"healthy"}];
  old.transactions=[{type:"signing",playerId:"lukas-bolek",amountEUR:11000,date:"2026-11-01"}];
  assert.deepEqual(parseCampaign(JSON.stringify(old)),old);
});
test("club, wage, OVR and value filters cover the full catalog", () => {
  assert.equal(searchPlayers(playerCatalog,[],{...EMPTY_FILTERS,club:"nitra"}).length,13);
  for(const sort of ["overallRating:desc","marketValueEUR:asc","monthlyWageEUR:asc"]){
    const result=searchPlayers(playerCatalog,[],{...EMPTY_FILTERS,sort});
    const [key,direction]=sort.split(":");
    assert.equal(result.length,146);
    assert.ok(result.slice(1).every((p,i)=>direction==="asc"?p[key]>=result[i][key]:p[key]<=result[i][key]));
  }
});

test("club sorting is alphabetical and keeps all players", () => {
 const { findClub } = load("../src/data/clubs.ts");
 const result=searchPlayers(playerCatalog,[],{...EMPTY_FILTERS,sort:"club:asc"});
 assert.equal(result.length,146);
 assert.ok(result.slice(1).every((p,i)=>findClub(result[i].realWorldClubId).name.localeCompare(findClub(p.realWorldClubId).name,"sk")<=0));
});
