import type { Metadata } from "next";
import { FinanceScreen } from "@/src/components/finance-screen";
export const metadata: Metadata = { title: "Financie klubu | SBL Manager" };
export default function FinancePage() { return <FinanceScreen />; }
