import { describe, expect, it } from "vitest";
import {
  BALL_R,
  BOT,
  CY,
  LEFT,
  PLAYER_R,
  RIGHT,
  TOP,
  type BallState,
  type HumanInput,
  type Obstacle,
  blankInput,
  circleRect,
  createMatch,
  generateEndlessLevel,
  isLevelSolvable,
  levelProblems,
  levelSolvable,
  mulberry32,
  simulate,
  stepBall,
} from "./logic";
import { levelConfig } from "./levels";

describe("mini-soccer helpers", () => {
  it("mulberry32 is deterministic for a seed", () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    for (let i = 0; i < 20; i += 1) expect(a()).toBe(b());
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("circleRect pushes a body out and reflects velocity", () => {
    const body = { x: 35, y: 60, vx: 120, vy: 0 };
    const rect: Obstacle = { x: 40, y: 40, w: 40, h: 40 };
    expect(circleRect(body, 10, rect, true)).toBe(true);
    expect(body.x).toBe(30);
    expect(body.vx).toBeLessThan(0);
  });

  it("keeps the kickoff lane open for an empty pitch and blocks a wall", () => {
    expect(levelSolvable([], 52)).toBe(true);
    const wall: Obstacle = { x: 600, y: TOP, w: 40, h: BOT - TOP };
    expect(levelSolvable([wall], 52)).toBe(false);
  });
});

describe("ball physics", () => {
  function ball(overrides: Partial<BallState> = {}): BallState {
    return { x: 440, y: CY, vx: 0, vy: 0, ...overrides };
  }

  it("bounces off the touchline", () => {
    const b = ball({ y: TOP + BALL_R + 1, vy: -200 });
    stepBall(b, 1 / 60, [], 52, false);
    expect(b.y).toBeGreaterThanOrEqual(TOP + BALL_R);
    expect(b.vy).toBeGreaterThan(0);
  });

  it("scores when the ball crosses the right mouth", () => {
    const b = ball({ x: RIGHT - 12, vx: 600 });
    let goal = null;
    for (let i = 0; i < 10 && goal === null; i += 1) goal = stepBall(b, 1 / 60, [], 52, false);
    expect(goal).toBe(0);
  });

  it("scores in the left goal for the red team", () => {
    const b = ball({ x: LEFT + 12, vx: -600 });
    let goal = null;
    for (let i = 0; i < 10 && goal === null; i += 1) goal = stepBall(b, 1 / 60, [], 52, false);
    expect(goal).toBe(1);
  });

  it("bounces instead of scoring outside the mouth", () => {
    const b = ball({ x: RIGHT - 12, y: TOP + 30, vx: 600 });
    let goal = null;
    for (let i = 0; i < 10 && goal === null; i += 1) goal = stepBall(b, 1 / 60, [], 52, false);
    expect(goal).toBeNull();
    expect(b.vx).toBeLessThan(0);
  });
});

describe("match simulation", () => {
  it("builds level 1 with the legacy roster and a controllable outfield player", () => {
    const level = levelConfig(1);
    const state = createMatch({ level, random: mulberry32(3) });
    expect(state.type).toBe("level");
    expect(state.players).toHaveLength(3 + 1 + level.defs);
    expect(state.players[state.ctrl]?.team).toBe(0);
    expect(state.players[state.ctrl]?.role).not.toBe("gk");
    for (const p of state.players) {
      expect(p.x).toBeGreaterThanOrEqual(LEFT + PLAYER_R);
      expect(p.x).toBeLessThanOrEqual(RIGHT - PLAYER_R);
      expect(p.y).toBeGreaterThanOrEqual(TOP + PLAYER_R);
      expect(p.y).toBeLessThanOrEqual(BOT - PLAYER_R);
    }
  });

  it("scores a goal when the ball reaches the right goal mouth", () => {
    const state = createMatch({ level: levelConfig(1), random: mulberry32(4) });
    state.phase = "play";
    state.t = 30;
    for (const p of state.players) {
      p.x = LEFT + 60;
      p.y = p.team === 0 ? TOP + 30 : BOT - 30;
      p.vx = 0;
      p.vy = 0;
    }
    state.players[state.ctrl]!.x = LEFT + 30;
    state.ball = { x: RIGHT - 24, y: CY, vx: 700, vy: 0 };
    const input: HumanInput = blankInput();
    for (let i = 0; i < 30 && state.phase === "play"; i += 1) simulate(state, 1 / 60, [{ team: 0, slot: state.ctrl, inp: input }], null);
    expect(state.score[0]).toBe(1);
    expect(state.phase).toBe("goal");
  });

  it("runs bot AI without producing NaN state", () => {
    const state = createMatch({ level: levelConfig(12), random: mulberry32(5) });
    state.phase = "play";
    const input: HumanInput = blankInput();
    input.x = 1;
    input.y = -0.4;
    input.held = true;
    for (let i = 0; i < 600; i += 1) {
      simulate(state, 1 / 60, [{ team: 0, slot: state.ctrl, inp: input }], null);
      expect(state.phase).not.toBe("lobby");
    }
    for (const p of state.players) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Number.isFinite(p.vx)).toBe(true);
    }
    expect(Number.isFinite(state.ball.x)).toBe(true);
    expect(Number.isFinite(state.ball.y)).toBe(true);
  });
});

describe("endless levels", () => {
  it("generates deterministic, valid and solvable levels past 100", () => {
    for (const n of [101, 102, 110, 150, 500]) {
      const first = generateEndlessLevel(n);
      const second = generateEndlessLevel(n);
      expect(first).toEqual(second);
      expect(first.n).toBe(n);
      expect(first.endless).toBe(true);
      expect(levelProblems(first)).toEqual([]);
      expect(isLevelSolvable(first)).toBe(true);
    }
    expect(generateEndlessLevel(101)).not.toEqual(generateEndlessLevel(102));
  });

  it("rejects malformed levels", () => {
    const bad = { ...levelConfig(1), target: 0 };
    expect(levelProblems(bad).length).toBeGreaterThan(0);
    const outside = { ...levelConfig(1), obstacles: [{ x: RIGHT - 10, y: 100, w: 40, h: 40 }] };
    expect(levelProblems(outside).length).toBeGreaterThan(0);
  });
});
