"use client";

import { useState } from "react";
import { exportIndexedDBCareer, exportLegacyCareer, migrateCareer, retryCareerStorage, type CareerView } from "../lib/career";

function download(documentText: string, name: string) {
  const url = URL.createObjectURL(new Blob([documentText], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CareerStorageStatus({ state }: { state: CareerView }) {
  const [closedTabs, setClosedTabs] = useState(false);
  const [exportError, setExportError] = useState("");
  const [dismissed, setDismissed] = useState(false);

  async function exportData(legacy: boolean) {
    setExportError("");
    try {
      download(legacy ? exportLegacyCareer() : await exportIndexedDBCareer(),
        legacy ? "sbl-povodne-ulozenie.json" : "sbl-kariera.sblsave");
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Export sa nepodaril.");
    }
  }

  if (state.phase === "empty") return null;
  if (state.phase === "ready" && (!state.migrated || dismissed)) return <p role="status" className="mb-3 text-xs text-muted">Uložené</p>;
  if (state.phase === "initializing" || state.phase === "loading") return <p role="status" className="mb-5 text-muted">Načítavam kariéru…</p>;
  if (state.phase === "saving") return <p role="status" className="mb-5 text-muted">Ukladám kariéru…</p>;

  return (
    <section aria-label="Úložisko kariéry" className="mb-5 border border-line bg-panel p-4 text-sm sm:p-5">
      {state.phase === "migration-required" && <>
        <h2 className="font-bold text-primary">{state.resuming ? "Pokračovať v migrácii kariéry" : "Presun uloženia kariéry"}</h2>
        <p className="mt-2 text-muted">Kariéra sa presunie do nového úložiska. Pôvodné uloženie aj zálohy sa zachovajú.</p>
        <label className="my-4 flex items-center gap-2 text-foreground">
          <input type="checkbox" checked={closedTabs} onChange={event => setClosedTabs(event.target.checked)} />
          Zatvoril som všetky ostatné karty a okná hry.
        </label>
        <button type="button" className="button-primary" disabled={!closedTabs} onClick={() => {
          void migrateCareer().catch(() => undefined);
        }}>Migrovať kariéru</button>
      </>}
      {state.phase === "migrating" && <div role="status">
        <p className="font-bold text-primary">Migrujem kariéru…</p>
        <progress aria-label="Priebeh migrácie kariéry" className="mt-3 w-full" max={9} value={state.step} />
      </div>}
      {state.phase === "ready" && <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status">Migrácia kariéry bola úspešne dokončená.</p>
        <button type="button" onClick={() => setDismissed(true)} className="button-secondary">Skryť oznam</button>
      </div>}
      {(state.phase === "error" || state.phase === "conflict") && <>
        <h2 className="font-bold text-primary">{state.phase === "conflict" ? "Konflikt uloženia" : "Chyba úložiska kariéry"}</h2>
        <p role="alert" className="mt-2 text-accent-light">{state.message}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="button-primary" onClick={() => { setClosedTabs(false); retryCareerStorage(); }}>Skúsiť znova</button>
          <button type="button" className="button-secondary" onClick={() => void exportData(true)}>Exportovať pôvodné uloženie</button>
          <button type="button" className="button-secondary" onClick={() => void exportData(false)}>Exportovať kópiu z IndexedDB</button>
        </div>
        {exportError && <p role="alert" className="mt-2 text-muted">{exportError}</p>}
      </>}
    </section>
  );
}
