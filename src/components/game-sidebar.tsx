import Link from "next/link";
import { clubs } from "../data/clubs";
import { ClubLogo } from "./club-logo";
import { Icon, Wordmark } from "./ui";

export type GameSection = "overview" | "squad" | "tactics" | "matches" | "standings" | "finance" | "club" | "calendar" | "playoffs" | "training" | "health" | "academy" | "scouting" | "staff" | "commercial" | "transfers" | "history" | "season";

function GameNavigation({ active }: { active: GameSection }) {
  return (
    <nav aria-label="Hlavná herná navigácia" className="mt-5 grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
      {([{ href: "/hra", label: "Prehľad", icon: "overview", id: "overview" }, { href: "/hra/supiska", label: "Súpiska", icon: "people", id: "squad" }, { href: "/hra/trening", label: "Tréning", icon: "people", id: "training" }, { href: "/hra/akademia", label: "Akadémia", icon: "people", id: "academy" }, { href: "/hra/skauting", label: "Skauting", icon: "people", id: "scouting" }, { href: "/hra/personal", label: "Personál", icon: "people", id: "staff" }, { href: "/hra/zdravie", label: "Zdravie", icon: "overview", id: "health" }, { href: "/hra/taktika", label: "Taktika", icon: "tactics", id: "tactics" }, { href: "/hra/zapasy", label: "Zápasy", icon: "court", id: "matches" }, { href: "/hra/kalendar", label: "Kalendár", icon: "overview", id: "calendar" }, { href: "/hra/playoff", label: "Play-off", icon: "court", id: "playoffs" }, { href: "/hra/tabulka", label: "Tabuľka", icon: "finance", id: "standings" }, { href: "/hra/financie", label: "Financie", icon: "finance", id: "finance" }, { href: "/hra/komercia", label: "Komercia", icon: "finance", id: "commercial" }, { href: "/hra/prestupy", label: "Prestupy", icon: "people", id: "transfers" }, { href: "/hra/sezona", label: "Sezóna", icon: "overview", id: "season" }, { href: "/hra/historia", label: "História klubu", icon: "overview", id: "history" }, { href: "/hra/klub", label: "Klub", icon: "club", id: "club" }] as const).map((item) => (
        <Link key={item.href} href={item.href} aria-current={active === item.id ? "page" : undefined} className={`flex items-center gap-3 rounded-sm border-l-2 border-transparent px-3 py-4 text-xs font-bold tracking-wide ${active === item.id ? "game-nav-active text-white" : "text-muted hover:bg-panel hover:text-white"}`}>
          <Icon name={item.icon} className="size-4" />{item.label}
        </Link>
      ))}

    </nav>
  );
}

export function GameSidebar({ clubName, season, active = "overview" }: { clubName?: string; season?: string; active?: GameSection }) {
  const club = clubs.find(item => item.name === clubName);
  return (
    <aside className="border-b border-line bg-[#080e19] p-5 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-b-0 lg:p-7">
      <div className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="SBL Manager – hlavná stránka"><Wordmark /></Link>
        <Link href="/" className="text-[10px] font-bold text-primary lg:hidden">Hlavné menu</Link>
      </div>
      <p className="mt-3 hidden text-[10px] font-bold tracking-wider text-muted uppercase lg:block">REŽIM KARIÉRY</p>
      {clubName && <div className="mt-7 hidden border-y border-line py-5 text-center lg:block">{club && <div className="mb-4 flex justify-center"><ClubLogo club={club} variant="grid" decorative /></div>}<p className="text-[9px] font-extrabold tracking-[.2em] text-accent-light">TVOJA ÉRA</p><p className="mt-2 text-sm font-extrabold text-primary">{clubName}</p></div>}
      <div className="hidden lg:block"><GameNavigation active={active} /></div>
      <details className="mt-5 lg:hidden">
        <summary className="cursor-pointer rounded-sm border border-line bg-surface px-4 py-3 text-xs font-bold text-primary">{active === "season" ? "Sezóna" : active === "history" ? "História klubu" : active === "playoffs" ? "Play-off" : active === "calendar" ? "Herný kalendár" : active === "transfers" ? "Prestupy a kontrakty" : active === "commercial" ? "Komerčný manažment" : active === "finance" ? "Financie" : active === "club" ? "Môj klub" : active === "standings" ? "Ligová tabuľka" : active === "matches" ? "Zápasy a energia" : active === "academy" ? "Akadémia" : active === "scouting" ? "Skauting" : active === "staff" ? "Trénerský personál" : active === "health" ? "Zdravotný prehľad" : active === "training" ? "Individuálny tréning" : active === "tactics" ? "Taktika a rotácie" : active === "squad" ? "Súpiska a trh" : "Prehľad klubu"} <span className="float-right text-[10px] font-medium text-muted">Herná navigácia</span></summary>
        <GameNavigation active={active} />
      </details>
      <Link href="/kariery" className="mt-4 inline-flex text-xs font-bold text-primary">Správca kariér</Link>
      <div className="mt-8 hidden border-t border-line pt-5 lg:mt-auto lg:block">
        <p className="text-[10px] leading-6 text-muted">{season && <>SEZÓNA {season}<br /></>}Lokálna kariéra</p>
        <Link href="/" className="mt-3 inline-flex items-center gap-2 text-[10px] font-bold text-primary"><Icon name="back" className="size-3" />Hlavné menu</Link>
      </div>
    </aside>
  );
}
