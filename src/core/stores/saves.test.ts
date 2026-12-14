import { describe, expect, it } from "vitest";
import {
  SAVE_SLOTS,
  deleteSave,
  listSaveSlots,
  progressKey,
  readSave,
  restoreProgress,
  slotKey,
  snapshotProgress,
  writeSave,
} from "./saves";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

function fullStorage(): Storage {
  const storage = memoryStorage();
  storage.setItem = () => {
    throw new DOMException("Quota exceeded", "QuotaExceededError");
  };
  return storage;
}

describe("save slots", () => {
  it("writes, reads, lists and deletes a slot with the progress snapshot", () => {
    const storage = memoryStorage({ [progressKey("pong")]: '{"unlocked":4}' });

    const result = writeSave({
      gameId: "pong",
      slot: 2,
      label: "Level 4",
      checkpoint: { ball: 1 },
      storage,
    });
    expect(result.ok).toBe(true);
    expect(storage.getItem(slotKey("pong", 2))).toContain('"label":"Level 4"');

    const envelope = readSave("pong", 2, storage);
    expect(envelope?.progress).toEqual({ key: progressKey("pong"), raw: '{"unlocked":4}' });
    expect(envelope?.checkpoint).toEqual({ ball: 1 });

    const slots = listSaveSlots("pong", storage);
    expect(slots).toHaveLength(SAVE_SLOTS);
    expect(slots[1]).toMatchObject({ slot: 2, label: "Level 4", hasCheckpoint: true });
    expect(slots[0]).toMatchObject({ slot: 1, savedAt: 0 });

    deleteSave("pong", 2, storage);
    expect(readSave("pong", 2, storage)).toBeNull();
  });

  it("keeps games and slots separate", () => {
    const storage = memoryStorage();
    writeSave({ gameId: "pong", slot: 1, storage });
    writeSave({ gameId: "snake", slot: 1, storage });

    expect(readSave("pong", 1, storage)?.gameId).toBe("pong");
    expect(readSave("snake", 1, storage)?.gameId).toBe("snake");
    expect(readSave("pong", 2, storage)).toBeNull();
  });

  it("restores the exact progress, including an empty namespace", () => {
    const storage = memoryStorage({ [progressKey("tetris")]: '{"level":3}' });
    const saved = writeSave({ gameId: "tetris", slot: 1, storage });
    if (!saved.ok) throw new Error("save failed");
    storage.setItem(progressKey("tetris"), '{"level":9}');

    expect(restoreProgress(saved.envelope, storage)).toBe(true);
    expect(storage.getItem(progressKey("tetris"))).toBe('{"level":3}');

    storage.removeItem(progressKey("tetris"));
    const empty = writeSave({ gameId: "tetris", slot: 2, storage });
    if (!empty.ok) throw new Error("save failed");
    storage.setItem(progressKey("tetris"), '{"level":9}');
    restoreProgress(empty.envelope, storage);
    expect(storage.getItem(progressKey("tetris"))).toBeNull();
  });

  it("handles blocked storage and quota errors without throwing", () => {
    const blocked = memoryStorage();
    blocked.getItem = () => {
      throw new DOMException("Blocked", "SecurityError");
    };
    expect(snapshotProgress("pong", blocked)).toEqual({ key: progressKey("pong"), raw: null });

    const result = writeSave({ gameId: "pong", slot: 1, storage: fullStorage() });
    expect(result).toEqual({ ok: false, error: "Quota exceeded" });
  });

  it("ignores corrupted or foreign envelopes", () => {
    const storage = memoryStorage({
      [slotKey("pong", 1)]: "{not json",
      [slotKey("pong", 2)]: JSON.stringify({ version: 1, gameId: "snake", slot: 2, savedAt: 1, progress: { key: "x", raw: null } }),
      [slotKey("pong", 3)]: JSON.stringify({ version: 99 }),
    });

    expect(readSave("pong", 1, storage)).toBeNull();
    expect(readSave("pong", 2, storage)).toBeNull();
    expect(readSave("pong", 3, storage)).toBeNull();
  });
});
