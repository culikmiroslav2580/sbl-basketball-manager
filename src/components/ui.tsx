import Link from "next/link";
import { SiteNavigation } from "./site-navigation";
import type { SVGProps } from "react";

type IconName = "arrow" | "back" | "pin" | "court" | "people" | "tactics" | "finance" | "club" | "check" | "overview"
  | "calendar" | "training" | "health" | "staff" | "transfers" | "scouting" | "academy" | "standings"
  | "playoffs" | "season" | "commercial" | "history" | "menu" | "close" | "folder";
const paths: Record<IconName, React.ReactNode> = {
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  back: <path d="M20 12H5m6-6-6 6 6 6" />,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
  court: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M12 4v16M3 8a4 4 0 0 1 0 8m18-8a4 4 0 0 0 0 8" /><circle cx="12" cy="12" r="3" /></>,
  people: <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m3 11v-3a6 6 0 0 0-3-5" /></>,
  tactics: <><circle cx="5" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M5 16V9a3 3 0 0 1 3-3h5m-3-3 3 3-3 3m5 6 5 5m0-5-5 5" /></>,
  finance: <><path d="M3 21h18M5 21V11m5 10V7m5 14V4m5 17V9" /></>,
  club: <><path d="m3 9 9-6 9 6H3Zm2 3v6m7-6v6m7-6v6M3 21h18" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="1" /><path d="M7 3v4m10-4v4M3 10h18m-14 5h3m4 0h3m-10 3h3" /></>,
  training: <path d="M3 10v4m3-7v10m12-10v10m3-7v4M6 12h12" />,
  health: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M12 8v8m-4-4h8" /></>,
  staff: <><rect x="4" y="7" width="16" height="13" rx="1" /><path d="M8 7V4h8v3M4 13h16m-10 0v2h4v-2" /></>,
  transfers: <path d="M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4" />,
  scouting: <><circle cx="10" cy="10" r="6" /><path d="m15 15 6 6M7 10h6m-3-3v6" /></>,
  academy: <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v5c3 3 9 3 12 0v-5m4-2v7" />,
  standings: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 9h18M3 14h18M9 4v16" /></>,
  playoffs: <path d="M8 3h8v7a4 4 0 0 1-8 0V3ZM8 5H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 3v5m-4 2h8" />,
  season: <path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0" />,
  commercial: <><path d="M3 10h18l-2-6H5l-2 6Zm2 0v10h14V10m-9 10v-6h4v6" /></>,
  history: <><path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="m5 5 14 14m0-14L5 19" />,
  folder: <path d="M3 6h7l2 3h9v10H3V6Z" />,
  overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
};

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>;
}

/** Text identity only; no official sponsor or club assets. */
export function Wordmark({ light = false }: { light?: boolean }) {
  return <span className={`inline-flex items-center gap-2.5 whitespace-nowrap ${light ? "text-white" : "text-primary"}`}><span className="border-r border-current/20 pr-2.5 text-2xl leading-none font-extrabold tracking-[-0.08em]">SBL<span className="text-accent">.</span></span><span className="text-[10px] font-extrabold tracking-[0.16em]">MANAGER</span></span>;
}

export function SiteHeader({ campaign = false }: { campaign?: boolean }) {
  return (
    <header className="relative z-40 border-b border-line bg-[#090f1a]">
      <div className="page-container">
        <div className="flex min-h-21 items-center justify-between gap-4 py-4">
          <Link href="/" aria-label="SBL Manager – hlavná stránka"><Wordmark /></Link>
          {campaign ? (
            <Link href="/" className="flex items-center gap-2 py-2 text-xs font-bold text-primary"><Icon name="back" className="size-4" />Hlavné menu</Link>
          ) : (
            <>
              <SiteNavigation />
              <div className="flex items-center gap-6">
                <span className="hidden border-l border-line pl-6 text-xs font-bold text-muted lg:block">REŽIM KARIÉRY</span>
                <Link href="/kampan" className="button-primary min-h-10 gap-3 px-4 py-3 text-[10px]">ZAČAŤ KARIÉRU<Icon name="arrow" className="size-4" /></Link>
              </div>
            </>
          )}
        </div>
        {!campaign && <SiteNavigation mobile />}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return <footer className="border-t border-line bg-[#090f1a] py-8"><div className="page-container flex flex-col justify-between gap-6 md:flex-row md:items-center"><Link href="/" aria-label="SBL Manager – hlavná stránka"><Wordmark /></Link><p className="max-w-xl text-[10px] leading-relaxed text-muted">Neoficiálny basketbalový manažér. Bez oficiálneho prepojenia s TIPOS, ligou či klubmi.<br />Názvy klubov slúžia na ich identifikáciu. Herné údaje sú ilustračné.</p><span className="text-[10px] font-bold tracking-wider text-primary">VYTVORENÉ PRE BASKETBAL.</span></div></footer>;
}
