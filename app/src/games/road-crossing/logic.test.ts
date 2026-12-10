import { describe, expect, it } from "vitest";
import {
  CAM_MAX,
  CAM_MIN,
  CELL,
  COLS,
  COUNTDOWN_MS,
  RoadRun,
  STEP_MS,
  TARGET,
  W,
  auditLevel,
  bandWeights,
  carHit,
  clamp,
  createRowStream,
  itemX,
  levelProblems,
  logAt,
  mulberry32,
  padAt,
  resolveSeed,
  rowFor,
  trainState,
  treeAt,
  worldFor,
} from "./logic";
import { levelConfig, parsePlan } from "./levels";

function running(level = levelConfig(1)): RoadRun {
  const run = new RoadRun(level);
  run.beginCountdown();
  run.step(COUNTDOWN_MS + 710);
  return run;
}

describe("road-crossing core helpers", () => {
  it("keeps the seeded RNG deterministic", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(1235);
    const seqA = Array.from({ length: 6 }, () => a());
    const seqB = Array.from({ length: 6 }, () => b());
    const seqC = Array.from({ length: 6 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it("clamps values", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it("parses legacy band plans", () => {
    expect(parsePlan("w4 t9 b2")).toEqual([
      ["warm", 4],
      ["traffic", 9],
      ["breather", 2],
    ]);
    expect(parsePlan("R6 m9")).toEqual([
      ["rail", 6],
      ["mixed", 9],
    ]);
    expect(parsePlan("")).toEqual([]);
    expect(parsePlan("z3")).toEqual([["mixed", 3]]);
  });

  it("weights bands on the plan cycle", () => {
    const plan = parsePlan("w2 b2");
    expect(bandWeights(plan, 3)).toEqual(bandWeights(plan, 7));
    expect(bandWeights([], 3)).toBeNull();
  });
});

describe("road-crossing row generator", () => {
  it("is deterministic for the same seed and world", () => {
    const level = levelConfig(10);
    const world = worldFor(level);
    const seed = resolveSeed(level.seed, world);
    const first = createRowStream();
    const second = createRowStream();
    for (let i = 0; i < level.target + 20; i += 1) {
      expect(rowFor(first, seed, i, world)).toEqual(rowFor(second, seed, i, world));
    }
  });

  it("keeps safe rest rows and a clear column path", () => {
    for (const index of [1, 25, 50, 75, 100]) {
      const level = levelConfig(index);
      const world = worldFor(level);
      const seed = resolveSeed(level.seed, world);
      expect(auditLevel(seed, world.target + 14, world), `level ${index}`).toEqual([]);
      const stream = createRowStream();
      for (let i = 0; i < world.target; i += 1) {
        const row = rowFor(stream, seed, i, world);
        if (i >= 3 && i % 7 === 6) {
          expect(row.type, `level ${index} row ${i}`).toBe("grass");
        }
        if (row.type === "grass") {
          expect(treeAt(row, row.path), `level ${index} row ${i} path`).toBe(false);
        }
        if (row.type === "river" && row.sub === "pads") {
          expect(padAt(row, row.path * CELL + 20), `level ${index} row ${i} pads`).toBe(true);
        }
      }
    }
  }, 60_000);

  it("keeps traffic, logs and trains moving periodically", () => {
    const level = levelConfig(12);
    const world = worldFor(level);
    const seed = resolveSeed(level.seed, world);
    const stream = createRowStream();
    let sawRoad = false;
    let sawRiver = false;
    let sawRail = false;
    for (let i = 0; i < level.target && !(sawRoad && sawRiver && sawRail); i += 1) {
      const row = rowFor(stream, seed, i, world);
      if (row.type === "road") {
        sawRoad = true;
        const x = itemX(row, 0, 0);
        expect(carHit(row, x + row.len / 2, 0)).toBe(true);
        expect(carHit(row, W + 200, 0)).toBe(false);
      } else if (row.type === "river") {
        sawRiver = true;
        const x = itemX(row, 0, 0);
        expect(logAt(row, x + row.len / 2, 0)).not.toBeNull();
      } else if (row.type === "rail") {
        sawRail = true;
        const train = trainState(row, 0);
        expect(typeof train.warn).toBe("boolean");
        expect(trainState(row, 1e6)).toEqual(trainState(row, 1e6));
      }
    }
    expect(sawRoad && sawRiver && sawRail).toBe(true);
  });

  it("audits and resolves the legacy seeds", () => {
    const level = levelConfig(1);
    const world = worldFor(level);
    const seed = resolveSeed(level.seed, world);
    expect(auditLevel(seed, world.target + 14, world)).toEqual([]);
    expect(resolveSeed(seed, world)).toBe(seed);
  });

  it("rejects broken level definitions", () => {
    const level = levelConfig(1);
    expect(levelProblems(level)).toEqual([]);
    expect(levelProblems({ ...level, target: 0 })).not.toEqual([]);
    expect(levelProblems({ ...level, seed: -1 })).not.toEqual([]);
    expect(levelProblems({ ...level, lives: 0 })).not.toEqual([]);
    expect(levelProblems({ ...level, checkpoints: [level.target] })).not.toEqual([]);
    expect(levelProblems({ ...level, plan: [["bogus" as never, 4]] })).not.toEqual([]);
  });
});

describe("road-crossing race", () => {
  it("counts down from the intro before the race", () => {
    const run = new RoadRun(levelConfig(1));
    expect(run.phase).toBe("intro");
    run.beginCountdown();
    expect(run.phase).toBe("countdown");
    run.step(COUNTDOWN_MS - 20);
    expect(run.phase).toBe("countdown");
    run.step(40);
    expect(run.phase).toBe("running");
    expect(run.camY).toBe(0);
  });

  it("hops the runner forward and into the safe column", () => {
    const run = running();
    const player = run.player;
    const row = player.row;
    expect(run.hop(0, 1, 0)).not.toBe("ignored");
    expect(run.player.row).toBe(row + 1);
  });

  it("blocks hops into trees", () => {
    const run = running();
    const player = run.player;
    let treeRow = -1;
    let treeCol = -1;
    for (let i = 1; i < run.level.target; i += 1) {
      const row = run.rowAt(i);
      if (row.type === "grass" && row.sub === "trees" && (row.cols ?? []).length > 0) {
        treeRow = i;
        treeCol = row.cols?.[0] ?? -1;
        break;
      }
    }
    expect(treeRow).toBeGreaterThan(0);
    player.row = treeRow - 1;
    player.x = treeCol * CELL + 20;
    player.nextHopAt = 0;
    player.releaseAt = 0;
    expect(run.hop(0, 1, 0)).toBe("blocked");
  });

  it("wins when the target row is reached", () => {
    const run = running();
    const player = run.player;
    player.row = run.level.target - 1;
    player.maxRow = run.level.target - 1;
    player.x = run.rowAt(run.level.target - 1).path * CELL + 20;
    player.nextHopAt = 0;
    player.releaseAt = 0;
    run.hop(0, 1, 0);
    expect(run.phase).toBe("finished");
    expect(run.winner).toBe(0);
    expect(run.cleared).toBe(false);
  });

  it("loses a life when left behind by the camera", () => {
    const run = running();
    const player = run.player;
    const lives = player.lives;
    player.row = 0;
    player.x = 20;
    run.camY = 6;
    run.stepPlayer(0, 0);
    expect(run.player.lives).toBe(lives - 1);
    expect(run.player.row).toBeGreaterThanOrEqual(Math.floor(run.camY) + 2);
  });

  it("protects the runner with the god cheat", () => {
    const run = running();
    run.cheats.god = true;
    const player = run.player;
    const lives = player.lives;
    player.row = 0;
    run.camY = 6;
    run.stepPlayer(0, 0);
    expect(run.player.lives).toBe(lives);
  });

  it("applies the lives and warp cheat actions", () => {
    const run = running();
    const lives = run.player.lives;
    run.applyCheatAction("lives");
    expect(run.player.lives).toBe(Math.min(9, lives + 3));
    const row = run.player.row;
    run.applyCheatAction("warp");
    expect(run.player.row).toBeGreaterThan(row);
    expect(run.cheatsUsed).toBe(true);
  });

  it("keeps the race deterministic for the same level and input", () => {
    const level = levelConfig(7);
    const first = running(level);
    const second = running(level);
    for (let i = 0; i < 600; i += 1) {
      first.step(STEP_MS);
      second.step(STEP_MS);
    }
    expect(first.gt).toBe(second.gt);
    expect(first.camY).toBe(second.camY);
    expect(first.player.row).toBe(second.player.row);
    expect(first.rival.row).toBe(second.rival.row);
  });

  it("moves the bot and the always-on camera", () => {
    const run = running();
    for (let i = 0; i < 1200; i += 1) run.step(STEP_MS);
    expect(run.rival.maxRow).toBeGreaterThan(0);
    expect(run.camY).toBeGreaterThan(0);
    expect(run.camY).toBeLessThanOrEqual(CAM_MAX * 20 + TARGET);
    expect(CAM_MIN).toBeLessThan(CAM_MAX);
    expect(COLS).toBe(10);
  });
});
