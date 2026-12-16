"use client";

import Link from "next/link";
import { useState } from "react";
import type { CampaignCareer } from "../lib/career-state";
import { dispatchCareerCommand } from "../lib/career";
import { advanceTarget, type AdvanceMode } from "../lib/daily-events";
import { gameDate, gameDateLabel, nextScheduledMatch } from "../lib/game-calendar";
import { offseason } from "../lib/competition/season-period";
import { nextLeagueRound } from "../lib/competition/league-state";
import { postseasonDayId, postseasonView } from "../lib/competition/postseason";
import { byeId } from "../lib/competition/league-play";
import { recoveryRates } from "../lib/simulation/energy";

export function CalendarControls({ career, disabled = false, compact = false }: { career: CampaignCareer; disabled?: boolean; compact?: boolean }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const summer = offseason(career, career.calendar.day);
  const event = advanceTarget(career, "event");
  const tomorrow = advanceTarget(career, "day");
  const next = nextScheduledMatch(career);
  const recovery = recoveryRates(career);
  const post = postseasonView(career)?.pending[0];
  const bye = career.league && !next && (post ?? nextLeagueRound(career)[0])?.day === career.calendar.day;
  async function advance(mode: AdvanceMode) {
    setPending(true);
    setMessage("");
    try {
      await dispatchCareerCommand(career, {type:"advanceGameDay", mode});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Herný deň sa nepodarilo uložiť.");
    } finally {
      setPending(false);
    }
  }

  return <section className={compact ? "manager-time" : "game-panel mt-6 p-5 sm:p-6"} aria-label={compact ? "Posun herného času" : "Herný čas"}>
    <div className="flex flex-wrap items-center justify-between gap-4">
      {compact ? <h2 className="manager-panel-title">Herný čas</h2> : <div>
        <p className="eyebrow text-accent-light">Herný dátum</p>
        <time dateTime={gameDate(career.calendar.day)} aria-live="polite" className="mt-2 block text-2xl font-extrabold text-white">{gameDateLabel(career.calendar.day)}</time>
      </div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button-primary" disabled={pending || disabled || tomorrow === null} onClick={() => advance("day")}>Pokračovať o deň</button>
        {(next || career.league && event !== null) && <button type="button" className="button-secondary" disabled={pending || disabled || event === null} onClick={() => advance("event")}>{summer ? "Do začiatku prípravy" : career.league ? "Do najbližšieho kola" : "Do najbližšieho zápasu"}</button>}
      </div>
    </div>
    {!compact && <p className="mt-3 text-xs leading-6 text-muted">Pri posune dňa až +{recovery.team} energie pre tím a +{recovery.player} pre hráča.</p>}
    {event !== null && (!compact || !next) && <p className="text-xs leading-6 text-muted">{career.league ? "Najbližšie kolo" : "Najbližší zápas"} · {gameDateLabel(event)}</p>}
    {!compact && next?.day === career.calendar.day && <p className="mt-2 text-sm text-primary">Dnes je povinný zápas. <Link className="font-bold underline underline-offset-4" href="/hra/zapasy">Otvoriť zápasové centrum</Link></p>}
    {bye && <button className="button-secondary mt-3" type="button" disabled={pending || disabled} onClick={async () => {
      setPending(true); setMessage("");
      try {
        await dispatchCareerCommand(career, {type:"playFixture", fixtureId:post ? postseasonDayId(post) : byeId(career.league!.competitionId, career.league!.nextRound)});
      } catch (error) { setMessage(error instanceof Error ? error.message : "Kolo sa nepodarilo uložiť."); }
      finally { setPending(false); }
    }}>{post ? "Odohrať zápasy AI" : "Spracovať voľné kolo"}</button>}
    {message && <p role="alert" className="mt-3 text-sm text-accent-light">{message}</p>}
  </section>;
}
