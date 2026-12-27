import Link from "next/link";
import { findClub } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import { gameDateLabel } from "../lib/game-calendar";
import { matchPreview } from "../lib/match-preview";
import { ClubLogo } from "./club-logo";

const decimal = (n: number | null) => n === null ? "—" : n.toLocaleString("sk-SK",{maximumFractionDigits:1});

export function MatchupAnalysis({career,opponentId}:{career:CampaignCareer;opponentId:string}) {
  const own = findClub(career.clubId), rival = findClub(opponentId);
  if (!own || !rival) return null;
  const preview = matchPreview(career,opponentId);
  const teams = [{club:own,form:preview.own},{club:rival,form:preview.opponent}];
  return <section className="game-panel matchup-analysis mt-6 p-4 sm:p-6" aria-labelledby="matchup-analysis-heading">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="matchup-analysis-heading" className="text-2xl font-extrabold text-white">Predzápasová analýza</h2>
      <Link href="/hra/tabulka" className="text-xs font-bold text-primary-light underline">Tabuľka a štatistiky</Link>
    </div>
    <p className="mt-1 text-xs text-muted">{preview.scope} · výsledky tejto kariéry vrátane kontumácií</p>
    <div className="matchup-analysis-grid mt-5">
      {teams.map(({club,form})=><div key={club.id} className="matchup-analysis-team">
        <div className="flex min-w-0 items-center gap-2"><ClubLogo club={club} variant="list" decorative />
          <div className="min-w-0"><h3 className="text-lg font-extrabold leading-tight text-white">{club.name}</h3>
            <p className="text-xs text-muted">{form.rank===null?"":`${form.rank}. miesto v lige · `}{form.played} záp.</p></div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <strong className="score-number text-2xl text-white">{form.wins} V · {form.losses} P</strong>
          <ul className="manager-form" aria-label={`Forma ${club.name}, od najstaršieho`}>
            {form.recent.length ? form.recent.map(row=><li key={row.id} data-win={row.win} title={`${row.scored}:${row.conceded}`}>{row.win?"V":"P"}</li>) : <li className="matchup-form-empty">—</li>}
          </ul>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
          <div><dt className="text-xs text-muted">Body / zápas</dt><dd className="score-number text-2xl text-primary">{decimal(form.pointsFor)}</dd></div>
          <div><dt className="text-xs text-muted">Inkasované / zápas</dt><dd className="score-number text-2xl text-primary">{decimal(form.pointsAgainst)}</dd></div>
        </dl>
      </div>)}
    </div>
    {preview.series && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-line bg-surface px-4 py-3"><strong>Stav série</strong><strong className="score-number text-2xl">{preview.series.own} : {preview.series.opponent}</strong><span className="text-xs text-muted">Na {preview.series.target} víťazstvá</span></div>}
    <div className="mt-4">
      <h3 className="font-bold text-white">Vzájomné zápasy</h3>
      {preview.headToHead.length ? <ul className="mt-2 divide-y divide-line">{preview.headToHead.map(row=><li key={row.id} className="flex justify-between gap-3 py-2 text-sm"><span className="text-muted">{gameDateLabel(row.day,{dateStyle:"medium"})}</span><strong className={row.win?"text-success":"text-accent-light"}>{row.scored} : {row.conceded} · {row.win?"V":"P"}</strong></li>)}</ul> : <p className="mt-2 text-xs text-muted">V tejto súťaži zatiaľ nemáte uložený vzájomný zápas.</p>}
    </div>
  </section>;
}
