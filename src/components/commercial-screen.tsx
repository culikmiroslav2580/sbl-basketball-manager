"use client";

import { useState } from "react";
import Link from "next/link";
import { COMMERCIAL as rules, sponsorsById, type Sponsor } from "../data/commercial";
import { findClub, formatBudget } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import type { GameCommand } from "../lib/domain/game-commands";
import { dispatchCareerCommand } from "../lib/career";
import { activeSponsors, canPromote, expectedGate, initializeCommercial, nextHomeCommercialFixture,
  sponsorshipOffers } from "../lib/commercial";
import { commercialCompetition } from "../lib/commercial-fixtures";
import { commercialEntries, gateQuote, validTicket } from "../lib/commercial-state";
import { gameDateLabel } from "../lib/game-calendar";
import { initializeAccounting } from "../lib/payroll";
import { CareerScreen } from "./career-screen";

const sponsorLabels = { guaranteed: "Garantovaná", performance: "Výkonnostná", ambitious: "Ambiciózna" };
const number = new Intl.NumberFormat("sk-SK");

function Terms({ offer }: { offer: Sponsor }) {
  const conditions = [
    [`${offer.winTarget} ligových výhier počas zmluvy`, offer.bonuses.wins],
    ["Prvá účasť vo štvrťfinále", offer.bonuses.playoffs],
    ["Prvá účasť vo finále", offer.bonuses.final], ["Majstrovský titul", offer.bonuses.title],
  ] as const;
  return <div className="space-y-2 text-sm">
    <p className="text-muted">{offer.slot === "main" ? "Hlavný sponzor" : "Vedľajší sponzor"} · {sponsorLabels[offer.style]} · {offer.duration} dní</p>
    <p className="font-bold text-white">{formatBudget(offer.recurringEUR)} každých {rules.offers.rotation} dní</p>
    <p className="text-xs text-muted">Celková garancia počas zmluvy {formatBudget(offer.duration / rules.offers.rotation * offer.recurringEUR)}</p>
    {conditions.some(([, amount]) => amount > 0) && <ul className="space-y-1 text-xs text-primary">{conditions.filter(([, amount]) => amount > 0)
      .map(([label, amount]) => <li key={label}>{label} · {formatBudget(amount)}</li>)}</ul>}
  </div>;
}

function CommercialOffice({ career }: { career: CampaignCareer }) {
  const model = initializeCommercial(initializeAccounting(career));
  const state = model.commercial!;
  const day = career.calendar.day;
  const [priceInput, setPriceInput] = useState(String(state.price));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const sport = commercialCompetition(career);
  const forecast = nextHomeCommercialFixture(model);
  const quote = forecast && forecast.day > state.startDay ? expectedGate(model, forecast) : null;
  const active = activeSponsors(state, day);
  const offers = sponsorshipOffers(model, day);
  const ledger = commercialEntries(state, career.clubId, day, sport);
  const amount = (category: string, dir = "income") => ledger.filter(row => row.direction === dir && (!category || row.category === category))
    .reduce((sum, row) => sum + row.amountEUR, 0);
  const past = new Map((sport.byClub.get(career.clubId) ?? []).map(game => [game.id, game]));
  const last = state.gates.slice(-5).reverse().map(gate => {
    const game = past.get(gate[0])!;
    return { ...game, price: gate[1], ...gateQuote(gate, game, state.promotions) };
  });
  async function save(change: GameCommand, message: string) {
    setPending(true); setFailure(""); setMessage("");
    try { await dispatchCareerCommand(career, change); setMessage(message); }
    catch (error) { setFailure(error instanceof Error ? error.message : "Zmenu sa nepodarilo uložiť."); }
    finally { setPending(false); }
  }
  return <>
    <header className="arena-hero arena-backdrop p-5 sm:p-9">
      <h1 className="section-title text-white">Komerčný manažment</h1>
      <p className="mt-3 text-sm text-subtle">Herné publikum, herné kapacity hál a fiktívni sponzori.</p>
    </header>
    <section aria-label="Fanúšikovia a financie" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[["Fanúšikovská základňa", number.format(state.fans)], ["Reputácia", `${state.reputation} / 100`],
        ["Komerčné príjmy", formatBudget(amount(""))], ["Komerčné náklady", formatBudget(amount("", "expense"))]].map(([label, value]) =>
        <div className="game-panel min-w-0 p-4" key={label}><p className="text-xs text-muted">{label}</p>
          <p className="score-number mt-2 break-words text-2xl text-white">{value}</p></div>)}
    </section>
    <div aria-live="polite" className="mt-3 text-sm text-primary">{message}</div>
    {failure && <p role="alert" className="mt-3 text-alert">{failure}</p>}
    <div className="mt-5 grid min-w-0 gap-4 xl:grid-cols-2">
      <section className="game-panel min-w-0 p-4 sm:p-6">
        <h2 className="text-xl font-bold text-white">Vstupné a návštevnosť</h2>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={event => {
          event.preventDefault();
          void save({type:"setTicketPrice", price:Number(priceInput)}, "Cena vstupenky je uložená.");
        }}>
          <div className="min-w-0">
            <label htmlFor="ticket-price" className="text-sm">Cena vstupenky (€)</label>
            <input id="ticket-price" type="number" min={rules.minTicket} max={rules.maxTicket} required value={priceInput}
              onChange={event => setPriceInput(event.target.value)} className="mt-1 block w-28 border border-line bg-surface p-2" />
          </div>
          <button className="button-primary" disabled={pending || !validTicket(Number(priceInput))}>Uložiť cenu</button>
        </form>
        <p className="mt-3 text-sm text-muted">Platná cena {formatBudget(state.price)} · tržby {formatBudget(amount("tickets"))}</p>
        <p className="mt-2 text-sm text-primary">{forecast && quote
          ? `Očakávaná návštevnosť ${quote.attendance} z ${quote.capacity} miest · ${gameDateLabel(forecast.day)}`
          : forecast ? "Príjmy z návštevnosti sa začnú účtovať po otváracom dni." : "Najbližší domáci termín ešte nie je určený."}</p>
        {last.length > 0 && <ul aria-label="Skutočná návštevnosť" className="mt-3 divide-y divide-line">
          {last.map(game => <li className="py-2 text-sm" key={game.id}>{findClub(game.awayId)?.name} · {gameDateLabel(game.day, { dateStyle: "short" })}
            <span className="block text-muted">{game.attendance} z {game.capacity} miest · vstupné {formatBudget(game.tickets)}</span></li>)}
        </ul>}
      </section>
      <section className="game-panel min-w-0 p-4 sm:p-6">
        <h2 className="text-xl font-bold text-white">Merchandising a marketing</h2>
        <p className="mt-3 text-sm text-muted">Tržby {formatBudget(amount("merchandise"))} · náklady {formatBudget(amount("merchandise", "expense"))}</p>
        <p className="mt-2 text-sm text-primary">Čistý výsledok {formatBudget(amount("merchandise") - amount("merchandise", "expense"))}</p>
        <p className="mt-3 text-sm text-muted">Kampaň za {formatBudget(rules.marketing.cost)} podporí dopyt na {rules.marketing.days} dní. Ďalšiu môžeš spustiť po {rules.marketing.cooldown} dňoch.</p>
        <button type="button" className="button-secondary mt-3" disabled={pending || !canPromote(model, day)}
          onClick={() => void save({type:"buyPromotion"}, "Marketingová kampaň je uložená.")}>Spustiť kampaň</button>
        <Link href="/hra/financie" className="mt-4 block text-sm font-bold text-primary underline">Účtovná história</Link>
      </section>
    </div>
    <section className="game-panel mt-5 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-white">Aktívne sponzorské zmluvy</h2>
      <p className="mt-2 text-sm text-muted">Hlavný sponzor 1 · vedľajší najviac 2 · garancie doteraz {formatBudget(amount("sponsorGuarantee"))} · bonusy {formatBudget(amount("sponsorBonus"))}</p>
      {!active.length && <p className="mt-3 text-sm">Klub zatiaľ nemá aktívnu zmluvu.</p>}
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {active.map(([id, signed]) => {
          const offer = sponsorsById.get(id)!;
          return <article key={id} className="min-w-0 border border-line p-3"><h3 className="mb-2 font-bold text-white">{offer.name}</h3>
            <Terms offer={offer} /><p className="mt-2 text-xs text-muted">Do {gameDateLabel(signed + offer.duration)}</p></article>;
        })}
      </div>
    </section>
    <section className="game-panel mt-5 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-white">Dostupné sponzorské ponuky</h2>
      {!offers.length && <p className="mt-3 text-sm">Momentálne nie sú dostupné ďalšie ponuky.</p>}
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {offers.map(offer => <article key={offer.id} className="min-w-0 border border-line p-3">
          <h3 className="mb-2 font-bold text-white">{offer.name}</h3><Terms offer={offer} />
          <button type="button" className="button-secondary mt-3" disabled={pending} onClick={() => void save({type:"signSponsor", sponsorId:offer.id},
            `Zmluva s ${offer.name} je podpísaná.`)}>Podpísať zmluvu</button>
        </article>)}
      </div>
    </section>
  </>;
}

export function CommercialScreen() {
  return <CareerScreen active="commercial">{career => <CommercialOffice key={career.careerId} career={career} />}</CareerScreen>;
}
