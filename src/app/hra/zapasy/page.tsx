import type { Metadata } from "next";
import { MatchesScreen } from "@/src/components/matches-screen";
export const metadata: Metadata = { title: "Zápasy a energia | SBL Manager" };
export default function MatchesPage() { return <MatchesScreen />; }
