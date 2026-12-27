"use client";

import Link from "next/link";
import { useState } from "react";
import { findClub, formatBudget } from "../data/clubs";
import { careerPlayerName } from "../lib/players/generation";
import { startNextSeason } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import { finalPlacements, seasonHistory } from "../lib/competition/season-history";
import { leagueStandings } from "../lib/competition/league-rules";
import { leagueScores } from "../lib/competition/league-state";
import { COMMERCIAL } from "../data/commercial";
import { offseason, seasonStart } from "../lib/competition/season-period";
import { financialLedgers } from "../lib/financial-ledger";
import { gameDateLabel } from "../lib/game-calendar";
import { contractEnd } from "../lib/payroll";
import { coachContractEnd } from "../lib/coaching-staff-state";
import { findStaff } from "../data/scouts";
import { activeLifecycleNotice } from "../lib/players/lifecycle";
import { instanceOverall } from "../lib/players/instances";
import { allContracts } from "../lib/players/contract-history";
import { ClubSeasonAnalytics } from "./club-season-analytics";
import { CalendarControls } from "./calendar-controls";
import { CareerScreen } from "./career-screen";

const clubName = (id: string) => findClub(id)?.name ?? id;
const signed = (value: number) => value > 0 ? `+${value}` : String(value);

function Season({ career }: { career: CampaignCareer }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const history = seasonHistory(career);
  const summer = offseason(career, career.calendar.day);
  const preparation = seasonStart(career);
  const [openingFans, openingReputation] = career.commercial?.openingAudience ?? [COMMERCIAL.initialFans, COMMERCIAL.initialReputation];
  const finalRank = history && finalPlacements(history, leagueStandings(leagueScores(career), career.standingsSeed ?? career.careerId))
    .find(row => row.clubId === career.clubId)?.rank;
  const books = financialLedgers(career);
  const entries = books.get(career.clubId)!.entries;
  const signedValue = (row: typeof entries[number]) => (row.direction === "income" ? 1 : -1) * row.amountEUR;
  const net = entries.reduce((sum, row) => sum + signedValue(row), 0);
  const transfers = entries.filter(row => row.category === "playerSale" || row.category === "transferFee")
    .reduce((sum, row) => sum + signedValue(row), 0);
  const progress = allContracts({ ...career, departed: career.departed?.filter(row => row.day > (career.seasonAccounting?.throughDay ?? 0)) }).flatMap(row => {
    if (!row.instance) return [];
    const current = instanceOverall(row.instance);
    const start = row.seasonOVR ?? row.instance.baseOVR;
    return [{ id: row.instance.id, name: row.fullName, delta: current - start, current }];
  }).sort((a,b) => b.delta - a.delta).slice(0,5);
  const retiring = career.contracts.filter(activeLifecycleNotice);
  const expiring = [
    ...career.contracts.map(row => ({ id: row.instance?.id ?? row.playerId, name: row.fullName, day: contractEnd(career, row, career.calendar.day) })),
    ...(career.staff?.hires ?? []).map(row => ({ id: row[0], name: findStaff(row[0])?.name ?? row[0], day: coachContractEnd(row) })),
  ].sort((a,b) => a.day - b.day).filter(row => row.day <= Math.max(preparation, career.calendar.day + 60));

  async function continueSeason() {
    setPending(true); setError("");
    try { await startNextSeason(career); setConfirm(false); }
    catch (error) { setError(error instanceof Error ? error.message : "Prechod sa nepodarilo uložiť."); }
    finally { setPending(false); }
  }
  return <>
    <header className="arena-hero arena-backdrop p-5 sm:p-8">
      <p className="eyebrow text-accent-light">{career.season} · {clubName(career.clubId)}</p>
      <h1 className="section-title mt-3 text-white">{history ? "Ukončenie sezóny" : summer ? "Letná prestávka" : "Aktuálna sezóna"}</h1>
      {summer ? <p className="mt-3 text-sm text-muted">Príprava začína {gameDateLabel(preparation)} · zostáva {preparation - career.calendar.day} dní.</p>
        : career.seasonOpening && <p className="mt-3 text-sm text-muted">Virtuálny rozpis simulovanej súťaže.</p>}
    </header>
    {error && <p role="alert" className="mt-4 text-sm text-accent-light">{error}</p>}
    {retiring.length > 0 && <section className="game-panel mt-5 p-4 sm:p-6">
      <h2 className="font-bold text-white">Možný koniec hráčskej kariéry</h2>
      <p className="mt-2 text-sm text-muted">Títo hráči zvažujú odchod po skončení zmluvy.</p>
      <ul className="mt-2 space-y-1 text-sm">{retiring.map(row => <li key={row.playerId}>
        <Link href={`/hra/hraci/${row.playerId}`} className="text-primary underline">{row.fullName}</Link>
      </li>)}</ul>
    </section>}
    {history && <>
      <section className="game-panel mt-5 p-4 sm:p-6" aria-label="Sezónny súhrn">
        <h2 className="text-xl font-bold text-white">Súhrn ročníka</h2>
        <p className="mt-3 text-sm text-muted">Majster {clubName(history.champion)} · {finalRank}. konečné miesto klubu · {history.wins} výhier a {history.losses} prehier vrátane prípravy.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><h3 className="font-bold text-white">Najlepší hráči klubu</h3><ul className="mt-2 text-sm text-muted">
            {history.ownLeaders.map(row => <li key={row.id}>{careerPlayerName(career,row.playerId)} · {row.points} bodov</li>)}</ul></div>
          <div><h3 className="font-bold text-white">Ocenenia</h3><ul className="mt-2 text-sm text-muted">
            {history.awards.map(row => <li key={row.id}>{row.label} · {careerPlayerName(career,row.player.playerId)}</li>)}</ul></div>
          <div><h3 className="font-bold text-white">Progres hráčov</h3><ul className="mt-2 text-sm text-muted">
            {progress.map(row => <li key={row.id}>{row.name} · OVR {row.current} ({signed(row.delta)})</li>)}</ul></div>
          <div><h3 className="font-bold text-white">Financie a fanúšikovia</h3>
            <p className="mt-2 text-sm text-muted">Bilancia {formatBudget(net)} · prestupová bilancia {formatBudget(transfers)} · hotovosť {formatBudget(career.budgetEur)}</p>
            {career.commercial && <p className="mt-2 text-sm text-muted">Fanúšikovia {openingFans} → {career.commercial.fans} · reputácia {openingReputation} → {career.commercial.reputation}</p>}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/hra/playoff" className="button-secondary">Pavúk a výsledky</Link>
          <Link href="/hra/historia" className="button-secondary">História klubu</Link>
          <button type="button" className="button-primary" disabled={pending || confirm} onClick={() => setConfirm(true)}>Pokračovať do ďalšej sezóny</button>
        </div>
        {confirm && <div className="mt-4 border border-line p-4" aria-label="Potvrdenie prechodu">
          <p className="text-sm text-muted">Dokončený ročník sa uloží do histórie. Nový ročník začne letnou prestávkou s prenesenou hotovosťou a záväzkami.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="button-primary" disabled={pending} onClick={() => void continueSeason()}>Potvrdiť prechod</button>
            <button type="button" className="button-secondary" disabled={pending} onClick={() => setConfirm(false)}>Späť</button>
          </div>
        </div>}
      </section>
    </>}
    {summer && <>
      <section className="game-panel mt-5 p-4 sm:p-6">
        <h2 className="text-lg font-bold text-white">Končiace kontrakty</h2>
        <p className="mt-2 text-sm text-muted">Výplaty, zmluvy a regenerácia pokračujú každý virtuálny deň. Individuálny tréning prebieha v ľahkom režime v pondelok a vo štvrtok.</p>
        {expiring.length ? <ul className="mt-3 space-y-2 text-sm text-muted">
          {expiring.map(row => <li key={row.id}>{row.name} · do {gameDateLabel(row.day)}</li>)}</ul>
          : <p className="mt-3 text-sm text-muted">V sledovanom období sa nekončí žiadny kontrakt.</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/hra/prestupy" className="button-secondary">Prestupy a predĺženia</Link>
          <Link href="/hra/supiska" className="button-secondary">Hráčsky trh</Link>
          <Link href="/hra/personal" className="button-secondary">Personál</Link>
          <Link href="/hra/klub" className="button-secondary">Klubové zázemie</Link>
        </div>
      </section>
      <CalendarControls career={career} />
    </>}
    <ClubSeasonAnalytics career={career}/>
    {!history && !summer && <section className="game-panel mt-5 p-4 sm:p-6">
      <p className="text-sm text-muted">Priebeh ročníka sleduj v zápasovom centre a v ligovej tabuľke.</p>
      <div className="mt-3 flex flex-wrap gap-3"><Link href="/hra/zapasy" className="button-primary">Zápasové centrum</Link>
        <Link href="/hra/tabulka" className="button-secondary">Ligová tabuľka</Link></div>
    </section>}
  </>;
}

export function SeasonScreen() {
  return <CareerScreen active="season">{career => <Season key={`${career.careerId}:${career.season}`} career={career} />}</CareerScreen>;
}
