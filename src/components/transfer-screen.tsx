"use client";

import Link from "next/link";
import { useState } from "react";
import { formatBudget, findClub } from "../data/clubs";
import { TRANSFERS } from "../data/transfers";
import type { CampaignCareer } from "../lib/career-state";
import { dispatchCareerCommand } from "../lib/career";
import { gameDateLabel } from "../lib/game-calendar";
import { initializeAccounting, playerTerms, wageSchedule } from "../lib/payroll";
import type { OwnedContract } from "../lib/players/types";
import { clubTransferQuote, contractActionQuote, extensionFee, initializeTransfers, transactContract } from "../lib/players/transfers";
import { draftMarket } from "../lib/players/market-ownership";
import { playingTimeStatus, wantsTransfer } from "../lib/players/playing-time";
import { playerValuation } from "../lib/players/valuation";
import { CareerScreen } from "./career-screen";

const reason = { transfer:"Prestup do klubu", sale: "Predaný", release: "Ukončená zmluva", expired: "Zmluva vypršala", retired: "Ukončená kariéra" } as const;

export function PlayerContractValue({ career, contract, departedDay }: {
  career: CampaignCareer; contract: OwnedContract; departedDay?: number;
}) {
  const day = departedDay ?? career.calendar.day;
  const value = playerValuation(career, contract, day);
  const quote = contractActionQuote(career, contract, day);
  const history = contract.market?.history ?? [];
  const satisfaction=playingTimeStatus(contract);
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
    {satisfaction&&<p className="mt-3 text-sm text-muted">Spokojnosť {satisfaction.score}/100 · posledných {satisfaction.count} zápasov: {satisfaction.average.toFixed(1)} / {satisfaction.target} min. {satisfaction.requestDay!==undefined?`Žiadosť o prestup od ${gameDateLabel(satisfaction.requestDay)}.`:""}</p>}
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
  const realMarket=draftMarket(model);
  const deals=realMarket?(model.world?.clubs??[]).flatMap(team=>[...team.contracts.map(row=>({row,seller:team,buyer:model})),...model.contracts.map(row=>({row,seller:model,buyer:team}))].flatMap(d=>{
    const quote=clubTransferQuote(d.seller,d.buyer,d.row.playerId,day);return quote&&(quote.allowed||quote.counteroffer!==undefined)?[{...d,quote}]:[];
  })):[];
  const [dealId,setDealId]=useState<string|null>(null);
  const [price,setPrice]=useState("");
  const [offer,setOffer]=useState<number|null>(null);
  const dealKey=(d:(typeof deals)[number])=>d.seller.clubId+":"+d.buyer.clubId+":"+d.row.playerId;
  const deal=deals.find(d=>dealKey(d)===dealId);
  const reply=deal&&offer!==null?clubTransferQuote(deal.seller,deal.buyer,deal.row.playerId,day,offer):undefined;
  const requests=model.contracts.filter(wantsTransfer);
  async function completeDeal() {
    if(!deal||!reply?.allowed||offer===null)return;setPending(true);setError("");setNotice("");
    try {await dispatchCareerCommand(career,{type:"clubTransfer",sellerId:deal.seller.clubId,buyerId:deal.buyer.clubId,playerId:deal.row.playerId,expectedPrice:deal.quote.referencePrice,offeredPrice:offer});setDealId(null);setOffer(null);setNotice("Prestup bol dokončený za "+formatBudget(offer)+".");}
    catch(issue){setError(issue instanceof Error?issue.message:"Prestup sa nepodaril.");}finally{setPending(false);}
  }
  return <>
    <header className="arena-hero arena-backdrop p-5 sm:p-9"><h1 className="section-title text-white">Prestupy a kontrakty</h1>
      <p className="mt-3 text-sm text-subtle">{realMarket?"Kupuj a predávaj hráčov medzi klubmi v spoločnej lige.":"Externý trh posudzuje záujem každých "+TRANSFERS.offerDays+" dní."} Hráča môžeš ponúknuť po {TRANSFERS.holdingDays} dňoch vlastníctva.</p></header>
    {notice && <p role="status" className="mt-3 text-primary">{notice}</p>}
    {error && <p role="alert" className="mt-3 text-accent-light">{error}</p>}
    {realMarket && requests.length>0 && <section className="game-panel mt-5 p-4 sm:p-5" aria-label="Žiadosti o prestup"><h2 className="font-bold text-white">Žiadosti o prestup ({requests.length})</h2>
      <p className="mt-2 text-sm text-muted">Tri zápasy s aspoň 90 % očakávanej minutáže môžu žiadosť zrušiť. Zranenia sa nepočítajú.</p>
      <ul className="mt-3 divide-y divide-line">{requests.map(row=>{const state=playingTimeStatus(row)!;const action=contractActionQuote(model,row,day);return <li key={row.playerId} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><strong>{row.fullName}</strong><p className="text-sm text-accent-light">{state.score}/100 · {state.average.toFixed(1)} / {state.target} min · od {gameDateLabel(state.requestDay!)}</p></div><div className="flex flex-wrap gap-2"><Link href="/hra/taktika" className="button-secondary">Upraviť rotáciu</Link>{row.market?.listed===undefined?<button type="button" className="button-secondary" disabled={pending||!action.canList} onClick={()=>void transition(row.instance?.id??row.playerId,"list")}>Zaradiť na trh</button>:<span className="text-sm text-primary">Na trhu</span>}</div></li>;})}</ul>
    </section>}
    {realMarket && <section className="game-panel mt-5 p-4 sm:p-5"><h2 className="font-bold text-white">Klubový prestupový trh</h2>
      {deals.length===0?<p className="mt-2 text-sm text-muted">Momentálne nie sú dostupné finančne a športovo prípustné prestupy. Ponúkni hráča alebo počkaj na ponuky ostatných klubov.</p>:<ul className="mt-3 divide-y divide-line">{deals.map(d=><li key={dealKey(d)} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><strong>{d.row.fullName}</strong><p className="text-muted">{findClub(d.seller.clubId)?.name} → {findClub(d.buyer.clubId)?.name} · referencia {formatBudget(d.quote.referencePrice)} · {formatBudget(d.quote.monthlyWage)} / mes.{d.quote.requested?" · žiada o prestup":""}</p></div><button type="button" className="button-secondary" disabled={pending} onClick={()=>{setDealId(dealKey(d));setPrice(String(d.quote.referencePrice));setOffer(null);}}>{d.buyer.clubId===model.clubId?"Rokovať o kúpe":"Rokovať o predaji"}</button></li>)}</ul>}
      {deal && <div className="mt-3 border border-line p-4" aria-label="Rokovanie o prestupe"><h3 className="font-bold">{deal.row.fullName} · rokovanie</h3>
        <p className="mt-2 text-sm text-muted">Referenčná cena {formatBudget(deal.quote.referencePrice)}. Zadaj vlastnú ponuku v krokoch po 100 €.</p>
        <label className="mt-3 block text-sm" htmlFor="transfer-price">Ponúkaná cena (€)</label>
        <div className="mt-1 flex flex-wrap gap-2"><input id="transfer-price" type="number" min={100} step={100} value={price} onChange={event=>{setPrice(event.target.value);setOffer(null);}} className="w-40 border border-line bg-surface p-2" /><button type="button" className="button-secondary" disabled={pending||!Number.isSafeInteger(Number(price))||Number(price)<100||Number(price)%100!==0} onClick={()=>setOffer(Number(price))}>Predložiť ponuku</button></div>
        {reply&&<div role="status" className="mt-3 text-sm">{reply.allowed?<p className="text-primary">Druhá strana súhlasí. Čistý príjem predávajúceho: {formatBudget(reply.price-reply.levy)} · mzda {formatBudget(reply.monthlyWage)} / mes.</p>:<p className="text-accent-light">{reply.reasons.join(" ")}</p>}
          {reply.counteroffer!==undefined&&<button type="button" className="button-secondary mt-2" onClick={()=>{setPrice(String(reply.counteroffer));setOffer(reply.counteroffer!);}}>Prijať protinávrh {formatBudget(reply.counteroffer)}</button>}
        </div>}
        <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="button-primary" disabled={pending||!reply?.allowed} onClick={()=>void completeDeal()}>Potvrdiť dohodu</button><button type="button" className="button-secondary" disabled={pending} onClick={()=>{setDealId(null);setOffer(null);}}>Zrušiť</button></div>
      </div>}
    </section>}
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
        const status=playingTimeStatus(row);
        return <article className="game-panel min-w-0 p-4 sm:p-5" key={id}>
          <h2 className="font-bold text-white"><Link href={`/hra/hraci/${row.playerId}`} className="underline">{row.fullName}</Link></h2>
          <p className="mt-2 text-sm text-muted">{formatBudget(quote.currentWage)} / mes. · {quote.remaining} dní · hodnota {formatBudget(quote.market)} · práva {formatBudget(quote.rights)}</p>
          {status&&<p className={"mt-2 text-sm "+(status.requestDay!==undefined?"text-accent-light":"text-muted")}>{status.label} · {status.score}/100 · {status.average.toFixed(1)} / {status.target} min</p>}
          {row.market?.listed !== undefined && <p className="mt-2 text-sm text-primary">Na prestupovom zozname{quote.offer ? ` · ponuka ${formatBudget(quote.offer.price)} · platí do ${gameDateLabel(quote.offer.expires)}` : " · bez platnej ponuky"}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {row.market?.listed === undefined ? <button type="button" disabled={pending || !quote.canList} className="button-secondary" onClick={() => void transition(id, "list")}>Ponúknuť hráča</button>
              : <button type="button" disabled={pending} className="button-secondary" onClick={() => void transition(id, "withdraw")}>Stiahnuť zo zoznamu</button>}
            {quote.offer && !realMarket && <><button type="button" disabled={pending || !quote.canAccept} className="button-secondary" onClick={() => setConfirm({ id, action: "accept" })}>Prijať ponuku</button>
              <button type="button" disabled={pending} className="button-secondary" onClick={() => void transition(id, "reject", quote.offer?.id)}>Odmietnuť ponuku</button></>}
            <button type="button" disabled={pending || !quote.canExtendAt(quote.request)} className="button-secondary" onClick={() => {
              setWage(String(quote.request)); setConfirm({ id, action: "extend" });
            }}>{wantsTransfer(row)?"Odmieta predĺženie":"Rokovať o mzde"}</button>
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
        {row.reason === "transfer" ? ` · ${findClub(row.destination)?.name} · ${formatBudget(row.gross!)}` : row.reason === "sale" && row.contract.market?.offer ? ` · ${formatBudget(row.contract.market.offer.price)}` : ""}
      </li>)}</ul>
    </section>}
  </>;
}

export function TransferScreen() {
  return <CareerScreen active="transfers">{career => <Office key={career.careerId} career={career} />}</CareerScreen>;
}
