import { findClub } from "../../data/clubs";
import { resolvePotential } from "./potential";
import { ageOn } from "./ratings";
import { ATTRIBUTE_KEYS, type AttributeKey, type Player } from "./types";

export type PlayerFilters = {
  search: string; position: string; nationality: string; minAge: string; maxAge: string;
  club?: string; minOverall: string; maxValue: string; maxWage: string; sort: string;
};
export const EMPTY_FILTERS: PlayerFilters = { search: "", club: "", position: "", nationality: "", minAge: "", maxAge: "", minOverall: "", maxValue: "", maxWage: "", sort: "overallRating:desc" };
const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("sk");

export function searchPlayers(players: Player[], ownedIds: string[], f: PlayerFilters) {
  const filtered = players.filter((p) => {
    const age = ageOn(p.birthDate);
    return !ownedIds.includes(p.id) && normalize(p.fullName).includes(normalize(f.search.trim()))
      && (!f.club || p.realWorldClubId === f.club)
      && (!f.position || p.positions.includes(f.position as Player["positions"][number]))
      && (!f.nationality || (f.nationality === "unknown" ? p.nationality === null : p.nationality === f.nationality))
      && (!f.minAge || (age !== null && age >= Number(f.minAge)))
      && (!f.maxAge || (age !== null && age <= Number(f.maxAge)))
      && (!f.minOverall || p.overallRating >= Number(f.minOverall))
      && (!f.maxValue || p.marketValueEUR <= Number(f.maxValue))
      && (!f.maxWage || p.monthlyWageEUR <= Number(f.maxWage));
  });
  const [key, direction] = f.sort.split(":");
  function value(p: Player): number | null {
    if (key === "potential") {
      const [, , high, modeled] = resolvePotential(p);
      return modeled ? high : null;
    }
    if (key === "weeklyWage") return p.weeklyWage ?? null;
    if (key === "age") return ageOn(p.birthDate);
    if (key === "marketValueEUR" || key === "monthlyWageEUR" || key === "overallRating") return p[key];
    return ATTRIBUTE_KEYS.includes(key as AttributeKey) ? p.attributes[key as AttributeKey].value : p.overallRating;
  }
  return filtered.sort((a, b) => {
    if (key === "club") return (findClub(a.realWorldClubId)?.name ?? "").localeCompare(findClub(b.realWorldClubId)?.name ?? "", "sk") * (direction === "desc" ? -1 : 1) || a.fullName.localeCompare(b.fullName, "sk");
    const av = value(a), bv = value(b);
    if (av === null && bv !== null) return 1;
    if (bv === null && av !== null) return -1;
    return ((av ?? 0) - (bv ?? 0)) * (direction === "asc" ? 1 : -1) || a.fullName.localeCompare(b.fullName, "sk");
  });
}
