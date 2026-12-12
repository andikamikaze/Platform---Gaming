/*
 * Transport-level test: two RoomContext peers drive the real FarkleOnline
 * controller and FarkleSession, so host authority, the host-only dice RNG,
 * guest intents, illegal-intent rejection and reconnect replay are exercised
 * on top of the pure turn engine.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { selectionScore, type FarkleState } from "./logic";
import type { FarkleOnlineBridge, OnlineFarkleAction } from "./online";
import { FarkleOnline } from "./online-controller";
import { FarkleSession } from "./session";

const NAMES = ["Ana", "Budi"];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

class ManualScheduler {
  private readonly queue: Array<{ fn: () => void; cancelled: boolean }> = [];

  later = (_ms: number, fn: () => void) => {
    const entry = { fn, cancelled: false };
    this.queue.push(entry);
    return {
      cancel: () => {
        entry.cancelled = true;
      },
    };
  };

  flush(): void {
    while (this.queue.some((entry) => !entry.cancelled)) {
      const entry = this.queue.shift();
      if (entry && !entry.cancelled) entry.fn();
    }
  }
}

/** Indices in an order where every prefix is a legal Farkle selection. */
function selectableOrder(dice: readonly number[]): number[] {
  const order: number[] = [];
  const used = new Set<number>();
  for (;;) {
    const next = dice.findIndex(
      (_die, index) => !used.has(index) && selectionScore(dice, [...order, index]) > 0,
    );
    if (next < 0) return order;
    used.add(next);
    order.push(next);
  }
}

const PROBE_BRIDGE: FarkleOnlineBridge = {
  seat: 0,
  isHost: true,
  code: "PROBE",
  names: ["P1", "P2"],
  send: () => {},
  publish: () => {},
};

/** First salt whose opening scenario satisfies the probe, so tests stay deterministic. */
function findSalt(probe: (session: FarkleSession) => boolean): number {
  for (let salt = 0; salt < 1000; salt += 1) {
    const session = new FarkleSession({}, new ManualScheduler(), () => salt);
    session.setOnline(PROBE_BRIDGE);
    session.startOnline();
    const matched = probe(session);
    session.dispose();
    if (matched) return salt;
  }
  throw new Error("no deterministic salt found");
}

function setup(salt = 0) {
  const pair = createTestRoomPair<FarkleState, OnlineFarkleAction>({
    gameId: "farkle",
    maxPlayers: 2,
    players: NAMES.map((name, seat) => ({ uid: `uid-${seat}`, name, seat })),
  });
  const scheduler = new ManualScheduler();
  // The guest gets a different seed on purpose: only the host engine may roll.
  const sessions = NAMES.map((_name, seat) => new FarkleSession({}, scheduler, () => salt + seat));
  const controllers = pair.peers.map(
    (peer, seat) => new FarkleOnline(peer.context, sessions[seat]!),
  );
  sessions[0]!.startOnline();
  return { pair, sessions, controllers, scheduler };
}

describe("farkle online transport", () => {
  it("starts a match where both seats see the same host-rolled dice", () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    const guest = sessions[1]!;
    expect(host.state).not.toBeNull();
    expect(guest.state).toEqual(host.state);

    const turn = host.state!.turn;
    sessions[turn]!.roll();
    const firstDice = [...host.state!.dice];
    expect(firstDice).toHaveLength(6);
    expect(firstDice.every((value) => value >= 1 && value <= 6)).toBe(true);
    expect(guest.state!.dice).toEqual(firstDice);
    expect(guest.state!.rollSeq).toBe(host.state!.rollSeq);
    expect(pair.state()!.dice).toEqual(firstDice);
  });

  it("applies a guest roll, keep and bank on the host and syncs both views", () => {
    const salt = findSalt((session) => {
      if (session.state?.turn !== 1) return false;
      session.applyOnlineAction({ type: "roll" }, 1);
      const state = session.state;
      return state?.phase === "select" && selectableOrder(state.dice).length > 0;
    });
    const { pair, sessions, scheduler } = setup(salt);
    const host = sessions[0]!;
    const guest = sessions[1]!;
    expect(host.state?.turn).toBe(1);

    const rollSeq = host.state!.rollSeq;
    guest.roll();
    expect(host.state!.rollSeq).toBe(rollSeq + 1);
    expect(guest.state).toEqual(host.state);

    const keep = selectableOrder(host.state!.dice)[0]!;
    guest.toggle(keep);
    expect(host.state!.sel).toContain(keep);
    expect(guest.state).toEqual(host.state);

    const before = host.state!.totals[1];
    guest.bank();
    expect(host.state!.totals[1]).toBeGreaterThan(before);
    expect(guest.state).toEqual(host.state);
    scheduler.flush();
    expect(host.state?.turn).toBe(0);
    expect(pair.state()).toEqual(host.state);
  });

  it("rejects an out-of-turn or illegal guest intent without changing the host state", () => {
    const { pair, sessions } = setup();
    const host = sessions[0]!;
    const turn = host.state!.turn;
    const wrongSeat = turn === 0 ? 1 : 0;
    const versionBefore = pair.version();
    const before = JSON.stringify(host.state);

    pair.peers[wrongSeat]!.context.sendAction("roll", { type: "roll" });
    expect(JSON.stringify(host.state)).toBe(before);
    expect(pair.version()).toBe(versionBefore);

    // On turn but before rolling: banking nothing is illegal.
    pair.peers[turn]!.context.sendAction("bank", { type: "bank" });
    expect(JSON.stringify(host.state)).toBe(before);
    expect(pair.version()).toBe(versionBefore);

    // After a roll, an out-of-range keep is illegal.
    pair.peers[turn]!.context.sendAction("roll", { type: "roll" });
    const afterRoll = JSON.stringify(host.state);
    const versionAfterRoll = pair.version();
    pair.peers[turn]!.context.sendAction("toggle", { type: "toggle", index: 99 });
    expect(JSON.stringify(host.state)).toBe(afterRoll);
    expect(pair.version()).toBe(versionAfterRoll);
  });

  it("keeps the host running while a peer is gone, then catches it up and lets it act again", async () => {
    const salt = findSalt((session) => {
      if (session.state?.turn !== 0) return false;
      session.applyOnlineAction({ type: "roll" }, 0);
      const state = session.state;
      return state?.phase === "select" && selectableOrder(state.dice).length > 0;
    });
    const { pair, sessions, scheduler } = setup(salt);
    const host = sessions[0]!;

    // Host opens the turn, then the guest drops.
    host.roll();
    const victim = pair.peers[1]!;
    const versionBefore = pair.version();
    pair.disconnectPeer(victim.uid);

    // Host keeps playing alone: keep one die and bank the turn.
    const keep = selectableOrder(host.state!.dice)[0]!;
    host.toggle(keep);
    host.bank();
    expect(pair.version()).toBeGreaterThan(versionBefore);
    scheduler.flush();
    expect(host.state?.turn).toBe(1);

    // Reconnect: the room replays the current state into a fresh session.
    const room = pair.reconnectPeer(victim.uid);
    const fresh = new FarkleSession({}, scheduler, () => salt + 7);
    const controller = new FarkleOnline(room, fresh);
    expect(controller.seat).toBe(1);
    await tick();
    expect(fresh.state).toEqual(host.state);

    const rollSeq = host.state!.rollSeq;
    room.sendAction("roll", { type: "roll" });
    expect(host.state!.rollSeq).toBe(rollSeq + 1);
    expect(fresh.state).toEqual(host.state);
    expect(fresh.state!.dice).toEqual(host.state!.dice);
  });
});
