import { describe, expect, it } from "vitest";
import {
  CENTER_X,
  CENTER_Y,
  applyCheat,
  buildPath,
  createModel,
  findHint,
  fireShot,
  genQueue,
  levelLabel,
  posAt,
  runAt,
  seededRandom,
  simulate,
  stepModel,
  swapShot,
  type Marble,
  type MarbleModel,
} from "./logic";
import { levelConfig, levelSeed, rulesOf } from "./levels";

function modelFor(index: number): MarbleModel {
  const level = levelConfig(index);
  return createModel(rulesOf(level), index, levelSeed(index));
}

function marble(color: number, distance: number): Marble {
  return { c: color, d: distance, v: 0, spin: 0, magnet: false };
}

function aimAt(model: MarbleModel, distance: number): number {
  const point = posAt(model.path, distance);
  return Math.atan2(point.y - CENTER_Y, point.x - CENTER_X);
}

function advance(model: MarbleModel, seconds: number): void {
  const step = 1 / 60;
  for (let t = 0; t < seconds; t += step) stepModel(model, step);
}

describe("marble-blast logic", () => {
  it("builds a monotonic spiral path", () => {
    const path = buildPath({ turns: 2.4, outer: 184, inner: 36, dir: 1, start: 0.75 });
    expect(path.total).toBeGreaterThan(1000);
    for (let i = 1; i < path.cumulative.length; i += 1) {
      expect(path.cumulative[i] ?? 0).toBeGreaterThanOrEqual(path.cumulative[i - 1] ?? 0);
    }
    const first = path.points[0];
    expect(first).toBeDefined();
    expect(posAt(path, 0).x).toBeCloseTo(first?.x ?? 0);
    expect(posAt(path, 0).y).toBeCloseTo(first?.y ?? 0);
    expect(posAt(path, -50).x).toBeCloseTo(first?.x ?? 0);
    const end = posAt(path, path.total);
    expect(posAt(path, path.total + 500)).toEqual(end);
  });

  it("deals a deterministic queue that keeps every colour count", () => {
    const counts = [12, 6, 6];
    const first = genQueue(seededRandom(7), counts);
    const second = genQueue(seededRandom(7), counts);
    expect(first).toEqual(second);
    expect(first).toHaveLength(24);
    counts.forEach((count, color) => {
      expect(first.filter((value) => value === color)).toHaveLength(count);
    });
  });

  it("interleaves colours instead of dealing same-colour pairs", () => {
    const queue = genQueue(seededRandom(7), [12, 6, 6]);
    let longest = 0;
    let run = 0;
    let repeats = 0;
    for (let i = 0; i < queue.length; i += 1) {
      const same = i > 0 && queue[i] === queue[i - 1];
      run = same ? run + 1 : 1;
      if (same) repeats += 1;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeLessThanOrEqual(2);
    // Occasional pairs stay possible (they are what makes a shot pop), but
    // most marbles no longer arrive next to their own colour.
    expect(repeats).toBeLessThan(queue.length / 2);
  });

  it("detects same-colour runs", () => {
    expect(runAt([0, 0, 0, 1], 1)).toEqual({ i0: 0, i1: 2, len: 3 });
    expect(runAt([0, 0, 1], 0)).toBeNull();
    expect(runAt([0, 0, 1], 0, 2)).toEqual({ i0: 0, i1: 1, len: 2 });
    expect(runAt([], 0)).toBeNull();
  });

  it("starts a level with the full legacy chain in the queue", () => {
    const model = modelFor(1);
    expect(model.balls).toHaveLength(0);
    expect(model.queue).toHaveLength(18);
    expect(model.target).toBe(18);
    expect(model.phase).toBe("aim");
    expect(model.shots.cur).toBeGreaterThanOrEqual(0);
    expect(model.shots.cur).toBeLessThanOrEqual(2);
  });

  it("spawns the whole queue and keeps the chain ordered front to back", () => {
    const model = modelFor(1);
    advance(model, 36);
    expect(model.queue).toHaveLength(0);
    expect(model.balls).toHaveLength(18);
    for (let i = 1; i < model.balls.length; i += 1) {
      expect(model.balls[i - 1]?.d ?? 0).toBeGreaterThanOrEqual(model.balls[i]?.d ?? 0);
    }
  });

  it("fires a marble into the chain and settles", () => {
    const model = modelFor(1);
    model.balls = [marble(0, 800)];
    model.queue = [];
    model.shots = { cur: 1, next: 1 };
    expect(fireShot(model, aimAt(model, 800))).toBe(true);
    expect(model.phase).toBe("flight");
    for (let i = 0; i < 400 && model.phase === "flight"; i += 1) stepModel(model, 1 / 60);
    expect(model.phase).toBe("settle");
    expect(model.balls).toHaveLength(2);
    expect(model.score).toBe(0);
  });

  it("pops a rainbow pair and clears the level", () => {
    const model = modelFor(1);
    model.balls = [marble(0, 800), marble(0, 774)];
    model.queue = [];
    model.shots = { cur: 0, next: 0 };
    model.cheats.wild = true;
    expect(fireShot(model, aimAt(model, 800))).toBe(true);
    for (let i = 0; i < 400 && model.phase === "flight"; i += 1) stepModel(model, 1 / 60);
    advance(model, 0.1);
    expect(model.balls).toHaveLength(0);
    expect(model.phase).toBe("clear");
    expect(model.score).toBe(270);
  });

  it("runs magnet chain reactions with a combo", () => {
    const model = modelFor(1);
    model.balls = [marble(0, 452), marble(0, 426), marble(0, 400)];
    model.queue = [];
    model.cheats.freeze = true;
    const second = model.balls[1];
    if (second) second.magnet = true;
    simulate(model, 1 / 60);
    expect(model.balls).toHaveLength(0);
    expect(model.combo).toBe(1);
    expect(model.score).toBe(60);
  });

  it("awards the clear bonus and par bonus", () => {
    const model = modelFor(1);
    model.balls = [];
    model.queue = [];
    stepModel(model, 1 / 60);
    expect(model.phase).toBe("clear");
    expect(model.score).toBe(260);
    expect(model.clearT).toBeGreaterThan(0);
  });

  it("ends the run when the chain reaches the drain", () => {
    const model = modelFor(1);
    model.balls = [marble(0, model.holeD + 1)];
    model.queue = [];
    stepModel(model, 1 / 60);
    expect(model.phase).toBe("end");
    expect(model.result?.kind).toBe("drain");
  });

  it("suggests a popping hint", () => {
    const model = modelFor(1);
    model.balls = [marble(0, 800), marble(0, 774)];
    model.queue = [];
    model.shots = { cur: 0, next: 0 };
    const hint = findHint(model);
    expect(hint).not.toBeNull();
    expect(hint?.pops ?? 0).toBeGreaterThanOrEqual(3);
    expect(Number.isFinite(hint?.angle ?? Number.NaN)).toBe(true);
  });

  it("keeps the loaded and next shot different when possible", () => {
    const model = modelFor(1);
    model.balls = [marble(0, 800), marble(1, 774), marble(2, 748)];
    model.queue = [];
    model.shots = { cur: 0, next: 0 };
    expect(fireShot(model, aimAt(model, 800))).toBe(true);
    expect(model.shots.cur).not.toBe(model.shots.next);
  });

  it("swaps the loaded and next marbles", () => {
    const model = modelFor(1);
    model.shots = { cur: 1, next: 2 };
    expect(swapShot(model)).toBe(true);
    expect(model.shots).toEqual({ cur: 2, next: 1 });
  });

  it("blasts the most common colour as a cheat", () => {
    const model = modelFor(1);
    model.balls = [marble(2, 700), marble(2, 674), marble(0, 600)];
    model.shots = { cur: 4, next: 4 };
    applyCheat(model, { key: "blast" });
    expect(model.balls).toHaveLength(1);
    expect(model.balls[0]?.c).toBe(0);
    expect(model.score).toBe(10);
    expect(model.cheated).toBe(true);
  });

  it("labels campaign and endless levels", () => {
    expect(levelLabel(1)).toBe("Level 1");
    expect(levelLabel(100)).toBe("Level 100");
    expect(levelLabel(101)).toBe("Endless 101");
  });
});
