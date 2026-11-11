"use client";

import Link from "next/link";
import { useState } from "react";
import { workingRoster } from "../data/players/working-roster";
import { CareerScreen } from "./career-screen";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("sk");
const control = "mt-2 min-h-11 w-full border border-line bg-panel p-3 text-sm text-foreground";

function Review() {
  const [search, setSearch] = useState("");
  const [club, setClub] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const { summary, candidates } = workingRoster;
  const filtered = candidates.filter((candidate) => (!club || candidate.mappedClubId === club) && (!status || (status === "linked" ? candidate.linkedPlayerId !== null : candidate.linkedPlayerId === null)) && normalize(candidate.reported.fullName).includes(normalize(search)));
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages - 1);
  return <>
    <Link href="/hra/supiska" className="text-sm font-bold text-primary">← Súpiska a hráčsky trh</Link>
    <header className="mt-7"><p className="eyebrow text-accent-light">SEZÓNA 2026/27 · PRACOVNÝ IMPORT</p><h1 className="section-title mt-3">Pracovná hráčska databáza</h1><p className="mt-4 max-w-3xl text-sm leading-7 text-muted">Úplná súpiska potvrdená používateľom je dostupná na hráčskom trhu. Tento archív zachováva pôvodný CSV podklad a jeho prepojenia na šesť verejne doložených profilov.</p></header>
    <section aria-label="Stav importu" className="mt-7 grid grid-cols-2 gap-3 xl:grid-cols-4">{[["Záznamy v CSV", summary.total], ["Kluby", summary.clubs.length], ["Existujúce profily", summary.linked], ["Nové profily na trhu", summary.unlinked]].map(([label, value]) => <div key={label} className="border border-line bg-panel p-5"><p className="text-xs text-muted">{label}</p><p className="mt-3 text-3xl font-extrabold text-primary">{value}</p></div>)}</section>
    <aside className="mt-6 border border-line bg-panel p-5 text-xs leading-6 text-muted"><p className="font-bold text-primary">Pôvod a obmedzenia</p><p className="mt-2 break-words">Súbor: {workingRoster.sourceFile}. Uvedený pôvod: {candidates[0]?.reported.source}.</p><p>Pracovný PDF podklad nebol dodaný. CSV neobsahuje verejné odkazy ani hráčske štatistiky; všetky riadky majú stats_verified=false. Dátumy narodenia, výška, pozícia a legionárska spôsobilosť zostávajú neoverené.</p><p>Prepojenie podľa mena a klubu iba otvára existujúci profil; nepotvrdzuje ostatné tvrdenia CSV. Národnosť zobrazujeme presne podľa podkladu. Kapitánske označenia ({summary.captainsListed} uvedených v podklade, {summary.captainsGameAssigned} náhodne pridelených pre hru) sú zachované; trh uplatňuje kapitánske príplatky 30 % na mzdu a 15 % na hodnotu.</p></aside>
    <section className="mt-6 border border-line bg-panel p-5" aria-label="Filtre pracovného zoznamu"><div className="grid gap-4 md:grid-cols-3"><label className="text-xs font-bold text-primary">Hľadať meno<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} className={control} /></label><label className="text-xs font-bold text-primary">Klub podľa podkladu<select value={club} onChange={(event) => { setClub(event.target.value); setPage(0); }} className={control}><option value="">Všetky kluby</option>{summary.clubs.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.count})</option>)}</select></label><label className="text-xs font-bold text-primary">Prepojenie profilu<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }} className={control}><option value="">Všetky záznamy</option><option value="linked">Existujúci profil</option><option value="unlinked">Bez profilu</option></select></label></div></section>
    <p role="status" className="my-5 text-xs text-muted">Nájdených záznamov: {filtered.length} · Strana {currentPage + 1} / {pages}</p>
    <div className="grid gap-3 xl:grid-cols-2">{filtered.slice(currentPage * 20, currentPage * 20 + 20).map((candidate) => <article key={candidate.sourceId} className="min-w-0 border border-line bg-panel p-5"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-lg font-extrabold text-primary">{candidate.reported.fullName}</h2><span className="text-[10px] font-bold text-muted">Štatistiky neoverené</span></div><p className="mt-2 text-sm text-muted">{candidate.reported.clubName}</p><p className="mt-3 text-xs leading-6 text-muted">Národnosť podľa CSV: {candidate.reported.nationality || "Neuvedená"}<br />ID podkladu: {candidate.sourceId}<br />Kapitánske označenie: {candidate.captainMetadata.origin === "game_assigned_random" ? "Náhodne pridelené pre hru" : candidate.captainMetadata.selected ? "Uvedené v pracovnom podklade" : "Bez označenia"}</p>{candidate.linkedPlayerId ? <Link href={`/hra/hraci/${candidate.linkedPlayerId}`} className="mt-4 inline-flex min-h-11 items-center text-xs font-bold text-primary underline underline-offset-4">Existujúci profil →</Link> : <Link href={`/hra/hraci/${candidate.sourceId}`} className="mt-4 inline-flex min-h-11 items-center text-xs font-bold text-primary underline">Profil na trhu →</Link>}</article>)}</div>
    {!filtered.length && <p className="border border-line bg-panel p-6 text-sm text-muted">Žiadne záznamy nezodpovedajú filtrom.</p>}
    <nav aria-label="Stránkovanie pracovného zoznamu" className="mt-6 flex flex-wrap gap-3"><button className="button-primary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>← Predchádzajúca</button><button className="button-primary" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)}>Ďalšia →</button></nav>
  </>;
}
export function WorkingRosterReview() { return <CareerScreen>{() => <Review />}</CareerScreen>; }
