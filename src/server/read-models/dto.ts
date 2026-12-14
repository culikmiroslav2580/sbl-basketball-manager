import type { Position } from "../../lib/players/types";
import type { TacticsSettings } from "../../lib/tactics";

export type Page<T> = { items: T[]; nextPage: number | null };
export type LeaguePage<T> = Page<T> & { calendarRevision: string };
export type ClubPage<T> = LeaguePage<T> & { clubRevision: string };
export type LeagueInfo = {
  ref: string; name: string; phase: string; day: number; calendarRevision: string;
  season: string | null; champion: string | null;
  clubs: { ref: string; name: string }[];
  standings: { club: string; rank: number; played: number; wins: number; losses: number; points: number | null }[];
};
export type FixtureItem = {
  ref: string; season: string; day: number; phase: string; home: string; away: string; closesAt: string;
  result: { home: number; away: number; administrative: boolean } | null;
};
export type MarketPlayer = { ref: string; name: string; positions: Position[]; generated: boolean };
export type ScoutEstimate = { overallEstimate: number; potentialRange: [number, number] };
export type ScoutItem = {
  player: MarketPlayer; due: number; estimate: ScoutEstimate | null;
};
export type OwnedPlayer = {
  ref: string; name: string; positions: Position[]; overall: number | null; fitness: number; injured: boolean;
  contract: { signedAt: string; expiresOn: number; monthlyWageEUR: number; signingFeeEUR: number };
};
export type DepartedPlayer = OwnedPlayer & { leftOn: number; reason: string };
export type AcademyItem = MarketPlayer & { fitness: number; injured: boolean; estimate: ScoutEstimate | null };
export type LedgerItem = { day: number; category: string; amountMinor: string };
export type Finances = ClubPage<LedgerItem> & {
  cashMinor: string; reservedMinor: string; arrearsMinor: string; availableMinor: string;
};
export type OwnLineup = {
  calendarRevision: string; clubRevision: string;
  nominated: string[];
  tactics: { settings: TacticsSettings; starters: Record<Position, string | null>;
    rotation: { player: string; minutes: Record<Position, number> }[] } | null;
};
export type Statistics = {
  player: string; club: string; name: string; minutes: number; points: number; assists: number;
  rebounds: number; steals: number; blocks: number; turnovers: number;
};
export type ReplayPlay = {
  period: number; elapsedSeconds: number; side: "home" | "away"; kind: string; points: number;
  homeScore: number; awayScore: number; player: string | null;
};
export type Notice = { ref: string; kind: "leagueRoundSettled" | "leagueSeasonCompleted"; occurredAt: string };

export type Paging = { page?: number; limit?: number };
export type MarketPaging = Paging & { name?: string; position?: Position };
