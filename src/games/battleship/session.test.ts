import { afterEach, describe, expect, it, vi } from "vitest";
import { createSeededRandom } from "./logic";
import { BattleshipSession } from "./session";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  } as Storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("battleship session", () => {
  it("unlocks the next level and stores the best score after a win", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    const session = new BattleshipSession({}, createSeededRandom(7));

    session.autoDeploy();
    expect(session.beginBattle()).toBe(true);
    session.state.turn = 0;
    for (const ship of session.state.players[1].ships) {
      for (const [r, c] of ship.cells ?? []) session.fire(r, c);
    }

    expect(session.state.phase).toBe("over");
    expect(session.state.winner).toBe(0);
    expect(session.unlocked).toBe(2);
    const saved = JSON.parse(storage.getItem("gamespace.v2.battleship") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(saved.unlocked).toBe(2);
    expect(saved.bestScore).toBeGreaterThan(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    storage.setItem(
      "gamespace.v2.battleship",
      JSON.stringify({ schema: 1, unlocked: 8, current: 8, bestScore: 500 }),
    );
    const session = new BattleshipSession({}, createSeededRandom(5));
    expect(session.levelIndex).toBe(8);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.state.phase).toBe("setup");
    expect(session.ended).toBe(false);

    const saved = JSON.parse(storage.getItem("gamespace.v2.battleship") ?? "{}") as {
      unlocked?: number;
      current?: number;
      bestScore?: number;
    };
    expect(saved.unlocked).toBe(1);
    expect(saved.current).toBe(1);
    expect(saved.bestScore).toBe(0);
  });

  it("hands placement to player 2 in local mode", () => {
    const session = new BattleshipSession({}, createSeededRandom(3));
    session.setMode("local");
    session.autoDeploy();
    expect(session.beginBattle()).toBe(true);
    expect(session.state.phase).toBe("setup");
    expect(session.setupSide).toBe(1);
    expect(session.viewer).toBe(1);

    session.autoDeploy();
    expect(session.beginBattle()).toBe(true);
    expect(session.state.phase).toBe("battle");
  });
});
