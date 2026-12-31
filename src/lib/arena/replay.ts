import type { MatchEvent } from "../simulation/types";
import { COURT } from "./scene";
import { clamp,lerp3,random,seedHash,type Vec3 } from "./math";
import { color,type Color } from "./geometry";

export type ArenaPlayer={side:"own"|"opponent";position:Vec3;facing:number;actor:boolean;pose:"ready"|"shoot"|"run";stride:number};
export type ArenaFrame={players:ArenaPlayer[];ball:Vec3|null;target:number;made:boolean;progress:number};
export type ReplayInput={fixtureId:string;cursor:number;event?:MatchEvent;previousEvent?:MatchEvent;home:boolean;showPlayers:boolean};
export const ballRadius=.123;

/** Home and visiting teams exchange ends at half-time; all OT follows second half. */
export function attackingEnd(side:MatchEvent["side"],home:boolean,period:number):number{
  return ((side==="own")===home?1:-1)*(period<2?1:-1);
}
const isFree=(event:MatchEvent)=>["freeThrows","freeThrows3","bonusThrows","decider"].includes(event.kind);
const isThree=(event:MatchEvent)=>event.kind==="three"||event.kind==="andOneThree";
const shooting=(event:MatchEvent)=>event.kind!=="turnover";
const smooth=(t:number)=>t*t*(3-2*t);
function idlePlayers(home:boolean):ArenaPlayer[]{
  return (["own","opponent"] as const).flatMap(side=>Array.from({length:5},(_,i)=>{
    const end=attackingEnd(side,home,0);return {side,position:[end*(-2.3-(i%2)*2.1),0,(i-2)*2.2] as Vec3,facing:end,actor:false,pose:"ready" as const,stride:0};
  }));
}
function jumpArc(from:Vec3,to:Vec3,t:number,height:number):Vec3{
  const p=lerp3(from,to,t);return [p[0],p[1]+Math.sin(Math.PI*t)*height,p[2]];
}
function layout(input:ReplayInput):{players:ArenaPlayer[];start:Vec3;target:number;attack:MatchEvent["side"]}{
  const event=input.event!;
  const end=attackingEnd(event.side,input.home,event.period),rand=random(seedHash(input.fixtureId+":"+input.cursor));
  const lane=rand()>.5?1:-1,offset=rand()*.7;
  const shotX=isFree(event)?7.8:event.kind==="putback"?11.55:isThree(event)?5.2:event.kind==="turnover"?4.2:9.2+offset;
  const shotZ=isFree(event)?0:event.kind==="putback"?.55*lane:isThree(event)?lane*(.6+rand()*2.2):event.kind==="turnover"?lane*2.7:lane*(.6+rand()*2.4);
  const attack:Vec3[]=isFree(event)?[[shotX*end,0,0],[10.5*end,0,-2.8],[11.5*end,0,2.85],[5.3*end,0,-4],[5*end,0,4]]:
    [[shotX*end,0,shotZ],[6.15*end,0,-5.7*lane],[10.7*end,0,5.7*lane],[11.0*end,0,-3.3*lane],[3.1*end,0,3.8*lane]];
  const defend:Vec3[]=isFree(event)?[[12*end,0,-2.8],[12*end,0,2.85],[9.2*end,0,-2.8],[6*end,0,-4.8],[6*end,0,4.8]]:
    [[(shotX+.9)*end,0,shotZ-.55*lane],[7.3*end,0,-4.6*lane],[11.4*end,0,4.2*lane],[11.8*end,0,-2.2*lane],[4.4*end,0,2.9*lane]];
  const players:ArenaPlayer[]=[];
  for(const side of ["own","opponent"] as const){
    const attacking=side===event.side;
    (attacking?attack:defend).forEach((position,i)=>players.push({side,position,facing:attacking?end:-end,actor:attacking&&i===0,pose:"ready",stride:i*.9}));
  }
  return {players,start:[attack[0][0],1.6,attack[0][2]],target:end,attack:event.side};
}
/** A deterministic illustration of recorded possession outcomes, never player tracking.
 * Neither input nor simulation state is modified. Older records/no-events render an empty hall.
 */
export function replayFrame(input:ReplayInput,progress:number):ArenaFrame{
  const t=clamp(progress,0,1);
  if(!input.showPlayers)return {players:[],ball:null,target:1,made:false,progress:t};
  const event=input.event;
  if(!event)return {players:idlePlayers(input.home),ball:[0,.13,0],target:1,made:false,progress:t};
  const {players,start,target}=layout(input);
  const finalRim:Vec3=[COURT.rimX*target,COURT.rimHeight,0];
  const made=event.points>0,free=isFree(event),turnover=!shooting(event);
  // Tiny deterministic off-ball motion: no real player identities or coordinates are implied.
  for(const [i,p] of players.entries()){
    if(!free){
      const offset=(1-smooth(Math.min(1,t/.36)))*(p.actor?1.9:.7);
      p.position=[p.position[0]-target*offset,0,p.position[2]+Math.sin(i*1.7+t*4)*.20*(1-t)];
      p.pose=t<.30?"run":p.actor&&!turnover&&t<.67?"shoot":"ready";
      p.stride+=t*16;
    }else if(p.actor&&t<.74)p.pose="shoot";
  }
  const actor=players.find(p=>p.actor)!;
  let ball:Vec3;
  if(turnover){
    const defender=players.find(p=>p.side!==event.side)!;
    const dest:Vec3=[defender.position[0],1.1,defender.position[2]];
    if(t<.38)ball=[actor.position[0]+target*.38,.24+Math.abs(Math.sin(t*25))*.9,actor.position[2]];
    else ball=jumpArc([start[0]+target*.25,1.08,start[2]],dest,smooth((t-.38)/.62),.65);
  }else if(free){
    // Multi-throw events contain counts, not an ordered shot-by-shot trace.
    // Use one illustrative trajectory: the recorded number of makes is communicated in text.
    if(t<.13)ball=[start[0]+target*.2,1.72,start[2]];
    else if(t<.75)ball=jumpArc(start,made?finalRim:[finalRim[0]-target*.30,3.30,.26],(t-.13)/.62,2.8);
    else ball=made?lerp3(finalRim,[finalRim[0],.26,0],(t-.75)/.25):jumpArc([finalRim[0]-target*.30,3.30,.26],[finalRim[0]-target*1.3,1.25,1.35],(t-.75)/.25,.25);
  }else if(t<.30){
    ball=[actor.position[0]+target*.42,.23+Math.abs(Math.sin(t*25))*1.16,actor.position[2]];
  }else if(t<.72){
    ball=jumpArc([start[0]+target*.26,1.86,start[2]],made?finalRim:[finalRim[0]-target*.2,3.3,.28],(t-.30)/.42,isThree(event)?3.0:1.75);
  }else{
    ball=made?lerp3(finalRim,[finalRim[0]+target*.2,.21,0],(t-.72)/.28):jumpArc([finalRim[0]-target*.2,3.3,.28],[finalRim[0]-target*2.0,.38,1.8],(t-.72)/.28,.45);
  }
  // Transition from the previous schematic pose (same 5 anonymous slots per side).
  // Seeking or pausing renders just the selected outcome; no prior event is fabricated.
  if(t<.25&&input.previousEvent&&input.cursor>1){
    const previous=replayFrame({...input,cursor:input.cursor-1,event:input.previousEvent,previousEvent:undefined},1);
    const blend=smooth(t/.25);
    for(const [index,p] of players.entries())p.position=lerp3(previous.players[index].position,p.position,blend);
    if(previous.ball)ball=lerp3(previous.ball,ball,blend);
  }
  return {players,ball,target,made,progress:t};
}

function luminance(c:Color){return c[0]*.2126+c[1]*.7152+c[2]*.0722;}
export function jerseyColors(primary:string,home:boolean):{own:Color;opponent:Color}{
  const local=color(primary);
  const visitor=luminance(local)>.57?color("#172635"):color("#f0eee4");
  return home?{own:local,opponent:visitor}:{own:visitor,opponent:local};
}
