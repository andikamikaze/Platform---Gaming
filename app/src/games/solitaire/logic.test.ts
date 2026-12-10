import { describe, expect, it } from "vitest";
import {
  type Board,
  type Card,
  type MatchState,
  type Seat,
  type Suit,
  applyBoardAction,
  applyAction,
  botChoose,
  canFoundation,
  canRecycle,
  canTableau,
  createMatch,
  findHint,
  foundTotal,
  hasAnyMove,
  makeSolvableDeal,
  mulberry32,
  replaySolution,
  resolveTurn,
  runCards,
  runStart,
} from "./logic";

function card(s: Suit, r: number, up = true): Card {
  return { s, r, up };
}

function board(partial: Partial<Board> = {}): Board {
  return {
    cols: [[], [], [], [], [], [], []],
    stock: [],
    waste: [],
    found: [[], [], [], []],
    passes: 0,
    moves: 0,
    stuck: false,
    wild: false,
    ...partial,
  };
}

function match(boards: [Board, Board], turn: Seat = 0): MatchState {
  return { level: 1, seed: 1, boards, turn, phase: "playing", winner: null, reason: "", last: ["", ""] };
}

function allDealCards(deal: ReturnType<typeof makeSolvableDeal>): Card[] {
  return [...deal.cols.flat(), ...deal.stock];
}

describe("solitaire rules", () => {
  it("builds tableau descending in alternating colours and Kings on empty columns", () => {
    expect(canTableau(card(1, 7), card(0, 8))).toBe(true); // red 7 on black 8
    expect(canTableau(card(0, 7), card(1, 8))).toBe(true); // black 7 on red 8
    expect(canTableau(card(0, 7), card(3, 8))).toBe(false); // black on black
    expect(canTableau(card(0, 13), null)).toBe(true);
    expect(canTableau(card(0, 12), null)).toBe(false);
  });

  it("builds foundations up by suit from the Ace", () => {
    expect(canFoundation(card(2, 1), null)).toBe(true);
    expect(canFoundation(card(2, 2), card(2, 1))).toBe(true);
    expect(canFoundation(card(2, 2), card(1, 1))).toBe(false);
    expect(canFoundation(card(2, 3), card(2, 1))).toBe(false);
  });

  it("detects the movable run at the bottom of a column", () => {
    const col = [card(0, 9, false), card(3, 8), card(1, 7), card(0, 6)];
    expect(runStart(col)).toBe(1);
    expect(runStart([card(0, 13), card(1, 12)])).toBe(0);
    expect(runStart([card(0, 5, false)])).toBe(1);
    expect(runCards(board({ cols: [col, [], [], [], [], [], []] }), 0, 1)).toHaveLength(3);
    expect(runCards(board({ cols: [col, [], [], [], [], [], []] }), 0, 0)).toBeNull();
  });

  it("draws, recycles at most MAX_PASSES total and moves runs", () => {
    const stock = [card(0, 1, false), card(1, 2, false)];
    const b = board({ stock });
    expect(applyBoardAction(b, { type: "draw" })).toBe(true);
    expect(b.waste).toHaveLength(1);
    expect(b.waste[0]?.up).toBe(true);
    expect(b.moves).toBe(1);

    applyBoardAction(b, { type: "draw" });
    expect(b.stock).toHaveLength(0);
    expect(b.waste.map((c) => c.r)).toEqual([2, 1]);

    expect(canRecycle(b)).toBe(true);
    expect(applyBoardAction(b, { type: "recycle" })).toBe(true);
    expect(b.passes).toBe(1);
    expect(b.stock.map((c) => c.r)).toEqual([1, 2]); // first drawn comes back first

    for (let i = 0; i < 2; i += 1) {
      applyBoardAction(b, { type: "draw" });
      applyBoardAction(b, { type: "draw" });
      if (i === 0) applyBoardAction(b, { type: "recycle" });
    }
    expect(b.passes).toBe(2);
    expect(canRecycle(b)).toBe(false);
  });

  it("flips the card under a moved run", () => {
    const b = board({
      cols: [
        [card(3, 3, false), card(0, 5)],
        [card(1, 6)],
        [],
        [],
        [],
        [],
        [],
      ],
    });
    expect(applyBoardAction(b, { type: "move", from: { z: "col", c: 0, i: 1 }, to: { z: "col", c: 1 } })).toBe(true);
    expect(b.cols[0]).toHaveLength(1);
    expect(b.cols[0]?.[0]?.up).toBe(true);
    expect(b.cols[1]?.map((c) => c.r)).toEqual([6, 5]);
  });

  it("rejects illegal runs and foundation moves", () => {
    const b = board({
      cols: [[card(0, 5), card(1, 4)], [], [], [], [], [], []],
      found: [[card(2, 1)], [], [], []],
    });
    expect(applyBoardAction(b, { type: "move", from: { z: "col", c: 0, i: 0 }, to: { z: "col", c: 1 } })).toBe(false);
    expect(
      applyBoardAction(b, { type: "move", from: { z: "col", c: 0, i: 1 }, to: { z: "found", f: 0 } }),
    ).toBe(false);
  });

  it("keeps the pass count and move limits on the board", () => {
    const b = board({ stock: [], waste: [card(0, 1)], passes: 2 });
    expect(canRecycle(b)).toBe(false);
    const full = board({ stock: [card(0, 1, false)] });
    expect(hasAnyMove(full)).toBe(true);
    expect(hasAnyMove(board())).toBe(false);
  });
});

describe("solitaire deal generator", () => {
  it("is deterministic and produces a full unique deck", () => {
    const first = makeSolvableDeal(7);
    const second = makeSolvableDeal(7);
    expect(first).toEqual(second);
    const cards = allDealCards(first);
    expect(cards).toHaveLength(52);
    const keys = new Set(cards.map((c) => `${c.s}-${c.r}`));
    expect(keys.size).toBe(52);
    expect(first.cols).toHaveLength(7);
    expect(first.solution).not.toBeNull();
  });

  it("replays its guaranteed solution under strict rules", () => {
    for (const seed of [1, 2, 17, 63, 100, 101]) {
      const deal = makeSolvableDeal(seed);
      expect(replaySolution(deal, deal.solution), `seed ${seed}`).toBe(true);
    }
  });

  it("rejects a missing or tampered solution", () => {
    const deal = makeSolvableDeal(3);
    expect(replaySolution(deal, null)).toBe(false);
    const solution = deal.solution ? deal.solution.slice(1) : [];
    expect(replaySolution(deal, solution)).toBe(false);
  });

  it("seeds the RNG deterministically", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(43)()).not.toBe(mulberry32(42)());
  });
});

describe("solitaire match", () => {
  it("deals both seats the same board", () => {
    const state = createMatch(1, 1);
    expect(state.turn).toBe(0);
    expect(state.boards[0].cols.map((c) => c.length)).toEqual(state.boards[1].cols.map((c) => c.length));
    expect(state.boards[0].stock.length).toBe(state.boards[1].stock.length);
  });

  it("alternates turns and keeps the turn when the opponent is stuck", () => {
    const state = match([board({ stock: [card(0, 1, false)] }), board({ stock: [card(1, 2, false)] })]);
    expect(applyAction(state, 0, { type: "draw" })).toBe(true);
    expect(state.turn).toBe(1);

    const blocked = match([board({ stock: [card(0, 1, false)] }), board()]);
    resolveTurn(blocked, 0);
    expect(blocked.turn).toBe(0); // opponent has no moves, seat 0 continues
  });

  it("ends when a seat completes the foundations", () => {
    const done = board({
      found: [
        Array.from({ length: 13 }, () => card(0, 1)),
        Array.from({ length: 13 }, () => card(1, 1)),
        Array.from({ length: 13 }, () => card(2, 1)),
        Array.from({ length: 13 }, () => card(3, 1)),
      ],
    });
    const state = match([done, board({ stock: [card(0, 1, false)] })]);
    resolveTurn(state, 0);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
    expect(foundTotal(done)).toBe(52);
  });

  it("compares foundations when both seats are stuck", () => {
    const left = board({ found: [[card(0, 1)], [], [], []] });
    const right = board({ found: [[card(1, 1)], [card(1, 2)], [], []] });
    const state = match([left, right]);
    resolveTurn(state, 0);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(1);

    const tied = match([board(), board()]);
    resolveTurn(tied, 0);
    expect(tied.winner).toBe("draw");
  });

  it("gives the bot and the hint a legal suggestion", () => {
    const deal = makeSolvableDeal(11);
    const b = {
      cols: deal.cols.map((col) => col.map((c) => ({ ...c }))),
      stock: deal.stock.map((c) => ({ ...c })),
      waste: [],
      found: [[], [], [], []],
      passes: 0,
      moves: 0,
      stuck: false,
      wild: false,
    };
    const action = botChoose(b);
    expect(action).not.toBeNull();
    if (action) expect(applyBoardAction(b, action)).toBe(true);
    expect(findHint(b)).not.toBeNull();
  });
});
