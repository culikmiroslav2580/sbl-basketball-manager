"use client";
import { useState } from "react";
import Link from "next/link";
import { clubs, findClub, formatBudget } from "../data/clubs";
import { playerCatalog } from "../data/players/catalog";
import type { CampaignCareer } from "../lib/career-state";
import { mutateCareer } from "../lib/career";
import { gameDateLabel } from "../lib/game-calendar";
import { enterLeague, leagueScores, nextLeagueRound, seasonPhase } from "../lib/competition/league-state";
import { leagueFixtures, leagueStandings, phaseLabel, totalRounds } from "../lib/competition/league-rules";
import { preseasonCompetition } from "../lib/competition/preseason";
import { leaderboard, leaderMetrics, leaderValue, playerStatistics, type CompetitionFilter, type LeaderMetric } from "../lib/competition/statistics";
import { playoffLabels, postseasonView } from "../lib/competition/postseason";
import { leagueIncome } from "../lib/competition/league-validation";

const name = (id: string) => findClub(id)?.name ?? id;
const playerName = (id: string) => playerCatalog.find(player => player.id === id)?.fullName ?? id;
const number = (n: number) => n.toLocaleString("sk-SK", { maximumFractionDigits: 1 });

export function LeagueEntry({ career }: { career: CampaignCareer }) {
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  if (career.league || career.simulation?.results.length !== 20) return null;
  const placement = career.economy?.placement;
  const summary = preseasonCompetition(career.clubId, career.season, career.simulation.results, career.world?.games)
    .standings.find(row => row.club.id === career.clubId)!;
  return <section className="game-panel mt-6 p-5 sm:p-7">
    <h2 className="text-xl font-extrabold text-white">Príprava ukončená</h2>
    <p className="mt-3 text-sm text-muted">{summary.rank}. miesto · {summary.wins} výhier · {summary.losses} prehier
      {placement && ` · vyplatená odmena ${formatBudget(placement.amountEUR)}`}</p>
    {placement ? <button type="button" disabled={pending} className="button-primary mt-4" onClick={async () => {
      setPending(true); setError("");
      try { await mutateCareer(career, enterLeague); } catch (cause) { setError(cause instanceof Error ? cause.message : "Vstup do ligy zlyhal."); }
      finally { setPending(false); }
    }}>Vstúpiť do ligy</button> : <Link className="button-secondary mt-4" href="/hra/financie">Pripísať prípravnú odmenu</Link>}
    {error && <p role="alert" className="mt-3 text-sm text-accent-light">{error}</p>}
  </section>;
}

export function LeagueOverview({ career }: { career: CampaignCareer }) {
  if (!career.league) return <LeagueEntry career={career} />;
  const scores = leagueScores(career), standings = leagueStandings(scores, career.standingsSeed ?? career.careerId);
  const own = standings.find(row => row.clubId === career.clubId)!;
  const next = nextLeagueRound(career), round = next[0]?.round;
  const involvesClub = (f: { homeId: string; awayId: string }) => f.homeId === career.clubId || f.awayId === career.clubId;
  const fixture = leagueFixtures(career.season, career.league.startDay, career.league.finalSeeds)
    .find(f => f.round >= career.league!.nextRound && involvesClub(f));
  const recent = scores.filter(involvesClub).slice(-5).reverse();
  const post = postseasonView(career);
  const players = playerStatistics(career, "league"), played = new Map(standings.map(r => [r.clubId,r.played]));
  return <section className="game-panel mt-6 p-5 sm:p-7" aria-label="Ligový prehľad">
    <h2 className="text-2xl font-extrabold text-white">{post?.champion ? "Sezóna ukončená" : post ? playoffLabels[post.pending[0].stage] : phaseLabel[seasonPhase(career)]}</h2>
    <p className="mt-3 text-sm text-primary">{own.played ? own.rank + ". miesto" : "Pred prvým kolom"} · {own.played} / 30 zápasov · {own.wins} V / {own.losses} P</p>
    {round && <p className="mt-2 text-sm text-muted">{round}. kolo / {totalRounds} · {gameDateLabel(next[0].day)}{fixture?.round !== round && " · Voľné kolo"}</p>}
    {fixture && <p className="mt-2 text-sm text-primary">Najbližší súper · {name(fixture.homeId === career.clubId ? fixture.awayId : fixture.homeId)} · {gameDateLabel(fixture.day)}</p>}
    {recent.length > 0 && <ul aria-label="Posledných päť výsledkov" className="mt-4 flex flex-wrap gap-2">{recent.map(game => {
      const home = game.homeId === career.clubId;
      const ownScore = home ? game.homeScore : game.awayScore, otherScore = home ? game.awayScore : game.homeScore;
      return <li key={game.id} className="border border-line p-2 text-xs text-primary">{name(home ? game.awayId : game.homeId)} · <strong>{ownScore} : {otherScore}</strong></li>;
    })}</ul>}
    <ul className="mt-4 grid gap-2 sm:grid-cols-3">{(["points","rebounds","assists"] as const).map(metric => {
      const leader = leaderboard(players,metric,played)[0];
      return <li key={metric} className="border border-line p-3 text-xs text-muted">{leaderMetrics[metric]}<strong className="mt-2 block text-primary">{leader ? `${playerName(leader.playerId)} · ${name(leader.clubId)} · ${number(leaderValue(leader, metric))}` : "Čaká na kvalifikovanú vzorku"}</strong></li>;
    })}</ul>
    <div className="mt-4 flex flex-wrap gap-2"><Link className="button-secondary" href="/hra/tabulka">Tabuľka a ligové štatistiky</Link>{!round && <Link className="button-primary" href="/hra/playoff">Vyraďovacia časť</Link>}</div>
  </section>;
}

const tabs = ["Tabuľka", "Program", "Výsledky", "Hráčske štatistiky", "Tímové štatistiky"] as const;
export function LeagueCenter({ career }: { career: CampaignCareer }) {
  const [tab, setTab] = useState<typeof tabs[number]>("Tabuľka");
  const [scope, setScope] = useState<CompetitionFilter>("league"), [club, setClub] = useState("");
  const [metric, setMetric] = useState<LeaderMetric>("points");
  const league = career.league!;
  const scores = leagueScores(career), standings = leagueStandings(scores,career.standingsSeed ?? career.careerId);
  const preseason = preseasonCompetition(career.clubId,career.season,career.simulation?.results ?? [],career.world?.games);
  const ids = (a: string,b: string) => !club || a === club || b === club;
  const leagueGames = leagueFixtures(career.season,league.startDay,league.finalSeeds);
  const played = new Map(standings.map(row => [row.clubId,row.played]));
  const leaders = playerStatistics(career,scope).filter(row => !club || row.clubId === club);
  const ranked = scope === "league" ? leaderboard(leaders,metric,played) : [...leaders].sort((a,b) => leaderValue(b,metric)-leaderValue(a,metric));
  const post = postseasonView(career);
  const postScope = (f: {stage:string}) => scope === "all" || (f.stage === "play-in" ? scope === "play-in" : scope === "playoffs");
  const postResults = post?.played.filter(({fixture}) => postScope(fixture))
    .map(({fixture,game}) => ({...fixture,...game,label: `${playoffLabels[fixture.stage]} · ${fixture.round}. zápas`})) ?? [];
  const results = [...(scope === "all" || scope === "preseason" ? preseason.games.map(game => ({ ...game, label: `Príprava · ${game.stage}. kolo`, day: career.calendar.matchDays[game.stage - 1] })) : []),
    ...(scope === "all" || scope === "league" ? scores.map(game => ({ ...game, label: `Liga · ${game.round}. kolo` })) : []), ...postResults];
  const program = [...results, ...(scope !== "all" && scope !== "league" ? [] : leagueGames.filter(f => f.round >= league.nextRound)
    .map(f => ({ ...f,label: `Liga · ${f.round}. kolo`, homeScore:null, awayScore:null }))),
    ...post?.pending.filter(postScope).map(f => ({...f,label:playoffLabels[f.stage],homeScore:null,awayScore:null})) ?? []];
  const net = leagueIncome(career);
  return <div>
    <p className="eyebrow text-accent-light">TIPOS SBL · {career.season}</p>
    <h1 className="section-title mt-3">Ligová tabuľka</h1>
    <p className="mt-3 text-sm text-muted">{phaseLabel[seasonPhase(career)]} · Virtuálny herný rozpis</p>
    <nav aria-label="Ligové prehľady" className="mt-5 flex flex-wrap gap-2">{tabs.map(item => <button key={item} type="button" aria-pressed={tab === item}
      className={tab === item ? "button-primary" : "button-secondary"} onClick={() => setTab(item)}>{item}</button>)}</nav>
    <div className="mt-5 flex flex-wrap gap-4 text-xs text-muted">
      {tab !== "Tabuľka" && <div><label htmlFor="competition-filter">Súťaž</label><select id="competition-filter" className="ml-2 border border-line bg-panel p-2 text-primary" value={scope} onChange={event => setScope(event.target.value as CompetitionFilter)}><option value="league">Základná časť</option><option value="preseason">Príprava</option><option value="play-in">Play-in</option><option value="playoffs">Play-off</option><option value="all">Celá sezóna</option></select></div>}
      <div className="flex min-w-0 items-center"><label htmlFor="league-club-filter">Klub</label><select id="league-club-filter" className="ml-2 min-w-0 border border-line bg-panel p-2 text-primary" value={club} onChange={event => setClub(event.target.value)}><option value="">Všetky kluby</option>{clubs.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
    </div>
    {tab === "Tabuľka" && <div className="game-panel mt-5 overflow-x-auto"><table className="w-full min-w-235 text-left text-xs">
      <thead><tr>{["#", "Klub", "Z", "V", "P", "Body", "Za", "Proti", "+/−", "Úsp.", "Doma", "Vonku", "Forma", "Séria"].map(h => <th scope="col" key={h} className="p-3 text-muted">{h}</th>)}</tr></thead>
      <tbody>{standings.filter(row => !club || row.clubId === club).map(row => <tr key={row.clubId} className={`border-t border-line ${row.rank <= 6 ? "bg-success/10" : row.rank <= 10 ? "bg-brand/15" : "bg-accent/10"}`}>
        {[row.rank,name(row.clubId),row.played,row.wins,row.losses,row.points,row.scored,row.conceded,row.difference,`${number(row.percentage)} %`,
          `${row.homeWins}–${row.homeLosses}`,`${row.awayWins}–${row.awayLosses}`,row.form.join(" "),row.streak].map((cell,i) => <td key={i} className="whitespace-nowrap p-3 text-primary">{cell}</td>)}
      </tr>)}</tbody></table><p className="p-4 text-xs text-muted">1.–6. priame štvrťfinále · 7.–10. play-in · 11. koniec súťaže</p></div>}
    {(tab === "Program" || tab === "Výsledky") && <section className="game-panel mt-5 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-white">{tab}</h2>
      <ul className="mt-4 divide-y divide-line text-xs">
        {(tab === "Výsledky" ? [...results].reverse() : program).filter(row => ids(row.homeId,row.awayId)).map(row =>
          <li key={row.id} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr_auto]"><span className="text-muted">{gameDateLabel(row.day,{dateStyle:"medium"})} · {row.label}</span><strong className="text-primary">{name(row.homeId)} – {name(row.awayId)}</strong><span className="text-primary">{row.homeScore === null ? "Naplánované" : `${row.homeScore} : ${row.awayScore}`}</span></li>)}
      </ul>
      {tab === "Program" && !league.finalSeeds.length && (scope === "all" || scope === "league") && <p className="mt-3 text-xs text-muted">Záverečná fáza sa vygeneruje po 22. kole.</p>}
    </section>}
    {tab === "Hráčske štatistiky" && <section className="game-panel mt-5 p-4 sm:p-6">
      <label htmlFor="leaderboard-metric" className="text-xs text-muted">Metrika</label><select id="leaderboard-metric" className="ml-2 border border-line bg-panel p-2 text-xs text-primary" value={metric} onChange={event => setMetric(event.target.value as LeaderMetric)}>
        {Object.entries(leaderMetrics).map(([key,title]) => <option key={key} value={key}>{title}</option>)}</select>
      <p className="mt-3 text-xs text-muted">Ligoví lídri potrebujú aspoň tri zápasy a účasť v polovici zápasov svojho klubu. Pri streľbe aj aspoň 20 pokusov. Staršie AI zápisy z prípravy nemajú údaje o streľbe.</p>
      <ol className="mt-3 divide-y divide-line">{ranked.slice(0,40).map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
        <span className="text-primary">{playerName(row.playerId)} · {name(row.clubId)}</span><strong className="text-primary">{metric === "fg" && row.fg === null ? "—" : number(leaderValue(row,metric))}{metric === "fg" && row.fg !== null ? " %" : ""} · {row.games} záp.</strong></li>)}</ol>
    </section>}
    {tab === "Tímové štatistiky" && <section className="game-panel mt-5 divide-y divide-line p-4 sm:p-6">
      {standings.filter(row => !club || row.clubId === club).map(row => {
        const selected = results.filter(g => [g.homeId,g.awayId].includes(row.clubId));
        const games = selected.length;
        const points = selected.reduce((sum,g) => sum+(g.homeId === row.clubId ? g.homeScore : g.awayScore),0);
        const conceded = selected.reduce((sum,g) => sum+(g.homeId === row.clubId ? g.awayScore : g.homeScore),0);
        const wins = selected.filter(g => g.homeId === row.clubId ? g.homeScore > g.awayScore : g.awayScore > g.homeScore).length;
        return <article key={row.clubId} className="grid gap-2 py-4 text-sm sm:grid-cols-[1fr_auto]"><h2 className="font-bold text-white">{name(row.clubId)}</h2>
          <p className="text-muted">{games} záp. · {wins} V / {games-wins} P · {points} : {conceded}{scope === "league" && ` · čisté ligové príjmy ${formatBudget(net.get(row.clubId) ?? 0)}`}</p></article>;
      })}
    </section>}
  </div>;
}
