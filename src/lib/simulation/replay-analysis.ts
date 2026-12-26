import type { MatchEvent, MatchPlayer } from "./types";

/** Derive only from revealed events; unrevealed scores cannot leak through the analysis. */
export function replayAnalysis(events: readonly MatchEvent[], cursor: number) {
  const count = Math.max(0,Math.min(events.length,Math.floor(cursor)));
  const visible = events.slice(0,count);
  let largestOwn = 0, largestOpponent = 0, leadChanges = 0, ties = 0, lastLeader = 0, previousDiff = 0;
  let runSide: MatchEvent["side"] | null = null, runPoints = 0;
  for (const event of visible) {
    const diff = event.ownScore-event.opponentScore;
    largestOwn=Math.max(largestOwn,diff); largestOpponent=Math.max(largestOpponent,-diff);
    const leader=Math.sign(diff);
    if(leader && lastLeader && leader!==lastLeader) leadChanges++;
    if(leader) lastLeader=leader;
    if(diff===0 && previousDiff!==0) ties++;
    previousDiff=diff;
    if(event.points>0) {
      if(runSide!==event.side){runSide=event.side;runPoints=0;}
      runPoints+=event.points;
    }
  }
  // Sample the revealed trajectory uniformly for a responsive, bounded-size graph.
  const length=Math.min(48,visible.length);
  const samples=Array.from({length},(_,i)=>{
    const event=visible[Math.ceil((i+1)*visible.length/length)-1];
    return event.ownScore-event.opponentScore;
  });
  return {largestOwn,largestOpponent,leadChanges,ties,runSide,runPoints,samples,difference:previousDiff};
}

/** Number of events available at the end of a chosen recorded period. */
export function periodEnd(events: readonly MatchEvent[], period: number) {
  const next=events.findIndex(event=>event.period>period);
  return next<0?events.length:next;
}

export function teamBoxScore(rows: readonly MatchPlayer[]) {
  const totals=rows.reduce((sum,row)=>({
    points:sum.points+row.points,rebounds:sum.rebounds+row.rebounds,assists:sum.assists+row.assists,
    steals:sum.steals+row.steals,blocks:sum.blocks+row.blocks,turnovers:sum.turnovers+row.turnovers,
    fieldMade:sum.fieldMade+row.twoMade+row.threeMade,fieldAttempted:sum.fieldAttempted+row.twoAttempted+row.threeAttempted,
    threeMade:sum.threeMade+row.threeMade,threeAttempted:sum.threeAttempted+row.threeAttempted,
    freeMade:sum.freeMade+row.freeMade,freeAttempted:sum.freeAttempted+row.freeAttempted,
  }),{points:0,rebounds:0,assists:0,steals:0,blocks:0,turnovers:0,fieldMade:0,fieldAttempted:0,threeMade:0,threeAttempted:0,freeMade:0,freeAttempted:0});
  const percent=(made:number,attempted:number)=>attempted?made/attempted*100:null;
  const top=[...rows].sort((a,b)=>b.points-a.points||b.assists-a.assists||b.rebounds-a.rebounds||a.playerId.localeCompare(b.playerId))[0];
  return {...totals,fieldPercent:percent(totals.fieldMade,totals.fieldAttempted),
    threePercent:percent(totals.threeMade,totals.threeAttempted),freePercent:percent(totals.freeMade,totals.freeAttempted),
    top:top?{name:top.fullName,points:top.points}:null};
}
