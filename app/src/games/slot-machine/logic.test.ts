import { describe, expect, it } from "vitest";
import {
  BET_VALUES,
  MIN_BET,
  RTP,
  SYMBOLS,
  applyToState,
  canAct,
  comboMult,
  computeRtp,
  evaluate,
  mulberry32,
  newRound,
  reelTotal,
  seatOf,
  simulateLevelRate,
  spinReels,
  type SlotLevel,
  type SlotLevelData,
  type SlotRoundState,
} from "./logic";

const BASE_LEVEL: SlotLevelData = {
  start: 120,
  target: 150,
  spins: 18,
  seed: 11001,
  themeIndex: 0,
  marquee: "Lucky Sevens",
  rate: 82,
};

function baseLevel(overrides: Partial<SlotLevel> = {}): SlotLevel {
  return { num: 1, ...BASE_LEVEL, endless: false, ...overrides };
}

function setup(seed = 7): SlotRoundState {
  return newRound({ level: baseLevel(), random: mulberry32(seed) });
}

/** RNG that makes the next spin lemon / bell / star (no win). */
function noWinRng(): () => number {
  const rolls = [0.25, 0.34, 0.47];
  let index = 0;
  return () => rolls[index++] ?? 0.5;
}

describe("slot-machine paytable", () => {
  it("pays the legacy multipliers", () => {
    expect(comboMult(["seven", "seven", "seven"])).toBe(100);
    expect(comboMult(["diamond", "diamond", "diamond"])).toBe(50);
    expect(comboMult(["bell", "bell", "bell"])).toBe(25);
    expect(comboMult(["star", "star", "star"])).toBe(15);
    expect(comboMult(["lemon", "lemon", "lemon"])).toBe(10);
    expect(comboMult(["cherry", "cherry", "cherry"])).toBe(8);
    expect(comboMult(["seven", "seven", "lemon"])).toBe(4);
    expect(comboMult(["cherry", "cherry", "bell"])).toBe(2);
    expect(comboMult(["cherry", "bell", "star"])).toBe(1);
    expect(comboMult(["lemon", "bell", "star"])).toBe(0);
  });

  it("multiplies the multiplier by the bet", () => {
    expect(evaluate(["seven", "seven", "seven"], 5)).toBe(500);
    expect(evaluate(["cherry", "cherry", "cherry"], 25)).toBe(200);
    expect(evaluate(["lemon", "bell", "star"], 10)).toBe(0);
  });

  it("keeps the exact RTP near the legacy 98.9%", () => {
    expect(RTP).toBeCloseTo(computeRtp(), 12);
    expect(RTP).toBeGreaterThan(0.95);
    expect(RTP).toBeLessThan(1);
  });
});

describe("slot-machine reels", () => {
  it("weights each reel differently", () => {
    const totals = [0, 1, 2].map((reel) => reelTotal(reel, false));
    expect(totals).toEqual([16, 15, 15]);
    expect(reelTotal(0, true)).toBeGreaterThan(reelTotal(0, false));
  });

  it("spins deterministically from a seed", () => {
    expect(spinReels(mulberry32(1234))).toEqual(spinReels(mulberry32(1234)));
    expect(spinReels(mulberry32(1234))).not.toEqual(spinReels(mulberry32(4321)));
  });

  it("only produces known symbols", () => {
    const rng = mulberry32(99);
    const ids = new Set(SYMBOLS.map((symbol) => symbol.id));
    for (let index = 0; index < 200; index += 1) {
      for (const symbol of spinReels(rng)) expect(ids.has(symbol)).toBe(true);
    }
  });
});

describe("slot-machine duel", () => {
  it("starts both seats from the level bankroll", () => {
    const state = setup();
    expect(state.v).toBe(2);
    expect(state.roundId).toBe(1);
    expect(state.phase).toBe("playing");
    expect(state.seats[0].credits).toBe(BASE_LEVEL.start);
    expect(state.seats[1].credits).toBe(BASE_LEVEL.start);
    expect(state.seats[0].spinsLeft).toBe(BASE_LEVEL.spins);
    expect(state.turn).toBe(state.firstSeat);
  });

  it("increments the round id and swaps seats per round", () => {
    const first = setup(3);
    first.swap = true;
    expect(seatOf(first, 0)).toBe(1);
    expect(seatOf(first, 1)).toBe(0);
    const next = newRound({ prev: first, level: baseLevel(), random: mulberry32(4) });
    expect(next.roundId).toBe(2);
    expect(next.spinSeq).toBe(first.spinSeq);
  });

  it("accepts only legal bets", () => {
    const state = setup();
    const seat = seatOf(state, 0);
    applyToState(state, { type: "bet", bet: 25 }, 0);
    expect(state.seats[seat].bet).toBe(25);
    applyToState(state, { type: "bet", bet: 7 }, 0);
    expect(state.seats[seat].bet).toBe(25);
  });

  it("charges the bet, uses a spin and credits the win", () => {
    const state = setup();
    const seat = seatOf(state, 0);
    state.turn = seat;
    const player = state.seats[seat];
    const credits = player.credits;
    const spins = player.spinsLeft;
    applyToState(state, { type: "spin", bet: 10 }, 0, mulberry32(55));
    expect(state.last).not.toBeNull();
    expect(state.last?.seat).toBe(seat);
    expect(state.last?.bet).toBe(10);
    expect(player.spinsLeft).toBe(spins - 1);
    expect(player.credits).toBe(credits - 10 + (state.last?.win ?? 0));
  });

  it("rejects a spin out of turn", () => {
    const state = setup();
    const seat = seatOf(state, 0);
    state.turn = seat === 0 ? 1 : 0;
    const before = state.spinSeq;
    applyToState(state, { type: "spin", bet: 5 }, 0, mulberry32(1));
    expect(state.spinSeq).toBe(before);
  });

  it("skips the cost on a free spin", () => {
    const state = setup();
    const seat = seatOf(state, 0);
    state.turn = seat;
    applyToState(state, { type: "cheat", op: "free" }, 0);
    const credits = state.seats[seat].credits;
    applyToState(state, { type: "spin", bet: 10 }, 0, mulberry32(77));
    expect(state.seats[seat].credits).toBe(credits + (state.last?.win ?? 0));
    expect(state.cheated).toBe(true);
  });

  it("forces a triple and clears the force", () => {
    const state = setup();
    state.turn = seatOf(state, 0);
    applyToState(state, { type: "cheat", op: "force", sym: "seven" }, 0);
    applyToState(state, { type: "spin", bet: 5 }, 0, mulberry32(9));
    expect(state.last?.syms).toEqual(["seven", "seven", "seven"]);
    expect(state.last?.win).toBe(500);
    expect(state.cheats.force).toBeNull();
  });

  it("ends the round when the target is reached", () => {
    const state = setup();
    const seat = seatOf(state, 0);
    state.turn = seat;
    state.seats[seat].credits = BASE_LEVEL.target - 1;
    applyToState(state, { type: "cheat", op: "force", sym: "seven" }, 0);
    applyToState(state, { type: "spin", bet: 5 }, 0, mulberry32(9));
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(seat);
    expect(state.reason).toBe("target");
  });

  it("busts when the credits fall below the minimum bet", () => {
    const state = setup();
    const seat = seatOf(state, 0);
    state.turn = seat;
    state.seats[seat].credits = MIN_BET;
    state.seats[seat].bet = MIN_BET;
    applyToState(state, { type: "spin", bet: MIN_BET }, 0, noWinRng());
    expect(state.last?.win).toBe(0);
    expect(state.seats[seat].bust).toBe(true);
    expect(state.phase).toBe("over");
    expect(state.reason).toBe("bust");
    expect(state.winner).toBe(seat === 0 ? 1 : 0);
  });

  it("compares credits when both seats are out of spins", () => {
    const state = setup();
    state.swap = false;
    state.turn = 1;
    state.seats[0].done = true;
    state.seats[0].credits = 40;
    state.seats[1].credits = 10;
    state.seats[1].spinsLeft = 1;
    applyToState(state, { type: "spin", bet: 5 }, 1, noWinRng());
    expect(state.phase).toBe("over");
    expect(state.reason).toBe("compare");
    expect(state.winner).toBe(0);
  });

  it("can end in a draw", () => {
    const state = setup();
    state.swap = false;
    state.turn = 1;
    state.seats[0].done = true;
    state.seats[0].credits = 5;
    state.seats[1].credits = 10;
    state.seats[1].spinsLeft = 1;
    applyToState(state, { type: "spin", bet: 5 }, 1, noWinRng());
    expect(state.reason).toBe("compare");
    expect(state.winner).toBe(-1);
  });

  it("knows who can act", () => {
    const state = setup();
    expect(canAct(state, 0)).toBe(true);
    state.seats[0].credits = MIN_BET - 1;
    expect(canAct(state, 0)).toBe(false);
    state.seats[0].credits = 100;
    state.seats[0].done = true;
    expect(canAct(state, 0)).toBe(false);
  });

  it("simulates levels deterministically", () => {
    const level = { ...BASE_LEVEL };
    expect(simulateLevelRate(level, 30)).toBe(simulateLevelRate(level, 30));
    expect(simulateLevelRate(level, 30)).toBeGreaterThan(0);
  });

  it("keeps the bet presets at 5/10/25", () => {
    expect([...BET_VALUES]).toEqual([5, 10, 25]);
  });
});
