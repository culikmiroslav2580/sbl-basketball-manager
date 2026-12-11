export async function measureSeasonArchives({ complete, name, count, repeats }) {
  const { IndexedDBCareerRepository, CareerManager, ProductionCareerStorage, assignTraining, makeSnapshot,
    encodeTransfer, makeSeasonArchive, activateEconomyRules, initializeCommercial, initializeAccounting, initializeTransfers } = globalThis.sblStorageTest;
  const source = initializeTransfers(initializeCommercial(initializeAccounting(activateEconomyRules(complete))));
  const { careerId } = source;
  const packs = [];
  const original = JSON.stringify(source);
  const target = new IndexedDBCareerRepository(name);
  const manager = new CareerManager(target);
  const memory = new Map();
  const production = new ProductionCareerStorage(target,{ getItem:key=>memory.get(key) ?? null, setItem:(key,value)=>memory.set(key,value) });
  const samples = { save:[], summaries:[], oldest:[], export:[], import:[], restore:[] };
  const measure = async (label, run, recorded = true) => {
    const start = performance.now();
    const value = await run();
    if (recorded) samples[label].push(performance.now()-start);
    return value;
  };
  const ensure = (value,label) => { if (!value) throw new Error(label); };
  const compact = rows => {
    const values=[...rows].sort((a,b)=>a-b);
    const at=p=>Math.round(values[Math.ceil(values.length*p)-1]*10)/10;
    return { median:at(.5), p95:at(.95), max:at(1), n:values.length };
  };
  try {
    let oldest;
    for (let index=0; index<count; index++) {
      // Rebase identifiers only. These are isolated replay copies, never played seasons.
      const year = 2026 + index;
      const season = `${year}/${String(year+1).slice(-2)}`;
      const synthetic = JSON.parse(original.replaceAll(source.season,season));
      synthetic.seasonOpening = { ordinal:index+1,startYear:year,endYear:year+1,startDay:source.calendar.matchDays[0]-2 };
      const valid = makeSnapshot(synthetic);
      if (!oldest) oldest=valid.career;
      packs.push(await makeSeasonArchive(valid.career));
    }
    const originalDocument = await encodeTransfer(makeSnapshot(source),packs);
    await target.importCareer(originalDocument);
    await production.select(source);
    ensure((await target.listSeasons(careerId)).length === count,"expected isolated season count");
    const oldestId = oldest.season;
    const fixture = oldest.simulation.results[0];
    const transaction = IDBDatabase.prototype.transaction;
    for (let index=-2; index<repeats; index++) {
      const current = await target.loadCareer(careerId);
      const transform = state=>assignTraining(state,[state.contracts[0].playerId],
        {plan:index%2===0?"shooting":"recovery",intensity:"low"});
      IDBDatabase.prototype.transaction = function (stores,...rest) {
        const list=typeof stores === "string" ? [stores] : [...stores];
        ensure(!list.some(store=>["sealedSeasons","seasonFrames","seasonDirectories"].includes(store)),"active write touched archived bodies");
        return transaction.call(this,stores,...rest);
      };
      try { await measure("save",()=>production.mutate(current,transform),index>=0); }
      finally { IDBDatabase.prototype.transaction=transaction; }
      const list=await measure("summaries",()=>target.listSeasons(careerId),index>=0);
      ensure(list.length===count && list.at(-1).identity.seasonId===oldestId,"archive order");
      const match=await measure("oldest",()=>target.loadHistoricalMatch(careerId,oldestId,fixture.fixtureId),index>=0);
      ensure(JSON.stringify(match.result)===JSON.stringify(fixture),"fixture was not copied exactly");
    }
    let exportedBytes=0;
    for (let op=0;op<3;op++) {
      const current=await target.loadCareer(careerId);
      const backup=await target.createBackup(careerId,current.revision);
      const document=await measure("export",()=>target.exportCareer(careerId));
      exportedBytes=new Blob([document]).size;
      const imported=new IndexedDBCareerRepository(name+"-portable-"+op);
      try {
        await measure("import",()=>imported.importCareer(document));
        ensure((await imported.listSeasons(careerId)).length===count,"standalone bundle archive count");
        ensure(JSON.stringify(await imported.loadCareer(careerId))===JSON.stringify(current),"standalone bundle active state");
        ensure(JSON.stringify(await imported.loadSeason(careerId,oldestId))===JSON.stringify(oldest),"standalone oldest season");
      } finally {
        await imported.close();
        await new Promise((resolve,reject)=>{
          const request=indexedDB.deleteDatabase(name+"-portable-"+op);
          request.onsuccess=resolve;
          request.onerror=()=>reject(request.error);
        });
      }
      const restored=await measure("restore",()=>manager.restore(current,backup.backupId));
      ensure(restored.revision>current.revision && (await target.listSeasons(careerId)).length===count,"backup retained archive set");
    }
    const bytes=packs.reduce((sum,p)=>sum+p.manifest.bytes+new Blob([p.directory,JSON.stringify(p.manifest)]).size,0);
    return { count, bytes, exportedBytes, activeBytes:new Blob([original]).size, synthetic:true,
      estimate:(await navigator.storage.estimate()).usage, timings:Object.fromEntries(Object.entries(samples).map(([key,rows])=>[key,compact(rows)])) };
  } finally { await target.close(); }
}
