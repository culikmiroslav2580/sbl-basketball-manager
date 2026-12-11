import { CareerManagerScreen } from "../../components/career-manager-screen";
import { SiteFooter, SiteHeader } from "../../components/ui";

export const metadata = { title: "Správca kariér | SBL Manager" };

export default function CareersPage() {
  return <><SiteHeader campaign /><main id="obsah" className="page-container flex-1 py-8 sm:py-12"><CareerManagerScreen /></main><SiteFooter /></>;
}
