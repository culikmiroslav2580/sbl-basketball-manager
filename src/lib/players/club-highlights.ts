import type { Player } from "./types";
import { ageOn } from "./ratings";
import { SEASON_START } from "./performance";
export function clubHighlights(clubId:string,catalog:readonly Player[]) {
 const roster=catalog.filter(p=>p.realWorldClubId===clubId&&p.isActive!==false);
 const ranked=[...roster].sort((a,b)=>b.overallRating-a.overallRating||(b.confidence??0)-(a.confidence??0)||(b.statsSeason?.minutes??0)-(a.statsSeason?.minutes??0)||a.id.localeCompare(b.id));
 const qualified=ranked.filter(p=>p.performance&&!p.performance.provisional);
 const star=qualified[0]??ranked.find(p=>(p.confidence??0)>0)??null;
 const prospects=roster.filter(p=>{const age=ageOn(p.birthDate,SEASON_START);return p.id!==star?.id&&age!==null&&age>=0&&age<=23&&p.potential!==null;}).sort((a,b)=>b.potential!-a.potential!||(b.potential!-b.overallRating)-(a.potential!-a.overallRating)||(b.confidence??0)-(a.confidence??0)||a.id.localeCompare(b.id));
 return {star,prospect:prospects[0]??null,starProvisional:qualified.length===0};
}
