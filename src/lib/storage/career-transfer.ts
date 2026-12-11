import { followsClosure, seasonClosure } from "../competition/season-rollover";
import { parseCampaign, type CampaignCareer } from "../career-state";
import { CareerStorageError } from "./career-repository";

const format = "sbl-manager-career";
import { archiveRef, makeSeasonArchive, restoreSeasonState, validArchiveRef, verifyManifest, type ArchivePackage } from "./season-archive";
import { checksum } from "./storage-checksum";
export { checksum } from "./storage-checksum";

export type CareerSnapshot = { readonly career: CampaignCareer; readonly payload: string };

export function readSnapshot(payload: string): CareerSnapshot {
  const career = parseCampaign(payload);
  // Production parsing can migrate v2 or supply a missing calendar. Transfer v1
  // accepts current snapshots only, so neither behavior rewrites imported data.
  if (!career) throw new CareerStorageError("invalid-data");
  const serialized = JSON.parse(payload);
  if (!serialized.calendar || serialized.version !== career.version) {
    throw new CareerStorageError("invalid-data");
  }
  return { career, payload };
}

export function makeSnapshot(career: CampaignCareer): CareerSnapshot {
  try {
    return readSnapshot(JSON.stringify(career));
  } catch (error) {
    throw new CareerStorageError("invalid-data", error);
  }
}

export async function encodeTransfer({ payload }: CareerSnapshot, archives: ArchivePackage[] = []): Promise<string> {
  const digest = await checksum(payload);
  const base = { format, algorithm: "SHA-256", checksum: digest, payload };
  if (!archives.length) return JSON.stringify({ format, version: 1, algorithm: "SHA-256", checksum: digest, payload });
  return JSON.stringify({ ...base, version: 2, archives,
    archiveChecksum: await checksum(JSON.stringify([digest, archives.map(archive => archiveRef(archive.manifest))])) });
}

export async function decodeTransfer(document: string): Promise<CareerSnapshot & { archives: ArchivePackage[] }> {
  try {
    const parsed = JSON.parse(document);
    if (!parsed || parsed.format !== format) throw new CareerStorageError("invalid-data");
    if (![1, 2].includes(parsed.version) || parsed.algorithm !== "SHA-256") throw new CareerStorageError("incompatible");
    if (typeof parsed.payload !== "string" || typeof parsed.checksum !== "string"
      || !/^[0-9a-f]{64}$/.test(parsed.checksum) || await checksum(parsed.payload) !== parsed.checksum) {
      throw new CareerStorageError("invalid-data");
    }
    const snapshot = readSnapshot(parsed.payload);
    if (parsed.version === 1) {
      if (parsed.archives !== undefined) throw new CareerStorageError("invalid-data");
      return { ...snapshot, archives: [] };
    }
    const archives = parsed.archives as ArchivePackage[];
    if (!Array.isArray(archives) || !archives.length) throw new CareerStorageError("invalid-data");
    const refs = archives.map(pack => archiveRef(pack.manifest));
    if (!refs.every(validArchiveRef) || new Set(refs.map(ref => ref.seasonId)).size !== refs.length
      || await checksum(JSON.stringify([parsed.checksum, refs])) !== parsed.archiveChecksum) throw new CareerStorageError("invalid-data");
    const closures = new Map<string, ReturnType<typeof seasonClosure>>();
    const ordinals = new Set<number>();
    for (const pack of [...archives].sort((a,b) => a.manifest.identity.ordinal - b.manifest.identity.ordinal)) {
      await verifyManifest(pack.manifest, snapshot.career.careerId, archiveRef(pack.manifest));
      if (ordinals.has(pack.manifest.identity.ordinal)) throw new CareerStorageError("invalid-data");
      ordinals.add(pack.manifest.identity.ordinal);
      const source = readSnapshot(await restoreSeasonState(pack)).career;
      if (source.careerId !== snapshot.career.careerId || source.clubId !== snapshot.career.clubId
        || source.startedAt !== snapshot.career.startedAt || source.season !== pack.manifest.identity.seasonId) throw new CareerStorageError("invalid-data");
      if (source.seasonAccounting) {
        const previous = closures.get(source.seasonAccounting.previousSeasonId);
        if (!previous || !followsClosure(source, previous)) throw new CareerStorageError("invalid-data");
      }
      closures.set(source.season, seasonClosure(source));
      const expected = await makeSeasonArchive(source);
      if (expected.manifest.digest !== pack.manifest.digest) throw new CareerStorageError("invalid-data");
    }
    if (snapshot.career.seasonAccounting) {
      const prior = closures.get(snapshot.career.seasonAccounting.previousSeasonId);
      if (!prior || !followsClosure(snapshot.career, prior)) throw new CareerStorageError("invalid-data");
    }
    return { ...snapshot, archives };
  } catch (error) {
    if (error instanceof CareerStorageError) throw error;
    throw new CareerStorageError("invalid-data", error);
  }
}
