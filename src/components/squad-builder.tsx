"use client";

import { hasRetired } from "../lib/players/lifecycle";
import { playerRoles } from "../lib/players/wellbeing";
import { unavailable } from "../lib/players/wellbeing-state";
import { PlayerWellbeing } from "./player-wellbeing";
import Link from "next/link";
import { useMemo, useState } from "react";
import { visiblePlayer } from "../lib/scouting";
import { exclusiveAvailable, draftMarket, ownershipIndex } from "../lib/players/market-ownership";
import { marketCatalog } from "../lib/players/market-rounds";
import { careerCatalog, resolveContractPlayer, resolveCatalogPlayer } from "../lib/players/generation";
import { clubs, formatBudget } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import { dispatchCareerCommand } from "../lib/career";
import { CURRENT_ECONOMY_RULES } from "../data/economy-calibration";
import { financialSummary, signingAssessment } from "../lib/players/economy";
import { availableMatchday, gameForeignStatus, validateMatchday } from "../lib/players/roster";
import { EMPTY_FILTERS, searchPlayers, type PlayerFilters } from "../lib/players/search";
import { ATTRIBUTE_KEYS, POSITIONS } from "../lib/players/types";
import { attributeLabels, nationalityLabel } from "../lib/players/labels";
import { energySnapshot } from "../lib/simulation/energy";
import { CareerScreen } from "./career-screen";
import { PlayerMarketCard } from "./player-market-card";
import { PlayerJersey } from "./player-jersey";
import { RosterIntelligence } from "./roster-intelligence";
import { PlayerComparison } from "./player-comparison";
import type { Position } from "../lib/players/types";
import { RecruitmentPlan } from "./recruitment-plan";

const control = "mt-2 min-h-11 w-full rounded-sm border border-line bg-panel px-3 py-2 text-sm text-foreground";

function FinanceSummary({ career }: { career: CampaignCareer }) {
  const finance = financialSummary(career);
  return (
    <section className="mt-7 grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Finančný prehľad súpisky">
      {[["Hotovosť", finance.cashEUR], ["Mesačné mzdy / strop", `${formatBudget(finance.monthlyPayrollEUR)} / ${formatBudget(finance.monthlyWageCapacityEUR)}`], ["Zmluvné mzdy rezervované", finance.committedWagesEUR], ["Voľné po všetkých rezervách", finance.uncommittedCashEUR]].map(([label, value]) => (
        <div key={label} className="border border-line bg-panel p-4 sm:p-5"><p className="text-[11px] text-muted">{label}</p><p className="mt-3 text-base font-extrabold tracking-tight text-primary xl:text-xl">{typeof value === "number" ? formatBudget(value) : value}</p></div>
      ))}
    </section>
  );
}

function Matchday({ career, onNotice }: { career: CampaignCareer; onNotice: (message: string) => void }) {
  const [ids, setIds] = useState(career.confirmedMatchday);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const result = validateMatchday(ids, career.contracts, careerCatalog(career));
  async function save() {
    setPending(true); setError("");
    try {
      await dispatchCareerCommand(career, {type:"submitLineup", playerIds:ids});
      onNotice("Zápasová nominácia bola uložená. Taktika používa túto nomináciu; po jej zmene skontroluj základnú päťku a minúty. Prípravné zápasy sú dostupné v sekcii Zápasy.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Nomináciu sa nepodarilo uložiť."); }
    finally { setPending(false); }
  }
  return (
    <section className="border border-line bg-panel p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-extrabold text-primary">Zápasová nominácia</h2><Link href="/hra/taktika" className="mt-2 inline-flex min-h-11 items-center text-xs font-bold text-primary underline">Nastaviť taktiku a rotácie →</Link><p className="mt-2 text-xs leading-6 text-muted">Vyber 5 až 12 vlastných hráčov. {draftMarket(career)?"Limit šiestich legionárov platí pre celý káder.":"Vlastniť môžeš aj viac legionárov; limit platí iba pre nomináciu."}</p></div><p className={`text-sm font-bold ${result.slots.valid ? "text-primary" : "text-accent-light"}`} aria-live="polite">Legionárske miesta: {result.slots.used} / 6</p></div>
      <p className="mt-4 bg-surface p-4 text-xs leading-6 text-muted">Domáci hráči: {result.slots.domestic}. Legionári: {result.slots.foreign}. Nezaradení: {result.slots.unknown}. Slovenskí hráči z potvrdenej súpisky nečerpajú legionárske miesto. Nezaradení hráči dočasne rezervujú miesto.</p>
      <button type="button" className="button-secondary mt-4" onClick={() => { setIds(availableMatchday(career.contracts, careerCatalog(career))); setError(""); }}>VYBRAŤ DOSTUPNÝCH HRÁČOV</button>
      <fieldset className="mt-5"><legend className="sr-only">Hráči pre zápasovú nomináciu</legend><div className="divide-y divide-line">{career.contracts.map((contract) => {
        const player = resolveContractPlayer(contract);
        const eligibility = gameForeignStatus(player);
        return <label key={contract.playerId} className="flex cursor-pointer items-center gap-4 py-4 text-sm"><input type="checkbox" checked={ids.includes(contract.playerId)} onChange={(event) => { setIds(event.target.checked ? [...ids, contract.playerId] : ids.filter((id) => id !== contract.playerId)); setError(""); }} disabled={unavailable(contract) && !ids.includes(contract.playerId)} className="size-5 shrink-0 accent-primary" /><span className="font-bold text-primary">{contract.fullName}{unavailable(contract) && <span className="block text-xs text-accent-light">Nedostupný</span>}</span><span className="ml-auto text-right text-[10px] text-muted">{eligibility === "domestic" ? "Slovák · domáci hráč" : eligibility === "foreign" ? "Legionár" : "Status neoverený"}</span></label>;
      })}</div></fieldset>
      {!career.contracts.length && <p className="py-6 text-sm text-muted">Najprv podpíš hráčov na trhu.</p>}
      <div aria-live="polite" className="mt-5 text-xs leading-6 text-accent-light">{result.errors.map((message) => <p key={message}>{message}</p>)}</div>
      {error && <p role="alert" className="mt-4 text-xs text-accent-light">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-4"><button type="button" disabled={!result.valid || pending} onClick={save} className="button-primary">{pending ? "UKLADÁM…" : "POTVRDIŤ NOMINÁCIU"}</button><span className="text-xs text-muted">Vybraní hráči: {ids.length} / 12 · Uložených: {career.confirmedMatchday.length}</span></div>
    </section>
  );
}

type SquadView = "market" | "owned" | "matchday" | "recruitment" | "depth" | "compare";

function Builder({ career, clubName, initialView }: { career: CampaignCareer; clubName: string; initialView: SquadView }) {
  const energy = energySnapshot(career);
  const [view, setView] = useState<SquadView>(initialView);
  const [filters, setFilters] = useState<PlayerFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [affordable, setAffordable] = useState(false);
  const [eligibility, setEligibility] = useState<"" | "domestic" | "foreign" | "unknown">("");
  const [healthy, setHealthy] = useState(false);
  const [notice, setNotice] = useState("");
  const [compareIds,setCompareIds] = useState<string[]>([]);
  const roles = playerRoles(career.contracts);
  const injured = career.contracts.filter(unavailable).length;
  const ownedIds = career.contracts.map((c) => c.playerId);
  const catalog = careerCatalog(career);
  const market = exclusiveAvailable(career,catalog).filter(player=>!hasRetired(career,player.id));
  const players = useMemo(() => {
    const state = { ...career, economyRules: career.economyRules ?? CURRENT_ECONOMY_RULES };
    const pool = marketCatalog(career, exclusiveAvailable(career,careerCatalog(career))).filter(player => !hasRetired(career,player.id)
      && (!eligibility || gameForeignStatus(player) === eligibility)
      && (!healthy || player.injuryStatus !== "injured")
      && (!affordable || signingAssessment(state, player).allowed));
    return searchPlayers(pool.map(p=>visiblePlayer(career,p)), career.contracts.map(c=>c.playerId), filters, career);
  }, [career, filters, affordable, eligibility, healthy]);
  function field(key: keyof PlayerFilters, value: string) { setPage(0); setFilters((previous) => ({ ...previous, [key]: value })); }

  const comparePool=marketCatalog(career,exclusiveAvailable(career,catalog)).filter(p=>!ownedIds.includes(p.id)&&!hasRetired(career,p.id));
  const comparison=compareIds.flatMap(id=>comparePool.find(p=>p.id===id)??[]);
  const selectedIds=comparison.map(p=>p.id);
  function toggleCompare(id:string) { setCompareIds(previous=>{ const active=previous.filter(x=>comparePool.some(p=>p.id===x)); return active.includes(id)?active.filter(x=>x!==id):active.length<3?[...active,id]:active; }); }
  function focusMarket(position:Position) { setFilters({...EMPTY_FILTERS,position});setAffordable(true);setHealthy(true);setEligibility("");setPage(0);setView("market"); }
  const pages = Math.max(1, Math.ceil(players.length / 20));
  const currentPage = Math.min(page, pages - 1);
  return (
    <>
      <header><p className="eyebrow text-accent-light">BUDOVANIE TÍMU · {career.season}</p><h1 className="section-title mt-3">Súpiska a hráčsky trh</h1><p className="mt-4 text-sm leading-7 text-muted">{clubName} · {career.contracts.length} vlastných hráčov. {draftMarket(career)?"Každý hráč patrí najviac jednému klubu v tejto kariére.":"Táto kampaň používa pôvodné pravidlá náboru."}</p></header>
      <Link href="/hra/databaza" className="mt-4 inline-flex min-h-11 items-center text-xs font-bold text-primary underline underline-offset-4">Pracovný zoznam hráčov (146) →</Link>
      <FinanceSummary career={career} />
      {career.world?.openingDraft && <details className="mt-4 border border-line bg-panel p-4">
        <summary className="cursor-pointer text-sm font-bold text-primary">Úvodný draft · 10 kôl · 110 hráčov</summary>
        <p className="mt-3 text-xs leading-6 text-muted">Tvoj klub vyberal v rovnakom hadovitom poradí ako súperi. Rozpočet všetkých klubov pred draftom bol 750 000 €; podpísané zmluvy sa odpočítali podľa rovnakých pravidiel.</p>
        <ol className="mt-3 grid gap-2 text-sm sm:grid-cols-2">{career.world.openingDraft.picks.map((pick,index)=>pick.clubId===career.clubId?<li key={pick.playerId} className="flex items-center justify-between gap-2 border-b border-line py-2"><span>{resolveCatalogPlayer(pick.playerId)?.fullName??pick.playerId}</span><span className="shrink-0 text-xs text-muted">Kolo {Math.floor(index/11)+1} · #{index+1}</span></li>:null)}</ol>
        <p className="mt-3 text-xs text-muted">Aktuálne: {ownershipIndex([career,...career.world.clubs]).owners.size} hráčov pod zmluvou v lige · {market.length} voľných na trhu.</p>
      </details>}
      <p className="mt-4 text-[11px] leading-6 text-muted">Ceny a mzdy sú herné hodnoty. Prevádzková rezerva je 120 000 €. Mzdy sa rezervujú na celú zmluvu a vyplácajú podľa virtuálneho kalendára.</p>
      <nav aria-label="Sekcie súpisky" className="mt-7 flex flex-wrap gap-2 border-b border-line pb-4">
        {([{ id: "market", label: `Hráčsky trh (${market.filter(player=>!ownedIds.includes(player.id)).length})` }, { id: "recruitment", label: "Náborový plán" }, { id: "depth", label: "Analýza tímu" }, { id: "compare", label: `Porovnanie (${selectedIds.length}/3)` }, { id: "owned", label: `Moja súpiska (${career.contracts.length})` }, { id: "matchday", label: "Zápasová nominácia" }] as const).map((tab) => <button type="button" key={tab.id} aria-pressed={view === tab.id} onClick={() => { setView(tab.id); setNotice(""); }} className={`min-h-11 rounded-sm px-4 py-3 text-xs font-bold ${view === tab.id ? "bg-brand text-white" : "border border-line bg-panel text-primary hover:bg-surface"}`}>{tab.label}</button>)}
      </nav>
      {notice && <p role="status" className="mt-5 border border-success/20 bg-success/5 p-4 text-sm text-success">{notice}</p>}
      {view!=="compare"&&comparison.length>0&&<div className="comparison-tray" role="region" aria-label="Výber na porovnanie"><div><strong>Porovnanie · {comparison.length}/3</strong><p>{comparison.map(p=>p.fullName).join(" · ")}</p></div><button type="button" className="button-primary" onClick={()=>{setView("compare");window.scrollTo({top:0});}}>Otvoriť porovnanie</button></div>}
      <div className="mt-6">
        {view === "compare" && (comparison.length ? <PlayerComparison career={career} players={comparison} onRemove={toggleCompare} onClear={()=>setCompareIds([])} onSigned={name=>setNotice(`${name} bol pridaný na tvoju súpisku.`)} />:<section className="game-panel p-5"><h2 className="text-xl font-bold text-white">Výber je prázdny</h2><p className="mt-2 text-sm text-muted">Na trhu alebo v analýze tímu označ až troch hráčov, ktorých chceš porovnať.</p><button type="button" className="button-primary mt-4" onClick={()=>setView("market")}>Otvoriť hráčsky trh</button></section>)}
        {view === "depth" && <RosterIntelligence career={career} onMarket={focusMarket} onCompare={toggleCompare} selected={selectedIds}/>}
        {view === "recruitment" && <RecruitmentPlan career={career} onSigned={name => setNotice(`${name} bol pridaný na tvoju súpisku.`)} />}
        {view === "market" && <>
          <p className="border-l-2 border-primary pl-4 text-xs leading-6 text-muted">Trh obsahuje pôvodných hráčov a {catalog.filter(player=>player.generated).length} fiktívnych talentov z tejto kariéry.</p>
          <form onSubmit={(event) => event.preventDefault()} className="mt-6 grid grid-cols-2 gap-4 border border-line bg-panel p-5 xl:grid-cols-4" aria-label="Filtre hráčskeho trhu">
            <label className="col-span-2 text-xs font-bold text-primary">Meno hráča<input value={filters.search} onChange={(e) => field("search", e.target.value)} type="search" className={control} placeholder="Hľadať hráča…" /></label>
            <label className="text-xs font-bold text-primary">Pôvod hráča<select value={filters.origin ?? ""} onChange={(e) => field("origin", e.target.value)} className={control}><option value="">Všetci</option><option value="original">Pôvodný katalóg</option><option value="generated">Fiktívni hráči</option><option value="new">Nové talenty tejto sezóny</option></select></label>
            {([{key:"minAge",label:"Vek od"},{key:"maxAge",label:"Vek do"}] as const).map(({key,label})=><label key={key} className="text-xs font-bold text-primary">{label}<input type="number" min="17" max="99" value={filters[key]} onChange={(e)=>field(key,e.target.value)} className={control} /></label>)}
            <label className="text-xs font-bold text-primary">Pozícia<select aria-label="Pozícia" value={filters.position} onChange={(e) => field("position", e.target.value)} className={control}><option value="">Všetky pozície</option>{POSITIONS.map((p) => <option key={p}>{p}</option>)}</select></label>
            <label className="text-xs font-bold text-primary">Štátna príslušnosť<select aria-label="Štátna príslušnosť" value={filters.nationality} onChange={(e) => field("nationality", e.target.value)} className={control}><option value="">Všetky</option>{Array.from(new Set(catalog.flatMap((p) => p.nationality ? [p.nationality] : []))).map((n) => <option key={n} value={n}>{nationalityLabel(n)}</option>)}<option value="unknown">Neoverená</option></select></label>
            {[{ key: "minPotential" as const, label: "Potenciál od (horný odhad)", max: 99 }, { key: "minOverall" as const, label: "OVR od", max: 99 }, { key: "maxValue" as const, label: "Hodnota do (€)", max: 10000000 }, { key: "maxWage" as const, label: "Mzda do (€ / mes.)", max: 1000000 }].map(({ key, label, max }) => <label key={key} className="text-xs font-bold text-primary">{label}<input type="number" min="0" max={max} value={filters[key]} onChange={(e) => field(key, e.target.value)} className={control} placeholder="Bez obmedzenia" /></label>)}
            <label className="text-xs font-bold text-primary">Klub<select aria-label="Klub" value={filters.club} onChange={(e) => field("club", e.target.value)} className={control}><option value="">Všetky kluby</option>{clubs.map(club => <option value={club.id} key={club.id}>{club.name}</option>)}</select></label>
            <label className="text-xs font-bold text-primary">Herná spôsobilosť<select value={eligibility} onChange={(e) => { setEligibility(e.target.value as typeof eligibility); setPage(0); }} className={control}><option value="">Všetky</option><option value="domestic">Domáci</option><option value="foreign">Legionári</option><option value="unknown">Neoverená</option></select></label>
            <label className="flex items-center gap-2 text-xs font-bold text-primary"><input type="checkbox" className="size-5 accent-primary" checked={affordable} onChange={e => { setAffordable(e.target.checked); setPage(0); }} />Len finančne dostupní na podpis</label>
            <label className="flex items-center gap-2 text-xs font-bold text-primary"><input type="checkbox" className="size-5 accent-primary" checked={healthy} onChange={e => { setHealthy(e.target.checked); setPage(0); }} />Bez herného zranenia</label>
            <button type="button" onClick={() => { setFilters({ ...EMPTY_FILTERS }); setAffordable(false); setEligibility(""); setHealthy(false); setPage(0); }} className="button-secondary self-end">VYMAZAŤ FILTRE</button>
            <label className="col-span-2 text-xs font-bold text-primary">Zoradenie<select aria-label="Zoradenie" value={filters.sort} onChange={(e) => field("sort", e.target.value)} className={control}><option value="overallRating:desc">OVR – od najvyššieho</option><option value="marketValueEUR:asc">Hodnota – od najnižšej</option><option value="monthlyWageEUR:asc">Mzda – od najnižšej</option><option value="marketValueEUR:desc">Hodnota – od najvyššej</option><option value="monthlyWageEUR:desc">Mzda – od najvyššej</option><option value="overallRating:asc">OVR – od najnižšieho</option><option value="weeklyWage:asc">Týždenná výplata – od najnižšej</option><option value="weeklyWage:desc">Týždenná výplata – od najvyššej</option><option value="potential:asc">Herný potenciál – od najnižšieho</option><option value="potential:desc">Herný potenciál – od najvyššieho</option><option value="club:asc">Klub – abecedne</option>{ATTRIBUTE_KEYS.filter(key => key !== "potential").map((key) => <option key={key} value={`${key}:desc`}>{attributeLabels[key]} – od najvyššieho</option>)}</select></label>
          </form>
          <p className="mt-4 text-xs text-muted" aria-live="polite">Nájdení hráči: {players.length}. Hodnotenia sú predbežné herné odhady alebo modelové výpočty z doložených štatistík.</p>
          <ul className="mt-4 grid gap-4 xl:grid-cols-2">{players.slice(currentPage * 20, currentPage * 20 + 20).map(player => <PlayerMarketCard key={player.id} player={player} career={career} onCompare={()=>toggleCompare(player.id)} compared={selectedIds.includes(player.id)} compareFull={selectedIds.length===3} onSigned={name=>setNotice(`${name} bol pridaný na tvoju súpisku.`)} />)}</ul>
          <nav aria-label="Stránkovanie trhu" className="my-5 flex flex-wrap items-center gap-3"><button className="button-secondary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Predchádzajúca</button><span className="text-xs text-muted">Strana {currentPage + 1} / {pages}</span><button className="button-secondary" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)}>Ďalšia</button></nav>
          {!players.length && <p className="border border-line bg-panel p-7 text-sm text-muted">Pre tieto filtre nie je dostupný žiadny hráč. Skús zmeniť filtre alebo otvor svoju súpisku.</p>}
        </>}
        {injured > 0 && <p className="mb-3 text-sm text-accent-light"><Link className="underline" href="/hra/zdravie">Nedostupní hráči: {injured}</Link></p>}
        {view === "owned" && <section className="border border-line bg-panel p-5 sm:p-7"><h2 className="text-xl font-extrabold text-primary">Moja súpiska</h2>{!career.contracts.length ? <div className="py-8"><p className="text-sm leading-7 text-muted">Tvoj tím je momentálne bez aktívnych kontraktov.</p><button type="button" onClick={() => setView("market")} className="button-primary mt-5">OTVORIŤ HRÁČSKY TRH</button></div> : <ul className="mt-5 divide-y divide-line">{career.contracts.map((c) => <li key={c.playerId} className="grid min-w-0 gap-4 py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_auto]"><div className="flex items-center gap-4"><PlayerJersey name={c.fullName} /><div>{resolveContractPlayer(c) ? <Link href={`/hra/hraci/${c.playerId}`} className="font-bold text-primary hover:underline">{c.fullName}</Link> : <strong className="text-primary">{c.fullName} · mimo aktuálneho katalógu</strong>}{c.academyOrigin && <p className="text-xs font-bold text-primary-light">Klubový odchovanec</p>}<p className="mt-2 text-xs text-muted">Energia {energy.players[c.playerId]} / 99 · {c.contractMonths} mesiacov</p></div></div><PlayerWellbeing compact contract={c} day={career.calendar.day} role={roles.get(c.playerId) ?? 4} /><div className="text-xs lg:text-right"><p className="font-bold text-primary">{formatBudget(c.monthlyWageEUR)} / mes.</p><p className="mt-2 text-muted">Podpis: {formatBudget(c.signingFeeEUR)}</p></div></li>)}</ul>}</section>}
        {view === "matchday" && <Matchday career={career} onNotice={setNotice} />}
      </div>
    </>
  );
}

export function SquadBuilder({ initialView = "market" }: { initialView?: SquadView } = {}) {
  return <CareerScreen active="squad">{(career, club) => <Builder key={`${career.careerId}:${initialView}`} career={career} clubName={club.name} initialView={initialView} />}</CareerScreen>;
}
