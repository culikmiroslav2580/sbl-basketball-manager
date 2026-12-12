"use client";
import Link from "next/link";
import { academyRoster } from "../lib/youth-academy";
import { useState } from "react";
import { formatBudget as euro } from "../data/clubs";
import { scouts, findScout, scoutSlots } from "../data/scouts";
import { mutateCareer } from "../lib/career";
import type { CampaignCareer as Career } from "../lib/career-state";
import {
  coachContractEnd,
  allStaffContracts,
} from "../lib/coaching-staff-state";
import { gameDateLabel as date } from "../lib/game-calendar";
import { financialSummary } from "../lib/players/economy";
import { careerCatalog, resolveCatalogPlayer } from "../lib/players/generation";
import { attributeLabels } from "../lib/players/labels";
import { marketCatalog } from "../lib/players/market-rounds";
import { EMPTY_FILTERS, searchPlayers } from "../lib/players/search";
import { ATTRIBUTE_KEYS, POSITIONS, type Player } from "../lib/players/types";
import { resolvePotential } from "../lib/players/potential";
import {
  acknowledge,
  activeScouts,
  duration,
  hireScout,
  latest,
  levels,
  orderReport,
  taskCosts,
  unread,
  visiblePlayer,
  watch,
} from "../lib/scouting";

const panel = "game-panel mt-5 min-w-0 p-4 sm:p-6";
const field =
  "mt-1 min-h-11 w-full min-w-0 border border-line bg-surface px-2 text-sm text-primary";
const title = "text-xl font-extrabold text-white";
const grid = "mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3";
function useAction(career: Career) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  async function save(change: (c: Career) => Career) {
    setPending(true);
    try {
      await mutateCareer(career, change);
      setMessage("Uložené.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Zápis zlyhal.");
    } finally {
      setPending(false);
    }
  }
  return {
    save,
    pending,
    status: (
      <p role="status" className="text-sm text-accent-light">
        {pending ? "Ukladá sa…" : message}
      </p>
    ),
  };
}

export function ScoutControls({
  career,
  player,
}: {
  career: Career;
  player: Player;
}) {
  const { save, pending, status } = useAction(career);
  const item = career.scouting?.shortlist.find((w) => w.playerId === player.id);
  const task = latest(career, player.id);
  const active = activeScouts(career);
  const [selected, select] = useState("");
  const [level, setLevel] = useState(0);
  const scout = findScout(selected || active[0]?.[0]);
  const assigned = career.scouting?.tasks.find(
    (t) => !t.report && t.playerId === player.id,
  );
  const owned = career.contracts.some((c) => c.playerId === player.id);
  return (
    <section className={panel}>
      <Link href="/hra/skauting" className="eyebrow text-primary-light">
        Skautská kancelária →
      </Link>
      <p className="my-3 text-sm text-muted">
        {owned
          ? "Vlastná inštancia · aktuálne schopnosti sú známe. "
          : player.generated
            ? "OVR a atribúty sú odhady. "
            : "Verejné údaje. "}
        {task
          ? levels[task.level].name + " · " + date(task.due)
          : "Bez reportu"}
        {!owned &&
          player.generated &&
          ` · neistota OVR ±${task?.report?.margin ?? 12}`}
        . Potenciál nezaručuje výsledný rozvoj.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {assigned ? (
          <p>Report bude hotový {date(assigned.due)}.</p>
        ) : scout ? (
          <>
            <label>
              Skaut
              <select
                className={field}
                value={scout.id}
                onChange={(e) => select(e.target.value)}
              >
                {active.map(([id]) => (
                  <option key={id} value={id}>
                    {findScout(id)?.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Úroveň
              <select
                className={field}
                value={level}
                onChange={(e) => setLevel(+e.target.value)}
              >
                {levels.map((l, i) => (
                  <option key={i} value={i}>
                    {l.name} · {duration(career, scout, i)} dní
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button-primary"
              disabled={pending}
              onClick={() =>
                save((c) =>
                  orderReport(c, player.id, scout.id, level, c.calendar.day),
                )
              }
            >
              Objednať report · {euro(levels[level].cost)}
            </button>
          </>
        ) : (
          <Link className="button-secondary" href="/hra/skauting">
            Najprv podpíš skauta
          </Link>
        )}
        {!item && (
          <button
            className="button-secondary"
            disabled={pending}
            onClick={() => save((c) => watch(c, player.id))}
          >
            Pridať medzi sledovaných
          </button>
        )}
      </div>
      {status}
    </section>
  );
}

export function ScoutingScreen({ career }: { career: Career }) {
  const { save, pending, status } = useAction(career);
  const finance = financialSummary(career);
  const active = activeScouts(career);
  const [filters, set] = useState(EMPTY_FILTERS);
  const tasks = career.scouting?.tasks ?? [];
  const list = career.scouting?.shortlist ?? [];
  const players = marketCatalog(
    career,
    careerCatalog(career).filter((p) => list.some((w) => w.playerId === p.id)),
  ).map((p) => visiblePlayer(career, p));
  const priority = new Map(list.map((row) => [row.playerId, row.priority]));
  const results = searchPlayers(players, [], filters, career).sort(
    (a, b) => priority.get(b.id)! - priority.get(a.id)!,
  );
  const terms = allStaffContracts(career.staff).filter((row) =>
    findScout(row[0]),
  );
  const lookup = (id: string) => resolveCatalogPlayer(id) ?? academyRoster(career,true).find(row=>row.profile.id === id)?.profile;
  const name = (id: string) => (
    <Link
      className="font-bold text-primary hover:underline"
      href={id.startsWith("youth1:") ? "/hra/akademia" : `/hra/hraci/${id}`}
    >
      {lookup(id)?.fullName} →
    </Link>
  );
  return (
    <div className="text-sm leading-6 text-muted">
      <header className="arena-hero arena-backdrop p-5 sm:p-8">
        <p className="eyebrow text-primary-light">
          Skautská kancelária · {active.length} / {scoutSlots} miesta
        </p>
        <h1 className="my-3 text-4xl font-black uppercase text-white">
          Skauting
        </h1>
        <p>
          Reporty spolu {euro(taskCosts(career))} · podpisy{" "}
          {euro(terms.reduce((n, r) => n + r[1], 0))} · skauti mesačne{" "}
          {euro(active.reduce((n, r) => n + r[2], 0))}
        </p>
        <p>
          Mzdy celého personálu {euro(finance.staffMonthlyPayrollEUR)} /{" "}
          {euro(finance.staffMonthlyCapacityEUR)} · voľné{" "}
          {euro(finance.uncommittedCashEUR)}
        </p>
        <Link className="button-primary mt-4" href="/hra/supiska">
          Vybrať hráča na trhu →
        </Link>
      </header>
      <section className={panel}>
        <h2 className={title}>Skautská sieť</h2>
        <p>
          Každý skaut zvládne jednu úlohu naraz. Objednaj ju na profile hráča.
          Úlohy musia skončiť pred vypršaním zmluvy.
        </p>
        {active.map((row) => {
          const job = tasks.find((t) => !t.report && t.scoutId === row[0]);
          return (
            <div key={row[0]} className="mt-3 border-l-2 border-primary pl-3">
              <strong className="text-white">
                {findScout(row[0])?.name} · {findScout(row[0])?.specialty} ·{" "}
                {euro(row[2])} / mes. · do {date(coachContractEnd(row))}
              </strong>
              <p>
                {job ? (
                  <>
                    {name(job.playerId)} · {levels[job.level].name} ·{" "}
                    {date(job.start)} – {date(job.due)} · {euro(job.cost)}
                  </>
                ) : (
                  "Voľný na pozorovanie"
                )}
              </p>
            </div>
          );
        })}
        <details className="mt-4">
          <summary className="cursor-pointer font-bold text-primary">
            Dostupní skauti · fiktívne postavy
          </summary>
          <div className={grid}>
            {scouts
              .filter((s) => !active.some((r) => r[0] === s.id))
              .map((s) => (
                <article
                  key={s.id}
                  className="border border-line bg-surface p-4"
                >
                  <h3 className="font-bold text-white">
                    {s.name} · {s.specialty}
                  </h3>
                  <p>
                    Schopnosti {s.ability} · potenciál {s.insight}
                    <br />
                    Analytika {s.analysis} · rýchlosť {s.speed}
                  </p>
                  <p>
                    {euro(s.monthlyWageEUR)} / mes. · {s.contractMonths}{" "}
                    mesiacov
                  </p>
                  <button
                    disabled={pending || active.length >= scoutSlots}
                    className="button-secondary mt-3"
                    onClick={() =>
                      save((c) => hireScout(c, s.id, c.calendar.day))
                    }
                  >
                    Podpísať · {euro(s.signingFeeEUR)}
                  </button>
                </article>
              ))}
          </div>
        </details>
        {status}
      </section>
      <section id="reporty" className={panel}>
        <h2 className={title}>Dokončené reporty</h2>
        {!!unread(career) && (
          <button
            disabled={pending}
            className="button-secondary my-3"
            onClick={() => save(acknowledge)}
          >
            Označiť ako prečítané
          </button>
        )}
        {!tasks.some((t) => t.report) && <p>Zatiaľ bez hodnotení.</p>}
        {tasks
          .slice()
          .sort((a, b) => b.due - a.due)
          .map((t) => {
            const r = t.report;
            if (!r) return null;
            const skills = ATTRIBUTE_KEYS.map((key, i) => ({
              key,
              value: r.attributes[i],
            }))
              .filter((x) => x.key !== "potential")
              .sort((a, b) => b.value - a.value);
            const player = lookup(t.playerId);
            const average = (...keys: (typeof ATTRIBUTE_KEYS)[number][]) =>
              keys.reduce(
                (sum, key) => sum + r.attributes[ATTRIBUTE_KEYS.indexOf(key)],
                0,
              ) / keys.length;
            const tacticalFit = [
              {
                label: "Tvorba hry",
                rating: average("passing", "ballHandling", "basketballIQ"),
              },
              {
                label: "Obrana",
                rating: average(
                  "perimeterDefense",
                  "interiorDefense",
                  "rebounding",
                ),
              },
              {
                label: "Streľba",
                rating: average(
                  "twoPointShooting",
                  "threePointShooting",
                  "freeThrows",
                ),
              },
            ].sort((a, b) => b.rating - a.rating)[0].label;
            const skill = (i: number) => attributeLabels[skills.at(i)!.key];
            return (
              <article className="border-t border-line py-4" key={t.id}>
                {name(t.playerId)} · {date(t.due)} ·{" "}
                {findScout(t.scoutId)?.name} · {levels[t.level].name} ·{" "}
                {euro(t.cost)}
                <p className="text-white">
                  OVR {r.overall}
                  {r.margin > 0 && ` ±${r.margin}`} · potenciál {r.low}–{r.high}{" "}
                  · katalógová cena {euro(r.price)}
                </p>
                {t.level > 0 && (
                  <p>
                    Prednosť · {skill(0)} / Slabina · {skill(-1)} · vek pri
                    hodnotení {r.age ?? "neznámy"}
                  </p>
                )}
                {t.level === 2 && (
                  <div>
                    <p>
                      Taktické zameranie podľa odhadov · {tacticalFit}
                      {player?.generated && ` · ${player.generated.archetype}`}.
                    </p>
                    <p>
                      {r.age === null
                        ? "Vekové riziko nemožno posúdiť."
                        : r.age >= 34
                          ? "Modelové vekové riziko je zvýšené."
                          : "Modelové vekové riziko je nízke."}
                    </p>
                    <p>
                      {(r.low + r.high) / 2 - r.overall >= 12
                        ? "Možný výnimočný rast – preveriť pred podpisom."
                        : "Vyberaj podľa okamžitého prínosu."}{" "}
                      Cena za bod odhadu OVR{" "}
                      {euro(Math.round(r.price / r.overall))}.
                    </p>
                  </div>
                )}
              </article>
            );
          })}
      </section>
      <section className={panel}>
        <h2 className={title}>Sledovaní hráči · porovnanie odhadov</h2>
        {!list.length ? (
          <p>Na profile hráča ho pridaj medzi sledovaných.</p>
        ) : (
          <>
            <div className={grid}>
              <label>
                Pozícia
                <select
                  className={field}
                  value={filters.position}
                  onChange={(e) =>
                    set({ ...filters, position: e.target.value })
                  }
                >
                  <option value="">Všetky</option>
                  {POSITIONS.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Pôvod
                <select
                  className={field}
                  value={filters.origin}
                  onChange={(e) => set({ ...filters, origin: e.target.value })}
                >
                  <option value="">Všetci</option>
                  <option value="original">Pôvodní</option>
                  <option value="generated">Fiktívni</option>
                </select>
              </label>
              {(
                ["maxAge", "maxValue", "minOverall", "minPotential"] as const
              ).map((key, i) => (
                <label key={key}>
                  {
                    [
                      "Vek do",
                      "Cena do (€)",
                      "OVR od",
                      "Horný odhad potenciálu od",
                    ][i]
                  }
                  <input
                    type="number"
                    min="0"
                    className={field}
                    value={filters[key]}
                    onChange={(e) => set({ ...filters, [key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className={grid}>
              {results.map((p) => {
                const w = list.find((row) => row.playerId === p.id)!;
                const [, low, high] = resolvePotential(p);
                const market = career.contracts.find((c) => c.playerId === p.id)
                  ?.market?.history;
                return (
                  <form
                    className="min-w-0 border border-line bg-surface p-4"
                    key={p.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      save((c) =>
                        watch(
                          c,
                          p.id,
                          String(data.get("note")),
                          Number(data.get("priority")),
                        ),
                      );
                    }}
                  >
                    {name(p.id)} · {p.positions.join("/")}
                    <p>
                      {p.generated
                        ? "Fiktívny hráč · " + p.generated.archetype
                        : "Pôvodný katalóg"}{" "}
                      ·{" "}
                      {latest(career, p.id)
                        ? date(latest(career, p.id)!.due)
                        : "Bez reportu"}
                    </p>
                    <p className="text-white">
                      {p.generated ? "Odhad OVR" : "OVR"} {p.overallRating} ·
                      potenciál {low}–{high}
                    </p>
                    <p>Hodnota {euro(p.marketValueEUR)}</p>
                    <details>
                      <summary className="cursor-pointer text-primary">
                        Vývoj hodnoty
                      </summary>
                      {(market?.length ? market : w.prices).map(
                        ([day, price]) => (
                          <p key={day}>
                            {date(day)} · {euro(price)}
                          </p>
                        ),
                      )}
                    </details>
                    <label>
                      Priorita
                      <select
                        name="priority"
                        defaultValue={w.priority}
                        className={field}
                      >
                        <option value={1}>Nízka</option>
                        <option value={2}>Stredná</option>
                        <option value={3}>Vysoká</option>
                      </select>
                    </label>
                    <label>
                      Poznámka
                      <textarea
                        className={field}
                        name="note"
                        maxLength={500}
                        defaultValue={w.note}
                      />
                    </label>
                    <button disabled={pending} className="button-secondary">
                      Uložiť
                    </button>
                    <button
                      disabled={pending}
                      className="ml-3 text-accent-light"
                      type="button"
                      onClick={() => save((c) => watch(c, p.id, "", 0))}
                    >
                      Odobrať
                    </button>
                  </form>
                );
              })}
            </div>
            {status}
          </>
        )}
      </section>
    </div>
  );
}
