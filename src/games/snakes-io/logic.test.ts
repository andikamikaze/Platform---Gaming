import { describe, expect, it } from "vitest";
import {
  HEAD_R,
  MIN_SEG,
  PLAYER_SEAT,
  SEG,
  START_LEN,
  START_SEGS,
  checkEnd,
  createMatch,
  generateLevel,
  inWall,
  killSnake,
  mulberry32,
  respawnBots,
  segs,
  stepMatch,
  type MatchState,
  type SnakesIoLevelDef,
} from "./logic";
import { levelConfig } from "./levels";

function levelFor(overrides: Partial<SnakesIoLevelDef> = {}): SnakesIoLevelDef {
  return { name: "Test Arena", seed: 1234, walls: 0, food: 26, target: 24, mod: "normal", ...overrides };
}

/** Clears the arena and parks every bot far away so the player is isolated. */
function isolate(state: MatchState): MatchState {
  state.walls = [];
  state.foods = [];
  for (const [index, snake] of state.snakes.entries()) {
    if (index === PLAYER_SEAT) continue;
    snake.wait = 9999;
    snake.x = 30;
    snake.y = 30;
    snake.path = [{ x: 30, y: 30 }];
  }
  const me = state.snakes[PLAYER_SEAT];
  if (me) {
    me.wait = 0;
    me.x = 300;
    me.y = 300;
    me.ang = 0;
    me.path = [{ x: 300, y: 300 }];
  }
  return state;
}

describe("snakes-io logic", () => {
  it("mulberry32 is deterministic per seed", () => {
    const a = mulberry32(99);
    const b = mulberry32(99);
    const c = mulberry32(100);
    const first = [a(), a(), a()];
    expect(first).toEqual([b(), b(), b()]);
    expect(first).not.toEqual([c(), c(), c()]);
  });

  it("generates deterministic arenas with four spawns and the requested orbs", () => {
    const first = generateLevel(8919, 1, 0, 26);
    const second = generateLevel(8919, 1, 0, 26);
    expect(first).toEqual(second);
    expect(first.fallback).toBe(false);
    expect(first.spawns).toHaveLength(4);
    expect(first.foods).toHaveLength(26);
    for (const wall of first.walls) {
      expect(wall[0]).toBeGreaterThanOrEqual(0);
      expect(wall[1]).toBeGreaterThanOrEqual(0);
      expect(wall[0] + wall[2]).toBeLessThanOrEqual(600);
      expect(wall[1] + wall[3]).toBeLessThanOrEqual(600);
    }
  });

  it("builds a full deterministic match with staggered turn order", () => {
    const level = levelConfig(1);
    const first = createMatch(level, 1);
    const second = createMatch(level, 1);
    expect(first.seed).toBe(second.seed);
    expect(first.snakes).toEqual(second.snakes);
    expect(first.walls).toEqual(second.walls);
    expect(first.snakes).toHaveLength(4);
    expect(first.snakes.map((snake) => snake.wait).sort((a, b) => a - b)).toEqual([0, 0.45, 0.9, 1.35]);
    for (const snake of first.snakes) {
      expect(snake.path.length).toBeGreaterThan(1);
      expect(Number.isFinite(snake.x) && Number.isFinite(snake.y)).toBe(true);
    }
  });

  it("always moves forward and steers only by turning", () => {
    const state = isolate(createMatch(levelFor(), 1));
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    stepMatch(state, 0.1);
    expect(me.x).toBeCloseTo(300 + 106 * 0.1, 3);
    expect(me.y).toBeCloseTo(300, 3);

    const before = me.ang;
    stepMatch(state, 0.1, { steer: 1, boost: false, aim: null });
    expect(me.ang).toBeCloseTo(before + me.turnRate * 0.1, 5);

    const aimed = me.ang;
    stepMatch(state, 0.1, { steer: 0, boost: false, aim: aimed + Math.PI / 2 });
    expect(me.ang).toBeGreaterThan(aimed);
    expect(me.ang).toBeLessThanOrEqual(aimed + me.turnRate * 0.1 + 1e-9);
  });

  it("grows and scores when eating an orb", () => {
    const state = isolate(createMatch(levelFor(), 1));
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    const before = me.len;
    state.foods = [{ x: me.x + 10, y: me.y, v: 1, r: 4.5 }];
    stepMatch(state, 0.05);
    expect(me.len).toBe(before + 2 * SEG);
    expect(me.score).toBe(10);
    // The yellow orb is replaced by spawnFood.
    expect(state.foods).toHaveLength(1);
  });

  it("keeps orange orbs from being replaced when eaten", () => {
    const state = isolate(createMatch(levelFor(), 1));
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    const before = me.len;
    state.foods = [{ x: me.x + 10, y: me.y, v: 2, r: 4 }];
    stepMatch(state, 0.05);
    expect(me.len).toBe(before + 3 * SEG);
    expect(me.score).toBe(15);
    expect(state.foods).toHaveLength(0);
  });

  it("dies when the head hits a wall", () => {
    const state = isolate(createMatch(levelFor(), 1));
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    state.walls = [[320, 260, 80, 80]];
    me.x = 310;
    me.y = 300;
    me.path = [{ x: 310, y: 300 }];
    stepMatch(state, 0.1);
    expect(me.alive).toBe(false);
    expect(state.status).toBe("over");
  });

  it("dies on rival bodies but not on its own", () => {
    const state = isolate(createMatch(levelFor(), 1));
    const me = state.snakes[PLAYER_SEAT];
    const rival = state.snakes[1];
    if (!me || !rival) throw new Error("missing snakes");
    rival.alive = true;
    rival.path = [{ x: 320, y: 300 }];
    stepMatch(state, 0.1);
    expect(me.alive).toBe(false);

    const safe = isolate(createMatch(levelFor(), 1));
    const own = safe.snakes[PLAYER_SEAT];
    if (!own) throw new Error("missing player");
    own.path = [
      { x: 300, y: 300 },
      { x: 312, y: 300 },
    ];
    stepMatch(safe, 0.1);
    expect(own.alive).toBe(true);
  });

  it("burns length while boosting, never below the minimum", () => {
    const state = isolate(createMatch(levelFor(), 1));
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    me.len = START_LEN + 4 * SEG;
    const before = me.len;
    for (let i = 0; i < 6; i += 1) stepMatch(state, 0.1, { steer: 0, boost: true, aim: null });
    expect(me.len).toBe(before - SEG);

    me.len = MIN_SEG * SEG;
    for (let i = 0; i < 12; i += 1) stepMatch(state, 0.1, { steer: 0, boost: true, aim: null });
    expect(segs(me)).toBe(MIN_SEG);
  });

  it("ends the level when the player reaches the target length", () => {
    const state = createMatch(levelFor({ target: 20 }), 1);
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    me.len = 20 * SEG;
    checkCollisionsSafe(state);
    checkEnd(state);
    expect(state.status).toBe("over");
    expect(state.winner).toBe(PLAYER_SEAT);
  });

  it("ends the level when the player dies", () => {
    const state = createMatch(levelFor(), 1);
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    killSnake(state, me);
    checkEnd(state);
    expect(state.status).toBe("over");
    expect(state.winner).not.toBe(PLAYER_SEAT);
  });

  it("keeps a survival match running at the target and ends it when the player dies", () => {
    const state = createMatch(levelFor({ target: 20 }), 1, { survival: true, tier: 3 });
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    me.len = 24 * SEG;
    checkEnd(state);
    expect(state.status).toBe("running");

    killSnake(state, me);
    checkEnd(state);
    expect(state.status).toBe("over");
    expect(state.reason).toBe("You were eliminated.");
  });

  it("respawns dead bots with higher stats on a higher survival tier", () => {
    const state = createMatch(levelFor(), 1, { survival: true, tier: 1 });
    const bots = state.snakes.filter((snake) => snake.ai);
    const speedBefore = bots[0]?.speed ?? 0;
    for (const bot of bots) killSnake(state, bot);
    expect(respawnBots(state, 12)).toBe(bots.length);
    expect(bots.every((bot) => bot.alive)).toBe(true);
    expect(bots[0]?.speed ?? 0).toBeGreaterThan(speedBefore);
    expect(state.tier).toBe(12);
  });

  it("drops orange orbs along a dead snake", () => {
    const state = createMatch(levelFor(), 1);
    const me = state.snakes[PLAYER_SEAT];
    if (!me) throw new Error("missing player");
    const before = state.foods.length;
    me.path = Array.from({ length: 40 }, (_, i) => ({ x: 120 + i * 4, y: 120 }));
    killSnake(state, me);
    const dropped = state.foods.filter((food) => food.v === 2);
    expect(dropped.length).toBeGreaterThan(0);
    expect(state.foods.length).toBe(before + dropped.length);
  });

  it("keeps the bot brains producing finite, legal movement", () => {
    const state = createMatch(levelConfig(1), 1);
    const starts = state.snakes.map((snake) => ({ x: snake.x, y: snake.y }));
    for (let i = 0; i < 600; i += 1) {
      stepMatch(state, 1 / 60, { steer: 0, boost: false, aim: null });
      if (state.status === "over") break;
    }
    for (const snake of state.snakes) {
      expect(Number.isFinite(snake.x), snake.name).toBe(true);
      expect(Number.isFinite(snake.y), snake.name).toBe(true);
      expect(Number.isFinite(snake.ang), snake.name).toBe(true);
      expect(snake.path.length).toBeGreaterThan(0);
    }
    const moved = state.snakes.some((snake, index) => {
      const start = starts[index];
      return start !== undefined && (snake.x !== start.x || snake.y !== start.y);
    });
    expect(moved).toBe(true);
  });

  it("detects walls with the given padding", () => {
    const walls = [[100, 100, 50, 50] as const];
    expect(inWall(walls, 99, 120, 2)).toBe(true);
    expect(inWall(walls, 99, 120, 0)).toBe(false);
    expect(inWall(walls, 160, 160, 0)).toBe(false);
    expect(inWall(walls, 160, 160, 11)).toBe(true);
  });

  it("exposes the arena constants and starts with legacy length", () => {
    expect(START_LEN).toBe(START_SEGS * SEG);
    expect(HEAD_R).toBe(7);
  });
});

function checkCollisionsSafe(state: MatchState): void {
  // Keep the test focused: no walls or rival bodies between here and checkEnd.
  state.walls = [];
  for (const snake of state.snakes) {
    if (snake.id === PLAYER_SEAT) continue;
    snake.path = [{ x: 30, y: 30 }];
  }
}
