import { DEVELOPMENT_CONFIG, TRAINING_PLANS, TRAINING_INTENSITIES } from "../../data/player-development";
import { WELLBEING } from "../../data/player-wellbeing";
import type { CampaignCareer } from "../career-state";
import { calendarDay, MAX_GAME_DAY } from "../game-calendar";
import { offseason, seasonStart } from "../competition/season-period";
import { playerWellbeing, returning, unavailable } from "./wellbeing-state";

export function trainingWeek(career: CampaignCareer) {
  return Array.from({length:Math.min(7,MAX_GAME_DAY-career.calendar.day)},(_,index)=>{
    const day=career.calendar.day+index+1;
    const fixture=calendarDay(career,day).fixture;
    const summer=offseason(career,day);
    const weekday=(day+4)%7;
    const active=day<=seasonStart(career)+DEVELOPMENT_CONFIG.seasonTrainingDays;
    const training=active&&!fixture&&(summer?weekday===1||weekday===4:DEVELOPMENT_CONFIG.weekdays.includes(weekday));
    return {day,kind:fixture?"match" as const:training?"training" as const:"rest" as const,
      summer,opponentId:fixture?.opponentClubId??null};
  });
}

/** Adviser thresholds reuse the simulation's AI recovery / workload bands, never inspect future injury draws. */
export function trainingReadiness(career: CampaignCareer) {
  const rows=career.contracts.flatMap(contract=>{
    if(!contract.instance)return [];
    const load=playerWellbeing(contract)[3];
    const injured=unavailable(contract), returningNow=returning(contract,career.calendar.day);
    const assignment=contract.instance.development?.training?.assignment;
    const reasons=[
      ...(injured?["Momentálne nedostupný"]:[]),
      ...(returningNow?["Návrat po zranení"]:[]),
      ...(contract.fitness<DEVELOPMENT_CONFIG.ai.recoveryBelow?["Nízka kondícia"]:[]),
      ...(load>=WELLBEING.ai.restLoad?["Vysoká herná záťaž"]:[]),
    ];
    const status=reasons.length?"recovery" as const:contract.fitness<WELLBEING.injury.fitnessThreshold||load>WELLBEING.injury.loadThreshold?"monitor" as const:"ready" as const;
    return [{id:contract.playerId,name:contract.fullName,fitness:contract.fitness,load,status,reasons,assignment}];
  }).sort((a,b)=>a.fitness-b.fitness||b.load-a.load||a.id.localeCompare(b.id));
  const counts={recovery:rows.filter(r=>r.status==="recovery").length,monitor:rows.filter(r=>r.status==="monitor").length,ready:rows.filter(r=>r.status==="ready").length};
  const recoveryIds=rows.filter(r=>r.status==="recovery"&&r.assignment?.plan!=="recovery").map(r=>r.id);
  const plans=Object.entries(TRAINING_PLANS).map(([id,def])=>({id,label:def.label,count:rows.filter(r=>r.assignment?.plan===id).length})).filter(row=>row.count);
  return {rows,counts,recoveryIds,plans,noPlan:rows.filter(r=>!r.assignment).length,withoutProfile:career.contracts.length-rows.length,
    intensities:Object.entries(TRAINING_INTENSITIES).map(([id,def])=>({id,label:def.label,energy:def.energy,xp:def.xp}))};
}
