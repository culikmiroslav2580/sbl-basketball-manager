"use client";

import { CareerScreen } from "@/src/components/career-screen";
import { ScoutingScreen } from "@/src/components/scouting-screen";

export default function ScoutingPage() {
  return <CareerScreen active="scouting">{career => <ScoutingScreen key={career.careerId} career={career} />}</CareerScreen>;
}
