import { TRANSFERS as rules } from "../../data/transfers";
import { seasonStart, type SeasonPeriod } from "../competition/season-period";
import type { CampaignCareer } from "../career-state";
import type { OwnedContract } from "./types";
import { instanceId } from "./instances";

export type ValuePoint = [day: number, market: number, rights: number];
export type MarketOffer = { id: string; created: number; expires: number; price: number; fee: number; market: number; rights: number; rulesVersion?: 2; development?: number };
export type ContractMarket = { history: ValuePoint[]; listed?: number; reviewed?: number; offer?: MarketOffer; offered?: number };
export type Extension = { day: number; months: number; wage: number; fee: number };
export type Departure = { contract: OwnedContract; day: number; reason: "sale" | "release" | "expired" | "retired" | "transfer"; fee: number; destination?: string; gross?: number };
type Ownership = { contracts: OwnedContract[]; departed?: Departure[] };

export function allContracts(team: Ownership) {
  return [...team.contracts, ...(team.departed ?? []).map(row => row.contract)];
}

export function instanceOnDay(career: Pick<CampaignCareer, "careerId" | "clubId"> & Partial<Pick<CampaignCareer, "contracts" | "departed" | "world">>,
  clubId: string, playerId: string, day: number) {
  const team = career.clubId === clubId ? career : career.world?.clubs.find(club => club.clubId === clubId);
  const own = team?.contracts?.find(contract => contract.playerId === playerId);
  const began = (contract: OwnedContract) => !contract.generation || Date.parse(contract.signedAt) / 86_400_000 <= day;
  if (own && began(own)) return instanceId(career.careerId, clubId, playerId, own.generation);
  const old = team?.departed?.find(row => row.contract.playerId === playerId && row.day >= day && began(row.contract));
  return instanceId(career.careerId, clubId, playerId, old?.contract.generation);
}
export function canSignAgain(team: SeasonPeriod & { departed?: Departure[] }, playerId: string, day: number | undefined) {
  const prior = team.departed?.findLast(row => row.contract.playerId === playerId);
  return !prior || (prior.reason !== "retired" && day !== undefined && day - prior.day >= rules.returnDays && day <= seasonStart(team) + rules.marketCloseDay);
}
