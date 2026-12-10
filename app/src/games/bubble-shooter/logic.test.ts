import { describe, expect, it } from "vitest";
import {
  BOARD_W,
  type BubbleRow,
  COLS_A,
  COLS_B,
  MAX_ANGLE,
  MIN_ANGLE,
  OX,
  RADIUS,
  type ShotSim,
  applyShot,
  buildRows,
  createModel,
  dangerBubbles,
  findCluster,
  findFloating,
  findHint,
  neighbors,
  replayAngles,
  resolveShot,
  simulateShot,
  solveLevel,
} from "./logic";
import { bubbleShooterCampaign, generateEndlessLevel, levelSeed } from "./levels";

function makeRow(off: number, entries: Record<number, number>): BubbleRow {
  const cells = new Array<number | null>(off ? COLS_B : COLS_A).fill(null);
  for (const [index, value] of Object.entries(entries)) cells[Number(index)] = value;
  return { off, cells };
}

const clearLevel = (map: readonly string[], moveLimit: number | null = null) => ({
  map,
  target: { type: "clear" as const },
  moveLimit,
  newRowEvery: 99,
});

describe("bubble-shooter board rules", () => {
  it("expands maps into staggered rows", () => {
    const rows = buildRows({
      map: ["RBGYP", "RBGY"],
      target: { type: "clear" },
      moveLimit: null,
      newRowEvery: 6,
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.off).toBe(0);
    expect(rows[1]?.off).toBe(1);
    expect(rows[0]?.cells).toEqual([0, 1, 2, 3, 4]);
    expect(rows[1]?.cells).toEqual([0, 1, 2, 3]);
  });

  it("finds the six staggered neighbours", () => {
    const rows = [makeRow(0, { 0: 0, 1: 0 }), makeRow(1, { 0: 0 })];
    expect(neighbors(rows, 0, 0)).toEqual([
      [0, 1],
      [1, 0],
    ]);
    expect(neighbors(rows, 1, 0)).toEqual([
      [1, 1],
      [0, 0],
      [0, 1],
    ]);
  });

  it("floods same-colour clusters", () => {
    const rows = [makeRow(0, { 0: 0, 1: 0, 2: 1 }), makeRow(1, { 0: 0, 1: 1 })];
    const cluster = findCluster(rows, 0, 0)
      .map(([r, c]) => `${r}:${c}`)
      .sort();
    expect(cluster).toEqual(["0:0", "0:1", "1:0"]);
  });

  it("detects bubbles that lost their ceiling connection", () => {
    const rows = [makeRow(0, { 0: 0 }), makeRow(1, { 0: 1 }), makeRow(2, { 0: 2 })];
    expect(findFloating(rows)).toEqual([]);
    const cut = [makeRow(0, { 0: 0 }), makeRow(1, {}), makeRow(2, { 0: 2 })];
    expect(findFloating(cut)).toEqual([[2, 0]]);
  });

  it("flags bubbles below the danger line", () => {
    const rows: BubbleRow[] = [];
    for (let r = 0; r < 16; r += 1) rows.push(makeRow(r, r === 0 ? { 0: 0 } : r === 15 ? { 0: 1 } : {}));
    expect(dangerBubbles(rows)).toEqual([[15, 0]]);
  });
});

describe("bubble-shooter shot physics", () => {
  const rows = [makeRow(0, { 0: 0, 1: 1, 2: 2, 3: 3 }), makeRow(1, { 0: 1, 2: 2 })];

  it("is deterministic for the same board and angle", () => {
    expect(simulateShot(rows, -2.1)).toEqual(simulateShot(rows, -2.1));
  });

  it("stays inside the wall bounds and always flies upward", () => {
    for (const angle of [MIN_ANGLE, -3, -2.2, -Math.PI / 2, -1, MAX_ANGLE]) {
      const sim = simulateShot(rows, angle);
      let previousY = Number.POSITIVE_INFINITY;
      for (const point of sim.path) {
        expect(point.x).toBeGreaterThanOrEqual(OX + RADIUS - 1e-6);
        expect(point.x).toBeLessThanOrEqual(BOARD_W - OX - RADIUS + 10 + 1e-6);
        expect(point.y).toBeLessThanOrEqual(previousY + 1e-6);
        previousY = point.y;
      }
    }
  });

  it("lands a shot on a supported empty cell", () => {
    const sim = simulateShot(rows, -Math.PI / 2);
    expect(sim.cell).not.toBeNull();
    const [r, c] = sim.cell ?? [0, 0];
    expect(rows[r]?.cells[c] ?? null).toBeNull();
  });
});

describe("bubble-shooter shot resolution", () => {
  it("pops a 3+ cluster and scores it", () => {
    const model = createModel(clearLevel(["RR........", ".........."]), 1, 1);
    model.state.loaded = 0;
    model.state.next = 0;
    const sim: ShotSim = { path: [], cell: [0, 2] };
    const shot = applyShot(model, sim, -Math.PI / 2);
    expect(shot.pops).toHaveLength(3);
    expect(model.state.score).toBe(30);
    expect(model.state.popped).toBe(3);
  });

  it("drops disconnected bubbles for bonus points", () => {
    const model = createModel(clearLevel(["R.........", "R........", "G........."]), 1, 1);
    model.state.loaded = 0;
    const shot = applyShot(model, { path: [], cell: [1, 1] }, -Math.PI / 2);
    expect(shot.pops).toHaveLength(3);
    expect(shot.floats).toEqual([[2, 0, 2]]);
    expect(model.state.score).toBe(3 * 10 + 20);
  });

  it("wins when the score target is reached", () => {
    const model = createModel(
      { map: ["RR........", ".........."], target: { type: "score", value: 10 }, moveLimit: null, newRowEvery: 99 },
      1,
      1,
    );
    model.state.loaded = 0;
    applyShot(model, { path: [], cell: [0, 2] }, -Math.PI / 2);
    expect(model.state.won).toBe(true);
    expect(model.state.reason).toBe("score");
  });

  it("ends the run when the move limit is spent", () => {
    const model = createModel(clearLevel(["RRBBGGYYPP", "BBGGYYPPR", "GGYYPPRRB"], 1), 1, 1);
    resolveShot(model, -Math.PI / 2);
    expect(model.state.phase).toBe("over");
    expect(model.state.won).toBe(false);
    expect(["moves", "danger"]).toContain(model.state.reason);
  });

  it("adds a ceiling row on the level cadence unless frozen", () => {
    const level = { ...clearLevel(["RRRRRRRRRR"]), newRowEvery: 2 };
    const model = createModel(level, 1, 7);
    resolveShot(model, -Math.PI / 2);
    resolveShot(model, -Math.PI / 2);
    expect(model.state.rowsAdded).toBe(1);

    const frozen = createModel(level, 1, 7);
    frozen.state.cheats.freeze = true;
    resolveShot(frozen, -Math.PI / 2);
    resolveShot(frozen, -Math.PI / 2);
    expect(frozen.state.rowsAdded).toBe(0);
  });

  it("replays the same seed to the same state", () => {
    const level = clearLevel(bubbleShooterCampaign.levels[0]?.data.map ?? ["R........."]);
    const a = createModel(level, 1, 12345);
    const b = createModel(level, 1, 12345);
    expect(a.state.loaded).toBe(b.state.loaded);
    expect(a.state.next).toBe(b.state.next);
    resolveShot(a, -1.9);
    resolveShot(b, -1.9);
    expect(a.state.rows).toEqual(b.state.rows);
    expect(a.state.score).toBe(b.state.score);
  });
});

describe("bubble-shooter hint and solver", () => {
  it("hints at a popping angle when one exists", () => {
    const model = createModel(clearLevel(["RRR.......", ".........."]), 1, 1);
    const hint = findHint(model.state);
    expect(hint).not.toBeNull();
    expect(hint?.angle).toBeGreaterThanOrEqual(MIN_ANGLE);
    expect(hint?.angle).toBeLessThanOrEqual(MAX_ANGLE);
    expect(hint?.pops).toBeGreaterThanOrEqual(3);
  });

  it("solves a tiny board and the solution replays to a win", () => {
    const level = clearLevel(["RRR......."], 3);
    const solution = solveLevel(level, 1, 1, { beamWidth: 4, angleSteps: 25 });
    expect(solution).not.toBeNull();
    const model = replayAngles(level, 1, 1, solution ?? []);
    expect(model.state.won).toBe(true);
  });

  it("reports no solution when the board cannot be cleared", () => {
    const level = clearLevel(["R........."], 1);
    expect(solveLevel(level, 1, 1, { beamWidth: 4, angleSteps: 15 })).toBeNull();
  });
});

describe("bubble-shooter endless generator", () => {
  it("is deterministic and varies with the index", () => {
    expect(generateEndlessLevel(101)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(150)).toEqual(generateEndlessLevel(150));
    expect(generateEndlessLevel(101)).not.toEqual(generateEndlessLevel(102));
    const level = generateEndlessLevel(101);
    expect(level.endless).toBe(true);
    expect(level.map.length).toBeGreaterThanOrEqual(9);
    expect(level.moveLimit).toBeGreaterThan(0);
  });

  it("derives a stable per-level stream seed", () => {
    expect(levelSeed(1)).toBe(levelSeed(1));
    expect(levelSeed(1)).not.toBe(levelSeed(2));
    expect(Number.isInteger(levelSeed(100))).toBe(true);
  });
});
