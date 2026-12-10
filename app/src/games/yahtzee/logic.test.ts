import { describe, expect, it } from "vitest";
import {
  LOWER,
  MAX_ROLLS,
  YahtzeeEngine,
  bestCategory,
  grand,
  jokerActive,
  keepMask,
  legalCats,
  makeRng,
  mulberry32,
  scoreCategory,
  scoreFor,
  upperBonus,
  upperSum,
  yahtzeeBonusFor,
  type Rng,
  type YahtzeeLevel,
  type YahtzeeOutcome,
  type YahtzeeTimer,
} from "./logic";

const TEST_LEVEL: YahtzeeLevel = {
  id: 1,
  startBonus: 0,
  target: 180,
  rounds: 13,
  seed: 1234,
  bot: { skill: 1, blunder: 0, name: "Tester" },
};

class ManualScheduler {
  private readonly queue: Array<{ fn: () => void; cancelled: boolean }> = [];

  later = (_ms: number, fn: () => void): YahtzeeTimer => {
    const entry = { fn, cancelled: false };
    this.queue.push(entry);
    return {
      cancel: () => {
        entry.cancelled = true;
      },
    };
  };

  runNext(): void {
    const entry = this.queue.shift();
    if (!entry || entry.cancelled) return;
    entry.fn();
  }

  flush(): void {
    while (this.queue.some((entry) => !entry.cancelled)) this.runNext();
  }
}

function scriptedRng(values: number[]): Rng {
  let index = 0;
  const next = (): number => {
    const value = values[index] ?? 0.5;
    index += 1;
    return value;
  };
  return { next, int: (max) => Math.floor(next() * max) };
}

describe("yahtzee scoring", () => {
  it("scores every upper box as face value times the count", () => {
    expect(scoreCategory("ones", [1, 1, 2, 3, 4])).toBe(2);
    expect(scoreCategory("twos", [2, 2, 2, 5, 6])).toBe(6);
    expect(scoreCategory("sixes", [6, 6, 6, 2, 1])).toBe(18);
    expect(scoreCategory("fives", [1, 2, 3, 4, 6])).toBe(0);
  });

  it("scores the lower combinations with the legacy rules", () => {
    expect(scoreCategory("threeKind", [4, 4, 4, 2, 6])).toBe(20);
    expect(scoreCategory("threeKind", [4, 4, 2, 2, 6])).toBe(0);
    expect(scoreCategory("fourKind", [3, 3, 3, 3, 1])).toBe(13);
    expect(scoreCategory("fourKind", [3, 3, 3, 2, 1])).toBe(0);
    expect(scoreCategory("fullHouse", [2, 2, 2, 5, 5])).toBe(25);
    expect(scoreCategory("fullHouse", [2, 2, 2, 2, 5])).toBe(0);
    expect(scoreCategory("smallStraight", [1, 2, 3, 4, 6])).toBe(30);
    expect(scoreCategory("smallStraight", [2, 3, 4, 5, 5])).toBe(30);
    expect(scoreCategory("smallStraight", [1, 2, 3, 5, 6])).toBe(0);
    expect(scoreCategory("largeStraight", [1, 2, 3, 4, 5])).toBe(40);
    expect(scoreCategory("largeStraight", [2, 3, 4, 5, 6])).toBe(40);
    expect(scoreCategory("largeStraight", [1, 2, 3, 4, 6])).toBe(0);
    expect(scoreCategory("yahtzee", [5, 5, 5, 5, 5])).toBe(50);
    expect(scoreCategory("yahtzee", [5, 5, 5, 5, 4])).toBe(0);
    expect(scoreCategory("chance", [1, 2, 3, 4, 5])).toBe(15);
  });

  it("adds the upper bonus at 63 and the yahtzee bonus at 100", () => {
    expect(upperSum({ ones: 3, sixes: 12 })).toBe(15);
    expect(upperBonus(62)).toBe(0);
    expect(upperBonus(63)).toBe(35);
    expect(grand({ ones: 63 }, 0)).toBe(98);
    expect(grand({}, 15)).toBe(15);
    expect(yahtzeeBonusFor({ yahtzee: 50 }, [2, 2, 2, 2, 2])).toBe(100);
    expect(yahtzeeBonusFor({ yahtzee: 0 }, [2, 2, 2, 2, 2])).toBe(0);
    expect(yahtzeeBonusFor({}, [2, 2, 2, 2, 2])).toBe(0);
  });

  it("enforces the Joker rules", () => {
    const joker = { yahtzee: 50 };
    expect(jokerActive(joker, [4, 4, 4, 4, 4])).toBe(true);
    expect(jokerActive(joker, [4, 4, 4, 4, 3])).toBe(false);
    expect(jokerActive({}, [4, 4, 4, 4, 4])).toBe(false);

    // Matching upper box first.
    expect(legalCats(joker, [4, 4, 4, 4, 4])).toEqual(["fours"]);
    // Then any open lower box.
    const withFours = { yahtzee: 50, fours: 12 };
    const lower = legalCats(withFours, [4, 4, 4, 4, 4]);
    expect(lower).not.toContain("fives");
    expect(lower.every((id) => LOWER.includes(id))).toBe(true);
    // Full house and straights still pay in full under the Joker.
    expect(scoreFor("fullHouse", [4, 4, 4, 4, 4], withFours)).toBe(25);
    expect(scoreFor("smallStraight", [4, 4, 4, 4, 4], withFours)).toBe(30);
    expect(scoreFor("largeStraight", [4, 4, 4, 4, 4], withFours)).toBe(40);
    // Otherwise a normal score.
    expect(scoreFor("chance", [4, 4, 4, 4, 4], withFours)).toBe(20);
  });

  it("keeps the most useful dice for the chased box", () => {
    expect(keepMask([1, 1, 2, 3, 4], "ones")).toEqual([true, true, false, false, false]);
    expect(keepMask([1, 2, 3, 4, 6], "smallStraight")).toEqual([true, true, true, true, false]);
    expect(keepMask([2, 2, 2, 5, 5], "fullHouse")).toEqual([true, true, true, true, true]);
    expect(keepMask([2, 2, 3, 3, 6], "fullHouse")).toEqual([true, true, true, true, false]);
    expect(keepMask([6, 6, 1, 3, 4], "chance")).toEqual([true, true, false, false, true]);
  });

  it("picks the best legal category", () => {
    const best = bestCategory([2, 2, 2, 5, 5], ["fullHouse", "chance", "twos"], {});
    expect(best).toEqual({ cat: "fullHouse", pts: 25 });
  });
});

describe("yahtzee rng", () => {
  it("matches the legacy mulberry32 stream", () => {
    const legacy = mulberry32(42);
    const rng = makeRng(42);
    expect([rng.next(), rng.next(), rng.next()]).toEqual([legacy(), legacy(), legacy()]);
    const legacy9 = mulberry32(9);
    expect(makeRng(9).int(6)).toBe(Math.floor(legacy9() * 6));
  });
});

function createEngine(scheduler: ManualScheduler, outcomes: YahtzeeOutcome[]): YahtzeeEngine {
  return new YahtzeeEngine({
    later: scheduler.later,
    onLevelEnd: (outcome) => outcomes.push(outcome),
  });
}

describe("yahtzee engine", () => {
  it("rolls, holds and banks a box", () => {
    const scheduler = new ManualScheduler();
    const engine = createEngine(scheduler, []);
    // Coin toss: 0 -> seat 0 starts. Then five dice all show 1.
    engine.load(TEST_LEVEL, scriptedRng([0, 0, 0, 0, 0, 0]));
    engine.begin();
    expect(engine.state?.turn).toBe(0);

    engine.action({ type: "roll" }, 0);
    expect(engine.state?.dice).toEqual([1, 1, 1, 1, 1]);
    expect(engine.state?.rolls).toBe(1);
    expect(engine.state?.lastRoll?.idx).toEqual([0, 1, 2, 3, 4]);

    engine.action({ type: "hold", i: 0 }, 0);
    expect(engine.state?.held[0]).toBe(true);

    engine.action({ type: "score", cat: "ones" }, 0);
    expect(engine.state?.scores[0].ones).toBe(5);
    // Turn passes to the bot and a timer is queued.
    expect(engine.state?.turn).toBe(1);
  });

  it("rejects illegal boxes and actions from the wrong seat", () => {
    const scheduler = new ManualScheduler();
    const engine = createEngine(scheduler, []);
    engine.load(TEST_LEVEL, scriptedRng([0, 0, 0, 0, 0, 0]));
    engine.begin();

    engine.action({ type: "score", cat: "ones" }, 0); // no roll yet
    expect(engine.state?.scores[0].ones).toBeUndefined();

    engine.action({ type: "roll" }, 1); // not the bot's turn
    expect(engine.state?.rolls).toBe(0);

    engine.action({ type: "roll" }, 0);
    engine.action({ type: "score", cat: "largeStraight" }, 0); // scores 0 but is legal
    expect(engine.state?.scores[0].largeStraight).toBe(0);
  });

  it("applies cheats: loaded dice, dice editor and instant yahtzee", () => {
    const scheduler = new ManualScheduler();
    const engine = createEngine(scheduler, []);
    engine.load(TEST_LEVEL, scriptedRng([0, 0, 0, 0, 0, 0]));
    engine.begin();
    engine.setCheat("loaded", 6);
    engine.action({ type: "roll" }, 0);
    expect(engine.state?.dice).toEqual([6, 6, 6, 6, 6]);
    expect(engine.cheated).toBe(true);

    engine.instantYahtzee();
    expect(engine.state?.dice).toEqual([6, 6, 6, 6, 6]);
    engine.editDie(0, -1);
    expect(engine.state?.dice[0]).toBe(5);
    expect(engine.state?.rolls).toBeGreaterThanOrEqual(1);

    engine.setCheat("off");
    expect(engine.cheats.loaded).toBe(0);
  });

  it("gives a hint on the player's turn", () => {
    const scheduler = new ManualScheduler();
    const engine = createEngine(scheduler, []);
    engine.load(TEST_LEVEL, scriptedRng([0, 0, 0, 0, 0, 0]));
    engine.begin();
    engine.action({ type: "roll" }, 0);
    const hint = engine.hint();
    expect(hint).not.toBeNull();
    expect(hint?.keep).toHaveLength(5);
    expect(hint?.message).toContain("Hint:");
  });

  it("plays a full level to completion without stalling", () => {
    const scheduler = new ManualScheduler();
    const outcomes: YahtzeeOutcome[] = [];
    const engine = createEngine(scheduler, outcomes);
    engine.load({ ...TEST_LEVEL, target: 150 }, makeRng(987654));
    engine.begin();

    let guard = 0;
    while (!engine.state?.result && guard < 5000) {
      guard += 1;
      const state = engine.state;
      if (state && state.status === "playing" && state.turn === 0) {
        if (state.rolls < MAX_ROLLS) {
          engine.action({ type: "roll" }, 0);
        } else {
          const cats = legalCats(state.scores[0], state.dice);
          const best = bestCategory(state.dice, cats, state.scores[0]);
          if (best.cat) engine.action({ type: "score", cat: best.cat }, 0);
        }
      }
      scheduler.runNext();
    }

    expect(guard).toBeLessThan(5000);
    expect(engine.state?.result).not.toBeNull();
    expect(Object.keys(engine.state?.scores[0] ?? {})).toHaveLength(13);
    expect(Object.keys(engine.state?.scores[1] ?? {})).toHaveLength(13);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]?.target).toBe(150);
    expect(outcomes[0]?.levelId).toBe(1);
  });
});
