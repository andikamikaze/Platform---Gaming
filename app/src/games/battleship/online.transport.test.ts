/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * BattleOnline controller, so host authority, guest intents, secret replay on
 * reconnect and state redaction are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { BOARD_SIZE, fleetGrid, type BattleshipState, type Side } from "./logic";
import type { OnlineBattleAction } from "./online";
import { BattleOnline } from "./online-controller";
import { BattleshipSession } from "./session";

/** Constant RNG: placement falls back to the first legal scan and the host starts the battle. */
const fixedRandom = (): number => 0.25;

function setup() {
  const pair = createTestRoomPair<BattleshipState, OnlineBattleAction>({ gameId: "battleship" });
  const hostSession = new BattleshipSession({}, fixedRandom);
  const guestSession = new BattleshipSession({}, fixedRandom);
  const host = new BattleOnline(pair.host, hostSession);
  const guest = new BattleOnline(pair.guest, guestSession);
  hostSession.startOnline();
  return { pair, host, guest, hostSession, guestSession };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Deploys both fleets and readies both seats through the public controller actions. */
function enterBattle(host: BattleOnline, guest: BattleOnline): void {
  host.send({ type: "auto" });
  guest.send({ type: "auto" });
  host.send({ type: "ready" });
  guest.send({ type: "ready" });
}

function waterCell(state: BattleshipState, side: Side): [number, number] {
  const grid = fleetGrid(state.players[side]);
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const mined = state.players[side].mines.some(([r, c]) => r === row && c === col);
      if ((grid[row]?.[col] ?? -1) < 0 && !mined) return [row, col];
    }
  }
  throw new Error("no water cell left");
}

function shipCell(state: BattleshipState, defender: Side, attacker: Side): [number, number] {
  const shots = state.players[attacker].shots;
  for (const ship of state.players[defender].ships) {
    for (const [row, col] of ship.cells ?? []) {
      if (!shots[`${row},${col}`]) return [row, col];
    }
  }
  throw new Error("no unshot ship cell left");
}

describe("battleship online transport", () => {
  it("applies a guest intent on the host and keeps both seats in sync", () => {
    const { host, guest, hostSession, guestSession } = setup();

    guest.send({ type: "auto" });
    expect(hostSession.state.players[1].ships.every((ship) => ship.cells !== null)).toBe(true);
    expect(guestSession.state.players[1]).toEqual(hostSession.state.players[1]);

    host.send({ type: "auto" });
    guest.send({ type: "ready" });
    host.send({ type: "ready" });

    expect(hostSession.state.phase).toBe("battle");
    expect(guestSession.state.phase).toBe("battle");
    expect(guestSession.state.turn).toBe(hostSession.state.turn);
    expect(guestSession.state.players[1]).toEqual(hostSession.state.players[1]);
  });

  it("rejects an out-of-turn guest intent without changing the host state", () => {
    const { host, guest, hostSession } = setup();
    enterBattle(host, guest);
    expect(hostSession.state.turn).toBe(0);

    const before = JSON.stringify(hostSession.state);
    guest.send({ type: "fire", row: 0, col: 0 });
    expect(JSON.stringify(hostSession.state)).toBe(before);
  });

  it("reconnects mid-match with the latest state and replays the guest secret", async () => {
    const { pair, host, guest, hostSession } = setup();
    enterBattle(host, guest);

    guest.destroy();
    pair.disconnectGuest();
    const [firstRow, firstCol] = shipCell(hostSession.state, 1, 0);
    host.send({ type: "fire", row: firstRow, col: firstCol });
    const [secondRow, secondCol] = shipCell(hostSession.state, 1, 0);
    host.send({ type: "fire", row: secondRow, col: secondCol });
    const latest = hostSession.state;
    expect(latest.players[1].ships.some((ship) => ship.hits > 0)).toBe(true);

    const guestRoom = pair.reconnectGuest();
    const guestSession = new BattleshipSession({}, fixedRandom);
    const reconnected = new BattleOnline(guestRoom, guestSession);
    expect(reconnected.seat).toBe(1);
    await tick();

    expect(guestSession.state.phase).toBe(latest.phase);
    expect(guestSession.state.turn).toBe(latest.turn);
    expect(guestSession.state.ev.id).toBe(latest.ev.id);
    // Secret replay: the guest recovered its own fleet, not the host's.
    expect(guestSession.state.players[1]).toEqual(latest.players[1]);
    expect(guestSession.state.players[1].ships.some((ship) => ship.hits > 0)).toBe(true);
  });

  it("publishes a redacted state without either seat's private fleet or intel", () => {
    const { pair, host, guest, hostSession } = setup();
    enterBattle(host, guest);

    // Give both seats private battle data: hits on the enemy fleet and radar intel.
    const [hitRow, hitCol] = shipCell(hostSession.state, 1, 0);
    host.send({ type: "fire", row: hitRow, col: hitCol });
    const [missRow, missCol] = waterCell(hostSession.state, 1);
    host.send({ type: "fire", row: missRow, col: missCol });
    const [guestHitRow, guestHitCol] = shipCell(hostSession.state, 0, 1);
    guest.send({ type: "fire", row: guestHitRow, col: guestHitCol });
    guest.send({ type: "radar", row: 0, col: 0 });

    const full = hostSession.state;
    const published = pair.state();
    expect(published).not.toBeNull();
    if (!published) throw new Error("host has not published a state");

    // Exactly the fields redactBattleState hides: fleets, mines, money, shots and scans.
    for (const seat of [0, 1] as const) {
      expect(published.players[seat].ships).toEqual([]);
      expect(published.players[seat].mines).toEqual([]);
      expect(published.players[seat].money).toBe(0);
      expect(published.players[seat].shots).toEqual({});
      expect(published.players[seat].scans).toEqual({});
    }

    // Sanity: the host really holds that private data before redaction.
    expect(full.players[0].ships.some((ship) => ship.cells !== null)).toBe(true);
    expect(full.players[1].ships.some((ship) => ship.cells !== null)).toBe(true);
    expect(full.players[0].shots).not.toEqual({});
    expect(full.players[1].shots).not.toEqual({});
    expect(full.players[1].scans).not.toEqual({});
    expect(full.players[0].money).not.toBe(0);
    expect(full.players[1].money).not.toBe(0);
  });
});
