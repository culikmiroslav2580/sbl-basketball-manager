import type { CampaignCareer } from "../career-state";
import type { Player } from "./types";
import { draftMarket, otherClubOwner, retiredInWorld } from "./market-ownership";
import { signingAssessment } from "./economy";
import { stableHash } from "./ratings";
import { resolveContractPlayer } from "./generation";
import { gameForeignStatus } from "./roster";

/** Deterministic weekly offers from real clubs with room, funds and a need for the player's role. */
export function rivalContractOffers(career:CampaignCareer,player:Player) {
  if(!draftMarket(career)||!career.world||otherClubOwner(career,player.id)||retiredInWorld(career,player.id)
    ||career.contracts.some(row=>row.playerId===player.id)) return [];
  const day=career.calendar.day, week=Math.floor(day/7);
  return career.world.clubs.flatMap(team=>{
    if(team.contracts.length>=12)return [];
    const role=player.positions[0];
    const depth=role?team.contracts.filter(row=>resolveContractPlayer(row)?.positions.includes(role)).length:2;
    const interest=stableHash(`${career.generation!.seed}:${week}:${team.clubId}:${player.id}`)%100;
    const local=gameForeignStatus(player)==="domestic";
    const threshold=20+Math.max(0,2-depth)*12+(local?8:0)+(team.manager.archetype==="star"&&player.overallRating>=75?12:0);
    if(interest>=threshold)return [];
    const preferred=5+5*(stableHash(`wage:${team.clubId}:${player.id}:${week}`)%4);
    for(let premium=preferred;premium>=5;premium-=5){
      const assessment=signingAssessment({...team,calendar:{day}},player,{wagePremium:premium});
      if(assessment.allowed)return [{clubId:team.clubId,premium,monthlyWage:assessment.monthlyWageEUR}];
    }
    return [];
  }).sort((a,b)=>b.monthlyWage-a.monthlyWage||a.clubId.localeCompare(b.clubId));
}

export function competitiveAssessment(career:CampaignCareer,player:Player,premium=0) {
  const quote=signingAssessment(career,player,{wagePremium:premium});
  const rivals=rivalContractOffers(career,player);
  const required=rivals[0]?.monthlyWage??0;
  const wins=quote.monthlyWageEUR>required||!rivals.length;
  const valid=Number.isInteger(premium)&&premium>=0&&premium<=30;
  return {...quote,rivals,allowed:quote.allowed&&wins&&valid,reasons:[...quote.reasons,
    ...(!valid?["Mzdový bonus musí byť 0–30 %."]:[]),
    ...(!wins?["Konkurenčný klub ponúka vyššiu alebo rovnakú mzdu. Zvýš ponuku."]:[])]};
}
