import { tradeBetweenAI } from "./players/transfers";
import { exclusiveMarket,ownershipIndex,OPENING_ROSTER_SIZE,openingDraftOrder,type OpeningDraft } from "./players/market-ownership";
import { stableHash } from "./players/ratings";
import { recruitmentPlan } from "./players/recruitment-plan";
import { graduateAI } from "./ai-graduation";
import { aiAcademyDay } from "./ai-academy";
import { scoutDay } from "./ai-scouting";
import { careerCatalog } from "./players/generation";
import { expireStaff } from "./coaching-staff";
import { payClub } from "./payroll";
import { hireAIStaff } from "./ai-coaching";
import { clubs } from "../data/clubs";
import { CLUB_ECONOMY } from "../data/club-economy";
import type { CampaignCareer } from "./career-state";
import { createAI, prepareAI, scoutOpponent, type AIClub } from "./ai-manager";
import { preseasonSchedule } from "./competition/preseason";
import { GAME_START_DAY,MAX_ENERGY } from "./game-calendar";
import { recoveryRates } from "./simulation/energy";
import { resolveFixture, type Administrative } from "./simulation/fixture-result";
import { afterMatch, recoverPlayers } from "./players/wellbeing";
import { unavailable } from "./players/wellbeing-state";
import { WELLBEING } from "../data/player-wellbeing";
import { engineVersionFor } from "./simulation/engine-version";
import { aiTrainingPlan } from "./players/ai-training";
import { applyMatchDevelopment, trainContracts } from "./players/training";
import { matchTeam } from "./simulation/team";
import type { MatchPlayer } from "./simulation/types";

export type AILeagueResult = {
  id: string;
  homeScore: number;
  awayScore: number;
  duration: number;
  administrative?: Administrative;
  wellbeingVersion?: 1;
  homePlayers: CompactLine[];
  awayPlayers: CompactLine[];
};
export type CompactLine = [string, number, number, number, number, number, number, number];
export type GameWorld = {
  version: 1;
  startsAfterRound: number;
  clubs: AIClub[];
  games: AILeagueResult[];
  openingDraft?: OpeningDraft;
};

/** All eleven managers participate in the same snake draft. The user receives a balanced starter roster. */
export function createDraftCareer(career:CampaignCareer):CampaignCareer {
  if(career.world||career.contracts.length||career.calendar.day!==GAME_START_DAY)
    throw new Error("Úvodný draft je možný iba pri novej kariére.");
  const order=openingDraftOrder(career.generation!.seed);
  for(const economical of [false,true]){
    const teams=new Map(clubs.map((club,index)=>{
      const team=createAI(career.careerId,club.id,career.season,index,career.calendar.day,career.economyRules,career.generation,career.matchRules);
      return [club.id,club.id===career.clubId?{...team,manager:{...team.manager,archetype:"balanced" as const}}:team] as const;
    }));
    const blocked=new Set<string>(),picks:OpeningDraft["picks"]=[];
    for(let round=0;round<OPENING_ROSTER_SIZE;round++){
      for(const clubId of round%2?[...order].reverse():order){
        const team=teams.get(clubId)!;
        const next=prepareAI(team,career.calendar.day,undefined,{blocked,maxSignings:1,target:OPENING_ROSTER_SIZE,opening:true,economical});
        if(next.contracts.length!==team.contracts.length+1)continue;
        const playerId=next.contracts.at(-1)!.playerId;
        blocked.add(playerId);teams.set(clubId,next);picks.push({clubId,playerId});
      }
    }
    if(picks.length!==clubs.length*OPENING_ROSTER_SIZE)continue;
    const prepared=Array.from(teams.values()).map(team=>prepareAI(team,career.calendar.day));
    const own=prepared.find(team=>team.clubId===career.clubId)!;
    return {...career,budgetEur:own.budgetEur,contracts:own.contracts,transactions:own.transactions,
      confirmedMatchday:own.confirmedMatchday,tactics:own.tactics,
      world:{version:1,startsAfterRound:0,games:[],clubs:prepared.filter(team=>team.clubId!==career.clubId),
        openingDraft:{version:1,order,picks}}};
  }
  throw new Error("Úvodný draft nedokázal rozdeliť 110 hráčov v rámci finančných pravidiel.");
}

export function createWorld(career: CampaignCareer): GameWorld {
  const world:GameWorld={ version: 1, startsAfterRound: career.simulation?.results.length ?? 0, games: [],
    clubs: clubs.filter(club => club.id !== career.clubId).map((club, index) =>
      createAI(career.careerId, club.id, career.season, index, career.calendar.day, career.economyRules,exclusiveMarket(career)?career.generation:undefined,career.matchRules)) };
  if(!exclusiveMarket(career))return world;
  // Protect an affordable complete user roster during the opening AI draft.
  // Reserve only at initial allocation: all remaining free agents enter the common market.
  const reserve=new Set(recruitmentPlan(career,12).candidates.map(row=>row.player.id));
  const draft=recruitExclusive(world,career,career.calendar.day,12,reserve);
  // In rare seeds, competitors can consume the inexpensive players another manager
  // was counting on. Retry the opening from zero, prioritizing affordable contracts.
  return draft.clubs.every(team=>team.contracts.length===12)?draft:recruitExclusive(world,career,career.calendar.day,12,reserve,true);
}

/** One purchase per club per pass, rotating priority each pass/day. All clubs share a live lock. */
export function recruitExclusive(world:GameWorld,user:Pick<CampaignCareer,"clubId"|"contracts"|"departed"|"careerId">,day:number,passes=1,reserve:ReadonlySet<string>=new Set(),economical=false):GameWorld {
  const clubs=[...world.clubs];
  const target=world.openingDraft&&day<GAME_START_DAY+7?OPENING_ROSTER_SIZE:12;
  const index=ownershipIndex([user,...clubs]);
  const blocked=new Set([...index.owners.keys(),...index.retired,...reserve]);
  for(let pass=0;pass<passes;pass++){
    let acquired=0;
    const offset=(stableHash(user.careerId)+day+pass)%clubs.length;
    for(let i=0;i<clubs.length;i++){
      const n=(offset+i)%clubs.length,team=clubs[n];
      if(team.contracts.length>=target)continue;
      const next=prepareAI(team,day,undefined,{blocked,maxSignings:1,economical,target});
      for(const row of next.contracts)if(!blocked.has(row.playerId)){blocked.add(row.playerId);acquired++;}
      clubs[n]=next;
    }
    if(!acquired)break;
  }
  return {...world,clubs};
}

export function runWorldDay(world: GameWorld, day: number, playing: ReadonlySet<string>, user?:CampaignCareer): GameWorld {
  const recovered={ ...world, clubs: world.clubs.map(team => {
    const club = aiAcademyDay(hireAIStaff(scoutDay(expireStaff(payClub(team, day), day),day), day),day);
    const recovery = recoveryRates(club, playing.has(club.clubId));
    const contracts = recoverPlayers(club, day, recovery.player);
    const trained = trainContracts({ ...club, contracts }, day, playing.has(club.clubId), aiTrainingPlan(club, day));
    return prepareAI(graduateAI({ ...club, teamEnergy: Math.min(MAX_ENERGY, club.teamEnergy + recovery.team), contracts: trained }, day), day);
  }) };
  const traded=user?tradeBetweenAI({...user,world:recovered},day)??recovered:recovered;
  return user&&exclusiveMarket(user)?recruitExclusive(traded,user,day):traded;
}

export const compactLine = (row: MatchPlayer): CompactLine =>
  [row.playerId, row.minutes, row.points, row.assists, row.rebounds, row.steals, row.blocks, row.turnovers];

/** Histories are a projection of authoritative match rows, so totals cannot drift from results. */
export function aiPlayerHistory(career: CampaignCareer, clubId: string, playerId: string) {
  const fixtures = new Map(preseasonSchedule(career.clubId, career.season).map(game => [game.id, game]));
  const background = (career.world?.games ?? []).flatMap(game => {
    const fixture = fixtures.get(game.id)!;
    const rows = fixture.homeId === clubId ? game.homePlayers : fixture.awayId === clubId ? game.awayPlayers : [];
    const line = rows.find(row => row[0] === playerId);
    return line ? [{ fixtureId: game.id, round: fixture.stage, line }] : [];
  });
  const againstUser = (career.simulation?.results ?? []).flatMap(game => {
    const row = game.opponentClubId === clubId && game.opponentPlayers?.find(row => row.playerId === playerId);
    return row ? [{ fixtureId: game.fixtureId, round: game.round, line: compactLine(row) }] : [];
  });
  return [...background, ...againstUser].sort((a, b) => a.round - b.round || a.fixtureId.localeCompare(b.fixtureId));
}

export function matchNet(won: boolean, home: boolean) {
  return CLUB_ECONOMY.appearanceEUR + (won ? CLUB_ECONOMY.winEUR : CLUB_ECONOMY.lossEUR)
    - (home ? CLUB_ECONOMY.homeCostEUR : CLUB_ECONOMY.awayCostEUR);
}

export function settleAI(club: AIClub, rows: MatchPlayer[], energy: number, won: boolean, home: boolean, day: number,
  fixtureId: string, administrative: boolean) {
  const fitness = applyMatchDevelopment(club.contracts, rows, day);
  const updated = { ...club, contracts: afterMatch({ ...club, contracts: fitness }, rows, day, fixtureId, won, administrative),
    teamEnergy: energy, budgetEur: club.budgetEur + matchNet(won, home) };
  const selected = new Set(updated.confirmedMatchday);
  return updated.contracts.some(contract => unavailable(contract) && selected.has(contract.playerId))
    ? prepareAI(updated, day) : updated;
}

export function playBackgroundGames(career: CampaignCareer, world: GameWorld, round: number) {
  const teams = new Map(world.clubs.map(team => [team.clubId, team]));
  const games = [...world.games];
  for (const fixture of preseasonSchedule(career.clubId, career.season)) {
    if (fixture.user || fixture.stage !== round || games.some(game => game.id === fixture.id)) continue;
    const h=teams.get(fixture.homeId)!,a=teams.get(fixture.awayId)!;
    const home = prepareAI(h, career.calendar.day,career.matchRules===2?scoutOpponent(a,careerCatalog(a)):undefined);
    const away = prepareAI(a, career.calendar.day,career.matchRules===2?scoutOpponent(h,careerCatalog(h)):undefined);
    // A legacy scheduling stage can contain the bye round as well. Re-evaluate the rotation after any earlier match.
    const host = home.confirmedMatchday.length ? matchTeam(home, careerCatalog(home), true) : null;
    const guest = away.confirmedMatchday.length ? matchTeam(away, careerCatalog(away), false) : null;
    const result = resolveFixture(host, guest, `${career.careerId}:${fixture.id}:${engineVersionFor(career)}`);
    const own = result.players, opponent = result.opponentPlayers ?? [];
    const won = result.ownScore > result.opponentScore;
    const administrative = !!result.administrative;
    teams.set(home.clubId, settleAI(home, own, administrative ? home.teamEnergy : host!.teamAfter(result.duration), won, true, career.calendar.day, fixture.id, administrative));
    teams.set(away.clubId, settleAI(away, opponent, administrative ? away.teamEnergy : guest!.teamAfter(result.duration), !won, false, career.calendar.day, fixture.id, administrative));
    games.push({ id: fixture.id, homeScore: result.ownScore, awayScore: result.opponentScore,
      duration: result.duration, wellbeingVersion: WELLBEING.version, ...(result.administrative ? { administrative: result.administrative } : {}),
      homePlayers: own.map(compactLine), awayPlayers: opponent.map(compactLine) });
  }
  return { ...world, clubs: Array.from(teams.values()), games };
}
