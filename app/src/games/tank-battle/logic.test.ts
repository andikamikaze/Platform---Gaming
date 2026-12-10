import { describe, expect, it } from "vitest";
import {
  AP_TURN,
  BRICK1,
  BRICK2,
  COLS,
  DIRV,
  EMPTY,
  MAX_HP,
  NO_CHEATS,
  ROWS,
  SPAWNS,
  STEEL,
  WATER,
  bfsDist,
  connected,
  decideBot,
  genLevel,
  hintLine,
  idx,
  newGameFromLevel,
  parseLevelMap,
  pathDirs,
  raycast,
  reduce,
  rng,
  type Terrain,
} from "./logic";
import { buildLevel } from "./levels";

function emptyCells(): Terrain[] {
  return new Array<Terrain>(COLS * ROWS).fill(EMPTY);
}

function makeState(level = 1, seed = 7) {
  const state = newGameFromLevel(buildLevel(level), rng(seed), "playing");
  state.cells = emptyCells();
  state.tanks[0] = { c: 1, r: 6, dir: 1, hp: MAX_HP, alive: true };
  state.tanks[1] = { c: 12, r: 6, dir: 3, hp: MAX_HP, alive: true };
  state.turn = 0;
  state.ap = AP_TURN;
  return state;
}

describe("tank-battle map parsing", () => {
  it("clears spawn areas and carves a corridor when steel seals the arena", () => {
    const rows = new Array<string>(ROWS).fill("S".repeat(COLS));
    const cells = parseLevelMap(rows);
    expect(cells).toHaveLength(COLS * ROWS);
    for (const spawn of SPAWNS) {
      expect(cells[idx(spawn[0], spawn[1])]).toBe(EMPTY);
    }
    for (let c = 0; c < COLS; c += 1) expect(cells[idx(c, 6)]).toBe(EMPTY);
    expect(cells[idx(8, 0)]).toBe(STEEL);
    expect(connected(cells, SPAWNS[0]!, SPAWNS[1]!)).toBe(true);
  });

  it("keeps the authored tiles when the map is already connected", () => {
    const rows = new Array<string>(ROWS).fill(".".repeat(COLS));
    rows[3] = `${"B".repeat(4)}${".".repeat(COLS - 8)}${"B".repeat(4)}`;
    const cells = parseLevelMap(rows);
    expect(cells[idx(2, 3)]).toBe(BRICK2);
    expect(cells[idx(8, 3)]).toBe(EMPTY);
  });
});

describe("tank-battle generator", () => {
  it("is deterministic and keeps both bases connected", () => {
    const first = genLevel(123);
    const second = genLevel(123);
    expect(first).toEqual(second);
    expect(first.cells).toHaveLength(COLS * ROWS);
    expect(connected(first.cells, SPAWNS[0]!, SPAWNS[1]!)).toBe(true);
    expect(genLevel(124).cells).not.toEqual(first.cells);
  });
});

describe("tank-battle raycast", () => {
  it("stops on steel, bricks and tanks but flies over water", () => {
    const cells = emptyCells();
    const tanks = [{ c: 1, r: 1, dir: 1, hp: MAX_HP, alive: true }];

    const open = raycast(cells, tanks, 1, 6, 1);
    expect(open.hit).toBe("none");
    expect(open.impact).toEqual([COLS - 1, 6]);
    expect(open.steps).toBe(COLS - 2);

    cells[idx(5, 6)] = STEEL;
    expect(raycast(cells, tanks, 1, 6, 1)).toMatchObject({ hit: "steel", impact: [5, 6] });
    cells[idx(5, 6)] = BRICK2;
    expect(raycast(cells, tanks, 1, 6, 1)).toMatchObject({ hit: "brick", impact: [5, 6] });
    cells[idx(5, 6)] = WATER;
    cells[idx(6, 6)] = WATER;
    expect(raycast(cells, tanks, 1, 6, 1).hit).toBe("none");

    cells[idx(5, 6)] = EMPTY;
    cells[idx(6, 6)] = EMPTY;
    tanks.push({ c: 5, r: 6, dir: 3, hp: MAX_HP, alive: true });
    expect(raycast(cells, tanks, 1, 6, 1)).toMatchObject({ hit: "tank", tank: 1, impact: [5, 6] });
  });
});

describe("tank-battle pathing", () => {
  it("finds the shortest path and routes around blocked cells", () => {
    const cells = emptyCells();
    expect(pathDirs(cells, 1, 6, 5, 6, [])).toEqual([1, 1, 1, 1]);

    const blocked = pathDirs(cells, 1, 6, 5, 6, [idx(3, 6)]);
    expect(blocked).not.toBeNull();
    expect(blocked).toHaveLength(6);
    let c = 1;
    let r = 6;
    for (const dir of blocked ?? []) {
      const delta = DIRV[dir] ?? DIRV[0]!;
      c += delta[0];
      r += delta[1];
    }
    expect([c, r]).toEqual([5, 6]);

    expect(bfsDist(cells, 1, 6, [idx(3, 6)])[idx(5, 6)]).toBe(6);
    cells[idx(5, 6)] = STEEL;
    expect(pathDirs(cells, 1, 6, 5, 6, [])).toBeNull();
  });
});

describe("tank-battle reducer", () => {
  it("spends AP per move and stops at walls or the enemy tank", () => {
    const state = makeState();
    reduce(state, { type: "move", dirs: [1, 1, 1] }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.tanks[0]?.c).toBe(4);
    expect(state.ap).toBe(1);

    state.cells[idx(5, 6)] = BRICK2;
    reduce(state, { type: "move", dirs: [1] }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.tanks[0]?.c).toBe(4);
    expect(state.tanks[0]?.dir).toBe(1);

    state.cells[idx(5, 6)] = EMPTY;
    state.tanks[1] = { c: 5, r: 6, dir: 3, hp: MAX_HP, alive: true };
    reduce(state, { type: "move", dirs: [1] }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.tanks[0]?.c).toBe(4);
  });

  it("advances the turn at 0 AP and on End turn", () => {
    const state = makeState();
    state.ap = 1;
    reduce(state, { type: "move", dirs: [1] }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.turn).toBe(1);
    expect(state.ap).toBe(AP_TURN);
    expect(state.turnCount).toBe(2);

    reduce(state, { type: "end" }, 1, { solo: true, cheats: NO_CHEATS });
    expect(state.turn).toBe(0);
    expect(state.turnCount).toBe(3);
  });

  it("breaches bricks in two hits, damages tanks and scores the kill", () => {
    const state = makeState();
    state.cells[idx(5, 6)] = BRICK2;
    reduce(state, { type: "fire", dir: 1 }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.cells[idx(5, 6)]).toBe(BRICK1);
    expect(state.ap).toBe(1);

    state.ap = AP_TURN;
    reduce(state, { type: "fire", dir: 1 }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.cells[idx(5, 6)]).toBe(EMPTY);
    expect(state.score[0]).toBe(15);

    state.ap = AP_TURN;
    state.tanks[1] = { c: 5, r: 6, dir: 3, hp: MAX_HP, alive: true };
    reduce(state, { type: "fire", dir: 1 }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.tanks[1]?.hp).toBe(3);
    expect(state.score[0]).toBe(135);

    state.ap = AP_TURN;
    state.tanks[1]!.hp = 1;
    reduce(state, { type: "fire", dir: 1 }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.tanks[1]?.alive).toBe(false);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
    expect(state.score[0]).toBe(135 + 120 + 300 + 50 * MAX_HP);
  });

  it("applies god mode, one-hit kill and infinite AP cheats", () => {
    const state = makeState();
    state.turn = 1;
    reduce(state, { type: "fire", dir: 3 }, 1, {
      solo: true,
      cheats: { ...NO_CHEATS, god: true },
    });
    expect(state.tanks[0]?.hp).toBe(MAX_HP);
    expect(state.log[state.log.length - 1]).toContain("God mode");

    const oneHit = makeState();
    oneHit.tanks[1] = { c: 5, r: 6, dir: 3, hp: MAX_HP, alive: true };
    reduce(oneHit, { type: "fire", dir: 1 }, 0, {
      solo: true,
      cheats: { ...NO_CHEATS, onehit: true },
    });
    expect(oneHit.tanks[1]?.alive).toBe(false);
    expect(oneHit.phase).toBe("over");

    const freeAp = makeState();
    freeAp.tanks[1] = { c: 5, r: 6, dir: 3, hp: MAX_HP, alive: true };
    reduce(freeAp, { type: "fire", dir: 1 }, 0, {
      solo: true,
      cheats: { ...NO_CHEATS, ap: true },
    });
    expect(freeAp.ap).toBe(AP_TURN);
    expect(freeAp.turn).toBe(0);
  });

  it("repairs, clears bricks and skips the enemy turn through cheats", () => {
    const state = makeState();
    state.tanks[0]!.hp = 1;
    state.cells[idx(4, 4)] = BRICK2;
    reduce(state, { type: "cheat", op: "heal" }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.tanks[0]?.hp).toBe(MAX_HP);
    reduce(state, { type: "cheat", op: "clear" }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.cells[idx(4, 4)]).toBe(EMPTY);

    state.turn = 1;
    const turnBefore = state.turnCount;
    reduce(state, { type: "cheat", op: "skip" }, 0, { solo: true, cheats: NO_CHEATS });
    expect(state.turn).toBe(0);
    expect(state.turnCount).toBe(turnBefore + 1);
  });
});

describe("tank-battle bot and hint", () => {
  it("finishes a full bot-vs-bot duel", () => {
    const state = newGameFromLevel(buildLevel(1), rng(42), "playing");
    const rand = rng(1234);
    let guard = 0;
    while (state.phase === "playing" && guard < 4000) {
      const actor = state.turn;
      const action = decideBot(state, actor, rand, false) ?? { type: "end" as const };
      reduce(state, action, actor, { solo: true, cheats: NO_CHEATS, rand });
      guard += 1;
    }
    expect(state.phase).toBe("over");
  });

  it("coaches the player toward a firing line", () => {
    const state = makeState();
    state.tanks[1] = { c: 5, r: 6, dir: 3, hp: MAX_HP, alive: true };
    expect(hintLine(state, 0)).toContain("fire");
    state.turn = 1;
    expect(hintLine(state, 0)).toContain("Bot");
  });
});
