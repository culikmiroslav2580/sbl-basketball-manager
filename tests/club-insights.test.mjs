import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {createBaseCampaign:createCampaign}=load("../src/lib/career-state.ts");
const {signPlayer}=load("../src/lib/players/campaign-actions.ts");
const {purchaseUpgrade}=load("../src/lib/club-development.ts");
const {developmentProfiles}=load("../src/lib/club-insights.ts");
const {CLUB_CONTENT,facilityBySlug}=load("../src/data/club-content.ts");
const {CLUB_UPGRADES}=load("../src/data/club-upgrades.ts");
const T=Date.UTC(2026,10,11);
function fixture(){let c=createCampaign("levice");c.startedAt=new Date(T).toISOString();return signPlayer(c,playerCatalog[0],new Date(T).toISOString());}
test("development insights use only owned players and exactly match current and next game bonuses",()=>{
 let c=fixture();c=purchaseUpgrade(c,"coaches",0,T);c=purchaseUpgrade(c,"academy",0,T);
 const before=JSON.stringify(c),facts=JSON.stringify(playerCatalog);
 for(const area of ["coaches","academy"]){const rows=developmentProfiles(c,playerCatalog,area);assert.equal(rows.length,1);assert.equal(rows[0].id,c.contracts[0].playerId);for(const r of rows[0].ratings){assert.equal(r.base,playerCatalog[0].attributes[r.key].value);assert.equal(r.current,r.base+1);assert.equal(r.next,r.base+2);}const expected=[...rows[0].ratings].sort((a,b)=>a.base-b.base||a.key.localeCompare(b.key))[0];assert.equal(rows[0].focus,expected.key);}
 assert.equal(JSON.stringify(c),before);assert.equal(JSON.stringify(playerCatalog),facts);
 assert.deepEqual(developmentProfiles(createCampaign("inter"),playerCatalog,"academy"),[]);
});
test("insights cap at 99, maximum facility level has no phantom next bonus, missing profiles preserve contracts",()=>{
 let c=fixture();for(let i=0;i<5;i++)c=purchaseUpgrade({...c,calendar:{...c.calendar,teamEnergy:99}},"academy",i);
 const fictional=structuredClone(playerCatalog[0]);fictional.attributes.ballHandling.value=98;fictional.attributes.teamwork.value=99;
 const row=developmentProfiles(c,[fictional],"academy")[0];for(const rating of row.ratings){assert.equal(rating.current,99);assert.equal(rating.next,99);}
 const absent=developmentProfiles(c,[],"academy")[0];assert.equal(absent.id,c.contracts[0].playerId);assert.equal(absent.player,null);assert.deepEqual(absent.ratings,[]);
});
test("every upgrade has a unique routable content area and five milestone descriptions",()=>{
 assert.equal(new Set(Object.values(CLUB_CONTENT).map(area=>area.slug)).size,CLUB_UPGRADES.length);
 for(const {id} of CLUB_UPGRADES){assert.equal(facilityBySlug(CLUB_CONTENT[id].slug),id);assert.equal(CLUB_CONTENT[id].levels.length,5);}
 assert.equal(facilityBySlug("neexistuje"),undefined);
});
