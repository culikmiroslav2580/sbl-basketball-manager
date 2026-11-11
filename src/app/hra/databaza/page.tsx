import type { Metadata } from "next";
import { WorkingRosterReview } from "@/src/components/working-roster-review";
export const metadata: Metadata = { title: "Pracovná hráčska databáza | SBL Manager" };
export default function DatabasePage() { return <WorkingRosterReview />; }
