/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * OnlineTurnRoom controller, so host authority, guest intents and reconnect
 * are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  applyOnlineConnect,
  createOnlineConnectState,
  type OnlineConnectAction,
  type OnlineConnectState,
} from "./online";

function setup() {
  const pair = createTestRoomPair<OnlineConnectState, OnlineConnectAction>({ gameId: "connect-four" });
  const options = {
    createState: createOnlineConnectState,
    apply: applyOnlineConnect,
    onChange: () => {},
    autoStart: false,
  };
  const host = new OnlineTurnRoom(pair.host, options);
  const guest = new OnlineTurnRoom(pair.guest, options);
  host.start();
  return { pair, host, guest };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("connect-four online transport", () => {
  it("applies guest moves on the host and syncs both seats", () => {
    const { host, guest } = setup();

    host.send({ type: "drop", col: 0 });
    expect(guest.state.grid[5]?.[0]).toBe(1);
    expect(guest.state.turn).toBe(1);

    guest.send({ type: "drop", col: 1 });
    expect(host.state.grid[5]?.[1]).toBe(2);
    expect(guest.state.grid[5]?.[1]).toBe(2);
    expect(host.state.turn).toBe(0);
  });

  it("rejects a guest intent that is out of turn", () => {
    const { host, guest } = setup();
    const before = JSON.stringify(host.state);

    guest.send({ type: "drop", col: 3 });
    expect(JSON.stringify(host.state)).toBe(before);
  });

  it("reconnects mid-match with the latest state and accepts the next move", async () => {
    const { pair, host } = setup();
    host.send({ type: "drop", col: 0 });

    pair.disconnectGuest();
    host.send({ type: "drop", col: 0 });
    host.send({ type: "drop", col: 1 });

    const guestRoom = pair.reconnectGuest();
    const guest = new OnlineTurnRoom(guestRoom, {
      createState: createOnlineConnectState,
      apply: applyOnlineConnect,
      onChange: () => {},
    });
    await tick();
    expect(guest.state).toEqual(host.state);

    guest.send({ type: "drop", col: 2 });
    expect(host.state.grid[5]?.[2]).toBe(2);
  });
});
