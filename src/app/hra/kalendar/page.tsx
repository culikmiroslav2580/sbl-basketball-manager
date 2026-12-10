"use client";

import { CareerScreen } from "@/src/components/career-screen";
import { GameCalendarView } from "@/src/components/game-calendar";

export default function CalendarPage() {
  return <CareerScreen active="calendar">{career => <GameCalendarView key={career.careerId} career={career} />}</CareerScreen>;
}
