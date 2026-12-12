"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { findClub, formatBudget } from "../data/clubs";
import { careerManager, manageCareers } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import { postseasonView, playoffLabels } from "../lib/competition/postseason";
import { gameDateLabel } from "../lib/game-calendar";
import type { ArchiveDirectory, ArchivedMatch, ArchiveManifest } from "../lib/storage/season-archive";
import { CareerScreen } from "./career-screen";
import { MatchViewer } from "./match-viewer";

const clubName = (id: string) => findClub(id)?.name ?? id;
const score = (game: ArchivedMatch["fixture"]) => `${clubName(game.homeId)} ${game.homeScore} : ${game.awayScore} ${clubName(game.awayId)}`;
const phase = { preparation: "Príprava", league: "Liga", ...playoffLabels };
const errorText = (error: unknown) => error instanceof Error ? error.message : "Históriu sa nepodarilo načítať.";

function HistoricMatch({ match, clubId, names }: { match: ArchivedMatch; clubId: string; names: ArchiveDirectory["playerNames"] }) {
  const { fixture, result, report } = match;
  const rows = "homePlayers" in result ? [result.homePlayers, result.awayPlayers]
    : "homeScore" in result ? [result.home, result.away] : [];
  const namesByTeam = new Map(Object.entries(names).map(([id, name]) => {
    const [, club, player] = JSON.parse(id) as string[];
    return [JSON.stringify([club, player]), name];
  }));
  return <section className="game-panel mt-4 p-4 sm:p-6" aria-label="Historický zápas">
    <h3 className="text-xl font-bold text-white">{score(fixture)}</h3>
    <p className="mt-2 text-sm text-muted">{gameDateLabel(fixture.day)} · {phase[fixture.phase as keyof typeof phase]}</p>
    {report ? <MatchViewer key={fixture.id} clubId={clubId} result={report} gameDay={fixture.day} /> :
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{rows.map((team, index) => {
        const id = index === 0 ? fixture.homeId : fixture.awayId;
        return <div key={id}><h4 className="font-bold">{clubName(id)}</h4><ul className="mt-2 text-sm text-muted">
          {team.map(([playerId, minutes, points]) => <li className="break-words" key={playerId}>{namesByTeam.get(JSON.stringify([id, playerId])) ?? playerId} · {minutes} min · {points} bodov</li>)}</ul></div>;
      })}</div>}
  </section>;
}

function ClubHistory({ career }: { career: CampaignCareer }) {
  const [seasons, setSeasons] = useState<ArchiveManifest[] | null>(null);
  const [selected, setSelected] = useState<{ manifest: ArchiveManifest; data: ArchiveDirectory } | null>(null);
  const [match, setMatch] = useState<ArchivedMatch | null>(null);
  const [filter, setFilter] = useState("club");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    careerManager.seasons(career.careerId).then(rows => { if (current) { setSeasons(rows); setError(""); } },
      error => { if (current) setError(errorText(error)); });
    return () => { current = false; };
  }, [career.careerId, career.revision]);
  const hasCompleted = !!postseasonView(career)?.champion;
  const attached = seasons?.some(archive => archive.identity.seasonId === career.season);

  async function archive() {
    setBusy(true); setError("");
    try {
      await manageCareers(manager => manager.archive(career));
      setSeasons(await careerManager.seasons(career.careerId));
    } catch (error) { setError(errorText(error)); }
    finally { setBusy(false); }
  }
  async function openSeason(manifest: ArchiveManifest) {
    setBusy(true); setError("");
    try {
      const data = await careerManager.season(career.careerId, manifest.identity.seasonId);
      if (!data) throw new Error("Archív sa nenašiel.");
      setSelected({ manifest, data }); setMatch(null);
    } catch (error) { setError(errorText(error)); }
    finally { setBusy(false); }
  }
  async function openMatch(id: string) {
    if (!selected || !id) { setMatch(null); return; }
    setBusy(true); setError("");
    try {
      const data = await careerManager.match(career.careerId, selected.manifest.identity.seasonId, id);
      if (!data) throw new Error("Zápas sa nenašiel.");
      setMatch(data);
    } catch (error) { setError(errorText(error)); }
    finally { setBusy(false); }
  }

  return <>
    <header className="arena-hero arena-backdrop p-5 sm:p-8"><h1 className="section-title text-white">História klubu</h1>
      <p className="mt-3 text-sm text-muted">{clubName(career.clubId)}</p></header>
    <section className="game-panel mt-5 p-4 sm:p-6">
      <h2 className="text-lg font-bold text-white">Aktuálny ročník {career.season}</h2>
      <Link href="/hra/sezona" className="button-secondary mt-3">Otvoriť aktuálnu sezónu</Link>
    </section>
    <section className="game-panel mt-5 p-4 sm:p-6">
      <h2 className="text-lg font-bold text-white">Ukončené hráčske kariéry</h2>
      {career.departed?.some(row => row.reason === "retired")
        ? <ul className="mt-3 divide-y divide-line">{career.departed.filter(row => row.reason === "retired").slice().reverse().map(({ contract, day }) => <li key={contract.instance?.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
          <Link className="font-bold text-primary underline" href={`/hra/hraci/${contract.playerId}`}>{contract.fullName}</Link><span className="text-muted">{gameDateLabel(day)}</span>
        </li>)}</ul>
        : <p className="mt-2 text-sm text-muted">V klube zatiaľ nikto neukončil hernú kariéru.</p>}
    </section>
    {error && <p role="alert" className="mt-4 text-sm text-accent-light">{error}</p>}
    <section className="game-panel mt-5 p-4 sm:p-6" aria-label="Archivované sezóny">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold text-white">Sezóny</h2>
        {hasCompleted && seasons && !attached && <button className="button-primary" type="button" disabled={busy} onClick={() => void archive()}>Archivovať sezónu {career.season}</button>}
      </div>
      {!seasons && !error && <p role="status" className="mt-3 text-sm text-muted">Načítavam sezóny…</p>}
      {seasons?.length === 0 && <p className="mt-3 text-sm text-muted">Zatiaľ nemáš archivovanú dokončenú sezónu.</p>}
      {seasons?.map(archive => <article key={archive.digest} className="mt-3 border border-line p-4">
        <h3 className="font-bold text-white">Sezóna {archive.identity.seasonId}</h3>
        <p className="mt-2 text-sm text-muted">{archive.summary.finalRank}. konečné miesto · Majster {clubName(archive.summary.champion)}</p>
        <p className="mt-2 text-sm text-muted">{archive.summary.matches} zápasov · Hotovosť {formatBudget(archive.summary.closingCash)}</p>
        <button type="button" className="button-secondary mt-3" disabled={busy}
          onClick={() => void openSeason(archive)}>Otvoriť sezónu {archive.identity.seasonId}</button>
      </article>)}
    </section>
    {selected && seasons?.some(archive => archive.digest === selected.manifest.digest) && <section className="game-panel mt-5 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-white">Sezóna {selected.manifest.identity.seasonId}</h2>
      <h3 className="mt-4 font-bold text-white">Konečná ligová tabuľka</h3>
      <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-muted"><th scope="col">#</th><th scope="col">Klub</th><th scope="col">Výhry</th><th scope="col">Prehry</th></tr></thead>
        <tbody>{selected.data.standings.map(row => <tr key={row.clubId} className="border-t border-line"><td className="py-2">{row.rank}</td>
          <th scope="row" className="px-2">{clubName(row.clubId)}</th><td>{row.wins}</td><td>{row.losses}</td></tr>)}</tbody>
      </table></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div><h3 className="font-bold text-white">Ocenenia</h3><ul className="mt-2 space-y-2 text-sm text-muted">
          {selected.data.history.awards.map(award => <li key={award.id}>{award.label} · {clubName(award.player.clubId)} · {selected.data.playerNames[award.player.id] ?? award.player.playerId}</li>)}</ul></div>
        <div><h3 className="font-bold text-white">Finančný súhrn</h3><ul className="mt-2 space-y-2 text-sm text-muted">
          {selected.data.finances.filter(row => row.clubId === career.clubId).map(row => <li key={row.clubId}>Príjmy {formatBudget(row.income)} · Výdavky {formatBudget(row.expenses)} · Disponibilné {formatBudget(row.uncommittedCashEUR)}</li>)}</ul></div>
      </div>
      <h3 className="mt-5 font-bold text-white">Historické zápasy</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="min-w-0 text-sm text-muted">Tímy
        <select className="mt-1 block w-full min-w-0 border border-line bg-surface p-2 text-primary" value={filter}
          onChange={event => { setFilter(event.target.value); setMatch(null); }} disabled={busy}>
          <option value="club">Zápasy môjho klubu</option><option value="all">Všetky zápasy</option>
        </select></label>
        <label className="min-w-0 text-sm text-muted">Zápas
          <select className="mt-1 block w-full min-w-0 border border-line bg-surface p-2 text-primary" value={match?.fixture.id ?? ""}
            onChange={event => void openMatch(event.target.value)} disabled={busy}>
            <option value="">Vyber zápas</option>
            {selected.data.matches.filter(row => filter === "all" || [row.homeId, row.awayId].includes(career.clubId))
              .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id)).map(row => <option key={row.id} value={row.id}>
                {gameDateLabel(row.day, { dateStyle: "short" })} · {score(row)}</option>)}
          </select></label>
      </div>
      {match && <HistoricMatch match={match} clubId={career.clubId} names={selected.data.playerNames} />}
    </section>}
  </>;
}

export function ClubHistoryScreen() {
  return <CareerScreen active="history">{career => <ClubHistory key={career.careerId} career={career} />}</CareerScreen>;
}
