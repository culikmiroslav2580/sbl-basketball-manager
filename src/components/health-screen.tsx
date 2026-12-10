import Link from "next/link";
import { INJURY_LEVELS, PLAYER_ROLES } from "../data/player-wellbeing";
import { playerCatalog } from "../data/players/catalog";
import type { CampaignCareer } from "../lib/career-state";
import { gameDateLabel } from "../lib/game-calendar";
import { cannotField } from "../lib/players/roster";
import { latestInjury, playerWellbeing, returning, unavailable } from "../lib/players/wellbeing-state";
import { healthLabel } from "./player-wellbeing";

const profiles = new Set(playerCatalog.map(player => player.id));

export function HealthScreen({ career }: { career: CampaignCareer }) {
  const day = career.calendar.day;
  const injured = career.contracts.filter(unavailable);
  const returningPlayers = career.contracts.filter(c => !unavailable(c) && returning(c, day));
  const history = career.contracts.flatMap(contract => playerWellbeing(contract)[7].map(injury => ({ contract, injury })))
    .sort((a, b) => b.injury[0] - a.injury[0]);
  return <>
    <header>
      <h1 className="section-title">Zdravotný prehľad</h1>
      <p className="mt-3 text-sm leading-7 text-muted">Zranenia a rekonvalescencia sú simulované herné udalosti. Stav hráčov sa mení s virtuálnym kalendárom.</p>
    </header>
    <section className="game-panel mt-6 p-5 sm:p-7" aria-label="Dostupnosť hráčov">
      <h2 className="text-xl font-extrabold text-white">Dostupnosť hráčov</h2>
      <p className="mt-2 text-sm text-muted">{injured.length} nedostupných · {returningPlayers.length} v postupnom návrate</p>
      {injured.length > 0 && cannotField(career.contracts, playerCatalog) && <p role="alert" className="mt-3 text-sm text-accent-light">Klub momentálne nemá legálnu nomináciu. Keď legálnej nominácii bránia zranenia, termín môžeš uzavrieť kontumáciou.</p>}
      <ul className="mt-3 divide-y divide-line">
        {[...injured, ...returningPlayers].map(contract => {
          const injury = latestInjury(contract);
          return <li key={contract.playerId} className="py-3 text-sm">
            {profiles.has(contract.playerId) ? <Link className="font-bold text-primary underline" href={`/hra/hraci/${contract.playerId}`}>{contract.fullName}</Link>
              : <strong className="text-primary">{contract.fullName}</strong>}
            <p className="mt-1 text-xs leading-6 text-muted">{healthLabel(contract, day)}
              {injury && !unavailable(contract) ? ` · plná záťaž od ${gameDateLabel(injury[1] + INJURY_LEVELS[injury[2]].returnDays, { dateStyle: "medium" })}` : ""}</p>
          </li>;
        })}
      </ul>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link className="button-secondary" href="/hra/zapasy">Otvoriť zápasové centrum</Link>
        <Link className="button-secondary" href="/hra/klub/regeneracia">Regeneračné centrum</Link>
      </div>
    </section>
    <section className="game-panel mt-5 p-5 sm:p-7">
      <h2 className="text-xl font-extrabold text-white">Posledné zranenia</h2>
      {history.length ? <ul className="mt-3 divide-y divide-line">{history.slice(0, 20).map(({ contract, injury: [date, , severity, source, missed] }) =>
        <li key={`${contract.playerId}:${date}`} className="py-3 text-sm text-primary">
          <strong>{contract.fullName}</strong>
          <p className="mt-1 text-xs leading-6 text-muted">{gameDateLabel(date)} · {INJURY_LEVELS[severity].label} · {source ? "Zápas" : "Tréning"} · Vynechané termíny: {missed}</p>
        </li>)}</ul> : <p className="mt-3 text-sm text-muted">Zatiaľ bez záznamov.</p>}
    </section>
    <section className="game-panel mt-5 p-5 sm:p-7">
      <h2 className="text-xl font-extrabold text-white">Očakávané roly</h2>
      <p className="mt-2 text-sm leading-6 text-muted">Roly vychádzajú z poradia OVR pri podpise v aktuálnej súpiske.</p>
      <ul className="mt-3 space-y-2 text-sm text-muted">{PLAYER_ROLES.map(role =>
        <li key={role.label}><strong className="text-primary">{role.label}</strong> · {role.minutes} min na zápas</li>)}</ul>
    </section>
  </>;
}
