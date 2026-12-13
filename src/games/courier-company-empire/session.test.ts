import { afterEach, describe, expect, it, vi } from "vitest";
import { CourierSession, STORAGE_KEY } from "./session";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("courier-company-empire session", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resumes from the unlocked level and saves wins under gamespace.v2", () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, unlocked: 3, bestByLevel: { "2": 12 } }));
    vi.stubGlobal("localStorage", storage);

    const session = new CourierSession();
    expect(session.levelIndex).toBe(3);
    expect(session.bestSeconds).toBeNull();

    session.begin();
    session.state.money = session.state.target + 1;
    session.tick();

    expect(session.state.result?.win).toBe(true);
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: Record<string, number>;
    };
    expect(saved.unlocked).toBe(4);
    expect(saved.bestByLevel?.["3"]).toBeGreaterThan(0);
  });

  it("ignores legacy progress schemas", () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ unlocked: 40, bestByLevel: { "1": 5 } }));
    vi.stubGlobal("localStorage", storage);
    const session = new CourierSession();
    expect(session.levelIndex).toBe(1);
    expect(session.bestSeconds).toBeNull();
  });

  it("does not save progress when cheats were used", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    const session = new CourierSession();
    session.begin();
    session.cheat("money");
    session.state.money = session.state.target + 1;
    session.tick();
    expect(session.state.result?.win).toBe(true);
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as { unlocked?: number };
    expect(saved.unlocked).toBeUndefined();
  });

  it("reports a result only once per run", () => {
    const results: boolean[] = [];
    const session = new CourierSession({ onEnd: (result) => results.push(result.win) });
    session.begin();
    session.state.money = session.state.target + 1;
    session.tick();
    session.tick();
    expect(results).toEqual([true]);
  });
});
