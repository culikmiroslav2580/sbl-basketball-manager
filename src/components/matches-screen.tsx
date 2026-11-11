"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { findClub } from "../data/clubs";
import { playerCatalog } from "../data/players/catalog";
import { mutateCareer } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import { matchReadiness, playNextMatch } from "../lib/simulation/campaign";
import { MATCH_CONFIG } from "../lib/simulation/energy";
import type { MatchResult } from "../lib/simulation/types";
import { ClubLogo } from "./club-logo";
import { CareerScreen } from "./career-screen";

function timeLabel(timestamp: number) { return new Intl.DateTimeFormat("sk-SK", { dateStyle: "short", timeStyle: "short" }).format(timestamp); }
function waitLabel(milliseconds: number) {
  const minutes = Math.max(0, Math.ceil(milliseconds / 60000));
  return minutes ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : "Pripravené";
}
function EnergyBar({ value, label }: { value: number; label: string }) {
  return <div><div className="flex justify-between gap-3 text-xs"><span className="text-muted">{label}</span><strong className="text-primary">{value} / 99</strong></div><div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={99} aria-valuenow={value} className="mt-2 h-1.5 bg-line"><div className={`h-full ${value < 35 ? "bg-accent" : "bg-brand"}`} style={{ width: `${value / 99 * 100}%` }} /></div></div>;
}
function Report({ result, clubName }: { result: MatchResult; clubName: string }) {
  return <section className="game-panel mt-6 p-5 sm:p-7" aria-label="Zápis posledného zápasu"><p className="eyebrow text-accent-light">HERNÝ VÝSLEDOK · {timeLabel(result.playedAt)}</p><h2 className="mt-3 text-3xl font-extrabold uppercase text-primary">{result.ownScore > result.opponentScore ? "Víťazstvo" : "Prehra"}</h2><div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-y border-line bg-background/50 px-3 py-6"><div className="text-center"><p className="text-xs font-extrabold text-primary">{clubName}</p><strong className="score-number mt-3 block text-6xl text-white sm:text-8xl">{result.ownScore}</strong></div><div className="text-center"><span className="broadcast-label">KONIEC</span><p className="mt-2 text-[10px] text-muted">{result.duration} MIN</p></div><div className="text-center"><p className="text-xs font-extrabold text-primary">{findClub(result.opponentClubId)?.name}</p><strong className="score-number mt-3 block text-6xl text-white sm:text-8xl">{result.opponentScore}</strong></div></div><p className="mt-3 text-xs leading-6 text-muted">{result.duration} minút · {result.home ? "Doma" : "Vonku"} · Energia tímu {result.teamEnergyBefore} → {result.teamEnergyAfter}. Toto sú simulované herné štatistiky, nie reálne výsledky športovcov.</p><div className="mt-5 flex flex-wrap gap-2">{result.periods.map((period, index) => <div key={index} className="bg-surface p-3 text-center"><p className="text-[10px] text-muted">{period.label}</p><p className="mt-1 text-sm font-bold text-primary">{period.own} : {period.opponent}</p></div>)}</div>
    <div className="mt-6 space-y-3">{result.players.map(player => <div key={player.playerId} className="border-t border-line pt-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-sm font-bold text-primary">{player.fullName}</h3><span className="text-xs text-muted">{Number(player.minutes.toFixed(1))} min · Energia {player.energyBefore} → {player.energyAfter}</span></div><p className="mt-2 text-xs leading-6 text-muted">{player.points} bodov · {player.rebounds} doskokov · {player.assists} asistencií · {player.turnovers} strát · {player.steals} ziskov · {player.blocks} blokov<br />2B {player.twoMade}/{player.twoAttempted} · 3B {player.threeMade}/{player.threeAttempted} · TH {player.freeMade}/{player.freeAttempted}</p></div>)}</div>
    <p className="mt-5 text-[10px] text-muted">Model {result.engineVersion} · Katalóg {result.catalogVersion}. Odohraný zápas sa nedá opakovať.</p>
  </section>;
}
function Matches({ career, clubName }: { career: CampaignCareer; clubName: string }) {
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 1000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  const ready = matchReadiness(career, playerCatalog, now);
  const results = career.simulation?.results ?? [];
  const report = results.find(result => result.fixtureId === selected) ?? results[results.length - 1];
  const weightedEnergy = ready.validation && ready.validation.totalMinutes > 0 ? Math.round(Object.entries(ready.validation.playerMinutes).reduce((sum, [id, minutes]) => sum + (ready.energy.players[id] ?? 0) * minutes, 0) / ready.validation.totalMinutes) : null;
  const earliest = Math.max(ready.energy.cooldownUntil, now + Math.max(0, MATCH_CONFIG.minimumTeamEnergy - ready.energy.team) * MATCH_CONFIG.recoveryPointMs);
  async function play(playedAt: number) {
    if (!ready.fixture || pending) return;
    const fixtureId = ready.fixture.fixtureId;
    setPending(true); setError(""); setNotice("");
    try {
      await mutateCareer(career, current => playNextMatch(current, fixtureId, playerCatalog, playedAt));
      setSelected(fixtureId); setNow(playedAt); setNotice("Zápas bol odohraný a uložený. Energia hráčov aj tímu bola odpočítaná.");
    } catch (cause) { setError(cause instanceof DOMException ? "Výsledok sa nepodarilo uložiť. Skontroluj miesto a povolenia úložiska. Energia ani história sa nezmenili." : cause instanceof Error ? cause.message : "Zápas sa nepodarilo uložiť. Výsledok ani energia sa nezmenili."); }
    finally { setPending(false); }
  }
  return <>
    <header><p className="eyebrow text-accent-light">PRÍPRAVNÁ SÉRIA · {career.season}</p><h1 className="section-title mt-3">Zápasy a energia</h1><p className="mt-3 text-sm leading-7 text-muted">{clubName} · {results.length} / {MATCH_CONFIG.seriesMatches} odohraných. Prvá verzia lokálnej simulácie, oddelená od budúcej ligovej tabuľky.</p></header>
    <section className="mt-6 grid gap-4 sm:grid-cols-3" aria-label="Pripravenosť tímu"><div className="game-panel p-5"><EnergyBar value={ready.energy.team} label="Energia tímu" /><p className="mt-3 text-[11px] text-muted">Na zápas potrebuješ aspoň {MATCH_CONFIG.minimumTeamEnergy}.</p></div><div className="game-panel p-5"><p className="text-xs text-muted">Energia plánovanej rotácie</p><p className="mt-3 text-2xl font-extrabold text-primary">{weightedEnergy === null ? "—" : `${weightedEnergy} / 99`}</p><p className="mt-3 text-[11px] text-muted">Priemer vážený minutážou. Každý nasadený hráč potrebuje aspoň {MATCH_CONFIG.minimumPlayerEnergy}.</p></div><div className="game-panel p-5"><p className="text-xs text-muted">Povinný odpočinok</p><p className="mt-3 text-2xl font-extrabold text-primary">{waitLabel(ready.energy.cooldownUntil - now)}</p><p className="mt-3 text-[11px] text-muted">Ďalší termín závisí aj od energie hráčov a tímu.</p></div></section>
    <section className="arena-hero arena-backdrop mt-6 p-5 sm:p-8"><p className="broadcast-label">NAJBLIŽŠÍ PRÍPRAVNÝ ZÁPAS</p><h2 className="mt-5 max-w-190 text-4xl leading-tight font-extrabold uppercase text-white sm:text-5xl">{ready.fixture ? `${clubName} proti ${findClub(ready.fixture.opponentClubId)?.name}` : "Prípravná séria je dokončená"}</h2>{ready.fixture && findClub(ready.fixture.opponentClubId) && <div className="mt-5 flex items-center gap-4"><ClubLogo club={findClub(ready.fixture.opponentClubId)!} variant="list" decorative /><span className="eyebrow text-primary-light">PRIPRAV SA NA SÚPERA</span></div>}{ready.fixture && <p className="mt-3 text-xs text-muted">Zápas {ready.fixture.round} / 20 · {ready.fixture.home ? "Doma" : "Vonku"}</p>}<p className="mt-4 text-xs leading-6 text-muted">Výsledok ovplyvnia atribúty, uložený herný štýl a únava z minutáže. Súper používa modelový herný tím, nie skutočnú zostavu klubu. Odmeny, príjmy a mzdy sa týmto zápasom nemenia.</p>
      {ready.errors.length > 0 && <ul className="mt-4 list-inside list-disc text-xs leading-7 text-accent-light" aria-label="Prečo zápas nie je pripravený">{ready.errors.map(message => <li key={message}>{message}</li>)}</ul>}
      {!ready.energy.clockProblem && earliest > now && <p className="mt-4 text-xs leading-6 text-primary">Odpočinok a tímová energia: najskôr približne {timeLabel(earliest)}. Skontroluj aj energiu jednotlivých hráčov.</p>}
      <div className="mt-5 flex flex-wrap gap-3"><button type="button" className="button-primary" onClick={() => play(Date.now())} disabled={!ready.valid || pending}>{pending ? "SIMULUJEM A UKLADÁM…" : "ODOHRAŤ ZÁPAS"}</button><Link className="button-secondary" href="/hra/taktika">UPRAVIŤ TAKTIKU</Link><Link className="button-secondary" href="/hra/supiska">SÚPISKA A NOMINÁCIA</Link></div>
      {error && <p role="alert" className="mt-4 text-sm leading-7 text-accent-light">{error}</p>}{notice && <p role="status" className="mt-4 text-sm leading-7 text-primary">{notice}</p>}
    </section>
    <section className="game-panel mt-6 p-5 sm:p-7"><h2 className="text-xl font-extrabold text-primary">Regenerácia a energia hráčov</h2><p className="mt-3 text-xs leading-7 text-muted">Medzi zápasmi musí uplynúť aspoň 30 minút reálneho času. Energia sa obnovuje o 1 bod za 5 minút, aj pri zatvorenej hre, maximálne na 99. Minutáž, vytrvalosť, tempo a intenzita určujú úbytok energie. Nenasadení hráči energiu zápasom nestrácajú. Obnovenie stránky energiu ani odpočinok nevynuluje.</p><div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{career.contracts.map(contract => <div key={contract.playerId} className="min-w-0"><Link href={`/hra/hraci/${contract.playerId}`} className="mb-3 inline-block text-sm font-bold text-primary hover:underline">{contract.fullName}</Link><EnergyBar value={ready.energy.players[contract.playerId]} label={`Energia – ${contract.fullName}`} /></div>)}</div>{!career.contracts.length && <p className="mt-4 text-sm text-muted">Najprv podpíš hráčov na trhu a priprav nomináciu s taktikou.</p>}</section>
    {report && <Report result={report} clubName={clubName} />}
    <section className="game-panel mt-6 p-5 sm:p-7"><h2 className="text-xl font-extrabold text-primary">História prípravnej série</h2>{!results.length ? <p className="mt-4 text-sm text-muted">Zatiaľ nemáš odohraný zápas. Každý termín série môžeš odohrať iba raz.</p> : <ol className="mt-4 divide-y divide-line">{[...results].reverse().map(result => <li key={result.fixtureId} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="text-sm font-bold text-primary">{result.round}. zápas · {findClub(result.opponentClubId)?.name}</p><p className="mt-1 text-[11px] text-muted">{timeLabel(result.playedAt)} · {result.home ? "Doma" : "Vonku"}</p></div><button type="button" onClick={() => setSelected(result.fixtureId)} className="min-h-11 px-3 text-sm font-extrabold text-primary underline underline-offset-4" aria-label={`Zobraziť zápis ${result.round}. zápasu`}>{result.ownScore} : {result.opponentScore} →</button></li>)}</ol>}</section>
  </>;
}
export function MatchesScreen() { return <CareerScreen active="matches">{(career, club) => <Matches key={career.careerId} career={career} clubName={club.name} />}</CareerScreen>; }
