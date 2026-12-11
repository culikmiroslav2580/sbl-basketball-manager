import { findClub } from "../../data/clubs";
import { playerCatalog } from "../../data/players/catalog";
import type { CampaignCareer } from "../career-state";
import { leagueStandings, totalRounds } from "../competition/league-rules";
import { leagueScores } from "../competition/league-state";
import { postseasonView } from "../competition/postseason";
import { instanceOverall } from "../players/instances";
import { copyCareer } from "./career-copy";
import { CareerStorageError, type CareerMetadata } from "./career-repository";
import { decodeTransfer } from "./career-transfer";
import type { IndexedDBCareerRepository } from "./indexeddb-career-repository";

export function careerSummary(career: CampaignCareer, bytes: number) {
  const values = career.contracts.flatMap(contract => {
    const value = contract.instance ? instanceOverall(contract.instance) : playerCatalog.find(player => player.id === contract.playerId)?.overallRating;
    return value === undefined ? [] : [value];
  });
  const postseason = postseasonView(career);
  const position = career.league?.games.length
    ? leagueStandings(leagueScores(career), career.standingsSeed ?? career.careerId).find(row => row.clubId === career.clubId)?.rank
    : undefined;
  return { name: career.name ?? findClub(career.clubId)?.name ?? career.clubId, clubId: career.clubId,
    careerId: career.careerId, revision: career.revision, season: career.season, day: career.calendar.day,
    budget: career.budgetEur, players: career.contracts.length, bytes, position,
    overall: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null,
    phase: postseason?.champion ? "Ukončená sezóna" : postseason ? "Play-off" : !career.league ? "Príprava"
      : career.league.nextRound > totalRounds ? "Ukončená základná časť" : "Základná časť" };
}

export type CareerSummary = ReturnType<typeof careerSummary>;
export type CareerSlot = CareerSummary & Pick<CareerMetadata, "updatedAt" | "lastOpenedAt">;
type SlotVersion = Pick<CareerSlot, "careerId" | "revision">;

export class CareerManager {
  constructor(private readonly repository: IndexedDBCareerRepository) {}

  async list() {
    const slots: CareerSlot[] = [];
    for (const metadata of await this.repository.listCareers()) {
      const career = await this.repository.loadCareer(metadata.careerId);
      if (career) slots.push({ ...metadata, ...careerSummary(career, new TextEncoder().encode(JSON.stringify(career)).length) });
    }
    const activity = (slot: CareerSlot) => slot.lastOpenedAt && slot.lastOpenedAt > slot.updatedAt ? slot.lastOpenedAt : slot.updatedAt;
    return slots.sort((a, b) => activity(b).localeCompare(activity(a)));
  }

  private async current(slot: SlotVersion) {
    const career = await this.repository.loadCareer(slot.careerId);
    if (!career || career.revision !== slot.revision) throw new CareerStorageError("conflict");
    return career;
  }

  async rename(slot: SlotVersion, name: string) {
    const career = await this.current(slot);
    await this.repository.saveCareer({ ...career, name, revision: career.revision + 1 }, career.revision);
  }

  async duplicate(slot: SlotVersion, name: string) {
    return this.repository.createCareer(copyCareer(await this.current(slot), name));
  }

  async inspect(document: string) {
    const snapshot = await decodeTransfer(document);
    const conflict = await this.repository.hasCareerIdentity(snapshot.career.careerId);
    return { summary: careerSummary(snapshot.career, new TextEncoder().encode(snapshot.payload).length), conflict };
  }

  async import(document: string, copyName?: string) {
    if (copyName !== undefined) {
      return this.repository.createCareer(copyCareer((await decodeTransfer(document)).career, copyName));
    }
    return this.repository.importCareer(document, true);
  }

  export(careerId: string) { return this.repository.exportCareer(careerId); }
  countBackups() { return this.repository.countBackups(); }
  backups(careerId: string) { return this.repository.listBackups(careerId); }
  backup(slot: SlotVersion) { return this.repository.createBackup(slot.careerId, slot.revision); }
  delete(slot: SlotVersion) { return this.repository.deleteCareer(slot.careerId, slot.revision); }

  async restore(slot: SlotVersion, backupId: string) {
    const backups = await this.backups(slot.careerId);
    if (!backups.some(backup => backup.backupId === backupId)) throw new CareerStorageError("not-found");
    // CAS prevents the restore if a game action commits after this safety backup.
    await this.backup(slot);
    return this.repository.restoreBackup(backupId, slot.revision);
  }
}
