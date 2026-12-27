"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { clubs, findClub, formatBudget, venueLabel } from "../data/clubs";
import { CAMPAIGN_SEASON, INITIAL_BUDGET_EUR } from "../data/game-config";
import { saveCareer, useCareer } from "../lib/career";
import { CareerStorageStatus } from "./career-storage-status";
import { ClubMap } from "./club-map";
import { ClubLogo } from "./club-logo";
import { Icon } from "./ui";

export function ClubSelector() {
  const router = useRouter();
  const { state, club: savedClub, career } = useCareer();
  const ready = state.phase === "ready" || state.phase === "empty";
  const hasSavedData = career !== null;
  const [name, setName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const replaceExpected = useRef<{ careerId: string; revision: number } | null>(null);
  const replaceDialog = useRef<HTMLDialogElement>(null);
  const selected = findClub(selectedId);

  function selectClub(id: string) {
    setSelectedId(id);
    setError("");
  }

  async function startCareer(replaceExisting = false) {
    if (!selected || starting || !ready) return;
    if (hasSavedData && !replaceExisting) {
      replaceExpected.current = career;
      replaceDialog.current?.showModal();
      return;
    }
    setStarting(true);
    try {
      await saveCareer(selected.id, replaceExisting ? replaceExpected.current : null, name.trim() || undefined);
      replaceDialog.current?.close();
      setStarting(true);
      router.push("/hra");
    } catch (cause) {
      setStarting(false);
      replaceDialog.current?.close();
      setError(cause instanceof Error ? cause.message : "Kariéru sa nepodarilo uložiť.");
    }
  }

  return (
    <>
      {savedClub && <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border border-line bg-panel px-5 py-4 text-xs"><p className="text-muted">Tvoja uložená kariéra <strong className="ml-2 text-primary">{savedClub.name}</strong><span className="ml-2">· {formatBudget(career!.budgetEur)}</span></p><Link href="/hra" className="flex items-center gap-3 font-extrabold text-primary">POKRAČOVAŤ<Icon name="arrow" className="size-4" /></Link></div>}
      <Link href="/kariery" className="button-secondary mb-4">Správca kariér</Link>
      <CareerStorageStatus state={state} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <section className="min-w-0 border border-line bg-surface" aria-labelledby="map-title">
          <div className="flex items-center justify-between gap-4 px-5 pt-6 sm:px-7"><h2 id="map-title" className="eyebrow text-primary">SLOVENSKO / 11 KLUBOV</h2><span className="text-[10px] font-bold text-muted">SEZÓNA {CAMPAIGN_SEASON}</span></div>
          <ClubMap selectedId={selectedId} onSelect={selectClub} />
        </section>
        <section id="detail-klubu" aria-labelledby="club-detail-title" className="border border-line border-t-3 border-t-primary bg-panel">
          <div className="p-6 sm:p-7">
            <div className="flex items-center justify-between"><span className="eyebrow text-muted">TVOJ BUDÚCI KLUB</span><span aria-hidden="true" className="text-[10px] font-bold text-muted">{selected ? String(clubs.indexOf(selected) + 1).padStart(2, "0") : "—"} / 11</span></div>
            <div className="mt-7">{selected ? <ClubLogo key={selected.id} club={selected} variant="detail" decorative /> : <div className="flex size-32 items-center justify-center border border-line bg-surface text-primary" aria-hidden="true"><Icon name="club" className="size-9" /></div>}</div>
            <div aria-live="polite" aria-atomic="true">
              <h2 id="club-detail-title" className="mt-5 text-2xl leading-tight font-extrabold tracking-tight text-primary">{selected ? selected.name : "Ktorý príbeh bude tvoj?"}</h2>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Icon name="pin" className="size-3.5" />{selected ? selected.city : "Vyber klub na mape alebo v zozname"}</p>
              <p className="mt-5 min-h-10 text-sm leading-6 text-muted">{selected ? selected.ambition : "Jedenásť klubov, rovnaká štartovacia čiara. Rozhodni sa, ktorý povedieš ty."}</p>
              <dl className="mt-6 space-y-4 border-t border-line pt-5"><div><dt className="text-[10px] font-bold tracking-wider text-muted uppercase">Domáca aréna</dt><dd className="mt-1.5 text-sm leading-6 font-semibold text-foreground">{selected ? venueLabel(selected) : "—"}</dd></div><div className="flex items-center justify-between text-xs"><dt className="text-muted">Sezóna</dt><dd className="font-bold text-primary">{CAMPAIGN_SEASON}</dd></div><div className="flex items-end justify-between gap-3"><dt className="text-xs text-muted">Štartovací rozpočet</dt><dd className="text-xl font-extrabold tracking-tight text-primary">{formatBudget(INITIAL_BUDGET_EUR)}</dd></div></dl>
            </div>
            <label className="mt-5 block text-sm">Názov kariéry <input maxLength={60} value={name} onChange={event => setName(event.target.value)} className="mt-2 block w-full border border-line bg-surface p-3" placeholder={selected?.name} /></label>
            <button type="button" onClick={() => startCareer()} disabled={!selected || !ready || starting} className="button-primary mt-7 w-full justify-between">{starting ? "OTVÁRAM KARIÉRU…" : "PREVZIAŤ KLUB"}<Icon name="arrow" className="size-4" /></button>
            <p className="mt-3 text-[10px] leading-5 text-muted">{hasSavedData ? "Pôvodná kariéra zostane nezmenená. Nová bude mať 10 hráčov z hadovitého draftu." : "Každý klub dostane 10 hráčov v spoločnom hadovitom drafte. Na trhu zostane 36 voľných hráčov."}</p>
            {error && <p role="alert" className="mt-4 text-xs leading-5 text-accent-light">{error}</p>}
          </div>
        </section>
      </div>
      <section className="mt-8" aria-labelledby="club-list-title"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="club-list-title" className="eyebrow text-primary">VŠETKY KLUBY</h2><span className="text-[10px] text-muted">Vyber priamo zo zoznamu alebo použi mapu.</span></div><fieldset><legend className="sr-only">Výber klubu pre novú kampaň</legend><div className="grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-3">{clubs.map((club) => <label key={club.id} className={`relative flex min-h-18 min-w-0 cursor-pointer items-center gap-3 px-4 py-4 transition-colors focus-within:z-10 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${selectedId === club.id ? "bg-brand/20 shadow-[inset_3px_0_0_var(--color-accent)]" : "bg-panel hover:bg-surface"}`}><input type="radio" name="club" value={club.id} checked={selectedId === club.id} onChange={() => selectClub(club.id)} className="size-4 shrink-0 accent-primary" /><ClubLogo club={club} variant="list" decorative /><span className="min-w-0"><span className="block text-xs font-extrabold text-primary">{club.name}</span><span className="mt-1 block text-[10px] text-muted">{club.city}</span></span>{selectedId === club.id && <Icon name="check" className="ml-auto size-4 shrink-0 text-primary" />}</label>)}</div></fieldset>{selected && <a href="#detail-klubu" className="button-secondary mt-4 flex w-full justify-between lg:hidden"><span className="min-w-0 truncate">ZOBRAZIŤ VÝBER: {selected.name}</span><Icon name="arrow" className="size-4 shrink-0" /></a>}</section>
      <div className="mt-7 grid gap-4 border-t border-line pt-6 text-[10px] leading-5 text-muted sm:grid-cols-2"><p>Všetky kluby majú pred draftom {formatBudget(INITIAL_BUDGET_EUR)}; z tohto rozpočtu sa odpočítajú podpisové poplatky a rezervujú mzdy. Staršie uložené kariéry si zachovávajú pôvodné pravidlá.</p><p>Mapa zobrazuje centrá miest, nie polohy arén. Prípravné zápasy a ich štatistiky sú herné simulácie.</p></div>
      <dialog ref={replaceDialog} aria-labelledby="replace-title" className="fixed inset-0 m-auto w-[calc(100%-2.5rem)] max-w-md border border-line bg-panel p-7 text-foreground shadow-xl backdrop:bg-brand/35">
        <p className="eyebrow text-accent-light">NOVÁ KAMPAŇ</p><h2 id="replace-title" className="mt-3 text-2xl font-extrabold tracking-tight text-primary">Začať novú kariéru?</h2><p className="mt-4 text-sm leading-7 text-muted">{savedClub ? `Aktívna kampaň klubu ${savedClub.name} zostane uložená a hra otvorí novú kampaň.` : "Existujúce uložené údaje kampane budú nahradené."} Novú kariéru klubu <strong className="text-primary">{selected?.name}</strong> začneš s rozpočtom {formatBudget(INITIAL_BUDGET_EUR)} pred spoločným draftom a automaticky prideleným 10-členným kádrom.</p><div className="mt-6 flex flex-col gap-3"><button type="button" autoFocus onClick={() => replaceDialog.current?.close()} className="button-secondary">PONECHAŤ ULOŽENÚ KARIÉRU</button><button type="button" onClick={() => startCareer(true)} disabled={starting || !ready} className="button-primary">POTVRDIŤ NOVÚ KARIÉRU<Icon name="arrow" className="size-4" /></button></div>
      </dialog>
    </>
  );
}
