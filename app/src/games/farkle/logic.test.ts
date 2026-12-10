import { describe, expect, it } from "vitest";
import {
  FarkleEngine,
  aiKeepDice,
  botPlan,
  hasAnyScore,
  luckyRoll,
  makeRng,
  rollDice,
  selectionScore,
  tally,
  type FarkleLevel,
  type FarkleOutcome,
  type FarkleTimer,
  type Rng,
} from "./logic";

const TEST_LEVEL: FarkleLevel = {
  num: 1,
  name: "Test Table",
  target: 2000,
  startP: 0,
  startR: 0,
  maxTurns: 0,
  seed: 1,
  farkleLimit: 3,
  farklePenalty: 1000,
  ai: 0.5,
};

class ManualScheduler {
  private readonly queue: Array<{ fn: () => void; cancelled: boolean }> = [];

  later = (_ms: number, fn: () => void): FarkleTimer => {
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

function scriptedRng(nextValues: number[], intValues: number[]): Rng {
  let nextIndex = 0;
  let intIndex = 0;
  return {
    next: () => nextValues[nextIndex++] ?? 0.5,
    int: (max) => (intValues[intIndex++] ?? 0) % max,
  };
}

function createEngine(scheduler: ManualScheduler, outcomes: FarkleOutcome[]): FarkleEngine {
  return new FarkleEngine({
    later: scheduler.later,
    onLevelEnd: (outcome) => outcomes.push(outcome),
  });
}

describe("farkle scoring", () => {
  it("scores single 1s and 5s only when the selected dice are valid", () => {
    const dice = [1, 5, 2, 3, 4, 6];
    expect(selectionScore(dice, [0])).toBe(100);
    expect(selectionScore(dice, [1])).toBe(50);
    expect(selectionScore(dice, [0, 1])).toBe(150);
    expect(selectionScore(dice, [2])).toBe(0);
    expect(selectionScore(dice, [2, 3])).toBe(0);
    expect(selectionScore(dice, [])).toBe(0);
    expect(selectionScore(dice, [0, 99])).toBe(0);
  });

  it("scores triples, quads and six-of-a-kind with the legacy multipliers", () => {
    expect(selectionScore([1, 1, 1], [0, 1, 2])).toBe(1000);
    expect(selectionScore([2, 2, 2], [0, 1, 2])).toBe(200);
    expect(selectionScore([5, 5, 5], [0, 1, 2])).toBe(500);
    expect(selectionScore([6, 6, 6], [0, 1, 2])).toBe(600);
    expect(selectionScore([1, 1, 1, 1], [0, 1, 2, 3])).toBe(2000);
    expect(selectionScore([1, 1, 1, 1, 1], [0, 1, 2, 3, 4])).toBe(4000);
    expect(selectionScore([1, 1, 1, 1, 1, 1], [0, 1, 2, 3, 4, 5])).toBe(8000);
    expect(selectionScore([2, 2, 2, 2], [0, 1, 2, 3])).toBe(400);
    expect(selectionScore([2, 2, 2, 2, 2, 2], [0, 1, 2, 3, 4, 5])).toBe(1600);
  });

  it("scores straights, three pairs and two triplets", () => {
    expect(selectionScore([1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5])).toBe(1500);
    expect(selectionScore([2, 2, 3, 3, 4, 4], [0, 1, 2, 3, 4, 5])).toBe(1500);
    expect(selectionScore([2, 2, 2, 6, 6, 6], [0, 1, 2, 3, 4, 5])).toBe(2500);
    expect(selectionScore([1, 1, 1, 1, 5, 5], [0, 1, 2, 3, 4])).toBe(2050);
  });

  it("detects farkles", () => {
    expect(hasAnyScore([2, 3, 4, 6, 6, 2])).toBe(false);
    expect(hasAnyScore([1, 2, 3, 4, 6, 6])).toBe(true);
    expect(hasAnyScore([1, 2, 3, 4, 5, 6])).toBe(true);
    expect(hasAnyScore([2, 2, 3, 3, 4, 4])).toBe(true);
    expect(hasAnyScore([2, 2, 2, 6, 6, 6])).toBe(true);
    expect(tally([1, 7])).toBeNull();
  });

  it("always produces a scoring roll for the lucky cheat", () => {
    const rng = makeRng(2024);
    for (let attempt = 0; attempt < 25; attempt += 1) {
      expect(hasAnyScore(luckyRoll(6, rng))).toBe(true);
    }
  });

  it("keeps a deterministic dice sequence per seed", () => {
    const first = makeRng(42);
    const second = makeRng(42);
    expect([first.int(6), first.int(6), first.next()]).toEqual([second.int(6), second.int(6), second.next()]);
    expect(rollDice(6, makeRng(9))).toEqual(rollDice(6, makeRng(9)));
  });
});

describe("farkle bot", () => {
  it("keeps a scoring combination, otherwise 1s and 5s", () => {
    expect(aiKeepDice([1, 2, 3, 4, 5, 6])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(aiKeepDice([2, 2, 2, 3, 4, 6])).toEqual([0, 1, 2]);
    expect(aiKeepDice([1, 5, 2, 4, 6, 6])).toEqual([0, 1]);
  });

  it("banks when ahead and pushes when behind", () => {
    const base = {
      turn: 0 as const,
      turnPts: 0,
      dice: [1, 2, 3, 4, 5, 6],
      target: 10000,
      ai: 0.5,
      totals: [0, 0] as const,
      targetBy: null,
      maxTurns: 0,
      turnsUsed: 0,
    };
    expect(botPlan(base)).toBe("roll");
    expect(botPlan({ ...base, turnPts: 2500 })).toBe("bank");
    expect(botPlan({ ...base, totals: [0, 9500], turnPts: 600 })).toBe("bank");
    // final turn: must overtake the leader
    expect(botPlan({ ...base, targetBy: 1, totals: [0, 5000], turnPts: 600 })).toBe("roll");
    expect(botPlan({ ...base, targetBy: 1, totals: [0, 5000], turnPts: 5200 })).toBe("bank");
  });
});

describe("farkle engine", () => {
  it("rolls, selects, banks and hands the final turn to the rival", () => {
    const scheduler = new ManualScheduler();
    const outcomes: FarkleOutcome[] = [];
    const engine = createEngine(scheduler, outcomes);
    // first die roll: six 1s; the rival then farkles with 2,3,4,6,6,2
    engine.load(TEST_LEVEL, scriptedRng([0.1], [0, 0, 0, 0, 0, 0, 1, 2, 3, 5, 5, 1]));
    engine.begin();
    expect(engine.state?.turn).toBe(0);

    engine.action({ type: "roll" }, 0);
    expect(engine.state?.dice).toEqual([1, 1, 1, 1, 1, 1]);
    expect(engine.state?.phase).toBe("select");
    for (let index = 0; index < 6; index += 1) engine.action({ type: "toggle", index }, 0);
    expect(engine.selectedScore()).toBe(8000);

    engine.action({ type: "bank" }, 0);
    expect(engine.state?.totals[0]).toBe(8000);
    expect(engine.state?.targetBy).toBe(0);
    expect(engine.state?.phase).toBe("banked");

    scheduler.runNext(); // bank -> end turn -> rival's final turn
    expect(engine.state?.turn).toBe(1);

    scheduler.runNext(); // rival rolls a farkle
    expect(engine.state?.phase).toBe("farkle");

    scheduler.runNext(); // farkle -> end turn -> final turn is over
    expect(engine.state?.phase).toBe("over");
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]).toMatchObject({ level: 1, cleared: true, winner: 0, playerScore: 8000 });
  });

  it("rejects selections that do not score", () => {
    const scheduler = new ManualScheduler();
    const engine = createEngine(scheduler, []);
    engine.load(TEST_LEVEL, scriptedRng([0.1], [0, 1, 2, 3, 5, 5]));
    engine.action({ type: "roll" }, 0);
    expect(engine.state?.dice).toEqual([1, 2, 3, 4, 6, 6]);

    engine.action({ type: "toggle", index: 1 }, 0); // a lone 2 scores nothing
    expect(engine.state?.sel).toEqual([]);
    engine.action({ type: "toggle", index: 0 }, 0); // a lone 1 scores 100
    expect(engine.state?.sel).toEqual([0]);
    expect(engine.selectedScore()).toBe(100);
  });

  it("applies the farkle penalty after the streak limit", () => {
    const scheduler = new ManualScheduler();
    const engine = createEngine(scheduler, []);
    const level: FarkleLevel = { ...TEST_LEVEL, farkleLimit: 1, farklePenalty: 500 };
    engine.load(level, scriptedRng([0.1], [1, 2, 3, 5, 5, 1]));
    engine.action({ type: "roll" }, 0);
    expect(engine.state?.phase).toBe("farkle");
    expect(engine.state?.totals[0]).toBe(-500);
    expect(engine.state?.streak[0]).toBe(0);
  });

  it("plays a full level to completion without stalling", () => {
    const scheduler = new ManualScheduler();
    const outcomes: FarkleOutcome[] = [];
    const engine = createEngine(scheduler, outcomes);
    engine.load({ ...TEST_LEVEL, target: 1000, maxTurns: 200 }, makeRng(123456));
    engine.begin();

    let guard = 0;
    while (engine.state?.phase !== "over" && guard < 5000) {
      guard += 1;
      const state = engine.state;
      if (state && state.turn === 0) {
        if (state.phase === "roll") {
          engine.action({ type: "roll" }, 0);
        } else if (state.phase === "select") {
          if (state.sel.length === 0) {
            for (const index of aiKeepDice(state.dice)) engine.action({ type: "toggle", index }, 0);
          } else if (engine.selectedScore() >= 300) {
            engine.action({ type: "bank" }, 0);
          } else {
            engine.action({ type: "roll" }, 0);
          }
        }
      }
      scheduler.runNext();
    }

    expect(guard).toBeLessThan(5000);
    expect(engine.state?.phase).toBe("over");
    expect(outcomes).toHaveLength(1);
  });
});
