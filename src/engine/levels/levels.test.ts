import { describe, expect, it } from "vitest";
import {
  type SlidingPuzzleData,
  slidingPuzzleCampaign,
  slidingPuzzleValidator,
} from "./__fixtures__/sliding-puzzle";
import { type PuzzleLevelData, createPuzzleValidator } from "./categories/puzzle";
import type { LevelCampaign } from "./types";
import { formatIssues, hasErrors, validateCampaign } from "./validate";

function simpleCampaign(data: PuzzleLevelData): LevelCampaign<PuzzleLevelData> {
  return {
    gameId: "simple",
    levels: Array.from({ length: 100 }, (_, position) => ({
      id: `simple-${position + 1}`,
      index: position + 1,
      data,
    })),
    generate: (index) => ({ id: `simple-${index}`, index, data }),
  };
}

function firstSlidingLevel(): SlidingPuzzleData {
  const level = slidingPuzzleCampaign.levels[0];
  if (!level) throw new Error("Sliding-puzzle fixture is missing level 1.");
  return level.data;
}

describe("validateCampaign", () => {
  it("accepts the reference sliding-puzzle campaign", async () => {
    const issues = await validateCampaign(slidingPuzzleCampaign, slidingPuzzleValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("rejects a campaign with the wrong number of static levels", async () => {
    const campaign: LevelCampaign<SlidingPuzzleData> = {
      ...slidingPuzzleCampaign,
      levels: slidingPuzzleCampaign.levels.slice(0, 99),
    };
    const issues = await validateCampaign(campaign, slidingPuzzleValidator);
    expect(issues.some((entry) => entry.code === "campaign/size")).toBe(true);
  });

  it("rejects an unsolvable sliding puzzle", async () => {
    const unsolvable: SlidingPuzzleData = {
      ...firstSlidingLevel(),
      board: { rows: 3, cols: 3, cells: ["2", "1", "3", "4", "5", "6", "7", "8", ""] },
    };
    const campaign: LevelCampaign<SlidingPuzzleData> = {
      gameId: "broken-sliding",
      levels: Array.from({ length: 100 }, (_, position) => ({
        id: `broken-${position + 1}`,
        index: position + 1,
        data: unsolvable,
      })),
      generate: (index) => ({ id: `broken-${index}`, index, data: unsolvable }),
    };

    const issues = await validateCampaign(campaign, slidingPuzzleValidator);
    expect(issues.some((entry) => entry.code === "level/unsolvable")).toBe(true);
  });

  it("reports non-deterministic generators", async () => {
    let calls = 0;
    const campaign: LevelCampaign<SlidingPuzzleData> = {
      gameId: "nondeterministic",
      levels: slidingPuzzleCampaign.levels,
      generate(index) {
        calls += 1;
        return { id: `nondeterministic-${index}-${calls}`, index, data: firstSlidingLevel() };
      },
    };

    const issues = await validateCampaign(campaign, slidingPuzzleValidator, { endlessSamples: 1 });
    expect(issues.some((entry) => entry.code === "generator/non-deterministic")).toBe(true);
  });

  it("rejects a board whose cell count does not match its dimensions", async () => {
    const issues = await validateCampaign(
      simpleCampaign({
        objective: { type: "clear" },
        board: { rows: 2, cols: 2, cells: ["a", "b", "c"] },
      }),
      createPuzzleValidator<PuzzleLevelData>(),
    );
    expect(issues.some((entry) => entry.code === "puzzle/board-cells")).toBe(true);
  });

  it("requires exactly one solution when the game can count them", async () => {
    const issues = await validateCampaign(
      simpleCampaign({ objective: { type: "clear" } }),
      createPuzzleValidator<PuzzleLevelData>({ countSolutions: () => 2 }),
    );
    expect(issues.some((entry) => entry.code === "level/not-unique")).toBe(true);
  });
});
