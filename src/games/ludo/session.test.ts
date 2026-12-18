// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "./logic";
import { LudoSession, type LudoResult } from "./session";

const KEY = "gamespace.v2.ludo";

/** Drives both seats until the match ends, like the scene's timers would. */
function autoPlay(session: LudoSession, maxSteps = 4000): number {
  let steps = 0;
  while (!session.over && steps < maxSteps) {
    steps += 1;
    if (session.canHumanRoll) session.rollHuman();
    else if (session.canHumanChoose) session.choosePawn(session.state.movable[0] ?? 0);
    else if (session.needsAi) session.aiStep();
    else break;
  }
  return steps;
}

describe("ludo session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts at level 1 without emitting HUD events during construction", () => {
    let hud = 0;
    const session = new LudoSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.levelLabel).toBe("1/100");
    expect(session.objectiveLabel).toBe("Win the match");
    expect(session.state.pawns[0]).toHaveLength(4);
    expect(session.state.pawns[1]).toHaveLength(4);
  });

  it("plays a whole match to a single reported result", () => {
    const results: LudoResult[] = [];
    const session = new LudoSession({ onResult: (result) => results.push(result) }, mulberry32(5));
    const steps = autoPlay(session);
    expect(steps).toBeLessThan(4000);
    expect(session.over).toBe(true);
    expect(results).toHaveLength(1);
    expect(session.score.wins + session.score.losses).toBe(1);
    const result = results[0];
    expect(result?.winner).toBe(session.state.winner);
  });

  it("releases a yard pawn with a forced six", () => {
    const session = new LudoSession({}, () => 0.1);
    session.armDice(6);
    expect(session.forceDice).toBe(6);
    expect(session.rollHuman()).toBe(true);
    expect(session.forceDice).toBeNull();
    expect(session.state.dice).toBe(6);
    expect(session.canHumanChoose).toBe(true);
    expect(session.choosePawn(0)).toBe(true);
    expect(session.state.pawns[0][0]).toBe(0);
  });

  it("marks an instant-win cheat as not cleared", () => {
    const results: LudoResult[] = [];
    const session = new LudoSession({ onResult: (result) => results.push(result) }, () => 0.1);
    session.winInstantly();
    expect(session.over).toBe(true);
    expect(session.state.winner).toBe(0);
    expect(results[0]?.cleared).toBe(false);
    expect(results[0]?.cheated).toBe(true);
  });

  it("offers a hint only while a pawn must be picked", () => {
    const session = new LudoSession({}, () => 0.1);
    expect(session.showHint()).toBeNull();
    session.armDice(6);
    session.rollHuman();
    expect(session.canHumanChoose).toBe(true);
    const hint = session.showHint();
    expect(hint).not.toBeNull();
    expect(session.state.movable).toContain(hint);
    session.clearHint();
    expect(session.hintPawnIndex).toBeNull();
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, lastLevel: 7, bestLevel: 6 }),
    );
    const session = new LudoSession({}, mulberry32(5));
    expect(session.levelIndex).toBe(7);
    expect(session.bestLevel).toBe(6);
    session.score = { wins: 3, losses: 2 };

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.score).toEqual({ wins: 0, losses: 0 });
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      lastLevel?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.lastLevel).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });
});
