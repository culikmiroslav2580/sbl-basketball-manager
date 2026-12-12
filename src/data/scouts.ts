import { coachQuote, findCoach } from "./coaching-staff";

const specialties = [
  "Slovensko",
  "Zahraničie",
  "Mládež",
  "Profesionáli",
  "Analytika",
  "Univerzál",
] as const;
const surnames = ["Vrbecký", "Hájnik", "Polák", "Krajný", "Prameň", "Dolinský"];

export const scouts = [36, 54, 72, 90].flatMap((quality, tier) =>
  specialties.map((specialty, index) => ({
    id: `scout-v1-${tier}-${index}`,
    name: ["Erik", "Marcel", "Oliver", "Viktor"][tier] + " " + surnames[index],
    specialty,
    ability: quality + (index === 3 ? 7 : 0),
    insight: quality + (index === 2 ? 7 : 0),
    analysis: quality + (index === 4 ? 8 : 0),
    speed: quality + (index === 5 ? 6 : 0),
    ...coachQuote("head", quality),
  })),
);
export type Scout = (typeof scouts)[number];
export const findScout = (id: string) => scouts.find((s) => s.id === id);
export const findStaff = (id: string) => findCoach(id) ?? findScout(id);
export const scoutSlots = 2;
