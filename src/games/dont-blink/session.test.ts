// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { BLINK_MS, FIND_MS, LIVES } from "./logic";
import { DontBlinkSession } from "./session";

function fakeClock(start = 0): { now: () => number; advance: (ms: number) => void } {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

function finishWatch(session: DontBlinkSession, clock: { advance: (ms: number) => void }): void {
  clock.advance(session.round.watchMs);
  session.tick(); // watch -> blink
  clock.advance(BLINK_MS);
  session.tick(); // blink -> find
}

function finishReveal(session: DontBlinkSession, clock: { advance: (ms: number) => void }): void {
  clock.advance(1250);
  session.tick();
}

function wrongIndex(session: DontBlinkSession): number {
  return (session.round.target + 1) % session.round.cells.length;
}

describe("dont-blink session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts on level 1 in the watch phase", () => {
    const session = new DontBlinkSession(fakeClock().now);
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("watch");
    expect(session.lives).toBe(LIVES);
    expect(session.score).toBe(0);
    expect(session.picked).toBeNull();
    expect(session.cheats).toEqual({ reveal: false, slow: false, lives: false, auto: false });
  });

  it("runs watch -> blink -> find and hides the change until mid-blink", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    expect(session.changeVisible).toBe(false);

    clock.advance(session.round.watchMs - 1);
    session.tick();
    expect(session.phase).toBe("watch");

    clock.advance(1);
    session.tick();
    expect(session.phase).toBe("blink");
    expect(session.changeVisible).toBe(false);
    clock.advance(150);
    expect(session.changeVisible).toBe(true);

    clock.advance(BLINK_MS - 150);
    session.tick();
    expect(session.phase).toBe("find");
    expect(session.changeVisible).toBe(true);
  });

  it("advances to the next level after a correct pick", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    finishWatch(session, clock);
    expect(session.pick(session.round.target)).toBe("correct");
    expect(session.good).toBe(true);
    expect(session.score).toBe(1);
    expect(session.phase).toBe("reveal");
    finishReveal(session, clock);
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("watch");
  });

  it("loses a life on a wrong pick and retries the same level", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    finishWatch(session, clock);
    expect(session.pick(wrongIndex(session))).toBe("wrong");
    expect(session.lives).toBe(LIVES - 1);
    expect(session.phase).toBe("reveal");
    finishReveal(session, clock);
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("watch");
  });

  it("counts a timeout as a miss", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    finishWatch(session, clock);
    clock.advance(FIND_MS);
    session.tick();
    expect(session.phase).toBe("reveal");
    expect(session.picked).toBe(-1);
    expect(session.good).toBe(false);
    expect(session.lives).toBe(LIVES - 1);
  });

  it("ends the match after the last life", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    for (let life = 0; life < LIVES; life += 1) {
      finishWatch(session, clock);
      session.pick(wrongIndex(session));
      finishReveal(session, clock);
    }
    expect(session.phase).toBe("over");
    expect(session.reason).toBe("lives");
    expect(session.over).toBe(true);
  });

  it("keeps lives with the infinite-lives cheat", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    session.toggleCheat("lives");
    expect(session.cheats.lives).toBe(true);
    finishWatch(session, clock);
    session.pick(wrongIndex(session));
    expect(session.lives).toBe(LIVES);
  });

  it("freezes every deadline while paused", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    clock.advance(1000);
    session.pause(true);
    clock.advance(5000);
    session.pause(false);
    clock.advance(session.round.watchMs - 1000 - 1);
    session.tick();
    expect(session.phase).toBe("watch");
    clock.advance(1);
    session.tick();
    expect(session.phase).toBe("blink");
  });

  it("auto-spots the change when the auto cheat is on", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    session.toggleCheat("auto");
    finishWatch(session, clock);
    clock.advance(350);
    session.tick();
    expect(session.phase).toBe("reveal");
    expect(session.good).toBe(true);
  });

  it("slows the watch phase for levels started with the slow cheat", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    const normalWatch = session.round.watchMs;
    session.toggleCheat("slow");
    session.restartLevel();
    expect(session.round.watchMs).toBe(Math.round(normalWatch * 2.5));
  });

  it("offers the target as hint only while finding", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    expect(session.hintTarget()).toBeNull();
    finishWatch(session, clock);
    expect(session.hintTarget()).toBe(session.round.target);
  });

  it("ignores picks outside the find phase", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    expect(session.pick(0)).toBe("ignored");
    finishWatch(session, clock);
    expect(session.pick(-1)).toBe("ignored");
    expect(session.pick(999)).toBe("ignored");
    expect(session.pick(1.5)).toBe("ignored");
  });

  it("records cleared levels as progress and resumes there", () => {
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    finishWatch(session, clock);
    session.pick(session.round.target);
    finishReveal(session, clock);
    expect(session.bestLevel).toBe(1);
    expect(session.unlocked).toBe(2);

    for (let life = 0; life < LIVES; life += 1) {
      finishWatch(session, clock);
      session.pick(wrongIndex(session));
      finishReveal(session, clock);
    }
    expect(session.phase).toBe("over");
    session.playAgain();
    expect(session.levelIndex).toBe(2);
    expect(session.lives).toBe(LIVES);
    expect(session.score).toBe(0);
  });

  it("labels endless levels and clamps invalid level numbers", () => {
    const session = new DontBlinkSession(fakeClock().now);
    session.beginLevel(101);
    expect(session.levelLabel).toBe("E101");
    session.beginLevel(0);
    expect(session.levelIndex).toBe(1);
    expect(session.levelLabel).toBe("1");
  });

  it("wipes saved progress and starts a fresh match on new game", () => {
    localStorage.setItem(
      "gamespace.v2.dont-blink",
      JSON.stringify({ schema: 1, unlocked: 8, bestLevel: 7, bestScore: 14 }),
    );
    const clock = fakeClock();
    const session = new DontBlinkSession(clock.now);
    expect(session.levelIndex).toBe(8);
    expect(session.bestScore).toBe(14);
    finishWatch(session, clock);
    session.pick(session.round.target);
    finishReveal(session, clock);
    expect(session.levelIndex).toBe(9);
    expect(session.score).toBe(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.score).toBe(0);
    expect(session.lives).toBe(LIVES);
    expect(session.phase).toBe("watch");
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.dont-blink") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
