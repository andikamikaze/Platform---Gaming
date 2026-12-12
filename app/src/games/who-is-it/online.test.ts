import { describe, expect, it, vi } from "vitest";
import { QUESTIONS, type WhoIsItState } from "./logic";
import { mergeWhoSecret, redactWhoState, type WhoHandSecret, type WhoOnlineBridge } from "./online";
import { WhoIsItSession } from "./session";

function bridge(overrides: Partial<WhoOnlineBridge> = {}): WhoOnlineBridge {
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

function secretFor(state: WhoIsItState, seat: 0 | 1): WhoHandSecret {
  return {
    seat,
    secret: state.secrets[seat],
    flipped: state.flipped[seat].slice(),
    wrong: state.wrong[seat].slice(),
    skipped: state.skipped[seat],
    autoFlip: false,
  };
}

describe("who-is-it online data", () => {
  it("hides both cards and private boards while playing, reveals at round end", () => {
    const session = new WhoIsItSession({}, { random: () => 0.5 });
    const online = bridge();
    session.setOnline(online);
    session.startOnline();
    const full = session.state;

    const redacted = redactWhoState(full);
    expect(redacted.secrets).toEqual([-1, -1]);
    expect(redacted.flipped).toEqual([[], []]);

    const ended = { ...full, phase: "roundEnd" as const };
    expect(redactWhoState(ended).secrets).toEqual(full.secrets);
  });

  it("restores only the viewer's private card and board", () => {
    const session = new WhoIsItSession({}, { random: () => 0.5 });
    session.setOnline(bridge());
    session.startOnline();
    const full = session.state;
    const merged = mergeWhoSecret(redactWhoState(full), secretFor(full, 1));

    expect(merged.secrets[1]).toBe(full.secrets[1]);
    expect(merged.secrets[0]).toBe(-1);
    expect(merged.flipped[1]).toEqual(full.flipped[1]);
  });
});

describe("who-is-it online session", () => {
  it("lets the host start and apply a turn action", () => {
    const online = bridge();
    const session = new WhoIsItSession({}, { random: () => 0.5 });
    session.setOnline(online);
    session.startOnline();
    expect(online.publish).toHaveBeenCalledTimes(1);
    expect(session.state.phase).toBe("playing");

    const turn = session.state.turn;
    session.applyOnlineAction({ type: "ask", qid: QUESTIONS[0]?.id ?? "woman" }, turn);
    expect(online.publish).toHaveBeenCalledTimes(2);
    expect(session.state.log).toHaveLength(1);
  });

  it("shows a guest its own seat and card", () => {
    const host = new WhoIsItSession({}, { random: () => 0.5 });
    host.setOnline(bridge());
    host.startOnline();
    const full = host.state;

    const guest = new WhoIsItSession({}, { random: () => 0.5 });
    guest.setOnline(bridge({ seat: 1, isHost: false }));
    guest.applyPublishedWho(mergeWhoSecret(redactWhoState(full), secretFor(full, 1)));

    expect(guest.viewer()).toBe(1);
    expect(guest.state.secrets[1]).toBe(full.secrets[1]);
    expect(guest.state.secrets[0]).toBe(-1);
  });
});
