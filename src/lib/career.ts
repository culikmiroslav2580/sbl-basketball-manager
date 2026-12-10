"use client";

import { useMemo, useSyncExternalStore } from "react";
import { findClub } from "../data/clubs";
import {
  CAMPAIGN_STORAGE_KEY, LEGACY_STORAGE_KEY,
  createCampaign, initializeWorld, legacyCampaign, parseCampaign,
} from "./career-state";

const CHANGE_EVENT = "sbl-career-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

// A primitive snapshot stays referentially stable for useSyncExternalStore.
function snapshot() {
  try {
    const current = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (current !== null) return `current:${current}`;
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    return legacy === null ? "empty" : `legacy:${legacy}`;
  } catch {
    return "unavailable";
  }
}

export function useCareer() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const career = useMemo(() => {
    const parsed = raw?.startsWith("current:") ? parseCampaign(raw.slice(8))
      : raw?.startsWith("legacy:") ? legacyCampaign(raw.slice(7)) : null;
    return parsed && initializeWorld(parsed);
  }, [raw]);
  return {
    ready: raw !== null,
    career,
    club: findClub(career?.clubId),
    // Protect malformed saves as well: only explicit confirmation may replace them.
    hasSavedData: Boolean(raw && raw !== "unavailable" && raw !== "empty"),
    storageUnavailable: raw === "unavailable",
  };
}

async function withCampaignWrite<T>(update: () => T): Promise<T> {
  if (navigator.locks) return navigator.locks.request("sbl-manager:campaign-write", update);
  return update();
}

export async function saveCareer(id: string, replaceExisting = false) {
  return withCampaignWrite(() => {
    const current = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if ((current !== null || legacy !== null) && !replaceExisting) {
      throw new Error("Uložená kariéra už existuje. Potvrď jej nahradenie.");
    }
    const career = createCampaign(id);
    // A single atomic write. Legacy saves and any future online namespace stay intact.
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(career));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  });
}

function saveBackup(key: string, value: string) {
  try {
    if (window.localStorage.getItem(key) !== null) return;
    window.localStorage.setItem(key, value);
    if (window.localStorage.getItem(key) !== value) throw new Error("Záloha sa nedá načítať.");
  } catch {
    throw new Error("Zálohu kariéry sa nepodarilo uložiť. Skontroluj miesto a povolenia úložiska. Pôvodná kariéra zostala zachovaná.");
  }
}

/** Re-read under a browser lock, then validate the expected active career/revision. */
export async function mutateCareer(
  expected: Pick<import("./career-state").CampaignCareer, "careerId" | "revision">,
  transform: (career: import("./career-state").CampaignCareer) => import("./career-state").CampaignCareer,
) {
  const update = () => {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    const current = raw !== null ? parseCampaign(raw) : legacyCampaign(window.localStorage.getItem(LEGACY_STORAGE_KEY));
    if (!current) throw new Error("Uložená kariéra nie je dostupná. Obnov stránku.");
    if (current.careerId !== expected.careerId || current.revision !== expected.revision) throw new Error("Kariéra sa zmenila v inom okne. Skontroluj aktuálnu súpisku a akciu zopakuj.");
    const next = transform(initializeWorld(current));
    if (next.careerId !== current.careerId || next.clubId !== current.clubId || next.initialBudgetEur !== current.initialBudgetEur || next.revision !== current.revision + 1) throw new Error("Neplatná zmena identity alebo verzie kariéry.");
    const serialized = JSON.stringify(next);
    if (!parseCampaign(serialized)) throw new Error("Zmenu kariéry sa nepodarilo overiť.");
    const rawSave = raw === null ? null : JSON.parse(raw);
    if (!current.world) {
      saveBackup(`sbl-manager:backup:game-world-v1:${current.careerId}`, raw ?? window.localStorage.getItem(LEGACY_STORAGE_KEY)!);
    }
    const calendarMigration = rawSave === null || !Object.hasOwn(rawSave, "calendar");
    if (calendarMigration) {
      saveBackup(`sbl-manager:backup:game-calendar-v1:${current.careerId}`, raw ?? window.localStorage.getItem(LEGACY_STORAGE_KEY)!);
    }
    saveBackup(`sbl-manager:backup:player-system-v1:${current.careerId}`, raw ?? JSON.stringify(current));
    if (next.league && !current.league) {
      saveBackup(`sbl-manager:backup:league-v1:${current.careerId}`, raw ?? JSON.stringify(current));
    }
    if (next.postseason && !current.postseason) {
      saveBackup(`sbl-manager:backup:postseason-v1:${current.careerId}`, raw ?? JSON.stringify(current));
    }
    try {
      window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, serialized);
    } catch {
      throw new Error("Zmenu sa nepodarilo uložiť. Skontroluj voľné miesto úložiska. Pôvodná kariéra zostala zachovaná.");
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  await withCampaignWrite(update); // Revision guard also works without Web Locks.
}
