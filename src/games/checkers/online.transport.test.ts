/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * OnlineTurnRoom controller, so host authority, guest intents and reconnect
 * are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  applyOnlineCheckers,
  createOnlineCheckersState,
  type OnlineCheckersAction,
  type OnlineCheckersState,
} from "./online";

function setup() {
  const pair = createTestRoomPair<OnlineCheckersState, OnlineCheckersAction>({
    gameId: "checkers",
  });
  const options = {
    createState: createOnlineCheckersState,
    apply: applyOnlineCheckers,
    onChange: () => {},
    autoStart: false,
  };
  const host = new OnlineTurnRoom(pair.host, options);
  const guest = new OnlineTurnRoom(pair.guest, options);
  host.start();
  return { pair, host, guest };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("checkers online transport", () => {
  it("applies guest moves on the host and syncs both seats", () => {
    const { host, guest } = setup();

    // Red (seat 0) opens: row 5 col 0 -> row 4 col 1.
    host.send({ type: "step", f: 40, t: 33 });
    expect(guest.state.game.board[40]).toBeNull();
    expect(guest.state.game.board[33]).toBe("r");
    expect(guest.state.turn).toBe(1);
    expect(guest.state).toEqual(host.state);

    // Black (seat 1) answers: row 2 col 1 -> row 3 col 0.
    guest.send({ type: "step", f: 17, t: 24 });
    expect(host.state.game.board[17]).toBeNull();
    expect(host.state.game.board[24]).toBe("b");
    expect(guest.state.game.board[24]).toBe("b");
    expect(host.state.turn).toBe(0);
    expect(guest.state).toEqual(host.state);
  });

  it("rejects a guest intent that is out of turn or illegal", () => {
    const { host, guest } = setup();
    const before = JSON.stringify(host.state);

    // Out of turn: Red (seat 0) opens.
    guest.send({ type: "step", f: 40, t: 33 });
    expect(JSON.stringify(host.state)).toBe(before);

    // Illegal: after Red opens it is Black's turn, and 40 is now empty.
    host.send({ type: "step", f: 40, t: 33 });
    const afterHost = JSON.stringify(host.state);
    guest.send({ type: "step", f: 40, t: 33 });
    expect(JSON.stringify(host.state)).toBe(afterHost);
  });

  it("reconnects mid-match with the latest state and accepts the next move", async () => {
    const { pair, host, guest: connectedGuest } = setup();
    host.send({ type: "step", f: 40, t: 33 });
    connectedGuest.send({ type: "step", f: 17, t: 24 });

    pair.disconnectGuest();
    // Red keeps playing while the guest is away; 5,4 -> 4,5 stays a plain step.
    host.send({ type: "step", f: 44, t: 37 });

    const guestRoom = pair.reconnectGuest();
    const guest = new OnlineTurnRoom(guestRoom, {
      createState: createOnlineCheckersState,
      apply: applyOnlineCheckers,
      onChange: () => {},
    });
    await tick();
    expect(guest.state).toEqual(host.state);

    // Next legal Black move: row 2 col 3 -> row 3 col 4.
    guest.send({ type: "step", f: 19, t: 28 });
    expect(host.state.game.board[19]).toBeNull();
    expect(host.state.game.board[28]).toBe("b");
  });
});
