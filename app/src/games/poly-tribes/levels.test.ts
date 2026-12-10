import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import type { PolyLevelData } from "./logic";
import {
  LEVEL_ROWS,
  POLY_LEVELS,
  generateEndlessLevel,
  levelFor,
  polyLevelValidator,
  polyTribesCampaign,
} from "./levels";

describe("poly-tribes campaign", () => {
  it("passes the shared campaign validator", async () => {
    const issues = await validateCampaign(polyTribesCampaign, polyLevelValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps all 100 legacy levels first, in their original order", () => {
    expect(LEVEL_ROWS).toHaveLength(100);
    expect(POLY_LEVELS).toHaveLength(100);
    expect(POLY_LEVELS[0]?.name).toBe("Pantai Pertama");
    expect(POLY_LEVELS[99]?.name).toBe("Penakluk Polytopia");
    expect(POLY_LEVELS.map((level) => level.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
    expect(POLY_LEVELS[0]?.seed).toBe("PT001-PANTAIPERT");
    expect(POLY_LEVELS[49]?.seed).toBe("PT050-GERBANGBES");
    expect(POLY_LEVELS[50]?.seed).toBe("PT051-KERAJAANUT");
    expect(POLY_LEVELS[99]?.seed).toBe("PT100-PENAKLUKPO");
  });

  it("generates endless levels deterministically from 101", () => {
    const first = polyTribesCampaign.generate(101);
    const second = polyTribesCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("poly-tribes-endless-101");
    expect(first.data.endless).toBe(true);
    expect(generateEndlessLevel(101)).toEqual(first.data);
  });

  it("matches the legacy endless generator output", () => {
    expect(generateEndlessLevel(101)).toEqual({
      id: 101,
      name: "Endless #1",
      size: "l",
      seed: "PTEND-101-TXNFF9",
      playerTribe: "xinxi",
      aiTribe: "bardur",
      first: 0,
      objective: { type: "capture_cities", count: 4 },
      turnLimit: 0,
      bonusStars: 2,
      ai: { aggr: 2, train: 2, techRush: false },
      endless: true,
    });
    expect(generateEndlessLevel(500)).toEqual({
      id: 500,
      name: "Endless #400",
      size: "l",
      seed: "PTEND-500-17GCDW",
      playerTribe: "bardur",
      aiTribe: "xinxi",
      first: 0,
      objective: { type: "capture_capital" },
      turnLimit: 14,
      bonusStars: 0,
      ai: { aggr: 2, train: 2, techRush: true },
      endless: true,
    });
  });

  it("keeps generated levels solvable deep into endless mode", () => {
    for (const index of [101, 150, 400, 999]) {
      const level = {
        id: `poly-tribes-endless-${index}`,
        index,
        data: generateEndlessLevel(index),
      };
      expect(polyLevelValidator.isSolvable?.(level), `endless ${index}`).toBe(true);
    }
  });

  it("maps static and endless indexes through levelFor", () => {
    expect(levelFor(1)).toBe(POLY_LEVELS[0]);
    expect(levelFor(100)).toBe(POLY_LEVELS[99]);
    expect(levelFor(101)).toEqual(generateEndlessLevel(101));
  });

  it("flags a broken level", async () => {
    const broken = {
      id: 0,
      name: " ",
      size: "huge",
      seed: "",
      playerTribe: "nope",
      aiTribe: "nope",
      first: 7,
      objective: { type: "capture_cities", count: 99 },
      turnLimit: -1,
      bonusStars: -5,
      ai: { aggr: 9, train: -1, techRush: "yes" },
    } as unknown as PolyLevelData;
    const problems = await polyLevelValidator.validate({ id: "broken", index: 1, data: broken });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });

  it("rejects a level whose objective cannot be met", () => {
    const impossible: PolyLevelData = {
      ...(POLY_LEVELS[0] as PolyLevelData),
      objective: { type: "capture_cities", count: 10 },
    };
    expect(polyLevelValidator.isSolvable?.({ id: "x", index: 1, data: impossible })).toBe(false);
  });
});
