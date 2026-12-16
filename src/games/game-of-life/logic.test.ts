import { describe, expect, it } from "vitest";
import {
  CAREER_LANE_ID,
  COLLEGE_ID,
  GRADUATE_STOP_ID,
  MAIN_START_ID,
  RETIRE_ID,
  START_ID,
  buildBoard,
  compareFinalScores,
  drawCareerOptions,
  finalScore,
  mulberry32,
  spaceById,
} from "./logic";

describe("game-of-life board", () => {
  it("forks at Start into career and college lanes that merge on the main path", () => {
    const board = buildBoard();
    expect(spaceById(board, START_ID).next).toEqual([CAREER_LANE_ID, COLLEGE_ID]);
    expect(spaceById(board, CAREER_LANE_ID).next).toEqual([MAIN_START_ID]);
    expect(spaceById(board, GRADUATE_STOP_ID).next).toEqual([MAIN_START_ID]);
    expect(spaceById(board, RETIRE_ID).type).toBe("retire");
  });

  it("places every stop sign exactly once on the main path", () => {
    const board = buildBoard();
    const stops = board.filter((s) => s.type.startsWith("stop") || s.type === "midlifeStop" || s.type === "retireEarlyStop");
    expect(stops.map((s) => s.type).sort()).toEqual(
      ["midlifeStop", "retireEarlyStop", "stopFamily", "stopMarried"].sort(),
    );
    expect(board.some((s) => s.type === "payday")).toBe(true);
    expect(board.some((s) => s.type === "baby")).toBe(true);
  });

  it("draws career pools by education with a seeded shuffle", () => {
    const low = drawCareerOptions(mulberry32(5), false);
    const high = drawCareerOptions(mulberry32(5), true);
    expect(low).toHaveLength(2);
    expect(low.every((c) => !c.collegeRequired)).toBe(true);
    expect(high.every((c) => c.collegeRequired)).toBe(true);
    expect(drawCareerOptions(mulberry32(5), false)).toEqual(low);
  });
});

describe("game-of-life scoring", () => {
  it("combines cash, loan interest, houses, family and order bonus", () => {
    const score = finalScore({
      cash: 500_000,
      loans: 100_000,
      housesResale: 300_000,
      family: 3,
      pets: 2,
      retireOrder: 0,
    });
    // 500K - 120K (20% interest) + 300K + 30K + 20K + 100K
    expect(score.total).toBe(830_000);
  });

  it("breaks ties by family, then earliest retirement", () => {
    // Equal totals ($150K) reached three different ways on purpose:
    const a = finalScore({ cash: 100_000, loans: 0, housesResale: 0, family: 1, pets: 0, retireOrder: 2 });
    const earlier = finalScore({ cash: 50_000, loans: 0, housesResale: 0, family: 1, pets: 0, retireOrder: 0 });
    const moreFamily = finalScore({ cash: 80_000, loans: 0, housesResale: 0, family: 3, pets: 0, retireOrder: 2 });
    expect(a.total).toBe(160_000);
    expect(earlier.total).toBe(a.total);
    expect(moreFamily.total).toBe(a.total);
    // Same total and family: earlier retirement ranks first.
    expect(compareFinalScores(earlier, a)).toBeLessThan(0);
    // Same total but more family: more family ranks first.
    expect(compareFinalScores(moreFamily, a)).toBeLessThan(0);
  });
});
