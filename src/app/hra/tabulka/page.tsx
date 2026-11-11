import type { Metadata } from "next";
import { LeagueStandings } from "@/src/components/league-standings";
export const metadata: Metadata = { title: "Simulovaná ligová tabuľka | SBL Manager" };
export default function StandingsPage() { return <LeagueStandings />; }
