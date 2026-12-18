// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { RallySession } from "./session";

const KEY = "gamespace.v2.rally-racer";

describe("rally-racer session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not emit HUD events from the constructor", () => {
    let hud = 0;
    const session = new RallySession({
      onHud: () => {
        hud += 1;
      },
    });
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.player).toBeDefined();
    expect(session.cars.length).toBeGreaterThanOrEqual(1);
    expect(session.track.par).not.toBeNull();
  });

  it("finishes a campaign lap with the auto-steer assist", () => {
    const results: string[] = [];
    const session = new RallySession({ onResult: (result) => results.push(result.mode) });
    session.toggleCheat("assist");
    session.setControls({ steer: 0, gas: true, brake: false, nitro: false, hand: false });
    let guard = 0;
    while (session.phase !== "done" && guard < 8000) {
      session.advance(100);
      guard += 1;
    }
    expect(session.phase).toBe("done");
    expect(results).toEqual(["campaign"]);
  }, 60_000);

  it("locks endless stages until they are unlocked", () => {
    const session = new RallySession();
    expect(session.canNavigate(100)).toBe(true);
    expect(session.canNavigate(101)).toBe(false);
    expect(session.goTo(101)).toBe(false);
    expect(session.goTo(100)).toBe(true);
    expect(session.levelIndex).toBe(100);
    expect(session.endless).toBe(false);
  });

  it("switches modes without advancing the campaign", () => {
    const session = new RallySession({}, { dateKey: () => "2026-12-10" });
    session.setMode("daily");
    expect(session.mode).toBe("daily");
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.modeInfo.short).toBe("Daily");
  });

  it("wipes saved progress, ghosts and daily records on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 8,
        current: 6,
        bestLevel: 7,
        bestTimes: { "campaign:5": 42.1 },
        bestOverall: 40.2,
        ghosts: { "campaign:5": [1, 2, 3] },
        daily: { "2026-12-10": 38.4 },
      }),
    );
    const session = new RallySession({}, { dateKey: () => "2026-12-10" });
    expect(session.levelIndex).toBe(6);
    expect(session.unlocked).toBe(8);
    expect(session.bestOverall).toBe(40.2);
    expect(session.dailyBest).toBe(38.4);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestOverall).toBeNull();
    expect(session.dailyBest).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestTimes?: object;
      ghosts?: object;
      daily?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestTimes).toEqual({});
    expect(stored.ghosts).toEqual({});
    expect(stored.daily).toEqual({});
  });
});
