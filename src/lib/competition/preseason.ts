import { clubs } from "../../data/clubs";
import { stableHash } from "../players/ratings";
import type { MatchResult } from "../simulation/types";

export type TournamentGame = { id:string; stage:number; homeId:string; awayId:string; homeScore:number; awayScore:number; source:"career"|"model" };
/** A game competition, not official SBL rules. Existing twenty fixture IDs/order stay intact. */
export function preseasonCompetition(clubId:string,season:string,results:readonly MatchResult[]) {
  const opponents=clubs.filter(club=>club.id!==clubId);
  let rotation:(string|null)[]=[...clubs.map(club=>club.id),null];
  const games:TournamentGame[]=[];
  for(let round=0;round<rotation.length-1;round++) {
    const pairs:Array<[string,string]>=[];
    for(let index=0;index<rotation.length/2;index++){
      const a=rotation[index],b=rotation[rotation.length-1-index];
      if(a&&b)pairs.push(round%2?[b,a]:[a,b]);
    }
    const ownPair=pairs.find(pair=>pair.includes(clubId));
    const ownOpponent=ownPair?.find(id=>id!==clubId);
    // A bye round is settled with the last own fixture of the relevant half.
    const stageInHalf=ownOpponent?opponents.findIndex(club=>club.id===ownOpponent)+1:opponents.length;
    for(let half=0;half<2;half++)for(const pair of pairs){
      const stage=stageInHalf+half*opponents.length;
      if(stage>results.length)continue;
      const own=pair.includes(clubId);
      const homeId=own?(half===0?clubId:ownOpponent!):pair[half===0?0:1];
      const awayId=own?(half===0?ownOpponent!:clubId):pair[half===0?1:0];
      const id=`preseason:${season}:${homeId}:${awayId}`;
      if(own){
        const result=results.find(result=>result.round===stage);
        if(!result)continue;
        games.push({id,stage,homeId,awayId,homeScore:result.home?result.ownScore:result.opponentScore,awayScore:result.home?result.opponentScore:result.ownScore,source:"career"});
      }else{
        const seed=`preseason-model-1:${season}:${homeId}:${awayId}`;
        let homeScore=65+stableHash(`${seed}:home`)%34;const awayScore=65+stableHash(`${seed}:away`)%34;
        if(homeScore===awayScore)homeScore++;
        games.push({id,stage,homeId,awayId,homeScore,awayScore,source:"model"});
      }
    }
    rotation=[rotation[0],rotation[rotation.length-1],...rotation.slice(1,-1)];
  }
  games.sort((a,b)=>a.stage-b.stage||a.id.localeCompare(b.id));
  const standings=clubs.map(club=>{
    const performances=games.filter(game=>game.homeId===club.id||game.awayId===club.id).map(game=>({scored:game.homeId===club.id?game.homeScore:game.awayScore,conceded:game.homeId===club.id?game.awayScore:game.homeScore}));
    const wins=performances.filter(game=>game.scored>game.conceded).length;
    const scored=performances.reduce((sum,game)=>sum+game.scored,0),conceded=performances.reduce((sum,game)=>sum+game.conceded,0);
    return {club,played:performances.length,wins,losses:performances.length-wins,scored,conceded,difference:scored-conceded,percentage:performances.length?wins/performances.length*100:0,form:performances.slice(-5).map(game=>game.scored>game.conceded?"V":"P")};
  }).sort((a,b)=>b.wins-a.wins||b.difference-a.difference||b.scored-a.scored||a.club.name.localeCompare(b.club.name,"sk")).map((row,index)=>({...row,rank:index+1}));
  return {id:`preseason:${season}:${clubId}`,games,standings,complete:results.length===opponents.length*2};
}
