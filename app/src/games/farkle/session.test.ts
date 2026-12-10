import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FarkleTimer } from "./logic";
import { FarkleSession, type FarkleLevelResult } from "./session";

class ManualScheduler {
  later = (_ms: number, _fn: () => void): FarkleTimer => ({ cancel: () => {} });
}

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
}

describe("farkle session", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", { value: memoryStorage(), configurable: true });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });

  it("never fires HUD events from the constructor, then persists clears", () => {
    let hudCalls = 0;
    const results: FarkleLevelResult[] = [];
    const session = new FarkleSession(
      { onHud: () => (hudCalls += 1), onLevelEnd: (result) => results.push(result) },
      new ManualScheduler(),
      () => 0,
    );
    expect(hudCalls).toBe(0);
    expect(session.levelIndex).toBe(1);

    session.begin();
    expect(hudCalls).toBeGreaterThan(0);

    session.cheat("win");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ level: 1, cleared: true, winner: 0, cheated: true });
    expect(session.unlocked).toBe(2);
    expect(session.bestLevel).toBe(1);
    expect(session.bestForLevel).toBeGreaterThan(0);

    session.next();
    expect(session.levelIndex).toBe(2);

    // A fresh session restores the saved campaign position.
    const restored = new FarkleSession({}, new ManualScheduler(), () => 0);
    expect(restored.levelIndex).toBe(2);
    expect(restored.bestLevel).toBe(1);
  });

  it("ignores legacy progress keys", () => {
    globalThis.localStorage.setItem(
      "farkleCampaign_v1",
      JSON.stringify({ schema: 1, maxUnlocked: 42, bestLevel: 41 }),
    );
    const session = new FarkleSession({}, new ManualScheduler(), () => 0);
    expect(session.levelIndex).toBe(1);
  });
});
