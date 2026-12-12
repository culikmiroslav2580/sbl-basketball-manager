"use client";

import Link from "next/link";
import { PERFORMANCE_AS_OF as RATING_AS_OF } from "../lib/players/performance";
import { PlayerPerformance } from "./player-performance";
import { PLAYER_PRICE_CONFIG } from "../lib/players/pricing";
import { ScoutControls } from "./scouting-screen";
import { visiblePlayer } from "../lib/scouting";
import { marketCatalog } from "../lib/players/market-rounds";
import { academyRoster } from "../lib/youth-academy";
import { DevelopmentHistory } from "./development-history";
import { careerRosterCatalog } from "../lib/players/generation";
import { findClub, formatBudget } from "../data/clubs";
import { ATTRIBUTE_KEYS, STAT_KEYS } from "../lib/players/types";
import { attributeLabels, nationalityLabel, statLabels } from "../lib/players/labels";
import { potentialLabel, resolvePotential } from "../lib/players/potential";
import { per36 } from "../lib/players/ratings";
import { ECONOMY_MODEL_VERSION } from "../lib/players/economy";
import { gameForeignStatus } from "../lib/players/roster";
import { energySnapshot } from "../lib/simulation/energy";
import { CareerScreen } from "./career-screen";
import { ClubLogo } from "./club-logo";
import { PlayerInstancePanel } from "./player-instance";
import { PlayerJersey } from "./player-jersey";
import { SigningControl } from "./signing-control";
import { PlayerContractValue } from "./transfer-screen";
import { currentWage } from "../lib/payroll";
import { lifecycleLabel } from "../lib/players/lifecycle";
import { PlayerLifecyclePanel } from "./player-lifecycle";
import { instanceId } from "../lib/players/instances";
import { playerStatistics } from "../lib/competition/statistics";

export function PlayerProfile({ playerId }: { playerId: string }) {
  return (
    <CareerScreen>{(career) => {
    const source=careerRosterCatalog(career).find(p=>p.id===playerId);
    if (!source) return <p role="status">Hráč nie je dostupný v tejto kariére.</p>;
    const player=visiblePlayer(career,marketCatalog(career,[source])[0]);
    const graduate=academyRoster(career,true).find(row=>row.profile.id===source.id && row.graduated);
    const realClub = findClub(player.realWorldClubId);
    const eligibility = gameForeignStatus(player);
    const totals = new Map(playerStatistics(career, "all").filter(row => row.clubId === career.clubId && row.playerId === playerId).map(row => [row.id, row]));
    const stats = (id: string | undefined) => {
      const row = totals.get(id ?? instanceId(career.careerId, career.clubId, playerId));
      return row && <p className="game-panel mt-3 p-4 text-sm text-muted" aria-label="Štatistiky inštancie v kariére">
        {row.games} záp. · {row.points} bodov · {row.rebounds} doskokov · {row.assists} asistencií
      </p>;
    };
    return <>
      <Link href="/hra/supiska" className="inline-flex py-2 text-xs font-bold text-primary hover:underline">← Súpiska a hráčsky trh</Link>
      <header className="arena-hero arena-backdrop mt-5 flex flex-wrap items-center justify-between gap-6 p-6 sm:p-9">
        <div className="min-w-0"><p className="eyebrow text-accent-light">{player.generated ? `FIKTÍVNY HRÁČ · VSTUP ${player.generated.entryYear}` : `PROFIL HRÁČA · ${player.season}`}</p><h1 className="mt-3 text-4xl font-extrabold uppercase tracking-tight text-white sm:text-6xl">{player.fullName}</h1><p className="mt-3 text-sm text-muted">{player.positions.join(" / ") || "Pozícia neoverená"} · {nationalityLabel(player.nationality)}</p><p className="mt-2 text-sm text-muted">{lifecycleLabel(player, career.calendar.day)}{player.generated && ` · ${player.generated.archetype}`}</p><p className="mt-3 text-[10px] text-muted">{player.generated ? `Modelový dátum narodenia ${player.birthDate}. Osobné údaje sú fiktívne.` : `Hodnotenia k ${RATING_AS_OF}. Súpiska potvrdená používateľom. Hodnotenia sú herné výpočty a predbežné odhady.`}</p></div>
        <div className="relative flex flex-wrap items-center gap-4"><PlayerJersey name={player.fullName} /><span className="rating-badge size-24"><strong className="text-3xl">{player.overallRating}</strong><span className="text-[9px]">{player.generated && !career.contracts.some(c=>c.playerId===player.id)?"ODHAD OVR":"KATALÓGOVÉ OVR"}</span></span><div><p className="text-xs text-muted">Herný potenciál</p><p className="mt-2 text-2xl font-extrabold text-primary">{potentialLabel(resolvePotential(player))}</p></div></div>
      </header>
      {graduate ? <Link className="button-secondary mt-4" href="/hra/akademia">Klubový odchovanec →</Link> : <ScoutControls career={career} player={player} />}
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="border border-line bg-panel p-6"><h2 className="text-lg font-extrabold text-primary">Osobné údaje a pôvod</h2><dl className="mt-5 grid gap-5 text-xs sm:grid-cols-2">{[["Výška", player.heightCm ? `${player.heightCm} cm` : "Neoverená"], ["Štátna príslušnosť", nationalityLabel(player.nationality)], ["Herné zaradenie", eligibility === "domestic" ? "Domáci hráč v hre – nečerpá legionárske miesto" : eligibility === "foreign" ? "Legionár v hre – čerpá legionárske miesto" : "Neoverená – rezervuje legionárske miesto"]].map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="mt-2 leading-6 font-bold text-primary">{value}</dd></div>)}</dl>{realClub && <div className="mt-6 flex items-center gap-3 border-t border-line pt-4"><ClubLogo club={realClub} variant="list" decorative /><p className="text-xs text-muted">Klub v používateľom potvrdenej súpiske<br /><strong className="mt-1 block text-primary">{realClub.name}</strong></p></div>}<ul className="mt-5 space-y-2 text-[11px] leading-6 text-muted">{player.notes.map((note) => <li key={note}>{note}</li>)}</ul></section>
        {!graduate && <section className="border border-line bg-panel p-6"><h2 className="text-lg font-extrabold text-primary">Herná ponuka z katalógu</h2><dl className="mt-5 space-y-4 text-sm">{[["Týždenná mzdová požiadavka",formatBudget(player.weeklyWage??0)],["Herná hodnota / podpisový poplatok", formatBudget(player.marketValueEUR)], ["Mesačná mzdová požiadavka", formatBudget(player.monthlyWageEUR)], ["Dĺžka hernej zmluvy", `${player.contractMonths} mesiacov`], ["Celé zmluvné mzdy", formatBudget(player.monthlyWageEUR * player.contractMonths)]].map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 font-extrabold text-primary">{value}</dd></div>)}</dl><p className="my-5 text-[11px] leading-6 text-muted">Fiktívne ceny pre rovnováhu hry, nie skutočné platy. Počiatočná energia {player.fitness} / 99 je herná hodnota. Skutočný zdravotný stav nie je overený.</p><p className="mb-5 text-xs leading-6 text-muted">{player.captain?.selected ? "Kapitán v hre: mzda × 1,30 a hodnota × 1,10; už zahrnuté v ponuke. Bez bonusu OVR." : "Bez kapitánskeho príplatku."} Základná mzda: {formatBudget(player.baseMonthlyWageEUR ?? player.monthlyWageEUR)}. Ceny: OVR pásma, multiplikátor {PLAYER_PRICE_CONFIG.multiplier.toLocaleString("sk-SK")}. Mesačná mzda = týždenná × 52 / 12, zaokrúhlená na euro.</p>{career.contracts.some(c => c.playerId === player.id) && <p className="mb-5 text-sm font-bold text-primary">Aktuálna energia v tvojej kariére: {energySnapshot(career).players[player.id]} / 99</p>}<SigningControl player={player} career={career} />{career.contracts.find((c) => c.playerId === player.id) && <p className="mt-4 text-xs leading-6 text-primary">Tvoja dohodnutá mzda: {formatBudget(currentWage(career, career.contracts.find((c) => c.playerId === player.id)!, career.calendar.day))} / mes. Záväzky sa riadia podpísanou zmluvou, nie novou cenou katalógu.</p>}</section>}
      </div>
      <section className="mt-5 border border-line bg-panel p-6 sm:p-8"><h2 className="text-xl font-extrabold text-primary">Herné atribúty <span className="text-sm font-medium text-muted">1–99</span></h2><p className="mt-3 max-w-200 text-xs leading-6 text-muted">Všetky hodnotenia sú výstupom herného modelu. „Odvodené“ využíva doloženú štatistiku; „Odhad“ nemá priame meranie schopnosti. OVR používa samostatný percentilový model uvedený nižšie. Tieto herné atribúty slúžia zápasovej simulácii. Malá vzorka je zjemnená herným priorom.</p><div className="mt-7 grid gap-x-10 gap-y-6 md:grid-cols-2">{ATTRIBUTE_KEYS.filter(key => key !== "potential").map((key) => {
        const a = player.attributes[key];
        return <div key={key}><div className="flex items-start justify-between gap-3 text-xs"><span className="font-bold text-primary">{attributeLabels[key]}</span><span className="shrink-0"><span className="mr-3 text-[9px] text-muted">{a.basis === "statistical" ? "ODVODENÉ" : "PREDBEŽNÝ ODHAD"}</span><strong className="text-primary">{a.value}</strong></span></div><div role="meter" aria-label={attributeLabels[key]} aria-valuemin={1} aria-valuemax={99} aria-valuenow={a.value} className="mt-2 h-1.5 bg-surface"><div className={`h-full ${a.basis === "statistical" ? "bg-brand" : "bg-muted/60"}`} style={{ width: `${a.value / 99 * 100}%` }} /></div><p className="mt-2 text-[10px] leading-5 text-muted">{a.explanation}</p></div>;
      })}</div></section>
      {graduate && <section className="game-panel mt-5 p-5"><h2 className="font-bold text-primary">Vývoj v akadémii</h2><DevelopmentHistory milestones={graduate.instance.development?.training?.milestones}/></section>}
      {career.contracts.filter(contract => contract.playerId === playerId).map(contract => <div key={contract.instance?.id ?? contract.playerId}>
        <PlayerContractValue career={career} contract={contract} />
        {stats(contract.instance?.id)}
        <PlayerInstancePanel player={player} contract={contract} career={career} />
        <PlayerLifecyclePanel career={career} player={player} contract={contract} stats={totals.get(contract.instance?.id ?? instanceId(career.careerId, career.clubId, playerId))} />
      </div>)}
      {career.departed?.filter(row => row.contract.playerId === playerId).map(({ contract, day, reason }) => <div key={contract.instance?.id ?? contract.playerId}>
        {reason === "retired" && <p className="mt-4 font-bold text-primary">Ukončená hráčska kariéra v klube</p>}
        <PlayerContractValue career={career} contract={contract} departedDay={day} />
        {stats(contract.instance?.id)}
        <PlayerInstancePanel player={player} contract={contract} career={career} />
        <PlayerLifecyclePanel career={career} player={player} contract={contract} departedDay={day} stats={totals.get(contract.instance?.id ?? instanceId(career.careerId, career.clubId, playerId))} />
      </div>)}
      {!player.generated && <PlayerPerformance player={player} career={career}/> }
      <section className="mt-5 border border-line bg-panel p-6 sm:p-8"><h2 className="text-xl font-extrabold text-primary">Doložené štatistiky</h2>{player.statsContext ? <div className="mt-3 text-xs leading-6 text-muted"><p>{player.statsContext.competition} · stav vzorky k {player.statsContext.throughDate}</p><p>{player.statsContext.sample}</p><p>Minúty: {player.statsContext.minutesPrecision === "rounded" ? "publikované zaokrúhlené hodnoty; prepočty sú približné" : "presný čas zo zdroja"}.</p></div> : <p className="mt-3 text-xs leading-6 text-muted">Štatistická vzorka zatiaľ nie je overená. Prázdne údaje nie sú nuly.</p>}<dl className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 xl:grid-cols-4">{STAT_KEYS.map((key) => <div key={key} className="border-t border-line pt-3"><dt className="text-[11px] text-muted">{statLabels[key]}</dt><dd className="mt-2 text-lg font-extrabold text-primary">{player.stats[key] ?? "—"}</dd>{key !== "games" && key !== "minutes" && <dd className="mt-1 text-[10px] text-muted">Na 36 min.: {per36(player.stats, key)?.toFixed(1) ?? "—"} <span className="sr-only">odvodený prepočet</span></dd>}</div>)}</dl></section>
      <section className="mt-5 border border-line bg-panel p-6 sm:p-8"><h2 className="text-xl font-extrabold text-primary">Zdroje a verzia modelu</h2><p className="mt-3 text-[10px] leading-6 text-muted">Katalóg {player.catalogVersion} · Model {player.modelVersion} · Ekonomika {ECONOMY_MODEL_VERSION}. Zdrojované lokálne snímky; bez živej synchronizácie počas hrania.</p>{!player.generated && !player.sourceReferences.length && <p className="mt-4 text-xs leading-6 text-muted">Identita z používateľom potvrdeného CSV. Verejné zdrojové odkazy a štatistiky zatiaľ nie sú doplnené.</p>}<ul className="mt-4 divide-y divide-line">{player.sourceReferences.map((source) => <li key={source.id} className="py-4"><a href={source.url} target="_blank" rel="noreferrer noopener" className="text-sm font-bold text-primary underline decoration-line underline-offset-4 hover:decoration-primary">{source.title} ↗</a><p className="mt-2 text-[10px] text-muted">Skontrolované {source.accessedAt} · {source.fields.includes("stats") ? "Zdroj štatistickej vzorky" : "Zdroj osobných údajov alebo klubovej súpisky"}</p></li>)}</ul></section>
    </>;}}</CareerScreen>
  );
}
