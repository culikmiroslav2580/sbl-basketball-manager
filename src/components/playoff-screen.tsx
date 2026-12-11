"use client";

import { useState } from "react";
import Link from "next/link";
import { findClub } from "../data/clubs";
import { playerCatalog } from "../data/players/catalog";
import type { CampaignCareer } from "../lib/career-state";
import { mutateCareer } from "../lib/career";
import { totalRounds } from "../lib/competition/league-rules";
import { eliminated, enterPostseason, playoffLabels, postseasonView } from "../lib/competition/postseason";
import { finishPostseason } from "../lib/competition/postseason-actions";
import { seasonHistory } from "../lib/competition/season-history";
import { gameDateLabel } from "../lib/game-calendar";
import { CalendarControls } from "./calendar-controls";
import { CareerScreen } from "./career-screen";
import { ClubLogo } from "./club-logo";

const clubName = (id: string) => findClub(id)?.name ?? id;
const playerName = (id: string) => playerCatalog.find(player => player.id === id)?.fullName ?? id;
const groups = ["play-in","quarterfinal","semifinal","final"] as const;
const bracketNames: Record<string,string> = {
  upper:"7. proti 8. · o siedme nasadenie", lower:"9. proti 10. · o postup", last:"O ôsme nasadenie",
  q1:"1–8", q2:"4–5", q3:"2–7", q4:"3–6", s1:"Vetva 1–8 a 4–5", s2:"Vetva 2–7 a 3–6", title:"O titul",
};
const decimal = (n: number) => n.toLocaleString("sk-SK",{maximumFractionDigits:2});

function Postseason({career}:{career: CampaignCareer}) {
  const view = postseasonView(career);
  const history = view?.champion ? seasonHistory(career) : null;
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  async function apply(transform: (state: CampaignCareer) => CampaignCareer) {
    setPending(true);
    setError("");
    try { await mutateCareer(career,transform); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Zmenu sa nepodarilo uložiť."); }
    finally { setPending(false); }
  }

  return <>
    <header className="arena-hero arena-backdrop p-6 sm:p-9">
      <span className="broadcast-label">VYRAĎOVACIA ČASŤ · {career.season}</span>
      <h1 className="section-title mt-4">{history ? "Vyhodnotenie sezóny" : "Cesta za titulom"}</h1>
      {history && <div className="mt-5 flex flex-wrap items-center gap-4">
        <ClubLogo club={findClub(history.champion)!} variant="detail" decorative />
        <div><p className="eyebrow text-accent-light">Majster ligy</p><p className="mt-2 text-3xl font-extrabold text-white">{clubName(history.champion)}</p>
          <p className="mt-2 text-sm text-subtle">Finalista · {clubName(history.runnerUp)} · 3. miesto · {clubName(history.third)}</p></div>
      </div>}
      {!view && (career.league?.nextRound === totalRounds + 1
        ? <button className="button-primary mt-5" type="button" disabled={pending} onClick={() => apply(enterPostseason)}>Otvoriť play-in a play-off</button>
        : <p className="mt-4 text-sm text-subtle">Pavúk sa otvorí po dokončení základnej časti.</p>)}
    </header>
    {error && <p role="alert" className="game-panel mt-4 p-4 text-accent-light">{error}</p>}
    {view && !history && <>
      {eliminated(view,career.clubId) && <p className="mt-5"><button type="button" className="button-primary" disabled={pending} onClick={() => apply(finishPostseason)}>Dosimulovať sezónu</button></p>}
      <CalendarControls career={career} disabled={pending} />
    </>}
    {history && <section className="game-panel mt-5 p-5 sm:p-7">
      <h2 className="text-xl font-extrabold text-white">Tvoj klub · {clubName(history.clubId)}</h2>
      <Link href="/hra/sezona" className="button-primary mt-4">Súhrn sezóny a pokračovanie</Link>
      <p className="mt-3 text-sm text-primary">{history.rank}. miesto po základnej časti · {history.reached ? playoffLabels[history.reached] : "Koniec po základnej časti"} · {history.wins} výhier a {history.losses} prehier vrátane prípravy</p>
      <h3 className="mt-5 font-bold text-white">Najproduktívnejší hráči klubu</h3>
      <ul className="mt-2 space-y-2 text-sm text-muted">{history.ownLeaders.map(row => <li key={row.id}>{playerName(row.playerId)} · {row.points} bodov · {row.games} zápasov</li>)}</ul>
      <h3 className="mt-5 font-bold text-white">Herné ocenenia sezóny</h3>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">{history.awards.map(award => <li key={award.id} className="border border-line bg-surface p-3 text-sm text-primary"><strong>{award.label}</strong><p className="mt-1 text-muted">{playerName(award.player.playerId)} · {clubName(award.player.clubId)} · {decimal(award.value)}</p></li>)}</ul>
      <p className="mt-3 text-xs leading-6 text-muted">MVP vyžaduje tri zápasy a účasť aspoň v polovici zápasov klubu v danej časti. Index je súčet bodov, doskokov, asistencií, ziskov a blokov mínus straty a nepremenené strely z hry, delený zápasmi.</p>
    </section>}
    {view && groups.map(stage => <section key={stage} className="mt-6" aria-label={playoffLabels[stage]}>
      <h2 className="text-xl font-extrabold uppercase text-white">{playoffLabels[stage]}</h2>
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        {view.series.filter(row => row.stage === stage).map(row => {
          const fixture = view.pending.find(f => f.seriesId === row.id);
          const own = row.teams.includes(career.clubId);
          const bracketName = bracketNames[row.id.split(":").at(-1)!];
          return <details key={row.id} className={`game-panel min-w-0 border p-4 ${own ? "border-accent" : "border-line"}`}>
            <summary className="cursor-pointer space-y-2 text-sm font-bold text-primary">
              <span className="text-xs text-muted">{bracketName} · {own ? "Tvoj klub · " : ""}{row.wins.join(" : ")} · {row.winner ? "Ukončené" : row.target === 1 ? "Jeden zápas" : `Na ${row.target} víťazstvá`}</span>
              {row.teams.map(team => <span key={team} className="flex items-center gap-2">
                <ClubLogo club={findClub(team)!} variant="list" decorative />
                <span className="min-w-0 break-words">{view.rank.get(team)}. {clubName(team)}{row.winner === team && <small className="ml-1 text-success">{stage === "final" ? "Majster" : "Postupuje"}</small>}</span>
              </span>)}
            </summary>
            {row.winner && <p className="mt-2 text-xs text-muted">{clubName(row.teams.find(team => team !== row.winner)!)} · {row.id.endsWith(":upper") ? "Druhý zápas play-in" : stage === "final" ? "Finalista" : "Vyradený"}</p>}
            {fixture && <p className="mt-3 text-xs text-primary">{gameDateLabel(fixture.day)} · Doma {clubName(fixture.homeId)} · Vonku {clubName(fixture.awayId)}</p>}
            <ol className="mt-2 space-y-2 text-xs text-muted">{row.games.map(({fixture,game}) => <li key={fixture.id}>{gameDateLabel(fixture.day,{dateStyle:"short"})} · {clubName(fixture.homeId)} {game.homeScore} : {game.awayScore} {clubName(fixture.awayId)}</li>)}</ol>
            {fixture && own && <Link className="button-secondary mt-3" href="/hra/zapasy">Do zápasového centra</Link>}
          </details>;
        })}
        {!view.series.some(row => row.stage === stage) && <p className="text-sm text-muted">Dvojice určí predchádzajúca fáza.</p>}
      </div>
    </section>)}
  </>;
}

export function PlayoffScreen() {
  return <CareerScreen active="playoffs">{career => <Postseason key={career.careerId} career={career} />}</CareerScreen>;
}
