"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Club } from "../data/clubs";
import { Icon, Wordmark } from "./ui";

const groups = [
  { title: "Prehľad", items: [
    ["overview", "/hra", "Prehľad", "overview"],
    ["calendar", "/hra/kalendar", "Kalendár", "calendar"],
  ] },
  { title: "Mužstvo", items: [
    ["squad", "/hra/supiska", "Súpiska", "people"],
    ["tactics", "/hra/taktika", "Taktika", "tactics"],
    ["training", "/hra/trening", "Tréning", "training"],
    ["health", "/hra/zdravie", "Zdravie", "health"],
    ["staff", "/hra/personal", "Personál", "staff"],
  ] },
  { title: "Prestupy a rozvoj", items: [
    ["transfers", "/hra/prestupy", "Prestupy", "transfers"],
    ["scouting", "/hra/skauting", "Skauting", "scouting"],
    ["academy", "/hra/akademia", "Akadémia", "academy"],
  ] },
  { title: "Súťaže", items: [
    ["matches", "/hra/zapasy", "Zápasy", "court"],
    ["arenas", "/hra/haly", "Haly", "court"],
    ["standings", "/hra/tabulka", "Tabuľka", "standings"],
    ["playoffs", "/hra/playoff", "Play-off", "playoffs"],
    ["season", "/hra/sezona", "Sezóna", "season"],
  ] },
  { title: "Vedenie klubu", items: [
    ["finance", "/hra/financie", "Financie", "finance"],
    ["commercial", "/hra/komercia", "Komercia", "commercial"],
    ["club", "/hra/klub", "Klub", "club"],
    ["history", "/hra/historia", "História klubu", "history"],
  ] },
] as const;

export type GameSection = typeof groups[number]["items"][number][0];

function GameNavigation({ active, close }: { active: GameSection; close?: () => void }) {
  return <nav aria-label="Hlavná herná navigácia" className="manager-navigation">
    {groups.map(({title, items}) => <section key={title} aria-label={title}>
      <p className="manager-nav-label">{title}</p>
      {items.map(([id, href, label, icon]) => <Link key={id} href={href} onClick={close}
        aria-current={active === id ? "page" : undefined} className="manager-nav-link">
        <Icon name={icon} className="size-4 shrink-0" />{label}
      </Link>)}
    </section>)}
  </nav>;
}

function CareerLinks({ close }: { close?: () => void }) {
  return <div className="manager-nav-footer">
    <Link href="/kariery" onClick={close} className="manager-nav-link"><Icon name="folder" className="size-4" />Správca kariér</Link>
    <Link href="/" onClick={close} className="manager-nav-link"><Icon name="back" className="size-4" />Hlavné menu</Link>
  </div>;
}

export function GameSidebar({ club, active }: { club?: Club; active: GameSection }) {
  const drawer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => drawer.current?.close();
  const section = groups.flatMap(group => [...group.items]).find(item => item[0] === active)?.[2];

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);

  return <>
    <aside className="manager-sidebar" aria-label="Menu kariéry">
      <Link href="/" aria-label="SBL Manager – hlavná stránka" className="manager-wordmark"><Wordmark /></Link>
      {club && <div className="manager-sidebar-club"><span aria-hidden="true">{club.initials}</span><p>{club.city}</p></div>}
      <GameNavigation active={active} />
      <CareerLinks />
    </aside>
    <div className="manager-mobile-bar">
      <Link href="/" aria-label="SBL Manager – hlavná stránka"><Wordmark /></Link>
      <button type="button" className="manager-menu-button" aria-label="Herná navigácia"
        aria-haspopup="dialog" aria-controls="career-menu" aria-expanded={open}
        onClick={() => { drawer.current?.showModal(); setOpen(true); }}>
        <Icon name="menu" className="size-4" />{section}
      </button>
    </div>
    <dialog ref={drawer} id="career-menu" className="manager-drawer" aria-label="Herná navigácia" onClose={() => setOpen(false)}>
      <div className="manager-drawer-heading">
        <h2>Herná navigácia</h2>
        <button type="button" className="manager-menu-button" aria-label="Zavrieť navigáciu" onClick={close}>
          <Icon name="close" className="size-5" />
        </button>
      </div>
      <GameNavigation active={active} close={close} />
      <CareerLinks close={close} />
    </dialog>
  </>;
}
