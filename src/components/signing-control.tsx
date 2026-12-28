"use client";

import { useRef, useState } from "react";
import type { CampaignCareer } from "../lib/career-state";
import { dispatchCareerCommand } from "../lib/career";
import { ECONOMY_CONFIG, financialSummary, signingAssessment } from "../lib/players/economy";
import { AGING } from "../data/player-aging";
import { playerAge } from "../lib/players/lifecycle-age";
import { lifecycleLabel } from "../lib/players/lifecycle";
import type { Player } from "../lib/players/types";
import { CURRENT_ECONOMY_RULES } from "../data/economy-calibration";
import { competitiveAssessment } from "../lib/players/competitive-offers";
import { draftMarket } from "../lib/players/market-ownership";
import { formatBudget, findClub } from "../data/clubs";

export function SigningControl({ player, career, onSigned }: { player: Player; career: CampaignCareer; onSigned?: (name: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [expected, setExpected] = useState<{ careerId: string; revision: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [premium,setPremium]=useState(0);
  const competitive=draftMarket(career);
  const competition=competitiveAssessment(career,player,premium);
  const assessment = competitive ? competition : signingAssessment({ ...career, economyRules: CURRENT_ECONOMY_RULES }, player);
  const owned = career.contracts.some((c) => c.playerId === player.id);
  const stale = expected !== null && (expected.careerId !== career.careerId || expected.revision !== career.revision);

  async function confirm() {
    if (!expected || pending || stale) return;
    setPending(true); setError("");
    try {
      await dispatchCareerCommand(expected, {type:"signPlayer", playerId:player.id, ...(competitive?{wagePremium:premium}:{})});
      dialog.current?.close();
      onSigned?.(player.fullName);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Zmluvu sa nepodarilo uložiť.");
    } finally { setPending(false); }
  }

  return (
    <>
      <button type="button" disabled={owned} onClick={() => { setError(""); setPremium(0); setExpected({ careerId: career.careerId, revision: career.revision }); dialog.current?.showModal(); dialog.current?.querySelector("h2")?.focus({ preventScroll: true }); if (dialog.current) dialog.current.scrollTop = 0; }} className="button-primary min-h-10 px-4 py-3 text-[10px]">{owned ? "NA TVOJEJ SÚPISKE" : "PONÚKNUŤ ZMLUVU"}</button>
      <dialog ref={dialog} aria-labelledby={`sign-${player.id}`} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2.5rem)] max-w-lg overflow-y-auto border border-line bg-panel p-6 text-foreground shadow-xl backdrop:bg-brand/35 sm:p-8">
        <p className="eyebrow text-accent-light">POTVRDENIE ZMLUVY · HERNÁ EKONOMIKA</p>
        <h2 tabIndex={-1} id={`sign-${player.id}`} className="mt-3 text-2xl font-extrabold tracking-tight text-primary">{player.fullName}</h2>
        <p className="mt-3 text-xs leading-6 text-muted">Fiktívne herné sumy. Nie sú skutočnou prestupovou cenou ani platom hráča. Zmluva bude platiť iba v tejto kampani.</p>
        {career.lifecycleStart !== undefined && playerAge(player, career.calendar.day).age >= AGING.retirement.earliest && <p className="mt-3 text-xs text-accent-light">{lifecycleLabel(player, career.calendar.day)}. Po skončení zmluvy môže hráč ukončiť hernú kariéru.</p>}
        {assessment.feeEUR > player.marketValueEUR && <p className="mt-3 text-xs text-primary">Príplatok za strategickú hodnotu domáceho hráča · {formatBudget(assessment.feeEUR - player.marketValueEUR)}</p>}
        {competitive && <section className="mt-4 border border-line p-3 text-sm">
          <h3 className="font-bold">Konkurenčné ponuky</h3>
          {competition.rivals.length ? <ul className="mt-2 space-y-1">{competition.rivals.map(r=><li key={r.clubId}>{findClub(r.clubId)?.name??r.clubId} · {formatBudget(r.monthlyWage)} / mes.</li>)}</ul> : <p className="mt-2 text-muted">Žiadna konkurenčná ponuka v tomto týždni.</p>}
          <label className="mt-3 block">Mzdový bonus: {premium}%<input aria-label="Mzdový bonus" type="range" min={0} max={30} step={1} value={premium} onChange={event=>setPremium(Number(event.target.value))} className="mt-2 block w-full" /></label>
        </section>}
        <dl className="mt-6 space-y-3 border-y border-line py-5 text-sm">
          {[
            ["Podpisový poplatok – ihneď", assessment.feeEUR],
            ["Týždenná mzda", competitive?Math.round(assessment.monthlyWageEUR*12/52):player.weeklyWage??Math.round(player.monthlyWageEUR*12/52)],
            ["Mesačná mzda", assessment.monthlyWageEUR],
            ["Mesačné mzdy po podpise", assessment.payrollAfterEUR],
            ["Udržateľný mesačný mzdový strop", financialSummary(career).monthlyWageCapacityEUR],
            [`Mzdy za ${player.contractMonths} mesiacov – rezervované`, assessment.wagesEUR],
            ["Celkové náklady zmluvy", assessment.totalCostEUR],
            ["Hotovosť po podpise", assessment.cashAfterEUR],
            ["Rezervované mzdy hráčov po podpise", assessment.committedAfterEUR],
            ["Prevádzková rezerva", ECONOMY_CONFIG.operatingReserveEUR],
            ["Voľné prostriedky po rezervách", assessment.freeAfterEUR],
          ].map(([label, value]) => <div key={label} className="flex items-start justify-between gap-5"><dt className="text-muted">{label}</dt><dd className="shrink-0 font-bold text-primary">{formatBudget(Number(value))}</dd></div>)}
        </dl>
        <p className="mt-3 text-xs leading-6 text-muted">Dĺžka zmluvy: {player.contractMonths} mesiacov. Mesačný prepočet novej ponuky: týždenná mzda × 52 / 12, zaokrúhlená na euro. Klub rezervuje budúce mzdy a vypláca ich podľa herného kalendára. Podpisový poplatok sa odpočíta iba raz.</p>
        {!assessment.allowed && <ul className="mt-4 space-y-2 text-xs leading-6 text-accent-light">{assessment.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
        {stale && <p role="alert" className="mt-4 text-xs text-accent-light">Kariéra sa zmenila. Zavri potvrdenie a skontroluj novú ponuku.</p>}
        {error && <p role="alert" className="mt-4 text-xs leading-6 text-accent-light">{error}</p>}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()} className="button-secondary flex-1">ZRUŠIŤ</button>
          <button type="button" disabled={pending || stale || !assessment.allowed} onClick={confirm} className="button-primary flex-1">{pending ? "UKLADÁM…" : "POTVRDIŤ PODPIS"}</button>
        </div>
      </dialog>
    </>
  );
}
