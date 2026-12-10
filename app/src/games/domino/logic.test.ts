import { describe, expect, it } from "vitest";
import {
  type DominoRound,
  SET_SIZE,
  bestMove,
  dealRound,
  drawAuto,
  finishRound,
  handPips,
  makeSet,
  mulberry32,
  objectiveMet,
  passTurn,
  pickBotMove,
  placeTile,
  playOutRound,
  playable,
  roundToFive,
} from "./logic";

function stateWith(overrides: Partial<DominoRound>): DominoRound {
  return { ...dealRound("block", { seed: 7, turn: 0 }), ...overrides };
}

describe("domino logic", () => {
  it("builds the 28-tile double-six set", () => {
    const set = makeSet();
    expect(set).toHaveLength(SET_SIZE);
    expect(new Set(set.map((tile) => `${tile.a}-${tile.b}`)).size).toBe(SET_SIZE);
    expect(set.reduce((sum, tile) => sum + tile.a + tile.b, 0)).toBe(168);
    for (const tile of set) expect(tile.a).toBeLessThanOrEqual(tile.b);
  });

  it("deals deterministically from a seed: 7 / 7 / 14 with no duplicates", () => {
    const first = dealRound("draw", { seed: 42 });
    const second = dealRound("draw", { seed: 42 });
    expect(first).toEqual(second);
    expect(first.hands[0]).toHaveLength(7);
    expect(first.hands[1]).toHaveLength(7);
    expect(first.boneyard).toHaveLength(14);
    const all = [...first.hands[0], ...first.hands[1], ...first.boneyard].map((tile) => `${tile.a}-${tile.b}`);
    expect(new Set(all).size).toBe(SET_SIZE);
    expect(dealRound("draw", { seed: 43 }).hands[0]).not.toEqual(first.hands[0]);
  });

  it("derives the opening seat from the seed when the turn is random", () => {
    const dealt = dealRound("draw", { seed: 123, turn: "random" });
    const expected = mulberry32(123 + 999)() < 0.5 ? 0 : 1;
    expect(dealt.turn).toBe(expected);
  });

  it("opens the chain with any tile, then enforces end matching", () => {
    const base = stateWith({
      hands: [
        [{ a: 2, b: 5 }, { a: 1, b: 1 }],
        [{ a: 5, b: 6 }],
      ],
      chain: [],
      leftEnd: null,
      rightEnd: null,
    });
    expect(playable(base, 0)).toHaveLength(2);
    expect(placeTile(base, 0, 0, "L").state).toBeNull();

    const opened = placeTile(base, 0, 0, "R");
    expect(opened.state).not.toBeNull();
    expect(opened.state?.leftEnd).toBe(2);
    expect(opened.state?.rightEnd).toBe(5);
    expect(opened.state?.hands[0]).toEqual([{ a: 1, b: 1 }]);
    expect(opened.state?.turn).toBe(1);

    const chained = opened.state;
    if (!chained) throw new Error("expected a chained state");
    expect(placeTile(chained, 1, 0, "L").state).toBeNull();
    const right = placeTile(chained, 1, 0, "R");
    expect(right.state?.rightEnd).toBe(6);
    expect(right.state?.chain.at(-1)).toEqual({ L: 5, R: 6 });
  });

  it("orients a tile placed on the left end", () => {
    const state = stateWith({
      hands: [[{ a: 2, b: 4 }], []],
      chain: [{ L: 2, R: 5 }],
      leftEnd: 2,
      rightEnd: 5,
    });
    const placed = placeTile(state, 0, 0, "L");
    expect(placed.state?.leftEnd).toBe(4);
    expect(placed.state?.chain[0]).toEqual({ L: 4, R: 2 });
    expect(placed.state?.rightEnd).toBe(5);
  });

  it("scores All Fives when the open ends total a multiple of five", () => {
    const state = stateWith({
      mode: "fives",
      hands: [[{ a: 4, b: 3 }], []],
      chain: [{ L: 2, R: 4 }],
      leftEnd: 2,
      rightEnd: 4,
    });
    const placed = placeTile(state, 0, 0, "R");
    expect(placed.gained).toBe(5);
    expect(placed.state?.score).toEqual([5, 0]);
    expect(placed.state?.roundPoints).toEqual([5, 0]);
  });

  it("draws until a tile fits (or the boneyard runs dry)", () => {
    const state = stateWith({
      mode: "draw",
      hands: [[{ a: 0, b: 0 }], []],
      chain: [{ L: 2, R: 3 }],
      leftEnd: 2,
      rightEnd: 3,
      boneyard: [{ a: 1, b: 1 }, { a: 2, b: 6 }],
    });
    const drawn = drawAuto(state, 0);
    expect(drawn.drew).toBe(2);
    expect(drawn.stuck).toBe(false);
    expect(drawn.state.hands[0]).toHaveLength(3);

    const dry = drawAuto({ ...state, boneyard: [{ a: 1, b: 1 }] }, 0);
    expect(dry.drew).toBe(1);
    expect(dry.stuck).toBe(true);
  });

  it("locks the round after two passes and awards it on pips", () => {
    const state = stateWith({
      hands: [[{ a: 6, b: 6 }], [{ a: 0, b: 4 }]],
      passes: 1,
      turn: 0,
    });
    const locked = passTurn(state);
    expect(locked.over).toBe(true);
    expect(locked.winner).toBe(1);
    expect(locked.locked).toBe(true);
    expect(locked.endInfo?.kind).toBe("locked");
    expect(locked.endInfo?.pips).toEqual([12, 4]);
  });

  it("awards rounded opponent pips to the All Fives round winner", () => {
    const state = stateWith({
      mode: "fives",
      hands: [[], [{ a: 3, b: 4 }]],
      score: [10, 0],
      roundPoints: [10, 0],
    });
    const finished = finishRound(state, 0, "domino");
    expect(finished.endInfo?.gained).toBe(5);
    expect(finished.score[0]).toBe(15);
    expect(finished.roundPoints[0]).toBe(15);
  });

  it("checks campaign objectives against the end result", () => {
    const state = stateWith({ hands: [[{ a: 1, b: 2 }], [{ a: 6, b: 6 }]] });
    const ended = finishRound(state, 0, "domino");
    expect(objectiveMet(ended, { type: "win" }, 0)).toBe(true);
    expect(objectiveMet(ended, { type: "win" }, 1)).toBe(false);
    expect(objectiveMet(ended, { type: "win_margin", margin: 9 }, 0)).toBe(true);
    expect(objectiveMet(ended, { type: "win_margin", margin: 10 }, 0)).toBe(false);
    expect(objectiveMet({ ...ended, roundPoints: [15, 0] }, { type: "score_round", points: 15 }, 0)).toBe(true);
    expect(objectiveMet({ ...ended, roundPoints: [10, 0] }, { type: "score_round", points: 15 }, 0)).toBe(false);
  });

  it("picks the highest-value move for the bot and the hint", () => {
    const state = stateWith({
      mode: "fives",
      hands: [[{ a: 4, b: 3 }, { a: 2, b: 0 }], []],
      chain: [{ L: 2, R: 4 }],
      leftEnd: 2,
      rightEnd: 4,
    });
    expect(bestMove(state, 0)).toEqual({ side: "R", tileIdx: 0 });
    // Easy with random()=0 takes the first legal move; hard always plays best.
    expect(pickBotMove(state, 0, () => 0)).toEqual(playable(state, 0)[0]);
    expect(pickBotMove({ ...state, ai: "hard" }, 0, () => 0)).toEqual(bestMove(state, 0));
  });

  it("plays a full seeded round to a terminal position", () => {
    for (const mode of ["draw", "block", "fives"] as const) {
      const playout = playOutRound({ mode, seed: 1001, turn: 0, ai: "normal" });
      expect(playout.over, mode).toBe(true);
      expect(playout.plies, mode).toBeGreaterThan(0);
      expect(playout.plies, mode).toBeLessThan(400);
      expect(playout.remaining[0] + playout.remaining[1], mode).toBeLessThanOrEqual(14);
    }
  });

  it("rounds scores to fives and sums hand pips", () => {
    expect(roundToFive(7)).toBe(5);
    expect(roundToFive(8)).toBe(10);
    expect(roundToFive(2)).toBe(0);
    expect(roundToFive(5)).toBe(5);
    expect(handPips([{ a: 1, b: 2 }, { a: 6, b: 6 }])).toBe(15);
  });
});
