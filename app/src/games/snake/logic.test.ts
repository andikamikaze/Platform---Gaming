import { describe, expect, it } from "vitest";
import {
  MAP_IDS,
  START_LEN,
  type SnakeBoardState,
  type SnakeLevelDef,
  botPick,
  canStep,
  floodFree,
  generateArena,
  isLevelSolvable,
  mulberry32,
  pathToFood,
  spawnFor,
  spawnSides,
  tailVacates,
  tickDelay,
} from "./logic";
import { levelConfig } from "./levels";

function levelFor(layout: (typeof MAP_IDS)[number], seed: number): SnakeLevelDef {
  return {
    name: layout,
    arena: { size: "compact", layout, seed },
    target: { food: 6, score: 60 },
    speed: "chill",
    mods: [],
    objective: { type: "target-score", target: 6 },
  };
}

function openBoard(overrides: Partial<SnakeBoardState> = {}): SnakeBoardState {
  return {
    size: 7,
    walls: new Set<number>(),
    wrap: false,
    snakes: [[24], []],
    alive: [true, false],
    dirs: ["R", "L"],
    food: 3,
    ...overrides,
  };
}

describe("snake logic", () => {
  it("mulberry32 is deterministic per seed", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(99);
    const first = [a(), a(), a()];
    expect(first).toEqual([b(), b(), b()]);
    expect(first).not.toEqual([c(), c(), c()]);
  });

  it("generates connected arenas for every layout family", () => {
    for (const layout of MAP_IDS) {
      const level = levelFor(layout, 4242);
      const sides = spawnSides(level, false);
      const arena = generateArena(level, sides);
      expect(arena.fallback, layout).toBe(false);
      const spawn = spawnFor(arena.size, sides[0] ?? 0);
      const walls = new Set(arena.walls);
      const reach = floodFree(arena.size, walls, spawn.y * arena.size + spawn.x, arena.wrap);
      expect(reach.size, layout).toBe(arena.size * arena.size - walls.size);
      expect(reach.size, layout).toBeGreaterThanOrEqual(80);
    }
  });

  it("is deterministic for the same level seed", () => {
    const level = levelFor("maze", 777);
    const sides = spawnSides(level, false);
    expect(generateArena(level, sides)).toEqual(generateArena(level, sides));
  });

  it("spawns inside the arena on every side", () => {
    for (const side of [0, 1, 2, 3]) {
      const spawn = spawnFor(21, side);
      expect(spawn.x).toBeGreaterThanOrEqual(0);
      expect(spawn.y).toBeGreaterThanOrEqual(0);
      expect(spawn.x).toBeLessThan(21);
      expect(spawn.y).toBeLessThan(21);
      expect(["U", "D", "L", "R"]).toContain(spawn.dir);
    }
  });

  it("treats walls as deadly unless wrapped or ghosting", () => {
    const head = 2 * 5 + 0; // left edge of a 5x5 board
    const board = openBoard({ size: 5, snakes: [[head], []], food: -1 });
    expect(canStep(board, 0, "L", false, false).die).toBe("wall");
    const wrapped = { ...board, wrap: true };
    expect(canStep(wrapped, 0, "L", false, false).ni).toBe(2 * 5 + 4);
    const blocked = { ...board, walls: new Set([head + 1]) };
    expect(canStep(blocked, 0, "R", false, false).die).toBe("block");
    expect(canStep(blocked, 0, "R", false, true).ni).toBe(head + 1);
  });

  it("lets the tail vacate unless the snake is eating", () => {
    const board = openBoard({ snakes: [[8, 9, 1], []], food: -1 });
    // Head 8 = (1,1); moving up enters the tail at 1 = (1,0).
    expect(tailVacates([8, 9, 1])).toBe(true);
    expect(canStep(board, 0, "U", false, false).ni).toBe(1);
    const eating = { ...board, food: 1 };
    expect(canStep(eating, 0, "U", false, false).die).toBe("tail");
    expect(tailVacates([8, 9, 9])).toBe(false);
  });

  it("detects rival bodies and the rival tail rule", () => {
    const board = openBoard({ snakes: [[24], [25, 26, 27]], alive: [true, true] });
    // Player head 24 = (3,3); rival head 25 = (4,3) right next to it.
    expect(canStep(board, 0, "R", false, false).die).toBe("rival");
    const rivalTail = openBoard({ snakes: [[24], [25, 32, 31]], alive: [true, true] });
    // 31 = (3,4) is the rival tail below the player head: it vacates when the rival moves later.
    expect(canStep(rivalTail, 0, "D", true, false).ni).toBe(31);
    expect(canStep(rivalTail, 0, "D", false, false).die).toBe("rival");
  });

  it("ramps the tick delay with the legacy modifiers", () => {
    const base = { speed: "normal" as const, mods: [] };
    expect(tickDelay(base, 0)).toBe(240);
    expect(tickDelay(base, 20)).toBe(210);
    expect(tickDelay({ ...base, mods: ["steady"] }, 20)).toBe(240);
    expect(tickDelay({ ...base, mods: ["rush"] }, 20)).toBe(180);
    expect(tickDelay(base, 0, true)).toBe(432);
  });

  it("routes the hint path from head to food", () => {
    const path = pathToFood(openBoard(), 0);
    expect(path[0]).toBe(24);
    expect(path[path.length - 1]).toBe(3);
    expect(path.length).toBeGreaterThan(1);
  });

  it("lets the bot choose a legal direction", () => {
    const board = openBoard();
    const direction = botPick(board, 0, mulberry32(5), true);
    expect(direction).not.toBeNull();
    if (direction) {
      expect(canStep(board, 0, direction, false, false).die).toBeUndefined();
    }
  });

  it("keeps the first legacy level solvable", () => {
    const level = levelConfig(1);
    expect(isLevelSolvable(level)).toBe(true);
    expect(START_LEN + level.target.food).toBe(9);
  });
});
