import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(module,path)=>module._compile(ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,path);
const {demoLeagueGames,demoStandings}=load("../src/data/demo-standings.ts");
test("fictional standings balance all 55 games across eleven clubs with consistent ranking",()=>{
 assert.equal(demoLeagueGames.length,55);assert.equal(demoStandings.length,11);
 assert.equal(new Set(demoStandings.map(row=>row.club.id)).size,11);
 assert.equal(new Set(demoLeagueGames.map(g=>[g.homeId,g.awayId].sort().join(":"))).size,55);
 assert.ok(demoLeagueGames.every(g=>g.homeId!==g.awayId&&g.homeScore!==g.awayScore));
 for(const [index,row] of demoStandings.entries()){
  assert.equal(row.rank,index+1);assert.equal(row.played,10);assert.equal(row.wins+row.losses,10);
  assert.equal(row.percentage,row.wins*10);assert.equal(row.difference,row.scored-row.conceded);assert.equal(row.form.length,5);
  if(index){const previous=demoStandings[index-1];assert.ok(previous.wins>row.wins||(previous.wins===row.wins&&previous.difference>=row.difference));}
 }
 assert.equal(demoStandings.reduce((sum,row)=>sum+row.wins,0),55);
 assert.equal(demoStandings.reduce((sum,row)=>sum+row.losses,0),55);
 assert.equal(demoStandings.reduce((sum,row)=>sum+row.scored,0),demoStandings.reduce((sum,row)=>sum+row.conceded,0));
});
