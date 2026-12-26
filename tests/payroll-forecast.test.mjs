import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);

const { createCampaign } = load("../src/lib/career-state.ts");
const { prepareCareerForCommands } = load("../src/lib/domain/game-commands.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { payClub, payrollSummary } = load("../src/lib/payroll.ts");
const { payrollForecast } = load("../src/lib/payroll-forecast.ts");
const fresh=()=>prepareCareerForCommands(createCampaign("handlova","forecast-test","2026-12-10T00:00:00.000Z"));

test("projection matches actual production payroll over 30, 60 and 90 days without other activity",()=>{
  let state=fresh();
  for(const player of playerCatalog.slice(0,3)) state=signPlayer(state,player);
  const before=JSON.stringify(state);
  const projection=payrollForecast(state);
  let next=state;
  for(const row of projection){
    while(next.payroll.through<row.day) next=payClub(next,next.payroll.through+1);
    assert.equal(state.budgetEur-next.budgetEur,row.totalEUR);
    assert.equal(next.budgetEur,row.cashAfterEUR);
    assert.equal(row.shortfallEUR,0);
  }
  assert.equal(JSON.stringify(state),before);
});

test("projection includes outstanding wages and reports insufficient cash, without changing state",()=>{
  let state=signPlayer(fresh(),playerCatalog[0]);
  state={...state,budgetEur:0};
  for(let i=0;i<35;i++) state=payClub(state,state.payroll.through+1);
  state={...state,calendar:{...state.calendar,day:state.payroll.through}};
  const arrears=payrollSummary(state).arrears.reduce((a,b)=>a+b,0);
  assert.ok(arrears>0);
  for(const row of payrollForecast(state)){
    assert.equal(row.existingArrearsEUR,arrears);
    assert.ok(row.totalEUR>=arrears);
    assert.equal(row.shortfallEUR,row.totalEUR);
    assert.equal(row.cashAfterEUR,-row.totalEUR);
  }
});

test("legacy career with no wage obligations projects unchanged cash",()=>{
  const state=createCampaign("handlova","legacy-forecast","2026-12-10T00:00:00.000Z");
  for(const row of payrollForecast(state)){
    assert.equal(row.totalEUR,0);
    assert.equal(row.cashAfterEUR,state.budgetEur);
  }
});
