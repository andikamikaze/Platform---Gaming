// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SlotCarsSession, type SlotCarsResult } from "./session";

const KEY = "gamespace.v2.slot-cars";

describe("slot-cars session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts in setup on the unlocked level", () => {
    const session = new SlotCarsSession();
    expect(session.phase).toBe("setup");
    expect(session.levelIndex).toBe(1);
    expect(session.cars).toHaveLength(0);
    expect(session.player).toBeNull();
    expect(session.targetText()).toBe(`P${session.level.target.position} · ${session.level.target.timeSec.toFixed(1)}s`);
  });

  it("counts down and finishes a race on autopilot", () => {
    const results: SlotCarsResult[] = [];
    const session = new SlotCarsSession({ onResult: (result) => results.push(result) });
    session.toggleCheat("auto");
    session.startRace();
    expect(session.phase).toBe("count");
    expect(session.cars).toHaveLength(4);

    let guard = 0;
    while (session.phase !== "over" && guard < 20000) {
      guard += 1;
      session.advance(16.67);
    }
    expect(session.phase).toBe("over");
    expect(results).toHaveLength(1);
    const result = results[0];
    expect(result?.level).toBe(1);
    expect(result?.finished).toBe(true);
    expect(result?.position).toBeGreaterThanOrEqual(1);
    expect(result?.position).toBeLessThanOrEqual(4);
    expect(result?.cheated).toBe(true);
    // Cheat runs never unlock the next level.
    expect(session.unlocked).toBe(1);
  });

  it("freezes the clock while paused and resumes afterwards", () => {
    const session = new SlotCarsSession();
    session.startRace();
    for (let step = 0; step < 300; step += 1) session.advance(16.67);
    expect(session.phase).toBe("race");
    session.setPaused(true);
    const frozen = session.raceMs;
    session.advance(500);
    expect(session.raceMs).toBe(frozen);
    session.setPaused(false);
    session.advance(16.67 * 6);
    expect(session.raceMs).toBeGreaterThan(frozen);
  });

  it("keeps the hint free and marks cheats as assisted", () => {
    const session = new SlotCarsSession();
    expect(session.assisted).toBe(false);
    session.toggleHint();
    expect(session.hintOn).toBe(true);
    expect(session.assisted).toBe(false);
    session.toggleCheat("assist");
    expect(session.cheats.assist).toBe(true);
    expect(session.assisted).toBe(true);
  });

  it("clamps level navigation to the unlocked range", () => {
    const session = new SlotCarsSession();
    session.goTo(50);
    expect(session.levelIndex).toBe(1);
    session.goTo(-3);
    expect(session.levelIndex).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 10,
        cleared: 9,
        bestByLevel: { "4": 40.1 },
        sound: false,
      }),
    );
    const session = new SlotCarsSession();
    expect(session.levelIndex).toBe(10);
    expect(session.unlocked).toBe(10);
    expect(session.soundOn).toBe(false);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.cleared).toBe(false);
    expect(session.bestForLevel(4)).toBeNull();
    expect(session.phase).toBe("setup");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { unlocked?: number; cleared?: number };
    expect(stored.unlocked).toBe(1);
    expect(stored.cleared).toBe(0);
  });
});
