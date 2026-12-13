import { operatingCost } from "./youth-academy";
import { allStaffContracts } from "./coaching-staff-state";
import { allContracts } from "./players/contract-history";
import { transferEntries } from "./players/transfers";
import { commercialCompetition, type CommercialCompetition } from "./commercial-fixtures";
import { commercialEntries } from "./commercial-state";
import { CLUB_ECONOMY } from "../data/club-economy";
import type { CampaignCareer } from "./career-state";
import { leagueScores } from "./competition/league-state";
import { postseasonView } from "./competition/postseason";
import { preseasonCompetition, preseasonSchedule } from "./competition/preseason";
import { GAME_START_DAY } from "./game-calendar";
import { contractualDay } from "./payroll";

export const LEDGER_VERSION = 1;
export const ledgerCategories = {
  academyOperations: "Prevádzka akadémie", scouting: "Skautský report", playerSigning: "Podpis hráča", staffSigning: "Podpis člena personálu",
  playerWages: "Mzdy hráčov", staffWages: "Mzdy personálu",
  upgrade: "Klubové vylepšenia", matchIncome: "Zápasové príjmy",
  matchCost: "Zápasové náklady", competitionPrize: "Súťažné odmeny",
  sponsorGuarantee: "Garantované sponzorské príjmy", sponsorBonus: "Sponzorské bonusy", marketing: "Marketingové náklady", tickets: "Vstupenky", merchandise: "Merchandising", playerSale: "Predaj hráča", transferFee: "Prestupové náklady", severance: "Odstupné", extensionFee: "Predĺženie kontraktu",
} as const;

export type LedgerCategory = keyof typeof ledgerCategories;
export type LedgerEntry = {
  id: string; day: number; clubId: string; seasonId: string; category: LedgerCategory;
  direction: "income" | "expense"; amountEUR: number; source: string; description: string;
};

/** Source receipts remain authoritative. Only salary payments require new stored rows. */
export function financialLedgers(career: CampaignCareer, competition?: CommercialCompetition) {
  const teams = [career, ...(career.world?.clubs ?? [])];
  const books = new Map(teams.map(team => [team.clubId, {
    version: LEDGER_VERSION, openingCashEUR: team.seasonAccounting?.openingCashEUR ?? team.payroll?.openingCashEUR ?? team.initialBudgetEur,
    openingDay: team.seasonAccounting ? team.seasonAccounting.throughDay + 1 : team.payroll?.startDay ?? GAME_START_DAY, entries: [] as LedgerEntry[],
  }]));
  const closedThrough = career.seasonAccounting?.throughDay ?? -Infinity;
  function add(clubId: string, day: number, category: LedgerCategory, amountEUR: number, source: string,
    direction: LedgerEntry["direction"] = "expense", description: string = ledgerCategories[category]) {
    if (!amountEUR || day <= closedThrough) return;
    books.get(clubId)?.entries.push({
      id: JSON.stringify([career.careerId, career.season, clubId, category, source]), day, clubId, seasonId: career.season,
      category, direction, amountEUR, source, description,
    });
  }
  function match(club: string, day: number, fixture: string, won: boolean, home: boolean) {
    add(club, day, "matchIncome", CLUB_ECONOMY.appearanceEUR + (won ? CLUB_ECONOMY.winEUR : CLUB_ECONOMY.lossEUR), fixture, "income");
    add(club, day, "matchCost", home ? CLUB_ECONOMY.homeCostEUR : CLUB_ECONOMY.awayCostEUR, fixture);
  }
  for (const team of teams) {
    const { clubId } = team;
    for (const row of allContracts(team)) {
      const signed = contractualDay(row.signedAt);
      const assumedDate = !row.generation && team.payroll?.assumedPlayers?.includes(row.playerId);
      const day = signed !== undefined && signed <= career.calendar.day && !assumedDate ? signed : GAME_START_DAY;
      add(clubId, day, "playerSigning", row.signingFeeEUR, row.generation ? `${row.playerId}:${row.generation}` : row.playerId, "expense", `Podpis hráča · ${row.fullName}`);
    }
    for (const row of transferEntries(team)) add(clubId, row.day, row.category, Math.abs(row.amount), row.source,
      row.amount > 0 ? "income" : "expense", row.description);
    for (const [day, level] of team.academy?.payments ?? []) add(clubId, day, "academyOperations", operatingCost(level), String(day));
    for (const task of team.scouting?.tasks ?? []) add(clubId,task.start,"scouting",task.cost,task.id);
    for (const [id, fee, , , day] of allStaffContracts(team.staff))
      add(clubId, day, "staffSigning", fee, team.seasonAccounting || team.staff?.expired ? `${id}:${day}` : id);
    for (const row of team.development?.purchases ?? []) add(clubId, row.gameDay ?? GAME_START_DAY, "upgrade",
      row.costEUR, `${row.upgradeId}:${row.level}`);
    for (const [day, players, staff] of team.payroll?.payments ?? []) {
      add(clubId, day, "playerWages", players, `payroll:${day}`);
      add(clubId, day, "staffWages", staff, `payroll:${day}`);
    }
  }
  for (const row of career.economy?.settlements ?? []) {
    const day = career.calendar.matchDays[row.round - 1];
    add(career.clubId, day, "matchIncome", row.resultAwardEUR + row.appearanceEUR, row.fixtureId, "income");
    add(career.clubId, day, "matchCost", row.operatingCostEUR, row.fixtureId);
  }
  const prep = career.simulation?.results ?? [];
  if (career.economy?.placement) {
    const reward = career.economy.placement;
    const settledDay = Math.floor(reward.settledAt / 86_400_000);
    const day = career.economy.startsAtRound < 21 || settledDay > career.calendar.day
      ? career.calendar.matchDays.at(-1)! : Math.max(career.calendar.matchDays.at(-1)!, settledDay);
    add(career.clubId, day, "competitionPrize", reward.amountEUR, reward.competitionId, "income");
  }
  if (career.world) {
    const schedule = new Map(preseasonSchedule(career.clubId, career.season).map(row => [row.id, row]));
    for (const game of career.world.games) {
      const fixture = schedule.get(game.id)!;
      const day = career.calendar.matchDays[fixture.stage - 1], won = game.homeScore > game.awayScore;
      match(fixture.homeId, day, game.id, won, true);
      match(fixture.awayId, day, game.id, !won, false);
    }
    for (const game of prep.slice(career.world.startsAfterRound)) {
      match(game.opponentClubId, career.calendar.matchDays[game.round - 1], game.fixtureId, game.opponentScore > game.ownScore, !game.home);
    }
    if (prep.length > career.world.startsAfterRound) {
      const competition = preseasonCompetition(career.clubId, career.season, prep, career.world.games);
      if (competition.complete) for (const row of competition.standings) {
        if (row.club.id !== career.clubId) add(row.club.id, career.calendar.matchDays.at(-1)!, "competitionPrize",
          CLUB_ECONOMY.placementEUR[row.rank - 1], competition.id, "income");
      }
    }
  }
  const postseason = postseasonView(career)?.played.map(({ fixture, game }) => ({ ...fixture, ...game })) ?? [];
  for (const game of [...leagueScores(career), ...postseason]) {
    const won = game.homeScore > game.awayScore;
    match(game.homeId, game.day, game.id, won, true);
    match(game.awayId, game.day, game.id, !won, false);
  }
  if (career.commercial) {
    const sport = competition ?? commercialCompetition(career);
    for (const team of teams) if (team.commercial) {
      for (const row of commercialEntries(team.commercial, team.clubId, career.calendar.day, sport)) {
        add(team.clubId, row.day, row.category, row.amountEUR, row.source, row.direction, row.description);
      }
    }
  }
  for (const book of books.values()) book.entries.sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
  return books;
}
