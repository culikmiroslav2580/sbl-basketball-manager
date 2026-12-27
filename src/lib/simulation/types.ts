import type { Administrative } from "./fixture-result";
import type { TacticsSettings } from "../tactics";
export type MatchPlayer = {
  instanceId?: string;
  rotationVersion?: 1;
  playerId: string; fullName: string; plannedMinutes: number; minutes: number;
  points: number; twoMade: number; twoAttempted: number; threeMade: number; threeAttempted: number;
  freeMade: number; freeAttempted: number; rebounds: number; assists: number; turnovers: number; steals: number; blocks: number;
  energyBefore: number; energyAfter: number;
};
export type MatchPeriod = { label: string; own: number; opponent: number };
export type MatchEvent = {
  period: number; elapsedSeconds: number; side: "own" | "opponent";
  kind: "turnover" | "freeThrows" | "two" | "three" | "putback" | "miss" | "decider" | "freeThrows3" | "andOneTwo" | "andOneThree" | "bonusThrows";
  points: number; ownScore: number; opponentScore: number; playerId?: string; instanceId?: string;
};
export type MatchResult = {
  fixtureId: string; round: number; opponentClubId: string; home: boolean;
  playedAt: number; availableAt: number; engineVersion: string; catalogVersion: string;
  ownScore: number; opponentScore: number; duration: number;
  wellbeingVersion?: 1;
  administrative?: Administrative;
  events?: MatchEvent[];
  opponentPlayers?: MatchPlayer[];
  opponentSettings?: TacticsSettings;
  periods: MatchPeriod[]; players: MatchPlayer[]; settings: TacticsSettings;
  teamEnergyBefore: number; teamEnergyAfter: number;
};
export type SimulationState = {
  version: 1; energyUpdatedAt: number; nextMatchAt: number; teamEnergy: number; results: MatchResult[];
};
