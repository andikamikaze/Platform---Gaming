// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { HIT_POINTS, buildAutoPlan, hitWindow, waveDuration } from "./logic";
import { WhackAMoleSession, type LevelResult } from "./session";

describe("whack-a-mole session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("scores a mole whack on the wave clock", () => {
    const session = new WhackAMoleSession();
    const event = session.waveState.wave.events.find((entry) => entry.kind === "m");
    if (!event) throw new Error("expected a mole in the first wave");
    const outcome = session.whack(event.hole, hitWindow(event).start + 0.01);
    expect(outcome.kind).toBe("mole");
    expect(session.score).toBe(HIT_POINTS);
    expect(session.waveState.waveHits).toBe(1);
  });

  it("flags cheat wins and does not save progress", () => {
    const results: LevelResult[] = [];
    const session = new WhackAMoleSession({ onResult: (result) => results.push(result) });
    const unlocked = session.unlocked;
    session.toggleCheat("reveal");
    expect(session.cheated).toBe(true);
    session.instantWin();
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.final).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(unlocked);
  });

  it("restarts a run at the unlocked level with a clean score", () => {
    const session = new WhackAMoleSession();
    session.addScore(100);
    expect(session.score).toBe(100);
    session.restartRun();
    expect(session.score).toBe(0);
    expect(session.levelIndex).toBe(session.unlocked);
    expect(session.waveState.elapsed).toBe(0);
  });

  it("clears a wave, unlocks the next level and reports the result once", () => {
    const results: LevelResult[] = [];
    const session = new WhackAMoleSession({ onResult: (result) => results.push(result) });
    const startLevel = session.levelIndex;
    const startUnlocked = session.unlocked;
    const plan = buildAutoPlan(session.waveState.wave, 0);
    for (const entry of plan) session.whack(entry.hole, entry.at);
    expect(session.passed).toBe(true);
    session.tick(waveDuration(session.waveState.wave) + 1);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.final).toBe(false);
    expect(session.unlocked).toBe(Math.max(startUnlocked, startLevel + 1));
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.whack-a-mole",
      JSON.stringify({ schema: 1, unlocked: 6, bestScore: 1200, seenHelp: true }),
    );
    const session = new WhackAMoleSession();
    expect(session.levelIndex).toBe(6);
    expect(session.bestScore).toBe(1200);
    session.addScore(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.waveState.elapsed).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.whack-a-mole") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
