import type { ArchiveDirectory, ArchivedMatch, ArchiveManifest } from "./season-archive";
import type { CampaignCareer } from "../career-state";

export type CareerMetadata = {
  careerId: string;
  clubId: string;
  seasonId: string;
  revision: number;
  startedAt: string;
  updatedAt: string;
  lastOpenedAt?: string;
};

export type CareerBackup = {
  backupId: string;
  careerId: string;
  revision: number;
  createdAt: string;
  virtualDay?: number;
};

export type CareerStorageErrorCode =
  | "unavailable" | "not-found" | "conflict" | "invalid-data" | "incompatible"
  | "legacy-conflict" | "quota" | "blocked" | "aborted" | "storage-error";

const messages: Record<CareerStorageErrorCode, string> = {
  unavailable: "Úložisko kariér nie je v tomto prehliadači alebo režime dostupné.",
  "not-found": "Kariéra alebo záloha sa nenašla.",
  conflict: "Kariéra už existuje alebo sa medzičasom zmenila. Načítaj aktuálnu verziu.",
  "legacy-conflict": "Pôvodné uloženie sa zmenilo alebo chýba záznam migrácie. Zatvor ostatné karty a exportuj dostupné kópie na obnovu.",
  "invalid-data": "Údaje kariéry alebo zálohy sú poškodené alebo neplatné.",
  incompatible: "Verzia úložiska alebo formátu kariéry nie je podporovaná.",
  quota: "Prehliadač nemá dostatok miesta na uloženie kariéry.",
  blocked: "Aktualizácia úložiska čaká na ostatné karty. Zatvor ich a akciu zopakuj.",
  aborted: "Zápis do úložiska bol prerušený. Akciu môžeš zopakovať.",
  "storage-error": "Pri práci s úložiskom kariér sa vyskytla chyba.",
};

export class CareerStorageError extends Error {
  constructor(readonly code: CareerStorageErrorCode, cause?: unknown) {
    super(messages[code], { cause });
    this.name = "CareerStorageError";
  }
}

/** Writes accept a complete domain snapshot. A save advances exactly one revision. */
export interface CareerRepository {
  rolloverSeason(careerId: string, expectedRevision: number): Promise<CampaignCareer>;
  archiveSeason(careerId: string, expectedRevision: number): Promise<ArchiveManifest>;
  listSeasons(careerId: string): Promise<ArchiveManifest[]>;
  loadSeasonSummary(careerId: string, seasonId: string): Promise<ArchiveManifest | null>;
  loadSeasonOverview(careerId: string, seasonId: string): Promise<ArchiveDirectory | null>;
  loadSeason(careerId: string, seasonId: string): Promise<CampaignCareer | null>;
  loadHistoricalMatch(careerId: string, seasonId: string, fixtureId: string): Promise<ArchivedMatch | null>;
  loadSeasonFinances(careerId: string, seasonId: string): Promise<ArchiveDirectory["finances"] | null>;
  loadSeasonPlayerStatistics(careerId: string, seasonId: string): Promise<ArchiveDirectory["statistics"] | null>;
  createCareer(career: CampaignCareer): Promise<CareerMetadata>;
  loadCareer(careerId: string): Promise<CampaignCareer | null>;
  saveCareer(career: CampaignCareer, expectedRevision: number): Promise<CareerMetadata>;
  listCareers(): Promise<CareerMetadata[]>;
  deleteCareer(careerId: string, expectedRevision: number): Promise<void>;
  listBackups(careerId?: string): Promise<CareerBackup[]>;
  createBackup(careerId: string, expectedRevision: number): Promise<CareerBackup>;
  /** Pass null only when expecting no active career. */
  restoreBackup(backupId: string, expectedRevision: number | null): Promise<CareerMetadata>;
  exportCareer(careerId: string): Promise<string>;
  /** Imports are create-only. They never overwrite an active career. */
  importCareer(document: string): Promise<CareerMetadata>;
}
