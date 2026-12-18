// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "./logic";
import { SorrySession, type SorryResult } from "./session";

const KEY = "gamespace.v2.sorry";

/**
 * Plays a whole level with the human driven by the hint and Blue by its AI.
 * Finishing proves the turn machine always progresses to a winner.
 */
function playLevel(index: number, seed: number, maxSteps = 40000) {
  const random = mulberry32(seed);
  const results: SorryResult[] = [];
  const session = new SorrySession({ onResult: (result) => results.push(result) }, random);
  for (let level = 1; level < index; level += 1) session.next();

  let steps = 0;
  let stuck = 0;
  while (!session.over && steps < maxSteps) {
    steps += 1;
    const state = session.state;
    let acted = false;
    if (state.phase === "anim") acted = session.completeAnim();
    else if (state.phase === "discard") acted = session.endTurn();
    else if (state.turn === 1) acted = session.aiStep();
    else if (state.phase === "draw") acted = session.draw();
    else if (state.phase === "reveal") acted = session.playCard();
    else if (state.phase === "splitpick") {
      const hint = session.showHint();
      acted = session.setSplit(hint?.kind === "split" ? hint.mode : "2+2");
    } else if (state.phase === "choose" || state.phase === "leg") {
      const hint = session.showHint();
      if (hint?.kind === "pawn") {
        acted = session.pick(hint.pl, hint.pi);
      } else if (state.phase === "choose" && state.pick?.kind === "swipe") {
        const pawn = state.pawns[0].findIndex((progress) => progress >= 0 && progress <= 39);
        acted = pawn >= 0 && session.pick(0, pawn);
      } else {
        const pawn = state.pawns[0].findIndex((progress) => progress !== 42);
        acted = pawn >= 0 && session.pick(0, pawn);
      }
    } else {
      acted = session.endTurn();
    }
    stuck = acted ? 0 : stuck + 1;
    if (stuck > 20) break;
  }

  return { session, results, steps };
}

describe("sorry session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("plays a full game to a result", () => {
    const { session, results, steps } = playLevel(1, 7);
    expect(steps).toBeLessThan(40000);
    expect(session.over).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]?.winner).toBe(session.state.winner);
  });

  it("progresses on seeded mid-campaign levels", () => {
    for (const [index, seed] of [
      [12, 3],
      [45, 11],
      [100, 5],
    ] as const) {
      const { session, results } = playLevel(index, seed);
      expect(session.over, `level ${index}`).toBe(true);
      expect(results, `level ${index}`).toHaveLength(1);
    }
  });

  it("unlocks the next level after a human win", () => {
    const session = new SorrySession({}, mulberry32(1));
    session.winInstantly();
    expect(session.over).toBe(true);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.state.winner).toBe(0);
  });

  it("keeps the forced-card cheat for the next human draw", () => {
    const session = new SorrySession({}, mulberry32(1));
    if (session.state.turn !== 0) session.endTurn();
    session.armCard({ t: "n", v: 4 });
    expect(session.draw()).toBe(true);
    expect(session.state.card).toEqual({ t: "n", v: 4 });
    expect(session.state.forcedCard).toBeNull();
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 6,
        lastLevel: 4,
        bestByLevel: { "1": 12, "4": 9 },
      }),
    );
    const session = new SorrySession({}, mulberry32(1));
    expect(session.levelIndex).toBe(4);
    expect(session.unlocked).toBe(6);
    expect(session.best).toBe(9);
    session.state.scores[0] = 3;

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.over).toBe(false);
    expect(session.state.scores).toEqual([0, 0, 0, 0]);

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
