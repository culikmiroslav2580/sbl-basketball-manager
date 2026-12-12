"use client";

import { useState } from "react";
import { careerManager } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import type { PlayerTotals } from "../lib/competition/statistics";
import { seasonHistory } from "../lib/competition/season-history";
import { gameDateLabel } from "../lib/game-calendar";
import { instanceOverall } from "../lib/players/instances";
import { attributeLabels } from "../lib/players/labels";
import { lifecycleLabel } from "../lib/players/lifecycle";
import { ATTRIBUTE_KEYS, type OwnedContract, type Player } from "../lib/players/types";

type SeasonLine = { season: string; stats?: PlayerTotals; awards: string[] };
const displayed = [
  ["games", "Zápasy"], ["minutes", "Minúty"], ["points", "Body"], ["rebounds", "Doskoky"],
  ["assists", "Asistencie"], ["steals", "Zisky"], ["blocks", "Bloky"], ["turnovers", "Straty"],
] as const;
const format = (number: number) => number.toLocaleString("sk-SK", { maximumFractionDigits: 1 });

export function PlayerLifecyclePanel({ career, contract, player, stats, departedDay }: {
  career: CampaignCareer; contract: OwnedContract; player: Player; stats?: PlayerTotals; departedDay?: number;
}) {
  const [results, setResults] = useState<{ revision: number; rows: SeasonLine[] }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const instance = contract.instance;
  const lifecycle = instance?.lifecycle;
  const day = departedDay ?? career.calendar.day;
  const rows = results?.revision === career.revision ? results.rows : undefined;
  const currentAwards = () => seasonHistory(career)?.awards.filter(award => award.player.id === instance?.id).map(award => award.label) ?? [];
  const last = lifecycle?.reviews.at(-1);
  const points = last && lifecycle && instance && last[0] < day
    ? [...lifecycle.reviews, [day, instanceOverall(instance), last[2]] as typeof last] : lifecycle?.reviews ?? [];

  async function loadHistory() {
    setPending(true);
    setError("");
    try {
      const summaries = await careerManager.seasons(career.careerId);
      const history: SeasonLine[] = [];
      for (const archive of summaries) {
        const season = archive.identity.seasonId;
        if (season === career.season) continue;
        const data = await careerManager.season(career.careerId, season);
        if (!data) throw new Error("Sezónny archív sa nenašiel.");
        const row = data.statistics.all.find(row => row.id === instance?.id);
        const awards = archive.summary.awards.filter(award => award.player.id === instance?.id).map(award => award.label);
        if (row || awards.length) history.push({ season, stats: row, awards });
      }
      history.push({ season: career.season, stats, awards: currentAwards() });
      setResults({ revision: career.revision, rows: history });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Históriu sa nepodarilo načítať."); }
    finally { setPending(false); }
  }

  return <section className="game-panel mt-5 p-4 sm:p-6">
    <h2 className="text-xl font-bold text-white">Životný cyklus hráča</h2>
    <p className="mt-2 text-sm text-muted">{lifecycleLabel(player, day)}{departedDay ? ` pri odchode ${gameDateLabel(day)}` : ""}</p>
    {lifecycle?.deferred !== undefined && <p className="mt-2 text-sm text-primary">Odchod do dôchodku bol odložený, aby mal klub dostupný hráčsky trh.</p>}
    {lifecycle?.notice !== undefined && departedDay === undefined && <p role="status" className="mt-2 text-sm text-accent-light">Hráč zvažuje ukončenie kariéry po vypršaní zmluvy. Plánuj náhradu.</p>}
    {points.length > 0 && <figure className="mt-4">
      <figcaption className="font-bold text-white">Dlhodobý vývoj OVR</figcaption>
      <ol className="mt-2 max-h-72 space-y-2 overflow-auto text-xs">{points.map(([date, ovr]) => <li key={date} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-2">
        <time className="text-muted">{gameDateLabel(date)}</time><span aria-hidden="true" className="h-2 bg-surface"><span className="block h-full bg-accent-light" style={{ width: `${ovr}%` }} /></span><strong>{ovr}</strong>
      </li>)}</ol>
    </figure>}
    {last && <p className="mt-4 break-words text-sm text-muted">Vekový regres atribútov · {last[2].flatMap((loss, index) => loss ? [`${attributeLabels[ATTRIBUTE_KEYS[index]]} −${loss}`] : []).join(", ") || "zatiaľ žiadny"}</p>}
    <div className="mt-4">
      <h3 className="font-bold text-white">Sezónne a kariérne štatistiky</h3>
      <button type="button" className="button-secondary mt-2" onClick={() => void loadHistory()} disabled={pending || !!rows}>{pending ? "Načítavam…" : "Načítať kariérne štatistiky"}</button>
      {error && <p role="alert" className="mt-2 text-sm text-accent-light">{error}</p>}
      {rows && <div className="mt-3 space-y-3 text-sm text-muted">
        <p><strong className="text-primary">Kariéra v klube</strong> · {displayed.map(([key,label]) => `${label} ${format(rows.reduce((sum, row) => sum + (row.stats?.[key] ?? 0), 0))}`).join(" · ")}</p>
        <ul className="space-y-2">{rows.map(row => <li key={row.season} className="border-t border-line pt-2">
          <strong className="text-primary">{row.season}</strong>{row.stats ? ` · ${displayed.map(([key,label]) => `${label} ${format(row.stats![key])}`).join(" · ")}` : " · bez odohraného zápasu"}
          {row.awards.length > 0 && <p>Ocenenia · {row.awards.join(", ")}</p>}
        </li>)}</ul>
      </div>}
    </div>
  </section>;
}
