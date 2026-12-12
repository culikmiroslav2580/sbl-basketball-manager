/** Run against genuine completed-career exports using the production IndexedDB repository. */
export async function measureLongTermStorage({ url, name, year, repeats }) {
  const { IndexedDBCareerRepository, ProductionCareerStorage, decodeTransfer, setTicketPrice, makeSeasonArchive } = globalThis.sblStorageTest;
  const document = await (await fetch(url)).text();
  const source = await decodeTransfer(document);
  const target = new IndexedDBCareerRepository(name);
  const memory = new Map();
  const production = new ProductionCareerStorage(target,{ getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value) });
  const samples = { save:[], oldest:[], export:[], import:[] };
  const measure = async (label, action, record=true) => {
    const start=performance.now();
    const result=await action();
    if (record) samples[label].push(performance.now()-start);
    return result;
  };
  const compact = rows => {
    const sorted=rows.slice().sort((a,b)=>a-b);
    const at=p=>Math.round(sorted[Math.ceil(sorted.length*p)-1]*10)/10;
    return {median:at(.5),p95:at(.95),max:at(1),n:rows.length};
  };
  const length = value => new Blob([value]).size;
  const ensure = (value,label) => { if (!value) throw new Error(label); };
  const id=source.career.careerId;
  async function remove(db, name) {
    await db.close();
    await new Promise((resolve,reject)=>{
      const request=indexedDB.deleteDatabase(name);
      request.onsuccess=resolve;
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error("Benchmark database is still open"));
    });
  }
  try {
    await target.importCareer(document);
    const terminal=await makeSeasonArchive(source.career);
    // Seal the final played year as well, so the 1-season measurement has a real archive.
    await target.archiveSeason(id,source.career.revision);
    await production.select(await target.loadCareer(id));
    const list=await target.listSeasons(id);
    ensure(list.length===year,"completed season archive count");
    const oldest=list.at(-1).identity.seasonId;
    const directory=await target.loadSeasonOverview(id,oldest);
    const first=directory.matches.find(row=>row.hasReplay)??directory.matches[0];
    const expected=await target.loadHistoricalMatch(id,oldest,first.id);
    ensure(!!expected,"historical fixture");
    for(let i=-2;i<repeats;i++) {
      const current=await target.loadCareer(id);
      const next = await measure("save",()=>production.mutate(current,career=>setTicketPrice(career,career.commercial.price===7?8:7)),i>=0);
      ensure(next.career.revision===current.revision+1,"active revision");
      const loaded=await measure("oldest",()=>target.loadHistoricalMatch(id,oldest,first.id),i>=0);
      ensure(JSON.stringify(loaded)===JSON.stringify(expected),"historical match survived active write");
    }
    let exportedBytes=0;
    const latest=await target.loadCareer(id);
    for(let i=0;i<3;i++) {
      const exported=await measure("export",()=>target.exportCareer(id));
      exportedBytes=length(exported);
      const isolatedName=name+"-import-"+i;
      const isolated=new IndexedDBCareerRepository(isolatedName);
      try {
        await measure("import",()=>isolated.importCareer(exported));
        ensure(JSON.stringify(await isolated.loadCareer(id))===JSON.stringify(latest),"exact active round trip");
        ensure((await isolated.listSeasons(id)).length===year,"complete portable archive list");
        ensure(JSON.stringify(await isolated.loadHistoricalMatch(id,oldest,first.id))===JSON.stringify(expected),"exact historical round trip");
      } finally { await remove(isolated,isolatedName); }
    }
    const archiveBytes=[...source.archives,terminal].reduce((sum,pack)=>sum+pack.manifest.bytes+length(pack.directory)+length(JSON.stringify(pack.manifest)),0);
    return {year,activeBytes:length(source.payload),archiveBytes,exportedBytes,estimate:(await navigator.storage.estimate()).usage,
      timings:Object.fromEntries(Object.entries(samples).map(([key,rows])=>[key,compact(rows)]))};
  } finally { await remove(target,name); }
}
