// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { FLY_SECONDS, MIN_GAP, largestGap, norm } from "./logic";
import { KnifeThrowSession, type KnifeThrowEvents, type KnifeThrowResult } from "./session";

const STORAGE_KEY = "gamespace.v2.knife-throw";

beforeEach(() => {
  localStorage.clear();
});

/** Advances the session in fixed sub-steps like the scene's frame loop. */
function step(session: KnifeThrowSession, seconds: number): void {
  let left = seconds;
  while (left > 0) {
    const dt = Math.min(0.05, left);
    session.advance(dt);
    left -= dt;
  }
}

function readySession(events: KnifeThrowEvents = {}): KnifeThrowSession {
  const session = new KnifeThrowSession(events);
  session.speed = 0;
  session.hold = false;
  return session;
}

describe("knife-throw session", () => {
  it("starts on the first level with three lives and the intro banner", () => {
    const session = new KnifeThrowSession();
    expect(session.levelIndex).toBe(1);
    expect(session.need).toBe(3);
    expect(session.lives).toBe(3);
    expect(session.score).toBe(0);
    expect(session.banner).toBe("LEVEL 1");
    expect(session.hold).toBe(true);
    expect(session.phase).toBe("playing");
  });

  it("sticks a knife at the bottom of the log and scores it", () => {
    const session = readySession();
    expect(session.throwKnife()).toBe(true);
    step(session, FLY_SECONDS + 0.05);
    expect(session.flying).toBe(false);
    expect(session.stuckCount).toBe(1);
    expect(session.score).toBe(1);
    expect(session.stuck[0]?.a).toBeCloseTo(90, 6);
    expect(session.stuck[0]?.owner).toBe(0);
  });

  it("clashes when the landing angle is too close to a stuck blade", () => {
    const session = readySession();
    session.throwKnife();
    step(session, FLY_SECONDS + 0.05);
    session.throwKnife();
    step(session, FLY_SECONDS + 0.05);
    expect(session.stuckCount).toBe(1);
    expect(session.lives).toBe(2);
  });

  it("ends the run after the last life and reports the result", () => {
    const results: KnifeThrowResult[] = [];
    const session = readySession({ onResult: (value: KnifeThrowResult) => results.push(value) });
    session.throwKnife();
    step(session, FLY_SECONDS + 0.05);
    expect(session.score).toBe(1);
    session.lives = 1;
    session.throwKnife();
    step(session, FLY_SECONDS + 0.05);
    expect(session.phase).toBe("over");
    expect(session.lives).toBe(0);
    expect(results).toHaveLength(1);
    expect(results[0]?.level).toBe(1);
    expect(results[0]?.score).toBe(1);
    expect(results[0]?.best).toBe(true);
  });

  it("holds the clear banner, then advances to the next level", () => {
    const cleared: number[] = [];
    const session = readySession({ onClear: (level: number) => cleared.push(level) });
    session.need = 1;
    session.throwKnife();
    step(session, FLY_SECONDS + 0.05);
    expect(cleared).toEqual([1]);
    expect(session.hold).toBe(true);
    expect(session.banner).toBe("LEVEL 1 CLEAR");
    step(session, 1.3);
    expect(session.levelIndex).toBe(2);
    expect(session.banner).toBe("LEVEL 2");
    step(session, 1.1);
    expect(session.hold).toBe(false);
  });

  it("opens endless mode after level 100", () => {
    const session = readySession();
    session.loadLevel(100);
    session.speed = 0;
    session.hold = false;
    session.need = 1;
    session.throwKnife();
    step(session, FLY_SECONDS + 0.05);
    expect(session.banner).toBe("LEVEL 100 CLEAR! ENDLESS UNLOCKED");
    step(session, 1.5);
    expect(session.levelIndex).toBe(101);
    expect(session.endless).toBe(true);
    expect(session.banner).toBe("ENDLESS 101");
  });

  it("lets the ghost cheat stick through a clash and infinite lives ignore the hit", () => {
    const ghost = readySession();
    ghost.toggleCheat("ghost");
    ghost.throwKnife();
    step(ghost, FLY_SECONDS + 0.05);
    ghost.throwKnife();
    step(ghost, FLY_SECONDS + 0.05);
    expect(ghost.stuckCount).toBe(2);
    expect(ghost.lives).toBe(3);

    const immortal = readySession();
    immortal.toggleCheat("lives");
    immortal.stuck.push({ a: 90, owner: -1 });
    immortal.throwKnife();
    step(immortal, FLY_SECONDS + 0.05);
    expect(immortal.lives).toBe(3);
    expect(immortal.stuckCount).toBe(0);
  });

  it("auto-aim waits for a safe moment before throwing", () => {
    const session = readySession();
    session.stuck.push({ a: 90, owner: -1 });
    session.toggleCheat("aim");
    expect(session.submit()).toBe(false);
    expect(session.pendingAuto).toBe(true);
    expect(session.flying).toBe(false);
    session.rot = 180;
    session.advance(0.016);
    expect(session.pendingAuto).toBe(false);
    expect(session.flying).toBe(true);
  });

  it("clears the board but keeps the legacy knife counter", () => {
    const session = readySession();
    session.throwKnife();
    step(session, FLY_SECONDS + 0.05);
    expect(session.stuckCount).toBe(1);
    session.clearBoard();
    expect(session.stuck).toHaveLength(0);
    expect(session.stuckCount).toBe(1);
    expect(session.cheated).toBe(true);
  });

  it("restarts the current level with a fresh score and lives", () => {
    const session = readySession();
    session.loadLevel(5);
    session.score = 7;
    session.lives = 1;
    session.restart();
    expect(session.levelIndex).toBe(5);
    expect(session.score).toBe(0);
    expect(session.lives).toBe(3);
  });

  it("clears level 100 with a perfect player, proving the repaired levels are winnable", () => {
    const session = readySession();
    session.loadLevel(100);
    session.speed = 0;
    session.hold = false;

    while (session.stuckCount < session.need) {
      const gap = largestGap(session.stuckAngles);
      expect(gap, `gap for knife ${session.stuckCount + 1}`).not.toBeNull();
      if (!gap) break;
      // Place each knife just inside the counter-clockwise edge of the widest
      // gap: that keeps the rest of the gap contiguous for the next knife.
      const target = norm(gap.center - gap.size / 2 + MIN_GAP + 0.001);
      session.rot = norm(90 - target);
      expect(session.throwKnife()).toBe(true);
      step(session, FLY_SECONDS + 0.05);
    }

    expect(session.stuckCount).toBe(15);
    expect(session.hold).toBe(true);
    expect(session.banner).toBe("LEVEL 100 CLEAR! ENDLESS UNLOCKED");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 8, bestScore: 40 }),
    );
    const session = new KnifeThrowSession();
    expect(session.levelIndex).toBe(8);
    expect(session.unlocked).toBe(8);
    session.score = 5;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.lives).toBe(3);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
