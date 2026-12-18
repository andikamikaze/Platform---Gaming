import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIVES, QUESTIONS } from "./logic";
import { NumberLearningSession } from "./session";

function makeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: (key: string, value: string) => {
      values.set(key, String(value));
    },
  };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", makeStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Answers the current question correctly, then lets the reveal delay pass. */
function answerCurrent(session: NumberLearningSession): void {
  const question = session.question;
  if (question.type === "write") {
    for (const digit of String(question.n ?? 0)) session.typeDigit(digit);
    session.submitWrite();
  } else {
    session.answer(question.answerIndex ?? 0);
  }
  session.tick(5000);
}

function answerWrong(session: NumberLearningSession): void {
  const question = session.question;
  const options = question.options?.length ?? 2;
  const wrong = ((question.answerIndex ?? 0) + 1) % options;
  session.answer(wrong);
}

describe("number-learning session", () => {
  it("starts at level 1 with twelve questions and three lives", () => {
    const session = new NumberLearningSession();
    expect(session.levelIndex).toBe(1);
    expect(session.questions).toHaveLength(QUESTIONS);
    expect(session.lives).toBe(LIVES);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("playing");
  });

  it("scores a correct answer and advances after the reveal", () => {
    const session = new NumberLearningSession();
    const question = session.question;
    session.answer(question.answerIndex ?? 0);
    expect(session.score).toBe(1);
    expect(session.answered?.correct).toBe(true);
    expect(session.qi).toBe(0);
    expect(session.tick(200)).toBe(false);
    expect(session.tick(1000)).toBe(true);
    expect(session.qi).toBe(1);
    expect(session.answered).toBeNull();
  });

  it("costs a life for a wrong answer", () => {
    const session = new NumberLearningSession();
    answerWrong(session);
    expect(session.lives).toBe(LIVES - 1);
    expect(session.answered?.correct).toBe(false);
  });

  it("protects lives with the lives cheat", () => {
    const session = new NumberLearningSession();
    expect(session.toggleCheat("lives")).toBe(true);
    answerWrong(session);
    expect(session.lives).toBe(LIVES);
    expect(session.answered?.protected).toBe(true);
    expect(session.cheated).toBe(true);
  });

  it("clears a level at twelve answers and unlocks the next one", () => {
    const session = new NumberLearningSession();
    for (let step = 0; step < QUESTIONS; step += 1) answerCurrent(session);
    expect(session.phase).toBe("over");
    expect(session.winner).toBe("win");
    expect(session.score).toBe(QUESTIONS);
    expect(session.best).toBe(1);
    expect(session.unlocked).toBe(2);
    expect(globalThis.localStorage.getItem("gamespace.v2.number-learning")).toContain('"unlocked":2');

    const next = new NumberLearningSession();
    expect(next.levelIndex).toBe(2);
  });

  it("ends the run when the hearts are gone", () => {
    const session = new NumberLearningSession();
    for (let step = 0; step < LIVES; step += 1) {
      answerWrong(session);
      session.tick(5000);
    }
    expect(session.lives).toBe(0);
    expect(session.phase).toBe("over");
    expect(session.winner).toBe("lose");
    expect(session.reason).toContain("Nyawa habis");
  });

  it("keeps the legacy lives-first rule even with a passing score", () => {
    const session = new NumberLearningSession();
    for (let step = 0; step < 8; step += 1) answerCurrent(session);
    expect(session.score).toBe(8);
    for (let step = 0; step < LIVES; step += 1) {
      answerWrong(session);
      session.tick(5000);
    }
    expect(session.phase).toBe("over");
    expect(session.winner).toBe("lose");
  });

  it("types and submits write answers through the buffer", () => {
    const session = new NumberLearningSession();
    session.questions[0] = { type: "write", n: 12, mode: "word", prompt: "Tulis", hint: "Dua belas." };
    expect(session.typeDigit("1")).toBe(true);
    expect(session.typeDigit("2")).toBe(true);
    expect(session.typeDigit("3")).toBe(false);
    expect(session.backspace()).toBe(true);
    expect(session.typeDigit("2")).toBe(true);
    const outcome = session.submitWrite();
    expect(outcome.accepted).toBe(true);
    expect(outcome.correct).toBe(true);
  });

  it("skips as a cheat without costing a life", () => {
    const session = new NumberLearningSession();
    expect(session.skip()).toBe(true);
    expect(session.answered?.skipped).toBe(true);
    expect(session.lives).toBe(LIVES);
    expect(session.cheated).toBe(true);
    session.tick(1000);
    expect(session.qi).toBe(1);
  });

  it("auto-solves but never records a cheated run", () => {
    const session = new NumberLearningSession();
    for (let step = 0; step < QUESTIONS; step += 1) {
      expect(session.cheatSolve()).toBe(true);
      session.tick(5000);
    }
    expect(session.phase).toBe("over");
    expect(session.winner).toBe("win");
    expect(session.best).toBe(0);
    expect(session.unlocked).toBe(1);
  });

  it("restarts and advances while keeping the level counter", () => {
    const session = new NumberLearningSession();
    answerCurrent(session);
    session.restart();
    expect(session.qi).toBe(0);
    expect(session.score).toBe(0);
    expect(session.levelIndex).toBe(1);
    session.next();
    expect(session.levelIndex).toBe(2);
  });

  it("remembers that the help screen was seen", () => {
    const session = new NumberLearningSession();
    expect(session.seenHelp).toBe(false);
    session.markHelpSeen();
    expect(new NumberLearningSession().seenHelp).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    globalThis.localStorage.setItem(
      "gamespace.v2.number-learning",
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, bestScoreByLevel: { "6": 9 }, seenHelp: true }),
    );
    const session = new NumberLearningSession();
    expect(session.levelIndex).toBe(7);
    answerCurrent(session);
    expect(session.score).toBe(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.score).toBe(0);
    expect(session.qi).toBe(0);
    expect(session.lives).toBe(LIVES);
    expect(session.phase).toBe("playing");

    const stored = JSON.parse(globalThis.localStorage.getItem("gamespace.v2.number-learning") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });
});
