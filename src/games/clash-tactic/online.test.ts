import { describe, expect, it } from "vitest";
import { makeUnit, seededRand } from "./logic";
import {
  ONLINE_BATTLE_SECONDS,
  ONLINE_DEPLOY_SECONDS,
  ONLINE_SEATS,
  type OnlineClashState,
  applyOnlineClash,
  createOnlineClashState,
  onlineOpponent,
  onlineStandings,
  stepOnlineClash,
} from "./online";

function setup(seatCount = 4): OnlineClashState {
  const roster = Array.from({ length: seatCount }, (_, index) => index);
  return createOnlineClashState(1, [0, 0, 0, 0], seededRand(11), 0, roster);
}

describe("clash-tactic online state", () => {
  it("creates four seats with seeded, serialisable shops", () => {
    const first = setup();
    const second = setup();
    expect(first.seats).toHaveLength(ONLINE_SEATS);
    expect(first.roster).toEqual([0, 1, 2, 3]);
    expect(first.phase).toBe("deploy");
    expect(first.timer).toBe(ONLINE_DEPLOY_SECONDS);
    expect(first.pairs).toEqual([
      [0, 1],
      [2, 3],
    ]);
    for (let seat = 0; seat < 4; seat += 1) {
      expect(first.seats[seat]?.player.shop).toHaveLength(3);
      expect(first.seats[seat]?.player.shop).toEqual(second.seats[seat]?.player.shop);
      expect(first.seats[seat]?.player.hp).toBe(30);
    }
    // The room codec stores state as JSON text, so the state must round-trip.
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it("deactivates seats above the lobby count", () => {
    const state = setup(2);
    expect(state.seats[0]?.player.alive).toBe(true);
    expect(state.seats[1]?.player.alive).toBe(true);
    expect(state.seats[2]?.player.alive).toBe(false);
    expect(state.seats[3]?.player.alive).toBe(false);
    expect(state.pairs).toEqual([[0, 1]]);
  });

  it("keeps gapped seat indices from the lobby roster", () => {
    const state = createOnlineClashState(1, [0, 0, 0, 0], seededRand(12), 2, [0, 2]);
    expect(state.roster).toEqual([0, 2]);
    expect(state.hostSeat).toBe(2);
    expect(state.seats[1]?.player.alive).toBe(false);
    expect(state.pairs).toEqual([[0, 2]]);
    expect(onlineStandings(state)).toBe("P1 30 · P3 30");
  });

  it("buys units and merges three identical picks", () => {
    const random = seededRand(21);
    let state = setup(2);
    const seat = state.seats[0];
    if (!seat) throw new Error("seat 0 missing");
    seat.player.shop = ["slinger", "slinger", "slinger"];
    seat.player.elixir = 10;
    for (const index of [0, 1, 2]) {
      const result = applyOnlineClash(state, 0, { type: "buy", index }, random);
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    const mine = state.seats[0];
    if (!mine) throw new Error("seat 0 missing");
    const owned = [...mine.player.board, ...mine.player.bench];
    expect(owned).toHaveLength(1);
    expect(owned[0]?.unit.level).toBe(2);
    expect(mine.player.elixir).toBe(7);
  });

  it("only lets the host advance the clock and only in the right phase", () => {
    const state = setup(4);
    const guestTick = applyOnlineClash(state, 1, { type: "tick", ms: 1000 }, seededRand(3));
    expect(guestTick.error).toBeDefined();
    expect(guestTick.state).toBe(state);

    const hostTick = applyOnlineClash(state, 0, { type: "tick", ms: 1000 }, seededRand(3));
    expect(hostTick.state.timer).toBeCloseTo(ONLINE_DEPLOY_SECONDS - 1);

    const battling: OnlineClashState = { ...state, phase: "battle", timer: 1 };
    const early = applyOnlineClash(battling, 0, { type: "buy", index: 0 }, seededRand(3));
    expect(early.error).toBe("Bukan fase deploy.");
  });

  it("lets an eliminated host keep advancing the clock", () => {
    const state = setup(2);
    const hostSeat = state.seats[0];
    if (!hostSeat) throw new Error("host seat missing");
    hostSeat.player.alive = false;
    hostSeat.player.hp = 0;
    const result = applyOnlineClash(state, 0, { type: "tick", ms: 1000 }, seededRand(9));
    expect(result.error).toBeUndefined();
    expect(result.state.timer).toBeCloseTo(ONLINE_DEPLOY_SECONDS - 1);
  });

  it("places, benches and sells a unit", () => {
    const random = seededRand(31);
    let state = setup(2);
    const seat = state.seats[0];
    if (!seat) throw new Error("seat 0 missing");
    seat.player.shop = ["wolf", null, null];
    seat.player.elixir = 5;
    state = applyOnlineClash(state, 0, { type: "buy", index: 0 }, random).state;
    const unit = state.seats[0]?.player.board[0]?.unit;
    if (!unit) throw new Error("bought unit missing");

    state = applyOnlineClash(state, 0, { type: "place", uid: unit.uid, x: 4, y: 5 }, random).state;
    expect(state.seats[0]?.player.board[0]).toMatchObject({ x: 4, y: 5 });

    state = applyOnlineClash(state, 0, { type: "bench", uid: unit.uid, slot: 2 }, random).state;
    expect(state.seats[0]?.player.bench[0]?.slot).toBe(2);
    expect(state.seats[0]?.player.board).toHaveLength(0);

    const elixir = state.seats[0]?.player.elixir ?? 0;
    state = applyOnlineClash(state, 0, { type: "sell", uid: unit.uid }, random).state;
    expect(state.seats[0]?.player.elixir).toBe(elixir + 2);
    expect(state.seats[0]?.player.bench).toHaveLength(0);
  });

  it("rejects deployment on the enemy rows", () => {
    const random = seededRand(32);
    let state = setup(2);
    const seat = state.seats[0];
    if (!seat) throw new Error("seat 0 missing");
    seat.player.shop = ["wolf", null, null];
    seat.player.elixir = 5;
    state = applyOnlineClash(state, 0, { type: "buy", index: 0 }, random).state;
    const unit = state.seats[0]?.player.board[0]?.unit;
    if (!unit) throw new Error("bought unit missing");
    const result = applyOnlineClash(state, 0, { type: "place", uid: unit.uid, x: 0, y: 0 }, random);
    expect(result.error).toBe("Deploy on your own rows.");
  });

  it("resolves the round's auto-battles when the deploy timer expires", () => {
    let state = setup(2);
    const mine = state.seats[0];
    const rival = state.seats[1];
    if (!mine || !rival) throw new Error("seats missing");
    mine.player.board.push({ x: 0, y: 5, unit: makeUnit("behemoth", 3, "a1") });
    rival.player.board.push({ x: 0, y: 2, unit: makeUnit("slinger", 1, "b1") });

    const result = applyOnlineClash(
      state,
      0,
      { type: "tick", ms: ONLINE_DEPLOY_SECONDS * 1000 },
      seededRand(4),
    );
    state = result.state;
    expect(result.error).toBeUndefined();
    expect(state.phase).toBe("battle");
    expect(state.timer).toBe(ONLINE_BATTLE_SECONDS);
    expect(state.lastBattles).toHaveLength(1);
    expect(state.lastBattles[0]?.winner).toBe(0);
    expect(state.seats[1]?.player.hp).toBeLessThan(30);
    expect(state.scores[0]).toBe(1);
  });

  it("ends the deploy phase when every seat is ready", () => {
    let state = setup(2);
    state = applyOnlineClash(state, 0, { type: "ready" }, seededRand(5)).state;
    expect(state.phase).toBe("deploy");
    state = applyOnlineClash(state, 1, { type: "ready" }, seededRand(5)).state;
    expect(state.phase).toBe("battle");
    expect(state.seats[0]?.ready).toBe(false);
    expect(applyOnlineClash(state, 0, { type: "buy", index: 0 }).error).toBe("Bukan fase deploy.");
  });

  it("carries the battle timer into the next deploy round with income", () => {
    const state: OnlineClashState = { ...setup(2), phase: "battle", timer: 0.5 };
    const next = stepOnlineClash(state, 1000, seededRand(6));
    expect(next.phase).toBe("deploy");
    expect(next.round).toBe(2);
    // The extra 500ms carries into the fresh deploy countdown.
    expect(next.timer).toBe(ONLINE_DEPLOY_SECONDS - 0.5);
    expect(next.seats[0]?.player.elixir).toBe(6);
    expect(next.seats[0]?.player.shop).toHaveLength(3);
  });

  it("stepping with no delta keeps the same state", () => {
    const state = setup(2);
    expect(stepOnlineClash(state, 0, seededRand(7))).toBe(state);
    expect(stepOnlineClash(state, -50, seededRand(7))).toBe(state);
  });

  it("eliminates a seat and declares the last one standing", () => {
    const state = setup(2);
    const mine = state.seats[0];
    const rival = state.seats[1];
    if (!mine || !rival) throw new Error("seats missing");
    rival.player.hp = 1;
    mine.player.board.push({ x: 0, y: 5, unit: makeUnit("behemoth", 3, "a1") });

    const result = applyOnlineClash(
      state,
      0,
      { type: "tick", ms: ONLINE_DEPLOY_SECONDS * 1000 },
      seededRand(4),
    );
    expect(result.state.over).toBe(true);
    expect(result.state.winner).toBe(0);
    expect(result.state.phase).toBe("over");
    expect(result.state.seats[1]?.player.alive).toBe(false);
  });

  it("rematches after the match is over and keeps the score", () => {
    const finished: OnlineClashState = {
      ...setup(2),
      over: true,
      phase: "over",
      winner: 0,
      round: 3,
      scores: [2, 1, 0, 0],
    };
    expect(applyOnlineClash(finished, 0, { type: "rematch" }).error).toBeUndefined();
    const result = applyOnlineClash(finished, 1, { type: "rematch" }, seededRand(8));
    expect(result.state.over).toBe(false);
    expect(result.state.round).toBe(4);
    expect(result.state.scores).toEqual([2, 1, 0, 0]);
    expect(result.state.seats[0]?.player.board).toHaveLength(0);
    expect(result.state.phase).toBe("deploy");
  });

  it("rejects a rematch while the match is still running", () => {
    expect(applyOnlineClash(setup(2), 0, { type: "rematch" }).error).toBe("Match masih berjalan.");
  });

  it("pairs every seat once per round and reports standings", () => {
    const state = setup(4);
    const seen = new Set<number>();
    for (const [a, b] of state.pairs) {
      seen.add(a);
      seen.add(b);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    expect(onlineOpponent(state, 0)).toBe(1);
    expect(onlineOpponent(state, 2)).toBe(3);
    expect(onlineStandings(state)).toBe("P1 30 · P2 30 · P3 30 · P4 30");
  });
});
