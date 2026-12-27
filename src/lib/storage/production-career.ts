import { reviewCareerLifecycle } from "../players/lifecycle";
import { executeGameCommand, prepareCareerForCommands, validCommandEnvelope, type CommandEnvelope } from "../domain/game-commands";
import { CAMPAIGN_STORAGE_KEY, LEGACY_STORAGE_KEY, createSingleplayerBase, legacyCampaign,
  parseCampaign, type CampaignCareer } from "../career-state";
import { CareerStorageError } from "./career-repository";
import { checksum } from "./career-transfer";
import { IndexedDBCareerRepository, type ProductionMarker } from "./indexeddb-career-repository";

const fenceKey = "sbl-manager:indexeddb-cutover:v1";
type ExpectedCareer = Pick<CampaignCareer, "careerId" | "revision">;
type Source = { campaign: string | null; legacy: string | null; fence: string | null };
type LegacyStorage = Pick<Storage, "getItem" | "setItem">;
type Progress = (step: number) => void | Promise<void>;
type Active = Extract<ProductionMarker, { phase: "active" }>;

export type ProductionState =
  | { phase: "empty" }
  | { phase: "migration-required"; resuming: boolean }
  | { phase: "ready"; career: CampaignCareer; migrated: boolean };

export function isCareerSourceKey(key: string | null) {
  return key === null || key === CAMPAIGN_STORAGE_KEY || key === LEGACY_STORAGE_KEY;
}

function sourcePayload(source: Source) {
  return JSON.stringify([source.campaign, source.legacy]);
}

export class ProductionCareerStorage {
  constructor(private readonly repository: IndexedDBCareerRepository, private readonly storage: LegacyStorage) {}

  private source(): Source {
    try {
      return { campaign: this.storage.getItem(CAMPAIGN_STORAGE_KEY), legacy: this.storage.getItem(LEGACY_STORAGE_KEY),
        fence: this.storage.getItem(fenceKey) };
    } catch (error) {
      throw new CareerStorageError("unavailable", error);
    }
  }

  private guard(source: Source) {
    return () => {
      if (sourcePayload(this.source()) !== sourcePayload(source)) throw new CareerStorageError("legacy-conflict");
    };
  }

  private fence(source: Source) {
    this.guard(source)();
    try {
      // Only a one-time cutover sentinel. The original snapshots and backups remain read-only.
      if (this.storage.getItem(fenceKey) === null) this.storage.setItem(fenceKey, "1");
      if (this.storage.getItem(fenceKey) !== "1") throw new CareerStorageError("invalid-data");
    } catch (error) {
      if (error instanceof CareerStorageError) throw error;
      throw new CareerStorageError(error instanceof DOMException && error.name === "QuotaExceededError" ? "quota" : "unavailable", error);
    }
  }

  private guardCutover(source: Source) {
    return () => {
      const current = this.source();
      if (current.fence !== "1" || sourcePayload(current) !== sourcePayload(source)) throw new CareerStorageError("legacy-conflict");
    };
  }

  private async context() {
    await this.repository.checkAvailability();
    const source = this.source();
    const marker = await this.repository.readProduction();
    return { source, marker };
  }

  private async checkedContext() {
    const { source, marker } = await this.context();
    const sourceHash = await checksum(sourcePayload(source));
    if ((marker && marker.sourceHash !== sourceHash) || (!marker && source.fence !== null)
      || (source.fence !== null && source.fence !== "1") || ((marker?.phase === "active" || marker?.phase === "idle") && source.fence !== "1")) {
      throw new CareerStorageError("legacy-conflict");
    }
    const guard = marker?.phase === "active" ? this.guardCutover(source) : this.guard(source);
    guard();
    return { source, marker, sourceHash, guard };
  }

  private async active(marker: Active) {
    const career = await this.repository.loadCareer(marker.careerId);
    if (!career) throw new CareerStorageError("invalid-data");
    return { phase: "ready", career, migrated: marker.migrated } as const;
  }

  async load(): Promise<ProductionState> {
    const { source, marker, guard } = await this.checkedContext();
    if (marker?.phase === "active") {
      const current = await this.active(marker);
      guard();
      return current;
    }
    if (marker?.phase === "idle") return { phase: "empty" };
    if (source.campaign !== null || source.legacy !== null) {
      return { phase: "migration-required", resuming: marker?.phase === "copying" };
    }
    if (marker?.phase === "copying") throw new CareerStorageError("legacy-conflict");
    return { phase: "empty" };
  }

  async migrate(progress?: Progress): Promise<Extract<ProductionState, { phase: "ready" }>> {
    await this.repository.checkAvailability();
    await progress?.(1);
    const { source, marker, sourceHash, guard } = await this.checkedContext();
    if (marker?.phase === "active") {
      const current = await this.active(marker);
      guard();
      return current;
    }
    await progress?.(2);
    const career = source.campaign === null ? legacyCampaign(source.legacy) : parseCampaign(source.campaign);
    if (!career) throw new CareerStorageError("invalid-data");
    // The historical v2 converter only represents the original club-selection envelope.
    // Reject an unexpected progress field instead of allowing that converter to drop it.
    if (source.campaign !== null) {
      const raw = JSON.parse(source.campaign);
      const oldFields = new Set(["version", "mode", "clubId", "season", "budgetEur", "startedAt"]);
      if (raw.version === 2 && Object.keys(raw).some(key => !oldFields.has(key))) {
        throw new CareerStorageError("invalid-data");
      }
    }
    await progress?.(3);
    const pending = { sourceHash, phase: "copying", careerId: career.careerId, revision: career.revision } as const;
    await this.repository.beginProduction(pending, guard);
    await progress?.(4);
    if (!await this.repository.loadCareer(career.careerId)) {
      try {
        await this.repository.stageMigration(career, pending, guard);
      } catch (error) {
        // A cooperating tab can stage the same ID while Web Locks are unavailable.
        if (!(error instanceof CareerStorageError && error.code === "conflict")) throw error;
      }
    }
    await progress?.(5);
    const copied = await this.repository.loadCareer(career.careerId);
    if (!copied || JSON.stringify(copied) !== JSON.stringify(career)) throw new CareerStorageError("legacy-conflict");
    await progress?.(6);
    guard();
    await progress?.(7);
    this.fence(source);
    await progress?.(8);
    await this.repository.activateMigration(pending, career, this.guardCutover(source));
    await progress?.(9);
    guard();
    return { phase: "ready", career: copied, migrated: true };
  }

  async create(clubId: string, expected: ExpectedCareer | null, name?: string) {
    const { source, marker, sourceHash, guard } = await this.checkedContext();
    if (marker?.phase === "copying" || (!marker && (source.campaign !== null || source.legacy !== null))) {
      throw new CareerStorageError("conflict");
    }
    if ((marker?.phase === "active" ? marker.careerId : null) !== (expected?.careerId ?? null)) {
      throw new CareerStorageError("conflict");
    }
    const current = marker ?? { phase: "empty", sourceHash };
    if (!marker) await this.repository.beginProduction(current, guard);
    if (current.phase === "empty") this.fence(source);
    const initial = prepareCareerForCommands(createSingleplayerBase(clubId));
    const career = { ...reviewCareerLifecycle(initial, initial.calendar.day), ...(name ? { name } : {}) };
    await this.repository.createProduction(career, current, expected?.revision, this.guardCutover(source));
    guard();
    return { phase: "ready", career, migrated: current.phase === "active" && current.migrated } as const;
  }

  async select(expected: ExpectedCareer) {
    const { source, marker, sourceHash, guard } = await this.checkedContext();
    if (marker?.phase === "copying" || (!marker && (source.campaign !== null || source.legacy !== null))) {
      throw new CareerStorageError("conflict");
    }
    const current = marker ?? { phase: "empty", sourceHash };
    if (!marker) await this.repository.beginProduction(current, guard);
    if (current.phase === "empty") this.fence(source);
    // Validate before activating so damaged slots cannot become the production pointer.
    const career = await this.repository.loadCareer(expected.careerId);
    if (!career || career.revision !== expected.revision) throw new CareerStorageError("conflict");
    await this.repository.selectProduction(expected.careerId, expected.revision, current, this.guardCutover(source));
    this.guardCutover(source)();
    return { phase: "ready", career, migrated: current.phase === "active" && current.migrated } as const;
  }

  async rollover(expected: ExpectedCareer) {
    const { marker, guard } = await this.checkedContext();
    if (marker?.phase !== "active" || marker.careerId !== expected.careerId) throw new CareerStorageError("conflict");
    const career = await this.repository.rolloverSeason(expected.careerId, expected.revision, { expected: marker, guard });
    guard();
    return { phase: "ready", career, migrated: marker.migrated } as const;
  }

  async command(expected: ExpectedCareer, envelope: CommandEnvelope) {
    if (!validCommandEnvelope(envelope)) throw new Error("Neplatný herný príkaz.");
    if (envelope.expectedRevision !== expected.revision) throw new CareerStorageError("conflict");
    if (envelope.command.type === "rolloverSeason") return this.rollover(expected);
    return this.writeMutation(expected, career => {
      const result = executeGameCommand(career, envelope, { actorId: "local", role: "local", careerId: expected.careerId, clubId: career.clubId });
      if (!result.ok) {
        if (result.code === "conflict") throw new CareerStorageError("conflict");
        throw new Error(result.message);
      }
      return result.state;
    });
  }

  /** Compatibility hook for storage tooling. Gameplay uses typed commands. */
  async mutate(expected: ExpectedCareer, transform: (career: CampaignCareer) => CampaignCareer) {
    return this.writeMutation(expected, career => transform(prepareCareerForCommands(career)));
  }

  private async writeMutation(expected: ExpectedCareer, transition: (career: CampaignCareer) => CampaignCareer) {
    const { marker, guard } = await this.checkedContext();
    if (marker?.phase !== "active" || marker.careerId !== expected.careerId) throw new CareerStorageError("conflict");
    const { career } = await this.active(marker);
    if (career.revision !== expected.revision) throw new CareerStorageError("conflict");
    const next = transition(career);
    if (!career.payroll) await this.repository.createBackup(career.careerId, career.revision, "payroll");
    else if (!career.commercial) await this.repository.createBackup(career.careerId, career.revision, "commercial");
    else if (career.transferStartDay === undefined) await this.repository.createBackup(career.careerId, career.revision, "transfers");
    else if (!career.economyRules) await this.repository.createBackup(career.careerId, career.revision, "economy");
    else if ((next.league && !career.league) || (next.postseason && !career.postseason)) {
      await this.repository.createBackup(career.careerId, career.revision, next.postseason && !career.postseason ? "postseason" : "league");
    }
    await this.repository.saveProduction(next, career.revision, marker, guard);
    guard();
    return { phase: "ready", career: next, migrated: marker.migrated } as const;
  }

  exportLegacy() {
    const { campaign, legacy } = this.source();
    if (campaign === null && legacy === null) throw new CareerStorageError("not-found");
    return JSON.stringify({ format: "sbl-manager-localstorage", version: 1,
      entries: { [CAMPAIGN_STORAGE_KEY]: campaign, [LEGACY_STORAGE_KEY]: legacy } });
  }

  async exportIndexedDB() {
    const marker = await this.repository.readProduction();
    if (!marker || marker.phase === "empty" || marker.phase === "idle") throw new CareerStorageError("not-found");
    return this.repository.exportCareer(marker.careerId);
  }
}
