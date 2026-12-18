// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OddOneOutSession } from "./session";

function fakeClock(): { now: () => number; advance: (ms: number) => void } {
  let current = 0;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

function wrongIndex(session: OddOneOutSession): number {
  return (session.level.oddIndex + 1) % session.level.items.length;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("odd one out session", () => {
  it("starts on level 1 and counts the round timer down", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.timeLeftSec).toBe(20);
    clock.advance(5000);
    expect(session.timeLeftSec).toBe(15);
    expect(session.timeFraction).toBeCloseTo(0.75);
  });

  it("scores a correct pick and advances after the reveal delay", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    expect(session.pick(session.level.oddIndex)).toBe("correct");
    expect(session.score).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.phase).toBe("reveal");
    expect(session.tick()).toBeNull();
    clock.advance(900);
    expect(session.tick()).toBe("advance");
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("playing");
  });

  it("hands a miss to the result dialog and retries the same level", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    expect(session.pick(wrongIndex(session))).toBe("wrong");
    expect(session.phase).toBe("reveal");
    clock.advance(1500);
    expect(session.tick()).toBe("result");
    expect(session.tick()).toBeNull();
    session.retry();
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("playing");
  });

  it("times out into a miss", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    clock.advance(20_001);
    expect(session.tick()).toBe("timeout");
    expect(session.reveal?.picked).toBe(-1);
    expect(session.reveal?.correct).toBe(false);
  });

  it("ignores picks while paused or after the deadline", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    session.pause(true);
    expect(session.pick(session.level.oddIndex)).toBe("ignored");
    session.pause(false);
    clock.advance(21_000);
    expect(session.pick(session.level.oddIndex)).toBe("ignored");
  });

  it("freezes and resumes the timer", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    session.freezeCheat();
    clock.advance(30_000);
    expect(session.frozen).toBe(true);
    expect(session.timeLeftSec).toBe(20);
    session.freezeCheat();
    expect(session.frozen).toBe(false);
    clock.advance(2000);
    expect(session.timeLeftSec).toBe(18);
  });

  it("adds ten seconds and caps the extension", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    clock.advance(5000);
    session.addTimeCheat();
    expect(session.timeLeftSec).toBe(25);
    session.freezeCheat();
    session.addTimeCheat();
    expect(session.frozen).toBe(true);
    expect(session.timeLeftSec).toBe(35);
  });

  it("holds the clock while paused", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    clock.advance(5000);
    session.pause(true);
    clock.advance(30_000);
    session.pause(false);
    expect(session.timeLeftSec).toBe(15);
    clock.advance(5000);
    expect(session.timeLeftSec).toBe(10);
  });

  it("auto-answers as an assisted clear", () => {
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    expect(session.autoCheat()).toBe("correct");
    expect(session.cheated).toBe(true);
    expect(session.score).toBe(1);
  });

  it("resumes from saved progress", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size;
      },
    });

    const clock = fakeClock();
    const first = new OddOneOutSession({ now: clock.now });
    first.pick(first.level.oddIndex);
    clock.advance(900);
    first.tick();

    const second = new OddOneOutSession({ now: clock.now });
    expect(second.levelIndex).toBe(2);
    expect(second.bestLevel).toBe(1);
    expect(store.has("gamespace.v2.odd-one-out")).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.odd-one-out",
      JSON.stringify({ schema: 1, highestCleared: 12, endlessBest: 130 }),
    );
    const clock = fakeClock();
    const session = new OddOneOutSession({ now: clock.now });
    expect(session.levelIndex).toBe(13);
    expect(session.bestLevel).toBe(12);
    expect(session.pick(session.level.oddIndex)).toBe("correct");
    expect(session.score).toBe(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("playing");
    expect(session.reveal).toBeNull();

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.odd-one-out") ?? "{}") as {
      highestCleared?: number;
    };
    expect(stored.highestCleared).toBe(0);
  });
});
