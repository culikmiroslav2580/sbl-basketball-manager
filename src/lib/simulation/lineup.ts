import { POSITIONS, type Position } from "../players/types";

export type RotationParticipant = { player: {id:string}; roleMinutes?: Record<Position,number>; starter?:Position };
export type CourtSlot = {playerId:string; role:Position};

/**
 * Decompose the integer player/position minute matrix into 40 matchings.
 * A player with all remaining minutes allocated is mandatory; matching the
 * five roles and every mandatory player preserves the residual feasibility.
 */
export function courtSchedule(participants:readonly RotationParticipant[]):CourtSlot[][] {
  const rows=participants.map(p=>({id:p.player.id,starter:p.starter,original:p.roleMinutes!,remaining:{...p.roleMinutes!}}));
  const result:CourtSlot[][]=[];
  const total=(row:typeof rows[number])=>POSITIONS.reduce((sum,role)=>sum+row.remaining[role],0);
  if(rows.some(row=>POSITIONS.some(role=>!Number.isInteger(row.remaining[role])||row.remaining[role]<0)||total(row)>40)
    ||POSITIONS.some(role=>rows.reduce((sum,row)=>sum+row.remaining[role],0)!==40))throw new Error("Neplatný pozičný rozpis minút.");
  for(let minute=0;minute<40;minute++){
    const left=40-minute, mandatory=new Set(rows.filter(row=>total(row)===left).map(row=>row.id));
    const previous=result.at(-1);
    const choices=POSITIONS.map(role=>rows.filter(row=>row.remaining[role]>0).sort((a,b)=>{
      const priority=(row:typeof rows[number])=> (minute===0&&row.starter===role?1000:0)
        +(mandatory.has(row.id)?100:0) + ((minute+1)*row.original[role]/40-(row.original[role]-row.remaining[role]))*6
        +(previous?.some(slot=>slot.role===role&&slot.playerId===row.id)?4:0)
        + (minute<4&&row.starter===role?10:0);
      return priority(b)-priority(a)||a.id.localeCompare(b.id);
    }));
    const used=new Set<string>(), slots:CourtSlot[]=[];
    const search=(index:number):boolean=>{
      if(index===5)return [...mandatory].every(id=>used.has(id));
      if([...mandatory].filter(id=>!used.has(id)).length>5-index)return false;
      for(const row of choices[index]){
        if(used.has(row.id))continue;
        used.add(row.id);slots.push({playerId:row.id,role:POSITIONS[index]});
        if(search(index+1))return true;
        slots.pop();used.delete(row.id);
      }
      return false;
    };
    if(!search(0))throw new Error("Rotáciu nemožno rozložiť na päť rozdielnych hráčov.");
    for(const slot of slots)rows.find(row=>row.id===slot.playerId)!.remaining[slot.role]--;
    result.push([...slots]);
  }
  return result;
}
