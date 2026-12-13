import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import { newGame, stepGame } from "./logic";
import type { CityLevelData } from "./logic";
import {
  CITY_LEVELS,
  cityLevelValidator,
  cityTakeOverCampaign,
  generateEndlessLevel,
  levelDataFor,
} from "./levels";

describe("city-take-over campaign", () => {
  it("passes the shared campaign validator", async () => {
    const issues = await validateCampaign(cityTakeOverCampaign, cityLevelValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels first, in their original order", () => {
    expect(CITY_LEVELS).toHaveLength(100);
    expect(CITY_LEVELS[0]?.name).toBe("Boot Camp");
    expect(CITY_LEVELS[99]?.name).toBe("Legend V");
    expect(CITY_LEVELS.map((level) => level.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
  });

  it("generates endless levels deterministically from 101", () => {
    const first = cityTakeOverCampaign.generate(101);
    const second = cityTakeOverCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("city-take-over-endless-101");
    expect(generateEndlessLevel(101)).toEqual(first.data);
  });

  it("keeps generated levels solvable deep into endless mode", () => {
    for (const index of [101, 150, 400, 999]) {
      const level = { id: `city-take-over-endless-${index}`, index, data: generateEndlessLevel(index) };
      expect(cityLevelValidator.isSolvable?.(level)).toBe(true);
    }
  });

  it("simulates every campaign level without invalid state", () => {
    const indexes = [
      ...Array.from({ length: 100 }, (_, position) => position + 1),
      101,
      102,
      500,
    ];
    for (const index of indexes) {
      const state = newGame(1000 + index, levelDataFor(index));
      for (let step = 0; step < 200; step += 1) stepGame(state, 0.05, true);
      for (const node of state.b) {
        expect(Number.isFinite(node.x), `level ${index} x`).toBe(true);
        expect(Number.isFinite(node.y), `level ${index} y`).toBe(true);
        expect(Number.isFinite(node.u), `level ${index} troops`).toBe(true);
        expect(node.u, `level ${index} troops >= 0`).toBeGreaterThanOrEqual(0);
        expect(node.owner).toBeGreaterThanOrEqual(-1);
        expect(node.owner).toBeLessThanOrEqual(1);
      }
      for (const troop of state.troops) {
        expect(Number.isFinite(troop.x), `level ${index} troop x`).toBe(true);
        expect(Number.isFinite(troop.y), `level ${index} troop y`).toBe(true);
        expect(Number.isFinite(troop.n), `level ${index} troop size`).toBe(true);
      }
    }
  });

  it("flags a broken blueprint", async () => {
    const broken = {
      id: 1,
      name: "",
      hq: [0, 0, 9, 999],
      center: [7, 5, -3],
      pairs: [[-10, 9999, 12, 4, -1]],
      ai: { d: 0, j: -1, a: 2, ub: -1, sm: 7 },
      objective: { type: "conquer_all" },
    } as unknown as CityLevelData;
    const problems = await cityLevelValidator.validate({ id: "broken", index: 1, data: broken });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });
});
