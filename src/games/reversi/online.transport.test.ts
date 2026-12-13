/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * OnlineTurnRoom controller, so host authority, guest intents and reconnect
 * are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import { BLACK, WHITE } from "./logic";
import {
  applyOnlineReversi,
  createOnlineReversiState,
  type OnlineReversiAction,
  type OnlineReversiState,
} from "./online";

function setup() {
  const pair = createTestRoomPair<OnlineReversiState, OnlineReversiAction>({ gameId: "reversi" });
  const options = {
    createState: createOnlineReversiState,
    apply: applyOnlineReversi,
    onChange: () => {},
    autoStart: false,
  };
  const host = new OnlineTurnRoom(pair.host, options);
  const guest = new OnlineTurnRoom(pair.guest, options);
  host.start();
  return { pair, host, guest };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("reversi online transport", () => {
  it("applies guest moves on the host and syncs both seats", () => {
    const { host, guest } = setup();

    host.send({ type: "move", row: 2, col: 3 });
    expect(guest.state.board[3]?.[3]).toBe(BLACK);
    expect(guest.state.turn).toBe(1);

    guest.send({ type: "move", row: 4, col: 2 });
    expect(host.state.board[4]?.[2]).toBe(WHITE);
    expect(guest.state.board[4]?.[2]).toBe(WHITE);
    expect(host.state.turn).toBe(0);
  });

  it("rejects a guest intent that is out of turn", () => {
    const { host, guest } = setup();
    const before = JSON.stringify(host.state);

    guest.send({ type: "move", row: 2, col: 4 });
    expect(JSON.stringify(host.state)).toBe(before);
  });

  it("reconnects mid-match with the latest state and accepts the next move", async () => {
    const { pair, host, guest: liveGuest } = setup();
    host.send({ type: "move", row: 2, col: 3 });
    liveGuest.send({ type: "move", row: 4, col: 2 });

    pair.disconnectGuest();
    host.send({ type: "move", row: 5, col: 4 });

    const guestRoom = pair.reconnectGuest();
    const guest = new OnlineTurnRoom(guestRoom, {
      createState: createOnlineReversiState,
      apply: applyOnlineReversi,
      onChange: () => {},
    });
    await tick();
    expect(guest.state).toEqual(host.state);

    guest.send({ type: "move", row: 2, col: 4 });
    expect(host.state.board[2]?.[4]).toBe(WHITE);
    expect(host.state.turn).toBe(0);
  });
});
