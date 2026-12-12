/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * OnlineTurnRoom controller, so host authority, guest intents and reconnect
 * are exercised on top of the pure dots-and-boxes rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  applyOnlineDots,
  createOnlineDotsState,
  type OnlineDotsAction,
  type OnlineDotsState,
} from "./online";

function setup() {
  const pair = createTestRoomPair<OnlineDotsState, OnlineDotsAction>({ gameId: "dots-and-boxes" });
  const options = {
    createState: createOnlineDotsState,
    apply: applyOnlineDots,
    onChange: () => {},
    autoStart: false,
  };
  const host = new OnlineTurnRoom(pair.host, options);
  const guest = new OnlineTurnRoom(pair.guest, options);
  host.start();
  return { pair, host, guest };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("dots-and-boxes online transport", () => {
  it("applies guest edge moves on the host and syncs both seats", () => {
    const { host, guest } = setup();

    host.send({ type: "edge", key: "h-0-0" });
    expect(guest.state.board.edges["h-0-0"]).toBe(1);
    expect(guest.state.turn).toBe(1);
    expect(guest.state).toEqual(host.state);

    guest.send({ type: "edge", key: "h-1-0" });
    expect(host.state.board.edges["h-1-0"]).toBe(2);
    expect(guest.state.board.edges["h-1-0"]).toBe(2);
    expect(host.state.turn).toBe(0);
    expect(guest.state).toEqual(host.state);
  });

  it("rejects a guest intent that is out of turn", () => {
    const { host, guest } = setup();
    const before = JSON.stringify(host.state);

    guest.send({ type: "edge", key: "h-0-0" });
    expect(JSON.stringify(host.state)).toBe(before);
  });

  it("reconnects mid-match with the latest state and accepts the next move", async () => {
    const { pair, host, guest } = setup();
    host.send({ type: "edge", key: "h-0-0" });
    guest.send({ type: "edge", key: "h-1-0" });
    host.send({ type: "edge", key: "v-0-0" });
    guest.send({ type: "edge", key: "v-1-0" });

    pair.disconnectGuest();
    // Completing a box keeps the turn on the host, so it can move again.
    host.send({ type: "edge", key: "v-0-1" });
    expect(host.state.turn).toBe(0);
    host.send({ type: "edge", key: "h-2-0" });
    expect(host.state.board.boxes[0]).toBe(1);
    expect(host.state.turn).toBe(1);

    const guestRoom = pair.reconnectGuest();
    const reconnected = new OnlineTurnRoom(guestRoom, {
      createState: createOnlineDotsState,
      apply: applyOnlineDots,
      onChange: () => {},
    });
    await tick();
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "edge", key: "h-3-0" });
    expect(host.state.board.edges["h-3-0"]).toBe(2);
    expect(host.state.turn).toBe(0);
  });
});
