import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type HuntResult, NumberHuntSession } from "./session";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;
}

describe("number-hunt session", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts at level 1 without emitting HUD updates from the constructor", () => {
    let huds = 0;
    const session = new NumberHuntSession({ onHud: () => (huds += 1) });
    expect(session.levelIndex).toBe(1);
    expect(session.over).toBe(false);
    expect(session.state.tries).toBe(0);
    expect(huds).toBe(0);
  });

  it("unlocks and records the best tries after a win", () => {
    const results: HuntResult[] = [];
    const session = new NumberHuntSession({ onResult: (result) => results.push(result) });
    const ev = session.submit(session.state.secret);
    expect(ev).toBe("correct");
    expect(session.over).toBe(true);
    expect(session.win).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ win: true, level: 1, nextLevel: 2, tries: 1, best: true });
    expect(session.unlocked).toBe(2);
    expect(session.bestTries).toBe(1);

    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.over).toBe(false);
    expect(session.state.tries).toBe(0);
  });

  it("ends the run on the last wrong try and keeps the level locked", () => {
    const results: HuntResult[] = [];
    const session = new NumberHuntSession({ onResult: (result) => results.push(result) });
    const { min, max, attempts, secret } = session.state;
    const wrong = secret === min ? max : min;
    for (let index = 0; index < attempts; index += 1) session.submit(wrong);
    expect(session.over).toBe(true);
    expect(session.win).toBe(false);
    expect(results[0]).toMatchObject({ win: false, level: 1, nextLevel: 1 });
    expect(session.unlocked).toBe(1);
  });

  it("supports the hint, refill, reveal and auto-narrow cheats", () => {
    const session = new NumberHuntSession({});
    const hint = session.hint();
    expect(hint).not.toBeNull();
    expect(hint).toBeGreaterThanOrEqual(session.state.range[0]);
    expect(hint).toBeLessThanOrEqual(session.state.range[1]);

    session.submit(session.state.secret === session.state.min ? session.state.min + 1 : session.state.min);
    expect(session.state.tries).toBe(1);
    expect(session.refillTries()).toBe(true);
    expect(session.state.tries).toBe(0);

    expect(session.toggleReveal()).toBe(true);
    expect(session.toggleReveal()).toBe(false);
    expect(session.toggleQuickNarrow()).toBe(true);
  });
});
