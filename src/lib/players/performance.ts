import type {MetricKey,PerformanceInput,PerformanceRating,SeasonStats} from "./performance-types";
import { ageOn } from "./ratings";
export const PERFORMANCE_VERSION="sbl-percentiles-1.0";
export const SEASON_START="2026-09-24";
export const PERFORMANCE_AS_OF="2026-12-10";
export const METRIC_WEIGHTS:Record<MetricKey,number>={points:.25,shooting:.15,assists:.12,rebounds:.12,defense:.10,consistency:.10,availability:.08,turnovers:.08};
export const METRIC_LABELS:Record<MetricKey,string>={points:"Bodová produkcia",shooting:"Efektivita streľby (TS %)",assists:"Asistencie",rebounds:"Doskoky",defense:"Zisky a bloky",consistency:"Konzistentnosť",availability:"Minutáž a dostupnosť",turnovers:"Kontrola strát"};
const clamp=(v:number,min=0,max=100)=>Math.min(max,Math.max(min,v));
export function percentile(value:number|null,values:readonly (number|null)[]) {
 const pool=values.filter((v):v is number=>v!==null&&Number.isFinite(v));if(value===null||!Number.isFinite(value)||pool.length<2)return 50;
 return clamp((pool.filter(v=>v<value).length+(pool.filter(v=>v===value).length-1)/2)/(pool.length-1)*100);
}
export function trueShooting(stats:SeasonStats|null) {if(!stats||stats.points===null||stats.FGA===null||stats.FTA===null)return null;const den=2*(stats.FGA+.44*stats.FTA);return den>0?stats.points/den:null;}
export function positionGroup(positions:readonly string[]) {return positions.some(p=>p==="PG"||p==="SG")?"guards":positions.some(p=>p==="SF"||p==="PF")?"forwards":positions.includes("C")?"centers":null;}
const average=(v:readonly number[])=>v.length?v.reduce((s,n)=>s+n,0)/v.length:0;
const fantasy=(g:{points:number;rebounds:number;assists:number;steals:number;blocks:number;turnovers:number})=>g.points+1.2*g.rebounds+1.5*g.assists+3*g.steals+3*g.blocks-g.turnovers;
const variability=(s:SeasonStats|null)=>{const logs=s?.gameLogs?.filter(g=>g.minutes>0);if(!logs||logs.length<5)return null;const points=logs.map(fantasy),mean=average(points);return Math.sqrt(average(points.map(v=>(v-mean)**2)))/Math.max(1,Math.abs(mean));};
const turnoverRate=(s:SeasonStats|null)=>{if(!s||s.turnovers===null||s.FGA===null||s.FTA===null)return null;const den=s.FGA+.44*s.FTA+s.turnovers;return den>0?s.turnovers/den:null;};
function metrics(input:PerformanceInput,pool:readonly PerformanceInput[],previous=false) {
 const data=(p:PerformanceInput)=>previous?p.previous:p.current,s=data(input);
 const group=positionGroup(input.positions),same=pool.filter(p=>group!==null&&positionGroup(p.positions)===group&&data(p)!==null);
 const peers=same.length>=5?same:pool;const cohort=peers.map(data);
 const rank=(value:number|null,get:(p:SeasonStats|null)=>number|null)=>{const values=cohort.map(get);return percentile(value,values.filter(v=>v!==null).length>=5?values:pool.map(data).map(get));};
 const rate=(stats:SeasonStats|null,key:"points"|"assists"|"rebounds"|"steals"|"blocks"|"turnovers",per36=false)=>!stats||stats[key]===null||!stats.gamesPlayed||!stats.minutes?null:stats[key]!/(per36?stats.minutes/36:stats.gamesPlayed);
 function production(key:"points"|"assists"|"rebounds"|"steals"|"blocks") {
  const perGame=rate(s,key),per36=rate(s,key,true);if(perGame===null||per36===null)return null;
  const prior=average(cohort.map(p=>rate(p,key,true)).filter((v):v is number=>v!==null));
  const smooth=(p:SeasonStats|null)=>{const observed=rate(p,key,true);return observed===null?null:prior+(observed-prior)*(p!.minutes!/(p!.minutes!+100));};
  return .6*rank(perGame,p=>rate(p,key))+.4*rank(smooth(s),smooth);
 }
 const steals=production("steals"),blocks=production("blocks");const mins=s?.minutes!==null&&s?.gamesPlayed? s.minutes!/s.gamesPlayed:null;
 const available=s?.gamesAvailable&&s.gamesPlayed!==null?clamp(s.gamesPlayed/s.gamesAvailable*100):null;
 const tov=turnoverRate(s),tovPool=cohort.filter(p=>turnoverRate(p)!==null);
 const turnovers=tov!==null&&tovPool.length>=5?100-percentile(tov,tovPool.map(turnoverRate)):rate(s,"turnovers",true)!==null?100-rank(rate(s,"turnovers",true),p=>rate(p,"turnovers",true)):null;
 const values:Record<MetricKey,number|null>={points:production("points"),shooting:trueShooting(s)===null?null:rank(trueShooting(s),trueShooting),assists:production("assists"),rebounds:production("rebounds"),defense:steals===null&&blocks===null?null:((steals??50)+(blocks??50))/2,consistency:variability(s)===null?null:100-rank(variability(s),variability),availability:mins===null&&available===null?null:((mins===null?50:rank(mins,p=>p?.gamesPlayed&&p.minutes!==null?p.minutes/p.gamesPlayed:null))+(available??50))/2,turnovers};
 return (Object.keys(METRIC_WEIGHTS) as MetricKey[]).map(key=>({key,value:values[key]??50,coverage:values[key]===null?0:key==="availability"?(Number(mins!==null)+Number(available!==null))/2:key==="defense"?(Number(steals!==null)+Number(blocks!==null))/2:1,explanation:values[key]===null?"Chýbajúca metrika: neutrálny percentil 50.":`${same.length>=5?"Pozičný":"Ligový"} percentil; remízy používajú priemerné poradie.${key==="defense"?" Zisky a bloky nie sú úplným meraním obrany.":""}`}));
}
export function ratePerformance(input:PerformanceInput,pool:readonly PerformanceInput[]):PerformanceRating {
 const current=metrics(input,pool),previous=metrics(input,pool,true),minutes=input.current?.minutes??0,w=minutes/(minutes+300);
 const components=current.map((metric,i)=>({key:metric.key,weight:METRIC_WEIGHTS[metric.key],current:metric.value,previous:previous[i].value,stabilized:w*metric.value+(1-w)*previous[i].value,coverage:metric.coverage,explanation:metric.explanation}));
 const score=components.reduce((s,c)=>s+c.weight*c.stabilized,0),overall=clamp(Math.round(40+.59*score),40,99);
 const confidence=Math.round(100*components.reduce((s,c)=>s+c.weight*c.coverage,0)*Math.min(1,minutes/300));
 const provisional=(input.current?.gamesPlayed??0)<5||minutes<100||confidence<50;
 const history=(p:PerformanceInput)=>(p.current?.gameLogs??[]).filter(g=>g.minutes>0).sort((a,b)=>a.date.localeCompare(b.date)||a.gameId.localeCompare(b.gameId));
 const age=ageOn(input.birthDate,SEASON_START),logs=history(input);
 const trends=pool.map(p=>{const g=history(p);if(g.length<6)return null;const mid=Math.floor(g.length/2);return average(g.slice(mid).map(fantasy))-average(g.slice(0,mid).map(fantasy));});
 const index=pool.findIndex(p=>p.id===input.id),trend=logs.length>=6&&index>=0&&trends[index]!==null?percentile(trends[index],trends):null;
 const potential=age!==null&&age>=0&&age<=23&&(input.current?.gamesPlayed??0)>=5&&minutes>=100?clamp(overall+Math.round(3+.8*(23-age)+.10*Math.max(0,(trend??50)-50)),overall,99):null;
 return {overall,potential,confidence,provisional,components,sampleWeight:w,trendPercentile:trend,updatedAt:PERFORMANCE_AS_OF,strengths:components.filter(c=>c.coverage===1&&c.current>=75).sort((a,b)=>b.current-a.current).map(c=>METRIC_LABELS[c.key])};
}
