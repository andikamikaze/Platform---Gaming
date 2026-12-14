import { afterEach, describe, expect, it, vi } from "vitest";
import { FruitSliceSession } from "./session";
import { DEFAULT_TARGET_SETTINGS } from "./target";

const STORAGE_KEY = "gamespace.v2.fruit-slice";

function stubStorage(initial: Record<string, string> = {}): Map<string, string> {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => data.clear(),
  });
  return data;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fruit-slice progress", () => {
  it("migrates a schema 1 campaign save without losing progress", () => {
    stubStorage({
      [STORAGE_KEY]: JSON.stringify({
        schema: 1,
        unlocked: 42,
        lastLevel: 42,
        bestScore: 900,
        seenHelp: true,
      }),
    });
    const session = new FruitSliceSession();
    expect(session.levelIndex).toBe(42);
    expect(session.bestScore).toBe(900);
    expect(session.seenHelp).toBe(true);
    expect(session.targetSettings).toEqual(DEFAULT_TARGET_SETTINGS);
    expect(session.targetBestScore).toBe(0);
    expect(session.targetBestTime).toBeNull();
  });

  it("persists Target Run settings, best score and best time", () => {
    const data = stubStorage();
    const session = new FruitSliceSession();
    session.setTargetSettings({ target: 10000, lives: 5, bladeColor: "magenta", sound: false });
    session.recordTargetRun(3200, true, 91.5, false);
    session.recordTargetRun(4100, false, 120, false);
    session.recordTargetRun(2800, true, 80, false);

    const raw = JSON.parse(data.get(STORAGE_KEY) ?? "{}") as { schema: number };
    expect(raw.schema).toBe(2);

    const reloaded = new FruitSliceSession();
    expect(reloaded.targetSettings.target).toBe(10000);
    expect(reloaded.targetSettings.lives).toBe(5);
    expect(reloaded.targetSettings.bladeColor).toBe("magenta");
    expect(reloaded.targetSettings.sound).toBe(false);
    expect(reloaded.targetBestScore).toBe(4100);
    expect(reloaded.targetBestTime).toBe(80);
  });

  it("does not save cheat runs", () => {
    const data = stubStorage();
    const session = new FruitSliceSession();
    session.recordTargetRun(9999, true, 10, true);
    expect(session.targetBestScore).toBe(0);
    expect(session.targetBestTime).toBeNull();
    expect(data.has(STORAGE_KEY)).toBe(false);
  });

  it("falls back to defaults for corrupt settings", () => {
    stubStorage({
      [STORAGE_KEY]: JSON.stringify({
        schema: 2,
        target: { bestScore: 10, bestTime: -5, settings: { target: 123, lives: 2, bladeColor: "nope" } },
      }),
    });
    const session = new FruitSliceSession();
    expect(session.targetSettings.target).toBe(DEFAULT_TARGET_SETTINGS.target);
    expect(session.targetSettings.lives).toBe(DEFAULT_TARGET_SETTINGS.lives);
    expect(session.targetSettings.bladeColor).toBe(DEFAULT_TARGET_SETTINGS.bladeColor);
    expect(session.targetBestTime).toBeNull();
  });
});
