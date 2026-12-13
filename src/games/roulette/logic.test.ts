import { describe, expect, it } from "vitest";
import {
  OUTSIDE_BETS,
  POCKETS,
  REDS,
  RouletteEngine,
  WHEEL_ORDER,
  bestPocket,
  generateLevel,
  isFairLevel,
  mulberry32,
  payout,
  playOutLevel,
  pocketColor,
  spotBet,
  validSpot,
  type RouletteLevel,
  type RouletteLevelResult,
} from "./logic";
import { levelConfig } from "./levels";

function makeLevel(overrides: Partial<RouletteLevel> = {}): RouletteLevel {
  return { ...levelConfig(1), ...overrides };
}

interface Setup {
  engine: RouletteEngine;
  queue: Array<() => void>;
  results: RouletteLevelResult[];
  drain: () => void;
}

function setup(overrides: Partial<RouletteLevel> = {}, randomSeed = 12345): Setup {
  const queue: Array<() => void> = [];
  const results: RouletteLevelResult[] = [];
  const engine = new RouletteEngine({
    later: (_ms, fn) => {
      queue.push(fn);
    },
    onLevelEnd: (result) => results.push(result),
    random: mulberry32(randomSeed),
  });
  engine.load(makeLevel(overrides));
  engine.begin();
  return {
    engine,
    queue,
    results,
    drain: () => {
      let guard = 0;
      while (queue.length && guard < 200) {
        guard += 1;
        queue.shift()?.();
      }
    },
  };
}

describe("roulette wheel and payouts", () => {
  it("builds a complete single-zero wheel", () => {
    expect(WHEEL_ORDER).toHaveLength(POCKETS);
    expect(new Set(WHEEL_ORDER).size).toBe(POCKETS);
    expect(WHEEL_ORDER[0]).toBe(0);
    expect([...WHEEL_ORDER].sort((a, b) => a - b)).toEqual(
      Array.from({ length: POCKETS }, (_, index) => index),
    );
  });

  it("colours pockets like the legacy table", () => {
    expect(pocketColor(0)).toBe("green");
    expect(pocketColor(1)).toBe("red");
    expect(pocketColor(2)).toBe("black");
    expect(pocketColor(32)).toBe("red");
    expect(pocketColor(15)).toBe("black");
    expect(REDS).toHaveLength(18);
  });

  it("pays outside bets 1:1 and numbers 35:1", () => {
    expect(payout("red", 5, 32)).toBe(10);
    expect(payout("red", 5, 15)).toBe(0);
    expect(payout("black", 5, 15)).toBe(10);
    expect(payout("even", 5, 0)).toBe(0);
    expect(payout("even", 5, 4)).toBe(10);
    expect(payout("odd", 5, 0)).toBe(0);
    expect(payout("odd", 5, 3)).toBe(10);
    expect(payout("low", 5, 18)).toBe(10);
    expect(payout("low", 5, 19)).toBe(0);
    expect(payout("high", 5, 19)).toBe(10);
    expect(payout("high", 5, 0)).toBe(0);
    expect(payout("number", 5, 7, 7)).toBe(175);
    expect(payout("number", 5, 7, 8)).toBe(0);
    expect(payout("red", 5, 37)).toBe(0);
    expect(payout("bogus", 5, 1)).toBe(0);
  });

  it("maps table spots to bet types", () => {
    expect(spotBet("red")).toEqual({ type: "red", num: -1 });
    expect(spotBet("n0")).toEqual({ type: "number", num: 0 });
    expect(spotBet("n36")).toEqual({ type: "number", num: 36 });
    expect(spotBet("n37")).toBeNull();
    expect(spotBet("nope")).toBeNull();
    expect(validSpot("high")).toBe(true);
    expect(validSpot("n12")).toBe(true);
    expect(OUTSIDE_BETS).toHaveLength(6);
  });

  it("finds the most profitable pocket for rigged spins", () => {
    const fixed = () => 0;
    expect(bestPocket({ red: { type: "red", num: -1, amount: 5 } }, fixed)).toBe(1);
    expect(bestPocket({ n7: { type: "number", num: 7, amount: 5 } }, fixed)).toBe(7);
  });
});

describe("roulette level generator", () => {
  it("keeps mulberry32 deterministic", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("generates deterministic fair scenarios", () => {
    for (const seed of [1, 77, 1001, 424242, 0xffffffff]) {
      const first = generateLevel(mulberry32(seed), seed);
      const second = generateLevel(mulberry32(seed), seed);
      expect(first).toEqual(second);
      expect(isFairLevel(first), String(seed)).toBe(true);
    }
  });
});

describe("roulette table engine", () => {
  it("loads a level with both bankrolls and a deterministic draw", () => {
    const a = setup();
    const b = setup();
    expect(a.engine.state?.banks).toEqual([200, 200]);
    expect(a.engine.state?.spins).toEqual([0, 0]);
    expect(a.engine.state?.seats).toEqual(b.engine.state?.seats);
    expect(a.engine.state?.first).toBe(b.engine.state?.first);
    expect(a.engine.state?.nextN).toBe(b.engine.state?.nextN);
    expect(a.engine.state?.phase).toBe("bet");
  });

  it("only accepts real chips on valid spots during your turn", () => {
    const { engine } = setup();
    engine.cheat("turn");
    expect(engine.isMyTurn()).toBe(true);

    expect(engine.placeBet("red", 7)).toBe(false);
    expect(engine.placeBet("bogus", 5)).toBe(false);
    expect(engine.placeBet("red", 500)).toBe(false);
    expect(engine.placeBet("red", 5)).toBe(true);
    expect(engine.placeBet("red", 5)).toBe(true);
    expect(engine.betsFor(engine.mySeat()).red?.amount).toBe(10);
    expect(engine.tableTotal(engine.mySeat())).toBe(10);
    expect(engine.bank(engine.mySeat())).toBe(190);

    expect(engine.undo()).toBe(true);
    expect(engine.betsFor(engine.mySeat()).red?.amount).toBe(5);
    expect(engine.bank(engine.mySeat())).toBe(195);

    expect(engine.remove("red")).toBe(true);
    expect(engine.betsFor(engine.mySeat()).red).toBeUndefined();
    expect(engine.bank(engine.mySeat())).toBe(200);

    engine.placeBet("n7", 5);
    engine.placeBet("black", 10);
    expect(engine.clearBets()).toBe(true);
    expect(engine.tableTotal(engine.mySeat())).toBe(0);
    expect(engine.bank(engine.mySeat())).toBe(200);
  });

  it("settles a rigged spin, pays the bet and consumes a spin", () => {
    const { engine, queue } = setup();
    engine.cheat("turn");
    engine.placeBet("red", 5);
    engine.cheat("rig");
    expect(engine.spin()).toBe(true);
    expect(engine.state?.phase).toBe("spinning");
    expect(queue).toHaveLength(1);
    queue.shift()?.();
    const state = engine.state;
    expect(state?.phase).toBe("bet");
    expect(state?.last && pocketColor(state.last.n)).toBe("red");
    expect(state?.last?.ret).toBe(10);
    expect(state?.spins[engine.mySeat()]).toBe(1);
    expect(engine.bank(engine.mySeat())).toBe(205);
    expect(state?.results[0]).toBe(state?.last?.n);
    expect(state?.bets[engine.mySeat()]).toEqual({});
  });

  it("ends the level when the target is reached", () => {
    const { engine, queue, results } = setup();
    engine.cheat("turn");
    engine.cheat("near"); // bank = target - 25
    engine.placeBet("red", 25);
    engine.cheat("rig");
    engine.spin();
    queue.shift()?.();
    expect(engine.state?.phase).toBe("over");
    expect(engine.state?.levelCleared).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]?.cleared).toBe(true);
    expect(results[0]?.bank).toBe(300);
  });

  it("runs the bot through its scheduled move", () => {
    for (let index = 1; index <= 30; index += 1) {
      const queue: Array<() => void> = [];
      const engine = new RouletteEngine({
        later: (_ms, fn) => queue.push(fn),
        random: mulberry32(9),
      });
      engine.load(levelConfig(index));
      if (!engine.state || engine.state.turn === engine.mySeat()) continue;
      const botSeat = engine.seatOf(1);
      engine.maybeBot();
      expect(queue).toHaveLength(1);
      queue.shift()?.();
      const acted = engine.tableTotal(botSeat) > 0 || engine.state.phase === "spinning";
      expect(acted, String(index)).toBe(true);
      return;
    }
    throw new Error("no level started with the bot");
  });

  it("plays a campaign level to a terminal state headlessly", () => {
    const playout = playOutLevel(levelConfig(1));
    expect(playout.over).toBe(true);
    expect(playout.spins).toBeLessThanOrEqual(levelConfig(1).limit);
    expect(playout.finalBank).toBeGreaterThanOrEqual(0);
  });
});
