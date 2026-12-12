/*
 * Pure online Clash Royale rules: symmetric setup, seat-owned deploys, seeded
 * determinism, snapshot round-trips and match settlement. No transport here.
 */
import { describe, expect, it } from "vitest";
import { CARDS, MAX_ELIXIR, RIVER_Y, W, type MatchState } from "./logic";
import {
  ONLINE_SEED,
  applyOnlineAction,
  createOnlineState,
  deserializeOnlineState,
  isOnlineAction,
  serializeOnlineState,
  stepOnline,
  type ClashOnlineState,
} from "./online";

const TOP_Y = 200;
const BOTTOM_Y = RIVER_Y + 200;

function cardAt(hand: readonly string[], offset = 0): string {
  const id = hand[offset];
  if (!id) throw new Error("hand is empty");
  return id;
}

function troopIn(hand: readonly string[]): string {
  const id = hand.find((card) => CARDS[card]?.type === "troop");
  if (!id) throw new Error("hand has no troop");
  return id;
}

function missingFrom(hand: readonly string[]): string {
  const id = Object.keys(CARDS).find((card) => !hand.includes(card));
  if (!id) throw new Error("every card is in hand");
  return id;
}

function towersOf(state: ClashOnlineState, side: "player" | "enemy"): Array<[string, number]> {
  return state.match.towers
    .filter((tower) => tower.side === side)
    .map((tower) => [tower.kind, tower.maxHp]);
}

describe("clash-royale online state", () => {
  it("builds the same symmetric arena for the same seed", () => {
    const a = createOnlineState(ONLINE_SEED);
    const b = createOnlineState(ONLINE_SEED);
    expect(serializeOnlineState(a)).toEqual(serializeOnlineState(b));
    expect(towersOf(a, "player")).toEqual(towersOf(a, "enemy"));
    expect(a.match.elixir).toBe(a.match.botElixir);
    expect(a.match.botEnabled).toBe(false);
    expect(serializeOnlineState(createOnlineState(1))).not.toEqual(
      serializeOnlineState(createOnlineState(2)),
    );
  });

  it("spends each seat's own elixir and cycles its own hand", () => {
    const state = createOnlineState(11);
    state.match.elixir = MAX_ELIXIR;
    const playerCard = cardAt(state.match.hand);
    const playerCost = CARDS[playerCard]?.cost ?? 0;
    expect(applyOnlineAction(state, 0, { cardId: playerCard, x: W / 2, y: BOTTOM_Y }).error).toBeUndefined();
    expect(state.match.elixir).toBe(MAX_ELIXIR - playerCost);
    expect(state.match.botElixir).toBe(5);

    state.match.botElixir = MAX_ELIXIR;
    const enemyCard = cardAt(state.match.botHand);
    const enemyCost = CARDS[enemyCard]?.cost ?? 0;
    expect(applyOnlineAction(state, 1, { cardId: enemyCard, x: W / 2, y: TOP_Y }).error).toBeUndefined();
    expect(state.match.botElixir).toBe(MAX_ELIXIR - enemyCost);
  });

  it("rejects unknown seats, cards outside the hand, wrong halves and bad coordinates", () => {
    const state = createOnlineState(3);
    state.match.elixir = MAX_ELIXIR;
    state.match.hand[0] = "knight";
    const before = JSON.stringify(serializeOnlineState(state));

    expect(applyOnlineAction(state, 9, { cardId: "knight", x: W / 2, y: BOTTOM_Y }).error).toBeTruthy();
    expect(
      applyOnlineAction(state, 0, { cardId: missingFrom(state.match.hand), x: W / 2, y: BOTTOM_Y }).error,
    ).toBeTruthy();
    expect(applyOnlineAction(state, 0, { cardId: "knight", x: W / 2, y: TOP_Y }).error).toBeTruthy();
    expect(
      applyOnlineAction(state, 0, { cardId: "knight", x: Number.NaN, y: BOTTOM_Y }).error,
    ).toBeTruthy();
    expect(JSON.stringify(serializeOnlineState(state))).toBe(before);

    expect(isOnlineAction({ cardId: "knight", x: 1, y: 2 })).toBe(true);
    expect(isOnlineAction({ cardId: 5, x: 1, y: 2 })).toBe(false);
    expect(isOnlineAction(null)).toBe(false);
  });

  it("keeps the bot idle and is deterministic for the same seed", () => {
    const a = createOnlineState(5);
    const b = createOnlineState(5);
    const startTime = a.match.timeLeft;
    for (let i = 0; i < 120; i += 1) {
      stepOnline(a, [], 16);
      stepOnline(b, [], 16);
    }
    expect(a.match.units).toHaveLength(0);
    expect(a.match.buildings).toHaveLength(0);
    expect(a.tick).toBeGreaterThan(0);
    expect(a.match.timeLeft).toBeLessThan(startTime);
    expect(serializeOnlineState(a)).toEqual(serializeOnlineState(b));
  });

  it("round-trips snapshots and keeps the seeded RNG cursor", () => {
    const state = createOnlineState(9);
    state.match.elixir = MAX_ELIXIR;
    applyOnlineAction(state, 0, { cardId: troopIn(state.match.hand), x: W / 2, y: BOTTOM_Y });
    for (let i = 0; i < 30; i += 1) stepOnline(state, [], 16);

    const wire = serializeOnlineState(state);
    expect("random" in wire.match).toBe(false);
    const clone = deserializeOnlineState(wire);
    expect(serializeOnlineState(clone)).toEqual(wire);

    for (let i = 0; i < 30; i += 1) {
      stepOnline(state, [], 16);
      stepOnline(clone, [], 16);
    }
    expect(serializeOnlineState(clone)).toEqual(serializeOnlineState(state));
  });

  it("falls back to a fresh arena on malformed snapshots", () => {
    const bad: unknown[] = [null, 42, "nope", {}, { seed: 1 }, { match: { phase: "play" } }];
    for (const data of bad) {
      const state = deserializeOnlineState(data);
      expect(state.match.phase).toBe("play");
      expect(state.match.towers).toHaveLength(6);
    }
  });

  it("settles the winner when the clock ends and freezes afterwards", () => {
    const state = createOnlineState(4);
    state.match.crowns.player = 1;
    state.match.timeLeft = 0.001;
    stepOnline(state, [], 20);
    expect(state.over).toBe(true);
    expect(state.winner).toBe("player");

    const tick = state.tick;
    const match: MatchState = state.match;
    stepOnline(state, [], 20);
    expect(state.tick).toBe(tick);
    expect(state.match).toBe(match);
  });
});
