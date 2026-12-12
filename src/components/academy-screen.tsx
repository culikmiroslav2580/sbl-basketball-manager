"use client";

import Link from "next/link";
import { useState } from "react";
import { ACADEMY } from "../data/youth-academy";
import { formatBudget } from "../data/clubs";
import {
  TRAINING_INTENSITIES,
  TRAINING_PLANS,
  type TrainingIntensity,
  type TrainingPlan,
} from "../data/player-development";
import type { CampaignCareer } from "../lib/career-state";
import {
  academyReturn,
  graduatePlayer,
  graduationQuote,
} from "../lib/academy-graduation";
import { mutateCareer } from "../lib/career";
import { gameDateLabel } from "../lib/game-calendar";
import { instanceOverall } from "../lib/players/instances";
import { playerAge } from "../lib/players/lifecycle-age";
import {
  activeScouts,
  latest,
  levels,
  orderReport,
  visiblePotential,
} from "../lib/scouting";
import {
  academyCosts,
  academyFunded,
  academyLevel,
  academyReadiness,
  academyRoster,
  assignAcademyTraining,
  operatingCost,
} from "../lib/youth-academy";
import { ClubUpgrades } from "./club-upgrades";

const field =
  "mt-1 min-h-11 w-full min-w-0 border border-line bg-surface px-2 text-sm text-primary";

export function AcademyScreen({ career }: { career: CampaignCareer }) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [selected, select] = useState("");
  const level = academyLevel(career);
  const day = career.calendar.day;
  const balance = academyReturn(career, day);
  const roster = academyRoster(career);
  const alumni = academyRoster(career, true).filter(
    (row) => row.left !== undefined,
  );
  const scoutId = activeScouts(career).find(
    ([id]) =>
      !career.scouting?.tasks.some((t) => t.scoutId === id && !t.report),
  )?.[0];
  const construction = (career.development?.purchases ?? [])
    .filter((p) => p.upgradeId === "academy")
    .reduce((sum, p) => sum + p.costEUR, 0);

  async function save(change: (career: CampaignCareer) => CampaignCareer) {
    setPending(true);
    try {
      await mutateCareer(career, change);
      setNotice("Uložené.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Zápis zlyhal.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header className="arena-hero arena-backdrop p-5 sm:p-8">
        <p className="eyebrow text-primary-light">Rozvoj klubu</p>
        <h1 className="my-3 text-4xl font-black uppercase text-white">
          Mládežnícka akadémia
        </h1>
        <dl className="grid gap-3 text-sm text-muted sm:grid-cols-3">
          <div>
            <dt>Úroveň a kapacita</dt>
            <dd className="font-bold text-white">
              {level} / 5 · {roster.length} /{" "}
              {ACADEMY.capacities[level - 1] ?? 0} talentov
            </dd>
          </div>
          <div>
            <dt>Prevádzka každých {ACADEMY.operatingDays} dní</dt>
            <dd className="font-bold text-white">
              {formatBudget(operatingCost(level))} ·{" "}
              {academyFunded(career.academy, day)
                ? "Uhradená"
                : level
                  ? "Čaká na úhradu"
                  : "Neaktívna"}
            </dd>
          </div>
          <div>
            <dt>Doterajšie výdavky</dt>
            <dd className="font-bold text-white">
              Výstavba {formatBudget(construction)} · prevádzka{" "}
              {formatBudget(academyCosts(career))}
            </dd>
          </div>
        </dl>
      </header>
      <section className="game-panel mt-5 p-4 sm:p-6">
        <h2 className="text-xl font-extrabold text-white">Výsledky akadémie</h2>
        <dl className="mt-3 grid gap-3 text-sm text-muted sm:grid-cols-3">
          <div>
            <dt>Podpísaní / prijatí</dt>
            <dd className="font-bold text-white">
              {balance.graduates} / {roster.length + alumni.length}
            </dd>
          </div>
          <div>
            <dt>Odchovanci v A-mužstve</dt>
            <dd className="font-bold text-white">
              {career.contracts.filter((row) => row.academyOrigin).length}
            </dd>
          </div>
          <div>
            <dt>Čistá návratnosť</dt>
            <dd className="font-bold text-white">
              {formatBudget(balance.net)}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-muted">
          Z {balance.sales} predajov po poplatkoch{" "}
          {formatBudget(balance.proceeds)}. Bilancia zahŕňa výstavbu, prevádzku,
          reporty k odchovancom a náklady na ich profesionálne zmluvy vrátane
          vzniknutých miezd.
        </p>
      </section>
      <ClubUpgrades career={career} only="academy" />
      <section className="game-panel mt-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-white">Talenty</h2>
          <Link className="text-sm font-bold text-primary" href="/hra/skauting">
            Skautská kancelária →
          </Link>
        </div>
        <p className="mt-2 text-sm text-muted">
          Nový ročník prijíma talenty do voľných miest. Pripravenosť sa hodnotí
          od {ACADEMY.readyAge} rokov a OVR {ACADEMY.readyOverall}. Pobyt končí
          v {ACADEMY.exitAge} rokoch.
        </p>
        {roster.length === 0 && (
          <p className="mt-4 text-sm text-muted">
            Po vybudovaní a úhrade prevádzky prídu prví hráči pri posune
            kalendára.
          </p>
        )}
        <p role="status" className="text-sm text-accent-light">
          {pending ? "Ukladá sa…" : notice}
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {roster.map(({ profile, instance, injuryStatus, fitness }) => {
            const progress = instance.development?.training;
            const assignment = progress?.assignment ?? {
              plan: "balanced",
              intensity: "medium",
            };
            const quote = graduationQuote(career, profile.id, day);
            const ready = academyReadiness(profile, instance, day);
            const [, low, high] = visiblePotential(career, profile);
            const report = latest(career, profile.id);
            const task = career.scouting?.tasks.find(
              (t) => t.playerId === profile.id && !t.report,
            );
            const history = progress?.milestones
              .filter((row, i, rows) => i === 0 || row[2] !== rows[i - 1][2])
              .slice(-5);
            return (
              <article
                key={profile.id}
                className="min-w-0 border border-line bg-surface p-4 text-sm text-muted"
              >
                <h3 className="text-lg font-bold text-white">
                  {profile.fullName}
                </h3>
                <p>
                  Fiktívny hráč · {profile.nationality} ·{" "}
                  {playerAge(profile, day).age} rokov ·{" "}
                  {profile.positions.join(" / ")}
                </p>
                <p className="my-2 font-bold text-primary">
                  {ready ? "Pripravený na A-mužstvo" : "Vo vývoji"} · OVR{" "}
                  {instanceOverall(instance)}
                </p>
                <p>
                  Potenciál {low}–{high} ·{" "}
                  {report
                    ? `report z ${gameDateLabel(report.due)}`
                    : "hrubý odhad"}
                </p>
                <p>
                  Kondícia {fitness} / 99 ·{" "}
                  {injuryStatus === "injured" ? "Zranený" : "Zdravý"}
                </p>
                <details className="my-2">
                  <summary className="cursor-pointer">
                    Vývoj OVR od nástupu · {instance.baseOVR} →{" "}
                    {instanceOverall(instance)}
                  </summary>
                  {history?.map(([on, , ovr]) => (
                    <p key={on}>
                      {gameDateLabel(on)} · {ovr} OVR
                    </p>
                  ))}
                </details>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label>
                    Tréningový plán
                    <select
                      className={field}
                      disabled={pending}
                      value={assignment.plan}
                      onChange={(event) => {
                        const plan = event.currentTarget.value as TrainingPlan;
                        void save((c) =>
                          assignAcademyTraining(c, profile.id, {
                            ...assignment,
                            plan,
                          }),
                        );
                      }}
                    >
                      {Object.entries(TRAINING_PLANS).map(([id, plan]) => (
                        <option key={id} value={id}>
                          {plan.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Intenzita
                    <select
                      className={field}
                      disabled={pending}
                      value={assignment.intensity}
                      onChange={(event) => {
                        const intensity = event.currentTarget
                          .value as TrainingIntensity;
                        void save((c) =>
                          assignAcademyTraining(c, profile.id, {
                            ...assignment,
                            intensity,
                          }),
                        );
                      }}
                    >
                      {Object.entries(TRAINING_INTENSITIES).map(
                        ([id, item]) => (
                          <option key={id} value={id}>
                            {item.label}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
                {task ? (
                  <p className="mt-2">
                    Report bude hotový {gameDateLabel(task.due)}.
                  </p>
                ) : (
                  scoutId && (
                    <button
                      className="button-secondary mt-3"
                      disabled={pending}
                      onClick={() =>
                        save((c) =>
                          orderReport(
                            c,
                            profile.id,
                            scoutId,
                            0,
                            c.calendar.day,
                          ),
                        )
                      }
                    >
                      Základný report · {formatBudget(levels[0].cost)}
                    </button>
                  )
                )}
                {ready &&
                  quote &&
                  (selected === profile.id ? (
                    <div className="mt-3 border-t border-line pt-3">
                      <p>
                        {quote.terms.contractMonths} mesiacov ·{" "}
                        {formatBudget(quote.terms.monthlyWageEUR)} mesačne ·
                        podpisový bonus{" "}
                        {formatBudget(quote.terms.signingFeeEUR)}
                      </p>
                      <p>
                        Potrebné disponibilné prostriedky{" "}
                        {formatBudget(quote.cost)}. Podpis uvoľní miesto v
                        akadémii.
                      </p>
                      {quote.reasons.map((reason) => (
                        <p key={reason} className="text-accent-light">
                          {reason}
                        </p>
                      ))}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          className="button-primary"
                          disabled={pending || !quote.allowed}
                          onClick={() =>
                            save((c) =>
                              graduatePlayer(c, profile.id, c.calendar.day),
                            )
                          }
                        >
                          Potvrdiť podpis
                        </button>
                        <button
                          className="button-secondary"
                          disabled={pending}
                          onClick={() => select("")}
                        >
                          Zavrieť ponuku
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      className="button-primary mt-3"
                      disabled={pending}
                      onClick={() => select(profile.id)}
                    >
                      Profesionálny kontrakt
                    </button>
                  ))}
              </article>
            );
          })}
        </div>
      </section>
      {!!alumni.length && (
        <section className="game-panel mt-5 p-4 sm:p-6">
          <h2 className="text-xl font-extrabold text-white">Ukončený pobyt</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            {alumni.map(({ profile, instance, left, graduated }) => (
              <li key={profile.id}>
                {graduated ? (
                  <Link
                    className="font-bold text-primary"
                    href={`/hra/hraci/${profile.id}`}
                  >
                    {profile.fullName}
                  </Link>
                ) : (
                  profile.fullName
                )}{" "}
                · {graduated ? "Postup do A-mužstva" : "Odchod bez zmluvy"} ·
                OVR {instanceOverall(instance)} · {gameDateLabel(left!)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
