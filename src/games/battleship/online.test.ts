import { describe, expect, it, vi } from "vitest";
import { createSeededRandom } from "./logic";
import { mergeBattleSecret, redactBattleState, type BattleOnlineBridge } from "./online";
import { BattleshipSession } from "./session";

function bridge(overrides: Partial<BattleOnlineBridge> = {}): BattleOnlineBridge {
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

describe("battleship online", () => {
  it("hides fleets, intel and money from the public state", () => {
    const online = bridge();
    const session = new BattleshipSession({}, () => 0.5);
    session.setOnline(online);
    session.startOnline();
    const full = session.state;
    const publicState = redactBattleState(full);

    expect(publicState.players[0].ships).toHaveLength(0);
    expect(publicState.players[0].money).toBe(0);
    expect(publicState.players[0].shots).toEqual({});
    expect(publicState.phase).toBe(full.phase);

    const merged = mergeBattleSecret(publicState, { seat: 0, player: full.players[0] });
    expect(merged.players[0]).toEqual(full.players[0]);
    expect(merged.players[1].ships).toHaveLength(0);
  });

  it("runs setup and starts the battle after both players are ready", () => {
    const online = bridge();
    const session = new BattleshipSession({}, createSeededRandom(7));
    session.setOnline(online);
    session.startOnline();
    expect(online.publish).toHaveBeenCalledTimes(1);

    session.applyOnlineAction({ type: "auto" }, 0);
    expect(session.state.players[0].ships.every((ship) => ship.cells)).toBe(true);
    session.applyOnlineAction({ type: "auto" }, 1);
    expect(session.state.players[1].ships.every((ship) => ship.cells)).toBe(true);
    session.applyOnlineAction({ type: "ready" }, 0);
    expect(session.state.players[0].ready).toBe(true);
    expect(session.state.phase).toBe("setup");
    session.applyOnlineAction({ type: "ready" }, 1);

    expect(session.state.phase).toBe("battle");
    expect(session.state.players[0].ready).toBe(true);
    expect(session.state.players[1].ready).toBe(true);
  });
});
