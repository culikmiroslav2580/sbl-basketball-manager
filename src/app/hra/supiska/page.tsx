import type { Metadata } from "next";
import { SquadBuilder } from "@/src/components/squad-builder";
export const metadata: Metadata = { title: "Súpiska a hráčsky trh | SBL Manager" };
export default function SquadPage() { return <SquadBuilder />; }
