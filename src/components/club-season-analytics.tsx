import Link from "next/link";
import { useState } from "react";
import { findClub } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import { clubSeasonGames, clubSeasonMetrics, seasonJourney, type ClubSeasonGame, type SeasonScope } from "../lib/competition/club-season-analytics";
import { gameDateLabel } from "../lib/game-calendar";

const decimal=(n:number|null)=>n===null?"—":n.toLocaleString("sk-SK",{maximumFractionDigits:1});
const scopes: {id:SeasonScope;label:string}[]=[{id:"all",label:"Celý ročník"},{id:"preparation",label:"Príprava"},{id:"league",label:"Liga"},{id:"postseason",label:"Play-in a play-off"}];
const score=(game:ClubSeasonGame)=>`${game.scored}:${game.conceded}`;
const opponent=(game:ClubSeasonGame)=>findClub(game.opponentId)?.name??"Súper";

export function ClubSeasonAnalytics({career}:{career:CampaignCareer}) {
  const [scope,setScope]=useState<SeasonScope>("all");
  const games=clubSeasonGames(career), journey=seasonJourney(career,games), stats=clubSeasonMetrics(games,scope);
  const limit=Math.max(1,...stats.form.filter(g=>!g.administrative).map(g=>Math.abs(g.scored-g.conceded)));
  return <section className="game-panel mt-5 p-4 sm:p-6" aria-labelledby="season-analytics-heading">
    <h2 id="season-analytics-heading" className="text-2xl font-extrabold text-white">Cesta sezónou</h2>
    <div className="season-journey mt-4">
      {[{label:"Príprava",played:journey.preparation.played,target:journey.preparationTarget,href:"/hra/zapasy",detail:`${journey.preparation.wins} V · ${journey.preparation.losses} P`},
        {label:"Základná časť",played:journey.regular.played,target:journey.regularTarget,href:"/hra/tabulka",detail:journey.regularRank?`${journey.regularRank}. miesto · ${journey.regularComplete?"Konečné poradie":"Priebežne"}`:"Zatiaľ bez výsledku"}].map(stage=><Link className="season-stage" href={stage.href} key={stage.label}><strong>{stage.label}</strong><span>{stage.played}/{stage.target} zápasov</span><div className="season-progress"><i style={{width:`${Math.min(100,stage.played/stage.target*100)}%`}}/></div><small>{stage.detail}</small></Link>)}
      <Link href="/hra/playoff" className="season-stage"><strong>Vyraďovacia časť</strong><span>{journey.postseason.status}</span><small>{journey.postseason.record.played} záp. · {journey.postseason.record.wins} V</small></Link>
    </div>
    {journey.qualification&&<p className="mt-3 text-xs text-muted">{journey.regularComplete?"Kvalifikácia":"Priebežná zóna"}: <strong className="text-primary">{journey.qualification}</strong></p>}
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="text-xl font-bold text-white">Výkony a klubové rekordy</h3>
      <nav className="mt-3 flex flex-wrap gap-2" aria-label="Rozsah klubových štatistík">{scopes.map(entry=><button type="button" className={entry.id===scope?"button-primary":"button-secondary"} aria-pressed={entry.id===scope} key={entry.id} onClick={()=>setScope(entry.id)}>{entry.label}</button>)}</nav>
      {!stats.record.played?<p className="mt-4 text-sm text-muted">V tomto rozsahu ešte nie sú výsledky. Rekordy vzniknú po prvom zápase.</p>:<>
        <div className="season-stats mt-4">
          {[["Výhry / prehry",`${stats.record.wins} / ${stats.record.losses}`],["Úspešnosť",`${decimal(stats.record.percentage)} %`],["Body / zápas",decimal(stats.pointsFor)],["Inkasované / zápas",decimal(stats.pointsAgainst)],["Domáce zápasy",`${stats.home.wins} V · ${stats.home.losses} P`],["Vonkajšie zápasy",`${stats.away.wins} V · ${stats.away.losses} P`]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}
        </div>
        <p className="mt-2 text-xs text-muted">Bilancia zahŕňa všetky uzavreté výsledky. Bodové priemery a rekordy vynechávajú kontumácie ({stats.administrative}).</p>
        <div className="mt-5">
          <h4 className="font-bold text-white">Forma · rozdiel skóre ({stats.form.length===1?"posledný zápas":`posledných ${stats.form.length} zápasov`})</h4>
          <div className="season-form-chart" aria-label="Rozdiel skóre za posledné zápasy">{stats.form.map(game=>{const diff=game.scored-game.conceded;return <div key={game.id} className="season-form-item" data-win={diff>0} title={`${opponent(game)} · ${score(game)}`}>
            <span className="season-form-value">{game.administrative?"K":diff>0?`+${diff}`:diff}</span><div className="season-form-track"><i data-side={diff>0?"win":"loss"} style={{height:`${game.administrative?0:Math.max(3,Math.abs(diff)/limit*50)}%`}}/></div><span className="season-form-team">{findClub(game.opponentId)?.initials??"?"}</span></div>})}</div>
          <details className="mt-3 border border-line p-3"><summary className="cursor-pointer text-xs font-bold text-primary-light">Výsledky posledných zápasov</summary><ul className="mt-2 divide-y divide-line">{[...stats.form].reverse().map(game=><li key={game.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><div><p className="text-sm font-bold text-white">{opponent(game)} <span className="font-normal text-muted">· {game.home?"Doma":"Vonku"}</span></p><p className="text-xs text-muted">{gameDateLabel(game.day,{dateStyle:"short"})}{game.administrative?" · Kontumácia":""}</p></div><strong className={game.scored>game.conceded?"text-success":"text-accent-light"}>{score(game)}</strong></li>)}</ul></details>
          <p className="mt-2 text-xs text-muted">Aktuálne: {stats.currentStreak}× {stats.currentWin?"výhra":"prehra"} · najdlhšia víťazná séria {stats.longestWins} · najdlhšia séria prehier {stats.longestLosses}</p>
        </div>
        <div className="season-records mt-4">
          <div><p>Najvyššie víťazstvo</p><strong>{stats.strongest?score(stats.strongest):"—"}</strong>{stats.strongest&&<small>proti {opponent(stats.strongest)} · {gameDateLabel(stats.strongest.day,{dateStyle:"short"})}</small>}</div>
          <div><p>Najviac bodov tímu</p><strong>{stats.bestScore?stats.bestScore.scored:"—"}</strong>{stats.bestScore&&<small>proti {opponent(stats.bestScore)} · {score(stats.bestScore)}</small>}</div>
          <div><p>Najlepší individuálny výkon v bodoch</p><strong>{stats.scorer?`${stats.scorer.points} b.`:"—"}</strong>{stats.scorer&&<small>{stats.scorer.name} · proti {opponent(stats.scorer.game)}</small>}</div>
        </div>
      </>}
    </div>
  </section>;
}
