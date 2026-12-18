import { beforeEach, describe, expect, it } from "vitest";
import { PatternPartySession } from "./session";

const store = new Map<string, string>();

const memoryStorage: Storage = {
  get length() {
    return store.size;
  },
  clear: () => store.clear(),
  getItem: (key: string) => store.get(key) ?? null,
  key: (index: number) => [...store.keys()][index] ?? null,
  removeItem: (key: string) => {
    store.delete(key);
  },
  setItem: (key: string, value: string) => {
    store.set(key, String(value));
  },
};

beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, "localStorage", {
    value: memoryStorage,
    configurable: true,
  });
});

function wrongIndex(session: PatternPartySession): number {
  const answer = session.level.answerIdx;
  const cut = session.cutIndex();
  const first = (answer + 1) % 3;
  if (first !== cut) return first;
  return (answer + 2) % 3;
}

describe("pattern-party session", () => {
  it("starts at the first unlocked level", () => {
    const session = new PatternPartySession();
    expect(session.levelIndex).toBe(1);
    expect(session.timeTotal).toBe(0);
    expect(session.timeDisplay).toBe("--");
    expect(session.phase).toBe("playing");
  });

  it("loads the legacy timer for timed levels", () => {
    const session = new PatternPartySession();
    session.start(36);
    expect(session.timeTotal).toBe(22);
    expect(session.timeDisplay).toBe("22s");

    expect(session.tick(1000)).toBe("tick");
    expect(session.tick(21_500)).toBe("timeout");
    expect(session.phase).toBe("reveal");
    expect(session.picked).toBe(-1);
    expect(session.ok).toBe(false);
  });

  it("retries the same level after a wrong pick", () => {
    const session = new PatternPartySession();
    const level = session.levelIndex;
    expect(session.pick(wrongIndex(session))).toBe("wrong");
    expect(session.phase).toBe("reveal");
    expect(session.ok).toBe(false);
    session.advance();
    expect(session.levelIndex).toBe(level);
    expect(session.phase).toBe("playing");
    expect(session.picked).toBeNull();
  });

  it("awards progress on a correct pick and moves on", () => {
    const session = new PatternPartySession();
    expect(session.pick(session.level.answerIdx)).toBe("correct");
    expect(session.score).toBe(1);
    expect(session.unlocked).toBe(2);
    expect(session.bestLevel).toBe(1);
    session.advance();
    expect(session.levelIndex).toBe(2);
  });

  it("persists progress under the v2 namespace", () => {
    const first = new PatternPartySession();
    first.pick(first.level.answerIdx);
    const raw = store.get("gamespace.v2.pattern-party");
    expect(raw).toBeDefined();
    expect(JSON.parse(raw ?? "{}")).toMatchObject({ schema: 1, unlocked: 2, bestLevel: 1, bestScore: 1 });

    const second = new PatternPartySession();
    expect(second.levelIndex).toBe(2);
    expect(second.bestScore).toBe(1);
  });

  it("cuts one wrong option with the 50/50 cheat", () => {
    const session = new PatternPartySession();
    session.toggleCheat("fifty");
    const cut = session.cutIndex();
    expect(cut).toBeGreaterThanOrEqual(0);
    expect(cut).not.toBe(session.level.answerIdx);
    expect(session.pick(cut)).toBe("ignored");
    expect(session.toggleCheat("fifty")).toBe(false);
    expect(session.cutIndex()).toBe(-1);
  });

  it("adds a point through the cheat action", () => {
    const session = new PatternPartySession();
    session.addPointCheat();
    expect(session.score).toBe(1);
    expect(session.bestScore).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    store.set(
      "gamespace.v2.pattern-party",
      JSON.stringify({ schema: 1, unlocked: 8, bestLevel: 7, bestScore: 40 }),
    );
    const session = new PatternPartySession();
    expect(session.levelIndex).toBe(8);
    expect(session.bestLevel).toBe(7);
    expect(session.bestScore).toBe(40);
    session.toggleCheat("hint");
    session.pick(session.level.answerIdx);
    expect(session.score).toBe(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.score).toBe(0);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.phase).toBe("playing");
    expect(session.cheats.hint).toBe(false);

    const stored = JSON.parse(store.get("gamespace.v2.pattern-party") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.bestScore).toBe(0);
  });
});
