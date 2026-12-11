import { parseCampaign, type CampaignCareer } from "../career-state";
import { CareerStorageError } from "./career-repository";

const format = "sbl-manager-career";
const version = 1;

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

export async function checksum(payload: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new CareerStorageError("unavailable");
  const bytes = await subtle.digest("SHA-256", new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function encodeTransfer({ payload }: CareerSnapshot): Promise<string> {
  return JSON.stringify({ format, version, algorithm: "SHA-256", checksum: await checksum(payload), payload });
}

export async function decodeTransfer(document: string): Promise<CareerSnapshot> {
  let parsed;
  try {
    parsed = JSON.parse(document);
  } catch (error) {
    throw new CareerStorageError("invalid-data", error);
  }
  if (!parsed || parsed.format !== format) throw new CareerStorageError("invalid-data");
  if (parsed.version !== version || parsed.algorithm !== "SHA-256") throw new CareerStorageError("incompatible");
  if (typeof parsed.payload !== "string" || typeof parsed.checksum !== "string"
    || !/^[0-9a-f]{64}$/.test(parsed.checksum) || await checksum(parsed.payload) !== parsed.checksum) {
    throw new CareerStorageError("invalid-data");
  }
  return readSnapshot(parsed.payload);
}
