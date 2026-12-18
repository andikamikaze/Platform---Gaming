// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { GqSession, type GqResult } from "./session";

function makeSession(): {
  session: GqSession;
  results: GqResult[];
  advance: (ms: number) => void;
} {
  let clock = 1_000;
  const results: GqResult[] = [];
  const session = new GqSession({ onFinish: (result) => results.push(result) }, () => clock);
  return {
    session,
    results,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

function answerWrong(session: GqSession): void {
  const item = session.question;
  if (!item) return;
  const wrong = item.options.findIndex((option) => option !== item.answer);
  session.answer(wrong >= 0 ? wrong : 0);
}

describe("geography-quiz session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("scores a correct answer and reveals the explanation", () => {
    const { session } = makeSession();
    const item = session.question;
    expect(item).not.toBeNull();
    const index = item?.options.indexOf(item.answer ?? "") ?? -1;
    expect(index).toBeGreaterThanOrEqual(0);
    expect(session.answer(index)).toBe(true);
    expect(session.phase).toBe("reveal");
    expect(session.correct).toBe(1);
    expect(session.lastGood).toBe(true);
    expect(session.picked).toBe(index);
    expect(session.answer(index)).toBe(false);
  });

  it("counts a timeout as a wrong answer", () => {
    const { session, advance } = makeSession();
    advance(session.timeLimitMs + 10);
    session.tick();
    expect(session.phase).toBe("reveal");
    expect(session.picked).toBeNull();
    expect(session.lastGood).toBe(false);
    expect(session.correct).toBe(0);
  });

  it("does not run the clock while suspended for a dialog", () => {
    const { session, advance } = makeSession();
    const before = session.remainingMs;
    session.setSuspended(true);
    advance(5_000);
    expect(session.remainingMs).toBe(before);
    session.tick();
    expect(session.phase).toBe("ask");
    session.setSuspended(false);
    expect(session.remainingMs).toBe(before);
  });

  it("advances after the reveal delay", () => {
    const { session, advance } = makeSession();
    session.answer(0);
    advance(951);
    session.tick();
    expect(session.questionIndex).toBe(1);
    expect(session.phase).toBe("ask");
    expect(session.picked).toBeNull();
  });

  it("finishes a fully correct level with a pass", () => {
    const { session, results } = makeSession();
    while (session.phase !== "over") {
      const item = session.question;
      expect(item).not.toBeNull();
      session.answer(item?.options.indexOf(item.answer ?? "") ?? 0);
      session.next();
    }
    expect(results).toHaveLength(1);
    expect(results[0]?.passed).toBe(true);
    expect(results[0]?.correct).toBe(session.total);
    expect(results[0]?.level).toBe(1);
    expect(results[0]?.endless).toBe(false);
  });

  it("finishes below the pass mark with a fail", () => {
    const { session, results } = makeSession();
    while (session.phase !== "over") {
      answerWrong(session);
      session.next();
    }
    expect(results).toHaveLength(1);
    expect(results[0]?.passed).toBe(false);
    expect(results[0]?.correct).toBeLessThan(results[0]?.pass ?? 0);
  });

  it("reveals the answer with a hint and flags the run", () => {
    const { session } = makeSession();
    expect(session.hintVisible).toBe(false);
    expect(session.hint()).toBe(true);
    expect(session.hintVisible).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.hint()).toBe(false);
  });

  it("resets the countdown with the time cheat", () => {
    const { session, advance } = makeSession();
    advance(4_000);
    expect(session.remainingSec).toBeLessThan(session.level.timeLimit);
    expect(session.runCheat("time")).toBe(true);
    expect(session.remainingSec).toBe(session.level.timeLimit);
  });

  it("adds a correct answer with the correct cheat", () => {
    const { session } = makeSession();
    expect(session.runCheat("correct")).toBe(true);
    expect(session.correct).toBe(1);
    expect(session.cheated).toBe(true);
  });

  it("skips a question without points", () => {
    const { session } = makeSession();
    expect(session.runCheat("skip")).toBe(true);
    expect(session.phase).toBe("reveal");
    expect(session.correct).toBe(0);
  });

  it("instantly passes with the pass cheat", () => {
    const { session, results } = makeSession();
    expect(session.runCheat("pass")).toBe(true);
    expect(session.phase).toBe("over");
    expect(session.passed).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]?.passed).toBe(true);
  });

  it("restarts the level and moves to the next one", () => {
    const { session } = makeSession();
    session.answer(0);
    session.restart();
    expect(session.phase).toBe("ask");
    expect(session.questionIndex).toBe(0);
    expect(session.correct).toBe(0);
    session.nextLevel();
    expect(session.levelIndex).toBe(2);
  });

  it("saves progress in the v2 namespace", () => {
    const storage = new Map<string, string>();
    const scope = globalThis as unknown as Record<string, unknown>;
    const original = scope.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
        clear: () => storage.clear(),
        key: () => null,
        length: 0,
      },
    });
    try {
      const { session } = makeSession();
      while (session.phase !== "over") {
        const item = session.question;
        session.answer(item?.options.indexOf(item.answer ?? "") ?? 0);
        session.next();
      }
      const saved = JSON.parse(storage.get("gamespace.v2.geography-quiz") ?? "{}") as {
        unlocked?: number;
        bestLevel?: number;
        lastLevel?: number;
      };
      expect(saved.unlocked).toBe(2);
      expect(saved.bestLevel).toBe(1);
      expect(saved.lastLevel).toBe(1);
      expect(storage.has("geographyQuizCampaignV1")).toBe(false);
      const next = new GqSession({}, () => 0);
      expect(next.bestLevel).toBe(1);
      expect(next.unlocked).toBe(2);
    } finally {
      if (original === undefined) delete scope.localStorage;
      else Object.defineProperty(globalThis, "localStorage", { configurable: true, value: original });
    }
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.geography-quiz",
      JSON.stringify({ schema: 1, unlocked: 10, bestLevel: 9, lastLevel: 10 }),
    );
    const { session } = makeSession();
    expect(session.levelIndex).toBe(10);
    expect(session.hint()).toBe(true);
    expect(session.cheated).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.unlocked).toBe(1);
    expect(session.correct).toBe(0);
    expect(session.questionIndex).toBe(0);
    expect(session.phase).toBe("ask");
    expect(session.hintVisible).toBe(false);
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.geography-quiz") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      lastLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.lastLevel).toBe(1);
  });
});
