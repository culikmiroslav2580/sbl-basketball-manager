"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { coachContractEnd } from "../lib/coaching-staff-state";
import { gameDateLabel } from "../lib/game-calendar";
import { COACHING_POSITIONS, COACHING_ROLES, coachCatalog, findCoach, type CoachingRole } from "../data/coaching-staff";
import { formatBudget } from "../data/clubs";
import { mutateCareer } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import { assessCoach, hireCoach } from "../lib/coaching-staff";
import { financialSummary } from "../lib/players/economy";
import { CoachingBenefits } from "./coaching-benefits";

const filterStyle = "mt-2 block min-h-11 w-full rounded-sm border border-line bg-surface px-3 text-primary";

export function CoachingStaffScreen({ career }: { career: CampaignCareer }) {
  const [role, setRole] = useState<CoachingRole | "all">("all");
  const [quality, setQuality] = useState(0);
  const [price, setPrice] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const finance = financialSummary(career);
  const occupied = new Map((career.staff?.hires ?? []).map(contract => [findCoach(contract[0])?.role, contract]));
  const candidates = coachCatalog.filter(coach => (role === "all" || coach.role === role)
    && coach.quality >= quality && (!price || coach.signingFeeEUR <= price));
  const selected = findCoach(selectedId);
  const selectedQuote = selected && assessCoach(career, selected);

  async function confirm() {
    if (!selected || pending) return;
    setPending(true);
    setMessage(null);
    try {
      await mutateCareer(career, current => hireCoach(current, selected.id, current.calendar.day));
      dialog.current?.close();
      setMessage({ text: `${selected.name} · zmluva uložená.`, error: false });
    } catch (error) {
      dialog.current?.close();
      setMessage({ text: error instanceof Error ? error.message : "Zmluvu sa nepodarilo uložiť.", error: true });
    } finally { setPending(false); }
  }

  return <>
    <header>
      <h1 className="section-title">Trénerský personál</h1>
      <p className="mt-3 text-sm leading-7 text-muted">Katalóg obsahuje fiktívne herné postavy. Podpisový poplatok sa účtuje raz a dohodnuté mzdy sa rezervujú na celú zmluvu.</p>
    </header>
    <section className="game-panel mt-5 p-5 sm:p-7" aria-label="Rozpočet personálu">
      <h2 className="text-xl font-extrabold text-white">Rozpočet personálu</h2>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs lg:grid-cols-4">
        {[
          ["Mesačné mzdy", formatBudget(finance.staffMonthlyPayrollEUR)],
          ["Mesačný strop", formatBudget(finance.staffMonthlyCapacityEUR)],
          ["Rezerva na zmluvy", formatBudget(finance.staffCommittedWagesEUR)],
          ["Podpisové poplatky", formatBudget(finance.staffSigningFeesEUR)],
        ].map(([label, value]) => <div key={label} className="border border-line bg-surface p-3">
          <dt className="text-muted">{label}</dt><dd className="mt-2 break-words text-base font-bold text-primary">{value}</dd>
        </div>)}
      </dl>
      <Link href="/hra/financie" className="mt-3 inline-flex min-h-11 items-center text-xs font-bold text-primary-light underline">Financie klubu</Link>
    </section>
    <section className="game-panel mt-5 p-5 sm:p-7" aria-label="Obsadenie pozícií">
      <h2 className="text-xl font-extrabold text-white">Obsadenie pozícií</h2>
      <dl className="mt-3 divide-y divide-line">
        {COACHING_POSITIONS.map(position => {
          const contract = occupied.get(position);
          const coach = contract && findCoach(contract[0]);
          return <div key={position} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
            <dt className="font-bold text-primary">{COACHING_ROLES[position].name}</dt>
            <dd className="text-muted">{coach && contract
              ? `${coach.name} · kvalita ${coach.quality} · ${formatBudget(contract[2])}/mes. · do ${gameDateLabel(coachContractEnd(contract))}` : "Voľná pozícia"}</dd>
          </div>;
        })}
      </dl>
    </section>
    <CoachingBenefits staff={career.staff} />
    <section className="game-panel mt-5 p-5 sm:p-7" aria-label="Katalóg trénerov">
      <h2 className="text-xl font-extrabold text-white">Katalóg trénerov</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-muted"><span id="staff-role-filter">Pozícia</span>
          <select aria-labelledby="staff-role-filter" className={filterStyle} value={role} onChange={event => setRole(event.target.value as CoachingRole | "all")}>
            <option value="all">Všetky pozície</option>
            {COACHING_POSITIONS.map(id => <option key={id} value={id}>{COACHING_ROLES[id].name}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold text-muted"><span id="staff-quality-filter">Minimálna kvalita</span>
          <select aria-labelledby="staff-quality-filter" className={filterStyle} value={quality} onChange={event => setQuality(Number(event.target.value))}>
            <option value={0}>Všetky úrovne</option><option value={50}>50+</option><option value={70}>70+</option><option value={85}>85+</option>
          </select>
        </label>
        <label className="text-xs font-bold text-muted"><span id="staff-price-filter">Maximálny poplatok</span>
          <select aria-labelledby="staff-price-filter" className={filterStyle} value={price} onChange={event => setPrice(Number(event.target.value))}>
            <option value={0}>Bez limitu</option><option value={1000}>1 000 €</option><option value={2500}>2 500 €</option><option value={4000}>4 000 €</option>
          </select>
        </label>
      </div>
      <p className="my-4 text-xs text-muted" role="status">Zobrazených trénerov: {candidates.length}</p>
      {message && <p className={`mb-4 text-sm ${message.error ? "text-accent-light" : "text-success"}`} role={message.error ? "alert" : "status"}>{message.text}</p>}
      <div className="grid gap-3 xl:grid-cols-2">
        {candidates.map(coach => {
          const role = COACHING_ROLES[coach.role];
          const offer = assessCoach(career, coach);
          return <article key={coach.id} aria-label={coach.name} className="min-w-0 border border-line bg-surface p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-extrabold text-white">{coach.name}</h3>
              <p className="text-xs font-bold text-primary">Kvalita {coach.quality}/99</p>
            </div>
            <p className="mt-2 text-xs leading-6 text-muted">{role.title} · {role.specialty}</p>
            <p className="text-xs leading-6 text-muted">{role.skills[0]} {coach.attributes[0]} · {role.skills[1]} {coach.attributes[1]}</p>
            <p className="mt-2 text-xs leading-6 text-primary">{role.effect}</p>
            <p className="mt-2 text-xs leading-6 text-muted">{formatBudget(coach.signingFeeEUR)} podpis · {formatBudget(coach.monthlyWageEUR)}/mes. · {coach.contractMonths} mes.</p>
            <button type="button" className="button-secondary mt-3" disabled={pending || !offer.allowed} onClick={() => {
              setSelectedId(coach.id);
              setMessage(null);
              dialog.current?.showModal();
            }}>Zobraziť zmluvu</button>
            {offer.reasons.length > 0 && <p className="mt-2 text-xs leading-6 text-muted">{offer.reasons.join(" ")}</p>}
          </article>;
        })}
      </div>
    </section>
    <dialog ref={dialog} aria-labelledby="coach-sign-title" onCancel={event => { if (pending) event.preventDefault(); }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-lg border border-line bg-panel p-5 text-foreground backdrop:bg-black/60 sm:p-7">
      {selected && selectedQuote && <>
        <h2 id="coach-sign-title" className="text-xl font-bold text-white">Podpísať trénera {selected.name}</h2>
        <p className="mt-3 text-sm text-muted">{COACHING_ROLES[selected.role].name} · {selected.contractMonths} mesiacov</p>
        <dl className="mt-4 space-y-3 text-sm">
          {[["Poplatok pri podpise", formatBudget(selected.signingFeeEUR)], ["Mzdová rezerva zmluvy", formatBudget(selectedQuote.commitment)],
            ["Voľná hotovosť po rezervách", formatBudget(selectedQuote.freeAfterEUR)]].map(([label, value]) =>
            <div key={label} className="flex flex-wrap justify-between gap-2"><dt className="text-muted">{label}</dt><dd className="font-bold text-primary">{value}</dd></div>)}
        </dl>
        {selectedQuote.reasons.map(reason => <p key={reason} className="mt-3 text-sm text-accent-light">{reason}</p>)}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className="button-secondary" disabled={pending} onClick={() => dialog.current?.close()}>Zrušiť</button>
          <button type="button" className="button-primary" disabled={pending || !selectedQuote.allowed} onClick={confirm}>{pending ? "Ukladám…" : "Potvrdiť podpis"}</button>
        </div>
      </>}
    </dialog>
  </>;
}
