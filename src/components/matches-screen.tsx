"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { CLUB_ECONOMY } from "../data/club-economy";
import { formatBudget } from "../data/clubs";
import { findClub } from "../data/clubs";
import { careerCatalog } from "../lib/players/generation";
import { dispatchCareerCommand } from "../lib/career";
import type { CampaignCareer } from "../lib/career-state";
import { unavailable } from "../lib/players/wellbeing-state";
import { availableMatchday, MATCHDAY_RULES } from "../lib/players/roster";
import { matchReadiness } from "../lib/simulation/campaign";
import { LeagueEntry } from "./league-season";
import { phaseLabel } from "../lib/competition/league-rules";
import { playoffLabels, postseasonView } from "../lib/competition/postseason";
import { seasonPhase } from "../lib/competition/league-state";
import { leagueMatchReports } from "../lib/competition/league-play";
import { matchSettlement } from "../lib/club-economy";
import { gameDateLabel } from "../lib/game-calendar";
import { CalendarControls } from "./calendar-controls";
import { MATCH_CONFIG, recoveryRates } from "../lib/simulation/energy";
import { MatchdayStrategy } from "./matchday-strategy";
import type { TacticsSettings } from "../lib/tactics";
import { MatchupAnalysis } from "./matchup-analysis";
import { MatchViewer } from "./match-viewer";
import { LineupCourt } from "./lineup-court";
import { ClubLogo } from "./club-logo";
import { CareerScreen } from "./career-screen";
import { ArenaViewport } from "./arena-viewport";

function EnergyBar({ value, label }: { value: number; label: string }) {
  return <div><div className="flex justify-between gap-3 text-xs"><span className="text-muted">{label}</span><strong className="text-primary">{value} / 99</strong></div><div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={99} aria-valuenow={value} className="mt-2 h-1.5 bg-line"><div className={`h-full ${value < 35 ? "bg-accent" : "bg-brand"}`} style={{ width: `${value / 99 * 100}%` }} /></div></div>;
}
function Matches({ career, clubName }: { career: CampaignCareer; clubName: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [watching, setWatching] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [previewArena, setPreviewArena] = useState(false);
  const ready = matchReadiness(career, careerCatalog(career));
  const recovery = recoveryRates(career);
  const injured = career.contracts.filter(unavailable);
  const availableCount = availableMatchday(career.contracts, careerCatalog(career)).length;
  const canRepair = availableCount >= MATCHDAY_RULES.minimumPlayers && !ready.validation?.valid;
  const league = career.league;
  const leagueReports = leagueMatchReports(career);
  const post = postseasonView(career);
  const postLabels = new Map(post?.played.map(({fixture}) => [fixture.id,playoffLabels[fixture.stage]]));
  const leagueDays = new Map(leagueReports.map(report => [report.fixtureId, report.day]));
  const results = [...(career.simulation?.results ?? []), ...leagueReports];
  const gameDay = (id: string, round: number) => leagueDays.get(id) ?? career.calendar.matchDays[round - 1];
  const report = results.find(result => result.fixtureId === selected) ?? results[results.length - 1];
  const weightedEnergy = ready.validation && ready.validation.totalMinutes > 0 ? Math.round(Object.entries(ready.validation.playerMinutes).reduce((sum, [id, minutes]) => sum + (ready.energy.players[id] ?? 0) * minutes, 0) / ready.validation.totalMinutes) : null;
  async function play(watch = false) {
    if (!ready.fixture || pending) return;
    const fixtureId = ready.fixture.fixtureId;
    setPending(true); setError(""); setNotice("");
    try {
      await dispatchCareerCommand(career, {type:"playFixture", fixtureId});
      setWatching(watch ? fixtureId : null); setSelected(fixtureId); setNotice("Výsledok bol uložený.");
    } catch (cause) { setError(cause instanceof DOMException ? "Výsledok sa nepodarilo uložiť. Skontroluj miesto a povolenia úložiska. Energia ani história sa nezmenili." : cause instanceof Error ? cause.message : "Zápas sa nepodarilo uložiť. Výsledok ani energia sa nezmenili."); }
    finally { setPending(false); }
  }
  async function repair() {
    setPending(true); setError(""); setNotice("");
    try {
      await dispatchCareerCommand(career, {type:"repairLineup"});
      setNotice("Nominácia a rotácia boli zostavené zo spôsobilých hráčov.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Nomináciu sa nepodarilo upraviť."); }
    finally { setPending(false); }
  }
  async function applyStyle(settings:TacticsSettings) {
    if(pending||!career.tactics||!ready.validation?.valid)return;
    setPending(true);setError("");setNotice("");
    try { await dispatchCareerCommand(career,{type:"saveTactics",tactics:{...career.tactics,settings}});setNotice("Herný štýl bol uložený bez zmeny rotácie."); }
    catch(cause){setError(cause instanceof Error?cause.message:"Herný štýl sa nepodarilo uložiť.");}
    finally{setPending(false);}
  }
  const ownClub=findClub(career.clubId), rival=ready.fixture&&findClub(ready.fixture.opponentClubId);
  const viewer = report && <MatchViewer key={`${report.fixtureId}:${watching === report.fixtureId ? "watch" : "report"}`} result={report} gameDay={gameDay(report.fixtureId, report.round)} placement={!leagueDays.has(report.fixtureId) && report.round===20?career.economy?.placement:undefined} settlement={leagueDays.has(report.fixtureId) ? matchSettlement(report) : career.economy?.settlements.find(receipt=>receipt.fixtureId===report.fixtureId)} clubId={career.clubId} autoplay={watching===report.fixtureId} />;
  if (watching && report?.fixtureId===watching) return <>
    <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" className="button-secondary" onClick={()=>setWatching(null)}>← Späť k zápasovému centru</button><span className="text-xs text-muted">Prehrávanie uloženého zápasu</span></div>
    {viewer}
    <button type="button" className="button-primary mt-6" onClick={()=>{setWatching(null);window.scrollTo({top:0});}}>Späť k zápasovému centru</button>
  </>;
  return <>
    <header><p className="eyebrow text-accent-light">{post?.champion ? "Sezóna ukončená" : post ? playoffLabels[post.pending[0].stage] : phaseLabel[seasonPhase(career)]} · {career.season}</p><h1 className="section-title mt-3">Zápasové centrum</h1><p className="mt-3 text-sm leading-7 text-muted">{clubName} · {league ? leagueReports.filter(r => !postLabels.has(r.fixtureId)).length + " / 30 zápasov základnej časti" : results.length + " / " + MATCH_CONFIG.seriesMatches + " prípravných zápasov"}</p></header>

    <section className="arena-hero arena-backdrop mt-6 p-5 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-2"><p className="broadcast-label">NAJBLIŽŠÍ ZÁPAS</p>{ready.fixture&&<span className="matchday-state" data-ready={ready.valid&&!ready.injuryDefault}>{ready.fixture.day!==career.calendar.day?"Čaká na termín":ready.injuryDefault?"Hrozí kontumácia":ready.valid?"Pripravené na zápas":"Chýba platná zostava"}</span>}</div>
      {ready.fixture&&ownClub&&rival ? <div className="matchday-versus mt-6">
        {[ownClub,rival].map((club,index)=><Fragment key={club.id}>{index===1&&<span className="matchday-versus-separator" aria-hidden="true">VS</span>}<div className="matchday-team"><ClubLogo club={club} decorative/><h2>{club.name}</h2><p>{(index===0)===ready.fixture!.home?"DOMÁCI":"HOSTIA"}</p></div></Fragment>)}
      </div> : <h2 className="mt-5 text-3xl font-extrabold uppercase text-white">{post?.champion?"Sezóna ukončená":post?"Dnes hrá iba AI":league?phaseLabel[seasonPhase(career)]:"Prípravná séria je dokončená"}</h2>}
      {ready.fixture && <p className="mt-5 text-center text-sm font-bold text-white">{post ? "Zápas série " : league ? "Kolo " : "Zápas "}{ready.fixture.round}{!post && ` / ${league ? 33 : 20}`} · {gameDateLabel(ready.fixture.day)}<span className="mt-1 block text-xs font-normal text-muted">{ready.fixture.home?ownClub?.venue.name:rival?.venue.name}</span></p>}
      {availableCount < 8 && <p className="mt-3 text-sm text-accent-light">Dostupná nominácia: {availableCount} / 12. <Link href="/hra/supiska/nabor" className="underline">Doplň súpisku pomocou náborového plánu.</Link></p>}
      {injured.length > 0 && <p className="mt-3 text-sm text-accent-light"><Link className="underline" href="/hra/zdravie">Nedostupní hráči: {injured.length}</Link></p>}
      {ready.injuryDefault && <p className="mt-3 text-sm text-accent-light">Klub nemá päť spôsobilých hráčov. Pred kontumáciou môžeš v súpiske využiť náborový plán.</p>}
      {ready.errors.length > 0 && <ul className="mt-4 list-inside list-disc text-xs leading-7 text-accent-light" aria-label="Prečo zápas nie je pripravený">{ready.errors.map(message => <li key={message}>{message}</li>)}</ul>}
      <div className="mt-5 flex flex-wrap gap-3"><button type="button" className="button-primary" onClick={() => play()} disabled={!ready.valid || pending}>{pending ? "UKLADÁM…" : ready.injuryDefault ? "UZAVRIEŤ TERMÍN KONTUMÁCIOU" : "ODOHRAŤ ZÁPAS"}</button>{!ready.injuryDefault && <button type="button" className="button-secondary" onClick={() => play(true)} disabled={!ready.valid || pending}>SLEDOVAŤ ZÁPAS</button>}{canRepair && !ready.injuryDefault && <button type="button" className="button-secondary" disabled={pending} onClick={repair}>NOMINOVAŤ SPÔSOBILÝCH</button>}<Link className="button-secondary" href="/hra/taktika">UPRAVIŤ TAKTIKU</Link><Link className="button-secondary" href="/hra/supiska">SÚPISKA A NOMINÁCIA</Link></div>
      <details className="mt-4 border-t border-line pt-3"><summary className="cursor-pointer text-xs font-bold text-primary-light">Financie a pravidlá zápasu</summary><p className="mt-4 text-xs leading-6 text-muted">Výsledok ovplyvnia atribúty, uložený herný štýl a únava z minutáže. AI súper používa vlastnú súpisku a kondíciu v tejto kariére. Odmena aj náklady zápasu sa uložia spolu s výsledkom. Mzdy zostávajú rezervované podľa zmlúv.</p>
      {ready.fixture && <p className="mt-4 border-l-2 border-brand bg-surface p-4 text-xs leading-7 text-primary">Účasť +{formatBudget(CLUB_ECONOMY.appearanceEUR)} · výhra +{formatBudget(CLUB_ECONOMY.winEUR)} / prehra +{formatBudget(CLUB_ECONOMY.lossEUR)} · náklady −{formatBudget(ready.fixture.home?CLUB_ECONOMY.homeCostEUR:CLUB_ECONOMY.awayCostEUR)}. {!league && "Konečné umiestnenie sa zúčtuje po 20. zápase."} <Link href="/hra/financie" className="underline underline-offset-4">Finančné pravidlá →</Link></p>}</details>
      {error && <p role="alert" className="mt-4 text-sm leading-7 text-accent-light">{error}</p>}{notice && <p role="status" className="mt-4 text-sm leading-7 text-primary">{notice}</p>}
    </section>
    {ready.fixture&&ownClub&&rival&&<section className="game-panel mt-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h2 className="text-sm font-extrabold text-white">Dejisko najbližšieho zápasu</h2><p className="mt-1 text-xs text-muted">{ready.fixture.home?ownClub.venue.name:rival.venue.name}</p></div><div className="flex flex-wrap gap-2"><button type="button" className="button-secondary" aria-expanded={previewArena} onClick={()=>setPreviewArena(value=>!value)}>{previewArena?"ZAVRIEŤ 3D MODEL":"POZRIEŤ 3D HALU"}</button><Link href="/hra/haly" className="button-secondary">VŠETKY HALY →</Link></div></div>
      {previewArena&&<div className="mt-4"><ArenaViewport key={ready.fixture.home?ownClub.id:rival.id} clubId={ready.fixture.home?ownClub.id:rival.id}/></div>}
    </section>}

    {ready.fixture && ready.validation?.valid && !ready.injuryDefault && <MatchdayStrategy career={career} disabled={pending} onApply={applyStyle} />}

    {ready.fixture && <MatchupAnalysis career={career} opponentId={ready.fixture.opponentClubId} />}
    <section className="mt-6 grid gap-4 sm:grid-cols-3" aria-label="Pripravenosť tímu"><div style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel p-5"><EnergyBar value={ready.energy.team} label="Energia tímu" /><p className="mt-3 text-[11px] text-muted">Pod {MATCH_CONFIG.teamFatigueThreshold} tímová únava oslabí výkon.</p></div><div style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel p-5"><p className="text-xs text-muted">Energia plánovanej rotácie</p><p className="mt-3 text-2xl font-extrabold text-primary">{weightedEnergy === null ? "—" : `${weightedEnergy} / 99`}</p><p className="mt-3 text-[11px] text-muted">Priemer vážený minutážou. Nižšia energia oslabuje výkon jednotlivých hráčov.</p></div><div style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel p-5"><p className="text-xs text-muted">Herný deň</p><p className="mt-3 text-2xl font-extrabold text-primary">{gameDateLabel(career.calendar.day, { dateStyle: "medium" })}</p><p className="mt-3 text-[11px] text-muted">Kariéra sa posúva cez kalendár.</p></div></section>
    <LeagueEntry career={career} />
    <CalendarControls career={career} disabled={pending} />
    {viewer}
    {career.tactics && <section className="game-panel mt-6 p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold uppercase text-white">Uložená zostava na zápas</h2><Link href="/hra/taktika" className="button-secondary">UPRAVIŤ PÄŤKU →</Link></div><p className="mt-3 text-xs leading-7 text-muted">Zápas použije tento uložený plán. Jeho platnosť aj energia sa znovu overia pri odohraní.</p><LineupCourt career={career} plan={career.tactics} energy={ready.energy.players}/></section>}
    <section style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel mt-6 p-5 sm:p-7"><h2 className="text-xl font-extrabold text-primary">Regenerácia a energia hráčov</h2><p className="mt-3 text-xs leading-7 text-muted">Pri posune dňa získa tím až {recovery.team} bodov a každý hráč až {recovery.player} bodov energie, najviac do 99. Minutáž, vytrvalosť, tempo a intenzita ovplyvňujú spotrebu. Nenasadení hráči energiu zápasom nestrácajú.</p><div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{career.contracts.map(contract => <div key={contract.playerId} className="min-w-0"><Link href={`/hra/hraci/${contract.playerId}`} className="mb-3 inline-block text-sm font-bold text-primary hover:underline">{contract.fullName}</Link><EnergyBar value={ready.energy.players[contract.playerId]} label={`Energia – ${contract.fullName}`} /></div>)}</div>{!career.contracts.length && <p className="mt-4 text-sm text-muted">Najprv podpíš hráčov na trhu a priprav nomináciu s taktikou.</p>}</section>
    <section style={{backgroundColor:"#131e2e",color:"#edf2fc"}} className="game-panel mt-6 p-5 sm:p-7"><h2 className="text-xl font-extrabold text-primary">{league ? "História zápasov" : "História prípravnej série"}</h2>{!results.length ? <p className="mt-4 text-sm text-muted">Zatiaľ nemáš odohraný zápas. Každý termín série môžeš odohrať iba raz.</p> : <ol className="mt-4 divide-y divide-line">{[...results].reverse().map(result => <li key={result.fixtureId} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="text-sm font-bold text-primary">{postLabels.has(result.fixtureId) ? `${postLabels.get(result.fixtureId)} · ` : leagueDays.has(result.fixtureId) ? "Liga · " : league ? "Príprava · " : ""}{result.round}. {leagueDays.has(result.fixtureId) && !postLabels.has(result.fixtureId) ? "kolo" : "zápas"} · {findClub(result.opponentClubId)?.name}</p><p className="mt-1 text-[11px] text-muted">{gameDateLabel(gameDay(result.fixtureId, result.round))} · {result.home ? "Doma" : "Vonku"}</p></div><button type="button" onClick={() => { setWatching(null); setSelected(result.fixtureId); requestAnimationFrame(() => document.getElementById("match-viewer")?.scrollIntoView({block:"start"})); }} className="min-h-11 px-3 text-sm font-extrabold text-primary underline underline-offset-4" aria-label={`Zobraziť zápis ${result.round}. zápasu`}>{watching === result.fixtureId ? "Zápis" : `${result.ownScore} : ${result.opponentScore}`} →</button></li>)}</ol>}</section>
  </>;
}
export function MatchesScreen() { return <CareerScreen active="matches">{(career, club) => <Matches key={career.careerId} career={career} clubName={club.name} />}</CareerScreen>; }
