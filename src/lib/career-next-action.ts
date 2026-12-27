import { formatBudget } from "../data/clubs";
import type { CampaignCareer } from "./career-state";
import type { GameCommand } from "./domain/game-commands";
import { advanceTarget } from "./daily-events";
import { gameDateLabel, nextScheduledMatch } from "./game-calendar";
import { nextLeagueRound } from "./competition/league-state";
import { totalRounds } from "./competition/league-rules";
import { eliminated, postseasonDayId, postseasonView } from "./competition/postseason";
import { byeId } from "./competition/league-play";
import { offseason } from "./competition/season-period";
import { careerRosterCatalog } from "./players/generation";
import { availableMatchday, MATCHDAY_RULES } from "./players/roster";
import { matchReadiness } from "./simulation/campaign";

type ActionKind = "recruit" | "lineup" | "advance" | "match" | "forfeit" | "bye" | "league" | "prize" | "postseason" | "eliminated" | "season" | "summer" | "unavailable";
type ActionBase = { kind: ActionKind; title: string; detail: string; label: string };
export type CareerNextAction = ActionBase & ({ href: string; command?: never } | { command: GameCommand; href?: never } | { href?: never; command?: never });

/** The next meaningful action, derived solely from the current committed local career. */
export function careerNextAction(career: CampaignCareer): CareerNextAction {
  const post = postseasonView(career);
  const own = nextScheduledMatch(career);
  const day = career.calendar.day;
  const event = advanceTarget(career, "event");

  // Phase transitions and AI-only rounds must work even when the user's roster is empty.
  if (post?.champion) return { kind: "season", title: "Sezóna je ukončená", detail: "Skontroluj výsledky a uzávierku pred vstupom do ďalšieho ročníka.", label: "Súhrn sezóny", href: "/hra/sezona" };
  if (post && eliminated(post, career.clubId)) return { kind: "eliminated", title: "Tvoj klub bol vyradený", detail: "Zostávajúce série môžeš dosimulovať na obrazovke play-off.", label: "Otvoriť play-off", href: "/hra/playoff" };
  if (career.league && !post && career.league.nextRound === totalRounds + 1) return {
    kind: "postseason", title: "Základná časť skončila", detail: "Otvor vyraďovaciu časť a pozri si nasadenie klubov.", label: "Otvoriť play-in a play-off", command: {type:"enterPostseason"},
  };
  if (!career.league && (career.simulation?.results.length ?? 0) === career.calendar.matchDays.length) return career.economy?.placement
    ? { kind: "league", title: "Príprava skončila", detail: `${career.economy.placement.rank}. miesto v príprave · pripísaná odmena ${formatBudget(career.economy.placement.amountEUR)}. Tím môže vstúpiť do základnej časti.`, label: "Vstúpiť do ligy", command: {type:"enterLeague"} }
    : { kind: "prize", title: "Uzávierka prípravnej série", detail: "Pred vstupom do ligy treba pripísať jednorazovú prípravnú odmenu.", label: "Otvoriť financie", href: "/hra/financie" };

  if (career.league && !own) {
    const required = post?.pending[0] ?? nextLeagueRound(career)[0];
    if (required?.day === day) return {
      kind:"bye", title:post ? "Dnes hrajú ostatné kluby" : "Dnes máš voľné kolo",
      detail:"Spracuj výsledky ostatných klubov, aby kalendár mohol pokračovať.",
      label:post ? "Odohrať zápasy AI" : "Spracovať voľné kolo",
      command:{type:"playFixture",fixtureId:post ? postseasonDayId(post.pending[0]) : byeId(career.league.competitionId,career.league.nextRound)},
    };
    if (event !== null) return { kind:"advance", title:"Najbližší súťažný termín", detail:gameDateLabel(event), label:"Posunúť sa na ďalšie kolo",command:{type:"advanceGameDay",mode:"event"} };
  }

  const catalog = careerRosterCatalog(career);
  const available = availableMatchday(career.contracts,catalog).length;
  const ready = matchReadiness(career,catalog);
  if (available < MATCHDAY_RULES.minimumPlayers) {
    if (own?.day === day && ready.injuryDefault) return {
      kind:"forfeit",title:"Hráči chýbajú pred zápasom",detail:"Doplň súpisku alebo skontroluj možnosť kontumácie v zápasovom centre.",
      label:"Otvoriť náborový plán",href:"/hra/supiska/nabor",
    };
    return { kind:"recruit",title:"Doplň dostupnú súpisku",detail:`${available} z 5 potrebných hráčov. Bez legálnej päťky nevstúpiš do bežného zápasu.`,label:"Otvoriť náborový plán",href:"/hra/supiska/nabor" };
  }
  if (!ready.validation?.valid) return {
    kind:"lineup",title:"Priprav zápasovú zostavu",detail:`${available} spôsobilých hráčov. Automatická zostava vytvorí nomináciu, päťku a rotáciu; herný štýl ostane zachovaný.`,
    label:"Zostaviť nomináciu a rotáciu",command:{type:"repairLineup"},
  };
  if (own?.day === day && ready.valid) return { kind:"match",title:"Dnes hráš zápas",detail:"Nominácia a taktika sú platné. Vyber si okamžitú simuláciu alebo prehrávanie zápasu.",label:"Do zápasového centra",href:"/hra/zapasy" };
  if (event !== null) return offseason(career,day)
    ? {kind:"summer",title:"Letná prestávka",detail:`Príprava začína ${gameDateLabel(event)}. Tréning, mzdy a zmluvy sa spracujú pri posune času.`,label:"Do začiatku prípravy",command:{type:"advanceGameDay",mode:"event"}}
    : {kind:"advance",title:"Mužstvo je pripravené",detail:`Do ďalšieho termínu zostáva ${event-day} ${event-day===1?"deň":event-day<5?"dni":"dní"}. ${gameDateLabel(event)}.`,label:"Posunúť sa na ďalší termín",command:{type:"advanceGameDay",mode:"event"}};
  return {kind:"unavailable",title:"Ďalší termín nie je dostupný",detail:"Skontroluj kalendár a stav súťaže.",label:"Otvoriť kalendár",href:"/hra/kalendar"};
}
