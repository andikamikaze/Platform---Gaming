import { describe, expect, it } from "vitest";
import { BOARD_HEIGHT, makeRng, type SliceItem } from "./logic";
import {
  DEFAULT_TARGET_SETTINGS,
  createTargetRun,
  settleTargetSwipe,
  sliceTarget,
  stepTargetRun,
  type TargetRun,
} from "./target";

function place(target: TargetRun, overrides: Partial<SliceItem> = {}): SliceItem {
  const item: SliceItem = {
    id: target.run.nextId,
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
  target.run.nextId += 1;
  target.run.items.push(item);
  return item;
}

describe("fruit-slice Target Run", () => {
  it("waits through the ready beat before the first wave", () => {
    const target = createTargetRun();
    const rng = makeRng(5);
    stepTargetRun(target, 0.5, rng);
    expect(target.readyT).toBeCloseTo(0.5);
    expect(target.waves).toBe(0);
    stepTargetRun(target, 0.6, rng);
    expect(target.readyT).toBe(0);
    stepTargetRun(target, 0.3, rng);
    expect(target.waves).toBe(1);
    stepTargetRun(target, 1, rng);
    expect(target.run.items.length).toBeGreaterThan(0);
  });

  it("requires the minimum blade speed to cut", () => {
    const target = createTargetRun();
    target.readyT = 0;
    place(target);
    expect(sliceTarget(target, 0, 100, 200, 100, 5)).toHaveLength(0);
    expect(sliceTarget(target, 0, 100, 200, 100, 0.5)).toHaveLength(1);
  });

  it("pays the multi-cut bonus when the swipe settles", () => {
    const target = createTargetRun();
    target.readyT = 0;
    place(target, { x: 100 });
    place(target, { x: 150 });
    place(target, { x: 200 });
    sliceTarget(target, 0, 100, 300, 100, 0.1);
    expect(target.run.swipeCuts).toBe(3);
    const settlement = settleTargetSwipe(target);
    expect(settlement?.bonus).toBe(10);
    expect(target.run.score).toBe(40);
  });

  it("can win from the multi-cut bonus", () => {
    const target = createTargetRun();
    target.readyT = 0;
    target.run.target = 40;
    place(target, { x: 100 });
    place(target, { x: 150 });
    place(target, { x: 200 });
    sliceTarget(target, 0, 100, 300, 100, 0.1);
    expect(target.run.score).toBe(30);
    settleTargetSwipe(target);
    expect(target.run.status).toBe("cleared");
  });

  it("loses a life on a bomb and fails at zero", () => {
    const target = createTargetRun();
    target.readyT = 0;
    place(target, { kind: "bomb", points: 0, radius: 17 });
    sliceTarget(target, 0, 100, 200, 100, 0.1);
    expect(target.run.lives).toBe(2);
    expect(target.run.status).toBe("playing");

    const last = createTargetRun({ ...DEFAULT_TARGET_SETTINGS, lives: 1 });
    last.readyT = 0;
    place(last, { kind: "bomb", points: 0, radius: 17 });
    sliceTarget(last, 0, 100, 200, 100, 0.1);
    expect(last.run.lives).toBe(0);
    expect(last.run.status).toBe("failed");
  });

  it("does not charge a life when a fruit falls off the screen", () => {
    const target = createTargetRun();
    target.readyT = 0;
    target.waveT = 999;
    place(target, { y: BOARD_HEIGHT + 61, vy: 100 });
    const events = stepTargetRun(target, 0.001, makeRng(1));
    expect(events.missed).toHaveLength(1);
    expect(target.run.lives).toBe(3);
    expect(target.run.status).toBe("playing");
  });

  it("settles the multi-cut bonus after half a second without a cut", () => {
    const target = createTargetRun();
    target.readyT = 0;
    target.waveT = 999;
    place(target, { x: 100 });
    place(target, { x: 150 });
    place(target, { x: 200 });
    sliceTarget(target, 0, 100, 300, 100, 0.1);
    const events = stepTargetRun(target, 0.6, makeRng(1));
    expect(events.settled?.bonus).toBe(10);
    expect(target.run.score).toBe(40);
    expect(target.run.swipeCuts).toBe(0);
  });

  it("holds a bomb until its column is clear of fruit", () => {
    const target = createTargetRun();
    target.readyT = 0;
    target.waveT = 999;
    const fruit = place(target, { x: 280, y: 100 });
    target.pending.push({
      plan: { kind: "bomb", x: 280, delay: 0, speed: 1 },
      delay: 0,
    });
    stepTargetRun(target, 0.01, makeRng(1));
    expect(target.pending).toHaveLength(1);
    expect(target.run.items.filter((item) => item.kind === "bomb")).toHaveLength(0);

    fruit.x = 80;
    stepTargetRun(target, 0.2, makeRng(1));
    expect(target.pending).toHaveLength(0);
    expect(target.run.items.filter((item) => item.kind === "bomb")).toHaveLength(1);
  });

  it("wins when a fruit reaches the target before a later bomb", () => {
    const target = createTargetRun();
    target.readyT = 0;
    target.run.target = 10;
    target.run.lives = 1;
    place(target, { kind: "bomb", x: 100, points: 0, radius: 17 });
    place(target, { x: 200 });
    const hits = sliceTarget(target, 300, 100, 0, 100, 0.1);
    expect(target.run.status).toBe("cleared");
    expect(target.run.lives).toBe(1);
    expect(hits[0]?.kind).toBe("apple");
  });
});
