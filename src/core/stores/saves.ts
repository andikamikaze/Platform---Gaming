/*
 * Manual save slots on top of the automatic per-game progress.
 *
 * Every game already persists its campaign under `gamespace.v2.<gameId>`.
 * A slot copies that raw progress and, when the game exposes a checkpoint,
 * the live match state as well. Slots live in their own namespace so resetting
 * or auditing a game never touches them.
 */

export const SAVE_PREFIX = "gamespace.v2.save.";
export const SAVE_SLOTS = 3;
export const SAVE_VERSION = 1;

export interface SaveProgressSnapshot {
  key: string;
  raw: string | null;
}

export interface SaveEnvelope {
  version: typeof SAVE_VERSION;
  gameId: string;
  slot: number;
  savedAt: number;
  label: string;
  progress: SaveProgressSnapshot;
  checkpoint?: unknown;
}

export interface SaveSlotSummary {
  slot: number;
  savedAt: number;
  label: string;
  hasCheckpoint: boolean;
}

export type SaveResult = { ok: true; envelope: SaveEnvelope } | { ok: false; error: string };

export function progressKey(gameId: string): string {
  return `gamespace.v2.${gameId}`;
}

export function slotKey(gameId: string, slot: number): string {
  return `${SAVE_PREFIX}${gameId}.${slot}`;
}

function defaultStorage(): Storage {
  return window.localStorage;
}

export function snapshotProgress(gameId: string, storage: Storage = defaultStorage()): SaveProgressSnapshot {
  const key = progressKey(gameId);
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    /* storage blocked: keep an empty snapshot */
  }
  return { key, raw };
}

export function listSaveSlots(gameId: string, storage: Storage = defaultStorage()): SaveSlotSummary[] {
  return Array.from({ length: SAVE_SLOTS }, (_, index) => {
    const slot = index + 1;
    const envelope = readSave(gameId, slot, storage);
    return envelope
      ? {
          slot,
          savedAt: envelope.savedAt,
          label: envelope.label,
          hasCheckpoint: envelope.checkpoint !== undefined,
        }
      : { slot, savedAt: 0, label: "", hasCheckpoint: false };
  });
}

export function readSave(gameId: string, slot: number, storage: Storage = defaultStorage()): SaveEnvelope | null {
  try {
    const raw = storage.getItem(slotKey(gameId, slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveEnvelope> | null;
    if (
      !parsed ||
      parsed.version !== SAVE_VERSION ||
      parsed.gameId !== gameId ||
      parsed.slot !== slot ||
      typeof parsed.savedAt !== "number" ||
      !parsed.progress ||
      typeof parsed.progress.key !== "string"
    ) {
      return null;
    }
    return parsed as SaveEnvelope;
  } catch {
    return null;
  }
}

export interface WriteSaveInput {
  gameId: string;
  slot: number;
  label?: string;
  checkpoint?: unknown;
  storage?: Storage;
}

export function writeSave(input: WriteSaveInput): SaveResult {
  const storage = input.storage ?? defaultStorage();
  const envelope: SaveEnvelope = {
    version: SAVE_VERSION,
    gameId: input.gameId,
    slot: input.slot,
    savedAt: Date.now(),
    label: input.label ?? "",
    progress: snapshotProgress(input.gameId, storage),
  };
  if (input.checkpoint !== undefined) envelope.checkpoint = input.checkpoint;

  try {
    storage.setItem(slotKey(input.gameId, input.slot), JSON.stringify(envelope));
    return { ok: true, envelope };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not write the save slot." };
  }
}

export function deleteSave(gameId: string, slot: number, storage: Storage = defaultStorage()): void {
  try {
    storage.removeItem(slotKey(gameId, slot));
  } catch {
    /* storage blocked */
  }
}

/** Puts a slot's progress snapshot back into the game namespace. */
export function restoreProgress(envelope: SaveEnvelope, storage: Storage = defaultStorage()): boolean {
  try {
    if (envelope.progress.raw === null) storage.removeItem(envelope.progress.key);
    else storage.setItem(envelope.progress.key, envelope.progress.raw);
    return true;
  } catch {
    return false;
  }
}

export function formatSaveTime(timestamp: number): string {
  if (!timestamp) return "Empty";
  const date = new Date(timestamp);
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
