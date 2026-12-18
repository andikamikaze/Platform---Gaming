// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SHIP_KEYS } from "./logic";
import { ShipCombatSession } from "./session";

const KEY = "gamespace.v2.ship-combat";

describe("ShipCombatSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, level: 12, best: 500, wins: 8, losses: 3 }),
    );
    const session = new ShipCombatSession({}, () => 0.5);
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(500);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.state.score).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      best?: number;
      wins?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.best).toBe(0);
    expect(stored.wins).toBe(0);
  });
});

describe("ShipCombatSession ship selection", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("launches the hull that was picked", () => {
    for (const key of SHIP_KEYS) {
      const session = new ShipCombatSession({}, () => 0.5);
      session.selectShip(key);
      expect(session.state.players[0]?.ship).toBe(key);
      session.start(key, 1);
      expect(session.state.players[0]?.ship).toBe(key);
    }
  });

  it("keeps the chosen hull across a restart", () => {
    const session = new ShipCombatSession({}, () => 0.5);
    session.selectShip("carrier");
    session.start("carrier", 1);
    session.restart();
    expect(session.state.players[0]?.ship).toBe("carrier");
  });
});
