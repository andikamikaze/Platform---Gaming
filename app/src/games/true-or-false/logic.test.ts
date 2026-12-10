import { describe, expect, it } from "vitest";
import {
  TOTAL,
  buildEndlessDeck,
  createSeededRandom,
  difficultyPlan,
  shuffleWith,
  timeFor,
} from "./logic";
import { QUESTION_BANK } from "./levels";
import { TfSession, type TfLoseResult, type TfWinResult } from "./session";

function makeSession(): {
  session: TfSession;
  wins: TfWinResult[];
  loses: TfLoseResult[];
  advance: (ms: number) => void;
} {
  let clock = 1_000;
  const wins: TfWinResult[] = [];
  const loses: TfLoseResult[] = [];
  const session = new TfSession(
    {
      onWin: (result) => wins.push(result),
      onLose: (result) => loses.push(result),
    },
    () => clock,
  );
  return {
    session,
    wins,
    loses,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("true-or-false rules", () => {
  it("keeps the legacy time curve", () => {
    const levels = [1, 10, 11, 25, 26, 40, 41, 60, 61, 80, 81, 100, 250];
    expect(levels.map(timeFor)).toEqual([10, 10, 9, 9, 8, 8, 7, 7, 7, 7, 6, 6, 6]);
  });

  it("keeps the legacy difficulty plans", () => {
    expect(difficultyPlan(1)).toEqual([1, 1, 1, 1, 1, 1, 1, 2, 2, 2]);
    expect(difficultyPlan(100)).toEqual([2, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
    for (const level of [1, 10, 11, 25, 26, 40, 41, 60, 61, 80, 81, 100, 250]) {
      expect(difficultyPlan(level)).toHaveLength(TOTAL);
    }
  });

  it("makes the seeded random deterministic", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const firstValues = Array.from({ length: 8 }, () => first());
    const secondValues = Array.from({ length: 8 }, () => second());
    expect(firstValues).toEqual(secondValues);
    expect(firstValues.every((value) => value >= 0 && value < 1)).toBe(true);
    const other = createSeededRandom(43);
    expect(Array.from({ length: 8 }, () => other())).not.toEqual(firstValues);
  });

  it("shuffles deterministically without mutating the source", () => {
    const source = [1, 2, 3, 4, 5];
    const first = shuffleWith(source, createSeededRandom(7));
    const second = shuffleWith(source, createSeededRandom(7));
    expect(first).toEqual(second);
    expect([...first].sort((a, b) => a - b)).toEqual(source);
    expect(source).toEqual([1, 2, 3, 4, 5]);
  });

  it("builds a deterministic endless deck with five facts and five myths", () => {
    const deck = buildEndlessDeck(101, QUESTION_BANK);
    expect(deck.deck).toHaveLength(TOTAL);
    expect(new Set(deck.deck.map((question) => question.q)).size).toBe(TOTAL);
    expect(deck.deck.filter((question) => question.a)).toHaveLength(TOTAL / 2);
    for (const question of deck.deck) {
      expect(QUESTION_BANK.some((bank) => bank.q === question.q)).toBe(true);
    }
    expect(buildEndlessDeck(101, QUESTION_BANK)).toEqual(deck);
    expect(buildEndlessDeck(102, QUESTION_BANK)).not.toEqual(deck);
    expect(buildEndlessDeck(101, QUESTION_BANK).timeLimit).toBe(6);
    expect(buildEndlessDeck(120, QUESTION_BANK).timeLimit).toBe(6);
    expect(buildEndlessDeck(121, QUESTION_BANK).timeLimit).toBe(5);
    expect(buildEndlessDeck(500, QUESTION_BANK).timeLimit).toBe(5);
  });

  it("scores correct answers and spends lives on mistakes", () => {
    const { session } = makeSession();
    const first = session.question;
    expect(first).not.toBeNull();
    expect(session.answer(first?.a ?? true)).toBe(true);
    expect(session.phase).toBe("reveal");
    expect(session.correct).toBe(1);
    expect(session.lives).toBe(3);
    expect(session.answer(true)).toBe(false);
    session.next();
    expect(session.phase).toBe("ask");
    expect(session.questionIndex).toBe(1);
    const second = session.question;
    session.answer(!(second?.a ?? true));
    expect(session.correct).toBe(1);
    expect(session.lives).toBe(2);
  });

  it("loses a life on timeout", () => {
    const { session, advance } = makeSession();
    advance(session.timeLimitMs + 10);
    session.tick();
    expect(session.phase).toBe("reveal");
    expect(session.picked).toBeNull();
    expect(session.lastGood).toBe(false);
    expect(session.lives).toBe(2);
  });

  it("freezes the countdown with the freeze cheat", () => {
    const { session, advance } = makeSession();
    session.toggleCheat("freeze");
    const left = session.remainingMs;
    advance(60_000);
    session.tick();
    expect(session.phase).toBe("ask");
    expect(session.remainingMs).toBe(left);
    expect(session.lives).toBe(3);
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

  it("wins after ten answered questions", () => {
    const { session, wins } = makeSession();
    for (let index = 0; index < TOTAL; index += 1) {
      const item = session.question;
      expect(item).not.toBeNull();
      session.answer(item?.a ?? true);
      session.next();
    }
    expect(wins).toHaveLength(1);
    expect(wins[0]?.level).toBe(1);
    expect(wins[0]?.correct).toBe(TOTAL);
    expect(wins[0]?.cheated).toBe(false);
    expect(session.phase).toBe("over");
    expect(session.winner).toBe("win");
  });

  it("ends the run after three mistakes", () => {
    const { session, loses } = makeSession();
    for (let index = 0; index < 3; index += 1) {
      const item = session.question;
      session.answer(!(item?.a ?? true));
      session.next();
    }
    expect(loses).toHaveLength(1);
    expect(loses[0]?.reason).toBe("lives");
    expect(session.phase).toBe("over");
    expect(session.winner).toBe("lose");
  });

  it("keeps unlimited lives with the lives cheat", () => {
    const { session } = makeSession();
    session.toggleCheat("lives");
    const item = session.question;
    session.answer(!(item?.a ?? true));
    expect(session.lives).toBe(3);
    expect(session.cheated).toBe(true);
  });

  it("answers automatically with the auto cheat", () => {
    const { session, advance } = makeSession();
    session.toggleCheat("auto");
    advance(900);
    session.tick();
    expect(session.phase).toBe("reveal");
    expect(session.correct).toBe(1);
  });

  it("reveals the answer with a hint and flags the run", () => {
    const { session } = makeSession();
    expect(session.answerRevealed).toBe(false);
    expect(session.hint()).toBe(true);
    expect(session.answerRevealed).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.hint()).toBe(false);
  });

  it("skips a question without points", () => {
    const { session } = makeSession();
    expect(session.skip()).toBe(true);
    expect(session.questionIndex).toBe(1);
    expect(session.correct).toBe(0);
    expect(session.cheated).toBe(true);
  });

  it("restarts the level and moves to the next one", () => {
    const { session } = makeSession();
    session.answer(session.question?.a ?? true);
    session.restart();
    expect(session.phase).toBe("ask");
    expect(session.questionIndex).toBe(0);
    expect(session.correct).toBe(0);
    expect(session.lives).toBe(3);
    session.nextLevel();
    expect(session.levelIndex).toBe(2);
    expect(session.level.theme).toBe("Fakta Sehari-hari");
  });

  it("saves unlocked and best level in the v2 namespace", () => {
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
      for (let index = 0; index < TOTAL; index += 1) {
        session.answer(session.question?.a ?? true);
        session.next();
      }
      const saved = JSON.parse(storage.get("gamespace.v2.true-or-false") ?? "{}") as {
        unlocked?: number;
        bestLevel?: number;
      };
      expect(saved.unlocked).toBe(2);
      expect(saved.bestLevel).toBe(1);
      const next = new TfSession({}, () => 0);
      expect(next.levelIndex).toBe(2);
      expect(next.bestLevel).toBe(1);
    } finally {
      if (original === undefined) delete scope.localStorage;
      else Object.defineProperty(globalThis, "localStorage", { configurable: true, value: original });
    }
  });
});
