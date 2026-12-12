/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * OnlineTurnRoom controller, so host authority, guest intents and reconnect
 * are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  applyOnlineChomp,
  createOnlineChompState,
  type OnlineChompAction,
  type OnlineChompState,
} from "./online";

const ROWS = 4;
const COLS = 6;

function setup() {
  const pair = createTestRoomPair<OnlineChompState, OnlineChompAction>({ gameId: "chomp" });
  const options = {
    createState: (round: number, scores: number[]) =>
      createOnlineChompState(ROWS, COLS, round, scores),
    apply: applyOnlineChomp,
    onChange: () => {},
    autoStart: false,
  };
  const host = new OnlineTurnRoom(pair.host, options);
  const guest = new OnlineTurnRoom(pair.guest, options);
  host.start();
  return { pair, host, guest };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("chomp online transport", () => {
  it("applies guest moves on the host and syncs both seats", () => {
    const { host, guest } = setup();

    host.send({ type: "bite", r: 3, c: 5 });
    expect(guest.state.widths[3]).toBe(5);
    expect(guest.state.turn).toBe(1);

    guest.send({ type: "bite", r: 3, c: 4 });
    expect(host.state.widths[3]).toBe(4);
    expect(guest.state.widths[3]).toBe(4);
    expect(host.state.turn).toBe(0);
  });

  it("rejects a guest intent that is out of turn or illegal", () => {
    const { host, guest } = setup();
    const before = JSON.stringify(host.state);

    // Out of turn: the host (seat 0) opens.
    guest.send({ type: "bite", r: 3, c: 5 });
    expect(JSON.stringify(host.state)).toBe(before);

    // Illegal: column 6 does not exist in the 6-wide row.
    host.send({ type: "bite", r: 3, c: 5 });
    const afterHost = JSON.stringify(host.state);
    guest.send({ type: "bite", r: 3, c: 6 });
    expect(JSON.stringify(host.state)).toBe(afterHost);
  });

  it("reconnects mid-match with the latest state and accepts the next move", async () => {
    const { pair, host, guest: connectedGuest } = setup();
    host.send({ type: "bite", r: 3, c: 5 });
    connectedGuest.send({ type: "bite", r: 3, c: 4 });

    pair.disconnectGuest();
    host.send({ type: "bite", r: 3, c: 3 });

    const guestRoom = pair.reconnectGuest();
    const guest = new OnlineTurnRoom(guestRoom, {
      createState: (round: number, scores: number[]) =>
        createOnlineChompState(ROWS, COLS, round, scores),
      apply: applyOnlineChomp,
      onChange: () => {},
    });
    await tick();
    expect(guest.state).toEqual(host.state);

    guest.send({ type: "bite", r: 3, c: 2 });
    expect(host.state.widths[3]).toBe(2);
  });
});
