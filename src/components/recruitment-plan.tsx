import { useMemo, useState } from "react";
import Link from "next/link";
import { formatBudget } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import { recruitmentPlan, RECRUITMENT_TARGETS, type RecruitmentTarget } from "../lib/players/recruitment-plan";
import { dispatchCareerCommand } from "../lib/career";
import { visiblePlayer } from "../lib/scouting";
import { SigningControl } from "./signing-control";

export function RecruitmentPlan({ career, onSigned }: { career: CampaignCareer; onSigned: (name: string) => void }) {
  const [target, setTarget] = useState<RecruitmentTarget>(12);
  const plan = useMemo(() => recruitmentPlan(career, target), [career, target]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  async function repair() {
    setPending(true); setMessage(""); setFailure("");
    try {
      await dispatchCareerCommand(career, { type: "repairLineup" });
      setMessage("Dostupní hráči sú nominovaní, základná päťka a rotácia uložené.");
    } catch (error) { setFailure(error instanceof Error ? error.message : "Nomináciu sa nepodarilo uložiť."); }
    finally { setPending(false); }
  }
  return <section className="border border-line bg-panel p-5 sm:p-7" aria-labelledby="recruitment-heading">
    <h2 id="recruitment-heading" className="text-xl font-extrabold text-primary">Náborový plán</h2>
    <p className="mt-2 text-sm leading-6 text-muted">Nájdi najlacnejšiu legálnu cestu k dostupnej nominácii. Každú zmluvu potvrdíš samostatne; plán nerobí žiadne automatické nákupy ani zmeny taktiky.</p>
    <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Cieľový počet dostupných hráčov">
      {RECRUITMENT_TARGETS.map(value => <button type="button" key={value} aria-pressed={target === value} onClick={() => setTarget(value)}
        className={target === value ? "button-primary" : "button-secondary"}>{value === 5 ? "5 · minimum" : value === 8 ? "8 · rezerva" : "12 · plná nominácia"}</button>)}
    </div>
    <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-live="polite">
      {[
        ["Dostupní teraz", String(plan.available)],
        ["Po navrhnutých podpisoch", `${plan.reachable} / ${target}`],
        ["Celý záväzok", formatBudget(plan.totalCostEUR)],
        ["Voľné po rezervách", formatBudget(plan.freeAfterEUR)],
        ["Podpisové poplatky", formatBudget(plan.signingFeesEUR)],
        ["Mzdy po podpisoch / strop", `${formatBudget(plan.monthlyAfterEUR)} / ${formatBudget(plan.monthlyLimitEUR)}`],
        ["Legionárske miesta", `${plan.foreignAfter} / 6`],
        ["Nedostupní pre zranenie", String(plan.injured)],
      ].map(([label, value]) => <div key={label} className="bg-surface p-3"><dt className="text-xs text-muted">{label}</dt><dd className="mt-2 font-bold text-primary">{value}</dd></div>)}
    </dl>
    <div className="mt-4 text-sm leading-6" role="status">
      {plan.unpaidWagesEUR > 0 ? <p className="text-accent-light">Najprv vyrovnaj mzdové nedoplatky: {formatBudget(plan.unpaidWagesEUR)}. <Link className="underline" href="/hra/financie">Financie</Link></p>
        : plan.available >= target ? <p className="text-success">Cieľ je splnený už teraz. <Link className="underline" href="/hra/taktika">Priprav taktiku</Link>.</p>
        : !plan.complete ? <p className="text-accent-light">Pri aktuálnych pravidlách a financiách je dosiahnuteľných najviac {plan.reachable} z {target} hráčov. Zváž nižší cieľ, návrat zranených alebo <Link className="underline" href="/hra/akademia">akadémiu</Link>.</p>
        : <p className="text-success">Cieľ je finančne dosiahnuteľný. Po každom podpise sa plán prepočíta.</p>}
    </div>
    <div className="mt-4 border-y border-line py-4">
      <h3 className="text-sm font-bold text-primary">Obsadenie pozícií po podpisoch</h3>
      <dl className="mt-3 grid grid-cols-5 gap-2 text-center">
        {plan.positions.map(({position,count}) => <div key={position} className="bg-surface p-2"><dt className="text-xs text-muted">{position}</dt><dd className={count ? "font-bold text-primary" : "font-bold text-accent-light"}>{count}</dd></div>)}
      </dl>
      <p className="mt-2 text-xs text-muted">Hráč s viacerými prirodzenými pozíciami sa započíta pri každej z nich; nejde o hotovú základnú päťku.</p>
    </div>
    {plan.available >= 5 && <div className="mt-4 flex flex-wrap items-center gap-3">
      <button type="button" className="button-secondary" disabled={pending} onClick={repair}>{pending ? "UKLADÁM…" : "ZOSTAVIŤ NOMINÁCIU A ROTÁCIU"}</button>
      <Link href="/hra/zapasy" className="text-sm font-bold text-primary underline">Zápasové centrum</Link>
    </div>}
    {message && <p role="status" className="mt-3 text-sm text-success">{message}</p>}
    {failure && <p role="alert" className="mt-3 text-sm text-accent-light">{failure}</p>}
    {plan.candidates.length > 0 && <>
      <p className="mt-4 text-xs leading-6 text-muted">Plán minimalizuje celkovú cenu, nie kvalitu alebo vyváženosť pozícií. OVR je dostupný herný odhad.</p>
      <ul className="mt-3 divide-y divide-line">
        {plan.candidates.map(item => {
          const player = visiblePlayer(career, item.player);
          return <li key={player.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0 flex-1"><Link className="font-bold text-primary hover:underline" href={`/hra/hraci/${player.id}`}>{player.fullName}</Link>
              <p className="mt-1 text-xs text-muted">{player.positions.join(" / ") || "Pozícia neoverená"} · OVR {player.overallRating} · {item.foreign ? "Legionárske miesto" : "Domáci"}</p>
              <p className="mt-1 text-xs text-muted">Podpis {formatBudget(item.feeEUR)} · {formatBudget(item.monthlyWageEUR)} / mes. · celkom {formatBudget(item.totalCostEUR)}</p></div>
            <SigningControl player={player} career={career} onSigned={onSigned} />
          </li>;
        })}
      </ul>
    </>}
  </section>;
}
