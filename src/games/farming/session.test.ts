// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { FarmSession, type FarmResultInfo } from "./session";

const KEY = "gamespace.v2.farming";

describe("farming session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("stays silent in the constructor (the scene is not attached yet)", () => {
    let hud = 0;
    const session = new FarmSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.state.phase).toBe("play");
  });

  it("records a best time and unlocks the next level on a clean win", () => {
    const results: FarmResultInfo[] = [];
    const session = new FarmSession({ onResult: (info) => results.push(info) });
    session.state.player.money = session.state.target;
    session.state.player.inv.carrot = 1;
    session.state.player.x = session.state.bin[0] + 0.5;
    session.state.player.y = session.state.bin[1] + 0.5;
    session.useAt(session.state.bin[0], session.state.bin[1]);

    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.newBest).toBe(true);
    expect(session.unlocked).toBe(2);
    expect(session.best).not.toBeNull();
  });

  it("does not record a best time or unlock after a cheated win", () => {
    const results: FarmResultInfo[] = [];
    const session = new FarmSession({ onResult: (info) => results.push(info) });
    session.applyCheat("win");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
  });

  it("reports a lost season without unlocking", () => {
    const results: FarmResultInfo[] = [];
    const session = new FarmSession({ onResult: (info) => results.push(info) });
    session.tick(session.state.seasonMs, { x: 0, y: 0 });
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(false);
    expect(session.unlocked).toBe(1);
  });

  it("cycles tools and seeds and can restart the level", () => {
    const session = new FarmSession();
    expect(session.tool).toBe("hoe");
    session.nextTool();
    expect(session.tool).toBe("seed");
    expect(session.seed).toBe("carrot");
    session.cycleSeed();
    expect(session.seed).toBe("tomato");
    session.state.player.money = 1;
    session.restart();
    expect(session.state.player.money).toBe(session.level.startMoney);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 9, bestByLevel: { "3": 45 } }));
    const session = new FarmSession();
    expect(session.levelIndex).toBe(9);
    session.state.player.money = 1;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
    expect(session.cheated).toBe(false);
    expect(session.state.player.money).toBe(session.level.startMoney);
    expect(session.state.phase).toBe("play");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
