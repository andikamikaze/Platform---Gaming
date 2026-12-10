import { beforeEach, describe, expect, it } from "vitest";
import {
  COLORS,
  SHAPES,
  SHAPE_NAMES,
  botDelay,
  colorOf,
  generateRound,
  isLevelSolvable,
  levelProblems,
  mulberry32,
  objectLabel,
  playerRoundMs,
  roundSeed,
  simulateDuel,
  validateRound,
} from "./logic";
import { generateEndlessLevel, levelConfig } from "./levels";
import { ReflexRaceSession, levelLabel } from "./session";

beforeEach(() => {
  try {
    globalThis.localStorage?.clear();
  } catch {
    /* no storage in this environment */
  }
});

describe("reflex round generation", () => {
  it("is deterministic for the same seed", () => {
    const def = levelConfig(1);
    expect(generateRound(def, 123456)).toEqual(generateRound(def, 123456));
    expect(generateRound(def, 123456, true)).toEqual(generateRound(def, 123456, true));
  });

  it("keeps the exactly-one-answer invariant on every legacy level", () => {
    for (let index = 1; index <= 100; index += 1) {
      const def = levelConfig(index);
      for (let roundNo = 1; roundNo <= 12; roundNo += 1) {
        for (const force of [undefined, true, false] as const) {
          const round = generateRound(def, roundSeed(def.id, roundNo), force);
          expect(validateRound(round, def), `level ${index} round ${roundNo}`).toBeNull();
        }
      }
    }
  });

  it("places exactly one full match or one full mismatch", () => {
    const def = levelConfig(30);
    for (const isMatch of [true, false]) {
      const round = generateRound(def, 99, isMatch);
      const both = round.objects.filter(
        (entry) => entry.shape === round.card.shape && entry.color === round.card.color,
      ).length;
      const neither = round.objects.filter(
        (entry) => entry.shape !== round.card.shape && entry.color !== round.card.color,
      ).length;
      expect(round.isMatch).toBe(isMatch);
      expect(both).toBe(isMatch ? 1 : 0);
      expect(neither).toBe(isMatch ? 0 : 1);
      expect(round.objects[round.answerIndex]).toBeDefined();
    }
  });

  it("rejects broken rounds", () => {
    const def = levelConfig(1);
    expect(validateRound(null, def)).toBe("missing round");
    const round = generateRound(def, 42, true);
    expect(validateRound(round, def)).toBeNull();
    expect(validateRound({ ...round, answerIndex: -1 }, def)).toBe("match answer");
    expect(validateRound({ ...round, objects: round.objects.slice(1) }, def)).toBe("board size");
  });

  it("labels shapes and colors from the shared tables", () => {
    expect(SHAPES).toHaveLength(5);
    expect(SHAPE_NAMES).toHaveLength(5);
    expect(COLORS).toHaveLength(5);
    expect(objectLabel({ shape: 0, color: 0 })).toBe("Blue circle");
    expect(colorOf(99).id).toBe("red");
    expect(colorOf(-1).id).toBe("blue");
  });
});

describe("reflex bot", () => {
  it("keeps jittered delays inside the level envelope", () => {
    const def = levelConfig(50);
    const rng = mulberry32(3);
    for (let i = 0; i < 40; i += 1) {
      const delay = botDelay(def, rng);
      expect(delay).toBeGreaterThanOrEqual(def.bot.reactionMs * (1 - def.bot.jitter));
      expect(delay).toBeLessThanOrEqual(def.bot.reactionMs * (1 + def.bot.jitter));
    }
  });

  it("simulates duels deterministically", () => {
    const def = levelConfig(60);
    expect(simulateDuel(def, 7)).toBe(simulateDuel(def, 7));
    expect(["player", "bot", "draw"]).toContain(simulateDuel(def, 7));
  });

  it("models a perfect-ish player deterministically", () => {
    const def = levelConfig(20);
    expect(playerRoundMs(def, mulberry32(5))).toBe(playerRoundMs(def, mulberry32(5)));
  });

  it("lets the reference player win level 1", () => {
    expect(simulateDuel(levelConfig(1), 1)).toBe("player");
  });
});

describe("reflex level validation", () => {
  it("rejects malformed level data", () => {
    const good = levelConfig(1);
    expect(levelProblems(good)).toEqual([]);
    expect(isLevelSolvable(good)).toBe(true);
    const bad = {
      ...good,
      name: "",
      boardSize: 0,
      timeLimitSec: 0,
      attrSet: { shapes: 9, colors: 9 },
      bot: { reactionMs: 0, missRate: 2, jitter: 2 },
    };
    expect(levelProblems(bad).length).toBeGreaterThan(4);
    expect(isLevelSolvable(bad)).toBe(false);
  });

  it("generates endless levels with the legacy fairness caps", () => {
    for (const index of [101, 200, 1000]) {
      const def = generateEndlessLevel(index);
      expect(def).toEqual(generateEndlessLevel(index));
      expect(def.id).toBe(index);
      expect(def.endless).toBe(true);
      expect(def.bot.reactionMs).toBeGreaterThanOrEqual(495);
      expect(def.bot.reactionMs).toBeLessThanOrEqual(520);
      expect(def.targetPoints).toBeGreaterThanOrEqual(6);
      expect(def.targetPoints).toBeLessThanOrEqual(8);
      expect(def.timeLimitSec).toBeGreaterThanOrEqual(6);
      expect(levelProblems(def)).toEqual([]);
    }
  });
});

describe("reflex session", () => {
  it("starts on the unlocked level with a valid round", () => {
    const session = new ReflexRaceSession();
    expect(session.levelIndex).toBe(1);
    expect(session.roundNo).toBe(1);
    expect(session.roundActive).toBe(true);
    expect(session.objects).toHaveLength(session.level.boardSize);
    const card = session.card;
    expect(card).not.toBeNull();
    if (!card) return;
    expect(
      validateRound(
        { card, objects: session.objects, answerIndex: session.answerIndex, isMatch: session.isMatch },
        session.level,
      ),
    ).toBeNull();
  });

  it("scores the answer and starts the next round after the gap", () => {
    const session = new ReflexRaceSession();
    const roundNo = session.roundNo;
    expect(session.tap(session.answerIndex)).toBe("good");
    expect(session.scores[0]).toBe(1);
    expect(session.roundActive).toBe(false);
    for (let i = 0; i < 4; i += 1) session.advance(250);
    expect(session.roundNo).toBe(roundNo + 1);
    expect(session.roundActive).toBe(true);
  });

  it("penalizes a wrong tap and locks the player out", () => {
    const session = new ReflexRaceSession();
    const wrong = session.objects.findIndex((_entry, index) => index !== session.answerIndex);
    expect(session.tap(wrong)).toBe("bad");
    expect(session.scores[0]).toBe(0);
    expect(session.lockout[0]).toBe(session.level.mods.lockoutMs);
    expect(session.tap(session.answerIndex)).toBe("locked");
    for (let i = 0; i < 7; i += 1) session.advance(250);
    expect(session.lockout[0]).toBe(0);
  });

  it("clamps huge frame deltas like the legacy tick", () => {
    const session = new ReflexRaceSession();
    session.advance(1000);
    expect(session.elapsed).toBeLessThanOrEqual(250);
  });

  it("times a round out when nobody taps", () => {
    const session = new ReflexRaceSession();
    session.cheats.freezeBot = true;
    for (let i = 0; i < 60 && session.roundActive; i += 1) session.advance(250);
    expect(session.roundActive).toBe(false);
    expect(session.lastResult).toEqual({ seat: -1, reason: "timeout" });
  });

  it("lets the bot score when the player stays idle", () => {
    const session = new ReflexRaceSession();
    session.goTo(50);
    for (let i = 0; i < 400 && session.phase === "playing"; i += 1) session.advance(100);
    expect(session.scores[1]).toBeGreaterThan(0);
  });

  it("ends the match at the target score and unlocks the next level", () => {
    const session = new ReflexRaceSession();
    session.scores = [session.target - 1, 0];
    expect(session.tap(session.answerIndex)).toBe("good");
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(0);
    expect(session.unlocked).toBe(2);
  });

  it("does not save progress for a cheated win", () => {
    const session = new ReflexRaceSession();
    session.toggleCheat("slowBot");
    expect(session.cheated).toBe(true);
    session.scores = [session.target - 1, 0];
    session.tap(session.answerIndex);
    expect(session.phase).toBe("over");
    expect(session.unlocked).toBe(1);
  });

  it("labels campaign and endless levels", () => {
    expect(levelLabel(1)).toBe("1");
    expect(levelLabel(100)).toBe("100");
    expect(levelLabel(101)).toBe("101+");
  });
});
