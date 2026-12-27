"use client";

import Link from "next/link";
import { ClubLogo } from "@/src/components/club-logo";
import { CareerPlayerHighlights } from "@/src/components/club-player-highlights";
import { CareerScreen } from "@/src/components/career-screen";
import { ManagerNextAction } from "@/src/components/manager-next-action";
import { CalendarControls } from "@/src/components/calendar-controls";
import { UpcomingWeek } from "@/src/components/game-calendar";
import { Icon } from "@/src/components/ui";
import { findClub, formatBudget, type Club } from "@/src/data/clubs";
import type { CampaignCareer } from "@/src/lib/career-state";
import { leagueFixtures, leagueStandings, phaseLabel } from "@/src/lib/competition/league-rules";
import { leagueScores, seasonPhase } from "@/src/lib/competition/league-state";
import { playoffLabels, postseasonView } from "@/src/lib/competition/postseason";
import { offseason } from "@/src/lib/competition/season-period";
import { gameDate, gameDateLabel, nextScheduledMatch } from "@/src/lib/game-calendar";
import { financialSummary } from "@/src/lib/players/economy";
import { careerRosterCatalog } from "@/src/lib/players/generation";
import { availableMatchday, validateMatchday } from "@/src/lib/players/roster";
import { POSITIONS } from "@/src/lib/players/types";
import { unavailable } from "@/src/lib/players/wellbeing-state";
import { validateTactics } from "@/src/lib/tactics";

type PostseasonView = ReturnType<typeof postseasonView>;
type RecentResult = {
  id: string;
  opponentClubId: string;
  day: number;
  ownScore: number;
  opponentScore: number;
  competition: string;
};

function clubResults(career: CampaignCareer, scores: ReturnType<typeof leagueScores>, postseason: PostseasonView) {
  const games: RecentResult[] = [];
  for (const result of career.simulation?.results ?? []) {
    games.push({
      id: result.fixtureId, opponentClubId: result.opponentClubId, day: career.calendar.matchDays[result.round - 1],
      ownScore: result.ownScore, opponentScore: result.opponentScore, competition: "Príprava",
    });
  }
  function include(fixture: { id: string; homeId: string; awayId: string; day: number }, homeScore: number, awayScore: number, competition: string) {
    const home = fixture.homeId === career.clubId;
    if (!home && fixture.awayId !== career.clubId) return;
    games.push({
      id: fixture.id, opponentClubId: home ? fixture.awayId : fixture.homeId, day: fixture.day,
      ownScore: home ? homeScore : awayScore, opponentScore: home ? awayScore : homeScore, competition,
    });
  }
  for (const game of scores) include(game, game.homeScore, game.awayScore, "TIPOS SBL");
  for (const { fixture, game } of postseason?.played ?? []) include(fixture, game.homeScore, game.awayScore, playoffLabels[fixture.stage]);
  return games.sort((a, b) => b.day - a.day).slice(0, 5);
}

function nextClubMatch(career: CampaignCareer) {
  const next = nextScheduledMatch(career);
  const league = career.league;
  if (next || !league || career.postseason) return next;
  const fixture = leagueFixtures(career.season, league.startDay, league.finalSeeds).find(row =>
    row.round >= league.nextRound && (row.homeId === career.clubId || row.awayId === career.clubId));
  if (!fixture) return null;
  const home = fixture.homeId === career.clubId;
  return { fixtureId: fixture.id, round: fixture.round, day: fixture.day, home,
    opponentClubId: home ? fixture.awayId : fixture.homeId };
}

function MatchPreview({ career, club, postseason, summer }: { career: CampaignCareer; club: Club; postseason: PostseasonView; summer: boolean }) {
  const next = nextClubMatch(career);
  const opponent = findClub(next?.opponentClubId);
  const playoff = postseason?.pending.find(row => row.id === next?.fixtureId);
  const competition = playoff ? playoffLabels[playoff.stage] : career.league ? "TIPOS SBL" : "Prípravná séria";
  const round = next && (playoff || !career.league ? `${next.round}. zápas` : `${next.round}. kolo`);
  const home = next?.home ? club : opponent;
  const away = next?.home ? opponent : club;
  const today = next?.day === career.calendar.day;
  const until = next ? Math.max(0, next.day-career.calendar.day) : 0;

  return <section className="manager-panel manager-match" aria-labelledby="manager-next-match">
    <div className="manager-panel-heading">
      <h2 id="manager-next-match" className="manager-panel-title">Najbližší zápas</h2>
      {next && <span className="manager-match-status" data-today={today}>{today ? "Zápasový deň" : `O ${until} dní`}</span>}
    </div>
    {next && home && away ? <>
      <p className="manager-match-competition">{competition} · {round}</p>
      <div className="manager-matchup">
        {[home, away].map((team, index) => <div key={team.id} className="manager-match-team">
          <ClubLogo club={team} decorative />
          <div><p>{index === 0 ? "Domáci" : "Hostia"}</p><strong>{team.name}</strong></div>
        </div>)}
        <span className="manager-versus" aria-label="proti">VS</span>
      </div>
      <p className="manager-match-meta"><Icon name="calendar" className="size-4 shrink-0" />
        <time dateTime={gameDate(next.day)}>{gameDateLabel(next.day)}</time>
        <span>{home.venue.name}</span>
      </p>
      <div className="manager-actions">
        <Link href="/hra/taktika" className="button-secondary">Pripraviť taktiku</Link>
        <Link href="/hra/zapasy" className="button-secondary">Zápasové centrum</Link>
      </div>
    </> : <div className="manager-match-empty">
      <p>{postseason?.champion ? "Sezóna je ukončená."
        : postseason ? "Tvoj klub v najbližšom hracom dni nenastúpi."
        : career.league ? "Základná časť je ukončená."
        : "Prípravná séria je ukončená."}</p>
      <Link href={postseason?.champion ? "/hra/sezona" : career.league ? "/hra/playoff" : "/hra/zapasy"} className="button-secondary">
        {postseason?.champion ? "Súhrn sezóny" : career.league ? "Vyraďovacia časť" : "Zápasové centrum"}
      </Link>
    </div>}
    {summer && <p className="manager-highlight-detail mt-3">Letná prestávka · termín prípravy je v hernom kalendári.</p>}
  </section>;
}

function SquadSummary({ career, ready, position, recent }: {
  career: CampaignCareer; ready: boolean; position?: number; recent: RecentResult[];
}) {
  const finance = financialSummary(career);
  const count = career.confirmedMatchday.length;
  return <section className="manager-panel manager-summary" aria-labelledby="manager-summary">
    <div className="manager-panel-heading">
      <h2 className="manager-panel-title" id="manager-summary">Stav mužstva</h2>
      <Link className="manager-text-link" href="/hra/supiska/analyza">Analýza tímu →</Link>
    </div>
    <dl className="manager-summary-grid">
      <div><dt>Podpísaní hráči</dt><dd>{career.contracts.length}</dd></div>
      <div><dt>Nominácia</dt><dd className={ready ? "text-success" : "text-subtle"}>{ready ? `Platná · ${count}` : count ? "Vyžaduje úpravu" : "Nepotvrdená"}</dd></div>
      <div><dt>Hotovosť</dt><dd>{formatBudget(finance.cashEUR)}</dd></div>
      <div><dt>Mzdy hráčov / mesiac</dt><dd>{formatBudget(finance.monthlyPayrollEUR)}</dd><dd className="manager-summary-limit">Strop {formatBudget(finance.monthlyWageCapacityEUR)}</dd></div>
    </dl>
    {(position || recent.length > 0) && <div className="manager-summary-footer">
      {position && <Link className="manager-text-link" href="/hra/tabulka">{position}. miesto v lige</Link>}
      {recent.length > 0 && <ul aria-label="Posledných päť výsledkov" className="manager-form">
        {recent.map(row => {
          const win = row.ownScore > row.opponentScore;
          return <li key={row.id} data-win={win} aria-label={`${win ? "Výhra" : "Prehra"} · ${findClub(row.opponentClubId)?.name ?? "súper"}`}>{win ? "V" : "P"}</li>;
        })}
      </ul>}
    </div>}
  </section>;
}

function Onboarding({ career, ready, starters, tactics }: { career: CampaignCareer; ready: boolean; starters: boolean; tactics: boolean }) {
  const empty = !career.contracts.length;
  const steps = [
    { label: "Podpíš prvých hráčov", href: "/hra/supiska", done: !empty },
    { label: "Zostav zápasovú nomináciu", href: "/hra/supiska", done: ready },
    { label: "Nastav základnú päťku", href: "/hra/taktika", done: starters },
    { label: "Priprav taktiku", href: "/hra/taktika", done: tactics },
    { label: "Odohraj prvý zápas", href: "/hra/zapasy", done: false },
  ];
  return <section className="manager-panel manager-onboarding" aria-labelledby="manager-onboarding">
    <h2 id="manager-onboarding" className="manager-panel-title">{empty ? "Zostav svoj prvý tím" : "Príprava mužstva"}</h2>
    {empty && <>
      <p>Vyber hráčov na trhu a zostav nomináciu na prvý zápas.</p>
      <Link href="/hra/supiska" className="button-primary">OTVORIŤ HRÁČSKY TRH</Link>
    </>}
    <ul className="manager-checklist">
      {steps.map(({ label, href, done }) => <li key={label} data-done={done}>
        <Link href={href}>
          <span aria-hidden="true">{done ? "✓" : "○"}</span>
          {label}<span className="sr-only">{done ? " – splnené" : " – nesplnené"}</span>
        </Link>
      </li>)}
    </ul>
  </section>;
}

function ClubActivity({ career, recent }: { career: CampaignCareer; recent: RecentResult[] }) {
  const injured = career.contracts.filter(unavailable).length;
  const available = availableMatchday(career.contracts, careerRosterCatalog(career)).length;
  const unpaid = financialSummary(career).unpaidWagesEUR;
  return <section className="manager-panel" aria-labelledby="manager-activity">
    <div className="manager-panel-heading">
      <h2 id="manager-activity" className="manager-panel-title">Aktivita klubu</h2>
      {recent.length > 0 && <Link href="/hra/zapasy" className="manager-text-link">Zápasy</Link>}
    </div>
    {(injured > 0 || unpaid > 0 || (career.contracts.length > 0 && available < 8)) && <ul className="manager-warnings">
      {career.contracts.length > 0 && available < 8 && <li><Link href="/hra/supiska/nabor">Dostupná nominácia <strong>{available} / 12</strong> · náborový plán</Link></li>}
      {injured > 0 && <li><Link href="/hra/zdravie">Nedostupní pre zranenie <strong>{injured}</strong></Link></li>}
      {unpaid > 0 && <li><Link href="/hra/financie">Mzdové nedoplatky <strong>{formatBudget(unpaid)}</strong></Link></li>}
    </ul>}
    {recent.length > 0 ? <ul className="manager-results" aria-label="Posledné zápasy">
      {recent.slice(0, 3).map(row => <li key={row.id}>
        <div><strong>{findClub(row.opponentClubId)?.name ?? "Súper"}</strong>
          <p>{row.competition} · <time dateTime={gameDate(row.day)}>{gameDateLabel(row.day, { day: "numeric", month: "short" })}</time></p>
        </div>
        <strong className={row.ownScore > row.opponentScore ? "text-success" : "text-primary"}>{row.ownScore} : {row.opponentScore}</strong>
      </li>)}
    </ul> : <p className="manager-highlight-detail mt-3">Zatiaľ bez odohraného zápasu v tejto sezóne.</p>}
  </section>;
}

function CareerOverview({ career, club }: { career: CampaignCareer; club: Club }) {
  const catalog = careerRosterCatalog(career);
  const ready = validateMatchday(career.confirmedMatchday, career.contracts, catalog).valid;
  const plan = career.tactics;
  const starterIds = plan ? POSITIONS.map(position => plan.starters[position]) : [];
  const starters = starterIds.length === POSITIONS.length && new Set(starterIds).size === POSITIONS.length
    && starterIds.every(id => id && career.confirmedMatchday.includes(id));
  const tactics = !!plan && validateTactics(plan, career, catalog).valid;
  const scores = leagueScores(career);
  const postseason = postseasonView(career);
  const position = scores.length > 0 ? leagueStandings(scores, career.standingsSeed ?? career.careerId)
    .find(row => row.clubId === club.id && row.played)?.rank : undefined;
  const recent = clubResults(career, scores, postseason);
  const empty = career.contracts.length === 0;
  const onboarding = !recent.length && !career.seasonAccounting;
  const summer = offseason(career, career.calendar.day);
  const playoff = postseason?.pending[0];
  const phase = summer ? "Letná prestávka" : postseason?.champion ? "Sezóna ukončená"
    : playoff ? playoffLabels[playoff.stage] : phaseLabel[seasonPhase(career)];

  return <div className="manager-board">
    <section className="manager-club-banner arena-backdrop" aria-labelledby="manager-club">
      <div className="manager-club-banner-inner"><ClubLogo club={club} decorative />
        <div><p className="manager-caption">{phase}</p><h1 id="manager-club">{club.name}</h1><p>{club.venue.name}</p></div>
      </div>
    </section>
    <ManagerNextAction key={career.careerId} career={career} />
    <div className="manager-primary-grid" data-empty={empty}>
      <MatchPreview career={career} club={club} postseason={postseason} summer={summer} />
      {empty ? onboarding ? <Onboarding career={career} ready={ready} starters={starters} tactics={tactics} />
        : <section className="manager-panel manager-onboarding">
          <h2 className="manager-panel-title">Zostav svoj tím</h2><p>V súpiske momentálne nemáš podpísaného hráča.</p>
          <Link href="/hra/supiska" className="button-primary">OTVORIŤ HRÁČSKY TRH</Link>
        </section> : <SquadSummary career={career} ready={ready} position={position} recent={recent} />}
    </div>
    <CalendarControls career={career} compact />
    <UpcomingWeek career={career} />
    <div className="manager-secondary-grid">
      {!empty && onboarding && <Onboarding career={career} ready={ready} starters={starters} tactics={tactics} />}
      {!empty && <CareerPlayerHighlights career={career} compact />}
      <ClubActivity career={career} recent={recent} />
    </div>
  </div>;
}

export default function DashboardPage() {
  return <CareerScreen active="overview">{(career, club) => <CareerOverview career={career} club={club} />}</CareerScreen>;
}
