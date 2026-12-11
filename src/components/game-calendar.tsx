"use client";

import Link from "next/link";
import { useState } from "react";
import { findClub } from "../data/clubs";
import type { CampaignCareer } from "../lib/career-state";
import { calendarDay, gameDate, gameDateLabel, GAME_START_DAY, MAX_GAME_DAY, monthGrid, shiftMonth } from "../lib/game-calendar";
import { offseason } from "../lib/competition/season-period";
import { CalendarControls } from "./calendar-controls";

function dayDetails(career: CampaignCareer, day: number) {
  const { fixture, result, bye, aiDay } = calendarDay(career, day);
  const title = fixture ? findClub(fixture.opponentClubId)?.name ?? "Zápas" : bye ? "Voľné ligové kolo" : aiDay ? "Zápasy AI" : "Regenerácia";
  const detail = result ? `${result.ownScore} : ${result.opponentScore} · Odohrané`
    : fixture ? `${fixture.home ? "Doma" : "Vonku"} · Naplánované` : bye ? `${bye}. kolo` : "";
  return { fixture, result, bye, aiDay, title, detail };
}

export function UpcomingWeek({ career }: { career: CampaignCareer }) {
  const days = Array.from({ length: Math.min(7, MAX_GAME_DAY - career.calendar.day + 1) }, (_, index) => career.calendar.day + index);
  return <section className="game-panel mt-5 p-5 sm:p-6" aria-labelledby="upcoming-week">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="upcoming-week" className="text-xl font-extrabold uppercase text-white">Najbližších sedem dní</h2>
      <Link href="/hra/kalendar" className="text-xs font-bold text-primary-light underline underline-offset-4">Otvoriť kalendár</Link>
    </div>
    <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
      {days.map(day => {
        const { fixture, title, detail } = dayDetails(career, day);
        return <li key={day} className={`min-w-0 border bg-surface p-3 ${day === career.calendar.day ? "border-accent" : "border-line"}`}>
          <time dateTime={gameDate(day)} className="text-xs font-bold text-primary-light">{day === career.calendar.day ? "Dnes · " : ""}{gameDateLabel(day, { day: "numeric", month: "numeric" })}</time>
          <p className={`mt-2 break-words text-xs font-bold ${fixture ? "text-primary" : "text-muted"}`}>{title}</p>
          {detail && <p className="mt-1 text-[10px] text-muted">{detail}</p>}
        </li>;
      })}
    </ol>
  </section>;
}

const weekdays = ["Po", "Ut", "St", "Št", "Pi", "So", "Ne"];

export function GameCalendarView({ career }: { career: CampaignCareer }) {
  const today = career.calendar.day;
  const firstDay = career.seasonAccounting ? career.seasonAccounting.throughDay + 1 : GAME_START_DAY;
  const [view, setView] = useState<number | null>(null);
  const month = view ?? shiftMonth(today, 0);
  const cells = monthGrid(month);
  const label = gameDateLabel(month, { month: "long", year: "numeric" });
  return <>
    <header>
      <p className="eyebrow text-accent-light">{offseason(career, today) ? "Letná prestávka" : career.league ? "TIPOS SBL" : "Prípravná séria"} · {career.season}</p>
      <h1 className="section-title mt-3">Herný kalendár</h1>
    </header>
    <CalendarControls career={career} />
    <section className="game-panel mt-5 p-3 sm:p-6" aria-label="Mesačný kalendár">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <h2 className="text-xl font-extrabold capitalize text-white sm:text-2xl" aria-live="polite">{label}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="min-h-10 border border-line px-3 text-primary disabled:opacity-40" aria-label="Predchádzajúci mesiac" disabled={month <= shiftMonth(firstDay, 0)} onClick={() => setView(shiftMonth(month, -1))}>←</button>
          <button type="button" className="min-h-10 border border-line px-3 text-xs font-bold text-primary" onClick={() => setView(null)}>Aktuálny mesiac</button>
          <button type="button" className="min-h-10 border border-line px-3 text-primary disabled:opacity-40" aria-label="Nasledujúci mesiac" disabled={month >= shiftMonth(MAX_GAME_DAY, 0)} onClick={() => setView(shiftMonth(month, 1))}>→</button>
        </div>
      </div>
      <table className="w-full table-fixed border-separate border-spacing-1 text-left">
        <caption className="sr-only">{label}</caption>
        <thead><tr>{weekdays.map(day => <th key={day} scope="col" className="pb-2 text-center text-xs text-muted">{day}</th>)}</tr></thead>
        <tbody>{Array.from({ length: cells.length / 7 }, (_, week) => <tr key={week}>
          {cells.slice(week * 7, week * 7 + 7).map((day, index) => {
            if (day === null) return <td key={index} />;
            const { fixture, result, title, detail } = dayDetails(career, day);
            return <td key={index} aria-current={day === today ? "date" : undefined} className={`h-12 border align-top sm:h-24 ${day === today ? "border-accent bg-accent/10" : "border-line bg-surface"}`}>
              <div className="p-1 text-center sm:p-2 sm:text-left">
                <time dateTime={gameDate(day)} className="text-xs font-extrabold text-primary">{Number(gameDate(day).slice(-2))}</time>
                {day >= firstDay && <><span className={`mx-auto mt-1 block size-1.5 rounded-full sm:hidden ${result ? "bg-success" : fixture ? "bg-accent-light" : "bg-muted"}`} /><span className="mt-1 block break-words text-[10px] text-muted max-sm:sr-only">{title}{detail && <small className="mt-1 block text-[9px] text-primary">{detail}</small>}</span></>}
              </div>
            </td>;
          })}
        </tr>)}</tbody>
      </table>
      <p className="mt-3 text-xs leading-6 text-muted">Bodky v kalendári · <span className="text-accent-light">Naplánované</span> · <span className="text-success">Odohrané</span> · Regenerácia</p>
      <ul className="mt-4 divide-y divide-line sm:hidden">{cells.flatMap(day => {
        if (day === null) return [];
        const { fixture, bye, aiDay, title, detail } = dayDetails(career, day);
        return fixture || bye || aiDay ? [<li key={day} className="flex justify-between gap-2 py-2 text-xs"><span className="min-w-0 text-primary">{gameDateLabel(day, { day: "numeric", month: "numeric" })} · {title}</span><span className="text-right text-muted">{detail}</span></li>] : [];
      })}</ul>
    </section>
  </>;
}
