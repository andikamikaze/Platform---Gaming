import { describe, expect, it } from "vitest";
import {
  applyLevelOverride,
  campaignStorageKey,
  restoreGameStorage,
  snapshotGameStorage,
} from "./level-storage";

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

describe("audit level storage", () => {
  it("sets the resume fields and restores the exact previous save", () => {
    const storage = memoryStorage({ "gamespace.v2.water-sort": JSON.stringify({ schema: 1, unlocked: 7, best: {} }) });
    const snapshot = applyLevelOverride(storage, "water-sort", 100);

    expect(JSON.parse(storage.getItem(campaignStorageKey("water-sort")) ?? "{}")).toMatchObject({
      schema: 1,
      unlocked: 100,
      level: 100,
    });
    restoreGameStorage(storage, snapshot);
    expect(storage.getItem("gamespace.v2.water-sort")).toBe(JSON.stringify({ schema: 1, unlocked: 7, best: {} }));
  });

  it("overrides nested counters and the fields requested by the session", () => {
    const storage = memoryStorage({
      "gamespace.v2.example": JSON.stringify({ progress: { unlocked: 2 }, levelIndex: 2, bestLevel: 2 }),
    });
    applyLevelOverride(storage, "example", 101, { fields: ["levelIndex"] });

    const save = JSON.parse(storage.getItem("gamespace.v2.example") ?? "{}");
    expect(save.progress.unlocked).toBe(101);
    expect(save.levelIndex).toBe(101);
    expect(save.bestLevel).toBe(2);
  });

  it("creates a minimal save when none exists and removes it on restore", () => {
    const storage = memoryStorage();
    const snapshot = applyLevelOverride(storage, "fresh-game", 50);

    expect(JSON.parse(storage.getItem("gamespace.v2.fresh-game") ?? "{}")).toEqual({
      unlocked: 50,
      level: 50,
    });
    restoreGameStorage(storage, snapshot);
    expect(storage.getItem("gamespace.v2.fresh-game")).toBeNull();
  });

  it("tolerates corrupt saves", () => {
    const storage = memoryStorage({ "gamespace.v2.broken": "{not json" });
    const snapshot = applyLevelOverride(storage, "broken", 100);

    expect(JSON.parse(storage.getItem("gamespace.v2.broken") ?? "{}")).toEqual({
      unlocked: 100,
      level: 100,
    });
    restoreGameStorage(storage, snapshot);
    expect(storage.getItem("gamespace.v2.broken")).toBe("{not json");
  });

  it("maps highestCleared counters one below the target", () => {
    const storage = memoryStorage({
      "gamespace.v2.emoji-guess": JSON.stringify({ schema: 1, highestCleared: 4, endlessBest: 0 }),
    });
    applyLevelOverride(storage, "emoji-guess", 100, { schema: 1, fields: ["highestCleared"] });

    const save = JSON.parse(storage.getItem("gamespace.v2.emoji-guess") ?? "{}");
    expect(save.highestCleared).toBe(99);
    expect(save.schema).toBe(1);
  });

  it("snapshots without modifying the save", () => {
    const storage = memoryStorage({ "gamespace.v2.keep": "abc" });
    expect(snapshotGameStorage(storage, "keep")).toEqual({ key: "gamespace.v2.keep", raw: "abc" });
    expect(storage.getItem("gamespace.v2.keep")).toBe("abc");
  });
});
