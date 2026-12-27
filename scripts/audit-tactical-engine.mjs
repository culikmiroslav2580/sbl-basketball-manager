import { load } from "./audit-league-season.mjs";
const {createSingleplayerBase}=load("../src/lib/career-state.ts");
const {prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {careerCatalog}=load("../src/lib/players/generation.ts");
const {matchTeam}=load("../src/lib/simulation/team.ts");
const {simulateMatch}=load("../src/lib/simulation/engine.ts");
const career=prepareCareerForCommands(createSingleplayerBase("handlova","tactical-calibration","2026-09-24T00:00:00.000Z"));
const n=Number(process.argv[2]??100);
const base={tempo:"balanced",offense:"balanced",defense:"man",intensity:"standard"};
const variants={neutral:{},zone:{defense:"zone"},high:{intensity:"high"},conserve:{intensity:"conserve"},fast:{tempo:"fast"},slow:{tempo:"slow"},threes:{offense:"threes"},inside:{offense:"inside"}};
for(const live of [false,true]){
 const totals=Object.fromEntries(Object.keys(variants).map(k=>[k,{wins:0,margin:0,games:0,fouls:0,freeThrows:0,energy:0}]));
 for(const team of career.world.clubs){
  const prepared=matchTeam(team,careerCatalog(team),false);
  const side={...prepared,settings:base,bonuses:{...prepared.bonuses,liveLineups:live}};
  for(let i=0;i<n;i++)for(const [name,change] of Object.entries(variants)){
   let telemetry;
   const r=simulateMatch(side.participants,{...base,...change},`tactical-calibration:${team.clubId}:${i}`,side.bonuses,t=>telemetry=t,side);
   const v=totals[name];v.games++;v.wins+=Number(r.ownScore>r.opponentScore);v.margin+=r.ownScore-r.opponentScore;
   v.fouls+=telemetry.fouls?.own??0;v.freeThrows+=telemetry.opponent.freeAttempted;
   v.energy+=r.players.reduce((sum,p)=>sum+(p.energyBefore-p.energyAfter),0);
  }
 }
 console.log(JSON.stringify({engine:live?"0.5":"0.4",variants:Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,{games:v.games,winPct:v.wins/v.games*100,margin:v.margin/v.games,ownFouls:live?v.fouls/v.games:null,opponentFreeThrows:v.freeThrows/v.games,playerEnergyUsed:v.energy/v.games}]))}));
}
