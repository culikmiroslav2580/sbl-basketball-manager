import type { Metadata } from "next";
import { TacticsEditor } from "@/src/components/tactics-editor";
export const metadata: Metadata = { title: "Taktika a rotácie | SBL Manager" };
export default function TacticsPage() { return <TacticsEditor />; }
