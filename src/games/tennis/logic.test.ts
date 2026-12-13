import { describe, expect, it } from "vitest";
import {
  C,
  G,
  generateLevel,
  hitBall,
  inServiceBox,
  isIn,
  isLevelSolvable,
  landPos,
  levelBeatable,
  levelProblems,
  pointLabel,
  scorePoint,
  serveBall,
  serveTarget,
  sideOf,
  stepBall,
  type Ball,
  type ScoreState,
} from "./logic";

function freshScore(): ScoreState {
  return { pts: [0, 0], games: [0, 0], server: 1 };
}

function simulate(ball: Ball, maxSteps = 4000): { bounced: boolean; netHit: boolean; x: number; y: number } {
  let current = ball;
  let netHit = false;
  for (let i = 0; i < maxSteps; i += 1) {
    const step = stepBall(current, 1 / 240);
    current = step.b;
    netHit = netHit || step.netHit;
    if (step.bounced) return { bounced: true, netHit, x: step.bx, y: step.by };
  }
  return { bounced: false, netHit, x: current.x, y: current.y };
}

describe("tennis scoring", () => {
  it("counts points, games and the server", () => {
    let state = freshScore();
    const first = scorePoint(state, 0, 4);
    expect(first.g.pts).toEqual([1, 0]);
    expect(first.ev).toBe("point");
    expect(first.g.server).toBe(1);
    state = first.g;
    for (let i = 0; i < 3; i += 1) state = scorePoint(state, 0, 4).g;
    expect(state.pts).toEqual([0, 0]);
    expect(state.games).toEqual([1, 0]);
    expect(state.server).toBe(0);
  });

  it("handles deuce, advantage and win by two", () => {
    let state: ScoreState = { pts: [3, 3], games: [0, 0], server: 0 };
    let result = scorePoint(state, 0, 4);
    expect(result.g.pts).toEqual([4, 3]);
    expect(result.ev).toBe("point");
    state = result.g;
    result = scorePoint(state, 1, 4);
    expect(result.g.pts).toEqual([4, 4]);
    state = result.g;
    result = scorePoint(state, 0, 4);
    expect(result.g.pts).toEqual([5, 4]);
    result = scorePoint(result.g, 0, 4);
    expect(result.ev).toBe("game");
    expect(result.g.games).toEqual([1, 0]);
  });

  it("wins the set at target with a two-game lead or sudden death", () => {
    const normal = scorePoint({ pts: [3, 0], games: [1, 0], server: 1 }, 0, 2);
    expect(normal.setWin).toBe(0);
    expect(normal.g.games).toEqual([2, 0]);

    let sudden: ScoreState = { pts: [3, 3], games: [4, 4], server: 1 };
    sudden = scorePoint(sudden, 0, 4).g;
    const decided = scorePoint(sudden, 0, 4);
    expect(decided.ev).toBe("game");
    expect(decided.g.games).toEqual([5, 4]);
    expect(decided.setWin).toBe(0);
  });

  it("labels points like a tennis scoreboard", () => {
    expect(pointLabel([0, 0])).toEqual(["0", "0"]);
    expect(pointLabel([1, 2])).toEqual(["15", "30"]);
    expect(pointLabel([3, 3])).toEqual(["40", "40"]);
    expect(pointLabel([4, 3])).toEqual(["A", "40"]);
    expect(pointLabel([3, 4])).toEqual(["40", "A"]);
  });
});

describe("tennis court geometry", () => {
  it("keeps serves inside the service box at sane power", () => {
    for (const p of [0, 0.3, 0.6, 0.85]) {
      const target = serveTarget(0, p, 0, true);
      expect(inServiceBox(target.x, target.y, 1, true), `p=${p}`).toBe(true);
      const other = serveTarget(1, p, 0, false);
      expect(inServiceBox(other.x, other.y, 0, false), `p=${p}`).toBe(true);
    }
  });

  it("checks court bounds and net proximity", () => {
    expect(isIn(300, 200)).toBe(true);
    expect(isIn(300, 700)).toBe(true);
    expect(isIn(300, C.netY)).toBe(false);
    expect(isIn(90, 200)).toBe(false);
    expect(sideOf(100)).toBe(1);
    expect(sideOf(700)).toBe(0);
  });
});

describe("tennis ball physics", () => {
  it("falls and bounces exactly on the predicted landing spot", () => {
    const ball: Ball = { x: 300, y: 300, z: 100, vx: 0, vy: 0, vz: 0 };
    const predicted = landPos(ball);
    expect(predicted.t).toBeGreaterThan(0);
    const step = stepBall(ball, 0.6);
    expect(step.bounced).toBe(true);
    expect(step.bx).toBeCloseTo(300, 6);
    expect(step.by).toBeCloseTo(300, 6);
    expect(step.b.z).toBeGreaterThanOrEqual(0);
    expect(step.bx).toBeCloseTo(predicted.x, 6);
  });

  it("sends a drive over the net into the opponent half", () => {
    const shot = hitBall(300, 600, 20, 0, 0, 0.5, "drive");
    const landing = simulate(shot);
    expect(landing.bounced).toBe(true);
    expect(landing.netHit).toBe(false);
    expect(landing.y).toBeLessThan(C.netY);
    expect(landing.x).toBeGreaterThanOrEqual(C.x0);
    expect(landing.x).toBeLessThanOrEqual(C.x1);
  });

  it("lands serves inside the correct service box", () => {
    const serve = serveBall(0, 0.6, 0, true, 0);
    const landing = simulate(serve);
    expect(landing.bounced).toBe(true);
    expect(landing.netHit).toBe(false);
    expect(inServiceBox(landing.x, landing.y, 1, true)).toBe(true);
  });

  it("uses the court gravity constant", () => {
    const ball: Ball = { x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0 };
    const step = stepBall(ball, 0.01);
    expect(step.b.vz).toBeCloseTo(-G * 0.01, 6);
  });
});

describe("tennis levels", () => {
  it("generates deterministic, beatable endless levels", () => {
    const first = generateLevel(120, 12345);
    const second = generateLevel(120, 12345);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(levelProblems(first)).toEqual([]);
    expect(levelBeatable(first)).toBe(true);
    expect(isLevelSolvable(first)).toBe(true);
    const otherSeed = generateLevel(120, 999);
    expect(levelProblems(otherSeed)).toEqual([]);
  });

  it("rejects malformed level data", () => {
    const bad = { ...generateLevel(101, 1), speed: 9999, target: 0, surf: "ice" };
    expect(levelProblems(bad).length).toBeGreaterThan(0);
    expect(isLevelSolvable(bad)).toBe(false);
  });
});
