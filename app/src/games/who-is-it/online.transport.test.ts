/*
 * Transport-level test: two RoomContexts (host + guest) drive the real
 * WhoOnline controller, so host authority, guest intents, secret replay on
 * reconnect and state redaction are exercised on top of the pure rules.
 */
import { describe, expect, it } from "vitest";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { FACE_COUNT, QUESTIONS, type WhoIsItState } from "./logic";
import type { OnlineWhoAction } from "./online";
import { WhoOnline } from "./online-controller";
import { WhoIsItSession } from "./session";

function setup() {
  const pair = createTestRoomPair<WhoIsItState, OnlineWhoAction>({ gameId: "who-is-it" });
  const hostSession = new WhoIsItSession({}, { random: () => 0.5 });
  const host = new WhoOnline(pair.host, hostSession);
  const guestSession = new WhoIsItSession({}, { random: () => 0.5 });
  const guest = new WhoOnline(pair.guest, guestSession);
  hostSession.startOnline();
  return { pair, host, hostSession, guest, guestSession };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const qid = (index: number) => QUESTIONS[index]?.id ?? "woman";

describe("who-is-it online transport", () => {
  it("applies a guest intent on the host and keeps both seats in sync", () => {
    const { hostSession, guest, guestSession } = setup();

    guest.send({ type: "ask", qid: qid(0) });

    expect(hostSession.state.log).toHaveLength(1);
    expect(guestSession.state.log).toEqual(hostSession.state.log);
    expect(hostSession.state.turn).toBe(0);
    expect(guestSession.state.turn).toBe(0);
    expect(hostSession.state.actions).toEqual([0, 1]);
  });

  it("rejects an illegal or out-of-turn guest intent without changing host state", () => {
    const { hostSession, guest } = setup();
    const before = JSON.stringify(hostSession.state);

    // Illegal: unknown question id, still the guest's turn.
    guest.send({ type: "ask", qid: "not-a-question" });
    expect(JSON.stringify(hostSession.state)).toBe(before);

    // Legal: the guest asks and the host applies it.
    guest.send({ type: "ask", qid: qid(0) });
    const afterAsk = JSON.stringify(hostSession.state);
    expect(afterAsk).not.toBe(before);

    // Out of turn: it is the host's turn now.
    guest.send({ type: "ask", qid: qid(1) });
    expect(JSON.stringify(hostSession.state)).toBe(afterAsk);
  });

  it("reconnects mid-match with the latest state and replays the own secret", async () => {
    const { pair, host, hostSession, guest } = setup();
    guest.send({ type: "ask", qid: qid(0) });

    guest.destroy();
    pair.disconnectGuest();
    host.send({ type: "ask", qid: qid(1) });
    host.send({ type: "flip", card: 3 });
    const latest = hostSession.state;

    const guestRoom = pair.reconnectGuest();
    const guestSession = new WhoIsItSession({}, { random: () => 0.5 });
    const reconnected = new WhoOnline(guestRoom, guestSession);
    expect(reconnected.seat).toBe(1);
    await tick();

    expect(guestSession.state.turn).toBe(latest.turn);
    expect(guestSession.state.log).toEqual(latest.log);
    expect(guestSession.state.actions).toEqual(latest.actions);
    // Secret replay: the guest recovered its own character and board only.
    expect(guestSession.state.secrets[1]).toBe(latest.secrets[1]);
    expect(guestSession.state.secrets[0]).toBe(-1);
    expect(guestSession.state.flipped[1]).toEqual(latest.flipped[1]);
    expect(guestSession.state.flipped[0]).toEqual([]);
    expect(guestSession.state.wrong[1]).toEqual(latest.wrong[1]);

    guestSession.ask(qid(2));
    expect(hostSession.state.log).toHaveLength(3);
  });

  it("publishes a redacted state without either secret character", () => {
    const { pair, host, hostSession, guest } = setup();
    guest.send({ type: "ask", qid: qid(0) });
    host.send({ type: "flip", card: 0 });
    host.send({ type: "flip", card: 1 });
    host.send({ type: "rule", key: "autoFlip", value: true });
    host.send({ type: "guess", card: (hostSession.state.secrets[1] + 1) % FACE_COUNT });
    guest.send({ type: "ask", qid: qid(1) });
    host.send({ type: "timeout" });

    const full = hostSession.state;
    expect(full.wrong[0].length).toBeGreaterThan(0);
    expect(full.skipped[0]).toBeGreaterThan(0);
    expect(full.flipped[0].filter(Boolean).length).toBeGreaterThan(0);
    expect(full.settings.autoFlip[0]).toBe(true);

    const published = pair.state();
    expect(published).not.toBeNull();
    if (!published) throw new Error("host has not published a state");

    // Exactly the fields redactWhoState hides while the round is playing.
    expect(published.secrets).toEqual([-1, -1]);
    expect(published.secrets).not.toContain(full.secrets[0]);
    expect(published.secrets).not.toContain(full.secrets[1]);
    expect(published.flipped).toEqual([[], []]);
    expect(published.wrong).toEqual([[], []]);
    expect(published.skipped).toEqual([0, 0]);
    expect(published.settings.autoFlip).toEqual([false, false]);
  });
});
