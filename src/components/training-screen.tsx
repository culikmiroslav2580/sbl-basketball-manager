"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import Link from "next/link";
import { DEFAULT_TRAINING, DEVELOPMENT_CONFIG, TRAINABLE_ATTRIBUTES, TRAINING_INTENSITIES, TRAINING_PLANS } from "../data/player-development";
import { resolveContractPlayer } from "../lib/players/generation";
import type { CampaignCareer } from "../lib/career-state";
import { dispatchCareerCommand } from "../lib/career";
import { instanceAttribute, instanceOverall } from "../lib/players/instances";
import { attributeLabels } from "../lib/players/labels";
import { trainingFacilities } from "../lib/players/training";
import { validAssignment, type TrainingAssignment } from "../lib/players/training-state";
import { ATTRIBUTE_KEYS } from "../lib/players/types";
import { CoachingBenefits } from "./coaching-benefits";
import { TrainingPlanner } from "./training-planner";
import { DevelopmentHistory } from "./development-history";

const number = new Intl.NumberFormat("sk-SK", { maximumFractionDigits: 1 });
const xpLabel = (units = 0) => number.format(units / DEVELOPMENT_CONFIG.xpPrecision);

function TrainingForm({ label, button, assignment, bulk, disabled, save }: {
  label: string;
  button: string;
  assignment?: TrainingAssignment;
  bulk?: boolean;
  disabled: boolean;
  save: (assignment: TrainingAssignment | null) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = { plan: data.get("plan"), intensity: data.get("intensity") };
    if (next.plan === "") save(null);
    else if (validAssignment(next)) save(next);
  }
  return <form aria-label={label} onSubmit={submit}
    className="grid items-end gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
    <label className="min-w-0 text-xs font-bold text-primary">Plán
      <select name="plan" defaultValue={assignment?.plan ?? (bulk ? DEFAULT_TRAINING.plan : "")} disabled={disabled}
        className="mt-2 block min-h-11 w-full rounded-sm border border-line bg-surface px-2 text-sm text-foreground">
        <option value="">Bez plánu</option>
        {Object.entries(TRAINING_PLANS).map(([id, plan]) => <option value={id} key={id}>{plan.label}</option>)}
      </select>
    </label>
    <label className="min-w-0 text-xs font-bold text-primary">Intenzita
      <select name="intensity" defaultValue={assignment?.intensity ?? DEFAULT_TRAINING.intensity} disabled={disabled}
        className="mt-2 block min-h-11 w-full rounded-sm border border-line bg-surface px-2 text-sm text-foreground">
        {Object.entries(TRAINING_INTENSITIES).map(([id, intensity]) => <option value={id} key={id}>{intensity.label}</option>)}
      </select>
    </label>
    <button type="submit" className={bulk ? "button-primary" : "button-secondary"} disabled={disabled}>{button}</button>
  </form>;
}

export function TrainingScreen({ career }: { career: CampaignCareer }) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const { xpBonus, energyDiscount } = trainingFacilities(career.development);
  const available = career.contracts.filter(contract => contract.instance);
  async function save(ids: string[], assignment: TrainingAssignment | null) {
    setPending(true);
    setStatus(null);
    try {
      await dispatchCareerCommand(career, {type:"setTrainingPlan", playerIds:ids, assignment});
      setStatus({ text: ids.length === 1 ? "Tréningový plán bol uložený." : "Plán bol uložený pre všetkých vybraných hráčov.", error: false });
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : "Tréning sa nepodarilo uložiť.", error: true });
    } finally {
      setPending(false);
    }
  }

  return <>
    <header className="mb-6">
      <h1 className="section-title">Individuálny tréning</h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">Trénuje sa v pondelok, utorok, štvrtok a piatok pri posune herného dňa. V deň zápasu sa atribútový tréning vynechá. Regenerácia obnovuje kondíciu bez tréningových XP.</p>
      <Link href="/hra/kalendar" className="mt-2 inline-flex min-h-11 items-center text-sm font-bold text-primary-light underline underline-offset-4">Otvoriť herný kalendár</Link>
    </header>
    {status && <p role={status.error ? "alert" : "status"} className={`mb-4 border border-line bg-surface p-3 text-sm ${status.error ? "text-accent-light" : "text-success"}`}>{status.text}</p>}
    <div className="mb-5"><CoachingBenefits staff={career.staff} training /></div>
    {!career.contracts.length ? <section className="game-panel p-5 sm:p-7">
      <h2 className="text-lg font-bold text-white">Súpiska je prázdna</h2>
      <Link href="/hra/supiska" className="button-primary mt-4">Prejsť na trh hráčov</Link>
    </section> : <>
      <TrainingPlanner career={career} pending={pending} onRecovery={ids=>void save(ids,{plan:"recovery",intensity:"low"})}/>
      <section className="game-panel p-5 sm:p-7">
        <h2 className="text-lg font-extrabold text-white">Hromadný tréning</h2>
        <p className="mt-2 mb-4 text-xs leading-6 text-muted">
          Trénerské centrum: +{number.format(xpBonus * 100)} % tréningových XP. Posilňovňa: −{number.format(energyDiscount * 100)} % spotreby pri tréningu.
        </p>
        <TrainingForm label="Hromadný tréning" button="Nastaviť všetkým" bulk disabled={pending || !available.length}
          save={assignment => void save(available.map(contract => contract.playerId), assignment)} />
      </section>
      <section aria-label="Tréningová súpiska" className="mt-5 grid gap-4 2xl:grid-cols-2">
        {career.contracts.map(contract => {
          const instance = contract.instance;
          const training = instance?.development?.training;
          const assignment = training?.assignment;
          const deltas = instance ? TRAINABLE_ATTRIBUTES.map(key => ({
            key, delta: instanceAttribute(instance, key) - instance.base[ATTRIBUTE_KEYS.indexOf(key)],
          })).filter(row => row.delta !== 0) : [];
          return <article key={contract.playerId} className="game-panel min-w-0 p-5 sm:p-6">
            <h2 className="text-lg font-extrabold text-white">{resolveContractPlayer(contract)
              ? <Link className="hover:underline" href={`/hra/hraci/${contract.playerId}`}>{contract.fullName}</Link> : contract.fullName}</h2>
            <dl className="my-4 grid grid-cols-2 gap-3 border-y border-line py-3 text-xs sm:grid-cols-4">
              {[
                ["OVR", instance ? instanceOverall(instance) : "—"],
                ["Kondícia", `${number.format(contract.fitness)} / 99`],
                ["Tréningové XP", xpLabel(training?.trainingXp)],
                ["Zápasové XP", xpLabel(training?.matchXp)],
              ].map(([label, value]) => <div key={label}>
                <dt className="text-muted">{label}</dt><dd className="mt-1 text-base font-bold text-primary">{value}</dd>
              </div>)}
            </dl>
            {instance ? <TrainingForm key={`${assignment?.plan}:${assignment?.intensity}`} label={`Tréning: ${contract.fullName}`} button="Uložiť plán"
              assignment={assignment} disabled={pending} save={plan => void save([contract.playerId], plan)} />
              : <p className="text-sm text-muted">Chýba počiatočný herný profil.</p>}
            <details className="mt-4 border-t border-line pt-3">
              <summary className="cursor-pointer text-sm font-bold text-primary">Atribútové zmeny a história rozvoja</summary>
              {deltas.length > 0 && <ul className="mt-3 flex flex-wrap gap-2 text-xs text-primary">{deltas.map(({ key, delta }) =>
                <li className="border border-line bg-surface px-2 py-1" key={key}>{attributeLabels[key]} {delta > 0 ? "+" : ""}{delta}</li>)}</ul>}
              <DevelopmentHistory milestones={training?.milestones} />
            </details>
          </article>;
        })}
      </section>
    </>}
  </>;
}
