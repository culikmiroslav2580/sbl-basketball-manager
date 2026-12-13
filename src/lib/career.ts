"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { GameCommand } from "./domain/game-commands";
import { findClub } from "../data/clubs";
import { initializeWorld, type CampaignCareer } from "./career-state";
import { CareerManager } from "./storage/career-manager";
import { CareerStorageError } from "./storage/career-repository";
import { IndexedDBCareerRepository } from "./storage/indexeddb-career-repository";
import { isCareerSourceKey, ProductionCareerStorage, type ProductionState } from "./storage/production-career";

type Expected = Pick<CampaignCareer, "careerId" | "revision">;
export type CareerView = ProductionState
  | { phase: "initializing" | "loading" }
  | { phase: "migrating"; step: number }
  | { phase: "saving"; career: CampaignCareer | null }
  | { phase: "conflict" | "error"; message: string };

const initial: CareerView = { phase: "initializing" };
let view = initial as CareerView;
const listeners = new Set<() => void>();
let busy = false;
let reloadAfterOperation = false;
let channel: BroadcastChannel | undefined;
const repository = new IndexedDBCareerRepository();
export const careerManager = new CareerManager(repository);
export const careerChangeEvent = "sbl-career-committed";
const storage = new ProductionCareerStorage(repository, {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
});

function publish(next: CareerView) {
  view = next;
  for (const listener of listeners) listener();
}

async function withCareerLock<T>(task: () => Promise<T>) {
  return typeof navigator.locks?.request === "function"
    ? navigator.locks.request("sbl-manager:campaign-write", task) : task();
}

function showError(error: unknown) {
  const cause = error instanceof CareerStorageError ? error : new CareerStorageError("storage-error", error);
  publish({ phase: cause.code === "conflict" || cause.code === "legacy-conflict" ? "conflict" : "error", message: cause.message });
}

async function refresh(showLoading = false) {
  if (busy) {
    reloadAfterOperation = true;
    return;
  }
  busy = true;
  if (showLoading || view.phase === "initializing") publish({ phase: "loading" });
  try {
    const next = await withCareerLock(() => storage.load());
    // Avoid re-rendering every screen after background checks of the same revision.
    if (!(next.phase === "ready" && view.phase === "ready" && next.career.careerId === view.career.careerId
      && next.career.revision === view.career.revision)) publish(next);
  } catch (error) {
    showError(error);
  } finally {
    busy = false;
    if (reloadAfterOperation) {
      reloadAfterOperation = false;
      void refresh();
    }
  }
}

function onStorage(event: StorageEvent) {
  if (isCareerSourceKey(event.key)) void refresh();
}

function onVisible() {
  if (document.visibilityState === "visible") void refresh();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    try {
      channel = new BroadcastChannel("sbl-manager:career-revisions");
      channel.onmessage = () => { void refresh(); window.dispatchEvent(new Event(careerChangeEvent)); };
    } catch { /* CAS and focus revalidation still apply without BroadcastChannel. */ }
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onVisible);
    window.addEventListener("pageshow", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    // Defer publishing until after subscription, including during hydration.
    queueMicrotask(() => { if (listeners.size) void refresh(); });
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      channel?.close();
      channel = undefined;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("pageshow", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

export function useCareer() {
  const state = useSyncExternalStore(subscribe, () => view, () => initial);
  const saved = state.phase === "ready" || state.phase === "saving" ? state.career : null;
  const career = useMemo(() => saved && initializeWorld(saved), [saved]);
  return { state, career, club: findClub(career?.clubId) };
}

async function commit(task: () => Promise<Extract<ProductionState, { phase: "ready" }>>, nextView: CareerView) {
  if (busy) throw new CareerStorageError("conflict");
  busy = true;
  publish(nextView);
  let committed = false;
  try {
    publish(await withCareerLock(task));
    committed = true;
    notifyCareerChange();
  } catch (error) {
    if (error instanceof CareerStorageError) showError(error);
    else await storage.load().then(publish, showError); // Ordinary game-rule errors stay with the initiating control.
    throw error;
  } finally {
    busy = false;
    if (reloadAfterOperation) {
      reloadAfterOperation = false;
      // Preserve a failed action's visible error until an explicit retry or another external event.
      if (committed) void refresh();
    }
  }
}

export function retryCareerStorage() {
  void refresh(true);
}

export async function migrateCareer() {
  if (view.phase !== "migration-required") return;
  await commit(() => storage.migrate(step => { publish({ phase: "migrating", step }); }), { phase: "migrating", step: 0 });
}

export async function saveCareer(clubId: string, expected: Expected | null, name?: string) {
  if (view.phase !== "ready" && view.phase !== "empty") throw new CareerStorageError("conflict");
  await commit(() => storage.create(clubId, expected, name), { phase: "saving", career: view.phase === "ready" ? view.career : null });
}

export async function startNextSeason(expected: Expected) {
  return dispatchCareerCommand(expected, { type:"rolloverSeason" });
}

export async function dispatchCareerCommand(expected: Expected, command: GameCommand) {
  if (view.phase !== "ready") throw new CareerStorageError("conflict");
  const envelope = { version:1 as const, requestId:crypto.randomUUID(), expectedRevision:expected.revision, command };
  await commit(() => storage.command(expected,envelope), { phase:"saving", career:view.career });
}

export function exportLegacyCareer() {
  return storage.exportLegacy();
}

export function exportIndexedDBCareer() {
  return storage.exportIndexedDB();
}

function notifyCareerChange() {
  window.dispatchEvent(new Event(careerChangeEvent));
  try { channel?.postMessage("changed"); } catch { /* Focus still revalidates the database. */ }
}

export async function selectCareer(expected: Expected) {
  await commit(() => storage.select(expected), { phase: "saving", career: view.phase === "ready" ? view.career : null });
}

export async function manageCareers<T>(action: (manager: CareerManager) => Promise<T>) {
  const result = await withCareerLock(async () => {
    const current = await storage.load();
    if (current.phase === "migration-required") throw new CareerStorageError("conflict");
    return action(careerManager);
  });
  notifyCareerChange();
  void refresh();
  return result;
}
