/*
 * Transport-level test: two RoomContext peers drive the real YahtzeeOnline
 * controller and YahtzeeSession, so host authority, the host-only dice RNG,
 * guest intents, illegal-intent rejection and reconnect replay are exercised
 * on top of the pure turn engine.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import type { YahtzeeState } from "./logic";
import type { OnlineYahtzeeAction } from "./online";
import { YahtzeeOnline } from "./online-controller";
import { YahtzeeSession } from "./session";

const NAMES = ["Ana", "Budi"];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function makeSession(): YahtzeeSession {
  return new YahtzeeSession({}, { later: () => ({ cancel() {} }) });
}

function setup() {
  const pair = createTestRoomPair<YahtzeeState, OnlineYahtzeeAction>({
    gameId: "yahtzee",
    maxPlayers: 2,
    players: NAMES.map((name, seat) => ({ uid: `uid-${seat}`, name, seat })),
  });
  const sessions = NAMES.map(() => makeSession());
  const controllers = pair.peers.map(
    (peer, seat) => new YahtzeeOnline(peer.context, sessions[seat]!),
  );
  sessions[0]!.startOnline();
  return { pair, sessions, controllers };
}

/** Rolls once and banks the first legal category, ending that seat's turn. */
function playTurn(sessions: readonly YahtzeeSession[], seat: 0 | 1): void {
  const session = sessions[seat];
  if (!session) throw new Error(`No session attached to seat ${seat}`);
  expect(session.myTurn, `seat ${seat} should be on turn`).toBe(true);
  session.roll();
  const cat = session.legal()[0];
  if (!cat) throw new Error(`seat ${seat} has no legal category after rolling`);
  session.score(cat);
}

function playUntilTurn(sessions: readonly YahtzeeSession[], seat: 0 | 1): void {
  for (let guard = 0; guard < 8 && !sessions[seat]?.myTurn; guard += 1) {
    const turn = sessions[0]?.state?.turn ?? 0;
    playTurn(sessions, turn);
  }
  expect(sessions[seat]?.myTurn, `seat ${seat} should be on turn`).toBe(true);
}

describe("yahtzee online transport", () => {
  it("starts a match where both seats see the same host-rolled dice", () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    const guest = sessions[1]!;
    expect(host.state).not.toBeNull();
    expect(guest.state).toEqual(host.state);

    const turn = host.state!.turn;
    sessions[turn]!.roll();
    const firstDice = [...host.state!.dice];
    expect(firstDice).toHaveLength(5);
    expect(firstDice.every((value) => value >= 1 && value <= 6)).toBe(true);
    expect(guest.state!.dice).toEqual(firstDice);
    expect(guest.state!.rollId).toBe(host.state!.rollId);
    expect(pair.state()!.dice).toEqual(firstDice);

    // The held die survives the reroll and both views stay identical, so all
    // dice randomness comes from the host engine.
    sessions[turn]!.toggleHold(0);
    sessions[turn]!.roll();
    expect(host.state!.dice[0]).toBe(firstDice[0]);
    expect(host.state!.rollId).toBe(2);
    expect(guest.state!.dice).toEqual(host.state!.dice);
    expect(pair.state()).toEqual(host.state);
  });

  it("applies a guest roll, hold and score on the host and syncs both views", () => {
    const { sessions } = setup();
    const host = sessions[0]!;
    const guest = sessions[1]!;
    playUntilTurn(sessions, 1);

    const rollId = host.state!.rollId;
    guest.roll();
    expect(host.state!.rollId).toBe(rollId + 1);
    expect(host.state!.dice).toEqual(guest.state!.dice);

    guest.toggleHold(0);
    expect(host.state!.held[0]).toBe(true);
    expect(guest.state!.held).toEqual(host.state!.held);

    const cat = guest.legal()[0]!;
    guest.score(cat);
    expect(host.state!.scores[1][cat]).toBeDefined();
    expect(host.state!.turn).toBe(0);
    expect(guest.state).toEqual(host.state);
  });

  it("rejects an out-of-turn or illegal guest intent without changing the host state", () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    playUntilTurn(sessions, 0);

    const versionBefore = pair.version();
    const before = JSON.stringify(host.state);
    pair.guest.sendAction("roll", { type: "roll" });
    expect(JSON.stringify(host.state)).toBe(before);
    expect(pair.version()).toBe(versionBefore);

    // Finish the host turn so the guest is on turn, then send intents that are
    // illegal before any roll.
    playTurn(sessions, 0);
    playUntilTurn(sessions, 1);
    const versionAfter = pair.version();
    const beforeIllegal = JSON.stringify(host.state);
    pair.guest.sendAction("hold", { type: "hold", i: 0 });
    pair.guest.sendAction("score", { type: "score", cat: "chance" });
    expect(JSON.stringify(host.state)).toBe(beforeIllegal);
    expect(pair.version()).toBe(versionAfter);
  });

  it("keeps the host running while a peer is gone, then catches it up and lets it act on reconnect", async () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    playUntilTurn(sessions, 0);

    const victim = pair.peers[1]!;
    pair.disconnectPeer(victim.uid);
    const versionBefore = pair.version();
    playTurn(sessions, 0);
    expect(pair.version()).toBeGreaterThan(versionBefore);

    const room = pair.reconnectPeer(victim.uid);
    const fresh = makeSession();
    const controller = new YahtzeeOnline(room, fresh);
    expect(controller.seat).toBe(1);
    await tick();
    expect(fresh.state).toEqual(host.state);

    playUntilTurn([host, fresh], 1);
    const rollId = host.state!.rollId;
    fresh.roll();
    expect(host.state!.rollId).toBe(rollId + 1);
    expect(fresh.state!.dice).toEqual(host.state!.dice);
  });
});
