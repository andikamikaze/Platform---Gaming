/*
 * Transport-level test: four RoomContexts (host + three guests) drive the
 * real OnlineTurnRoom controller, so host authority, seat rotation and
 * reconnect are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  applyOnlineSnakes,
  createOnlineSnakesState,
  isSeat,
  type OnlineSnakesAction,
  type OnlineSnakesState,
} from "./online";

const PLAYERS = [
  { uid: "p1", name: "P1", seat: 0 },
  { uid: "p2", name: "P2", seat: 1 },
  { uid: "p3", name: "P3", seat: 2 },
  { uid: "p4", name: "P4", seat: 3 },
];

const options = {
  createState: createOnlineSnakesState,
  apply: (state: OnlineSnakesState, seat: number, action: OnlineSnakesAction) =>
    isSeat(seat)
      ? applyOnlineSnakes(state, seat, action, () => 0)
      : { state, error: "Kursi tidak valid." },
  onChange: () => {},
  autoStart: false,
};

function setup() {
  const pair = createTestRoomPair<OnlineSnakesState, OnlineSnakesAction>({
    gameId: "snakes-and-ladders",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const controllers = pair.peers.map((peer) => new OnlineTurnRoom(peer.context, options));
  const host = controllers[0]!;
  host.start();
  return { pair, controllers, host };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("snakes-and-ladders online transport", () => {
  it("applies every seat's intent in turn and keeps all four views in sync", () => {
    const { controllers, host } = setup();

    for (let seat = 0; seat < 4; seat += 1) {
      expect(host.state.turn).toBe(seat);
      controllers[seat]!.send({ type: "roll" });
      expect(host.state.positions[seat]).toBe(2);
      expect(host.state.rolls[seat]).toBe(1);
      for (const controller of controllers) expect(controller.state).toEqual(host.state);

      host.send({ type: "done" });
      for (const controller of controllers) expect(controller.state).toEqual(host.state);
    }

    expect(host.state.turn).toBe(0);
    expect(host.state.rolls).toEqual([1, 1, 1, 1]);
  });

  it("rejects an out-of-turn or illegal intent without changing the host state", () => {
    const { controllers, host } = setup();
    const before = JSON.stringify(host.state);

    controllers[2]!.send({ type: "roll" });
    expect(JSON.stringify(host.state)).toBe(before);

    host.send({ type: "done" });
    expect(JSON.stringify(host.state)).toBe(before);

    controllers[0]!.send({ type: "roll" });
    const afterRoll = JSON.stringify(host.state);
    controllers[1]!.send({ type: "roll" });
    expect(JSON.stringify(host.state)).toBe(afterRoll);
  });

  it("keeps the match running after a disconnect and lets the reconnected seat act", async () => {
    const { pair, controllers, host } = setup();

    controllers[0]!.send({ type: "roll" });
    host.send({ type: "done" });

    pair.disconnectPeer("p3");
    controllers[1]!.send({ type: "roll" });
    host.send({ type: "done" });
    expect(host.state.turn).toBe(2);

    controllers[2]!.send({ type: "roll" });
    expect(host.state.turn).toBe(2);

    const room = pair.reconnectPeer("p3");
    const reconnected = new OnlineTurnRoom(room, options);
    await tick();
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "roll" });
    expect(host.state.positions[2]).toBe(2);
    expect(host.state.turn).toBe(3);
    expect(reconnected.state).toEqual(host.state);
  });
});
