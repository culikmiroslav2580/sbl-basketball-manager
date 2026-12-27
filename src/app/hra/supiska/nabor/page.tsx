import type { Metadata } from "next";
import { SquadBuilder } from "@/src/components/squad-builder";
export const metadata: Metadata = { title: "Náborový plán | SBL Manager" };
export default function RecruitmentPage() { return <SquadBuilder initialView="recruitment" />; }
