import { describe, expect, it } from "vitest";
import {
  BlackjackEngine,
  CHIPS,
  MIN_BET,
  SHOE_DECKS,
  basicStrategy,
  cardKey,
  handValue,
  isBlackjack,
  mulberry32,
  makeDeck,
  playOutLevel,
  shoeFor,
  upValue,
  type BlackjackLevel,
  type Card,
} from "./logic";
import { levelConfig } from "./levels";

const card = (r: number, s = 0): Card => ({ r, s: s as Card["s"] });

function setup(level: Partial<BlackjackLevel> = {}): {
  engine: BlackjackEngine;
  queue: Array<() => void>;
  drain: () => void;
} {
  const queue: Array<() => void> = [];
  const engine = new BlackjackEngine({
    later: (_ms, fn) => {
      queue.push(fn);
    },
  });
  engine.load({
    num: 1,
    startBank: 200,
    target: 500,
    maxRounds: 20,
    seed: 7137,
    endless: false,
    ...level,
  });
  engine.begin();
  return { engine, queue, drain: () => queue.shift()?.() };
}

describe("blackjack rules", () => {
  it("counts aces as 11 while that does not bust", () => {
    expect(handValue([])).toEqual({ total: 0, soft: false });
    expect(handValue([card(14)])).toEqual({ total: 11, soft: true });
    expect(handValue([card(14), card(6)])).toEqual({ total: 17, soft: true });
    expect(handValue([card(14), card(6), card(10)])).toEqual({ total: 17, soft: false });
    expect(handValue([card(14), card(14), card(9)])).toEqual({ total: 21, soft: true });
    expect(handValue([card(14), card(14)])).toEqual({ total: 12, soft: true });
    expect(handValue([card(10), card(10), card(2)])).toEqual({ total: 22, soft: false });
    expect(handValue([card(11), card(12), card(13)])).toEqual({ total: 30, soft: false });
  });

  it("only calls a two-card 21 a blackjack", () => {
    expect(isBlackjack([card(14), card(13)])).toBe(true);
    expect(isBlackjack([card(7), card(7), card(7)])).toBe(false);
    expect(isBlackjack([card(14), card(5), card(5)])).toBe(false);
    expect(isBlackjack([])).toBe(false);
  });

  it("builds a deterministic 4-deck shoe per seed", () => {
    const first = shoeFor(7137);
    const second = shoeFor(7137);
    expect(first.map(cardKey)).toEqual(second.map(cardKey));
    expect(first).toHaveLength(SHOE_DECKS * 52);
    const counts = new Map<string, number>();
    for (const entry of first) counts.set(cardKey(entry), (counts.get(cardKey(entry)) ?? 0) + 1);
    for (const entry of makeDeck()) expect(counts.get(cardKey(entry))).toBe(SHOE_DECKS);
    expect(shoeFor(7138).map(cardKey)).not.toEqual(first.map(cardKey));
  });

  it("keeps mulberry32 deterministic", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const sequence = [a(), a(), a()];
    expect(sequence).toEqual([b(), b(), b()]);
    expect(sequence.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it("maps dealer up-cards to blackjack values", () => {
    expect(upValue(card(14))).toBe(11);
    expect(upValue(card(13))).toBe(10);
    expect(upValue(card(10))).toBe(10);
    expect(upValue(card(7))).toBe(7);
    expect(upValue(undefined)).toBe(10);
  });

  it("follows basic strategy for hard and soft hands", () => {
    const hard16 = [card(10), card(6)];
    expect(basicStrategy(hard16, 10, false)).toBe("hit");
    expect(basicStrategy(hard16, 6, false)).toBe("stand");
    expect(basicStrategy([card(10), card(2)], 4, false)).toBe("stand");
    expect(basicStrategy([card(10), card(2)], 2, false)).toBe("hit");
    expect(basicStrategy([card(5), card(6)], 10, true)).toBe("double");
    expect(basicStrategy([card(5), card(6)], 10, false)).toBe("hit");
    expect(basicStrategy([card(14), card(7)], 6, true)).toBe("double");
    expect(basicStrategy([card(14), card(7)], 9, true)).toBe("hit");
    expect(basicStrategy([card(14), card(7)], 2, false)).toBe("stand");
    expect(basicStrategy([card(14), card(8)], 6, true)).toBe("stand");
  });
});

describe("blackjack table engine", () => {
  it("only accepts real chips and deals with a minimum bet", () => {
    const { engine } = setup();
    const state = engine.state;
    expect(state).not.toBeNull();
    if (!state) return;
    expect(engine.placeChip(15)).toBe(false);
    expect(engine.deal()).toBe(false);
    expect(engine.placeChip(CHIPS[0])).toBe(true);
    expect(state.player.bet).toBe(MIN_BET);
    expect(engine.placeChip(CHIPS[3])).toBe(true);
    expect(state.player.bet).toBe(MIN_BET + 100);
    expect(engine.clearBet()).toBe(true);
    expect(state.player.bet).toBe(0);
    expect(engine.placeChip(CHIPS[1])).toBe(true);
    expect(engine.deal()).toBe(true);
    expect(state.roundsDealt).toBe(1);
    expect(state.player.cards).toHaveLength(2);
    expect(state.dealer.cards).toHaveLength(2);
    if (state.player.result === null) {
      expect(state.player.bank).toBe(200 - 25);
    } else {
      // A natural was settled immediately: the stake came back with a payout.
      expect(state.player.result.kind === "win" || state.player.result.kind === "push").toBe(true);
      expect(state.player.bank).toBeGreaterThanOrEqual(200 - 25);
    }
  });

  it("never lets a chip exceed the bankroll", () => {
    const { engine } = setup({ startBank: 20 });
    expect(engine.placeChip(CHIPS[0])).toBe(true);
    expect(engine.placeChip(CHIPS[1])).toBe(false);
    expect(engine.placeChip(CHIPS[0])).toBe(true);
    expect(engine.placeChip(CHIPS[0])).toBe(false);
  });

  it("rigs the next deal into a player blackjack", () => {
    const { engine } = setup();
    const state = engine.state;
    if (!state) throw new Error("no state");
    engine.setCheat("rig", true);
    expect(state.cheats.rig).toBe(true);
    engine.placeChip(CHIPS[0]);
    engine.deal();
    expect(isBlackjack(state.player.cards)).toBe(true);
    expect(state.player.cards[0]?.r).toBe(14);
    expect(state.cheats.rig).toBe(false);
    expect(state.cheatsUsed).toBe(true);
    const result = state.player.result;
    expect(result === null || result.kind === "win" || result.kind === "push").toBe(true);
    if (result?.kind === "win") expect(state.player.bank).toBe(215);
    if (result?.kind === "push") expect(state.player.bank).toBe(200);
  });

  it("doubles only with two cards and enough bank", () => {
    const { engine } = setup();
    const state = engine.state;
    if (!state) throw new Error("no state");
    state.phase = "player";
    state.turn = 0;
    state.player.cards = [card(5), card(6)];
    state.player.stake = 10;
    state.player.bank = 200;
    expect(engine.double()).toBe(true);
    expect(state.player.stake).toBe(20);
    expect(state.player.bank).toBe(190);
    expect(state.player.doubled).toBe(true);
    expect(state.player.done).toBe(true);
    expect(state.player.cards).toHaveLength(3);

    state.phase = "player";
    state.turn = 0;
    state.player.done = false;
    state.player.cards = [card(5), card(6), card(2)];
    expect(engine.double()).toBe(false);

    state.player.cards = [card(5), card(6)];
    state.player.bank = 5;
    state.player.stake = 10;
    expect(engine.double()).toBe(false);
  });

  it("rejects actions outside their phase", () => {
    const { engine } = setup();
    expect(engine.hit()).toBe(false);
    expect(engine.stand()).toBe(false);
    expect(engine.double()).toBe(false);
    expect(engine.placeChip(CHIPS[0])).toBe(true);
    engine.deal();
    expect(engine.placeChip(CHIPS[0])).toBe(false);
    expect(engine.clearBet()).toBe(false);
  });

  it("adds a cheat bankroll and revives a failed level", () => {
    const { engine } = setup();
    const state = engine.state;
    if (!state) throw new Error("no state");
    state.phase = "over";
    state.levelFailed = true;
    state.player.bank = 5;
    state.player.out = true;
    engine.addMoney();
    expect(state.player.bank).toBe(505);
    expect(state.phase).toBe("bet");
    expect(state.levelFailed).toBe(false);
    expect(state.cheatsUsed).toBe(true);
  });
});

describe("blackjack campaign playout", () => {
  it("runs a static level to a terminal state", () => {
    const playout = playOutLevel(levelConfig(1));
    expect(playout.over).toBe(true);
    expect(playout.rounds).toBeLessThanOrEqual(12);
    expect(playout.finalBank).toBeGreaterThanOrEqual(0);
  });

  it("runs endless generated levels to a terminal state", () => {
    for (const index of [101, 150, 500]) {
      const playout = playOutLevel(levelConfig(index));
      expect(playout.over, String(index)).toBe(true);
      expect(playout.rounds, String(index)).toBeLessThanOrEqual(levelConfig(index).maxRounds);
    }
  });
});
