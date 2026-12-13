/*
 * Transport-level test: four RoomContexts drive the real OnlineTurnRoom
 * controller, so host authority, seat rotation and reconnect are exercised
 * on top of the pure Ludo rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  applyOnlineLudo,
  createOnlineLudoState,
  type OnlineLudoAction,
  type OnlineLudoState,
} from "./online";

const five = (): number => (5 - 0.5) / 6;

function diceSequence(...values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[Math.min(index, values.length - 1)] ?? 1;
    index += 1;
    return (value - 0.5) / 6;
  };
}

function setup(...dice: number[]) {
  const pair = createTestRoomPair<OnlineLudoState, OnlineLudoAction>({
    gameId: "ludo",
    players: [
      { uid: "p0", name: "Host", seat: 0 },
      { uid: "p1", name: "P1", seat: 1 },
      { uid: "p2", name: "P2", seat: 2 },
      { uid: "p3", name: "P3", seat: 3 },
    ],
  });
  const random = diceSequence(...dice);
  const options = {
    createState: createOnlineLudoState,
    apply: (state: OnlineLudoState, seat: number, action: OnlineLudoAction) =>
      applyOnlineLudo(state, seat, action, random),
    onChange: () => {},
    autoStart: false,
  };
  const rooms = pair.peers.map((peer) => new OnlineTurnRoom(peer.context, options));
  const host = rooms[0]!;
  host.start();
  return { pair, rooms, host };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("ludo online transport", () => {
  it("applies every seat's intent in turn and keeps all four peer views in sync", () => {
    const { rooms, host } = setup(6, 3, 5, 5, 6, 2);
    const actions: Array<[number, OnlineLudoAction]> = [
      [0, { type: "roll" }],
      [0, { type: "pawn", index: 0 }],
      [0, { type: "roll" }],
      [1, { type: "roll" }],
      [2, { type: "roll" }],
      [3, { type: "roll" }],
      [3, { type: "pawn", index: 0 }],
      [3, { type: "roll" }],
    ];

    for (const [seat, action] of actions) {
      rooms[seat]!.send(action);
      for (const room of rooms) expect(room.state).toEqual(host.state);
    }

    expect(host.state.game.pawns[0]?.[0]).toBe(3);
    expect(host.state.game.pawns[3]?.[0]).toBe(2);
    expect(host.state.game.rolls).toEqual([2, 1, 1, 2]);
    expect(host.state.turn).toBe(0);
  });

  it("rejects out-of-turn and illegal intents without changing the host state", () => {
    const { pair, rooms, host } = setup(6);
    const version = pair.version();
    const before = JSON.stringify(host.state);

    rooms[2]!.send({ type: "roll" });
    expect(pair.version()).toBe(version);
    expect(JSON.stringify(host.state)).toBe(before);

    rooms[0]!.send({ type: "roll" });
    const choosing = JSON.stringify(host.state);
    const choosingVersion = pair.version();

    rooms[0]!.send({ type: "pawn", index: 9 });
    expect(JSON.stringify(host.state)).toBe(choosing);
    expect(pair.version()).toBe(choosingVersion);

    rooms[0]!.send({ type: "roll" });
    expect(JSON.stringify(host.state)).toBe(choosing);
    expect(pair.version()).toBe(choosingVersion);
  });

  it("reconnects a disconnected peer mid-match and lets it act again", async () => {
    const { pair, rooms, host } = setup(5, 5, 5, 5);
    const peer = pair.peers[3]!;
    peer.disconnect();

    rooms[0]!.send({ type: "roll" });
    rooms[1]!.send({ type: "roll" });
    rooms[2]!.send({ type: "roll" });
    expect(host.state.turn).toBe(3);

    const reconnected = new OnlineTurnRoom(pair.reconnectPeer(peer.uid), {
      createState: createOnlineLudoState,
      apply: (state, seat, action) => applyOnlineLudo(state, seat, action, five),
      onChange: () => {},
    });
    await tick();
    expect(reconnected.seat).toBe(3);
    expect(reconnected.state).toEqual(host.state);

    reconnected.send({ type: "roll" });
    expect(host.state.turn).toBe(0);
    expect(host.state.game.rolls).toEqual([1, 1, 1, 1]);
  });
});
