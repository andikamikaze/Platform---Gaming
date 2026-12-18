// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateBoard } from "./logic";
import { SnakesSession, type SnakesResult } from "./session";

const KEY = "gamespace.v2.snakes-and-ladders";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("snakes and ladders session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not emit HUD or result events while constructing", () => {
    let hud = 0;
    let results = 0;
    new SnakesSession(
      {
        onHud: () => {
          hud += 1;
        },
        onResult: () => {
          results += 1;
        },
      },
      () => 0,
    );
    expect(hud).toBe(0);
    expect(results).toBe(0);
  });

  it("resolves a forced roll through a ladder and waits for the animation", () => {
    const session = new SnakesSession({}, () => 0);
    session.cheats.nextRoll = 6;
    const outcome = session.roll(0);
    expect(outcome).not.toBeNull();
    expect(outcome?.landing).toBe(7);
    expect(outcome?.final).toBe(35);
    expect(session.positions[0]).toBe(35);
    expect(session.rolls[0]).toBe(1);
    expect(session.phase).toBe("anim");
    expect(session.turn).toBe(1);

    expect(session.completeMove()).toBe(true);
    expect(session.phase).toBe("roll");
    expect(session.turn).toBe(1);
    expect(session.aiNeedsRoll()).toBe(true);
    expect(session.aiRoll()).not.toBeNull();
    expect(session.aiNeedsRoll()).toBe(false);
  });

  it("rejects rolls from the wrong seat", () => {
    const session = new SnakesSession({}, () => 0);
    expect(session.roll(1)).toBeNull();
    expect(session.roll(0)).not.toBeNull();
  });

  it("records a best and unlocks the next level on a clean win", () => {
    const results: SnakesResult[] = [];
    const session = new SnakesSession({ onResult: (result) => results.push(result) }, () => 0.4);
    session.positions[0] = 97;
    const outcome = session.roll(0);
    expect(outcome?.won).toBe(true);
    expect(session.winner).toBe(0);
    session.completeMove();

    expect(session.over).toBe(true);
    expect(session.best).toBe(1);
    expect(session.unlocked).toBe(2);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      won: true,
      rolls: 1,
      best: true,
      cheated: false,
      metTarget: true,
    });
  });

  it("does not save best or unlock after a cheated win", () => {
    const results: SnakesResult[] = [];
    const session = new SnakesSession({ onResult: (result) => results.push(result) }, () => 0.4);
    session.cycleNextRoll();
    session.cycleNextRoll();
    session.cycleNextRoll();
    expect(session.cheats.nextRoll).toBe(3);
    session.positions[0] = 97;
    session.roll(0);
    session.completeMove();

    expect(session.over).toBe(true);
    expect(session.best).toBe(0);
    expect(session.unlocked).toBe(1);
    expect(results[0]).toMatchObject({ won: true, best: false, cheated: true });
  });

  it("keeps the speed setting across restarts and toggles labels", () => {
    const session = new SnakesSession({}, () => 0);
    expect(session.speedLabel).toBe("Chill");
    expect(session.toggleSpeed()).toBe(0.55);
    expect(session.speedLabel).toBe("Fast");
    session.restart();
    expect(session.speed).toBe(0.55);
    expect(session.positions).toEqual([1, 1]);
    expect(session.phase).toBe("roll");
  });

  it("loads a debug seed deterministically", () => {
    const session = new SnakesSession({}, () => 0);
    expect(session.loadSeed("12345")).toBe(true);
    expect(session.level.seed).toBe(0x12345);
    expect(session.level.endless).toBe(true);
    expect(session.cheated).toBe(true);
    const expected = generateBoard(0x12345, "climb");
    expect(session.level.ladders).toEqual(expected.ladders);
    expect(session.level.snakes).toEqual(expected.snakes);
    expect(session.loadSeed("   ")).toBe(false);
  });

  it("stores progress under the gamespace.v2 namespace", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    });
    const session = new SnakesSession({}, () => 0);
    session.restart();
    const saved = store.get("gamespace.v2.snakes-and-ladders");
    expect(saved).toBeDefined();
    expect(JSON.parse(saved ?? "{}")).toMatchObject({ schema: 1, unlocked: 1, lastLevel: 1 });
    expect(store.has("snlCampaignV2")).toBe(false);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 6,
        lastLevel: 4,
        bestByLevel: { "1": 9, "4": 12 },
      }),
    );
    const session = new SnakesSession({}, () => 0);
    expect(session.levelIndex).toBe(4);
    expect(session.unlocked).toBe(6);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.over).toBe(false);
    expect(session.positions).toEqual([1, 1]);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      lastLevel?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.lastLevel).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
