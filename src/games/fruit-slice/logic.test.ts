import { describe, expect, it } from "vitest";
import {
  BOARD_HEIGHT,
  COMBO_BONUS,
  COMBO_WINDOW,
  GRAVITY,
  type FruitSliceRules,
  type RunState,
  type SliceItem,
  apexHeight,
  autoSlice,
  createRun,
  findHint,
  levelSeed,
  makeRng,
  segmentDistanceSquared,
  segmentHitsCircle,
  sliceSegment,
  spawnItem,
  stepRun,
  tossSpec,
} from "./logic";

const RULES: FruitSliceRules = {
  target: 1000,
  interval: 1,
  jitter: 0,
  burstMin: 1,
  burstMax: 1,
  bombChance: 0,
  bombDelay: 999,
  speed: 1,
  pool: ["apple"],
  lives: 3,
};

function place(run: RunState, overrides: Partial<SliceItem> = {}): SliceItem {
  const item: SliceItem = {
    id: run.nextId,
    kind: "apple",
    x: 100,
    y: 100,
    vx: 0,
    vy: 0,
    radius: 20,
    points: 10,
    angle: 0,
    spin: 0,
    ...overrides,
  };
  run.nextId += 1;
  run.items.push(item);
  return item;
}

describe("fruit-slice rng and toss", () => {
  it("repeats the legacy LCG sequence for the same level seed", () => {
    expect(levelSeed(1)).toBe(1103527590);
    const first = makeRng(levelSeed(7));
    const second = makeRng(levelSeed(7));
    const sequence = Array.from({ length: 8 }, () => first());
    expect(sequence).toEqual(Array.from({ length: 8 }, () => second()));
    expect(sequence.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(new Set(sequence).size).toBeGreaterThan(1);
  });

  it("tosses fruit high enough for the requested speed", () => {
    const rng = makeRng(levelSeed(3));
    for (const speed of [0.92, 1, 1.28]) {
      const spec = tossSpec(rng, speed);
      expect(apexHeight(spec.vy)).toBeGreaterThanOrEqual(300 * speed * speed - 1e-6);
      expect(spec.y).toBe(BOARD_HEIGHT + 30);
      expect(Math.abs(spec.vx)).toBeGreaterThan(0);
    }
  });
});

describe("fruit-slice slicing", () => {
  it("measures segment-to-circle distance like the legacy blade", () => {
    expect(segmentDistanceSquared(0, 0, 100, 0, 50, 0)).toBe(0);
    expect(segmentDistanceSquared(0, 0, 100, 0, 50, 10)).toBe(100);
    expect(segmentDistanceSquared(0, 0, 100, 0, -10, 0)).toBe(100);
    expect(segmentHitsCircle(0, 0, 100, 0, 50, 0, 10)).toBe(true);
    expect(segmentHitsCircle(0, 0, 100, 0, 50, 20, 10)).toBe(false);
  });

  it("slices fruit, scores points and chains combos inside the window", () => {
    const run = createRun(RULES, 1);
    place(run);
    const first = sliceSegment(run, 0, 100, 200, 100);
    expect(first).toHaveLength(1);
    expect(first[0]?.points).toBe(10);
    expect(run.score).toBe(10);
    expect(run.combo).toBe(1);

    run.comboT = 0.2;
    place(run);
    sliceSegment(run, 0, 100, 200, 100);
    expect(run.combo).toBe(2);
    expect(run.score).toBe(10 + 10 + COMBO_BONUS);

    run.comboT = COMBO_WINDOW + 0.4;
    place(run);
    sliceSegment(run, 0, 100, 200, 100);
    expect(run.combo).toBe(1);
  });

  it("applies the double-points and wide-blade cheats", () => {
    const doubled = createRun(RULES, 1);
    place(doubled);
    sliceSegment(doubled, 0, 100, 200, 100, { double: true });
    expect(doubled.score).toBe(20);

    const narrow = createRun(RULES, 1);
    place(narrow);
    expect(sliceSegment(narrow, 0, 135, 200, 135)).toHaveLength(0);
    const wide = createRun(RULES, 1);
    place(wide);
    expect(sliceSegment(wide, 0, 135, 200, 135, { wide: true })).toHaveLength(1);
  });

  it("clears the level once the target score is reached", () => {
    const run = createRun({ ...RULES, target: 10 }, 1);
    place(run);
    sliceSegment(run, 0, 100, 200, 100);
    expect(run.status).toBe("cleared");
    expect(run.reason).toContain("Target");
  });

  it("loses a life on a bomb unless the shield cheat is on", () => {
    const run = createRun(RULES, 1);
    place(run, { kind: "bomb", points: 0, radius: 17 });
    const hits = sliceSegment(run, 0, 100, 200, 100);
    expect(hits[0]?.kind).toBe("bomb");
    expect(run.lives).toBe(2);
    expect(run.combo).toBe(0);

    const shielded = createRun(RULES, 1);
    place(shielded, { kind: "bomb", points: 0, radius: 17 });
    const safe = sliceSegment(shielded, 0, 100, 200, 100, { shield: true });
    expect(safe[0]?.shielded).toBe(true);
    expect(shielded.lives).toBe(3);
  });
});

describe("fruit-slice run flow", () => {
  it("spawns the same deterministic wave for the same level seed", () => {
    const a = createRun(RULES, 7);
    const b = createRun(RULES, 7);
    const rngA = makeRng(levelSeed(7));
    const rngB = makeRng(levelSeed(7));
    for (let index = 0; index < 4; index += 1) {
      spawnItem(a, RULES, rngA);
      spawnItem(b, RULES, rngB);
    }
    expect(a.items).toEqual(b.items);
    expect(a.items).toHaveLength(4);
  });

  it("costs a life when a fruit falls off the bottom, but not for bombs", () => {
    const run = createRun(RULES, 1);
    run.spawnT = 999;
    place(run, { y: BOARD_HEIGHT + 61, vy: 100 });
    const events = stepRun(run, RULES, 0.001, makeRng(1));
    expect(events.missed).toHaveLength(1);
    expect(run.lives).toBe(2);

    const bomb = createRun(RULES, 1);
    bomb.spawnT = 999;
    place(bomb, { kind: "bomb", y: BOARD_HEIGHT + 61, vy: 100 });
    const bombEvents = stepRun(bomb, RULES, 0.001, makeRng(1));
    expect(bombEvents.missed).toHaveLength(0);
    expect(bomb.lives).toBe(3);
  });

  it("fails the level when the last life is lost", () => {
    const run = createRun(RULES, 1);
    run.spawnT = 999;
    run.lives = 1;
    place(run, { y: BOARD_HEIGHT + 61, vy: 100 });
    stepRun(run, RULES, 0.001, makeRng(1));
    expect(run.lives).toBe(0);
    expect(run.status).toBe("failed");
    expect(run.reason).toBe("Out of lives");
  });

  it("applies gravity to tossed items", () => {
    const run = createRun(RULES, 1);
    run.spawnT = 999;
    const item = place(run, { y: 200, vy: 0 });
    stepRun(run, RULES, 0.5, makeRng(1));
    expect(item.vy).toBeCloseTo(GRAVITY * 0.5, 6);
    expect(item.y).toBeGreaterThan(200);
  });

  it("auto-slices fruit near the apex and skips bombs", () => {
    const run = createRun(RULES, 1);
    place(run, { kind: "bomb", y: 300, vy: 0 });
    place(run, { y: 300, vy: 0 });
    const hits = autoSlice(run);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.kind).toBe("apple");
    expect(run.items).toHaveLength(1);
    expect(run.items[0]?.kind).toBe("bomb");
  });

  it("hints the highest fruit and ignores bombs", () => {
    const run = createRun(RULES, 1);
    place(run, { kind: "bomb", y: 10 });
    const apple = place(run, { y: 120 });
    place(run, { kind: "melon", y: 240, points: 15 });
    expect(findHint(run)?.id).toBe(apple.id);
  });
});
