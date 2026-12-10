/** Browser-reported origin usage and quota. Null means the estimate is unavailable. */
export async function estimateCareerStorage(): Promise<StorageEstimate | null> {
  try {
    return await globalThis.navigator?.storage?.estimate?.() ?? null;
  } catch {
    return null;
  }
}

/** Call from an explicit user interaction in a future storage UI. */
export async function requestCareerPersistence(): Promise<"granted" | "denied" | "unavailable"> {
  try {
    const storage = globalThis.navigator?.storage;
    if (await storage?.persisted?.()) return "granted";
    if (!storage?.persist) return "unavailable";
    return await storage.persist() ? "granted" : "denied";
  } catch {
    return "unavailable";
  }
}
