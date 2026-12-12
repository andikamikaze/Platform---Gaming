/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * DominoOnline controller, so host authority, guest intents, reconnect and
 * secret replay are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { mulberry32, playable, type DominoRound, type DominoTile } from "./logic";
import { type OnlineDominoAction, redactRound } from "./online";
import { DominoOnline } from "./online-controller";
import { DominoSession } from "./session";

const isHidden = (tile: DominoTile): boolean => tile.a === -1 && tile.b === -1;

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(seed = 11) {
  const pair = createTestRoomPair<DominoRound, OnlineDominoAction>({ gameId: "domino" });
  const hostSession = new DominoSession({}, mulberry32(seed));
  const host = new DominoOnline(pair.host, hostSession);
  const guestSession = new DominoSession({}, mulberry32(seed + 1));
  const guest = new DominoOnline(pair.guest, guestSession);
  hostSession.startOnlineRound();
  return { pair, host, guest, hostSession, guestSession };
}

/** Sends a legal intent for the seat currently on turn through its controller. */
function sendLegal(online: DominoOnline, session: DominoSession): void {
  const move = playable(session.state, session.state.turn)[0];
  if (move) online.send({ type: "play", tileIdx: move.tileIdx, side: move.side });
  else online.send({ type: "draw" });
}

describe("domino online transport", () => {
  it("applies a guest intent on the host and keeps both seats in sync", () => {
    const { pair, host, guest, hostSession, guestSession } = setup();
    if (hostSession.state.turn !== 1) sendLegal(host, hostSession);
    expect(hostSession.state.turn).toBe(1);

    sendLegal(guest, guestSession);

    expect(hostSession.state.last?.by).toBe(1);
    expect(guestSession.state.chain).toEqual(hostSession.state.chain);
    expect(guestSession.state.turn).toBe(hostSession.state.turn);
    expect(guestSession.state.score).toEqual(hostSession.state.score);
    expect(guestSession.state.hands[1]).toEqual(hostSession.state.hands[1]);
    expect(guestSession.state.hands[0].every(isHidden)).toBe(true);
    expect(pair.state()).toEqual(redactRound(hostSession.state));
  });

  it("rejects an out-of-turn guest intent without changing host state", () => {
    const { guest, hostSession, guestSession } = setup();
    if (hostSession.state.turn === 1) sendLegal(guest, guestSession);
    expect(hostSession.state.turn).toBe(0);

    const before = JSON.stringify(hostSession.state);
    guest.send({ type: "play", tileIdx: 0, side: "R" });
    expect(JSON.stringify(hostSession.state)).toBe(before);
  });

  it("rejects an illegal guest intent without changing host state", () => {
    const { host, guest, hostSession } = setup();
    if (hostSession.state.turn !== 1) sendLegal(host, hostSession);
    expect(hostSession.state.turn).toBe(1);

    const before = JSON.stringify(hostSession.state);
    guest.send({ type: "play", tileIdx: 99, side: "R" });
    expect(JSON.stringify(hostSession.state)).toBe(before);
  });

  it("reconnects mid-match with the latest state and secret hand", async () => {
    const { pair, host, guest, hostSession, guestSession } = setup();
    if (hostSession.state.turn === 1) sendLegal(guest, guestSession);
    expect(hostSession.state.turn).toBe(0);

    pair.disconnectGuest();
    sendLegal(host, hostSession);
    const hostState = hostSession.state;

    const guestRoom = pair.reconnectGuest();
    const freshSession = new DominoSession({}, mulberry32(99));
    const reconnected = new DominoOnline(guestRoom, freshSession);
    await tick();

    expect(reconnected.seat).toBe(1);
    expect(freshSession.state.chain).toEqual(hostState.chain);
    expect(freshSession.state.turn).toBe(hostState.turn);
    expect(freshSession.state.score).toEqual(hostState.score);
    expect(freshSession.state.hands[1]).toEqual(hostState.hands[1]);
    expect(freshSession.state.hands[1].every(isHidden)).toBe(false);
    expect(freshSession.state.hands[0].every(isHidden)).toBe(true);
    expect(freshSession.state.boneyard.every(isHidden)).toBe(true);
  });

  it("publishes no real hand or boneyard tiles", () => {
    const { pair, host, guest, hostSession, guestSession } = setup();
    for (let step = 0; step < 2; step += 1) {
      if (hostSession.state.turn === 0) sendLegal(host, hostSession);
      else sendLegal(guest, guestSession);
    }

    const published = pair.state();
    expect(published).not.toBeNull();
    if (!published) throw new Error("host did not publish a round");

    for (const hand of published.hands) expect(hand.every(isHidden)).toBe(true);
    expect(published.boneyard.every(isHidden)).toBe(true);
    expect(published.hands.map((hand) => hand.length)).toEqual(
      hostSession.state.hands.map((hand) => hand.length),
    );
    expect(published.boneyard).toHaveLength(hostSession.state.boneyard.length);
    expect(published.chain).toEqual(hostSession.state.chain);

    // The guest view restores only its own hand.
    expect(guestSession.state.hands[1]).toEqual(hostSession.state.hands[1]);
    expect(guestSession.state.hands[0].every(isHidden)).toBe(true);
  });
});
