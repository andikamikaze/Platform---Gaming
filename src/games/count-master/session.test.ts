// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CountMasterSession } from "./session";

const KEY = "gamespace.v2.count-master";

function finish(
  session: CountMasterSession,
  options: { won: boolean; crowd: number; cheated?: boolean },
): void {
  const run = session.run;
  run.runner.n = options.crowd;
  run.runner.finished = options.won;
  run.cheated = options.cheated ?? false;
  run.phase = "done";
  run.winner = options.won;
  session.tick(0);
}

describe("count-master session", () => {
  beforeEach(() => localStorage.clear());

  it("starts on level 1 with fresh progress", () => {
    const session = new CountMasterSession();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
  });

  it("saves wins under the v2 namespace and unlocks the next level", () => {
    const session = new CountMasterSession();
    finish(session, { won: true, crowd: 42 });
    expect(session.result?.won).toBe(true);
    expect(session.result?.best).toBe(true);
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      schema?: number;
      unlocked?: number;
      bestScore?: number;
    };
    expect(raw.schema).toBe(1);
    expect(raw.unlocked).toBe(2);
    expect(raw.bestScore).toBe(42);
  });

  it("records defeats without unlocking", () => {
    const session = new CountMasterSession();
    finish(session, { won: false, crowd: 0 });
    expect(session.result?.won).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("does not save assisted wins", () => {
    const session = new CountMasterSession();
    finish(session, { won: true, crowd: 200, cheated: true });
    expect(session.result?.cheated).toBe(true);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("loads unlocked progress from the v2 key", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 4, bestScore: 99 }),
    );
    const session = new CountMasterSession();
    expect(session.levelIndex).toBe(5);
    expect(session.bestScore).toBe(99);
  });

  it("wipes saved progress and starts over at level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 4, bestScore: 99 }),
    );
    const session = new CountMasterSession();
    expect(session.levelIndex).toBe(5);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.phase).not.toBe("done");

    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(raw.unlocked).toBe(1);
    expect(raw.bestScore).toBe(0);
  });
});
