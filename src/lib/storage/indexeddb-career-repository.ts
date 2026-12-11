import type { CampaignCareer } from "../career-state";
import { CareerStorageError, type CareerBackup, type CareerMetadata, type CareerRepository } from "./career-repository";
import { decodeTransfer, encodeTransfer, makeSnapshot, readSnapshot, type CareerSnapshot } from "./career-transfer";
import { activeStores, CAREER_DATABASE_NAME, CAREER_DATABASE_VERSION, projectCareer, projectionStores, upgradeSchema } from "./indexeddb-schema";

type Head = CareerMetadata & { initialBudgetEur: number; deleted?: true };
type ActiveRecord = { careerId: string; revision: number; payload: string };
type BackupRecord = CareerBackup & { document: string };

export type ProductionMarker = { sourceHash: string } & (
  | { phase: "empty" } | { phase: "idle" }
  | { phase: "copying"; careerId: string; revision: number }
  | { phase: "active"; careerId: string; migrated: boolean; selectionId?: string }
);

const productionKey = "career";
type ProductionChange = {
  expected: ProductionMarker;
  guard: () => void;
  next?: Extract<ProductionMarker, { phase: "active" }>;
  previousRevision?: number;
};

function expectMarker(actual: ProductionMarker | undefined, expected: ProductionMarker) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new CareerStorageError("conflict");
}


function translate(error: unknown): CareerStorageError {
  if (error instanceof CareerStorageError) return error;
  const name = error instanceof DOMException ? error.name : "";
  switch (name) {
    case "QuotaExceededError": return new CareerStorageError("quota", error);
    case "AbortError": return new CareerStorageError("aborted", error);
    case "VersionError": return new CareerStorageError("incompatible", error);
    case "ConstraintError": return new CareerStorageError("conflict", error);
    case "SecurityError":
    case "NotSupportedError": return new CareerStorageError("unavailable", error);
    default: return new CareerStorageError("storage-error", error);
  }
}

function transaction<T>(db: IDBDatabase, stores: string[], mode: IDBTransactionMode, work: (
  tx: IDBTransaction,
  result: (value: T) => void,
  on: <V>(request: IDBRequest<V>, receive: (value: V) => void) => void,
) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(stores, mode, mode === "readwrite" ? { durability: "strict" } : undefined);
    } catch (error) {
      reject(translate(error));
      return;
    }
    let failure: CareerStorageError | undefined;
    let value: T;
    function run(action: () => void) {
      try {
        action();
      } catch (error) {
        failure = translate(error);
        try { tx.abort(); } catch { reject(failure); }
      }
    }
    tx.oncomplete = () => failure ? reject(failure) : resolve(value);
    tx.onerror = event => {
      const error = (event.target as IDBRequest | null)?.error;
      if (error) failure ??= translate(error);
    };
    tx.onabort = () => reject(failure ?? translate(tx.error ?? new DOMException("Transaction aborted", "AbortError")));
    run(() => work(tx, result => { value = result; }, (request, receive) => {
      request.onsuccess = () => run(() => receive(request.result));
    }));
  });
}

function metadata({ careerId, clubId, seasonId, revision, startedAt, updatedAt, lastOpenedAt }: Head): CareerMetadata {
  return { careerId, clubId, seasonId, revision, startedAt, updatedAt, lastOpenedAt };
}

function checkActive(head: Head | undefined, expected: number | null) {
  if ((head && !head.deleted ? head.revision : null) !== expected) throw new CareerStorageError("conflict");
}

function snapshotFrom(head: Head, record: ActiveRecord | undefined): CareerSnapshot {
  if (!record || record.careerId !== head.careerId || record.revision !== head.revision) {
    throw new CareerStorageError("invalid-data");
  }
  const snapshot = readSnapshot(record.payload);
  const { career } = snapshot;
  if (career.careerId !== head.careerId || career.revision !== head.revision || career.season !== head.seasonId
    || career.clubId !== head.clubId || career.startedAt !== head.startedAt || career.initialBudgetEur !== head.initialBudgetEur) {
    throw new CareerStorageError("invalid-data");
  }
  return snapshot;
}

function checkRevision(revision: number) {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new CareerStorageError("invalid-data");
}

export class IndexedDBCareerRepository implements CareerRepository {
  private connection?: Promise<IDBDatabase>;

  constructor(private readonly databaseName = CAREER_DATABASE_NAME) {}

  private open(): Promise<IDBDatabase> {
    if (this.connection) return this.connection;
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        const factory = globalThis.indexedDB;
        if (!factory) throw new CareerStorageError("unavailable");
        request = factory.open(this.databaseName, CAREER_DATABASE_VERSION);
      } catch (error) {
        reject(translate(error));
        return;
      }
      let cancelled = false;
      let upgradeError: CareerStorageError | undefined;
      request.onblocked = () => {
        cancelled = true;
        reject(new CareerStorageError("blocked"));
      };
      request.onupgradeneeded = event => {
        try {
          if (cancelled) request.transaction!.abort();
          else upgradeSchema(request.result, event.oldVersion);
        } catch (error) {
          upgradeError = translate(error);
          request.transaction?.abort();
        }
      };
      request.onerror = () => reject(upgradeError ?? translate(request.error));
      request.onsuccess = () => {
        const db = request.result;
        if (cancelled) {
          db.close();
          return;
        }
        const release = () => {
          db.close();
          if (this.connection === opening) this.connection = undefined;
        };
        db.onversionchange = release;
        db.onclose = release;
        resolve(db);
      };
    });
    this.connection = opening;
    void opening.catch(() => {
      if (this.connection === opening) this.connection = undefined;
    });
    return opening;
  }

  /** Probe an actual database open, including permissions and schema compatibility. */
  async checkAvailability(): Promise<void> {
    await this.open();
  }

  async close(): Promise<void> {
    const opening = this.connection;
    this.connection = undefined;
    if (opening) (await opening.catch(() => undefined))?.close();
  }

  private async read(careerId: string): Promise<CareerSnapshot | null> {
    const db = await this.open();
    const stored = await transaction<{ head: Head; record: ActiveRecord | undefined } | null>(
      db, ["careers", "activeState"], "readonly", (tx, result, on) => {
        on(tx.objectStore("careers").get(careerId), (head: Head | undefined) => {
          on(tx.objectStore("activeState").get(careerId), (record: ActiveRecord | undefined) => {
            if (head && !head.deleted) result({ head, record });
            else if (record) throw new CareerStorageError("invalid-data");
            else result(null);
          });
        });
      });
    return stored && snapshotFrom(stored.head, stored.record);
  }

  private async write(snapshot: CareerSnapshot, expected: number | null, kind: "new" | "fresh" | "save" | "restore",
    production?: ProductionChange): Promise<CareerMetadata> {
    const db = await this.open();
    const { career } = snapshot;
    const rows = projectCareer(career);
    return transaction(db, production ? [...activeStores, "production"] : activeStores, "readwrite", (tx, result, on) => {
      const careers = tx.objectStore("careers");
      const state = tx.objectStore("activeState");
      const persist = () => on(careers.get(career.careerId), (head: Head | undefined) => {
        checkActive(head, expected);
        if (head?.deleted && (production || kind === "fresh")) throw new CareerStorageError("conflict");
        if (head && (
          head.clubId !== career.clubId || head.startedAt !== career.startedAt
          || head.initialBudgetEur !== career.initialBudgetEur || head.seasonId !== career.season
        )) throw new CareerStorageError("invalid-data");
        on(state.get(career.careerId), (active: ActiveRecord | undefined) => {
          if (head && !head.deleted ? !active || active.revision !== head.revision : active !== undefined) {
            throw new CareerStorageError("invalid-data");
          }
          // Preserve a monotonic revision across explicit restores and delete/import cycles.
          const revision = kind === "restore" || head?.deleted
            ? Math.max(career.revision, (head?.revision ?? -1) + 1) : career.revision;
          checkRevision(revision);
          const payload = revision === career.revision ? snapshot.payload : JSON.stringify({ ...career, revision });
          const next: Head = { careerId: career.careerId, clubId: career.clubId, seasonId: career.season,
            initialBudgetEur: career.initialBudgetEur, startedAt: career.startedAt, revision, updatedAt: new Date().toISOString(), lastOpenedAt: head?.lastOpenedAt };
          production?.guard();
          if (production?.next) tx.objectStore("production").put(production.next, productionKey);
          careers.put(next);
          state.put({ careerId: career.careerId, revision, payload } satisfies ActiveRecord);
          for (const name of projectionStores) {
            const store = tx.objectStore(name);
            if (!head || head.deleted) {
              for (const row of rows[name]) store.add(row);
              continue;
            }
            const keyPath = store.keyPath as string[];
            const keyFor = (row: object) => keyPath.map(field => (row as Record<string, string>)[field]);
            on(store.index("byCareerSeason").getAll([career.careerId, career.season]), previous => {
              const pending = new Map(rows[name].map(row => [JSON.stringify(keyFor(row)), row]));
              for (const existing of previous) {
                const key = keyFor(existing);
                const serializedKey = JSON.stringify(key);
                const replacement = pending.get(serializedKey);
                if (!replacement) store.delete(key);
                else if (JSON.stringify(replacement) !== JSON.stringify(existing)) store.put(replacement);
                pending.delete(serializedKey);
              }
              for (const row of pending.values()) store.add(row);
            });
          }
          result(metadata(next));
        });
      });
      if (!production) persist();
      else on(tx.objectStore("production").get(productionKey), marker => {
        expectMarker(marker, production.expected);
        if (production.next && production.expected.phase === "active") {
          on(careers.get(production.expected.careerId), previous => {
            checkActive(previous, production.previousRevision!);
            persist();
          });
        } else persist();
      });
    });
  }

  async readProduction(): Promise<ProductionMarker | undefined> {
    return transaction(await this.open(), ["production"], "readonly", (tx, result, on) =>
      on(tx.objectStore("production").get(productionKey), (marker: ProductionMarker | undefined) => {
        if (marker !== undefined && (!marker || !/^[a-f0-9]{64}$/.test(marker.sourceHash) ||
          (marker.phase !== "empty" && marker.phase !== "idle" && ((marker.phase !== "copying" && marker.phase !== "active")
            || typeof marker.careerId !== "string" || !marker.careerId
            || (marker.phase === "active" && typeof marker.migrated !== "boolean"))))) {
          throw new CareerStorageError("invalid-data");
        }
        if (marker?.phase === "copying") checkRevision(marker.revision);
        result(marker);
      }));
  }

  async beginProduction(marker: ProductionMarker, guard: () => void): Promise<void> {
    return transaction(await this.open(), ["production"], "readwrite", (tx, result, on) => {
      const store = tx.objectStore("production");
      on(store.get(productionKey), previous => {
        if (previous !== undefined) expectMarker(previous, marker);
        guard();
        if (previous === undefined) store.add(marker, productionKey);
        result(undefined);
      });
    });
  }

  async stageMigration(career: CampaignCareer, expected: Extract<ProductionMarker, { phase: "copying" }>, guard: () => void) {
    if (career.careerId !== expected.careerId || career.revision !== expected.revision) throw new CareerStorageError("invalid-data");
    return this.write(makeSnapshot(career), null, "new", { expected, guard });
  }

  async activateMigration(expected: Extract<ProductionMarker, { phase: "copying" }>, career: CampaignCareer, guard: () => void) {
    const { payload } = makeSnapshot(career);
    await transaction<void>(await this.open(), ["production", "careers", "activeState"], "readwrite", (tx, result, on) => {
      const store = tx.objectStore("production");
      on(store.get(productionKey), actual => {
        expectMarker(actual, expected);
        on(tx.objectStore("careers").get(expected.careerId), head => {
          checkActive(head, expected.revision);
          on(tx.objectStore("activeState").get(expected.careerId), (record: ActiveRecord | undefined) => {
            if (record?.revision !== expected.revision || record.payload !== payload) throw new CareerStorageError("invalid-data");
            guard();
            const active: ProductionMarker = { phase: "active", sourceHash: expected.sourceHash, careerId: expected.careerId, migrated: true };
            store.put(active, productionKey);
            result(undefined);
          });
        });
      });
    });
  }

  async createProduction(career: CampaignCareer, expected: Exclude<ProductionMarker, { phase: "copying" }>,
    previousRevision: number | undefined, guard: () => void) {
    if (expected.phase === "active") checkRevision(previousRevision!);
    return this.write(makeSnapshot(career), null, "new", { expected, guard, previousRevision,
      next: { phase: "active", sourceHash: expected.sourceHash, careerId: career.careerId, migrated: expected.phase === "active" && expected.migrated, selectionId: crypto.randomUUID() } });
  }

  async saveProduction(career: CampaignCareer, revision: number, expected: Extract<ProductionMarker, { phase: "active" }>, guard: () => void) {
    checkRevision(revision);
    if (career.careerId !== expected.careerId || career.revision !== revision + 1) throw new CareerStorageError("invalid-data");
    return this.write(makeSnapshot(career), revision, "save", { expected, guard });
  }

  async createCareer(career: CampaignCareer): Promise<CareerMetadata> {
    return this.write(makeSnapshot(career), null, "new");
  }

  async loadCareer(careerId: string): Promise<CampaignCareer | null> {
    return (await this.read(careerId))?.career ?? null;
  }

  async saveCareer(career: CampaignCareer, expectedRevision: number): Promise<CareerMetadata> {
    checkRevision(expectedRevision);
    const snapshot = makeSnapshot(career);
    if (snapshot.career.revision !== expectedRevision + 1) throw new CareerStorageError("invalid-data");
    return this.write(snapshot, expectedRevision, "save");
  }

  async hasCareerIdentity(careerId: string): Promise<boolean> {
    return transaction(await this.open(), ["careers"], "readonly", (tx, result, on) =>
      on(tx.objectStore("careers").getKey(careerId), key => result(key !== undefined)));
  }

  async listCareers(): Promise<CareerMetadata[]> {
    const db = await this.open();
    return transaction(db, ["careers"], "readonly", (tx, result, on) => {
      on(tx.objectStore("careers").index("byUpdatedAt").getAll(), (heads: Head[]) =>
        result(heads.reverse().filter(head => !head.deleted).map(metadata)));
    });
  }

  async selectProduction(careerId: string, revision: number, expected: Exclude<ProductionMarker, { phase: "copying" }>, guard: () => void) {
    await transaction<void>(await this.open(), ["production", "careers"], "readwrite", (tx, result, on) => {
      const production = tx.objectStore("production");
      const careers = tx.objectStore("careers");
      on(production.get(productionKey), marker => {
        expectMarker(marker, expected);
        on(careers.get(careerId), (head: Head | undefined) => {
          if (!head || head.deleted) throw new CareerStorageError("not-found");
          checkActive(head, revision);
          guard();
          careers.put({ ...head, lastOpenedAt: new Date().toISOString() });
          production.put({ phase: "active", careerId, sourceHash: expected.sourceHash,
            migrated: expected.phase === "active" && expected.migrated, selectionId: crypto.randomUUID() } satisfies ProductionMarker, productionKey);
          result(undefined);
        });
      });
    });
  }

  async deleteCareer(careerId: string, expectedRevision: number): Promise<void> {
    checkRevision(expectedRevision);
    const db = await this.open();
    await transaction<void>(db, [...activeStores, "production"], "readwrite", (tx, result, on) => {
      const careers = tx.objectStore("careers");
      const production = tx.objectStore("production");
      on(production.get(productionKey), (marker: ProductionMarker | undefined) => {
        if (marker?.phase === "copying" && marker.careerId === careerId) throw new CareerStorageError("conflict");
        if (marker?.phase === "active" && marker.careerId === careerId) {
          production.put({ phase: "idle", sourceHash: marker.sourceHash } satisfies ProductionMarker, productionKey);
        }
      });
      on(careers.get(careerId), (head: Head | undefined) => {
        if (!head || head.deleted) throw new CareerStorageError("not-found");
        checkActive(head, expectedRevision);
        careers.put({ ...head, deleted: true });
        tx.objectStore("activeState").delete(careerId);
        for (const name of projectionStores) {
          const store = tx.objectStore(name);
          on(store.index("byCareer").openKeyCursor(careerId), entry => {
            if (entry) {
              store.delete(entry.primaryKey);
              entry.continue();
            }
          });
        }
        result(undefined);
      });
    });
  }

  async countBackups(): Promise<number> {
    return transaction(await this.open(), ["backups"], "readonly", (tx, result, on) =>
      on(tx.objectStore("backups").count(), result));
  }

  async listBackups(careerId?: string): Promise<CareerBackup[]> {
    return transaction(await this.open(), ["backups"], "readonly", (tx, result, on) => {
      const store = tx.objectStore("backups");
      on(careerId ? store.index("byCareer").getAll(careerId) : store.getAll(), (records: BackupRecord[]) => {
        result(records.map(({ document, backupId, careerId, revision, createdAt, virtualDay }) => {
          // Older backups only recorded the virtual day inside their payload.
          if (virtualDay === undefined) {
            try { virtualDay = JSON.parse(JSON.parse(document).payload).calendar.day; } catch { /* Corrupt backups remain visible. */ }
          }
          return { backupId, careerId, revision, createdAt, virtualDay };
        }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      });
    });
  }

  async createBackup(careerId: string, expectedRevision: number, checkpoint?: "league" | "postseason" | "payroll" | "commercial" | "transfers" | "economy"): Promise<CareerBackup> {
    checkRevision(expectedRevision);
    const snapshot = await this.read(careerId);
    if (!snapshot) throw new CareerStorageError("not-found");
    if (snapshot.career.revision !== expectedRevision) throw new CareerStorageError("conflict");
    const document = await encodeTransfer(snapshot);
    const backupId = checkpoint ? JSON.stringify([careerId, expectedRevision, checkpoint])
      : Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    const backup = { backupId, careerId, revision: expectedRevision, createdAt: new Date().toISOString(), virtualDay: snapshot.career.calendar.day };
    const db = await this.open();
    return transaction(db, ["careers", "backups"], "readwrite", (tx, result, on) => {
      on(tx.objectStore("careers").get(careerId), (head: Head | undefined) => {
        checkActive(head, expectedRevision);
        const backups = tx.objectStore("backups");
        on(backups.get(backupId), (existing: BackupRecord | undefined) => {
          if (existing && (!checkpoint || existing.careerId !== careerId || existing.revision !== expectedRevision
            || existing.document !== document)) throw new CareerStorageError("invalid-data");
          if (!existing) backups.add({ ...backup, document } satisfies BackupRecord);
          result({ ...backup, createdAt: existing?.createdAt ?? backup.createdAt });
        });
      });
    });
  }

  async restoreBackup(backupId: string, expectedRevision: number | null): Promise<CareerMetadata> {
    if (expectedRevision !== null) checkRevision(expectedRevision);
    const db = await this.open();
    const record = await transaction<BackupRecord | undefined>(db, ["backups"], "readonly", (tx, result, on) =>
      on(tx.objectStore("backups").get(backupId), result));
    if (!record) throw new CareerStorageError("not-found");
    const snapshot = await decodeTransfer(record.document);
    if (record.backupId !== backupId || record.careerId !== snapshot.career.careerId
      || record.revision !== snapshot.career.revision) throw new CareerStorageError("invalid-data");
    return this.write(snapshot, expectedRevision, "restore");
  }

  async exportCareer(careerId: string): Promise<string> {
    const snapshot = await this.read(careerId);
    if (!snapshot) throw new CareerStorageError("not-found");
    return encodeTransfer(snapshot);
  }

  async importCareer(document: string, freshOnly = false): Promise<CareerMetadata> {
    return this.write(await decodeTransfer(document), null, freshOnly ? "fresh" : "new");
  }
}
