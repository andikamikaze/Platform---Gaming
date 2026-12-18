import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAMPAIGN_LEVELS } from "./logic";
import { levelConfig } from "./levels";
import { type HuntResult, NumberHuntSession, levelLabel } from "./session";

const STORAGE_KEY = "gamespace.v2.number-hunt";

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

function saveProgress(unlocked: number, bestTries: Record<string, number>): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ schema: 1, unlocked, bestLevel: unlocked - 1, bestTries }),
  );
}

function expectResumedAt(unlocked: number, bestTries: Record<string, number>): void {
  saveProgress(unlocked, bestTries);
  const session = new NumberHuntSession({});
  const expected = levelConfig(unlocked);

  expect(session.levelIndex).toBe(unlocked);
  expect(session.level).toEqual(expected);
  expect(session.state).toMatchObject({
    min: expected.min,
    max: expected.max,
    attempts: expected.attempts,
    secret: expected.secret,
    tries: 0,
  });
  expect(levelLabel(session.levelIndex)).toBe(
    unlocked > CAMPAIGN_LEVELS ? `${unlocked}+` : `${unlocked}/${CAMPAIGN_LEVELS}`,
  );
  expect(session.bestTries).toBe(bestTries[String(unlocked)] ?? null);

  session.restart();
  expect(session.levelIndex).toBe(unlocked);

  session.next();
  expect(session.levelIndex).toBe(unlocked + 1);
  expect(session.levelIndex).not.toBe(2);
  expect(session.level).toEqual(levelConfig(unlocked + 1));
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

  it("resumes a save at level 100 with the HUD at 100/100", () => {
    expectResumedAt(100, { "100": 3 });
  });

  it("resumes a save at level 101 with the endless HUD label", () => {
    expectResumedAt(101, { "101": 5 });
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    saveProgress(9, { "8": 3 });
    const session = new NumberHuntSession({});
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestTries).toBeNull();
    expect(session.over).toBe(false);
    expect(session.state.tries).toBe(0);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestTries?: Record<string, number>;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.bestTries).toEqual({});
  });
});
