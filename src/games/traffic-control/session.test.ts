// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { TrafficSession, type TrafficResult } from "./session";

describe("traffic control session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not emit HUD or result events from the constructor", () => {
    let hud = 0;
    let result = 0;
    new TrafficSession({ onHud: () => (hud += 1), onResult: () => (result += 1) });
    expect(hud).toBe(0);
    expect(result).toBe(0);
  });

  it("starts in intro, then opens the junction", () => {
    const session = new TrafficSession();
    expect(session.state.phase).toBe("intro");
    expect(session.trySwitch()).toBe(false);
    session.startGame();
    expect(session.state.phase).toBe("running");
    expect(session.trySwitch()).toBe(true);
    expect(session.state.yellow).toBeGreaterThan(0);
  });

  it("toggles duel mode deterministically before the start", () => {
    const a = new TrafficSession();
    const b = new TrafficSession();
    a.setMode("duel");
    b.setMode("duel");
    expect(a.state.mode).toBe("duel");
    expect(a.state.controller).toBe(b.state.controller);
    expect(a.state.first).toBe(b.state.first);
    a.setMode("solo");
    expect(a.state.mode).toBe("solo");
    expect(a.state.controller).toBe(0);
  });

  it("marks cheated runs and still unlocks the next level on a win", () => {
    const results: TrafficResult[] = [];
    const session = new TrafficSession({ onResult: (result) => results.push(result) });
    session.startGame();
    session.cheatAction("pass5");
    session.cheatAction("pass5");
    expect(session.state.phase).toBe("over");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.best).toBe(0);
    expect(session.unlocked).toBe(2);
  });

  it("records a best score on an unassisted win and unlocks the next level", () => {
    const results: TrafficResult[] = [];
    const session = new TrafficSession({ onResult: (result) => results.push(result) });
    session.startGame();
    // Drive the autopilot directly: this exercises the settled-run path.
    session.state.cheats.auto = true;
    let guard = 0;
    while (session.state.phase === "running" && guard < 20000) {
      session.tick(60);
      guard += 1;
    }
    expect(session.state.phase).toBe("over");
    expect(session.state.over?.kind).toBe("win");
    expect(results).toHaveLength(1);
    expect(session.best).toBeGreaterThanOrEqual(10);
    expect(session.unlocked).toBe(2);
  }, 60_000);

  it("restarts the same level and keeps progress", () => {
    const session = new TrafficSession();
    session.startGame();
    session.state.cheats.auto = true;
    for (let i = 0; i < 100; i += 1) session.tick(60);
    expect(session.state.time).toBeGreaterThan(0);
    expect(session.state.cars.length).toBeGreaterThan(0);
    session.restart();
    expect(session.state.time).toBe(0);
    expect(session.state.passed).toBe(0);
    expect(session.state.phase).toBe("running");
    expect(session.unlocked).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.traffic-control",
      JSON.stringify({ schema: 1, unlocked: 7, best: 120 }),
    );
    const session = new TrafficSession();
    expect(session.levelIndex).toBe(7);
    expect(session.best).toBe(120);
    session.startGame();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.state.phase).toBe("running");
    expect(session.state.passed).toBe(0);
    expect(session.state.mode).toBe("solo");

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.traffic-control") ?? "{}") as {
      unlocked?: number;
      best?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toBe(0);
  });
});
