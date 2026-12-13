import { describe, expect, it, vi } from "vitest";
import { createSeededRandom } from "./logic";
import { mergePokerSecret, redactPokerState, type PokerOnlineBridge } from "./online";
import { PokerSession } from "./session";

function bridge(overrides: Partial<PokerOnlineBridge> = {}): PokerOnlineBridge {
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

function session(overrides: Partial<PokerOnlineBridge> = {}): {
  table: PokerSession;
  online: PokerOnlineBridge;
} {
  const online = bridge(overrides);
  const table = new PokerSession({}, { later: (_ms, fn) => fn() }, createSeededRandom(7));
  table.setOnline(online);
  return { table, online };
}

describe("poker online", () => {
  it("hides hole cards and the deck, but keeps showdown cards", () => {
    const { table } = session();
    table.startOnline();
    const full = table.state;
    expect(full).not.toBeNull();
    if (!full) return;

    const publicState = redactPokerState(full);
    expect(publicState.deck).toHaveLength(0);
    expect(publicState.players.every((player) => player.hole.every((card) => card.r === 0))).toBe(true);

    const merged = mergePokerSecret(publicState, { seat: 1, hole: full.players[1]?.hole ?? [] });
    expect(merged.players[1]?.hole).toEqual(full.players[1]?.hole);
  });

  it("deals a human table and accepts the acting seat's move", () => {
    const { table, online } = session();
    table.startOnline();

    const state = table.state;
    expect(state?.players).toHaveLength(2);
    expect(state?.players[0]?.name).toBe("Ana");
    expect(state?.players[1]?.name).toBe("Budi");
    expect(state?.players.every((player) => !player.ai)).toBe(true);

    const calls = (online.publish as ReturnType<typeof vi.fn>).mock.calls.length;
    const seat = state?.turnIdx ?? -1;
    expect(seat).toBeGreaterThanOrEqual(0);
    if (seat >= 0) table.applyOnlineAction({ type: "act", kind: "call" }, seat);
    expect((online.publish as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(calls);
  });
});
