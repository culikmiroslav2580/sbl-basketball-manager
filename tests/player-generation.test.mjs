import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../scripts/audit-league-season.mjs";
const { careerCatalog, generateCohort, generatedInCareer, newGeneration, validGeneration, validGeneratedContract }=load("../src/lib/players/generation.ts");
const { playerCatalog }=load("../src/data/players/catalog.ts");
const { positionOverall }=load("../src/lib/players/ratings.ts");
const { ageOn }=load("../src/lib/players/ratings.ts");
const { playerAge }=load("../src/lib/players/lifecycle-age.ts");
const { createBaseCampaign }=load("../src/lib/career-state.ts");
const { clubs }=load("../src/data/clubs.ts");
const { signPlayer }=load("../src/lib/players/campaign-actions.ts");
const { instanceAttribute }=load("../src/lib/players/instances.ts");

test("cohorts are deterministic, complete across positions and isolated by career and year", () => {
  const descriptor=newGeneration("cohort-one",2027);
  const squad=generateCohort(descriptor,2027);
  assert.equal(squad.length,6);
  assert.deepEqual(squad,generateCohort(descriptor,2027));
  assert.equal(new Set(squad.map(p=>p.positions[0])).size,5);
  for(const p of squad){
    assert.equal(p.overallRating,Math.max(...p.positions.map(pos=>positionOverall(p.attributes,pos))));
    const date=Date.parse("2027-09-24")/86400000;
    assert.equal(playerAge(p,date).basis,"fictional");
    assert.ok(ageOn(p.birthDate,"2027-09-24")>=17 && ageOn(p.birthDate,"2027-09-24")<=23);
    assert.ok(p.generated.ceiling>p.overallRating);
    assert.equal(p.sourceReferences.length,0);
    assert.equal(generatedInCareer({generation:descriptor,season:"2026/27"},p.id),false);
    assert.equal(generatedInCareer({generation:newGeneration("unrelated",2027),season:"2027/28"},p.id),false);
  }
  assert.equal(careerCatalog({ generation:descriptor,season:"2028/29"}).length,158);
  assert.equal(playerCatalog.length,146);
  assert.equal(validGeneration({...descriptor,firstYear:2029},"2028/29"),false);
});

test("all eleven clubs can sign the same fictional identity and develop its instance independently",()=>{
  const generation=newGeneration("shared-market",2027);
  const player=generateCohort(generation,2027)[0];
  const signatures=clubs.map(club=>{
    const seed=createBaseCampaign(club.id,"shared-market","2026-09-24T00:00:00.000Z");
    const day=Date.parse("2027-07-14")/86400000;
    const source={...seed, calendar:{...seed.calendar,day}, generation, season:"2027/28", economyRules:2};
    assert.throws(()=>signPlayer({...source,generation:undefined},player),/nepatrí/);
    const signed=signPlayer(source,player);
    assert.ok(validGeneratedContract(signed,signed.contracts[0]));
    assert.equal(validGeneratedContract(signed,{...signed.contracts[0],signedAt:"2026-09-24"}),false);
    return signed.contracts[0];
  });
  assert.equal(new Set(signatures.map(contract=>contract.instance.id)).size,11);
  const base=instanceAttribute(signatures[1].instance,"passing");
  signatures[0].instance.development={attributes:{passing:3}};
  assert.equal(instanceAttribute(signatures[0].instance,"passing"),base+3);
  assert.equal(instanceAttribute(signatures[1].instance,"passing"),base);
});
