import { validGraduations } from "./academy-graduation";
import { academyCosts, validAcademy } from "./youth-academy";
import { taskCosts, validScouting } from "./scouting";
import { careerCatalog, validGeneratedContract, type GenerationContext } from "./players/generation";
import { validPeriod, type SeasonPeriod } from "./competition/season-period";
import { transferNet, validTransferState } from "./players/transfers";
import { allContracts } from "./players/contract-history";
import type { CommercialCompetition } from "./commercial-fixtures";
import { commercialEntries, commercialNet, validCommercial } from "./commercial-state";
import { paidWages, validPayroll } from "./payroll";
import { validStaff } from "./coaching-staff-state";
import { clubs } from "../data/clubs";
import { INITIAL_BUDGET_EUR } from "../data/game-config";
import { CLUB_ECONOMY } from "../data/club-economy";
import { MANAGERS, ROSTER_SIZE, type AIClub } from "./ai-manager";
import { validContract } from "./career-state";
import { isClubDevelopment } from "./club-development-state";
import { preseasonCompetition, preseasonSchedule } from "./competition/preseason";
import { matchNet, type CompactLine, type GameWorld } from "./game-world";
import { validLifecycleTeam } from "./players/lifecycle";
import { instanceId, validInstance } from "./players/instances";
import { financialSummary } from "./players/economy";
import { cannotField } from "./players/roster";
import { validAdministrative } from "./simulation/fixture-result";
import { WELLBEING } from "../data/player-wellbeing";
import { isTacticsPlan, validateTactics } from "./tactics";
import type { MatchResult } from "./simulation/types";

const integer = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;

function validClub(team: AIClub, careerId: string, season: string, day: number, payrollStart?: number, transferStart?: number) {
  if (!team || team.careerId !== careerId || team.season !== season || team.initialBudgetEur !== INITIAL_BUDGET_EUR
    || !integer(team.budgetEur, 0, Number.MAX_SAFE_INTEGER) || !integer(team.revision, 0, Number.MAX_SAFE_INTEGER)
    || !integer(team.teamEnergy, 0, 99) || !team.manager || !Object.hasOwn(MANAGERS, team.manager.archetype)
    || !integer(team.manager.risk, 35, 90) || !integer(team.manager.preference, 0, 100)
    || !Array.isArray(team.contracts) || (team.contracts.length < 5 && transferStart === undefined) || team.contracts.length > ROSTER_SIZE
    || new Set(team.contracts.map(c => c?.playerId)).size !== team.contracts.length
    || !Array.isArray(team.transactions)
    || !Array.isArray(team.confirmedMatchday) || (team.development && !isClubDevelopment(team.development))
    || (team.staff !== undefined && !validStaff(team.staff, team.initialBudgetEur, day))) return false;
  if (!validAcademy(team, day) || !validGraduations(team) || !validScouting(team,day) || !team.contracts.every(validContract) || !validTransferState(team, day, transferStart, validContract)) return false;
  const historical = allContracts(team);
  if (team.transactions.length !== historical.length || !historical.every(c => validInstance(c.instance, instanceId(careerId, team.clubId, c.playerId, c.generation))
    && team.transactions.filter(t => t?.type === "signing" && t.playerId === c.playerId
      && t.amountEUR === c.signingFeeEUR && t.date === c.signedAt).length === 1)) return false;
  if (!validLifecycleTeam(team, day) || !validPayroll(team, day, payrollStart) || (payrollStart === undefined && team.payroll !== undefined)) return false;
  if (!historical.every(contract=>validGeneratedContract(team,contract))) return false;
  const finance = financialSummary(team);
  const catalog = careerCatalog(team);
  return finance.monthlyPayrollEUR <= finance.monthlyWageCapacityEUR && (team.payroll !== undefined || finance.uncommittedCashEUR >= 0)
    && isTacticsPlan(team.tactics) && (validateTactics(team.tactics, team, catalog).valid
      || !team.confirmedMatchday.length && !team.tactics.rotation.length
        && Object.values(team.tactics.starters).every(id => !id)
        && cannotField(team.contracts, catalog));
}

function validLines(lines: CompactLine[], club: AIClub, points: number, duration: number) {
  if (!Array.isArray(lines) || lines.length < 5 || lines.length > ROSTER_SIZE) return false;
  const ids = new Set(allContracts(club).map(c => c.playerId));
  return new Set(lines.map(line => line?.[0])).size === lines.length
    && lines.every(line => Array.isArray(line) && line.length === 8 && ids.has(line[0])
      && typeof line[1] === "number" && line[1] > 0 && line[1] <= duration && Number.isInteger(line[1] * 8)
      && line.slice(2).every(value => integer(value, 0, 5000)))
    && lines.reduce((sum, line) => sum + line[1], 0) === 5 * duration
    && lines.reduce((sum, line) => sum + line[2], 0) === points;
}

export function validWorld(value: unknown, careerId: string, clubId: string, season: string, results: MatchResult[], leagueIncome = new Map<string, number>(), day = 0, payrollStart?: number, sport?: CommercialCompetition, commercialStart?: number, transferStart?: number, economyRules?: 2, period?: SeasonPeriod & GenerationContext & { lifecycleStart?: number; matchRules?:2 }): value is GameWorld {
  const world = value as GameWorld;
  if (!world || world.version !== 1 || !integer(world.startsAfterRound, 0, results.length)
    || !Array.isArray(world.clubs) || world.clubs.length !== clubs.length - 1 || !Array.isArray(world.games)) return false;
  const byId = new Map(world.clubs.map(team => [team?.clubId, team]));
  if (!clubs.filter(club => club.id !== clubId).every(club => {
    const team = byId.get(club.id);
    return team && team.economyRules === economyRules && team.lifecycleStart === period?.lifecycleStart && team.matchRules===period?.matchRules
      && JSON.stringify(team.generation) === JSON.stringify(period?.generation)
      && (period?.seasonAccounting ? validPeriod(team.seasonAccounting, day, team.seasonOpening)
        && JSON.stringify(team.seasonOpening) === JSON.stringify(period.seasonOpening)
        && team.seasonAccounting.previousSeasonId === period.seasonAccounting.previousSeasonId
        && team.seasonAccounting.sourceRevision === period.seasonAccounting.sourceRevision
        && team.seasonAccounting.throughDay === period.seasonAccounting.throughDay : !team.seasonAccounting)
      && validClub(team, careerId, season, day, payrollStart, transferStart)
      && (sport ? validCommercial(team.commercial, day, commercialStart, team.clubId, sport, economyRules, team) : team.commercial === undefined);
  })) return false;

  const fixtures = new Map(preseasonSchedule(clubId, season).filter(game =>
    !game.user && game.stage > world.startsAfterRound && game.stage <= results.length).map(game => [game.id, game]));
  if (world.games.length !== fixtures.size || new Set(world.games.map(game => game?.id)).size !== fixtures.size) return false;
  const income = new Map(world.clubs.map(team => [team.clubId, 0]));
  const add = (id: string, amount: number) => income.set(id, income.get(id)! + amount);
  for (const game of world.games) {
    const fixture = fixtures.get(game?.id);
    if (!fixture || !integer(game.homeScore, 0, 5000) || !integer(game.awayScore, 0, 5000) || game.homeScore === game.awayScore
      || (game.wellbeingVersion !== undefined && game.wellbeingVersion !== WELLBEING.version)) return false;
    if (game.administrative !== undefined) {
      if (game.wellbeingVersion !== WELLBEING.version || !validAdministrative(game.administrative, game.homeScore, game.awayScore) || game.duration !== 0
        || !Array.isArray(game.homePlayers) || game.homePlayers.length || !Array.isArray(game.awayPlayers) || game.awayPlayers.length) return false;
    } else if (!integer(game.duration, 40, 80) || game.duration % 5 !== 0
      || !validLines(game.homePlayers, byId.get(fixture.homeId)!, game.homeScore, game.duration)
      || !validLines(game.awayPlayers, byId.get(fixture.awayId)!, game.awayScore, game.duration)) return false;
    add(fixture.homeId, matchNet(game.homeScore > game.awayScore, true));
    add(fixture.awayId, matchNet(game.awayScore > game.homeScore, false));
  }
  for (const game of results.slice(world.startsAfterRound)) {
    const opponent = byId.get(game.opponentClubId);
    if (!opponent || !game.opponentPlayers || !game.opponentPlayers.every(row => allContracts(opponent).some(c => c.instance?.id === row.instanceId))) return false;
    add(game.opponentClubId, matchNet(game.opponentScore > game.ownScore, !game.home));
  }
  const tournament = preseasonCompetition(clubId, season, results, world.games);
  if (tournament.complete && world.startsAfterRound < results.length) {
    for (const row of tournament.standings) if (row.club.id !== clubId) add(row.club.id, CLUB_ECONOMY.placementEUR[row.rank - 1]);
  }
  return !!period?.seasonAccounting || world.clubs.every(team => {
    const finance = financialSummary(team);
    const commerce = team.commercial && sport ? commercialNet(commercialEntries(team.commercial, team.clubId, day, sport)) : 0;
    return team.budgetEur === INITIAL_BUDGET_EUR - finance.totalSigningFeesEUR - finance.staffSigningFeesEUR - finance.totalUpgradeCostsEUR + income.get(team.clubId)! + (leagueIncome.get(team.clubId) ?? 0) - paidWages(team.payroll) + commerce + transferNet(team) - taskCosts(team) - academyCosts(team);
  });
}
