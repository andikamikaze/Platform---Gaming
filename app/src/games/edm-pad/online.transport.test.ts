/*
 * Transport-level test: four RoomContexts drive the real EdmPadOnline
 * controller and EdmPadSession, so host authority, shared pattern sync,
 * intent validation and reconnect are exercised on top of the pure jam rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { PADS } from "./logic";
import { applyOnlineEdm, type EdmPadOnlineAction, type EdmPadOnlineState } from "./online";
import { EdmPadOnline } from "./online-controller";
import { EdmPadSession } from "./session";

const PLAYERS = [
  { uid: "u0", name: "Host", seat: 0 },
  { uid: "u1", name: "Ana", seat: 1 },
  { uid: "u2", name: "Budi", seat: 2 },
  { uid: "u3", name: "Citra", seat: 3 },
];

interface Peer {
  online: EdmPadOnline;
  session: EdmPadSession;
}

function setup() {
  const pair = createTestRoomPair<EdmPadOnlineState, EdmPadOnlineAction>({
    gameId: "edm-pad",
    maxPlayers: 4,
    players: PLAYERS,
  });
  const peers: Peer[] = pair.peers.map((peer) => {
    const session = new EdmPadSession();
    return { online: new EdmPadOnline(peer.context, session), session };
  });
  const host = peers[0];
  if (!host) throw new Error("missing host peer");
  host.online.start();
  return { pair, peers, host };
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("edm-pad shared jam transport", () => {
  it("keeps all four peer views in sync while every seat hits and toggles", () => {
    const { pair, peers, host } = setup();

    peers[0]!.online.hit(0, 0);
    peers[1]!.online.hit(1, 4);
    peers[2]!.online.toggle(2, 8);
    peers[3]!.online.toggle(3, 12);
    peers[2]!.online.toggle(2, 8);
    peers[1]!.online.toggle(1, 4);

    for (const peer of peers) expect(peer.online.state).toEqual(host.online.state);
    expect(pair.state()).toEqual(host.online.state);

    expect(host.online.state.pattern).toEqual([
      { step: 12, pad: 3 },
      { step: 4, pad: 1 },
    ]);
    expect(host.online.state.lastEvents).toEqual([
      { seat: 0, pad: 0, step: 0 },
      { seat: 1, pad: 1, step: 4 },
      { seat: 2, pad: 2, step: 8 },
      { seat: 3, pad: 3, step: 12 },
    ]);
    expect(host.online.state.playing).toBe(true);
    expect(host.online.state.seats).toEqual([0, 1, 2, 3]);
    expect(host.online.state.pads).toHaveLength(PADS);
    for (const peer of peers) expect(peer.session.loopHits).toEqual(host.online.state.pattern);
  });

  it("rejects out-of-range pads, steps and seats without changing the host state", () => {
    const { pair, peers, host } = setup();
    peers[0]!.online.hit(0, 0);
    const before = JSON.stringify(host.online.state);
    const version = pair.version();

    peers[1]!.online.hit(8, 0);
    peers[1]!.online.hit(0, 16);
    peers[1]!.online.toggle(-1, 3);
    peers[1]!.online.toggle(2, -1);

    expect(JSON.stringify(host.online.state)).toBe(before);
    expect(pair.version()).toBe(version);

    const wrongSeat = applyOnlineEdm(host.online.state, 9, { type: "hit", pad: 0, step: 0 });
    expect(wrongSeat.error).toBeTruthy();
    expect(wrongSeat.state).toBe(host.online.state);

    const mutedState = {
      ...host.online.state,
      pads: host.online.state.pads.map((_, index) => index !== 3),
    };
    const muted = applyOnlineEdm(mutedState, 0, { type: "hit", pad: 3, step: 0 });
    expect(muted.error).toBeTruthy();
    expect(muted.state).toBe(mutedState);
    expect(muted.state.pattern).toEqual(host.online.state.pattern);
  });

  it("keeps jamming after a peer disconnects and lets it catch up on reconnect", async () => {
    const { pair, peers, host } = setup();
    peers[1]!.online.toggle(1, 2);
    pair.disconnectPeer("u2");
    const stale = peers[2]!.online.state;

    peers[0]!.online.hit(0, 0);
    peers[3]!.online.toggle(3, 6);
    expect(host.online.state.pattern).toEqual([
      { step: 2, pad: 1 },
      { step: 6, pad: 3 },
    ]);
    expect(peers[2]!.online.state).toBe(stale);

    const session = new EdmPadSession();
    const reconnected = new EdmPadOnline(pair.reconnectPeer("u2"), session);
    await tick();
    expect(reconnected.state).toEqual(host.online.state);
    expect(session.loopHits).toEqual(host.online.state.pattern);

    reconnected.hit(2, 9);
    expect(host.online.state.lastEvents[2]).toEqual({ seat: 2, pad: 2, step: 9 });
    expect(reconnected.state).toEqual(host.online.state);
  });
});
