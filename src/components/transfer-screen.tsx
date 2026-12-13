"use client";

import Link from "next/link";
import { useState } from "react";
import { formatBudget } from "../data/clubs";
import { TRANSFERS } from "../data/transfers";
import type { CampaignCareer } from "../lib/career-state";
import { dispatchCareerCommand } from "../lib/career";
import { gameDateLabel } from "../lib/game-calendar";
import { initializeAccounting, playerTerms, wageSchedule } from "../lib/payroll";
import type { OwnedContract } from "../lib/players/types";
import { contractActionQuote, extensionFee, initializeTransfers, transactContract } from "../lib/players/transfers";
import { playerValuation } from "../lib/players/valuation";
import { CareerScreen } from "./career-screen";

const reason = { sale: "Predaný", release: "Ukončená zmluva", expired: "Zmluva vypršala", retired: "Ukončená kariéra" } as const;

export function PlayerContractValue({ career, contract, departedDay }: {
  career: CampaignCareer; contract: OwnedContract; departedDay?: number;
}) {
  const day = departedDay ?? career.calendar.day;
  const value = playerValuation(career, contract, day);
  const quote = contractActionQuote(career, contract, day);
  const history = contract.market?.history ?? [];
  const future = departedDay === undefined
    ? playerTerms(career, contract, career.payroll?.startDay ?? career.transferStartDay ?? day).filter(term => term.start > day)
    : [];
  return <section className="game-panel mt-4 p-4 sm:p-5" aria-label="Hodnota inštancie">
    <h3 className="font-bold text-white">Trhová hodnota a kontrakt</h3>
    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
      {[["Pôvodná nákupná cena", formatBudget(contract.signingFeeEUR)], ["Trhová hodnota", formatBudget(value.market)],
        ["Zmluvné práva", departedDay === undefined ? formatBudget(value.rights) : "Ukončené"],
        ["Dohodnutá mesačná mzda", formatBudget(quote.currentWage)],
        ["Zostávajúca zmluva", departedDay === undefined ? `${value.remaining} dní · do ${gameDateLabel(quote.termEnd)}` : gameDateLabel(day)],
        ["Prestupový stav", departedDay !== undefined ? "Archív" : quote.offer ? "Aktívna ponuka" : contract.market?.listed !== undefined ? "Na zozname" : "V súpiske"]]
        .map(([label, amount]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-1 break-words text-primary">{amount}</dd></div>)}
    </dl>
    {future.length > 0 && <ul className="mt-3 space-y-1 text-sm text-muted" aria-label="Dohodnuté predĺženia">
      {future.map(term => <li key={term.start}>Od {gameDateLabel(term.start)} · {term.months} mes. · {formatBudget(term.rate)} mesačne</li>)}
    </ul>}
    {history.length > 0 && <details className="mt-3 text-sm"><summary className="cursor-pointer">Vývoj trhovej hodnoty</summary>
      <ul className="mt-2 space-y-1 text-muted">{[...history].reverse().map(([day, price]) => <li key={day}>
        {gameDateLabel(day, { dateStyle: "medium" })} · {formatBudget(price)}</li>)}</ul>
    </details>}
  </section>;
}

function Office({ career }: { career: CampaignCareer }) {
  const model = initializeTransfers(initializeAccounting(career));
  const day = career.calendar.day;
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<{ id: string; action: "accept" | "release" | "extend" } | null>(null);
  const [wage, setWage] = useState("");
  const picked = model.contracts.find(row => row.instance?.id === confirm?.id);
  const quote = picked && contractActionQuote(model, picked, day);
  const released = picked && confirm?.action !== "extend" && model.payroll
    ? playerTerms(model, picked, model.payroll.startDay).reduce((sum, term) => sum + wageSchedule(term, day)
      .reduce((amount, row) => amount + row.amount, 0), 0)
    : 0;
  const transition = async (id: string, action: Parameters<typeof transactContract>[2], value?: number | string) => {
    setPending(true); setNotice(""); setError("");
    try {
      await dispatchCareerCommand(career, action === "accept" ? { type:"acceptTransferOffer", instanceId:id, offerId:String(value ?? "") }
        : action === "reject" ? { type:"manageContract", instanceId:id, action, value:String(value ?? "") }
        : action === "extend" ? { type:"manageContract", instanceId:id, action, value:Number(value) }
        : { type:"manageContract", instanceId:id, action });
      setConfirm(null); setNotice("Zmena je uložená.");
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Zmenu sa nepodarilo uložiť."); }
    finally { setPending(false); }
  };
  return <>
    <header className="arena-hero arena-backdrop p-5 sm:p-9"><h1 className="section-title text-white">Prestupy a kontrakty</h1>
      <p className="mt-3 text-sm text-subtle">Externý trh posudzuje záujem každých {TRANSFERS.offerDays} dní. Hráča môžeš ponúknuť po {TRANSFERS.holdingDays} dňoch vlastníctva.</p></header>
    {notice && <p role="status" className="mt-3 text-primary">{notice}</p>}
    {error && <p role="alert" className="mt-3 text-accent-light">{error}</p>}
    {confirm && picked && quote && <section aria-label="Potvrdenie zmeny" className="game-panel mt-4 p-4 sm:p-6">
      <h2 className="font-bold text-white">{confirm.action === "accept" ? "Potvrdiť predaj" : confirm.action === "release" ? "Ukončiť kontrakt" : "Rokovanie o predĺžení"} · {picked.fullName}</h2>
      {confirm.action === "extend" ? <>
        <p className="mt-2 text-sm text-muted">Požiadavka je {formatBudget(quote.request)} mesačne. Nový termín trvá {TRANSFERS.extensionMonths} mesiacov a začne až po skončení dohodnutej zmluvy.</p>
        <label htmlFor="extension-wage" className="mt-3 block text-sm">Ponúkaná mesačná mzda (€)</label>
        <input id="extension-wage" type="number" min={quote.request} step={1} value={wage} onChange={event => setWage(event.target.value)} className="mt-1 block w-40 border border-line bg-surface p-2" />
        <p className="mt-2 text-sm text-primary">Poplatok {formatBudget(extensionFee(Number(wage) || 0))} · nová mzdová rezerva {formatBudget((Number(wage) || 0) * TRANSFERS.extensionMonths)}</p>
      </> : <>
        <p className="mt-2 text-sm text-muted">{confirm.action === "accept" && quote.offer
          ? `Cena ${formatBudget(quote.offer.price)} · poplatok ${formatBudget(quote.offer.fee)} · čistý príjem ${formatBudget(quote.offer.price - quote.offer.fee)}`
          : `Odstupné ${formatBudget(quote.severance)}`}</p>
        <p className="mt-2 text-sm text-muted">Hráč odíde zo súpisky a rotácia sa znovu zostaví. Budúce mzdy vo výške {formatBudget(released)} sa uvoľnia. Vzniknuté dlhy a odohrané zápasy sa zachovajú.</p>
      </>}
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="button-primary" disabled={pending || (confirm.action === "extend" ? !quote.canExtendAt(Number(wage))
        : confirm.action === "accept" ? !quote.canAccept : !quote.canRelease)} onClick={() => void transition(confirm.id, confirm.action,
          confirm.action === "extend" ? Number(wage) : quote.offer?.id)}>Potvrdiť zmenu</button>
        <button type="button" className="button-secondary" disabled={pending} onClick={() => setConfirm(null)}>Späť</button></div>
    </section>}
    <section className="mt-5 grid gap-3 xl:grid-cols-2" aria-label="Aktívne kontrakty">
      {model.contracts.map(row => {
        const id = row.instance?.id ?? row.playerId;
        const quote = contractActionQuote(model, row, day);
        return <article className="game-panel min-w-0 p-4 sm:p-5" key={id}>
          <h2 className="font-bold text-white"><Link href={`/hra/hraci/${row.playerId}`} className="underline">{row.fullName}</Link></h2>
          <p className="mt-2 text-sm text-muted">{formatBudget(quote.currentWage)} / mes. · {quote.remaining} dní · hodnota {formatBudget(quote.market)} · práva {formatBudget(quote.rights)}</p>
          {row.market?.listed !== undefined && <p className="mt-2 text-sm text-primary">Na prestupovom zozname{quote.offer ? ` · ponuka ${formatBudget(quote.offer.price)} · platí do ${gameDateLabel(quote.offer.expires)}` : " · bez platnej ponuky"}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {row.market?.listed === undefined ? <button type="button" disabled={pending || !quote.canList} className="button-secondary" onClick={() => void transition(id, "list")}>Ponúknuť hráča</button>
              : <button type="button" disabled={pending} className="button-secondary" onClick={() => void transition(id, "withdraw")}>Stiahnuť zo zoznamu</button>}
            {quote.offer && <><button type="button" disabled={pending || !quote.canAccept} className="button-secondary" onClick={() => setConfirm({ id, action: "accept" })}>Prijať ponuku</button>
              <button type="button" disabled={pending} className="button-secondary" onClick={() => void transition(id, "reject", quote.offer?.id)}>Odmietnuť ponuku</button></>}
            <button type="button" disabled={pending || !quote.canExtendAt(quote.request)} className="button-secondary" onClick={() => {
              setWage(String(quote.request)); setConfirm({ id, action: "extend" });
            }}>Rokovať o mzde</button>
            <button type="button" disabled={pending || !quote.canRelease} className="button-secondary" onClick={() => setConfirm({ id, action: "release" })}>Ukončiť</button>
          </div>
        </article>;
      })}
      {!model.contracts.length && <p className="text-muted">Klub nemá aktívne kontrakty.</p>}
    </section>
    {(career.departed?.length ?? 0) > 0 && <section className="game-panel mt-5 p-4">
      <h2 className="font-bold text-white">Odchody a prijaté ponuky</h2>
      <ul className="mt-2 divide-y divide-line">{[...career.departed!].reverse().map(row => <li className="py-2 text-sm" key={row.contract.instance?.id ?? `${row.contract.playerId}:${row.day}`}>
        <Link href={`/hra/hraci/${row.contract.playerId}`} className="underline">{row.contract.fullName}</Link> · {reason[row.reason]} · {gameDateLabel(row.day)}
        {row.reason === "sale" && row.contract.market?.offer ? ` · ${formatBudget(row.contract.market.offer.price)}` : ""}
      </li>)}</ul>
    </section>}
  </>;
}

export function TransferScreen() {
  return <CareerScreen active="transfers">{career => <Office key={career.careerId} career={career} />}</CareerScreen>;
}
