import Link from "next/link";
import { formatBudget, type Club } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import { gameDate, gameDateLabel, MAX_ENERGY } from "../lib/game-calendar";
import { financialSummary } from "../lib/players/economy";
import { unread } from "../lib/scouting";
import { energySnapshot } from "../lib/simulation/energy";

export function CareerHud({ career, club, overview }: { career: CampaignCareer; club: Club; overview: boolean }) {
  const energy = energySnapshot(career).team;
  const reports = unread(career);
  const available = financialSummary(career).uncommittedCashEUR;

  return <header className="manager-hud" aria-label="Stav kariéry">
    <div className="manager-hud-identity">
      <span className="manager-caption">Sezóna {career.season}</span>
      <strong>{overview ? "Prehľad kariéry" : club.name}</strong>
    </div>
    <dl className="manager-hud-metrics">
      <div><dt>Herný dátum</dt><dd><div role={overview ? "region" : undefined} aria-label={overview ? "Herný čas" : undefined}>
        <time data-career-date dateTime={gameDate(career.calendar.day)} aria-live="polite">
          {gameDateLabel(career.calendar.day, { day: "numeric", month: "short", year: "numeric" })}
        </time>
      </div></dd></div>
      <div><dt>Disponibilné financie</dt><dd>
        <Link href="/hra/financie" className={available < 0 ? "text-accent-light" : "hover:underline"}>{formatBudget(available)}</Link>
      </dd></div>
      <div><dt>Energia tímu</dt><dd className="manager-energy">
        <span>{energy} / {MAX_ENERGY}</span>
        <meter aria-label="Energia tímu" min={0} max={MAX_ENERGY} value={energy} />
      </dd></div>
    </dl>
    {(reports > 0 || !overview) && <div className="manager-hud-actions">
      {reports > 0 && <Link className="manager-hud-notice" href="/hra/skauting#reporty">
        Nové skautské reporty <strong>{reports}</strong>
      </Link>}
      {!overview && <Link className="manager-hud-notice" href="/hra/zapasy">Zápasové centrum</Link>}
    </div>}
  </header>;
}
