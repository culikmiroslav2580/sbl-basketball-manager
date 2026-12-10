import Link from "next/link";
import { coachingEffects } from "../lib/coaching-effects";
import type { CoachingStaff } from "../lib/coaching-staff-state";

const percent = (value: number) => `${Math.round(value * 100)} %`;

export function CoachingBenefits({ staff, training = false }: { staff?: CoachingStaff; training?: boolean }) {
  const effects = coachingEffects(staff);
  const benefits = [
    { label: "Strelecká časť", value: effects.shootingXP, detail: `+${percent(effects.shootingXP)} XP` },
    { label: "Obrana a doskok", value: effects.defenseXP, detail: `+${percent(effects.defenseXP)} XP` },
    { label: "Doložení mladí hráči", value: effects.youthXP, detail: `+${percent(effects.youthXP)} XP` },
    { label: "Tréningová spotreba", value: effects.fatigueDiscount, detail: `−${percent(effects.fatigueDiscount)} kondície` },
    { label: "Fyzioterapia", value: effects.injuryProtection, detail: `+${effects.personalRecovery} kondície pri obnove, −${percent(effects.injuryProtection)} rizika a −${percent(effects.healing)} dĺžky absencie` },
    { label: "Príprava a morálka", value: effects.lossBuffer, detail: `+${effects.teamPreparation} energie tímu v zápasový deň, −${percent(effects.lossBuffer)} dopadu prehry na morálku` },
  ].filter(item => item.value > 0);
  return <section className="game-panel mt-5 p-5 sm:p-7" aria-label="Účinky personálu">
    <h2 className="text-lg font-extrabold text-white">Účinky personálu</h2>
    {benefits.length ? <><dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
      {benefits.map(benefit => <div key={benefit.label} className="border border-line bg-surface p-3">
        <dt className="text-muted">{benefit.label}</dt><dd className="mt-2 font-bold leading-6 text-primary">{benefit.detail}</dd>
      </div>)}
    </dl><p className="mt-3 text-xs leading-6 text-muted">Zobrazené sú účinky samotného personálu. Pri kombinácii s klubovým zázemím platia spoločné limity.</p></>
      : <p className="mt-3 text-sm text-muted">Platené pozície sú zatiaľ voľné.</p>}
    {training && <Link href="/hra/personal" className="mt-3 inline-flex min-h-11 items-center text-xs font-bold text-primary-light underline">Trénerský personál</Link>}
  </section>;
}
