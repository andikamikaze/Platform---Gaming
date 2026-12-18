// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MAX_LIVES } from "./logic";
import { PqSession } from "./session";

describe("periodic-quiz session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts a level with three lives and the legacy rounds", () => {
    const session = new PqSession();
    expect(session.levelIndex).toBe(1);
    expect(session.lives).toBe(3);
    expect(session.total).toBe(10);
    expect(session.phase).toBe("ask");
    expect(session.question?.kind).toBe("name");
  });

  it("counts a timeout as a lost life", () => {
    let time = 0;
    const session = new PqSession({}, () => time);
    session.start(1);
    time += session.timeLimitMs + 1;
    session.tick();
    expect(session.phase).toBe("reveal");
    expect(session.lives).toBe(2);
    expect(session.lastTimeout).toBe(true);
  });

  it("auto-advances after the reveal delay", () => {
    let time = 0;
    const session = new PqSession({}, () => time);
    session.start(1);
    session.runCheat("solve");
    expect(session.correct).toBe(1);
    time += 5000;
    session.tick();
    expect(session.questionIndex).toBe(1);
    expect(session.phase).toBe("ask");
  });

  it("ends the run after losing every life", () => {
    let time = 0;
    const session = new PqSession({}, () => time);
    session.start(1);
    for (let index = 0; index < 3; index += 1) {
      time += session.timeLimitMs + 1;
      session.tick();
      expect(session.phase).toBe("reveal");
      time += 5000;
      session.tick();
    }
    expect(session.phase).toBe("over");
    expect(session.cleared).toBe(false);
    expect(session.reason).toBe("lives");
  });

  it("fifty-fifty hides two wrong options and marks the run", () => {
    const session = new PqSession();
    session.start(1);
    const item = session.question;
    expect(item?.options).not.toBeNull();
    expect(session.runCheat("fifty")).toBe(true);
    expect(session.fifty?.hidden).toHaveLength(2);
    for (const index of session.fifty?.hidden ?? []) expect(item?.options?.[index]).not.toBe(item?.answer);
    expect(session.cheated).toBe(true);
    expect(session.runCheat("fifty")).toBe(false);
  });

  it("caps the extra-life cheat", () => {
    const session = new PqSession();
    session.start(1);
    for (let life = 3; life < MAX_LIVES; life += 1) expect(session.runCheat("life")).toBe(true);
    expect(session.lives).toBe(MAX_LIVES);
    expect(session.runCheat("life")).toBe(false);
  });

  it("skip leaves lives and score untouched", () => {
    const session = new PqSession();
    session.start(1);
    expect(session.runCheat("skip")).toBe(true);
    expect(session.lives).toBe(3);
    expect(session.correct).toBe(0);
    expect(session.answered).toBe(0);
    expect(session.lastSkipped).toBe(true);
  });

  it("clears a level when every question is answered", () => {
    const session = new PqSession();
    session.start(1);
    while (session.phase !== "over") {
      if (session.phase === "ask") session.runCheat("solve");
      else session.advance();
    }
    expect(session.cleared).toBe(true);
    expect(session.reason).toBe("rounds");
    expect(session.correct).toBe(session.total);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.periodic-quiz",
      JSON.stringify({ schema: 1, unlocked: 6, bestLevel: 5, bestScore: 9, lastLevel: 6 }),
    );
    const session = new PqSession();
    expect(session.levelIndex).toBe(6);
    expect(session.bestScore).toBe(9);
    session.runCheat("solve");
    expect(session.correct).toBe(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.correct).toBe(0);
    expect(session.questionIndex).toBe(0);
    expect(session.phase).toBe("ask");
    expect(session.cheated).toBe(false);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.periodic-quiz") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      lastLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.lastLevel).toBe(1);
  });
});
