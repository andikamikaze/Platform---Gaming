import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findSets, isSet } from "./logic";
import { TripleSession, type TripleResult } from "./session";

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function firstSet(table: readonly number[]): readonly [number, number, number] {
  const set = findSets(table)[0];
  if (!set) throw new Error("table has no set");
  return set;
}

function firstNonSet(table: readonly number[]): readonly [number, number, number] {
  for (let i = 0; i < table.length; i += 1) {
    for (let j = i + 1; j < table.length; j += 1) {
      for (let k = j + 1; k < table.length; k += 1) {
        const a = table[i];
        const b = table[j];
        const c = table[k];
        if (a === undefined || b === undefined || c === undefined) continue;
        if (!isSet(a, b, c)) return [i, j, k];
      }
    }
  }
  throw new Error("table is all sets");
}

describe("triple session", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
      value: fakeStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });

  it("starts level 1 with a seeded table and a running countdown", () => {
    const session = new TripleSession();
    expect(session.levelIndex).toBe(1);
    expect(session.table).toHaveLength(12);
    expect(session.deck).toHaveLength(81);
    expect(session.deckRemaining).toBe(69);
    expect(session.timeLeftMs).toBe(120000);
    expect(session.phase).toBe("playing");
  });

  it("scores a valid set with the legacy speed bonus and refills the table", () => {
    const session = new TripleSession();
    const [a, b, c] = firstSet(session.table);
    session.select(a);
    session.select(b);
    const outcome = session.select(c);
    expect(outcome.kind).toBe("set");
    expect(session.sets).toBe(1);
    expect(session.score).toBe(15);
    expect(session.table).toHaveLength(12);
    expect(session.selected).toHaveLength(0);
  });

  it("charges a strike for an invalid triple", () => {
    const session = new TripleSession();
    const [a, b, c] = firstNonSet(session.table);
    session.select(a);
    session.select(b);
    const outcome = session.select(c);
    expect(outcome.kind).toBe("reject");
    expect(session.strikes).toBe(1);
    expect(session.score).toBe(0);
  });

  it("charges a strike when No Set is called while a set is visible", () => {
    const session = new TripleSession();
    const outcome = session.callNoSet();
    expect(outcome?.correct).toBe(false);
    expect(session.strikes).toBe(1);
  });

  it("spends a hint for 5 points after a set was scored", () => {
    const session = new TripleSession();
    const [a, b, c] = firstSet(session.table);
    session.select(a);
    session.select(b);
    session.select(c);
    expect(session.score).toBe(15);

    const hinted = session.useHint();
    expect(hinted).toHaveLength(3);
    expect(session.hintsLeft).toBe(2);
    expect(session.score).toBe(10);

    session.clearHint();
    expect(session.hintCards).toHaveLength(0);
  });

  it("ends the level when the countdown reaches zero", () => {
    const results: TripleResult[] = [];
    const session = new TripleSession({ onResult: (result) => results.push(result) });
    for (let step = 0; step < 300 && session.phase === "playing"; step += 1) session.tick(500);
    expect(session.phase).toBe("over");
    expect(results).toHaveLength(1);
    expect(results[0]?.reason).toBe("Time's up!");
  });

  it("unlocks the next level and saves progress under the v2 namespace", () => {
    const session = new TripleSession();
    session.sets = session.level.goalSets - 1;
    const [a, b, c] = firstSet(session.table);
    session.select(a);
    session.select(b);
    session.select(c);
    expect(session.phase).toBe("won");

    const raw = globalThis.localStorage.getItem("gamespace.v2.triple");
    expect(raw).not.toBeNull();
    const saved = JSON.parse(raw ?? "{}") as { unlocked?: number };
    expect(saved.unlocked).toBe(2);
    expect(globalThis.localStorage.getItem("tripleCampaignV1")).toBeNull();

    const next = new TripleSession();
    expect(next.levelIndex).toBe(2);
  });

  it("wipes saved progress and starts over at level 1 on new game", () => {
    const session = new TripleSession();
    session.sets = session.level.goalSets - 1;
    const [a, b, c] = firstSet(session.table);
    session.select(a);
    session.select(b);
    session.select(c);
    expect(session.phase).toBe("won");
    const next = new TripleSession();
    expect(next.levelIndex).toBe(2);
    expect(next.bestScore).toBeGreaterThan(0);

    next.newGame();
    expect(next.levelIndex).toBe(1);
    expect(next.score).toBe(0);
    expect(next.sets).toBe(0);
    expect(next.strikes).toBe(0);
    expect(next.phase).toBe("playing");
    expect(next.unlockedLevel).toBe(1);
    expect(next.bestScore).toBe(0);

    const saved = JSON.parse(globalThis.localStorage.getItem("gamespace.v2.triple") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      seenHelp?: boolean;
    };
    expect(saved.unlocked).toBe(1);
    expect(saved.bestScore).toBe(0);
    expect(saved.seenHelp).toBe(false);
  });
});
