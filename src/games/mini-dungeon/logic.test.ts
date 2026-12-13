import { describe, expect, it } from "vitest";
import {
  DIRS4,
  H,
  MAX_HP,
  W,
  type DungeonLevelDef,
  type DungeonState,
  type ParsedLevel,
  act,
  active,
  generateEndlessLevel,
  hintPath,
  isSolvableLevel,
  makeRng,
  newGame,
  parseLevel,
  plainDist,
  score,
  visibleAt,
} from "./logic";
import { levelConfig } from "./levels";

/** Open arena with a wall border; tests add only the entities they need. */
function testLevel(overrides: Partial<ParsedLevel> = {}): ParsedLevel {
  const grid = Array.from({ length: H }, () => Array.from({ length: W }, () => 1));
  for (let x = 0; x < W; x += 1) {
    grid[0]![x] = 0;
    grid[H - 1]![x] = 0;
  }
  for (let y = 0; y < H; y += 1) {
    grid[y]![0] = 0;
    grid[y]![W - 1] = 0;
  }
  return {
    name: "Test crypt",
    grid,
    spawn: { x: 2, y: 2 },
    key: { x: 10, y: 2 },
    exit: { x: 18, y: 12 },
    enemies: [],
    traps: [],
    coins: [],
    potions: [],
    ...overrides,
  };
}

function fresh(overrides: Partial<ParsedLevel> = {}, seed = 7): { level: ParsedLevel; state: DungeonState } {
  const level = testLevel(overrides);
  return { level, state: newGame(level, 1, seed) };
}

function step(state: DungeonState, level: ParsedLevel, dx: number, dy: number): boolean {
  return act(state, level, { t: "move", d: [dx, dy] }, 0);
}

describe("mini-dungeon parsing and spawning", () => {
  it("parses a legacy crypt", () => {
    const parsed = parseLevel(levelConfig(1));
    expect(parsed.grid).toHaveLength(H);
    expect(parsed.grid[0]).toHaveLength(W);
    expect(parsed.spawn).toEqual({ x: 7, y: 11 });
    expect(parsed.enemies.length).toBeGreaterThan(0);
  });

  it("rejects malformed rows", () => {
    const bad: DungeonLevelDef = { name: "Bad", rows: ["###"] };
    expect(() => parseLevel(bad)).toThrow(/rows/);
  });

  it("starts a fresh run with full hearts and a hidden key", () => {
    const { state } = fresh();
    const player = state.players[0];
    expect(player?.hp).toBe(MAX_HP);
    expect(player?.x).toBe(2);
    expect(player?.y).toBe(2);
    expect(state.key.holder).toBe(-1);
    expect(state.phase).toBe("play");
    expect(active(state, 0)).toBe(true);
  });
});

describe("mini-dungeon movement and pickups", () => {
  it("moves onto floor and rejects walls", () => {
    const { level, state } = fresh();
    level.grid[2]![1] = 0;
    expect(step(state, level, -1, 0)).toBe(false);
    expect(step(state, level, 1, 0)).toBe(true);
    expect(state.players[0]?.x).toBe(3);
    expect(state.players[0]?.steps).toBe(1);
    expect(state.round).toBe(2);
  });

  it("collects coins and only drinks potions when hurt", () => {
    const { level, state } = fresh({ coins: [{ x: 3, y: 2 }], potions: [{ x: 4, y: 2 }] });
    step(state, level, 1, 0);
    expect(state.players[0]?.coins).toBe(1);
    expect(state.coins[0]?.taken).toBe(true);
    step(state, level, 1, 0);
    expect(state.potions[0]?.taken).toBe(false);
    const player = state.players[0];
    if (player) player.hp = 3;
    step(state, level, -1, 0);
    step(state, level, 1, 0);
    expect(state.potions[0]?.taken).toBe(true);
    expect(state.players[0]?.hp).toBe(4);
  });

  it("springs a trap once and never again", () => {
    const { level, state } = fresh({ traps: [{ x: 3, y: 2 }] });
    step(state, level, 1, 0);
    expect(state.players[0]?.hp).toBe(MAX_HP - 1);
    expect(state.traps[0]?.sprung).toBe(true);
    step(state, level, -1, 0);
    step(state, level, 1, 0);
    expect(state.players[0]?.hp).toBe(MAX_HP - 1);
  });

  it("keeps the exit locked until the key is held", () => {
    const { level, state } = fresh({ key: { x: 5, y: 2 }, exit: { x: 3, y: 2 } });
    step(state, level, 1, 0);
    expect(state.phase).toBe("play");
    expect(state.msg?.code).toBe("locked");
  });

  it("escapes after grabbing the key", () => {
    const { level, state } = fresh({ key: { x: 3, y: 2 }, exit: { x: 4, y: 2 } });
    step(state, level, 1, 0);
    expect(state.key.holder).toBe(0);
    step(state, level, 1, 0);
    expect(state.phase).toBe("clear");
    expect(state.players[0]?.escaped).toBe(true);
    expect(score(state, 0)).toBe(MAX_HP * 15 + 50);
  });

  it("dies when a trap takes the last heart", () => {
    const { level, state } = fresh({ traps: [{ x: 3, y: 2 }] });
    const player = state.players[0];
    if (player) player.hp = 1;
    step(state, level, 1, 0);
    expect(state.phase).toBe("lose");
    expect(state.players[0]?.alive).toBe(false);
  });

  it("drops the key where the player falls", () => {
    const { level, state } = fresh({ key: { x: 3, y: 2 }, traps: [{ x: 4, y: 2 }] });
    step(state, level, 1, 0);
    expect(state.key.holder).toBe(0);
    const player = state.players[0];
    if (player) player.hp = 1;
    step(state, level, 1, 0);
    expect(state.phase).toBe("lose");
    expect(state.key.holder).toBe(-1);
    expect(state.key).toMatchObject({ x: 4, y: 2 });
  });

  it("ignores further actions once the run is over", () => {
    const { level, state } = fresh({ traps: [{ x: 3, y: 2 }] });
    const player = state.players[0];
    if (player) player.hp = 1;
    step(state, level, 1, 0);
    expect(state.phase).toBe("lose");
    expect(step(state, level, 0, 1)).toBe(false);
  });
});

describe("mini-dungeon combat", () => {
  it("attacks an enemy instead of walking into it", () => {
    const { level, state } = fresh({ enemies: [{ type: "bat", x: 3, y: 2 }] });
    step(state, level, 1, 0);
    expect(state.enemies[0]?.hp).toBe(0);
    expect(state.players[0]?.kills).toBe(1);
    expect(state.players[0]?.x).toBe(2);
  });

  it("takes two hits to kill an imp and rewards slimes with a coin", () => {
    const { level, state } = fresh({
      enemies: [
        { type: "imp", x: 3, y: 2 },
        { type: "slime", x: 2, y: 3 },
      ],
    });
    step(state, level, 1, 0);
    expect(state.enemies[0]?.hp).toBe(1);
    step(state, level, 1, 0);
    expect(state.enemies[0]?.hp).toBe(0);
    step(state, level, 0, 1);
    expect(state.enemies[1]?.hp).toBe(0);
    expect(state.players[0]?.coins).toBe(1);
  });

  it("lets an adjacent enemy strike on its beat", () => {
    const { level, state } = fresh({ enemies: [{ type: "bat", x: 3, y: 2 }] });
    act(state, level, { t: "wait" }, 0);
    expect(state.players[0]?.hp).toBe(MAX_HP - 1);
  });

  it("telegraphs an adjacent imp between beats", () => {
    const { level, state } = fresh({ enemies: [{ type: "imp", x: 3, y: 2 }] });
    act(state, level, { t: "wait" }, 0);
    expect(state.players[0]?.hp).toBe(MAX_HP - 1);
    expect(state.enemies[0]?.windup).toBe(false);
    act(state, level, { t: "wait" }, 0);
    expect(state.enemies[0]?.windup).toBe(true);
  });

  it("god mode and frozen enemies prevent damage", () => {
    const god = fresh({ enemies: [{ type: "bat", x: 3, y: 2 }] });
    act(god.state, god.level, { t: "cheat", c: "god" }, 0);
    act(god.state, god.level, { t: "wait" }, 0);
    expect(god.state.players[0]?.hp).toBe(MAX_HP);

    const frozen = fresh({ enemies: [{ type: "bat", x: 3, y: 2 }] });
    act(frozen.state, frozen.level, { t: "cheat", c: "freeze" }, 0);
    act(frozen.state, frozen.level, { t: "wait" }, 0);
    expect(frozen.state.players[0]?.hp).toBe(MAX_HP);
  });

  it("supports cheating the key, coins, slay and warp", () => {
    const { level, state } = fresh({
      key: { x: 10, y: 2 },
      exit: { x: 18, y: 12 },
      enemies: [{ type: "imp", x: 8, y: 8 }],
    });
    act(state, level, { t: "cheat", c: "key" }, 0);
    expect(state.key.holder).toBe(0);
    act(state, level, { t: "cheat", c: "coins" }, 0);
    expect(state.players[0]?.coins).toBe(10);
    act(state, level, { t: "cheat", c: "slay" }, 0);
    expect(state.enemies[0]?.hp).toBe(0);
    act(state, level, { t: "cheat", c: "warp" }, 0);
    expect(state.phase).toBe("clear");
  });

  it("stays consistent through a long deterministic action fuzz", () => {
    const { level, state } = fresh({
      key: { x: 16, y: 2 },
      exit: { x: 18, y: 12 },
      enemies: [
        { type: "imp", x: 6, y: 6 },
        { type: "bat", x: 10, y: 9 },
        { type: "slime", x: 8, y: 12 },
      ],
      traps: [{ x: 4, y: 4 }],
      coins: [{ x: 5, y: 5 }],
      potions: [{ x: 12, y: 12 }],
    });
    const rng = makeRng(2026);
    for (let turn = 0; turn < 800 && state.phase === "play"; turn += 1) {
      const roll = rng();
      if (roll < 0.08) act(state, level, { t: "cheat", c: "heal" }, 0);
      else if (roll < 0.12) act(state, level, { t: "cheat", c: "freeze" }, 0);
      else if (roll < 0.2) act(state, level, { t: "wait" }, 0);
      else {
        const dir = DIRS4[(rng() * 4) | 0] ?? DIRS4[0];
        if (dir) act(state, level, { t: "move", d: [dir[0], dir[1]] }, 0);
      }
      expect(state.players[0]?.hp ?? 0).toBeLessThanOrEqual(MAX_HP);
      for (const player of state.players) {
        expect(level.grid[player.y]?.[player.x] ?? 0).toBe(1);
      }
      for (const enemy of state.enemies) {
        expect(level.grid[enemy.y]?.[enemy.x] ?? 0).toBe(1);
      }
    }
    expect(["play", "clear", "lose"]).toContain(state.phase);
  });
});

describe("mini-dungeon exploration helpers", () => {
  it("measures path distance and previews hint steps", () => {
    const level = testLevel();
    const dist = plainDist(level, 10, 2);
    expect(dist.get("2,2")).toBe(8);
    const path = hintPath(level, { x: 2, y: 2 }, { x: 10, y: 2 }, 3);
    expect(path).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 2 },
    ]);
  });

  it("limits sight to the fog radius unless revealed", () => {
    const { state } = fresh();
    expect(visibleAt(state, 2 + 4, 2)).toBe(true);
    expect(visibleAt(state, 2 + 5, 2)).toBe(false);
    state.cheats.reveal = true;
    expect(visibleAt(state, 20, 14)).toBe(true);
  });

  it("is deterministic per seed", () => {
    const first = makeRng(42);
    const second = makeRng(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(makeRng(42)()).not.toBe(makeRng(43)());
  });
});

describe("mini-dungeon campaign levels", () => {
  it("makes all 100 legacy crypts completable", () => {
    for (let index = 1; index <= 100; index += 1) {
      expect(isSolvableLevel(parseLevel(levelConfig(index))), `level ${index}`).toBe(true);
    }
  });

  it("generates deterministic, solvable endless crypts", () => {
    for (const index of [101, 102, 110, 250]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(first.name).toBe(`Endless ${index}`);
      const parsed = parseLevel(first);
      expect(isSolvableLevel(parsed)).toBe(true);
      expect(parsed.enemies.length).toBeGreaterThan(0);
    }
  });
});
