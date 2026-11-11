import type { AttributeKey, StatKey } from "./types";
export const attributeLabels: Record<AttributeKey, string> = {
  twoPointShooting: "Streľba za dva body", 
  threePointShooting: "Streľba za tri body", freeThrows: "Trestné hody", ballHandling: "Dribling",
  passing: "Prihrávky", rebounding: "Doskoky", perimeterDefense: "Obrana na perimetri",
  interiorDefense: "Obrana pod košom", blocking: "Blokovanie", speed: "Rýchlosť",
  stamina: "Vytrvalosť", teamwork: "Tímová hra", basketballIQ: "Basketbalové IQ", potential: "Potenciál",
};
export const statLabels: Record<StatKey, string> = {
  games: "Zápasy", minutes: "Minúty", points: "Body", twoPointMade: "Dvojky – zásahy", twoPointAttempted: "Dvojky – pokusy",
  threePointMade: "Trojky – zásahy", threePointAttempted: "Trojky – pokusy", freeThrowMade: "TH – zásahy", freeThrowAttempted: "TH – pokusy",
  offensiveRebounds: "Útočné doskoky", defensiveRebounds: "Obranné doskoky", assists: "Asistencie", turnovers: "Straty", steals: "Zisky", blocks: "Bloky", fouls: "Fauly",
};
export function nationalityLabel(value: string | null) { return value === "SVK" ? "Slovensko" : value === "USA" ? "USA" : value ?? "Neoverená"; }
