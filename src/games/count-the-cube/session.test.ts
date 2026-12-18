// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { LIVES } from "./logic";
import { CountCubeSession } from "./session";

const STORAGE_KEY = "gamespace.v2.count-the-cube";

describe("count-the-cube session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts on level 1 without emitting HUD events from the constructor", () => {
    let hud = 0;
    const session = new CountCubeSession({ onHud: () => { hud += 1; } });
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("play");
    expect(hud).toBe(0);
  });

  it("scores a correct answer and moves to the verify phase", () => {
    const session = new CountCubeSession();
    expect(session.submit(session.answer)).toBe("correct");
    expect(session.score).toBe(1);
    expect(session.lives).toBe(LIVES);
    expect(session.phase).toBe("verify");
    expect(session.last).toEqual({ value: session.answer, correct: true });
    expect(session.next()).toBe("next");
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("play");
    expect(session.last).toBeNull();
  });

  it("loses a life per wrong answer and ends the run after the last one", () => {
    const session = new CountCubeSession();
    for (let attempt = 0; attempt < LIVES; attempt += 1) {
      expect(session.submit(session.answer + 1)).toBe("wrong");
      if (attempt < LIVES - 1) expect(session.next()).toBe("next");
    }
    expect(session.lives).toBe(0);
    expect(session.next()).toBe("over");
    expect(session.phase).toBe("over");
    expect(session.result().score).toBe(0);
  });

  it("ignores invalid answers", () => {
    const session = new CountCubeSession();
    expect(session.submit(-1)).toBe("ignored");
    expect(session.submit(1000)).toBe("ignored");
    expect(session.submit(1.5)).toBe("ignored");
    expect(session.phase).toBe("play");
    expect(session.lives).toBe(LIVES);
  });

  it("rotates the view without changing the answer", () => {
    const session = new CountCubeSession();
    const before = session.answer;
    session.rotate(1);
    expect(session.viewRot).toBe(1);
    expect(session.answer).toBe(before);
    expect([...session.columnHeights].sort()).toEqual([...session.level.heights].sort());
    session.rotate(-1);
    expect(session.viewRot).toBe(0);
    expect(session.columnHeights).toEqual(session.level.heights);
  });

  it("toggles the legacy cheats", () => {
    const session = new CountCubeSession();
    expect(session.reveal).toBe(false);
    expect(session.toggleReveal()).toBe(true);
    expect(session.xray).toBe(false);
    expect(session.toggleXray()).toBe(true);
    expect(session.autofill()).toBe(session.answer);
  });

  it("restarts the run at level 1 with full lives", () => {
    const session = new CountCubeSession();
    session.submit(session.answer);
    session.next();
    session.submit(session.answer + 1);
    session.restart();
    expect(session.levelIndex).toBe(1);
    expect(session.score).toBe(0);
    expect(session.lives).toBe(LIVES);
    expect(session.phase).toBe("play");
  });

  it("wipes saved progress and starts a fresh run on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, level: 12, bestLevel: 12, bestScore: 40 }),
    );
    const session = new CountCubeSession();
    expect(session.levelIndex).toBe(12);
    session.submit(session.answer);
    expect(session.score).toBe(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.score).toBe(0);
    expect(session.lives).toBe(LIVES);
    expect(session.phase).toBe("play");
    expect(session.bestLevel).toBe(1);
    expect(session.bestScore).toBe(0);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      level?: number;
      bestScore?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
