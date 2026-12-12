import assert from "node:assert/strict";
import { load } from "./audit-league-season.mjs";
import { orderPlayers, playCurrent } from "./audit-season-rollover.mjs";
import { readCareer } from "./storage-production-ui.mjs";

const { rollSeason } = load("../src/lib/competition/season-rollover.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { careerCatalog, GENERATION } = load("../src/lib/players/generation.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { signingAssessment } = load("../src/lib/players/economy.ts");

export async function checkRolloverStorage(page, name, complete) {
  // A separate closed second season supplies a reference for two real repository transitions.
  const {watch,orderReport,hireScout}=load("../src/lib/scouting.ts");
  const {scouts}=load("../src/data/scouts.ts");
  const {purchaseUpgrade}=load("../src/lib/club-development.ts");
  const summerState=purchaseUpgrade(rollSeason(complete),"academy",0);
  const target=careerCatalog(summerState).find(p=>p.generated);
  const start=summerState.calendar.day;
  const signed=hireScout(summerState,scouts[0].id,start);
  const camp=advanceGameTime(orderReport(watch(signed,target.id,"Test",3),target.id,scouts[0].id,1,start),"event");
  assert.ok(camp.scouting.tasks[0].report);
  const prospect = careerCatalog(camp).find(player=>player.generated&&signingAssessment(camp,player).allowed);
  assert.ok(prospect);
  const {academyRoster}=load("../src/lib/youth-academy.ts");
  const {graduatePlayer,graduationQuote}=load("../src/lib/academy-graduation.ts");
  const second = playCurrent(orderPlayers(signPlayer(camp,prospect)), {manage(game) {
    if(game.contracts.some(row=>row.academyOrigin)) return game;
    const candidate=academyRoster(game).find(row=>graduationQuote(game,row.profile.id,game.calendar.day)?.allowed);
    return candidate?graduatePlayer(game,candidate.profile.id,game.calendar.day):game;
  }});
  assert.ok(second.contracts.some(row=>row.academyOrigin),"ready graduate in completed season");
  const outcome = await page.evaluate(async ({ name, complete, second, prospectId }) => {
    const { IndexedDBCareerRepository, CareerManager, ProductionCareerStorage, rollSeason, decodeTransfer } = globalThis.sblStorageTest;
    const repo = new IndexedDBCareerRepository(name);
    const rival = new IndexedDBCareerRepository(name);
    const clean = new IndexedDBCareerRepository(name + "-portable");
    const manager = new CareerManager(repo);
    const memory = new Map();
    const storage = new ProductionCareerStorage(repo,{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)});
    function ok(value, label) { if (!value) throw new Error(label); }
    const equal = (actual, expected, label) => ok(JSON.stringify(actual) === JSON.stringify(expected),label);
    async function rejects(work, code) {
      try { await work; } catch (error) { ok(error.code === code,`expected ${code}, got ${error.code}`); return; }
      throw new Error(`expected ${code}`);
    }
    const key = complete.careerId;
    try {
      await repo.createCareer(complete);
      await storage.select(complete);
      const put = IDBObjectStore.prototype.put;
      for (const fault of ["quota","aborted"]) {
        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === "activeState" && fault === "quota") throw new DOMException("rollover quota","QuotaExceededError");
          const request = put.apply(this,args);
          if (this.name === "activeState" && fault === "aborted") {
            request.addEventListener("success",()=>this.transaction.abort(),{once:true});
          }
          return request;
        };
        try { await rejects(storage.rollover(complete),fault); } finally { IDBObjectStore.prototype.put=put; }
        equal(await repo.loadCareer(key),complete,"failed transition retained active state");
        equal(await repo.listSeasons(key),[],"no orphan visible archive");
        equal(await manager.backups(key),[],"no partial checkpoint");
      }
      await rejects(repo.rolloverSeason(key,complete.revision-1),"conflict");
      const sealed = await repo.archiveSeason(key,complete.revision);
      const reached = await repo.loadCareer(key);
      const races = await Promise.allSettled([storage.rollover(reached),rival.rolloverSeason(key,reached.revision)]);
      ok(races.some(row=>row.status==="fulfilled") && races.every(row=>row.status==="fulfilled" || row.reason.code==="conflict"),"two writers");
      const summer = (await storage.load()).career;
      equal(await repo.rolloverSeason(key,reached.revision),summer,"idempotent retry");
      equal((await repo.listSeasons(key)).map(row=>row.digest),[sealed.digest],"manual archive reused");
      const firstReplay = await repo.loadHistoricalMatch(key,complete.season,complete.simulation.results[0].fixtureId);
      equal(firstReplay.result,complete.simulation.results[0],"frozen playback");
      const previousSnapshot = await repo.exportCareer(key);
      const adjustment = { ...second, revision:summer.revision+1,
        seasonAccounting:{...second.seasonAccounting,sourceRevision:reached.revision},
        world:{...second.world,clubs:second.world.clubs.map(team=>({...team,
          seasonAccounting:{...team.seasonAccounting,sourceRevision:reached.revision}}))} };
      // The completed fixture was simulated above with the same opening state.
      const saves=await Promise.allSettled([repo.saveCareer(adjustment,summer.revision),rival.saveCareer(adjustment,summer.revision)]);
      ok(saves.filter(row=>row.status==="fulfilled").length===1 && saves.some(row=>row.status==="rejected" && row.reason.code==="conflict"),"scouting revision conflict");
      equal((await repo.loadCareer(key)).scouting,adjustment.scouting,"one paid report committed");
      await rejects(repo.rolloverSeason(key,reached.revision),"conflict");
      const third = (await storage.rollover(adjustment)).career;
      equal(third,rollSeason(adjustment),"next rollover matches pure domain result");
      const exported = await repo.exportCareer(key);
      const document = await decodeTransfer(exported);
      equal(document.archives.length,2,"portable file has both seasons");
      await clean.importCareer(exported);
      equal(await clean.loadCareer(key),third,"portable live state");
      equal(await clean.loadSeason(key,complete.season),complete,"portable oldest archive");
      equal(await clean.loadSeason(key,second.season),adjustment,"portable latest archive");
      const copy = await manager.duplicate(third,"Kópia ročníkov");
      ok((await repo.listSeasons(copy.careerId)).length===2,"copy kept both archive refs");
      equal((await repo.loadCareer(copy.careerId)).scouting,adjustment.scouting,"scouting survives copy and rollover");
      const copied = await repo.loadSeason(copy.careerId,complete.season);
      ok(JSON.parse(copied.contracts[0].instance.id)[0]===copy.careerId,"copy rebound archived instance");
      const copyNext = await repo.loadSeason(copy.careerId,second.season);
      const youth = copyNext.academy.intakes[0].players[0];
      ok(JSON.parse(youth.instance.id)[0]===copy.careerId,"youth rebound in copied archive");
      equal(youth.instance.development,adjustment.academy.intakes[0].players[0].instance.development,"copied youth development");
      const graduate = copyNext.contracts.find(row=>row.academyOrigin);
      const frozen = copyNext.academy.intakes.flatMap(intake=>intake.players).find(row=>row.graduated);
      ok(graduate.instance.id===frozen.instance.id && JSON.parse(graduate.instance.id)[0]===copy.careerId,"professional and academy archive share copied identity");
      const oldProspect = [...copyNext.contracts,...(copyNext.departed??[]).map(row=>row.contract)].find(row=>row.playerId===prospectId);
      ok(copyNext.generation.seed===adjustment.generation.seed && JSON.parse(oldProspect.instance.id)[0]===copy.careerId,"generation namespace and signed prospect survive copy");
      const checkpoint = (await manager.backups(key)).find(row=>row.revision===adjustment.revision);
      const restored = await manager.restore(third,checkpoint.backupId);
      equal(restored.seasonId,adjustment.season,"restore reinstates previous active season");
      equal(await repo.loadCareer(key),{...adjustment,revision:restored.revision},"restored exact closure");
      equal((await repo.listSeasons(key)).length,1,"restored earlier archive set");
      ok(JSON.parse(previousSnapshot).version===2,"summer portable document version");
      return { attached: document.archives.length, liveSeason: third.season, size: new Blob([exported]).size };
    } finally { await Promise.all([repo.close(),rival.close(),clean.close()]); }
  },{ name, complete, second, prospectId:prospect.id });
  console.log(JSON.stringify({ rollover:outcome }));
}

export async function checkRolloverUI(browser, base, complete) {
  for (const width of [1440,320,375,430]) {
    const context=await browser.newContext({viewport:{width,height:900}});
    try {
      const page=await context.newPage();
      await page.goto(base);
      await page.evaluate(value=>localStorage.setItem("sbl-manager:campaign:v2",JSON.stringify(value)),complete);
      await page.goto(base+"/hra/sezona");
      await page.getByRole("checkbox",{name:/Zatvoril som všetky ostatné karty/}).check();
      await page.getByRole("button",{name:"Migrovať kariéru"}).click();
      await page.getByRole("heading",{name:"Ukončenie sezóny"}).waitFor();
      await page.getByRole("button",{name:"Pokračovať do ďalšej sezóny"}).click();
      await page.getByRole("button",{name:"Potvrdiť prechod"}).click();
      await page.getByRole("heading",{name:"Letná prestávka"}).waitFor();
      assert.equal((await readCareer(page)).payload.seasonAccounting.openingCashEUR,complete.budgetEur);
      await page.reload();
      await page.getByRole("heading",{name:"Letná prestávka"}).waitFor();
      await page.goto(base+"/hra/akademia");
      await page.getByRole("heading",{name:"Mládežnícka akadémia"}).waitFor();
      await page.getByRole("button",{name:/ZOBRAZIŤ VYLEPŠENIE/}).click();
      await page.getByRole("button",{name:"POTVRDIŤ VYLEPŠENIE"}).click();
      await page.getByText(/stupeň 1 je zakúpený/).waitFor();
      await page.goto(base+"/hra/sezona");
      await page.getByRole("button",{name:"Do začiatku prípravy"}).click();
      await page.getByRole("heading",{name:"Aktuálna sezóna"}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.goto(base+"/hra/akademia");
      await page.getByText("1 / 5 · 4 / 4 talentov").waitFor();
      await page.getByLabel("Tréningový plán").first().selectOption("shooting");
      await page.getByText("Uložené.",{exact:true}).waitFor();
      assert.equal((await readCareer(page)).payload.academy.intakes[0].players[0].instance.development.training.assignment.plan,"shooting");
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.goto(base+"/hra/historia");
      await page.getByRole("button",{name:"Otvoriť sezónu 2026/27"}).click();
      await page.getByRole("heading",{name:"Konečná ligová tabuľka"}).waitFor();
      await page.getByRole("combobox",{name:"Zápas",exact:true}).selectOption({index:1});
      await page.getByRole("region",{name:"Historický zápas"}).waitFor();
      await page.getByRole("heading",{name:"Ukončené hráčske kariéry"}).waitFor();
      const active = (await readCareer(page)).payload;
      const player = active.contracts.find(row=>row.instance?.lifecycle) ?? active.departed.find(row=>row.contract.instance?.lifecycle)?.contract;
      assert.ok(player);
      await page.goto(base+`/hra/hraci/${player.playerId}`);
      await page.getByRole("heading",{name:"Životný cyklus hráča"}).first().waitFor();
      await page.getByRole("button",{name:"Načítať kariérne štatistiky"}).first().click();
      await page.getByText("Kariéra v klube",{exact:true}).first().waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.goto(base+"/hra/supiska");
      await page.getByLabel("Pôvod hráča").selectOption("new");
      await page.getByText("FIKTÍVNY HRÁČ · VSTUP 2027",{exact:true}).first().waitFor();
      const generated = page.locator('[data-market-player^="gen1-"]');
      assert.equal(await generated.count(),GENERATION.count);
      await page.getByLabel("Vek do").fill("16");
      await page.getByText(/Pre tieto filtre nie je dostupný/).waitFor();
      await page.getByLabel("Vek do").clear();
      await generated.first().getByRole("link").first().click();
      await page.getByText(/Modelový dátum narodenia/).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.getByRole("button",{name:"Pridať medzi sledovaných"}).click();
      await page.getByText("Uložené.",{exact:true}).first().waitFor();
      await page.goto(base+"/hra/skauting");
      await page.getByRole("heading",{name:"Skauting",exact:true}).waitFor();
      await page.getByText(/Dostupní skauti/).click();
      await page.getByRole("button",{name:/Podpísať ·/}).first().click();
      await page.getByText("Voľný na pozorovanie").waitFor();
      await page.getByLabel("Poznámka").fill("Test");
      await page.getByRole("button",{name:"Uložiť",exact:true}).click();
      await page.waitForFunction(()=>document.querySelectorAll("textarea").length===1);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.locator('form a[href*="/hra/hraci/gen1-"]').first().click();
      await page.getByRole("button",{name:/Objednať report/}).click();
      await page.getByText(/Report bude hotový/).waitFor();
      assert.equal((await readCareer(page)).payload.scouting.shortlist[0].note,"Test");
      console.log(`PASS academy, scouting, rollover, generation and lifecycle UI ${width}px`);
    } finally { await context.close(); }
  }
}

export async function checkRetirementStorage(page, name, document) {
  const result = await page.evaluate(async ({ name, document }) => {
    const { IndexedDBCareerRepository, CareerManager, decodeTransfer } = globalThis.sblStorageTest;
    const repo = new IndexedDBCareerRepository(name);
    const clean = new IndexedDBCareerRepository(name+"-clean");
    const manager = new CareerManager(repo);
    const retired = career => [career, ...career.world.clubs].flatMap(team => (team.departed ?? []).filter(row => row.reason === "retired"));
    function equal(actual, expected, message) {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(message);
    }
    try {
      const expected = await decodeTransfer(document);
      const old = retired(expected.career);
      if (!old.length) throw new Error("Missing retirements in completed careers");
      await repo.importCareer(document);
      const imported = await repo.loadCareer(expected.career.careerId);
      equal(imported,expected.career,"initial import changed the completed career");
      const exported = await repo.exportCareer(imported.careerId);
      await clean.importCareer(exported);
      const transported = await clean.loadCareer(imported.careerId);
      equal(transported,imported,"lost lifecycle state during export/import");
      equal((await clean.listSeasons(transported.careerId)).length,4,"missing four archive manifests");
      const copy = await manager.duplicate(imported,"Vývoj hráčov");
      const duplicated = await repo.loadCareer(copy.careerId);
      equal(retired(duplicated).map(row=>row.contract.instance.lifecycle),old.map(row=>row.contract.instance.lifecycle),"copy lost retired reviews");
      if (retired(duplicated).some(row=>JSON.parse(row.contract.instance.id)[0]!==copy.careerId)) throw new Error("copy did not rebind retired ID");
      const backup = await manager.backup(imported);
      const restored = await manager.restore(imported,backup.backupId);
      equal(await repo.loadCareer(imported.careerId),{...imported,revision:restored.revision},"backup lost retirement records");
      return { bytes:new Blob([exported]).size, archives:4, retired:old.length };
    } finally { await Promise.all([repo.close(),clean.close()]); }
  },{ name, document });
  console.log(JSON.stringify({retirement:result}));
}
