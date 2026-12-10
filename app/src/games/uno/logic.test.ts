import { describe, expect, it } from "vitest";
import {
  COLORS,
  type UnoCard,
  type UnoState,
  aiColorChoice,
  aiPick,
  applyDraw,
  applyPlay,
  canPlay,
  cardLabel,
  checkStalemate,
  createRound,
  generateDeal,
  makeDeck,
  mulberry32,
  playOutRound,
  topCard,
} from "./logic";
import { levelConfig } from "./levels";

function card(color: UnoCard["color"], kind: UnoCard["kind"], rank?: number): UnoCard {
  return rank === undefined ? { color, kind } : { color, kind, rank };
}

/** Small deterministic table used by the rule tests. */
function table(overrides: Partial<UnoState> = {}): UnoState {
  return {
    nPlayers: 2,
    players: [
      { name: "You", ai: false, hand: [card("red", "num", 5)], calledUno: false },
      { name: "Bot", ai: true, hand: [card("blue", "num", 2)], calledUno: false },
    ],
    deck: [card("green", "num", 9), card("yellow", "skip")],
    discard: [card("red", "num", 3)],
    turn: 0,
    dir: 1,
    currentColor: "red",
    phase: "play",
    winner: null,
    winReason: null,
    skill: 1,
    starter: 0,
    cheated: false,
    lastAction: "",
    ...overrides,
  };
}

describe("uno deck and deal", () => {
  it("builds the standard 108-card deck", () => {
    const deck = makeDeck();
    expect(deck).toHaveLength(108);
    expect(deck.filter((entry) => entry.kind === "wild")).toHaveLength(4);
    expect(deck.filter((entry) => entry.kind === "wild4")).toHaveLength(4);
    for (const color of COLORS) {
      expect(deck.filter((entry) => entry.color === color)).toHaveLength(25);
    }
  });

  it("deals the same seeded round every time", () => {
    const first = generateDeal(1015709, 2);
    const second = generateDeal(1015709, 2);
    expect(first).toEqual(second);
    expect(first.hands.map((hand) => hand.length)).toEqual([7, 7]);
    expect(first.first.kind).toBe("num");
    expect(first.starter).toBeGreaterThanOrEqual(0);
    expect(first.starter).toBeLessThan(2);
    const cards: UnoCard[] = [...first.hands.flat(), first.first, ...first.deck];
    expect(cards).toHaveLength(108);
  });

  it("creates a round with named seats and a flipped discard", () => {
    const state = createRound({ seed: 42, nPlayers: 3, skill: 2 });
    expect(state.players.map((player) => player.name)).toEqual(["You", "Ada", "Ben"]);
    expect(state.players[0]?.ai).toBe(false);
    expect(state.players[1]?.ai).toBe(true);
    expect(state.discard).toHaveLength(1);
    expect(state.currentColor).not.toBe("wild");
    expect(state.turn).toBe(state.starter);
    expect(topCard(state)).toEqual(state.discard[0]);
  });

  it("keeps mulberry32 deterministic", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });
});

describe("uno matching and AI", () => {
  it("matches color, number, action symbol and wilds", () => {
    const top = card("red", "num", 5);
    expect(canPlay(card("red", "num", 9), top, "red")).toBe(true);
    expect(canPlay(card("blue", "num", 5), top, "red")).toBe(true);
    expect(canPlay(card("blue", "num", 4), top, "red")).toBe(false);
    expect(canPlay(card("blue", "skip"), card("red", "skip"), "red")).toBe(true);
    expect(canPlay(card("wild", "wild"), top, "green")).toBe(true);
  });

  it("holds the highest-value action when an opponent is close to winning", () => {
    const hand = [card("red", "num", 7), card("red", "draw2"), card("red", "skip")];
    const index = aiPick(hand, card("red", "num", 2), "red", 1, 2, () => 0.5);
    expect(hand[index]?.kind).toBe("draw2");
  });

  it("returns -1 when nothing is playable", () => {
    expect(aiPick([card("blue", "num", 2)], card("red", "num", 5), "red", 5, 1)).toBe(-1);
  });

  it("picks the dominant wild color and falls back to red", () => {
    expect(aiColorChoice([card("green", "num", 1), card("green", "skip"), card("blue", "num", 3)])).toBe(
      "green",
    );
    expect(aiColorChoice([card("wild", "wild")])).toBe("red");
  });
});

describe("uno round engine", () => {
  it("rejects cards that do not match", () => {
    const state = table({ players: [
      { name: "You", ai: false, hand: [card("blue", "num", 8)], calledUno: false },
      { name: "Bot", ai: true, hand: [], calledUno: false },
    ] });
    expect(applyPlay(state, 0, 0)).toBeNull();
  });

  it("plays a matching card, flips color and advances the turn", () => {
    const state = table();
    const next = applyPlay(state, 0, 0);
    expect(next).not.toBeNull();
    if (!next) return;
    expect(next.players[0]?.hand).toHaveLength(0);
    expect(next.phase).toBe("over");
    expect(next.winner).toBe(0);
    expect(next.winReason).toBe("shed");
  });

  it("makes skip act as skip and reverse flip direction", () => {
    const skip = table({
      players: [
        { name: "You", ai: false, hand: [card("red", "skip"), card("blue", "num", 1)], calledUno: false },
        { name: "Bot", ai: true, hand: [card("blue", "num", 2), card("green", "num", 3)], calledUno: false },
      ],
    });
    const skipped = applyPlay(skip, 0, 0);
    expect(skipped?.turn).toBe(0);
    expect(skipped?.lastAction).toContain("skipped");

    const reverse = table({
      nPlayers: 3,
      players: [
        { name: "You", ai: false, hand: [card("red", "rev"), card("blue", "num", 1)], calledUno: false },
        { name: "Ada", ai: true, hand: [card("blue", "num", 2)], calledUno: false },
        { name: "Ben", ai: true, hand: [card("green", "num", 3)], calledUno: false },
      ],
    });
    const reversed = applyPlay(reverse, 0, 0);
    expect(reversed?.dir).toBe(-1);
    expect(reversed?.turn).toBe(2);
  });

  it("deals the draw2 and wild4 penalties and skips the victim", () => {
    const draw2 = table({
      players: [
        { name: "You", ai: false, hand: [card("red", "draw2"), card("blue", "num", 1)], calledUno: false },
        { name: "Bot", ai: true, hand: [card("blue", "num", 2)], calledUno: false },
      ],
    });
    const afterDraw2 = applyPlay(draw2, 0, 0);
    expect(afterDraw2?.players[1]?.hand).toHaveLength(3);
    expect(afterDraw2?.turn).toBe(0);

    const wild4 = table({
      deck: [
        card("green", "num", 9),
        card("yellow", "skip"),
        card("blue", "num", 6),
        card("red", "num", 4),
      ],
      players: [
        { name: "You", ai: false, hand: [card("wild", "wild4"), card("blue", "num", 1)], calledUno: false },
        { name: "Bot", ai: true, hand: [card("blue", "num", 2)], calledUno: false },
      ],
    });
    const afterWild4 = applyPlay(wild4, 0, 0, { color: "green" });
    expect(afterWild4?.players[1]?.hand).toHaveLength(5);
    expect(afterWild4?.currentColor).toBe("green");
    expect(afterWild4?.turn).toBe(0);
  });

  it("auto-plays a drawn matching card and passes on a miss", () => {
    const hit = table({ deck: [card("green", "num", 9), card("red", "skip")] });
    const played = applyDraw(hit, 0);
    expect(played?.discard[played.discard.length - 1]).toEqual(card("red", "skip"));
    expect(played?.lastAction).toContain("drew & auto-played");

    const miss = table({
      discard: [card("red", "num", 3)],
      deck: [card("blue", "num", 8)],
    });
    const passed = applyDraw(miss, 0);
    expect(passed?.players[0]?.hand).toHaveLength(2);
    expect(passed?.turn).toBe(1);
  });

  it("ends a dry table with the fewest cards", () => {
    const state = table({
      deck: [],
      discard: [card("red", "num", 3)],
      players: [
        { name: "You", ai: false, hand: [card("blue", "num", 1), card("blue", "num", 2)], calledUno: false },
        { name: "Bot", ai: true, hand: [card("green", "num", 4)], calledUno: false },
      ],
    });
    const ended = checkStalemate(state);
    expect(ended.phase).toBe("over");
    expect(ended.winner).toBe(1);
    expect(ended.winReason).toBe("stalemate");
  });

  it("labels every card kind", () => {
    expect(cardLabel(card("red", "num", 7))).toBe("Red 7");
    expect(cardLabel(card("wild", "wild4"))).toBe("Wild Draw Four");
  });

  it("plays every campaign level to a terminal position deterministically", () => {
    for (const index of [1, 25, 50, 75, 100]) {
      const level = levelConfig(index);
      const first = playOutRound(level);
      const second = playOutRound(level);
      expect(first).toEqual(second);
      expect(first.over, `level ${index}`).toBe(true);
      expect(first.steps).toBeGreaterThan(0);
    }
  });
});
