import type { Metadata } from "next";
import { SquadBuilder } from "@/src/components/squad-builder";
export const metadata: Metadata = { title: "Analýza tímu | SBL Manager" };
export default function RosterAnalysisPage() { return <SquadBuilder initialView="depth" />; }
