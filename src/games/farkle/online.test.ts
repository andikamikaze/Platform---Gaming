import { describe, expect, it, vi } from "vitest";
import type { FarkleOnlineBridge } from "./online";
import { FarkleSession } from "./session";

function bridge(overrides: Partial<FarkleOnlineBridge> = {}): FarkleOnlineBridge {
  return {
    seat: 0,
    isHost: true,
    code: "ABC123",
    names: ["Ana", "Budi"],
    send: vi.fn(),
    publish: vi.fn(),
    ...overrides,
  };
}

function makeSession(
  overrides: Partial<FarkleOnlineBridge> = {},
  salt: () => number = () => 0,
): {
  session: FarkleSession;
  online: FarkleOnlineBridge;
} {
  const online = bridge(overrides);
  const session = new FarkleSession({}, {
    later: (_ms, fn) => {
      fn();
      return { cancel() {} };
    },
  }, salt);
  session.setOnline(online);
  return { session, online };
}

/** First salt that reaches the probed opening state, keeping the test deterministic. */
function saltWhere(probe: (session: FarkleSession) => boolean): number {
  for (let salt = 0; salt < 1000; salt += 1) {
    const { session } = makeSession({}, () => salt);
    const matched = probe(session);
    session.dispose();
    if (matched) return salt;
  }
  throw new Error("no deterministic salt found");
}

describe("farkle online", () => {
  it("starts a two-human table and publishes it", () => {
    const { session, online } = makeSession();
    session.startOnline();
    expect(online.publish).toHaveBeenCalled();
    expect(session.state?.phase).toBe("roll");
  });

  it("lets the host apply the acting seat's roll", () => {
    const { session } = makeSession();
    session.startOnline();
    const seat = session.state?.turn ?? 0;
    const before = session.state?.rollSeq ?? 0;
    session.applyOnlineAction({ type: "roll" }, seat);
    expect(session.state?.rollSeq).toBe(before + 1);
  });

  it("shows a guest the published table", () => {
    const host = makeSession();
    host.session.startOnline();
    const published = host.session.state;
    expect(published).not.toBeNull();
    if (!published) return;

    const guest = makeSession({ seat: 1, isHost: false });
    guest.session.applyPublishedState(published);
    expect(guest.session.state).toEqual(published);
    expect(guest.session.onlineSeat).toBe(1);
  });

  it("keeps dice generation on the host: a guest session never advances the RNG", () => {
    const host = makeSession();
    host.session.startOnline();
    const published = host.session.state;
    expect(published).not.toBeNull();
    if (!published) return;

    const guest = makeSession({ seat: 1, isHost: false }, () => 424242);
    guest.session.applyPublishedState(published);
    const before = JSON.stringify(guest.session.state);

    guest.session.applyOnlineAction({ type: "roll" }, 0);
    guest.session.applyOnlineAction({ type: "roll" }, 1);
    guest.session.applyOnlineAction({ type: "bank" }, 1);

    expect(JSON.stringify(guest.session.state)).toBe(before);
    expect(guest.session.state?.dice).toEqual(published.dice);
  });

  it("only sends intents while the local seat is on turn", () => {
    const host = makeSession();
    host.session.startOnline();
    const published = host.session.state;
    expect(published).not.toBeNull();
    if (!published) return;

    const send = vi.fn();
    const guest = makeSession({ seat: 1, isHost: false, send });
    guest.session.applyPublishedState({ ...published, turn: 0 });
    guest.session.roll();
    guest.session.bank();
    guest.session.toggle(0);
    expect(send).not.toHaveBeenCalled();

    guest.session.applyPublishedState({ ...published, turn: 1 });
    guest.session.roll();
    expect(send).toHaveBeenCalledWith({ type: "roll" });
  });

  it("busts the turn pot when the acting seat farkles", () => {
    const salt = saltWhere((session) => {
      session.startOnline();
      const seat = session.state?.turn;
      if (seat === undefined) return false;
      session.applyOnlineAction({ type: "roll" }, seat);
      return session.state?.streak[seat] === 1;
    });
    const { session } = makeSession({}, () => salt);
    session.startOnline();
    const seat = session.state?.turn ?? 0;
    session.applyOnlineAction({ type: "roll" }, seat);

    expect(session.state?.turnPts).toBe(0);
    expect(session.state?.streak[seat]).toBe(1);
    expect(session.state?.totals[seat]).toBe(0);
    expect(session.state?.turn).toBe(seat === 0 ? 1 : 0);
  });
});
