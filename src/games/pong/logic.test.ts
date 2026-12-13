import { describe, expect, it } from "vitest";
import {
  ABILITIES,
  H,
  MAX_ANGLE,
  NO_INPUT,
  PADX,
  PH,
  PW,
  type PongState,
  R,
  W,
  applyAbility,
  beginServe,
  centerCorridorOpen,
  clamp,
  controlPad,
  freshCheats,
  generateEndlessLevel,
  initialState,
  launch,
  levelProblems,
  mulberry32,
  paddleHeight,
  predictTrajectory,
  spawnPickup,
  stepBall,
  stepGame,
} from "./logic";
import { pongCampaign, levelConfig } from "./levels";

function stateFor(index = 1): PongState {
  const state = initialState(levelConfig(index));
  beginServe(state, 0, () => 0.5);
  return state;
}

function playing(index = 1): PongState {
  const state = stateFor(index);
  state.phase = "play";
  state.ball = { x: W / 2, y: H / 2, dx: 1, dy: 0 };
  return state;
}

describe("pong logic", () => {
  it("clamps values", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it("derives paddle height from level modifiers, abilities and cheats", () => {
    const state = stateFor(1);
    const cheats = freshCheats();
    expect(paddleHeight(state, 0, cheats)).toBeCloseTo(PH * 1.2);
    expect(paddleHeight(state, 1, cheats)).toBeCloseTo(PH);
    state.fx[0].grow = 5;
    expect(paddleHeight(state, 0, cheats)).toBeCloseTo(PH * 1.55 * 1.2);
    expect(paddleHeight(state, 0, { ...cheats, giant: true })).toBeCloseTo(
      PH * 1.55 * 1.2 * 1.8,
    );
    expect(paddleHeight(state, 1, { ...cheats, tiny: true })).toBeCloseTo(PH * 0.55);
  });

  it("serves toward the receiver and launches inside the max angle", () => {
    const state = stateFor();
    beginServe(state, 1, () => 0.5);
    expect(state.serveDir).toBe(-1);
    beginServe(state, 0, () => 0.5);
    expect(state.serveDir).toBe(1);

    state.phase = "serve";
    launch(state, mulberry32(7));
    expect(state.phase).toBe("play");
    expect(Math.hypot(state.ball.dx, state.ball.dy)).toBeCloseTo(1, 6);
    expect(Math.abs(state.ball.dy)).toBeLessThanOrEqual(Math.sin(0.22) + 1e-9);
    expect(state.ball.dx).toBeGreaterThan(0);
  });

  it("bounces the ball off the top wall", () => {
    const state = playing();
    state.ball = { x: W / 2, y: R + 0.5, dx: 0, dy: -1 };
    stepBall(state, 0.01, freshCheats(), () => 0.5);
    expect(state.ball.y).toBeGreaterThanOrEqual(R);
    expect(state.ball.dy).toBeGreaterThan(0);
  });

  it("returns the ball from the paddle and re-aims the AI error", () => {
    const state = playing();
    state.pads.left = H / 2;
    state.ball = { x: PADX + PW + R + 2, y: H / 2, dx: -1, dy: 0 };
    stepBall(state, 0.02, freshCheats(), () => 0.5);
    expect(state.ball.dx).toBeGreaterThan(0);
    expect(state.lastTouch).toBe(0);
    expect(state.ball.x).toBeGreaterThan(PADX + PW);
  });

  it("keeps the paddle inside the court when steered past the edge", () => {
    const state = stateFor(1);
    const cheats = freshCheats();
    for (let i = 0; i < 200; i += 1) {
      controlPad(state, 0, -1, null, 0.05, cheats);
      controlPad(state, 1, 1, null, 0.05, cheats);
    }
    expect(state.pads.left).toBeCloseTo(paddleHeight(state, 0, cheats) / 2);
    expect(state.pads.right).toBeCloseTo(H - paddleHeight(state, 1, cheats) / 2);
  });

  it("scores for the opposite seat when the ball leaves the court", () => {
    const state = playing();
    state.ball = { x: W + R * 3 + 1, y: H / 2, dx: 1, dy: 0 };
    const events = stepBall(state, 0.001, freshCheats(), () => 0.5);
    expect(events.scored).toBe(0);
  });

  it("consumes a shield instead of conceding", () => {
    const state = playing();
    state.fx[1].shield = 5;
    state.ball = { x: W + R * 3 + 1, y: H / 2, dx: 1, dy: 0 };
    const events = stepBall(state, 0.001, freshCheats(), () => 0.5);
    expect(events.scored).toBeNull();
    expect(events.shieldSave).toBe(1);
    expect(state.fx[1].shield).toBe(0);
    expect(state.ball.dx).toBeLessThan(0);
  });

  it("reflects the ball off obstacles", () => {
    const state = playing(3);
    state.ball = { x: 295, y: 100, dx: 1, dy: 0 };
    stepBall(state, 0.01, freshCheats(), () => 0.5);
    expect(state.ball.dx).toBeLessThan(0);
  });

  it("applies abilities to the right side and duration", () => {
    const state = stateFor(1);
    applyAbility(state, "grow", 0);
    expect(state.fx[0].grow).toBeCloseTo(ABILITIES.grow.dur * 1.25);
    applyAbility(state, "slow", 0);
    expect(state.fx[1].slowed).toBeGreaterThan(0);
    applyAbility(state, "ball", 0);
    expect(state.slowBall).toBeGreaterThan(0);
    applyAbility(state, "shield", 1);
    expect(state.fx[1].shield).toBeGreaterThan(0);
  });

  it("spawns pickups away from obstacles, the center and each other", () => {
    const state = stateFor(20);
    const rng = mulberry32(42);
    for (let i = 0; i < 6; i += 1) spawnPickup(state, rng);
    expect(state.pickups.length).toBeGreaterThan(0);
    const ids = new Set<number>();
    for (const pickup of state.pickups) {
      expect(ids.has(pickup.id)).toBe(false);
      ids.add(pickup.id);
      expect(pickup.x).toBeGreaterThanOrEqual(170);
      expect(pickup.x).toBeLessThanOrEqual(470);
      expect(pickup.y).toBeGreaterThanOrEqual(46);
      expect(pickup.y).toBeLessThanOrEqual(H - 46);
      expect(Math.hypot(pickup.x - W / 2, pickup.y - H / 2)).toBeGreaterThanOrEqual(60);
      for (const o of state.level.obstacles) {
        const nx = clamp(pickup.x, o.x - 20, o.x + o.w + 20);
        const ny = clamp(pickup.y, o.y - 20, o.y + o.h + 20);
        expect(Math.hypot(pickup.x - nx, pickup.y - ny)).toBeGreaterThanOrEqual(15);
      }
    }
  });

  it("launches after the serve countdown and reports a goal through stepGame", () => {
    const serving = stateFor();
    serving.serveT = 0.01;
    const launched = stepGame(serving, 0.02, NO_INPUT, freshCheats(), () => 0.5);
    expect(launched.launched).toBe(true);
    expect(serving.phase).toBe("play");

    const state = playing();
    state.ball = { x: W + R * 3 + 1, y: H / 2, dx: 1, dy: 0 };
    const events = stepGame(state, 0.001, NO_INPUT, freshCheats(), () => 0.5);
    expect(events.scored).toBe(0);
  });

  it("predicts a trajectory that stays inside the court", () => {
    const state = playing(12);
    state.ball = { x: W / 2, y: H / 2, dx: 0.7, dy: 0.7 };
    const points = predictTrajectory(state, freshCheats(), 1.5);
    expect(points.length).toBeGreaterThan(5);
    for (const point of points) {
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(H);
    }
    // The hint never invents a path while serving.
    state.phase = "serve";
    expect(predictTrajectory(state, freshCheats())).toEqual([]);
  });

  it("keeps the center corridor open on every arena", () => {
    for (const level of pongCampaign.levels) {
      expect(centerCorridorOpen(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic endless arenas with valid data", () => {
    for (const index of [101, 102, 110, 150, 500, 1000]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(centerCorridorOpen(first)).toBe(true);
      expect(levelProblems(first)).toEqual([]);
    }
  });

  it("keeps the ball angle bounded by the paddle geometry", () => {
    const state = playing();
    state.pads.left = H / 2;
    // Hit at the very edge of the paddle.
    state.ball = { x: PADX + PW + 1, y: H / 2 + PH / 2 + R - 1, dx: -1, dy: 0 };
    stepBall(state, 0.001, freshCheats(), () => 0.5);
    expect(Math.abs(Math.atan2(state.ball.dy, Math.abs(state.ball.dx)))).toBeLessThanOrEqual(
      MAX_ANGLE + 1e-6,
    );
  });
});
