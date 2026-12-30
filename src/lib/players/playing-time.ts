import { PLAYER_ROLES } from "../../data/player-wellbeing";
import type { OwnedContract } from "./types";

/** Contract-specific record. An injury or administrative match never enters this history. */
export type PlayingTimeMatch = [day:number, fixtureId:string, minutes:number];
export type PlayingTime = {
  version:1;
  target:number;
  matches:PlayingTimeMatch[];
  requestDay?:number;
};
const historyLimit=8;
const met=(minutes:number,target:number)=>minutes>=Math.ceil(target*.9);
const missed=(minutes:number,target:number)=>minutes<target*.6;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));

export function playingTimeStatus(row:OwnedContract) {
  const state=row.playingTime;
  if(!state)return undefined;
  const count=state.matches.length;
  const average=count?state.matches.reduce((sum,m)=>sum+m[2],0)/count:0;
  const score=state.target===0?80:count?Math.round(clamp(75+65*(average/state.target-1),10,100)):75;
  return {average,target:state.target,score,count,requestDay:state.requestDay,
    label:state.requestDay!==undefined?"Žiada o prestup":score<45?"Nespokojný":score<65?"Chce viac minút":score>=85?"Veľmi spokojný":"Spokojný"};
}

/** A target is established at the first eligible match and held for the life of this contract. */
export function recordPlayingTime(row:OwnedContract,day:number,fixtureId:string,actual:number,roleTarget:number):OwnedContract {
  const previous=row.playingTime;
  if(previous?.matches.some(m=>m[1]===fixtureId))return row;
  const target=previous?.target??roleTarget;
  const matches:PlayingTimeMatch[]=[...(previous?.matches??[]).slice(1-historyLimit),[day,fixtureId,clamp(Math.round(actual),0,80)]];
  const next:PlayingTime={version:1,target,matches,...(previous?.requestDay!==undefined?{requestDay:previous.requestDay}:{})};
  const status=playingTimeStatus({...row,playingTime:next})!;
  const recent=matches.slice(-3);
  if(next.requestDay!==undefined){
    if(recent.length===3&&recent.every(m=>met(m[2],target)))delete next.requestDay;
  }else if(target>0&&matches.length>=4&&status.score<=43&&recent.every(m=>missed(m[2],target)))next.requestDay=day;
  return {...row,playingTime:next};
}

export function wantsTransfer(row:OwnedContract) {return row.playingTime?.requestDay!==undefined;}

/** Reject malformed or impossible contract evidence when loading a career. */
export function validPlayingTime(value:unknown,start:number,end:number):value is PlayingTime {
  if(!value||typeof value!=="object")return false;
  const s=value as PlayingTime;
  if(s.version!==1||!PLAYER_ROLES.some(role=>role.minutes===s.target)||!Array.isArray(s.matches)||s.matches.length<1||s.matches.length>historyLimit)return false;
  const ids=new Set<string>();
  if(!s.matches.every((m,i)=>Array.isArray(m)&&m.length===3&&Number.isSafeInteger(m[0])&&m[0]>=start&&m[0]<=end
    &&(!i||m[0]>=s.matches[i-1][0])&&typeof m[1]==="string"&&m[1].length>0&&m[1].length<=256&&!ids.has(m[1])&&!!ids.add(m[1])
    &&Number.isInteger(m[2])&&m[2]>=0&&m[2]<=80))return false;
  if(s.requestDay===undefined)return true;
  if(!Number.isSafeInteger(s.requestDay)||s.requestDay<start||s.requestDay>s.matches.at(-1)![0]||s.target===0)return false;
  if(s.matches.length<4)return false;
  const requestIndices=s.requestDay<s.matches[0][0]?[-1]:s.matches.flatMap((m,i)=>m[0]===s.requestDay?[i]:[]);
  // A club may play multiple fixtures on one virtual day. Accept only a plausible activation on that day.
  return requestIndices.some(index=>{
    if(index>=2&&!s.matches.slice(index-2,index+1).every(m=>missed(m[2],s.target)))return false;
    const since=s.matches.slice(index+1);
    return !since.some((_,i)=>i>=2&&since.slice(i-2,i+1).every(m=>met(m[2],s.target)));
  });
}
