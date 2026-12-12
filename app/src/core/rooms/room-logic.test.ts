import { describe, expect, it } from "vitest";
import {
  PRESENCE_TIMEOUT_MS,
  activePlayers,
  canSendAction,
  checkJoin,
  isValidRoomCode,
  makeRoomCode,
  nextFreeSeat,
  normalizeRoomCode,
  rotateSeats,
} from "./room-logic";
import type { RoomData, RoomPlayer, SeatIndex } from "./types";

function player(uid: string, seat: SeatIndex, lastSeen = 1000): RoomPlayer {
  return {
    uid,
    name: uid,
    seat,
    role: seat === 0 ? "host" : "guest",
    joinedAt: 0,
    lastSeen,
  };
}

function room(players: Record<string, RoomPlayer>, maxPlayers = 4): RoomData {
  return {
    code: "ABCD23",
    gameId: "test",
    hostUid: "host",
    mode: "room",
    status: "waiting",
    maxPlayers,
    players,
    state: null,
    stateVersion: 0,
    createdAt: 0,
    updatedAt: 0,
  };
}

describe("room codes", () => {
  it("normalizes user input to six characters", () => {
    expect(normalizeRoomCode(" ab-c d2 3xyz ")).toBe("ABCD23");
  });

  it("accepts only the unambiguous alphabet", () => {
    expect(isValidRoomCode("ABCD23")).toBe(true);
    expect(isValidRoomCode("ABCD1O")).toBe(false);
    expect(isValidRoomCode("ABC")).toBe(false);
  });

  it("builds codes from the injected RNG", () => {
    expect(makeRoomCode(() => 0)).toBe("AAAAAA");
    expect(makeRoomCode(() => 0.999999)).toBe("999999");
    expect(makeRoomCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe("seats and presence", () => {
  it("finds the lowest free seat and reclaims stale ones", () => {
    const now = Date.now();
    expect(nextFreeSeat({ a: player("a", 0, now), b: player("b", 2, now) }, now)).toBe(1);
    expect(nextFreeSeat({}, now)).toBe(0);
    expect(
      nextFreeSeat(
        { a: player("a", 0, now), b: player("b", 1, now), c: player("c", 2, now), d: player("d", 3, now) },
        now,
      ),
    ).toBeNull();
    expect(nextFreeSeat({ a: player("a", 0, now - PRESENCE_TIMEOUT_MS - 1) }, now)).toBe(0);
  });

  it("filters stale players and sorts by seat", () => {
    const now = 100_000;
    const players = {
      stale: player("stale", 2, now - PRESENCE_TIMEOUT_MS - 1),
      second: player("second", 2, now - 1000),
      first: player("first", 0, now - 1000),
    };
    expect(activePlayers(players, now).map((entry) => entry.uid)).toEqual(["first", "second"]);
  });

  it("rejects joins into a full room", () => {
    const now = Date.now();
    const full = room({
      a: player("a", 0, now),
      b: player("b", 1, now),
      c: player("c", 2, now),
      d: player("d", 3, now),
    });
    expect(checkJoin(full, "new", now)).toEqual({ ok: false, reason: "Room penuh." });
    expect(checkJoin(null, "new").ok).toBe(false);
  });

  it("reuses the seat of an existing player", () => {
    const now = Date.now();
    const existing = room({ a: player("a", 0, now), b: player("b", 1, now) });
    expect(checkJoin(existing, "b", now)).toEqual({ ok: true, seat: 1 });
    expect(checkJoin(existing, "new", now)).toEqual({ ok: true, seat: 2 });
  });

  it("only lets active players send actions", () => {
    const now = 100_000;
    const active = room({ a: player("a", 0, now) });
    expect(canSendAction(active, "a", now)).toBe(true);
    expect(canSendAction(active, "ghost", now)).toBe(false);
    expect(canSendAction(room({ a: player("a", 0, now - PRESENCE_TIMEOUT_MS - 1) }), "a", now)).toBe(false);
  });
});

describe("rotateSeats", () => {
  it("swaps the two seats of a 2P room", () => {
    const now = 100_000;
    expect(rotateSeats([player("a", 0, now), player("b", 1, now)], now)).toEqual([
      { uid: "a", seat: 1 },
      { uid: "b", seat: 0 },
    ]);
  });

  it("rotates and wraps for 4P", () => {
    const now = 100_000;
    const seats = rotateSeats(
      [player("a", 0, now), player("b", 1, now), player("c", 2, now), player("d", 3, now)],
      now,
    );
    expect(seats).toEqual([
      { uid: "a", seat: 1 },
      { uid: "b", seat: 2 },
      { uid: "c", seat: 3 },
      { uid: "d", seat: 0 },
    ]);
  });

  it("needs at least two active players and ignores stale seats", () => {
    const now = 100_000;
    expect(rotateSeats([player("solo", 0, now)], now)).toEqual([]);
    expect(
      rotateSeats([player("a", 0, now), player("ghost", 1, now - PRESENCE_TIMEOUT_MS - 1)], now),
    ).toEqual([]);
  });
});
