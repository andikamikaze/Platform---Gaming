import { describe, expect, it } from "vitest";
import {
  PokerEngine,
  aiDecide,
  adviceFor,
  cardKey,
  compareHands,
  computePots,
  createSeededRandom,
  describeHand,
  eval5,
  evalBest,
  holeStrength,
  legalMoves,
  makeDeck,
  shuffle,
  strengthOf,
  type AiStyle,
  type Card,
  type EvalResult,
  type PlayerState,
  type PokerLevel,
  type Suit,
} from "./logic";

const c = (r: number, s: Suit): Card => ({ r, s });

class ManualScheduler {
  private queue: Array<() => void> = [];

  later = (_ms: number, fn: () => void): void => {
    this.queue.push(fn);
  };

  clearTimers = (): void => {
    this.queue = [];
  };

  runNext(): void {
    const next = this.queue.shift();
    next?.();
  }

  runAll(limit = 2000): void {
    let steps = 0;
    while (this.queue.length > 0 && steps < limit) {
      this.runNext();
      steps += 1;
    }
  }
}

const LEVEL: PokerLevel = {
  num: 1,
  sb: 10,
  bb: 20,
  playerChips: 1400,
  objective: "Bust all rivals",
  rivals: [{ name: "Amber", color: "#db2777", styleId: "station", chips: 900 }],
};

function seat(contributed: number, folded = false): PlayerState {
  return {
    name: "P",
    ai: false,
    color: "#000000",
    style: null,
    chips: 0,
    hole: [],
    folded,
    allIn: false,
    out: false,
    betRound: 0,
    contributed,
    acted: false,
    showed: false,
    dealPos: 0,
  };
}

describe("poker hand evaluation", () => {
  it("ranks the classic hands", () => {
    const royal = eval5([c(14, 0), c(13, 0), c(12, 0), c(11, 0), c(10, 0)]);
    expect(royal.rank).toBe(8);
    expect(royal.name).toBe("Royal Flush");

    const fullHouse = eval5([c(10, 1), c(10, 2), c(10, 3), c(4, 0), c(4, 1)]);
    expect(fullHouse.rank).toBe(6);
    expect(fullHouse.name).toContain("Full House");

    const wheel = eval5([c(14, 0), c(2, 1), c(3, 2), c(4, 3), c(5, 0)]);
    expect(wheel.rank).toBe(4);
    expect(wheel.tb).toEqual([5]);

    const twoPair = eval5([c(9, 0), c(9, 1), c(5, 2), c(5, 3), c(2, 0)]);
    expect(twoPair.rank).toBe(2);
  });

  it("picks the best five of seven cards", () => {
    const seven = [c(14, 0), c(13, 0), c(12, 0), c(11, 0), c(10, 0), c(2, 1), c(3, 2)];
    expect(evalBest(seven).name).toBe("Royal Flush");
    const quads = [c(8, 0), c(8, 1), c(8, 2), c(8, 3), c(14, 0), c(13, 1), c(2, 2)];
    expect(evalBest(quads).rank).toBe(7);
  });

  it("compares hands by rank then tie-breakers", () => {
    const pair: EvalResult = { rank: 1, tb: [9, 7, 5], name: "Pair" };
    const high: EvalResult = { rank: 0, tb: [14, 13, 12], name: "High" };
    expect(compareHands(pair, high)).toBe(1);
    expect(compareHands(high, pair)).toBe(-1);
    expect(compareHands(pair, { ...pair })).toBe(0);
  });

  it("scores hole cards and made hands", () => {
    expect(holeStrength([c(14, 0), c(14, 1)])).toBeGreaterThan(holeStrength([c(7, 0), c(2, 1)]));
    expect(strengthOf([c(14, 0), c(13, 0), c(12, 0), c(11, 0), c(10, 0)])).toBe(1);
    expect(describeHand([c(14, 0), c(14, 1)], [])).toBe("Pocket Aces");
    expect(describeHand([c(14, 0), c(13, 0)], [])).toBe("Ace-King suited");
    expect(adviceFor([c(14, 0), c(14, 1)], []).tone).toBe("good");
  });

  it("lets the AI raise strong hands, call medium and fold weak ones", () => {
    const shark: AiStyle = { id: "shark", label: "Balanced", bias: 0, aggr: 1 };
    expect(aiDecide(0.9, 0, 100, 1000, 0, shark, false)).toBe("raise");
    expect(aiDecide(0.05, 100, 100, 1000, 0.99, shark, false)).toBe("fold");
    expect(aiDecide(0.05, 100, 100, 1000, 0, shark, true)).toBe("fold");
    expect(aiDecide(0.05, 0, 100, 1000, 0, shark, true)).toBe("call");
  });
});

describe("poker deck and pots", () => {
  it("builds a 52-card deck and shuffles deterministically with a seed", () => {
    expect(makeDeck()).toHaveLength(52);
    expect(new Set(makeDeck().map(cardKey)).size).toBe(52);
    const a = shuffle(makeDeck(), createSeededRandom(123));
    const b = shuffle(makeDeck(), createSeededRandom(123));
    const d = shuffle(makeDeck(), createSeededRandom(124));
    expect(a.map(cardKey)).toEqual(b.map(cardKey));
    expect(a.map(cardKey)).not.toEqual(d.map(cardKey));
  });

  it("splits layered side pots and returns uncontested chips", () => {
    const players = [seat(100), seat(200), seat(300)];
    const evs: Array<EvalResult | null> = [
      { rank: 3, tb: [14], name: "Trips" },
      { rank: 2, tb: [13], name: "Two pair" },
      { rank: 1, tb: [12], name: "Pair" },
    ];
    const result = computePots(players, evs, 0);
    expect(result.win).toEqual([300, 200, 100]);
    expect(result.parts.map((part) => part.amt)).toEqual([300, 200, 100]);
    expect(result.parts[0]?.label).toBe("Main pot");
    expect(result.parts[1]?.label).toBe("Side pot 1");

    const refund = computePots([seat(50), seat(100, true)], [evs[0] ?? null, null], 0);
    expect(refund.win).toEqual([100, 50]);
    expect(refund.refunds).toEqual([{ seat: 1, amt: 50 }]);
  });

  it("splits ties with the odd chip left of the button", () => {
    // 3 chips in the first layer (2 live + 1 folded) split between two equal
    // hands: the odd chip goes to seat 1 because the button is on seat 0.
    const result = computePots([seat(2), seat(2), seat(1, true)], [
      { rank: 1, tb: [14], name: "Pair" },
      { rank: 1, tb: [14], name: "Pair" },
      null,
    ], 0);
    expect(result.win).toEqual([2, 3, 0]);
  });
});

describe("poker table engine", () => {
  it("rejects actions out of turn", () => {
    const scheduler = new ManualScheduler();
    const engine = new PokerEngine({ rng: createSeededRandom(5), later: scheduler.later, clearTimers: scheduler.clearTimers });
    engine.load(LEVEL);
    engine.begin();
    expect(engine.act("call")).toBe(false);
    scheduler.runAll();
  });

  it("plays a full hand, conserves chips and moves to the next hand", () => {
    const scheduler = new ManualScheduler();
    const engine = new PokerEngine({ rng: createSeededRandom(7), later: scheduler.later, clearTimers: scheduler.clearTimers });
    engine.load(LEVEL);
    engine.begin();
    const total = LEVEL.playerChips + LEVEL.rivals.reduce((sum, rival) => sum + rival.chips, 0);

    for (let guard = 0; guard < 80; guard += 1) {
      scheduler.runAll();
      const state = engine.state;
      if (!state) break;
      if (state.phase === "handEnd" || state.phase === "levelEnd" || state.phase === "over") break;
      if (state.phase === "betting" && state.turnIdx === 0) engine.act("call");
    }

    const state = engine.state;
    expect(state).not.toBeNull();
    expect(["handEnd", "levelEnd", "over"]).toContain(state?.phase);
    expect(state?.players.reduce((sum, player) => sum + player.chips, 0)).toBe(total);

    if (state?.phase === "handEnd") {
      engine.nextHand();
      expect(engine.state?.phase).not.toBe("handEnd");
      scheduler.runAll();
    }
  });

  it("applies cheats: rigged royal flush, timid bots and forced folds", () => {
    const scheduler = new ManualScheduler();
    const engine = new PokerEngine({ rng: createSeededRandom(11), later: scheduler.later, clearTimers: scheduler.clearTimers });
    engine.load(LEVEL);
    engine.begin();
    scheduler.runNext(); // deal timer -> betting

    engine.forceFold();
    expect(engine.state?.phase).toBe("handEnd");
    expect(engine.state?.cheatsUsed).toBe(true);

    engine.setCheat("rig", true);
    engine.nextHand();
    expect(engine.state?.players[0]?.hole.map(cardKey)).toEqual(["14.0", "13.0"]);
    expect(engine.state?.players[0]?.hole).toHaveLength(2);

    engine.setCheat("timid", true);
    expect(engine.state?.cheats.timid).toBe(true);
    scheduler.runAll();
  });

  it("pays the pot to the last player standing when everyone folds", () => {
    const scheduler = new ManualScheduler();
    const engine = new PokerEngine({ rng: createSeededRandom(13), later: scheduler.later, clearTimers: scheduler.clearTimers });
    engine.load(LEVEL);
    engine.begin();
    scheduler.runNext();
    const before = engine.state?.players[0]?.chips ?? 0;
    const pot = engine.state?.players.reduce((sum, player) => sum + player.contributed, 0) ?? 0;
    engine.forceFold();
    expect(engine.state?.players[0]?.chips).toBe(before + pot);
  });

  it("survives many hands while conserving chips", () => {
    const scheduler = new ManualScheduler();
    const engine = new PokerEngine({ rng: createSeededRandom(99), later: scheduler.later, clearTimers: scheduler.clearTimers });
    const level: PokerLevel = {
      num: 2,
      sb: 20,
      bb: 40,
      playerChips: 5000,
      objective: "Bust all rivals",
      rivals: [
        { name: "Amber", color: "#db2777", styleId: "station", chips: 5000 },
        { name: "Cole", color: "#059669", styleId: "shark", chips: 5000 },
        { name: "Daisy", color: "#d97706", styleId: "maniac", chips: 5000 },
      ],
    };
    engine.load(level);
    engine.begin();
    const total = 20_000;

    for (let hand = 0; hand < 12; hand += 1) {
      for (let guard = 0; guard < 160; guard += 1) {
        scheduler.runAll();
        const state = engine.state;
        if (!state) break;
        if (state.phase === "handEnd" || state.phase === "levelEnd" || state.phase === "over") break;
        if (state.phase === "betting" && state.turnIdx === 0) {
          const legal = legalMoves(state, 0);
          if (legal.canRaise && (state.players[0]?.chips ?? 0) > legal.minTo * 2 && guard % 5 === 0) {
            engine.act("raise", legal.minTo);
          } else {
            engine.act("call");
          }
        }
      }
      const state = engine.state;
      expect(state?.players.reduce((sum, player) => sum + player.chips, 0)).toBe(total);
      if (state?.phase === "handEnd") engine.nextHand();
      else break;
    }
  });
});
