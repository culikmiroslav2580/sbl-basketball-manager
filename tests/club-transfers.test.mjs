import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../scripts/audit-league-season.mjs";
const {createSingleplayerBase,parseCampaign}=load("../src/lib/career-state.ts");
const {executeGameCommand,prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {careerCatalog}=load("../src/lib/players/generation.ts");
const {exclusiveAvailable,validExclusiveOwnership,ownershipIndex}=load("../src/lib/players/market-ownership.ts");
const {competitiveAssessment,rivalContractOffers}=load("../src/lib/players/competitive-offers.ts");
const {clubTransferQuote,transferEntries}=load("../src/lib/players/transfers.ts");
const {advanceGameTime}=load("../src/lib/daily-events.ts");
const {nextScheduledMatch}=load("../src/lib/game-calendar.ts");
const {playNextMatch}=load("../src/lib/simulation/campaign.ts");
const {repairMatchday}=load("../src/lib/players/campaign-actions.ts");
const {recordPlayingTime}=load("../src/lib/players/playing-time.ts");
const {availableMatchday}=load("../src/lib/players/roster.ts");

const fresh=()=>prepareCareerForCommands(createSingleplayerBase("handlova","club-transfer-test","2026-09-24T00:00:00.000Z"));
const command=(c,cmd)=>executeGameCommand(c,{version:1,requestId:"req-"+c.revision,expectedRevision:c.revision,command:cmd},{actorId:"local",careerId:c.careerId,clubId:c.clubId,role:"local"});
test("competitive free agent rejects a losing bid and records the winning wage with no duplicated ownership",()=>{
 const c=fresh();
 const player=exclusiveAvailable(c,careerCatalog(c)).find(p=>rivalContractOffers(c,p).length&&competitiveAssessment(c,p,30).allowed);
 assert.ok(player);
 const before=JSON.stringify(c);
 assert.equal(command(c,{type:"signPlayer",playerId:player.id,wagePremium:0}).ok,false);
 assert.equal(JSON.stringify(c),before);
 const quote=competitiveAssessment(c,player,30);
 const result=command(c,{type:"signPlayer",playerId:player.id,wagePremium:30});
 assert.ok(result.ok,result.message);assert.equal(result.state.contracts.at(-1).monthlyWageEUR,quote.monthlyWageEUR);
 assert.ok(validExclusiveOwnership(result.state));assert.deepEqual(parseCampaign(JSON.stringify(result.state)),result.state);
});
test("club-to-club purchase moves cash and athlete atomically, rejects replay and validates paired evidence",()=>{
 let c=fresh(),deal;
 for(let i=0;i<100&&!deal;i++){
   const fixture=nextScheduledMatch(c);
   if(fixture?.day===c.calendar.day){
     if(availableMatchday(c.contracts,careerCatalog(c)).length>=5)c=repairMatchday(c,careerCatalog(c));
     c=playNextMatch(c,fixture.fixtureId,careerCatalog(c));
   }else c=advanceGameTime(c,"day");
   for(const seller of c.world.clubs)for(const row of seller.contracts){
     const quote=clubTransferQuote(seller,c,row.playerId,c.calendar.day);
     if(quote?.allowed){deal={seller,row,quote};break;}
   }
 }
 assert.ok(deal,"expected eligible listed player");
 const {seller,row,quote}=deal, cmd={type:"clubTransfer",sellerId:seller.clubId,buyerId:c.clubId,playerId:row.playerId,expectedPrice:quote.price};
 const request=Array.from({length:4},(_,i)=>i).reduce((r,i)=>recordPlayingTime({...r,playingTime:i===0?undefined:r.playingTime},c.calendar.day-3+i,"request-match-"+i,0,28),row);
 const requestSeller={...seller,contracts:seller.contracts.map(r=>r===row?request:r)};
 const discount=clubTransferQuote(requestSeller,c,row.playerId,c.calendar.day);
 assert.ok(discount.requested);assert.ok(discount.minimumPrice<=quote.minimumPrice);
 const low=quote.minimumPrice-100;
 if(low>=100){
  const rejected=clubTransferQuote(seller,c,row.playerId,c.calendar.day,low);
  assert.equal(rejected.allowed,false);assert.equal(rejected.counteroffer,quote.minimumPrice);
  assert.equal(command(c,{...cmd,offeredPrice:low}).ok,false);
 }
 const negotiated=clubTransferQuote(seller,c,row.playerId,c.calendar.day,quote.minimumPrice);
 assert.ok(negotiated.allowed);assert.equal(negotiated.referencePrice,quote.price);
 assert.equal(command(c,{...cmd,expectedPrice:quote.price+100,offeredPrice:negotiated.price}).ok,false);
 const result=command(c,{...cmd,offeredPrice:negotiated.price});assert.ok(result.ok,result.message);const next=result.state;
 const oldClub=next.world.clubs.find(t=>t.clubId===seller.clubId), incoming=next.contracts.at(-1);
 assert.equal(oldClub.budgetEur,seller.budgetEur+negotiated.price-negotiated.levy);
 assert.equal(next.budgetEur,c.budgetEur-negotiated.price);
 assert.equal(incoming.transferFrom,seller.clubId);assert.equal(incoming.playingTime,undefined);
 assert.deepEqual(incoming.instance,{...row.instance,id:incoming.instance.id});
 assert.equal(ownershipIndex([next,...next.world.clubs]).owners.get(row.playerId),c.clubId);
 assert.equal(transferEntries(oldClub).filter(e=>e.category==="playerSale").at(-1).amount,negotiated.price);
 assert.equal(command(next,cmd).ok,false);
 assert.deepEqual(parseCampaign(JSON.stringify(next)),next);
 const corrupt=structuredClone(next);corrupt.contracts.at(-1).transferFrom="levice";
 if(seller.clubId==="levice")corrupt.contracts.at(-1).transferFrom="handlova";
 assert.equal(parseCampaign(JSON.stringify(corrupt)),null);
 // The AI buyer's counteroffer has a bounded maximum even with a fully funded empty roster.
 const other=c.world.clubs.find(t=>t.clubId!==seller.clubId);
 const solventBuyer={...other,contracts:[],departed:undefined,payroll:undefined,staff:undefined,budgetEur:750000};
 const saleQuote=clubTransferQuote(seller,solventBuyer,row.playerId,c.calendar.day);
 assert.ok(saleQuote?.allowed);
 const high=clubTransferQuote(seller,solventBuyer,row.playerId,c.calendar.day,saleQuote.maximumPrice+100);
 assert.equal(high.allowed,false);assert.equal(high.counteroffer,saleQuote.maximumPrice);
 assert.ok(clubTransferQuote(seller,solventBuyer,row.playerId,c.calendar.day,high.counteroffer).allowed);
});
