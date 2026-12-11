import type { Position } from "./types";

export const PLAYER_PRICE_CONFIG={multiplier:.25,weeksPerYear:52,monthsPerYear:12,contractMonths:12,captainValue:1.10,captainWage:1.30};
export const PRICE_BANDS=[{min:40,max:49,status:"Development Player",value:[2000,8000],wage:[80,200]},{min:50,max:59,status:"Role Player",value:[8000,20000],wage:[200,500]},{min:60,max:69,status:"Rotation Player",value:[20000,50000],wage:[500,1000]},{min:70,max:79,status:"Key Player",value:[50000,100000],wage:[1000,2000]},{min:80,max:89,status:"Star Player",value:[100000,180000],wage:[2000,3500]},{min:90,max:99,status:"Superstar",value:[180000,300000],wage:[3500,6000]}] as const;
export function bandQuote(overall:number,captain=false,multiplier=PLAYER_PRICE_CONFIG.multiplier){
 const rating=Math.max(40,Math.min(99,Math.round(overall))),band=PRICE_BANDS.find(b=>rating>=b.min&&rating<=b.max)!;
 const fraction=(rating-band.min)/(band.max-band.min),value=(band.value[0]+fraction*(band.value[1]-band.value[0]))*multiplier,wage=(band.wage[0]+fraction*(band.wage[1]-band.wage[0]))*multiplier;
 return {status:band.status,baseMarketValueEUR:Math.round(value/100)*100,baseWeeklyWageEUR:Math.round(wage/10)*10,transferValue:Math.round(value*(captain?PLAYER_PRICE_CONFIG.captainValue:1)/100)*100,weeklyWage:Math.round(wage*(captain?PLAYER_PRICE_CONFIG.captainWage:1)/10)*10};
}
export function monthlyFromWeekly(weekly:number){return Math.round(weekly*PLAYER_PRICE_CONFIG.weeksPerYear/PLAYER_PRICE_CONFIG.monthsPerYear);}
export function smoothPrice(oldValue:number,targetValue:number){return Math.round((oldValue+Math.max(-.1*oldValue,Math.min(.1*oldValue,.25*(targetValue-oldValue))))/100)*100;}

export function quotePlayer(input: { overallRating: number; potential: number | null; birthDate: string | null; positions: Position[]; id?: string; pricingAdjustment?: { valueEUR: number; wageEUR: number }; captain?: { selected: boolean } }) {
  const quote = bandQuote(input.overallRating, input.captain?.selected ?? false);
  return { ...quote, marketValueEUR: quote.transferValue, monthlyWageEUR: monthlyFromWeekly(quote.weeklyWage), baseMonthlyWageEUR: monthlyFromWeekly(quote.baseWeeklyWageEUR), valuationProvisional: input.birthDate === null, contractMonths: PLAYER_PRICE_CONFIG.contractMonths };
}
