/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * PokerOnline controller, so host authority, guest intents, secret replay on
 * reconnect and hole-card redaction are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair, type TestRoomPair } from "../../core/rooms/testing-room";
import { createSeededRandom, type PokerState } from "./logic";
import {
  mergePokerSecret,
  redactPokerState,
  type OnlinePokerAction,
} from "./online";
import { PokerOnline } from "./online-controller";
import { PokerSession } from "./session";

const SCHEDULER = { later: (_ms: number, fn: () => void) => fn() };

function setup(seed = 7) {
  const pair = createTestRoomPair<PokerState, OnlinePokerAction>({ gameId: "poker" });
  const hostSession = new PokerSession({}, SCHEDULER, createSeededRandom(seed));
  const host = new PokerOnline(pair.host, hostSession);
  const guestSession = new PokerSession({}, SCHEDULER, createSeededRandom(seed + 1));
  const guest = new PokerOnline(pair.guest, guestSession);
  hostSession.startOnline();
  return { pair, host, hostSession, guest, guestSession };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function stateOf(session: PokerSession): PokerState {
  const state = session.state;
  expect(state).not.toBeNull();
  if (!state) throw new Error("poker session has no state");
  return state;
}

function published(pair: TestRoomPair<PokerState, OnlinePokerAction>): PokerState {
  const state = pair.state();
  expect(state).not.toBeNull();
  if (!state) throw new Error("host has not published a state");
  return state;
}

/** Calls (or checks) on the host/guest seat until it is `target`'s turn. */
function advanceToTurn(
  host: PokerOnline,
  guest: PokerOnline,
  hostSession: PokerSession,
  target: number,
): void {
  for (let guard = 0; guard < 8; guard += 1) {
    const state = hostSession.state;
    if (!state || state.phase !== "betting" || state.turnIdx === target) return;
    const actor = state.turnIdx === guest.seat ? guest : host;
    actor.send({ type: "act", kind: "call" });
  }
}

describe("poker online transport", () => {
  it("applies a guest intent on the host and keeps both seats in sync", () => {
    const { host, guest, hostSession, guestSession } = setup();
    advanceToTurn(host, guest, hostSession, guest.seat);
    const before = JSON.stringify(stateOf(hostSession));
    expect(stateOf(hostSession).turnIdx).toBe(guest.seat);

    guest.send({ type: "act", kind: "call" });

    const hostState = stateOf(hostSession);
    const guestState = stateOf(guestSession);
    expect(JSON.stringify(hostState)).not.toBe(before);
    const guestHole = hostState.players[guest.seat]?.hole ?? [];
    expect(guestHole).toHaveLength(2);
    // The guest view is exactly the redacted table plus its own secret hole.
    expect(guestState).toEqual(
      mergePokerSecret(redactPokerState(hostState), { seat: guest.seat, hole: guestHole }),
    );
    expect(guestState.players[guest.seat]?.hole.every((card) => card.r !== 0)).toBe(true);
  });

  it("rejects out-of-turn and illegal guest intents without changing the host state", () => {
    const { pair, host, guest, hostSession } = setup();
    advanceToTurn(host, guest, hostSession, guest.seat);
    guest.send({ type: "act", kind: "call" });
    advanceToTurn(host, guest, hostSession, host.seat);
    expect(stateOf(hostSession).turnIdx).toBe(host.seat);

    const before = JSON.stringify(published(pair));
    // Out of turn: only the host may act now.
    guest.send({ type: "act", kind: "allin" });
    expect(JSON.stringify(published(pair))).toBe(before);
    // Illegal mid-hand: a new hand can only be requested at hand end.
    guest.send({ type: "nextHand" });
    expect(JSON.stringify(published(pair))).toBe(before);
  });

  it("reconnects mid-match with the latest public state and replays the own hole cards", async () => {
    const { pair, host, guest, hostSession } = setup();
    // Put the guest in the hand once, then hand the turn back to the host.
    advanceToTurn(host, guest, hostSession, guest.seat);
    guest.send({ type: "act", kind: "call" });
    advanceToTurn(host, guest, hostSession, host.seat);

    guest.destroy();
    pair.disconnectGuest();
    const versionBefore = pair.version();
    for (let step = 0; step < 3; step += 1) {
      if (stateOf(hostSession).turnIdx !== host.seat) break;
      host.send({ type: "act", kind: "call" });
    }
    expect(pair.version()).toBeGreaterThan(versionBefore);

    const latest = published(pair);
    const hostHole = stateOf(hostSession).players[guest.seat]?.hole ?? [];
    expect(hostHole).toHaveLength(2);

    const guestRoom = pair.reconnectGuest();
    const freshSession = new PokerSession({}, SCHEDULER, createSeededRandom(99));
    const reconnected = new PokerOnline(guestRoom, freshSession);
    await tick();

    expect(reconnected.seat).toBe(guest.seat);
    expect(stateOf(freshSession)).toEqual(
      mergePokerSecret(latest, { seat: guest.seat, hole: hostHole }),
    );
    // Secret replay: the guest got its own cards back, not the hidden placeholders.
    expect(stateOf(freshSession).players[guest.seat]?.hole).toEqual(hostHole);
    expect(stateOf(freshSession).players[guest.seat]?.hole.every((card) => card.r !== 0)).toBe(true);
    expect(stateOf(freshSession).players[host.seat]?.hole.every((card) => card.r === 0)).toBe(true);
  });

  it("never publishes another player's hole cards or the deck", () => {
    const { pair, host, guest, hostSession } = setup();
    const snapshots: PokerState[] = [published(pair)];
    const stop = pair.guest.onState((state) => snapshots.push(state));
    for (let step = 0; step < 4; step += 1) {
      const state = hostSession.state;
      if (!state || state.phase !== "betting") break;
      const actor = state.turnIdx === guest.seat ? guest : host;
      actor.send({ type: "act", kind: "call" });
      snapshots.push(published(pair));
    }
    stop();

    for (const snapshot of snapshots) {
      // Exactly the fields redactPokerState removes.
      expect(snapshot.deck).toEqual([]);
      expect(snapshot.rigBoard).toEqual([]);
      for (const player of snapshot.players) {
        if (!player.showed) {
          expect(player.hole.every((card) => card.r === 0 && card.s === 0)).toBe(true);
        }
      }
    }

    const full = stateOf(hostSession);
    const latest = published(pair);
    expect(latest).toEqual(redactPokerState(full));
    const hostHole = full.players[host.seat]?.hole ?? [];
    expect(hostHole).toHaveLength(2);
    if (!latest.players[host.seat]?.showed) {
      for (const card of hostHole) {
        expect(latest.players[host.seat]?.hole).not.toContainEqual(card);
      }
    }
  });
});
