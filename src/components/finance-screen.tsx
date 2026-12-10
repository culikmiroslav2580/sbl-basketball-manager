"use client";
import { ClubEconomyPanel } from "./club-economy-panel";
import { CLUB_ECONOMY } from "../data/club-economy";
import { postseasonView } from "../lib/competition/postseason";
import { leagueScores } from "../lib/competition/league-state";
import { CLUB_UPGRADES } from "../data/club-upgrades";
import Link from "next/link";
import { formatBudget } from "../data/clubs";
import { financialSummary } from "../lib/players/economy";
import { CareerScreen } from "./career-screen";
const percent = (part: number, total: number) => Math.max(0, Math.min(100, total > 0 ? part / total * 100 : 0));
import { gameDateLabel } from "../lib/game-calendar";

function dateLabel(value: string) { const time = Date.parse(value); return Number.isFinite(time) ? new Intl.DateTimeFormat("sk-SK", { dateStyle: "medium", timeZone: "Europe/Prague" }).format(time) : "Dátum neuvedený"; }
export function FinanceScreen() {
  return <CareerScreen active="finance">{(career, club) => {
    const finance = financialSummary(career);
    const coachTransactions = career.staff?.hires ?? [];
    const upgradeTransactions = career.development?.purchases ?? [];
    const post = postseasonView(career)?.played.map(({fixture,game}) => ({...fixture,...game})) ?? [];
    const ledger = [...leagueScores(career), ...post].flatMap(game => {
      const home = game.homeId === career.clubId;
      if (!home && game.awayId !== career.clubId) return [];
      const won = home === (game.homeScore > game.awayScore);
      return [{ ...game, gross: CLUB_ECONOMY.appearanceEUR + (won ? CLUB_ECONOMY.winEUR : CLUB_ECONOMY.lossEUR),
        costs: home ? CLUB_ECONOMY.homeCostEUR : CLUB_ECONOMY.awayCostEUR }];
    });
    const gross = ledger.reduce((sum,row) => sum + row.gross,0), costs = ledger.reduce((sum,row) => sum + row.costs,0);
    const totalResources = career.initialBudgetEur + finance.matchRevenueEUR + finance.placementRevenueEUR + gross;
    const allocations = [
      { label: "Prevádzka zápasov – zaplatené", value: finance.matchCostsEUR + costs, color: "bg-muted" },
      { label: "Podpisové poplatky – zaplatené", value: finance.totalSigningFeesEUR, color: "bg-accent" },
      { label: "Podpisy trénerov – zaplatené", value: finance.staffSigningFeesEUR, color: "bg-accent" },
      { label: "Vylepšenia klubu – zaplatené", value: finance.totalUpgradeCostsEUR, color: "bg-accent-light" },
      { label: "Mzdy – rezervované na zmluvy", value: finance.committedWagesEUR, color: "bg-brand" },
      { label: "Mzdy trénerov – rezervované", value: finance.staffCommittedWagesEUR, color: "bg-brand" },
      { label: "Prevádzková rezerva", value: finance.operatingReserveEUR, color: "bg-primary-light" },
      { label: "Voľné po rezervách", value: Math.max(0, finance.uncommittedCashEUR), color: "bg-success" },
    ];
    return <>
      <header className="arena-hero arena-backdrop p-6 sm:p-9"><span className="broadcast-label">ROZPOČET KARIÉRY · {career.season}</span><h1 className="section-title mt-5 text-white">Financie</h1><p className="mt-4 max-w-150 text-sm leading-7 text-subtle">{club.name} · Každý podpis má svoju cenu. Sleduj hotovosť, záväzky a priestor na ďalšie posily.</p></header>
      <section aria-label="Finančný stav klubu" className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["HOTOVOSŤ",finance.cashEUR],["VOĽNÉ PO REZERVÁCH",finance.uncommittedCashEUR],["MESAČNÉ MZDY",finance.monthlyPayrollEUR],["CELÉ ZMLUVNÉ MZDY",finance.committedWagesEUR]].map(([label,value]) => <div key={label} className="game-panel p-5"><p className="text-[9px] font-extrabold tracking-wider text-muted">{label}</p><p className={`score-number mt-3 break-words text-3xl ${Number(value) < 0 ? "text-accent-light" : "text-white"}`}>{formatBudget(Number(value))}</p></div>)}</section>
      {finance.uncommittedCashEUR < 0 && <p role="alert" className="mt-5 border-l-2 border-accent bg-panel p-4 text-sm leading-7 text-accent-light">Hotovosť nepokrýva všetky rezervy. Chýba {formatBudget(-finance.uncommittedCashEUR)}. Existujúce zmluvy zostávajú zachované, ďalšie podpisy kontroluje finančný limit.</p>}
      <section className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="Príjmy zo súťaže">{[["ZÁPASOVÉ PRÍJMY",finance.matchRevenueEUR],["NÁKLADY ZÁPASOV",finance.matchCostsEUR],["ODMENY ZA UMIESTNENIE",finance.placementRevenueEUR]].map(([label,value])=><div key={label} className="game-panel p-5"><p className="text-[9px] font-bold text-muted">{label}</p><p className="score-number mt-3 text-3xl text-white">{formatBudget(Number(value))}</p></div>)}</section>
      {coachTransactions.length > 0 && <section className="game-panel mt-5 p-5" aria-label="Záväzky personálu">
        <h2 className="text-xl font-bold text-white">Záväzky personálu</h2>
        <p className="mt-3 text-sm text-muted">{formatBudget(finance.staffMonthlyPayrollEUR)} / mes. · rezerva {formatBudget(finance.staffCommittedWagesEUR)} · poplatky {formatBudget(finance.staffSigningFeesEUR)}</p>
        <Link href="/hra/personal" className="mt-3 inline-flex min-h-11 items-center text-xs font-bold text-primary-light underline">Trénerský personál</Link>
      </section>}
      <ClubEconomyPanel career={career}/>
      {career.league && (["Ligové zúčtovanie","Zúčtovanie play-in","Zúčtovanie play-off"] as const).map((label,index) => {
        if (index && !career.postseason) return null;
        const rows = ledger.filter(row => (!("seriesId" in row) ? 0 : row.stage === "play-in" ? 1 : 2) === index);
        const income = rows.reduce((sum,row) => sum+row.gross,0), operating = rows.reduce((sum,row) => sum+row.costs,0);
        return <section className="game-panel mt-6 p-5" key={label}><h2 className="text-xl font-bold text-white">{label}</h2>
          <p className="mt-3 text-xs text-muted">Príjmy {formatBudget(income)} · náklady {formatBudget(operating)} · čistý výsledok {formatBudget(income-operating)}</p>
          <ol className="mt-3 divide-y divide-line">{[...rows].reverse().map(row => <li className="flex flex-wrap justify-between gap-2 py-2 text-xs text-primary" key={row.id}><span>{gameDateLabel(row.day)}</span><strong>{formatBudget(row.gross)} − {formatBudget(row.costs)} = {formatBudget(row.gross-row.costs)}</strong></li>)}</ol>
        </section>;
      })}
      <div className="mt-6 grid gap-5 xl:grid-cols-2"><section className="game-panel p-5 sm:p-7"><h2 className="text-2xl font-bold uppercase text-white">Kam smeruje rozpočet</h2><p className="mt-3 text-xs leading-6 text-muted">Počiatočný rozpočet tejto kariéry: <strong className="text-primary">{formatBudget(career.initialBudgetEur)}</strong>. Staršie kariéry si ponechávajú pôvodnú hodnotu. Celkové zdroje vrátane prijatých odmien: {formatBudget(totalResources)}.</p><div aria-hidden="true" className="mt-6 flex h-5 overflow-hidden bg-line">{allocations.map(item => <span key={item.label} className={item.color} style={{width:`${percent(item.value, totalResources)}%`}} />)}</div><dl className="mt-5 divide-y divide-line">{allocations.map(item => <div key={item.label} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"><dt className="flex items-center gap-2 text-muted"><span className={`size-2 shrink-0 ${item.color}`} />{item.label}</dt><dd className="font-extrabold text-primary">{formatBudget(item.value)}</dd></div>)}</dl><p className="mt-4 text-[11px] leading-6 text-muted">Poplatky sú odpočítané z hotovosti. Rezervované mzdy a prevádzková rezerva sú súčasťou hotovosti, iba obmedzujú sumu dostupnú na ďalší podpis.</p></section>
        <section className="game-panel p-5 sm:p-7"><h2 className="text-2xl font-bold uppercase text-white">Mzdový priestor</h2><div className="mt-5 flex flex-wrap items-end justify-between gap-3"><p className="score-number text-4xl text-white">{formatBudget(finance.monthlyPayrollEUR)}</p><p className="text-xs text-muted">z {formatBudget(finance.monthlyWageCapacityEUR)} mesačne</p></div><div role="meter" aria-label="Využitie mzdového stropu" aria-valuemin={0} aria-valuemax={Math.max(1,finance.monthlyWageCapacityEUR)} aria-valuenow={Math.min(finance.monthlyPayrollEUR, Math.max(1, finance.monthlyWageCapacityEUR))} aria-valuetext={`${formatBudget(finance.monthlyPayrollEUR)} z ${formatBudget(finance.monthlyWageCapacityEUR)}`} className="mt-4 h-2 bg-line"><div className={finance.monthlyPayrollEUR > finance.monthlyWageCapacityEUR ? "h-full bg-accent" : "h-full bg-brand"} style={{width:`${percent(finance.monthlyPayrollEUR,finance.monthlyWageCapacityEUR)}%`}} /></div><p className="mt-4 text-sm font-bold text-primary">Zostávajúci mesačný priestor: {formatBudget(finance.monthlyWageCapacityEUR-finance.monthlyPayrollEUR)}</p><p className="mt-4 text-xs leading-7 text-muted">Každá podpísaná zmluva už obsahuje dohodnutú mzdu vrátane prípadného kapitánskeho príplatku. Katalóg ju spätne nemení. Pri novom podpise sa posudzuje aj celá dĺžka záväzku a prevádzková rezerva.</p><Link href="/hra/supiska" className="button-secondary mt-6">SÚPISKA A HRÁČSKY TRH →</Link></section></div>
      <section className="game-panel mt-6 p-5 sm:p-7"><div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-2xl font-bold uppercase text-white">Zmluvné záväzky</h2><span className="text-xs text-muted">{career.contracts.length} podpísaných hráčov</span></div>{!career.contracts.length ? <p className="mt-5 text-sm leading-7 text-muted">Zatiaľ nemáš podpísaných hráčov ani mzdové záväzky. Prvú ponuku môžeš pripraviť na hráčskom trhu.</p> : <ul className="mt-5 divide-y divide-line">{career.contracts.map(contract => <li key={contract.playerId} className="py-4"><div className="flex flex-wrap items-center justify-between gap-3"><Link href={`/hra/hraci/${contract.playerId}`} className="text-sm font-extrabold text-primary hover:underline">{contract.fullName}</Link><strong className="text-sm text-white">{formatBudget(contract.monthlyWageEUR)} / mes.</strong></div><dl className="mt-3 grid grid-cols-2 gap-3 text-[11px] text-muted sm:grid-cols-4">{[["Podpisový poplatok",formatBudget(contract.signingFeeEUR)],["Zmluvná dĺžka",`${contract.contractMonths} mesiacov`],["Rezervované mzdy",formatBudget(contract.monthlyWageEUR*contract.contractMonths)],["Podpísané",dateLabel(contract.signedAt)]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd className="mt-1 font-bold text-primary">{value}</dd></div>)}</dl></li>)}</ul>}</section>
      <section className="game-panel mt-6 p-5 sm:p-7"><h2 className="text-2xl font-bold uppercase text-white">História transakcií</h2>{!career.transactions.length ? <p className="mt-4 text-sm text-muted">Zatiaľ neprebehla žiadna transakcia.</p> : <ol className="mt-4 divide-y divide-line">{[...career.transactions].reverse().map((transaction,index) => <li key={`${transaction.playerId}:${index}`} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="text-xs font-extrabold text-primary">Podpis · {career.contracts.find(contract => contract.playerId===transaction.playerId)?.fullName ?? transaction.playerId}</p><p className="mt-1 text-[10px] text-muted">{dateLabel(transaction.date)}</p></div><strong className="text-sm text-accent-light">−{formatBudget(transaction.amountEUR)}</strong></li>)}</ol>}</section>
      <section className="game-panel mt-6 p-5 sm:p-7"><h2 className="text-2xl font-bold uppercase text-white">Investície do klubu</h2>{!upgradeTransactions.length ? <p className="mt-4 text-sm text-muted">Zatiaľ nemáš zakúpené vylepšenia.</p> : <ol className="mt-4 divide-y divide-line">{[...upgradeTransactions].reverse().map(purchase=><li key={`${purchase.upgradeId}:${purchase.level}`} className="flex flex-wrap justify-between gap-3 py-4 text-xs"><div><p className="font-bold text-primary">{CLUB_UPGRADES.find(item=>item.id===purchase.upgradeId)?.name} · stupeň {purchase.level}</p><p className="mt-2 text-muted">{purchase.gameDay === undefined ? dateLabel(new Date(purchase.purchasedAt).toISOString()) : gameDateLabel(purchase.gameDay, { dateStyle: "medium" })} · {purchase.energyCost} tímovej energie</p></div><strong className="text-accent-light">−{formatBudget(purchase.costEUR)}</strong></li>)}</ol>}<Link href="/hra/klub" className="button-secondary mt-5">VYLEPŠENIA KLUBU →</Link></section>
      <p className="mt-5 border-l-2 border-brand bg-panel p-4 text-xs leading-7 text-muted">Herné financie, nie skutočné platy klubu. Čas zmlúv a mesačné výplaty sa zatiaľ neposúvajú. Prípravný turnaj účtuje zápasové odmeny a náklady; konečné umiestnenie sa vyplatí iba raz. Vylepšenia klubu sa účtujú ako jednorazové investície. Vstupenky a sponzori zatiaľ nevytvárajú príjem.</p>
    </>;
  }}</CareerScreen>;
}
