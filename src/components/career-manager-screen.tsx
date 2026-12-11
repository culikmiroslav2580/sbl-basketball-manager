"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { findClub, formatBudget } from "../data/clubs";
import { careerChangeEvent, careerManager, manageCareers, selectCareer, useCareer } from "../lib/career";
import { gameDateLabel } from "../lib/game-calendar";
import { estimateCareerStorage, requestCareerPersistence } from "../lib/storage/browser-storage";
import type { CareerSlot, CareerSummary } from "../lib/storage/career-manager";
import type { CareerBackup } from "../lib/storage/career-repository";
import { CareerStorageError } from "../lib/storage/career-repository";
import { ClubLogo } from "./club-logo";
import { CareerStorageStatus } from "./career-storage-status";

type Dialog = { kind: "rename" | "copy" | "delete"; slot: CareerSlot }
  | { kind: "restore"; slot: CareerSlot; backup: CareerBackup }
  | { kind: "import"; summary: CareerSummary; document: string; conflict: boolean };

const clock = new Intl.DateTimeFormat("sk-SK", { dateStyle: "medium", timeStyle: "short" });
const number = new Intl.NumberFormat("sk-SK", { maximumFractionDigits: 1 });
const size = (bytes: number) => bytes >= 1024 * 1024 ? `${number.format(bytes / 1024 / 1024)} MiB` : `${number.format(bytes / 1024)} KiB`;
const message = (error: unknown) => error instanceof Error ? error.message : "Operácia zlyhala.";
const titles = { rename: "Premenovať kariéru", copy: "Vytvoriť kópiu", delete: "Vymazať kariéru",
  restore: "Obnoviť zálohu", import: "Importovať kariéru" };

function Summary({ slot }: { slot: CareerSummary }) {
  const values = [["Sezóna", slot.season], ["Herný dátum", gameDateLabel(slot.day)],
    ["Súťaž", slot.phase], ["Ligové umiestnenie", slot.position ? `${slot.position}. miesto` : "—"],
    ["Hotovosť", formatBudget(slot.budget)], ["Podpísaní hráči", String(slot.players)],
    ["Priemer OVR", slot.overall ?? "—"], ["Odhad snímky", size(slot.bytes)]];
  return <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">{values.map(([label, value]) => <div key={label}>
    <dt className="text-xs text-muted">{label}</dt><dd className="mt-1 break-words font-semibold text-foreground">{value}</dd>
  </div>)}</dl>;
}

export function CareerManagerScreen() {
  const router = useRouter();
  const { state, career } = useCareer();
  const available = state.phase === "ready" || state.phase === "empty";
  const [inventory, setInventory] = useState<{ slots: CareerSlot[]; backups: number } | null>(null);
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null);
  const [persistence, setPersistence] = useState("Neoverené");
  const [selectedBackups, setSelectedBackups] = useState<{ id: string; records: CareerBackup[] } | null>(null);
  const [operation, setOperation] = useState<Dialog | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const modal = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!available) return;
    let generation = 0;
    function reload() {
      const current = ++generation;
      void Promise.all([careerManager.list(), careerManager.countBackups(), estimateCareerStorage()]).then(([slots, backups, usage]) => {
        if (current !== generation) return;
        setInventory({ slots, backups });
        setEstimate(usage);
      }, cause => { if (current === generation) setError(message(cause)); });
    }
    reload();
    void navigator.storage?.persisted?.().then(granted => setPersistence(granted ? "Povolené" : "Nepovolené"), () => setPersistence("Nedostupné"));
    window.addEventListener(careerChangeEvent, reload);
    window.addEventListener("focus", reload);
    return () => {
      generation++;
      window.removeEventListener(careerChangeEvent, reload);
      window.removeEventListener("focus", reload);
    };
  }, [available]);

  async function run<T>(task: () => Promise<T>, success = "") {
    if (pending) return;
    setPending(true);
    setError("");
    setStatus("");
    try {
      const result = await task();
      setStatus(success);
      return result;
    } catch (cause) {
      setError(message(cause));
    } finally { setPending(false); }
  }

  function show(next: Dialog) {
    setError("");
    setOperation(next);
    if (next.kind === "rename" || next.kind === "copy") setName(next.kind === "copy" ? copyName(next.slot.name) : next.slot.name);
    modal.current?.showModal();
  }

  function close() {
    modal.current?.close();
    setOperation(null);
  }

  function copyName(value: string) { return `${value.slice(0, 51).trimEnd()} · kópia`; }

  async function exportFile(slot: CareerSlot) {
    await run(async () => {
      const data = await careerManager.export(slot.careerId);
      const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${slot.name.replace(/[\\/:*?"<>|]/g, "-")}.sblsave`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "Export je pripravený.");
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!operation || !available) return;
    const action = operation;
    await run(async () => {
      if (action.kind === "import") {
        try {
          await manageCareers(manager => manager.import(action.document, action.conflict ? copyName(action.summary.name) : undefined));
        } catch (error) {
          if (error instanceof CareerStorageError && error.code === "conflict") setOperation({ ...action, conflict: true });
          throw error;
        }
      } else if (action.kind === "delete") {
        await manageCareers(manager => manager.delete(action.slot));
        setSelectedBackups(null);
      } else if (action.kind === "restore") {
        await manageCareers(manager => manager.restore(action.slot, action.backup.backupId));
        setSelectedBackups(null);
      } else if (action.kind === "rename") {
        await manageCareers(manager => manager.rename(action.slot, name.trim()));
      } else {
        await manageCareers(manager => manager.duplicate(action.slot, name.trim()));
      }
      close();
    }, action.kind === "delete" ? "Kariéra bola vymazaná." : "Zmena bola uložená.");
  }

  return <>
    <header className="arena-hero arena-backdrop relative mb-6 p-5 sm:p-8">
      <h1 className="section-title">Správca kariér</h1>
      {available && <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link href="/kampan" className="button-primary">Nová kariéra</Link>
        <label className="button-secondary cursor-pointer focus-within:ring-2 focus-within:ring-primary">
          Importovať súbor<input type="file" accept=".sblsave" className="sr-only" disabled={pending} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void run(async () => {
              const document = await file.text();
              show({ kind: "import", document, ...await careerManager.inspect(document) });
            });
          }} />
        </label>
      </div>}
    </header>
    <CareerStorageStatus state={state} />
    {!operation && error && <p role="alert" className="mb-4 text-accent-light">{error}</p>}
    <p role="status" className="mb-3 text-sm text-muted">{pending ? "Spracúva sa…" : status}</p>
    {available && inventory && <>
      <section aria-label="Úložisko prehliadača" className="game-panel mb-6 p-4 text-sm sm:p-6">
        <h2 className="font-bold text-white">Úložisko prehliadača</h2>
        <p className="mt-2 text-muted">Kariéry {inventory.slots.length} · Zálohy {inventory.backups} · Snímky spolu {size(inventory.slots.reduce((sum, item) => sum + item.bytes, 0))}</p>
        <p className="mt-1 text-muted">{estimate?.usage !== undefined && estimate.quota !== undefined
          ? `Celý web využíva približne ${size(estimate.usage)} z ${size(estimate.quota)}.` : "Odhad využitia celého webu nie je dostupný."}</p>
        <p className="mt-2 text-muted">Trvalé úložisko · {persistence}. Vymazanie údajov prehliadača môže odstrániť miestne kariéry aj zálohy.</p>
        <button type="button" className="button-secondary mt-3" disabled={pending} onClick={() => void run(async () => {
          const outcome = await requestCareerPersistence();
          setPersistence({ granted: "Povolené", denied: "Žiadosť zamietnutá", unavailable: "Nedostupné" }[outcome]);
        })}>Požiadať o trvalé úložisko</button>
      </section>
      {!inventory.slots.length && <p className="text-muted">Zatiaľ nemáš žiadnu uloženú kariéru.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {inventory.slots.map(slot => {
          const club = findClub(slot.clubId);
          const active = career?.careerId === slot.careerId;
          return <article key={slot.careerId} aria-label={slot.name} className="game-panel min-w-0 p-4 sm:p-6">
            <div className="flex items-center gap-3">
              {club && <ClubLogo club={club} decorative variant="grid" />}
              <div className="min-w-0"><h2 className="text-xl font-extrabold break-words text-white">{slot.name}</h2>
                <p className="text-xs text-muted">{club?.name}{active && " · Aktívna kariéra"}</p></div>
            </div>
            <Summary slot={slot} />
            <p className="mt-4 text-xs text-muted">Naposledy uložené {clock.format(new Date(slot.updatedAt))}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="button-primary" disabled={pending} onClick={() => void run(async () => {
                await selectCareer(slot);
                router.push("/hra");
              })}>Pokračovať</button>
              <button type="button" className="button-secondary" disabled={pending} onClick={() => show({ kind: "rename", slot })}>Premenovať</button>
              <button type="button" className="button-secondary" disabled={pending} onClick={() => show({ kind: "copy", slot })}>Kopírovať</button>
              <button type="button" className="button-secondary" disabled={pending} onClick={() => void exportFile(slot)}>Exportovať</button>
              <button type="button" className="button-secondary" disabled={pending} onClick={() => void run(async () => {
                setSelectedBackups({ id: slot.careerId, records: await careerManager.backups(slot.careerId) });
              })}>Zálohy</button>
              <button type="button" className="button-secondary text-accent-light" disabled={pending} onClick={() => show({ kind: "delete", slot })}>Vymazať</button>
            </div>
            {selectedBackups?.id === slot.careerId && <section aria-label="Zálohy kariéry" className="mt-4 border-t border-line pt-4">
              <button className="button-secondary" disabled={pending} onClick={() => void run(async () => {
                await manageCareers(manager => manager.backup(slot));
                setSelectedBackups({ id: slot.careerId, records: await careerManager.backups(slot.careerId) });
              }, "Záloha bola vytvorená.")}>Vytvoriť zálohu</button>
              {!selectedBackups.records.length && <p className="mt-2 text-sm text-muted">Bez záloh.</p>}
              <ul className="mt-2 space-y-3">{selectedBackups.records.map(backup => <li key={backup.backupId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{clock.format(new Date(backup.createdAt))} · {backup.virtualDay === undefined ? "Neznámy herný dátum" : gameDateLabel(backup.virtualDay)} · rev. {backup.revision}</span>
                <button className="button-secondary" disabled={pending} onClick={() => show({ kind: "restore", slot, backup })}>Obnoviť</button>
              </li>)}</ul>
            </section>}
          </article>;
        })}
      </div>
    </>}
    <dialog ref={modal} aria-labelledby="career-dialog-title" onCancel={event => { if (pending) event.preventDefault(); else setOperation(null); }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto border border-line bg-panel p-4 text-foreground backdrop:bg-black/65 sm:p-6">
      {operation && <form onSubmit={confirm}>
        <h2 id="career-dialog-title" className="text-xl font-bold text-white">{titles[operation.kind]}</h2>
        {(operation.kind === "rename" || operation.kind === "copy") && <label className="mt-4 block text-sm">Názov kariéry
          <input required maxLength={60} value={name} onChange={event => setName(event.target.value)} className="mt-2 block w-full border border-line bg-surface p-3" />
        </label>}
        {operation.kind === "import" && <><p className="mt-3 break-words font-bold">{operation.summary.name} · {findClub(operation.summary.clubId)?.name}</p>
          <Summary slot={operation.summary} />
          {operation.conflict && <p className="mt-3 text-accent-light">Toto ID už existuje. Súbor môžeš importovať ako nezávislú kópiu.</p>}</>}
        {operation.kind === "delete" && <div className="mt-3"><p className="break-words">Vymazať kariéru „{operation.slot.name}“? Pred potvrdením si môžeš stiahnuť export.</p>
          <button type="button" className="button-secondary mt-3" disabled={pending} onClick={() => void exportFile(operation.slot)}>Exportovať pred vymazaním</button></div>}
        {operation.kind === "restore" && <p className="mt-3">Táto obnova vráti kariéru na revíziu {operation.backup.revision}. Najprv sa vytvorí záloha aktuálneho stavu. Ak sa zálohu nepodarí uložiť, obnova sa zastaví.</p>}
        {error && <p role="alert" className="mt-4 text-accent-light">{error}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="button-secondary" disabled={pending} onClick={close}>Zrušiť</button>
          <button className="button-primary" disabled={pending || !available || ((operation.kind === "rename" || operation.kind === "copy") && !name.trim())}>
            {operation.kind === "import" && operation.conflict ? "Importovať ako kópiu" : operation.kind === "delete" ? "Potvrdiť vymazanie" : titles[operation.kind]}
          </button>
        </div>
      </form>}
    </dialog>
  </>;
}
