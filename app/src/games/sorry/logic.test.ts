import { describe, expect, it } from "vitest";
import {
  HOME_PROGRESS,
  LOOP,
  LOOP_LENGTH,
  SEAT_START,
  bestPawn,
  bestSplit,
  bestSwipe,
  deckSteps,
  locationKey,
  movePath,
  mulberry32,
  nearestOpponent,
  progressPos,
  reachable,
  splitModeKey,
  stackOffsets,
  trackCell,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, sorryCampaign } from "./levels";

describe("sorry board geometry", () => {
  it("rebuilds the legacy 40-cell loop", () => {
    expect(LOOP).toHaveLength(LOOP_LENGTH);
    expect(new Set(LOOP.map(([c, r]) => `${c},${r}`)).size).toBe(LOOP_LENGTH);
    expect(LOOP[0]).toEqual([0, 8]);
    expect(LOOP[SEAT_START[1]]).toEqual([12, 0]);
    expect(trackCell(0, 0)).toBe(0);
    expect(trackCell(1, 0)).toBe(20);
    expect(trackCell(1, 25)).toBe(5);
  });

  it("maps progress to pen, loop, branch and home points", () => {
    expect(progressPos(0, 0, -1)).toEqual({ x: 150, y: 234 });
    expect(progressPos(0, 0, 0)).toEqual({ x: 18, y: 306 });
    expect(progressPos(0, 0, 40)).toEqual({ x: 54, y: 270 });
    expect(progressPos(0, 0, HOME_PROGRESS)).toEqual({ x: 115, y: 261 });
    expect(locationKey(0, 0, -1)).toBe("u0-0");
    expect(locationKey(0, 0, HOME_PROGRESS)).toBe("u0-0");
    expect(locationKey(0, 0, 0)).toBe("L0");
    expect(locationKey(1, 1, 0)).toBe("L20");
    expect(locationKey(0, 2, 41)).toBe("B0-41");
  });

  it("fans out stacked pawns", () => {
    expect(stackOffsets(1)).toEqual([{ x: 0, y: 0 }]);
    expect(stackOffsets(2)).toHaveLength(2);
    expect(stackOffsets(3)).toHaveLength(3);
  });
});

describe("sorry movement", () => {
  it("enters the track from the pen", () => {
    expect(movePath(-1, 1)).toEqual([0]);
    expect(movePath(-1, 3)).toEqual([0, 1, 2]);
  });

  it("bounces back off the home flag", () => {
    expect(movePath(40, 2)).toEqual([41, 42]);
    expect(movePath(40, 4)).toEqual([41, 42, 41, 40]);
    expect(movePath(41, 2)).toEqual([42, 41]);
    expect(movePath(42, 3)).toEqual([]);
  });

  it("proves pawns can reach home with the deck step set", () => {
    expect(reachable(20, [1, 2, 3, 4])).toBe(true);
    expect(reachable(39, [1, 2, 3])).toBe(true);
    expect(reachable(-1, [2])).toBe(false);
    expect(reachable(-1, [1, 3])).toBe(true);
    for (const level of sorryCampaign.levels) {
      const steps = deckSteps(level.data.deck);
      for (const pawns of level.data.starts) {
        for (const progress of pawns) expect(reachable(progress, steps), level.id).toBe(true);
      }
    }
  });
});

describe("sorry AI", () => {
  it("scores the pawn that finishes highest", () => {
    const ai = { skill: 1, jitter: 0 };
    const pick = bestPawn([-1, 10, 41], 1, ai, () => 0.5);
    expect(pick?.pi).toBe(2);
    expect(pick?.fin).toBe(HOME_PROGRESS);
  });

  it("returns null when every pawn is home", () => {
    expect(bestPawn([42, 42, 42], 2, { skill: 1, jitter: 0 })).toBeNull();
  });

  it("lets low skill pick a weaker candidate", () => {
    const ai = { skill: 0, jitter: 0 };
    const values = [0.9, 0.1, 0.1, 0.9, 0.5];
    let index = 0;
    const pick = bestPawn([0, 1, 2], 1, ai, () => values[index++] ?? 0);
    expect(pick?.pi).not.toBe(0);
  });

  it("swaps toward the nearest foe", () => {
    const choice = bestSwipe([[5, -1, -1], [35, -1, -1]], 0);
    expect(choice).toEqual({ pi: 0, j: 0, gain: 10 });
    expect(bestSwipe([[-1, -1, -1], [-1, -1, -1]], 0)).toBeNull();
  });

  it("finds the nearest foe pawn", () => {
    expect(nearestOpponent([[10, -1, -1], [12, 30, -1]], 0, 0)).toBe(1);
    expect(nearestOpponent([[10, -1, -1], [-1, -1, -1]], 0, 0)).toBe(-1);
  });

  it("evaluates split modes deterministically", () => {
    const ai = { skill: 1, jitter: 0 };
    const mode = bestSplit([12, 24, 30], ai, () => 0);
    expect(["1+3", "3+1", "2+2"]).toContain(splitModeKey(mode));
    expect(bestSplit([12, 24, 30], ai, () => 0)).toEqual(mode);
  });
});

describe("sorry RNG", () => {
  it("is the deterministic legacy mulberry32", () => {
    const first = mulberry32(101);
    const second = mulberry32(101);
    const values = [first(), first(), first()];
    expect(values).toEqual([second(), second(), second()]);
    expect(values[0]).toBeCloseTo(0.1356478596571833, 12);
  });
});

describe("sorry campaign", () => {
  it("keeps 100 static levels plus endless generation", () => {
    expect(sorryCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(levelConfig(1).name).toBe("Opening Bell");
    expect(levelConfig(100).name).toBe("Endgame");
    expect(levelConfig(101).endless).toBe(true);
  });
});
