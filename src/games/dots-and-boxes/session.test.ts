import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applySetup, type BoardState } from "./logic";
import { type RoundResult, DotsSession } from "./session";

class MemoryStorage {
  private readonly data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

beforeEach(() => {
  vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function nearWin(): BoardState {
  return applySetup(
    {
      size: 3,
      turn: "p",
      objective: { type: "win" },
      preBoxes: [[0, 0, 1], [0, 1, 1], [0, 2, 1], [1, 0, 1], [1, 1, 1], [1, 2, 1], [2, 0, 1], [2, 1, 1]],
      preEdges: [["h-3-2", 1]],
    },
    1,
  );
}

describe("dots-and-boxes session", () => {
  it("does not emit HUD events from the constructor", () => {
    let hud = 0;
    const session = new DotsSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.state.size).toBe(3);
    expect(session.state.turn).toBe(1);
  });

  it("plays a human move and undoes it", () => {
    const session = new DotsSession();
    expect(session.playHuman("h-0-0")).toBe(0);
    expect(session.state.edges["h-0-0"]).toBe(1);
    expect(session.hasHistory).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.state.edges["h-0-0"]).toBe(0);
    expect(session.hasHistory).toBe(false);
  });

  it("auto-claims a completed box", () => {
    const session = new DotsSession();
    session.state = applySetup(
      {
        size: 3,
        turn: "p",
        objective: { type: "win" },
        preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1]],
      },
      1,
    );
    expect(session.autoClaim()).toBe(1);
    expect(session.you).toBe(1);
    expect(session.state.boxes[0]).toBe(1);
  });

  it("lets the bot move on its turn", () => {
    const session = new DotsSession();
    session.state = { ...session.state, turn: 2 };
    const before = Object.values(session.state.edges).filter(Boolean).length;
    session.botMove();
    const after = Object.values(session.state.edges).filter(Boolean).length;
    expect(after).toBe(before + 1);
  });

  it("saves progress and reports a win", () => {
    const results: RoundResult[] = [];
    const session = new DotsSession({ onRoundEnd: (result) => results.push(result) });
    session.state = nearWin();
    session.playHuman("v-2-3");
    expect(session.over).toBe(true);
    expect(session.objectiveMet).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.you).toBe(9);

    const next = new DotsSession();
    expect(next.levelIndex).toBe(2);
    expect(next.bestScore).toBe(9);
    expect(next.bestLevel).toBe(1);
  });

  it("advances and restarts levels deterministically", () => {
    const session = new DotsSession();
    session.next();
    expect(session.levelIndex).toBe(2);
    session.restart();
    expect(session.levelIndex).toBe(2);
    expect(session.state.size).toBe(3);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const storage = localStorage as unknown as MemoryStorage;
    storage.setItem(
      "gamespace.v2.dots-and-boxes",
      JSON.stringify({ schema: 1, unlocked: 6, completed: 5, bestLevel: 5, bestScore: 42 }),
    );
    const session = new DotsSession();
    expect(session.levelIndex).toBe(6);
    session.cheatGoTo(9);
    expect(session.levelIndex).toBe(9);
    session.toggleDumb();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.cheated).toBe(false);
    expect(session.cheats.dumb).toBe(false);
    expect(session.over).toBe(false);

    const saved = JSON.parse(storage.getItem("gamespace.v2.dots-and-boxes") ?? "{}") as {
      unlocked?: number;
      completed?: number;
      bestScore?: number;
    };
    expect(saved.unlocked).toBe(1);
    expect(saved.completed).toBe(0);
    expect(saved.bestScore).toBe(0);
  });
});
