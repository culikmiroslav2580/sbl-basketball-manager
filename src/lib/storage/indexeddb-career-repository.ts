import type { CampaignCareer } from "../career-state";
import { CareerStorageError, type CareerBackup, type CareerMetadata, type CareerRepository } from "./career-repository";
import { decodeTransfer, encodeTransfer, makeSnapshot, readSnapshot, type CareerSnapshot } from "./career-transfer";
import { activeStores, CAREER_DATABASE_NAME, CAREER_DATABASE_VERSION, projectCareer, projectionStores, upgradeSchema } from "./indexeddb-schema";

type Head = CareerMetadata & { initialBudgetEur: number; deleted?: true };
type ActiveRecord = { careerId: string; revision: number; payload: string };
type BackupRecord = CareerBackup & { document: string };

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

function metadata({ careerId, clubId, seasonId, revision, startedAt, updatedAt }: Head): CareerMetadata {
  return { careerId, clubId, seasonId, revision, startedAt, updatedAt };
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
    return transaction(db, ["careers", "activeState"], "readonly", (tx, result, on) => {
      on(tx.objectStore("careers").get(careerId), (head: Head | undefined) => {
        on(tx.objectStore("activeState").get(careerId), (record: ActiveRecord | undefined) => {
          if (head && !head.deleted) result(snapshotFrom(head, record));
          else if (record) throw new CareerStorageError("invalid-data");
          else result(null);
        });
      });
    });
  }

  private async write(snapshot: CareerSnapshot, expected: number | null, kind: "new" | "save" | "restore"): Promise<CareerMetadata> {
    const db = await this.open();
    const { career } = snapshot;
    const rows = projectCareer(career);
    return transaction(db, activeStores, "readwrite", (tx, result, on) => {
      const careers = tx.objectStore("careers");
      const state = tx.objectStore("activeState");
      on(careers.get(career.careerId), (head: Head | undefined) => {
        checkActive(head, expected);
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
            initialBudgetEur: career.initialBudgetEur, startedAt: career.startedAt, revision, updatedAt: new Date().toISOString() };
          careers.put(next);
          state.put({ careerId: career.careerId, revision, payload } satisfies ActiveRecord);
          for (const name of projectionStores) {
            const store = tx.objectStore(name);
            const cursor = store.index("byCareerSeason").openKeyCursor([career.careerId, career.season]);
            on(cursor, entry => {
              if (entry) {
                store.delete(entry.primaryKey);
                entry.continue();
              } else {
                for (const row of rows[name]) store.add(row);
              }
            });
          }
          result(metadata(next));
        });
      });
    });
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

  async listCareers(): Promise<CareerMetadata[]> {
    const db = await this.open();
    return transaction(db, ["careers"], "readonly", (tx, result, on) => {
      on(tx.objectStore("careers").index("byUpdatedAt").getAll(), (heads: Head[]) =>
        result(heads.reverse().filter(head => !head.deleted).map(metadata)));
    });
  }

  async deleteCareer(careerId: string, expectedRevision: number): Promise<void> {
    checkRevision(expectedRevision);
    const db = await this.open();
    await transaction<void>(db, activeStores, "readwrite", (tx, result, on) => {
      const careers = tx.objectStore("careers");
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

  async createBackup(careerId: string, expectedRevision: number): Promise<CareerBackup> {
    checkRevision(expectedRevision);
    const snapshot = await this.read(careerId);
    if (!snapshot) throw new CareerStorageError("not-found");
    if (snapshot.career.revision !== expectedRevision) throw new CareerStorageError("conflict");
    const document = await encodeTransfer(snapshot);
    const backup = { backupId: Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join(""), careerId, revision: expectedRevision, createdAt: new Date().toISOString() };
    const db = await this.open();
    return transaction(db, ["careers", "backups"], "readwrite", (tx, result, on) => {
      on(tx.objectStore("careers").get(careerId), (head: Head | undefined) => {
        checkActive(head, expectedRevision);
        tx.objectStore("backups").add({ ...backup, document } satisfies BackupRecord);
        result(backup);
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

  async importCareer(document: string): Promise<CareerMetadata> {
    return this.write(await decodeTransfer(document), null, "new");
  }
}
