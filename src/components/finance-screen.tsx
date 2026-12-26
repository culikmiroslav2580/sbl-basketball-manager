"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatBudget } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import { financialLedgers, ledgerCategories, type LedgerCategory } from "../lib/financial-ledger";
import { gameDate, gameDateLabel } from "../lib/game-calendar";
import { initializeAccounting } from "../lib/payroll";
import { payrollForecast } from "../lib/payroll-forecast";
import { ECONOMY_CONFIG, financialSummary } from "../lib/players/economy";
import { playerValuation } from "../lib/players/valuation";
import { CareerScreen } from "./career-screen";
import { ClubEconomyPanel } from "./club-economy-panel";

function Accounts({ career, club }: { career: CampaignCareer; club: string }) {
  const book = useMemo(() => financialLedgers(career).get(career.clubId)!, [career]);
  const finance = financialSummary(initializeAccounting(career));
  const forecast = useMemo(() => payrollForecast(career), [career]);
  const [month, setMonth] = useState("");
  const [category, setCategory] = useState<LedgerCategory | "">("");
  const [limit, setLimit] = useState(30);
  const currentMonth = gameDate(career.calendar.day).slice(0, 7);
  const periods = new Map<string, { income: number; expense: number; cash: number }>();
  periods.set(currentMonth, { income: 0, expense: 0, cash: career.budgetEur });
  let cash = career.initialBudgetEur;
  for (const entry of book.entries) {
    const key = gameDate(entry.day).slice(0, 7);
    const period = periods.get(key) ?? { income: 0, expense: 0, cash: 0 };
    period[entry.direction] += entry.amountEUR;
    cash += entry.direction === "income" ? entry.amountEUR : -entry.amountEUR;
    period.cash = cash;
    periods.set(key, period);
  }
  const timeline = [...periods.entries()].sort(([a], [b]) => b.localeCompare(a));
  const filtered = [...book.entries].reverse().filter(row => (!month || gameDate(row.day).startsWith(month))
    && (!category || row.category === category));
  const warning = finance.unpaidWagesEUR > 0
    ? `Nesplatený záväzok · ${formatBudget(finance.unpaidWagesEUR)}. Ďalšie výdavky na podpisy a vylepšenia sú pozastavené.`
    : finance.cashEUR < finance.nextPayrollEUR || finance.uncommittedCashEUR < 0
      ? "Riziko nedostatku hotovosti · rozpočet nepokrýva najbližšiu výplatu alebo všetky rezervy."
      : finance.uncommittedCashEUR < ECONOMY_CONFIG.lowAvailableEUR ? "Nízke disponibilné financie." : "Zdravý rozpočet.";
  const totals = [
    ["Hotovosť", finance.cashEUR], ["Disponibilné financie", finance.uncommittedCashEUR],
    ["Záväzky hráčov", finance.committedWagesEUR], ["Záväzky personálu", finance.staffCommittedWagesEUR],
    ["Prevádzková rezerva", finance.operatingReserveEUR], ["Mesačné mzdy hráčov", finance.monthlyPayrollEUR],
    ["Mesačné mzdy personálu", finance.staffMonthlyPayrollEUR],
  ];
  return <>
    <header className="arena-hero arena-backdrop p-6 sm:p-9">
      <span className="broadcast-label">ROZPOČET KARIÉRY · {career.season}</span>
      <h1 className="section-title mt-5 text-white">Financie</h1>
      <p className="mt-4 text-sm text-subtle">{club}</p>
    </header>
    <section aria-label="Finančný stav klubu" className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {totals.map(([label, amount]) => <div key={label} className="game-panel min-w-0 p-4">
        <p className="text-xs font-bold text-muted">{label}</p>
        <p className="score-number mt-2 text-2xl break-words text-white">{formatBudget(Number(amount))}</p>
      </div>)}
      <div className="game-panel min-w-0 p-4"><p className="text-xs font-bold text-muted">Najbližší výplatný termín</p>
        <p className="mt-2 text-lg font-bold text-white">{finance.nextPayDay === null ? "Bez naplánovanej výplaty" : gameDateLabel(finance.nextPayDay)}</p>
        {finance.nextPayDay !== null && <p className="mt-1 text-sm text-muted">{formatBudget(finance.nextPayrollEUR)}</p>}
      </div>
    </section>
    <p role={finance.unpaidWagesEUR > 0 ? "alert" : "status"} className="game-panel mt-4 p-4 text-sm text-primary">{warning}</p>
    <p className="mt-3 text-xs text-muted">Mesačné stropy · hráči {formatBudget(finance.monthlyWageCapacityEUR)} · personál {formatBudget(finance.staffMonthlyCapacityEUR)}.</p>
    <p className="mt-2 text-xs text-muted">{career.payroll ? `Začiatočný zostatok účtovného obdobia od ${gameDateLabel(book.openingDay)} · ${formatBudget(book.openingCashEUR)}.`
      : "Výplaty sa zapnú pri najbližšej uloženej hernej zmene. Staršie obdobia sa spätne nevyplatia."}</p>
    <section className="game-panel mt-6 p-4 sm:p-6" aria-labelledby="forecast-title">
      <h2 id="forecast-title" className="text-xl font-bold text-white">Výhľad hotovosti · mzdy</h2>
      <p className="mt-2 text-sm leading-6 text-muted">Scenár bez ďalších príjmov, prestupov alebo iných výdavkov. Počíta existujúce zmluvy a splatné mzdy vrátane nedoplatkov, nie celý budúci rozpočet.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {forecast.map(row => <div key={row.days} className="border border-line bg-surface p-4">
          <h3 className="font-bold text-primary">+{row.days} dní</h3>
          <p className="mt-1 text-xs text-muted">{gameDateLabel(row.day)}</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-muted">Hráči</dt><dd>{formatBudget(row.playerEUR)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Personál</dt><dd>{formatBudget(row.staffEUR)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Mzdové výdavky</dt><dd className="font-bold">{formatBudget(row.totalEUR)}</dd></div>
            <div className="border-t border-line pt-3"><dt className="text-muted">Hotovosť po mzdách</dt><dd className={row.shortfallEUR ? "text-xl font-bold text-accent-light" : "text-xl font-bold text-success"}>{formatBudget(row.cashAfterEUR)}</dd></div>
          </dl>
          {row.shortfallEUR > 0 && <p className="mt-2 text-xs text-accent-light">Chýba {formatBudget(row.shortfallEUR)} na pokrytie miezd.</p>}
        </div>)}
      </div>
    </section>
    <section className="game-panel mt-6 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-white">Mesačný výsledok a vývoj hotovosti</h2>
      <ul className="mt-4 divide-y divide-line">{timeline.map(([period, values]) => <li key={period} className="py-3">
        <h3 className="font-bold text-primary">{period}</h3>
        <dl className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[["Príjmy", values.income], ["Výdavky", values.expense], ["Čistý výsledok", values.income - values.expense], ["Konečná hotovosť", values.cash]].map(([label, amount]) =>
            <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="text-foreground">{formatBudget(Number(amount))}</dd></div>)}
        </dl>
      </li>)}</ul>
    </section>
    <section className="game-panel mt-6 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-white">Prestupová bilancia</h2>
      <p className="mt-2 text-sm text-muted">Hodnota aktívnej súpisky {formatBudget(career.contracts.reduce((sum, row) => sum + playerValuation(career, row, career.calendar.day).market, 0))}</p>
      <p className="mt-2 text-sm text-muted">Zaúčtované prestupy {formatBudget(book.entries.filter(row => ["playerSale", "transferFee", "severance", "extensionFee"].includes(row.category))
        .reduce((sum, row) => sum + (row.direction === "income" ? row.amountEUR : -row.amountEUR), 0))}</p>
      <Link href="/hra/prestupy" className="mt-3 inline-block text-sm text-primary underline">Prestupy a kontrakty</Link>
    </section>
    <ClubEconomyPanel career={career} />
    <section className="game-panel mt-6 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-white">Účtovná história</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="ledger-month" className="text-sm">Mesiac</label>
          <select id="ledger-month" className="mt-1 block w-full border border-line bg-surface p-2" value={month} onChange={event => { setMonth(event.target.value); setLimit(30); }}>
            <option value="">Všetky mesiace</option>{timeline.map(([key]) => <option key={key} value={key}>{key}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="ledger-category" className="text-sm">Kategória</label>
          <select id="ledger-category" className="mt-1 block w-full border border-line bg-surface p-2" value={category} onChange={event => { setCategory(event.target.value as LedgerCategory | ""); setLimit(30); }}>
            <option value="">Všetky kategórie</option>{Object.entries(ledgerCategories).filter(([key]) => book.entries.some(row => row.category === key))
              .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">Počet záznamov · {filtered.length}</p>
      <ul className="mt-3 divide-y divide-line">{filtered.slice(0, limit).map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
        <span>{row.description}<small className="block text-muted">{gameDateLabel(row.day, { dateStyle: "medium" })}</small></span>
        <strong className={row.direction === "income" ? "text-success" : "text-accent-light"}>{row.direction === "income" ? "+" : "−"}{formatBudget(row.amountEUR)}</strong>
      </li>)}</ul>
      {filtered.length > limit && <button className="button-secondary mt-4" onClick={() => setLimit(limit + 30)}>Zobraziť ďalšie</button>}
    </section>
  </>;
}

export function FinanceScreen() {
  return <CareerScreen active="finance">{(career, club) => <Accounts key={career.careerId} career={career} club={club.name} />}</CareerScreen>;
}
