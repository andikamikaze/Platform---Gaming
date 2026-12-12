import { describe, expect, it, vi } from "vitest";
import { redactMonopolyState, type MonopolyOnlineBridge } from "./online";
import { MonopolySession } from "./session";

function bridge(overrides: Partial<MonopolyOnlineBridge> = {}): MonopolyOnlineBridge {
  return {
    seat: 0,
    isHost: true,
    code: "ABC123",
    names: ["Ana", "Budi", "Cici"],
    playerCount: 3,
    send: vi.fn(),
    publish: vi.fn(),
    ...overrides,
  };
}

describe("monopoly online", () => {
  it("starts a three-human table and hides the card order", () => {
    const online = bridge();
    const session = new MonopolySession({});
    session.setOnline(online);
    session.startOnline();

    expect(online.publish).toHaveBeenCalledTimes(1);
    expect(session.state.names).toEqual(["Ana", "Budi", "Cici"]);
    expect(session.state.seatActor).toEqual([0, 1, 3]);
    const publicState = redactMonopolyState(session.state);
    expect(publicState.deckC).toHaveLength(0);
    expect(publicState.deckK).toHaveLength(0);
  });

  it("lets the host apply the acting seat's action", () => {
    const online = bridge();
    const session = new MonopolySession({});
    session.setOnline(online);
    session.startOnline();
    const before = (online.publish as ReturnType<typeof vi.fn>).mock.calls.length;
    const seat = session.state.turn;

    session.applyOnlineAction({ type: "roll" }, seat);

    expect((online.publish as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(before);
  });

  it("maps the guest view to its own seat", () => {
    const host = new MonopolySession({});
    host.setOnline(bridge());
    host.startOnline();

    const guest = new MonopolySession({});
    guest.setOnline(bridge({ seat: 1, isHost: false }));
    guest.applyPublishedState(redactMonopolyState(host.state));

    expect(guest.humanSeat).toBe(1);
    expect(guest.humanPlayer).toBe(host.state.players[1]);
  });

  it("starts a four-human table with four independent seats", () => {
    const online = bridge({ names: ["Ana", "Budi", "Cici", "Dodi"], playerCount: 4 });
    const session = new MonopolySession({});
    session.setOnline(online);
    session.startOnline();

    expect(session.state.players).toHaveLength(4);
    expect(session.state.names).toEqual(["Ana", "Budi", "Cici", "Dodi"]);
    expect(session.state.seatActor).toEqual([0, 1, 3, 4]);
    expect(new Set(session.state.players).size).toBe(4);
  });

  it("keeps a four-human table alive when one seat is bankrupt", () => {
    const online = bridge({ names: ["Ana", "Budi", "Cici", "Dodi"], playerCount: 4 });
    const session = new MonopolySession({});
    session.setOnline(online);
    session.startOnline();
    const state = session.state;
    const eliminated = state.players[1];
    if (!eliminated) throw new Error("seat 1 missing");
    eliminated.bankrupt = true;
    eliminated.cash = 0;
    state.turn = 0;
    state.phase = "settle";
    state.auto = { type: "settle" };

    expect(session.runAuto()).toBe(true);

    expect(state.phase).not.toBe("over");
    expect(state.turn).toBe(2);
  });

  it("rematch rebuilds the match for the same four seats", () => {
    const online = bridge({ names: ["Ana", "Budi", "Cici", "Dodi"], playerCount: 4 });
    const session = new MonopolySession({});
    session.setOnline(online);
    session.startOnline();
    const actors = [...session.state.seatActor];
    const names = [...session.state.names];
    session.state.phase = "over";

    session.applyOnlineAction({ type: "rematch" }, 0);

    expect(session.state.players).toHaveLength(4);
    expect(session.state.seatActor).toEqual(actors);
    expect(session.state.names).toEqual(names);
    expect(session.state.phase).toBe("roll");
  });
});
