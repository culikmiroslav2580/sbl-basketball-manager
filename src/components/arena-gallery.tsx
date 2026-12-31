"use client";
import { useState } from "react";
import Link from "next/link";
import { arenaProfile } from "../data/arena-profiles";
import { clubs,findClub } from "../data/clubs";
import { ArenaViewport } from "./arena-viewport";
import { CareerScreen } from "./career-screen";
import { ClubLogo } from "./club-logo";

function Gallery({clubId}:{clubId:string}){
  const [selected,setSelected]=useState(clubId);
  const club=findClub(selected)??clubs[0],profile=arenaProfile(club.id);
  return <>
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="section-title">Haly SBL</h1><p className="mt-3 text-sm text-muted">Prehliadka domácich dejísk všetkých 11 klubov.</p></div>
      <Link href="/hra/zapasy" className="button-secondary">← Zápasové centrum</Link>
    </header>
    <label className="mt-5 block text-xs font-bold text-subtle xl:hidden">Vyber klub
      <select aria-label="Vyber halu podľa klubu" className="mt-2 block min-h-11 w-full border border-line bg-panel px-3 text-sm text-primary" value={club.id} onChange={event=>setSelected(event.target.value)}>{clubs.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
    </label>
    <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_238px]">
      <div className="min-w-0">
        <ArenaViewport key={club.id} clubId={club.id}/>
        <section className="game-panel mt-4 p-4 sm:p-5">
          <div className="flex items-center gap-3"><ClubLogo club={club} variant="list" decorative/><div className="min-w-0"><h2 className="text-lg font-extrabold text-primary">{club.name}</h2><p className="mt-1 text-xs text-muted">{club.venue.name} · {club.city}</p></div></div>
          <p className="mt-4 text-sm leading-6 text-subtle">{profile.note}</p>
          <p className="mt-2 text-xs leading-6 text-muted">Model používa pôvodnú hernú geometriu a približnú mierku; farby, tribúny a konštrukcia sú umeleckou interpretáciou, nie zameraným skutočným interiérom.</p>
          <div className="mt-3 flex flex-wrap gap-4"><a className="inline-block min-h-11 text-xs font-bold text-primary underline underline-offset-4" href={profile.source} target="_blank" rel="noreferrer">Informácie o skutočnej hale ↗</a><a className="inline-block min-h-11 text-xs font-bold text-primary underline underline-offset-4" href={profile.visualSource} target="_blank" rel="noreferrer">Referenčné fotografie ↗</a></div>
        </section>
      </div>
      <aside className="game-panel hidden min-w-0 p-3 xl:block" aria-label="Výber haly">
        <h2 className="mb-3 text-sm font-bold text-primary">Vyber klub</h2>
        <div className="grid gap-1 sm:grid-cols-2 xl:grid-cols-1">
          {clubs.map(item=><button type="button" className={`flex min-h-12 min-w-0 items-center gap-2 border p-2 text-left text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${selected===item.id?"border-brand bg-brand/20 text-white":"border-transparent text-subtle hover:border-line hover:bg-surface"}`} key={item.id} aria-pressed={selected===item.id} onClick={()=>setSelected(item.id)}>
            <ClubLogo club={item} variant="list" decorative/><span className="min-w-0 leading-5">{item.name}</span>
          </button>)}
        </div>
      </aside>
    </div>
  </>;
}
export function ArenaGallery(){return <CareerScreen active="arenas">{(career)=> <Gallery key={career.careerId} clubId={career.clubId}/>}</CareerScreen>;}
