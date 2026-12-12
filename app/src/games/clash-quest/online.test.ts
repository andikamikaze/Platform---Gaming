import { describe, expect, it } from "vitest";
import { GRID_SIZE, maxArmy, type TroopCard } from "./logic";
import {
  BATTLE_TICK_MS,
  ONLINE_SEED,
  applyOnline,
  battleView,
  createOnlineState,
  stepOnline,
  type OnlineClashAction,
  type OnlineClashState,
} from "./online";

function accept(
  state: OnlineClashState,
  seat: 0 | 1,
  action: OnlineClashAction,
): OnlineClashState {
  const result = applyOnline(state, seat, action);
  expect(result.error).toBeUndefined();
  return result.state;
}

function withArmy(
  seat: 0 | 1,
  cards: TroopCard[],
  state = createOnlineState(),
): OnlineClashState {
  state.seats[seat].grid = Array.from({ length: GRID_SIZE }, (_, index) => cards[index] ?? null);
  return state;
}

describe("clash-quest online rules", () => {
  it("seeds both seats from the shared level", () => {
    const state = createOnlineState(1, ONLINE_SEED);
    expect(state.seats[0].grid).toEqual(state.seats[1].grid);
    expect(state.seats[0].phase).toBe("deploy");
    expect(state.over).toBe(false);
    expect(state.seats[0].grid.filter(Boolean).length).toBeGreaterThan(0);
  });

  it("recruits deterministically from the seeded cursor", () => {
    const opening = createOnlineState(1, 42);
    const first = accept(opening, 0, { type: "recruit" });
    const second = accept(createOnlineState(1, 42), 0, { type: "recruit" });
    expect(first).toEqual(second);
    expect(first.seed).not.toBe(42);
    expect(first.seats[0].grid.filter(Boolean).length).toBeGreaterThan(
      opening.seats[0].grid.filter(Boolean).length,
    );
  });

  it("never overflows the grid when recruiting", () => {
    const state = withArmy(0, maxArmy());
    const seed = state.seed;
    const next = accept(state, 0, { type: "recruit" });
    expect(next.seats[0].grid.filter(Boolean)).toHaveLength(GRID_SIZE);
    expect(next.seed).toBe(seed);
  });

  it("keeps seat boards independent", () => {
    const state = createOnlineState();
    const rival = JSON.stringify(state.seats[1]);
    accept(state, 0, { type: "recruit" });
    expect(JSON.stringify(state.seats[1])).toBe(rival);
  });

  it("merges matching troops and keeps the combo inside the 3s window", () => {
    let state = createOnlineState();
    state.seats[0].grid = [
      { type: "barbarian", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "archer", tier: 1 },
      ...Array.from({ length: GRID_SIZE - 4 }, () => null),
    ];
    state = accept(state, 0, { type: "tap", index: 0 });
    expect(state.seats[0].selected).toBe(0);
    state = accept(state, 0, { type: "tap", index: 1 });
    expect(state.seats[0].grid[1]).toEqual({ type: "barbarian", tier: 2 });
    expect(state.seats[0].combo).toBe(1);

    state = stepOnline(state, 1000);
    state = accept(state, 0, { type: "tap", index: 2 });
    state = accept(state, 0, { type: "tap", index: 3 });
    expect(state.seats[0].combo).toBe(2);

    state = stepOnline(state, 4000);
    state.seats[0].grid[4] = { type: "wizard", tier: 1 };
    state.seats[0].grid[5] = { type: "wizard", tier: 1 };
    state = accept(state, 0, { type: "tap", index: 4 });
    state = accept(state, 0, { type: "tap", index: 5 });
    expect(state.seats[0].combo).toBe(1);
  });

  it("moves or swaps when troops do not match", () => {
    let state = createOnlineState();
    state.seats[0].grid = [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      ...Array.from({ length: GRID_SIZE - 2 }, () => null),
    ];
    state = accept(state, 0, { type: "tap", index: 0 });
    state = accept(state, 0, { type: "tap", index: 1 });
    expect(state.seats[0].grid[0]).toEqual({ type: "archer", tier: 2 });
    expect(state.seats[0].grid[1]).toEqual({ type: "barbarian", tier: 1 });
  });

  it("rejects invalid slots and actions after the battle starts", () => {
    const state = createOnlineState();
    const invalid = applyOnline(state, 0, { type: "tap", index: GRID_SIZE });
    expect(invalid.error).toBeDefined();
    expect(invalid.state).toBe(state);

    const battling = accept(state, 0, { type: "battle" });
    expect(battling.seats[0].phase).toBe("battle");
    const late = applyOnline(battling, 0, { type: "recruit" });
    expect(late.error).toBeDefined();
    expect(late.state).toBe(battling);
  });

  it("starts a battle only when the seat has an army", () => {
    const state = createOnlineState();
    state.seats[0].grid = Array.from({ length: GRID_SIZE }, () => null);
    const result = applyOnline(state, 0, { type: "battle" });
    expect(result.error).toBeDefined();
    expect(result.state.seats[0].battle).toBeNull();
  });

  it("exposes no battle view before the battle starts", () => {
    const state = createOnlineState();
    expect(battleView(state, 0)).toBeNull();
    expect(battleView(state, 2)).toBeNull();
  });

  it("steps battles on the fixed 250ms tick", () => {
    let state = withArmy(0, maxArmy());
    state = accept(state, 0, { type: "battle" });
    state = stepOnline(state, 100);
    expect(state.seats[0].battle?.ticks).toBe(0);
    state = stepOnline(state, BATTLE_TICK_MS - 100);
    expect(state.seats[0].battle?.ticks).toBe(1);
    const view = battleView(state, 0);
    expect(view?.enemy.some((unit) => unit.hp < unit.maxHp)).toBe(true);
  });

  it("settles the first winner and records the score", () => {
    let state = withArmy(0, maxArmy());
    state = withArmy(1, maxArmy(), state);
    state = accept(state, 0, { type: "battle" });
    state = accept(state, 1, { type: "battle" });
    for (let step = 0; step < 400 && !state.over; step += 1) {
      state = stepOnline(state, BATTLE_TICK_MS);
    }
    expect(state.over).toBe(true);
    expect(state.winner).toBe(0);
    expect(state.scores).toEqual([1, 0]);
  });

  it("rematches only after the match and keeps the score", () => {
    const state = createOnlineState();
    const early = applyOnline(state, 0, { type: "rematch" });
    expect(early.error).toBeDefined();

    const finished: OnlineClashState = { ...state, over: true, winner: 1, scores: [0, 1] };
    const next = accept(finished, 0, { type: "rematch" });
    expect(next.over).toBe(false);
    expect(next.round).toBe(2);
    expect(next.scores).toEqual([0, 1]);
    expect(next.seats[0].phase).toBe("deploy");
  });

  it("does not mutate the incoming state", () => {
    const state = createOnlineState();
    const snapshot = JSON.stringify(state);
    accept(state, 0, { type: "tap", index: 0 });
    stepOnline(state, BATTLE_TICK_MS);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("ignores non-positive or non-finite deltas", () => {
    const state = createOnlineState();
    expect(stepOnline(state, 0)).toBe(state);
    expect(stepOnline(state, -16)).toBe(state);
    expect(stepOnline(state, Number.NaN)).toBe(state);
  });
});
