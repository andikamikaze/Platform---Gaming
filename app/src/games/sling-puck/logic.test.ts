import { describe, expect, it } from "vitest";
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  PUCK_RADIUS,
  SPEED_CAP,
  WALL_BOTTOM,
  WALL_MID,
  WALL_TOP,
  aiChooseShot,
  buildRound,
  formatTime,
  halfCounts,
  launch,
  levelProblems,
  makePuck,
  mulberry32,
  shotReachesGap,
  sideOf,
  stepWorld,
  type Bumper,
  type Puck,
  type SlingPuckLevelData,
} from "./logic";

function tick(pucks: Puck[], times: number, gap: [number, number] = [150, 250], bumpers: Bumper[] = []): void {
  for (let index = 0; index < times; index += 1) stepWorld(pucks, gap, bumpers);
}

const sampleLevel: SlingPuckLevelData = {
  name: "Sample",
  gap: { c: 200, w: 120 },
  bumpers: [{ x: 200, y: 420, r: 12 }],
  pucks: [
    { x: 100, y: 380 },
    { x: 160, y: 380 },
    { x: 240, y: 380 },
    { x: 300, y: 380 },
    { x: 200, y: 480 },
  ],
  ai: { delayMin: 1, delayMax: 2, aimError: 0.1, powerMin: 400, powerMax: 600 },
  objective: { type: "clear", parTime: 60, parShots: 10 },
};

describe("sling-puck rules", () => {
  it("maps puck positions to halves", () => {
    expect(sideOf(WALL_MID + 1)).toBe(0);
    expect(sideOf(WALL_MID - 1)).toBe(1);
  });

  it("launches opposite the pull and caps the speed", () => {
    const pull = launch(10, 0);
    expect(pull.vx).toBeLessThan(0);
    expect(pull.vy).toBeCloseTo(0);
    const capped = launch(10000, 0);
    expect(Math.hypot(capped.vx, capped.vy)).toBeCloseTo(SPEED_CAP);
  });

  it("keeps pucks inside the arena walls", () => {
    const puck = makePuck(ARENA_LEFT + PUCK_RADIUS + 1, 400, 0);
    puck.vx = -400;
    tick([puck], 30);
    expect(puck.x).toBeGreaterThanOrEqual(ARENA_LEFT + PUCK_RADIUS - 0.01);
    expect(puck.x).toBeLessThanOrEqual(ARENA_RIGHT - PUCK_RADIUS + 0.01);
  });

  it("lets a puck through the centre gap", () => {
    const puck = makePuck(200, 320, 0);
    puck.vy = -420;
    tick([puck], 30);
    expect(puck.y).toBeLessThan(WALL_TOP);
  });

  it("bounces a puck off the centre wall outside the gap", () => {
    const puck = makePuck(60, 320, 0);
    puck.vy = -420;
    for (let index = 0; index < 40; index += 1) {
      stepWorld([puck], [150, 250], []);
      expect(puck.y).toBeGreaterThan(WALL_BOTTOM);
    }
  });

  it("resolves puck-puck collisions", () => {
    const a = makePuck(200, 400, 0);
    const b = makePuck(212, 400, 0);
    a.vx = 120;
    tick([a, b], 2);
    expect(b.vx).toBeGreaterThan(0);
    expect(a.vx).toBeLessThan(120);
  });

  it("counts pucks per half", () => {
    expect(halfCounts([makePuck(100, 100, 1), makePuck(100, 500, 0)])).toEqual([1, 1]);
    expect(halfCounts([])).toEqual([0, 0]);
  });

  it("mirrors a half-board setup into a full round", () => {
    const round = buildRound(sampleLevel);
    expect(round.gap).toEqual([140, 260]);
    expect(round.pucks).toHaveLength(10);
    expect(round.bumpers).toHaveLength(2);
    const first = round.pucks[0];
    const mirrored = round.pucks[1];
    expect(first?.owner).toBe(0);
    expect(mirrored?.owner).toBe(1);
    expect(mirrored?.x).toBe(BOARD_WIDTH - (first?.x ?? 0));
    expect(mirrored?.y).toBe(BOARD_HEIGHT - (first?.y ?? 0));
  });

  it("formats the clock like the legacy game", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(65.9)).toBe("1:05");
    expect(formatTime(-3)).toBe("0:00");
  });
});

describe("sling-puck determinism and AI", () => {
  it("produces the same mulberry32 sequence for a seed", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let index = 0; index < 8; index += 1) expect(a()).toBe(b());
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("aims the AI shot toward the gap from the top half", () => {
    const pucks = [makePuck(200, 120, 1)];
    const shot = aiChooseShot(pucks, [150, 250], [], sampleLevel.ai, mulberry32(7));
    expect(shot).not.toBeNull();
    if (!shot) return;
    expect(shot.index).toBe(0);
    expect(shot.vy).toBeGreaterThan(0);
    expect(Math.hypot(shot.vx, shot.vy)).toBeLessThanOrEqual(SPEED_CAP);
  });

  it("returns no AI shot when the top half is empty", () => {
    expect(aiChooseShot([makePuck(200, 400, 0)], [150, 250], [], sampleLevel.ai, mulberry32(7))).toBeNull();
  });
});

describe("sling-puck level checks", () => {
  it("accepts the sample level", () => {
    expect(levelProblems(sampleLevel)).toEqual([]);
  });

  it("rejects broken level data", () => {
    expect(
      levelProblems({
        ...sampleLevel,
        name: " ",
        gap: { c: 10, w: 400 },
        pucks: [{ x: 100, y: 100 }],
      }),
    ).not.toHaveLength(0);
  });

  it("finds a path to the gap but not out of a closed bumper ring", () => {
    expect(shotReachesGap(200, 400, [150, 250], [])).toBe(true);
    const ring: Bumper[] = [];
    for (let index = 0; index < 12; index += 1) {
      const angle = (index / 12) * Math.PI * 2;
      ring.push({ x: 200 + Math.cos(angle) * 30, y: 400 + Math.sin(angle) * 30, r: 10 });
    }
    expect(shotReachesGap(200, 400, [150, 250], ring)).toBe(false);
  });
});
