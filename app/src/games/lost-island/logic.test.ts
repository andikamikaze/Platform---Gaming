import { describe, expect, it } from "vitest";
import {
  AP_TURN,
  IH,
  IW,
  MAX_HP,
  T,
  type IslandLevelDef,
  type IslandState,
  botStep,
  canCraft,
  findPath,
  genEndlessMap,
  islandProblems,
  isSolvableIsland,
  mapFromLevelDef,
  mulberry32,
  newGame,
  progress,
  reach,
  reduce,
  walkable,
} from "./logic";
import { formatClock, updateProgress, type LostIslandProgress } from "./session";

function testLevel(patch?: (grid: number[][]) => void): IslandLevelDef {
  const grid = Array.from({ length: IH }, () => new Array<number>(IW).fill(T.GRASS));
  grid[5]![9] = T.PASS;
  grid[2]![12] = T.HELI;
  patch?.(grid);
  return {
    id: 1,
    name: "Unit Island",
    time: 300,
    grid,
    spawns: [
      [2, 2],
      [2, 4],
    ],
    wreck: [1, 1],
    cave: [5, 5],
    heli: [12, 2],
    barrier: { x: 9, y: 5, type: T.PASS },
    loot: {},
    objective: "Test the rules.",
  };
}

function freshState(def: IslandLevelDef = testLevel()): IslandState {
  const state = newGame(7, { bot: 1, levelNum: 1, levelDef: def });
  state.turn = 0;
  state.players[0].ap = AP_TURN;
  state.players[1].ap = 0;
  return state;
}

describe("lost island core", () => {
  it("seeds a deterministic RNG", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const third = mulberry32(43);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(mulberry32(42)()).not.toBe(third());
  });

  it("applies tool-gated terrain rules", () => {
    expect(walkable(T.GRASS)).toBe(true);
    expect(walkable(T.SWAMP)).toBe(true);
    expect(walkable(T.WATER)).toBe(false);
    expect(walkable(T.ROCK)).toBe(false);
    expect(walkable(T.RIVER)).toBe(false);
    expect(walkable(T.RIVER, { bridge: 1 })).toBe(true);
    expect(walkable(T.PASS)).toBe(false);
    expect(walkable(T.PASS, { rope: 1 })).toBe(true);
    expect(walkable(T.GATE, { key: 1 })).toBe(true);
    expect(walkable(T.CLIMB, { ladder: 1 })).toBe(true);
    expect(walkable(T.BRIDGE)).toBe(true);
    expect(walkable(T.OPEN)).toBe(true);
  });

  it("walks a reachable region and stops at rock", () => {
    const def = testLevel((grid) => {
      grid[2]![3] = T.ROCK;
    });
    const seen = reach(def.grid, 2, 2, null);
    expect(seen[2]?.[3]).toBe(false);
    expect(seen[2]?.[1]).toBe(true);
    expect(seen[3]?.[2]).toBe(true);
  });

  it("finds paths and honours tool gates and the swamp avoidance", () => {
    const blocked = testLevel((grid) => {
      for (let y = 0; y < IH; y += 1) grid[y]![3] = T.RIVER;
    });
    expect(findPath(blocked.grid, 2, 2, 5, 2, null)).toBeNull();
    expect(findPath(blocked.grid, 2, 2, 5, 2, { bridge: 1 })).not.toBeNull();

    const swampy = testLevel((grid) => {
      for (let x = 1; x < IW - 1; x += 1) grid[2]![x] = T.SWAMP;
      grid[2]![7] = T.GRASS;
    });
    const safe = findPath(swampy.grid, 2, 2, 7, 2, null, true);
    expect(safe).not.toBeNull();
    expect(safe?.every((point) => swampy.grid[point.y]?.[point.x] !== T.SWAMP)).toBe(true);
  });

  it("clones level data into a mutable map", () => {
    const def = testLevel((grid) => {
      grid[2]![3] = T.RIVER;
    });
    def.loot["2,2"] = { wood: 2 };
    const map = mapFromLevelDef(def);
    map.grid[2]![3] = T.BRIDGE;
    map.loot["2,2"]!.wood = 9;
    expect(def.grid[2]?.[3]).toBe(T.RIVER);
    expect(def.loot["2,2"]?.wood).toBe(2);
  });

  it("starts a deterministic match from a level definition", () => {
    const def = testLevel();
    const state = newGame(7, { bot: 1, levelNum: 3, levelDef: def });
    expect(state.levelNum).toBe(3);
    expect(state.timeLimit).toBe(300);
    expect(state.timeLeft).toBe(300);
    expect(state.bot).toBe(1);
    expect(state.players[0].x).toBe(2);
    expect(state.players[0].y).toBe(2);
    expect(state.players[1].x).toBe(2);
    expect(state.players[1].y).toBe(4);
    expect(state.players[0].hp).toBe(MAX_HP);
    const first = state.turn;
    expect(state.players[first]?.ap).toBe(AP_TURN);
    expect(state.players[1 - first]?.ap).toBe(0);
    expect(newGame(7, { bot: 1, levelNum: 3, levelDef: testLevel() })).toEqual(state);
  });
});

describe("lost island turn reducer", () => {
  it("moves, spends AP and passes the turn when AP runs out", () => {
    const state = freshState();
    expect(reduce(state, { type: "move", dx: 1, dy: 0 }, 0)).toBe(true);
    expect(state.players[0].x).toBe(3);
    expect(state.players[0].ap).toBe(2);
    reduce(state, { type: "move", dx: 1, dy: 0 }, 0);
    reduce(state, { type: "move", dx: 1, dy: 0 }, 0);
    expect(state.turn).toBe(1);
    expect(state.players[1].ap).toBe(AP_TURN);
    expect(state.turnCount).toBe(1);
  });

  it("refuses to swim or cross without tools and keeps the AP", () => {
    const state = freshState(
      testLevel((grid) => {
        grid[2]![3] = T.WATER;
      }),
    );
    reduce(state, { type: "move", dx: 1, dy: 0 }, 0);
    expect(state.players[0].x).toBe(2);
    expect(state.players[0].ap).toBe(AP_TURN);
    expect(state.note?.text).toContain("sea");

    const river = freshState(
      testLevel((grid) => {
        grid[2]![3] = T.RIVER;
      }),
    );
    reduce(river, { type: "move", dx: 1, dy: 0 }, 0);
    expect(river.players[0].x).toBe(2);
    expect(river.note?.text).toContain("bridge");
  });

  it("lays a bridge over the river", () => {
    const state = freshState(
      testLevel((grid) => {
        grid[2]![3] = T.RIVER;
      }),
    );
    state.players[0].tools.bridge = 1;
    reduce(state, { type: "move", dx: 1, dy: 0 }, 0);
    expect(state.players[0].x).toBe(3);
    expect(state.players[0].tools.bridge).toBe(0);
    expect(state.map.grid[2]?.[3]).toBe(T.BRIDGE);
  });

  it("opens a barrier with the matching tool", () => {
    const state = freshState(
      testLevel((grid) => {
        grid[2]![3] = T.PASS;
      }),
    );
    state.players[0].tools.rope = 1;
    reduce(state, { type: "move", dx: 1, dy: 0 }, 0);
    expect(state.players[0].x).toBe(3);
    expect(state.players[0].tools.rope).toBe(0);
    expect(state.map.grid[2]?.[3]).toBe(T.OPEN);
  });

  it("searches loot, consumes it and spends AP", () => {
    const def = testLevel();
    def.loot["2,2"] = { wood: 2, cloth: 1 };
    const state = freshState(def);
    reduce(state, { type: "search" }, 0);
    expect(state.players[0].inv.wood).toBe(2);
    expect(state.players[0].inv.cloth).toBe(1);
    expect(state.map.loot["2,2"]).toBeUndefined();
    expect(state.players[0].ap).toBe(AP_TURN - 1);
  });

  it("reports an empty search without spending AP", () => {
    const state = freshState();
    reduce(state, { type: "search" }, 0);
    expect(state.players[0].ap).toBe(AP_TURN);
    expect(state.note?.text).toContain("Nothing");
  });

  it("crafts tools from resources without spending AP", () => {
    const state = freshState();
    state.players[0].inv.wood = 3;
    expect(canCraft(state.players[0], "bridge")).toBe(true);
    reduce(state, { type: "craft", item: "bridge" }, 0);
    expect(state.players[0].tools.bridge).toBe(1);
    expect(state.players[0].inv.wood).toBe(0);
    expect(state.players[0].ap).toBe(AP_TURN);
  });

  it("uses a herb to heal one HP", () => {
    const state = freshState();
    state.players[0].hp = 3;
    state.players[0].inv.herb = 1;
    reduce(state, { type: "use", item: "herb" }, 0);
    expect(state.players[0].hp).toBe(4);
    expect(state.players[0].inv.herb).toBe(0);
  });

  it("wins by firing a flare at the helipad", () => {
    const state = freshState();
    state.players[0].x = 12;
    state.players[0].y = 2;
    state.players[0].tools.flare = 1;
    reduce(state, { type: "search" }, 0);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
    expect(state.reason).toContain("flare");
  });

  it("loses HP in the swamp and dies at zero", () => {
    const state = freshState(
      testLevel((grid) => {
        grid[2]![3] = T.SWAMP;
        grid[2]![4] = T.SWAMP;
      }),
    );
    reduce(state, { type: "move", dx: 1, dy: 0 }, 0);
    expect(state.players[0].hp).toBe(MAX_HP - 1);
    state.players[0].hp = 1;
    reduce(state, { type: "move", dx: 1, dy: 0 }, 0);
    expect(state.players[0].alive).toBe(false);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(1);
  });

  it("ticks the clock and settles a timeout by progress", () => {
    const state = freshState();
    expect(reduce(state, { type: "tick" }, "clock")).toBe(true);
    expect(state.timeLeft).toBe(299);
    expect(reduce(state, { type: "tick" }, 0)).toBe(false);
    expect(state.timeLeft).toBe(299);
    state.timeLeft = 1;
    reduce(state, { type: "tick" }, "clock");
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
  });

  it("applies cheat actions and marks the run assisted", () => {
    const state = freshState();
    reduce(state, { type: "cheat", cheat: "rich" }, 0);
    expect(state.players[0].inv.wood).toBe(5);
    expect(state.cheated).toBe(true);
    reduce(state, { type: "cheat", cheat: "time" }, 0);
    expect(state.cheats.freezeTime).toBe(true);
    expect(reduce(state, { type: "tick" }, "clock")).toBe(false);
  });

  it("ranks escaped survivors above everyone", () => {
    const state = freshState();
    state.players[0].escaped = true;
    expect(progress(state, 0)).toBe(1e6);
    state.players[0].escaped = false;
    state.players[0].alive = false;
    expect(progress(state, 0)).toBe(-1e6);
  });
});

describe("lost island bot", () => {
  it("takes a full bot turn without stalling", () => {
    const def = testLevel();
    def.loot["3,4"] = { wood: 2 };
    const state = newGame(7, { bot: 1, levelNum: 1, levelDef: def });
    state.turn = 1;
    state.players[1].ap = AP_TURN;
    const startX = state.players[1].x;
    const startY = state.players[1].y;
    let steps = 0;
    while (state.turn === 1 && state.phase === "playing" && steps < 40) {
      const action = botStep(state);
      expect(["move", "search", "craft", "use", "end"]).toContain(action.type);
      reduce(state, action, 1);
      steps += 1;
    }
    const moved = state.players[1].x !== startX || state.players[1].y !== startY;
    const gathered = Object.values(state.players[1].inv).some((count) => count > 0);
    expect(moved || gathered).toBe(true);
  });
});

describe("lost island level validation", () => {
  it("accepts a clean level and rejects broken structure", () => {
    expect(islandProblems(testLevel())).toEqual([]);
    const bad = testLevel((grid) => {
      grid[0]![0] = T.WATER;
    });
    bad.spawns[0] = [0, 0];
    expect(islandProblems(bad).length).toBeGreaterThan(0);
  });

  it("proves a quest needs a bridge, a barrier tool and a flare", () => {
    const def = testLevel((grid) => {
      for (let y = 1; y < IH - 1; y += 1) grid[y]![7] = T.RIVER;
    });
    def.loot = {
      "2,1": { wood: 2 },
      "3,1": { wood: 2 },
      "4,1": { vine: 2 },
      "5,1": { vine: 2 },
      "2,3": { stone: 1 },
      "3,3": { cloth: 1 },
    };
    expect(isSolvableIsland(def)).toBe(true);
    const broken = testLevel((grid) => {
      for (let y = 1; y < IH - 1; y += 1) grid[y]![7] = T.RIVER;
    });
    broken.loot = { "2,1": { wood: 2 }, "3,1": { wood: 2 }, "2,3": { stone: 1 } };
    expect(isSolvableIsland(broken)).toBe(false);
  });

  it("generates the same endless island twice", () => {
    const first = genEndlessMap(101);
    const second = genEndlessMap(101);
    expect(first).toEqual(second);
  });
});

describe("lost island progress", () => {
  const base: LostIslandProgress = {
    schema: 1,
    unlocked: 1,
    current: 1,
    completed: {},
    bestTimes: {},
    bestTime: null,
  };

  it("formats the clock", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65.9)).toBe("1:05");
    expect(formatClock(300)).toBe("5:00");
  });

  it("unlocks the next level and records best times on a clean win", () => {
    const win = updateProgress(base, { level: 2, timeUsed: 100, won: true, cheated: false });
    expect(win.best).toBe(true);
    expect(win.progress.unlocked).toBe(3);
    expect(win.progress.bestTimes["2"]).toBe(100);
    expect(win.progress.bestTime).toBe(100);
    const faster = updateProgress(win.progress, { level: 2, timeUsed: 80, won: true, cheated: false });
    expect(faster.best).toBe(true);
    expect(faster.progress.bestTime).toBe(80);
    const slower = updateProgress(faster.progress, { level: 2, timeUsed: 120, won: true, cheated: false });
    expect(slower.best).toBe(false);
    expect(slower.progress.bestTimes["2"]).toBe(80);
  });

  it("ignores losses and assisted wins", () => {
    const loss = updateProgress(base, { level: 2, timeUsed: 100, won: false, cheated: false });
    expect(loss.progress).toBe(base);
    const cheat = updateProgress(base, { level: 2, timeUsed: 100, won: true, cheated: true });
    expect(cheat.progress).toBe(base);
    expect(cheat.best).toBe(false);
  });
});
