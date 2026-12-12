/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * OnlineTurnRoom controller for chess, so host authority, guest intents and
 * reconnect are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  applyOnlineChess,
  createOnlineChessState,
  type OnlineChessAction,
  type OnlineChessState,
} from "./online";

function setup() {
  const pair = createTestRoomPair<OnlineChessState, OnlineChessAction>({ gameId: "chess" });
  const options = {
    createState: createOnlineChessState,
    apply: applyOnlineChess,
    onChange: () => {},
    autoStart: false,
  };
  const host = new OnlineTurnRoom(pair.host, options);
  const guest = new OnlineTurnRoom(pair.guest, options);
  host.start();
  return { pair, host, guest };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/* Board index 0 is a8 and 63 is h1, so squares are row * 8 + file. */
const E2 = 52;
const E4 = 36;
const E7 = 12;
const E5 = 28;
const G1 = 62;
const F3 = 45;
const B8 = 1;
const C6 = 18;

describe("chess online transport", () => {
  it("applies guest moves on the host and syncs both seats", () => {
    const { host, guest } = setup();

    host.send({ type: "move", f: E2, t: E4 });
    expect(guest.state.game.b[E4]).toBe("wp");
    expect(guest.state.game.b[E2]).toBeNull();
    expect(guest.state.game.turn).toBe("b");
    expect(guest.state.turn).toBe(1);
    expect(guest.state.game).toEqual(host.state.game);

    guest.send({ type: "move", f: E7, t: E5 });
    expect(host.state.game.b[E5]).toBe("bp");
    expect(guest.state.game.b[E5]).toBe("bp");
    expect(host.state.game.turn).toBe("w");
    expect(host.state.turn).toBe(0);
    expect(guest.state.game).toEqual(host.state.game);
  });

  it("rejects a guest intent that is out of turn or illegal", () => {
    const { host, guest } = setup();
    const before = JSON.stringify(host.state);

    guest.send({ type: "move", f: E7, t: E5 });
    expect(JSON.stringify(host.state)).toBe(before);

    host.send({ type: "move", f: E2, t: E4 });
    const afterOpening = JSON.stringify(host.state);
    guest.send({ type: "move", f: E7, t: E4 });
    expect(JSON.stringify(host.state)).toBe(afterOpening);
  });

  it("reconnects mid-match with the latest state and accepts the next move", async () => {
    const { pair, host, guest } = setup();
    host.send({ type: "move", f: E2, t: E4 });
    guest.send({ type: "move", f: E7, t: E5 });

    pair.disconnectGuest();
    host.send({ type: "move", f: G1, t: F3 });

    const guestRoom = pair.reconnectGuest();
    const reconnected = new OnlineTurnRoom(guestRoom, {
      createState: createOnlineChessState,
      apply: applyOnlineChess,
      onChange: () => {},
    });
    await tick();
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "move", f: B8, t: C6 });
    expect(host.state.game.b[C6]).toBe("bn");
    expect(host.state.game.moves).toHaveLength(4);
  });
});
