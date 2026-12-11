import type { Metadata } from "next";
import { ClubHistoryScreen } from "../../../components/club-history-screen";

export const metadata: Metadata = { title: "História klubu | SBL Manager" };
export default function Page() { return <ClubHistoryScreen />; }
