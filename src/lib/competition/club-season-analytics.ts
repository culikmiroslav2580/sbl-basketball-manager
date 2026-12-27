import type { CampaignCareer } from "../career-state";
import { careerPlayerName } from "../players/generation";
import { leagueClubIds, leagueStandings, LEAGUE_RULES, totalRounds } from "./league-rules";
import { leagueScores, type LeagueGame } from "./league-state";
import { eliminated, playoffLabels, postseasonView } from "./postseason";

export type SeasonScope = "all" | "preparation" | "league" | "postseason";
export type ClubSeasonGame = { id:string;day:number;scope:Exclude<SeasonScope,"all">;opponentId:string;home:boolean;scored:number;conceded:number;administrative:boolean;
  players: {id:string;name:string;points:number}[] };

export function clubSeasonGames(career: CampaignCareer): ClubSeasonGame[] {
  const preparation:ClubSeasonGame[]=(career.simulation?.results??[]).map(result=>({
    id:result.fixtureId,day:career.calendar.matchDays[result.round-1],scope:"preparation",opponentId:result.opponentClubId,home:result.home,
    scored:result.ownScore,conceded:result.opponentScore,administrative:!!result.administrative,
    players:result.players.filter(row=>row.minutes>0).map(row=>({id:row.playerId,name:row.fullName,points:row.points})),
  }));
  const regular=leagueScores(career), stored=new Map(career.league?.games.map(game=>[game.id,game]));
  const post=postseasonView(career);
  function convert(fixture:{id:string;day:number;homeId:string;awayId:string},game:LeagueGame,scope:"league"|"postseason"):ClubSeasonGame[] {
    const home=fixture.homeId===career.clubId;
    if(!home&&fixture.awayId!==career.clubId)return [];
    return [{id:fixture.id,day:fixture.day,scope,opponentId:home?fixture.awayId:fixture.homeId,home,
      scored:home?game.homeScore:game.awayScore,conceded:home?game.awayScore:game.homeScore,administrative:!!game.administrative,
      players:(home?game.home:game.away).filter(row=>row[1]>0).map(row=>({id:row[0],name:careerPlayerName(career,row[0]),points:row[2]}))}];
  }
  return [...preparation,...regular.flatMap(fixture=>{const game=stored.get(fixture.id);return game?convert(fixture,game,"league"):[];}),
    ...(post?.played??[]).flatMap(({fixture,game})=>convert(fixture,game,"postseason"))].sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id));
}

const win=(game:ClubSeasonGame)=>game.scored>game.conceded;
const margin=(game:ClubSeasonGame)=>game.scored-game.conceded;
function record(games:readonly ClubSeasonGame[]) {
  const wins=games.filter(win).length;
  return {played:games.length,wins,losses:games.length-wins,percentage:games.length?wins/games.length*100:null};
}
export function clubSeasonMetrics(input:readonly ClubSeasonGame[],scope:SeasonScope) {
  const games=input.filter(game=>scope==="all"||scope===game.scope).sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id));
  const actual=games.filter(game=>!game.administrative);
  let current=0,currentWin=false,longestWins=0,longestLosses=0;
  games.forEach((g,index)=>{
    const won=win(g);
    current=index&&won===currentWin?current+1:1;
    currentWin=won;
    if(won)longestWins=Math.max(longestWins,current);else longestLosses=Math.max(longestLosses,current);
  });
  const strongest=[...actual.filter(win)].sort((a,b)=>margin(b)-margin(a)||b.scored-a.scored||a.day-b.day||a.id.localeCompare(b.id))[0]??null;
  const bestScore=[...actual].sort((a,b)=>b.scored-a.scored||a.day-b.day||a.id.localeCompare(b.id))[0]??null;
  const scorer=actual.flatMap(game=>game.players.map(p=>({...p,game}))).sort((a,b)=>b.points-a.points||a.game.day-b.game.day||a.id.localeCompare(b.id))[0]??null;
  return {record:record(games),home:record(games.filter(g=>g.home)),away:record(games.filter(g=>!g.home)),onCourt:actual.length,administrative:games.length-actual.length,
    pointsFor:actual.length?actual.reduce((sum,g)=>sum+g.scored,0)/actual.length:null,
    pointsAgainst:actual.length?actual.reduce((sum,g)=>sum+g.conceded,0)/actual.length:null,
    currentStreak:current,currentWin,longestWins,longestLosses,strongest,bestScore,scorer,form:games.slice(-10)};
}

export function seasonJourney(career:CampaignCareer, games=clubSeasonGames(career)) {
  const preparation=record(games.filter(g=>g.scope==="preparation")), regular=record(games.filter(g=>g.scope==="league"));
  const regularRank=regular.played?leagueStandings(leagueScores(career),career.standingsSeed??career.careerId).find(row=>row.clubId===career.clubId)?.rank??null:null;
  const regularComplete=!!career.league&&career.league.nextRound>totalRounds;
  const post=postseasonView(career);
  const ownSeries=post?.series.filter(s=>s.teams.includes(career.clubId));
  const last=ownSeries?.at(-1);
  const status=post?.champion===career.clubId?"Majster ligy":post?.runnerUp===career.clubId?"Finalista ligy":post?.third===career.clubId?"3. miesto":post?.champion?"Sezóna ukončená":post&&eliminated(post,career.clubId)?"Vyradený":last?playoffLabels[last.stage]:post?"Čaká na sériu":"Zatiaľ nezačalo";
  return {preparation,preparationTarget:career.calendar.matchDays.length,regular,regularTarget:(leagueClubIds.length-1)*3,regularRank,regularComplete,
    qualification:regularRank===null?null:regularRank<=LEAGUE_RULES.quarterfinal?"Priamy postup do play-off":regularRank<=LEAGUE_RULES.playIn?"Play-in":"Mimo postupových miest",
    postseason:{record:record(games.filter(g=>g.scope==="postseason")),status}};
}
