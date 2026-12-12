import { describe, expect, it, vi } from "vitest";
import { mulberry32 } from "./logic";
import { redactSorryState, type SorryOnlineBridge } from "./online";
import { SorrySession } from "./session";

function bridge(overrides: Partial<SorryOnlineBridge> = {}): SorryOnlineBridge {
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

describe("sorry online", () => {
  it("hides the deck order and forced card from the public state", () => {
    const online = bridge();
    const session = new SorrySession({}, mulberry32(5));
    session.setOnline(online);
    session.startOnline();
    const full = session.state;
    const publicState = redactSorryState(full);

    expect(publicState.level.deck).toHaveLength(0);
    expect(publicState.forcedCard).toBeNull();
    expect(publicState.pawns).toEqual(full.pawns);
  });

  it("lets the host draw for the seat to move and republishes", () => {
    const online = bridge();
    const session = new SorrySession({}, mulberry32(5));
    session.setOnline(online);
    session.startOnline();
    const before = (online.publish as ReturnType<typeof vi.fn>).mock.calls.length;
    const seat = session.state.turn;

    session.applyOnlineAction({ type: "draw" }, seat);

    expect(session.state.phase).toBe("reveal");
    expect((online.publish as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(before);
  });

  it("shows a guest the redacted table", () => {
    const host = new SorrySession({}, mulberry32(5));
    host.setOnline(bridge());
    host.startOnline();

    const guest = new SorrySession({}, mulberry32(5));
    guest.setOnline(bridge({ seat: 1, isHost: false }));
    guest.applyPublishedState(redactSorryState(host.state));

    expect(guest.state.level.deck).toHaveLength(0);
    expect(guest.state.turn).toBe(host.state.turn);
  });
});
