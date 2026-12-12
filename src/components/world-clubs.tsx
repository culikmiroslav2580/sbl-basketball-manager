"use client";
import { visiblePlayer } from "../lib/scouting";
import { useState } from "react";
import { findClub, formatBudget } from "../data/clubs";
import { resolveCatalogPlayer } from "../lib/players/generation";
import { CLUB_UPGRADES } from "../data/club-upgrades";
import type { CampaignCareer } from "../lib/career-state";
import { MANAGERS } from "../lib/ai-manager";
import { upgradeLevel } from "../lib/club-bonuses";
import { financialSummary } from "../lib/players/economy";
import { currentProfile, instanceId } from "../lib/players/instances";
import { allContracts } from "../lib/players/contract-history";
import { preseasonCompetition } from "../lib/competition/preseason";
import { leagueScores } from "../lib/competition/league-state";
import { playerStatistics } from "../lib/competition/statistics";
import { TACTICS_OPTIONS, type TacticsPlan } from "../lib/tactics";

export function WorldClubs({ career }: { career: CampaignCareer }) {
  const [selected, setSelected] = useState(career.clubId);
  const own = selected === career.clubId;
  const team = own ? career : career.world?.clubs.find(club => club.clubId === selected);
  const ai = career.world?.clubs.find(club => club.clubId === selected);
  if (!team) return null;
  const finance = financialSummary(team);
  const roster = team.contracts.flatMap(contract => {
    const source = resolveCatalogPlayer(contract.playerId);
    return source ? [{ contract, player: !own && source.generated ? visiblePlayer(career,source) : currentProfile(source, contract.instance) }] : [];
  });
  const average = roster.length ? Math.round(roster.reduce((sum, row) => sum + row.player.overallRating, 0) / roster.length) : null;
  const preparation = preseasonCompetition(career.clubId, career.season, career.simulation?.results ?? [], career.world?.games).games;
  const teamGames = [...preparation, ...leagueScores(career).map(game => ({ ...game, source: "league" as const }))]
    .filter(game => game.homeId === selected || game.awayId === selected);
  const statistics = new Map(playerStatistics(career, "all").filter(row => row.clubId === selected).map(row => [row.id, row]));
  const roles = Object.entries(team.tactics?.starters ?? {});
  const settings = team.tactics?.settings;
  const labels = (key: keyof TacticsPlan["settings"]) => TACTICS_OPTIONS[key].find(option => option.value === settings?.[key])?.label;
  return <section className="game-panel mt-6 p-5 sm:p-7" aria-labelledby="world-clubs-title">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h2 id="world-clubs-title" className="text-2xl font-extrabold uppercase text-white">Kluby v kariére</h2>
      <label className="max-w-full text-xs font-bold text-muted">Zobraziť klub
        <select className="mt-2 block max-w-full border border-line bg-surface px-3 py-2 text-sm text-primary" value={selected} onChange={event => setSelected(event.target.value)}>
          {[career, ...(career.world?.clubs ?? [])].map(club => <option key={club.clubId} value={club.clubId}>{findClub(club.clubId)?.name}</option>)}
        </select>
      </label>
    </div>
    <h3 className="mt-5 text-lg font-bold text-primary">{ai ? MANAGERS[ai.manager.archetype][0] : "Tvoja herná súpiska"}</h3>
    {ai && <p className="mt-2 text-xs leading-6 text-muted">{MANAGERS[ai.manager.archetype][1]} Tolerancia rizika {ai.manager.risk} / 100.</p>}
    <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
      {[["Priemerné OVR", average ?? "—"], ["Energia tímu", `${ai?.teamEnergy ?? career.calendar.teamEnergy} / 99`],
        ["Hotovosť", formatBudget(team.budgetEur)], ["Mesačné mzdy", formatBudget(finance.monthlyPayrollEUR)]].map(([label, value]) =>
        <div key={label} className="border border-line bg-surface p-3"><dt className="text-xs text-muted">{label}</dt><dd className="mt-2 font-bold text-primary">{value}</dd></div>)}
    </dl>
    {settings && <p className="mt-5 text-xs leading-6 text-muted">Tempo {labels("tempo")} · Útok {labels("offense")} · Obrana {labels("defense")} · Intenzita {labels("intensity")}</p>}
    <ul className="mt-4 divide-y divide-line">
      {roster.map(({ contract, player }) => {
        const role = roles.find(([, id]) => id === player.id)?.[0];
        const totals = statistics.get(contract.instance?.id ?? instanceId(career.careerId, selected, player.id));
        return <li key={player.id} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
          <span className="font-bold text-primary">{player.fullName}</span>
          <span className="text-muted">{role ? `Základ · ${role}` : team.confirmedMatchday.includes(player.id) ? "Lavička" : "Mimo nominácie"} · {!own && player.generated?"odhad ":""}OVR {player.overallRating} · energia {contract.fitness}{totals && ` · ${totals.games} záp. · ${totals.points} bodov`}</span>
        </li>;
      })}
    </ul>
    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <details className="border border-line p-3"><summary className="cursor-pointer text-sm font-bold text-primary">História nákupov</summary>
        <ul className="mt-3 space-y-2 text-xs text-muted">{team.transactions.map(t => <li key={`${t.playerId}:${t.date}`}>{allContracts(team).find(c => c.playerId === t.playerId && t.date === c.signedAt)?.fullName} · {formatBudget(t.amountEUR)} · {t.date.slice(0, 10)}</li>)}</ul>
      </details>
      <details className="border border-line p-3"><summary className="cursor-pointer text-sm font-bold text-primary">Infraštruktúra a výsledky</summary>
        <ul className="mt-3 space-y-1 text-xs text-muted">{CLUB_UPGRADES.map(u => <li key={u.id}>{u.name} · stupeň {upgradeLevel(team.development, u.id)}</li>)}</ul>
        <ul className="mt-3 space-y-1 text-xs text-muted">{teamGames.slice(-5).reverse().map(game => <li key={game.id}>{game.source === "league" ? "Liga · " : "Príprava · "}{findClub(game.homeId)?.name} {game.homeScore} : {game.awayScore} {findClub(game.awayId)?.name}{game.source === "model" ? " · starší model" : ""}</li>)}</ul>
      </details>
    </div>
  </section>;
}
