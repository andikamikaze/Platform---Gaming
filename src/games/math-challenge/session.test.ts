// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { LIVES, TARGET } from "./logic";
import { MathChallengeSession, type MathLoseResult, type MathWinResult } from "./session";

function correctIndex(session: MathChallengeSession): number {
  const question = session.question;
  if (!question) return -1;
  return question.options.indexOf(question.answer);
}

function wrongIndex(session: MathChallengeSession): number {
  const question = session.question;
  if (!question) return -1;
  return question.options.findIndex((option) => option !== question.answer);
}

describe("math-challenge session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("clears a level after ten correct answers", () => {
    let now = 0;
    const wins: MathWinResult[] = [];
    const session = new MathChallengeSession({ onWin: (result) => wins.push(result) }, () => now);

    for (let i = 0; i < TARGET; i += 1) {
      expect(session.phase).toBe("ask");
      expect(session.answer(correctIndex(session))).toBe(true);
      if (i < TARGET - 1) {
        now += 2000;
        session.tick();
      }
    }

    expect(session.phase).toBe("over");
    expect(session.winner).toBe("win");
    expect(session.solved).toBe(TARGET);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.solved).toBe(TARGET);
    expect(session.score).toBeGreaterThan(0);
  });

  it("ends the level after three mistakes", () => {
    let now = 0;
    const losses: MathLoseResult[] = [];
    const session = new MathChallengeSession({ onLose: (result) => losses.push(result) }, () => now);

    for (let i = 0; i < 3; i += 1) {
      expect(session.answer(wrongIndex(session))).toBe(true);
      now += 2000;
      session.tick();
    }

    expect(session.phase).toBe("over");
    expect(session.winner).toBe("lose");
    expect(losses).toHaveLength(1);
    expect(losses[0]?.solved).toBe(0);
  });

  it("counts a timeout as a lost life", () => {
    let now = 0;
    const session = new MathChallengeSession({}, () => now);
    now = 10_001;
    session.tick();
    expect(session.lives).toBe(2);
    expect(session.picked).toBeNull();
    expect(session.phase).toBe("reveal");
  });

  it("advances early through next()", () => {
    let now = 0;
    const session = new MathChallengeSession({}, () => now);
    session.answer(wrongIndex(session));
    expect(session.phase).toBe("reveal");
    expect(session.next()).toBe(true);
    expect(session.phase).toBe("ask");
    expect(session.questionIndex).toBe(1);
  });

  it("hints once per question and marks the run assisted", () => {
    const session = new MathChallengeSession({}, () => 0);
    expect(session.answerRevealed).toBe(false);
    expect(session.hint()).toBe(true);
    expect(session.answerRevealed).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.hint()).toBe(false);
  });

  it("auto-answers through the solve cheat", () => {
    const session = new MathChallengeSession({}, () => 0);
    expect(session.solveQuestion()).toBe(true);
    expect(session.solved).toBe(1);
    expect(session.cheated).toBe(true);
    expect(session.phase).toBe("reveal");
  });

  it("refills the question clock with addTime", () => {
    let now = 0;
    const session = new MathChallengeSession({}, () => now);
    now = 9000;
    expect(session.remainingSec).toBe(1);
    expect(session.addTime()).toBe(true);
    expect(session.remainingSec).toBe(10);
  });

  it("freezes the clock while suspended", () => {
    let now = 0;
    const session = new MathChallengeSession({}, () => now);
    now = 4000;
    session.setSuspended(true);
    now = 30_000;
    expect(session.remainingSec).toBe(6);
    session.setSuspended(false);
    expect(session.remainingSec).toBe(6);
    now = 31_000;
    expect(session.remainingSec).toBe(5);
  });

  it("wipes saved progress and starts a fresh run on new game", () => {
    localStorage.setItem(
      "gamespace.v2.math-challenge",
      JSON.stringify({ schema: 1, unlocked: 9, completed: 8, bestScore: 120, bestLevel: 8 }),
    );
    const session = new MathChallengeSession({}, () => 0);
    expect(session.levelIndex).toBe(9);
    expect(session.bestScore).toBe(120);
    expect(session.answer(correctIndex(session))).toBe(true);
    expect(session.score).toBeGreaterThan(0);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.score).toBe(0);
    expect(session.solved).toBe(0);
    expect(session.lives).toBe(LIVES);
    expect(session.phase).toBe("ask");
    expect(session.cheated).toBe(false);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.math-challenge") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
