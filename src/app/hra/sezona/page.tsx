import type { Metadata } from "next";
import { SeasonScreen } from "../../../components/season-screen";

export const metadata: Metadata = { title: "Sezóna | SBL Manager" };
export default function Page() { return <SeasonScreen />; }
