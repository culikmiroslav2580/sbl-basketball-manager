"use client";

import Link from "next/link";
import { useState } from "react";
import type { CampaignCareer } from "../lib/career-state";
import { mutateCareer } from "../lib/career";
import { advanceGameTime, advanceTarget, type AdvanceMode } from "../lib/daily-events";
import { gameDate, gameDateLabel, nextScheduledMatch } from "../lib/game-calendar";
import { recoveryRates } from "../lib/simulation/energy";

export function CalendarControls({ career, disabled = false }: { career: CampaignCareer; disabled?: boolean }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const event = advanceTarget(career, "event");
  const tomorrow = advanceTarget(career, "day");
  const next = nextScheduledMatch(career);
  const recovery = recoveryRates(career);
  async function advance(mode: AdvanceMode) {
    setPending(true);
    setMessage("");
    try {
      await mutateCareer(career, current => advanceGameTime(current, mode));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Herný deň sa nepodarilo uložiť.");
    } finally {
      setPending(false);
    }
  }

  return <section className="game-panel mt-6 p-5 sm:p-6" aria-label="Herný čas">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="eyebrow text-accent-light">Herný dátum</p>
        <time dateTime={gameDate(career.calendar.day)} aria-live="polite" className="mt-2 block text-2xl font-extrabold text-white">{gameDateLabel(career.calendar.day)}</time>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button-primary" disabled={pending || disabled || tomorrow === null} onClick={() => advance("day")}>Pokračovať o deň</button>
        {next && <button type="button" className="button-secondary" disabled={pending || disabled || event === null} onClick={() => advance("event")}>Do najbližšieho zápasu</button>}
      </div>
    </div>
    <p className="mt-3 text-xs leading-6 text-muted">Pri posune dňa až +{recovery.team} energie pre tím a +{recovery.player} pre hráča.</p>
    {event !== null && <p className="text-xs leading-6 text-muted">Najbližší zápas · {gameDateLabel(event)}</p>}
    {next?.day === career.calendar.day && <p className="mt-2 text-sm text-primary">Dnes je povinný zápas. <Link className="font-bold underline underline-offset-4" href="/hra/zapasy">Otvoriť zápasové centrum</Link></p>}
    {message && <p role="alert" className="mt-3 text-sm text-accent-light">{message}</p>}
  </section>;
}
