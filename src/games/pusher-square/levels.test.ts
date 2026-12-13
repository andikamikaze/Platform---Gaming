import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { countBlocks, isWon, parseMap, solveLevel } from "./logic";
import { type PusherLevel, pusherSquareCampaign } from "./levels";

function levelProblems(level: PusherLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (level.map.length === 0) {
    push("pusher/empty-map", "Level map is empty.");
    return problems;
  }
  if (!Number.isInteger(level.par) || level.par < 1) {
    push("pusher/par", `Invalid par ${level.par}.`);
  }

  let state;
  try {
    state = parseMap(level.map);
  } catch (error) {
    push("pusher/parse", error instanceof Error ? error.message : String(error));
    return problems;
  }

  const blocks = countBlocks(state);
  if (blocks === 0) push("pusher/no-blocks", "Level has no blocks.");
  if (blocks !== state.targets) {
    push("pusher/counts", `Level has ${blocks} blocks but ${state.targets} targets.`);
  }
  if (isWon(state)) push("pusher/already-solved", "Level starts already solved.");

  return problems;
}

const validator: LevelValidator<PusherLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => {
    try {
      return solveLevel(parseMap(level.data.map), 500_000).solved;
    } catch {
      return false;
    }
  },
};

describe("pusher-square campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(pusherSquareCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps all 100 legacy Sokoban levels in order", () => {
    expect(pusherSquareCampaign.levels).toHaveLength(100);
    expect(pusherSquareCampaign.levels[0]?.id).toBe("pusher-square-001");
    expect(pusherSquareCampaign.levels[0]?.data.name).toBe("First Push");
    expect(pusherSquareCampaign.levels[19]?.data.name).toBe("Final Depot");
    expect(pusherSquareCampaign.levels[99]?.id).toBe("pusher-square-100");
    expect(pusherSquareCampaign.levels[99]?.data.name).toBe("Grandmaster");
    for (const level of pusherSquareCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("solve");
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 105, 150]) {
      const first = pusherSquareCampaign.generate(index);
      const second = pusherSquareCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`pusher-square-${index}`);
      const state = parseMap(first.data.map);
      expect(countBlocks(state)).toBe(state.targets);
      expect(isWon(state)).toBe(false);
      expect(solveLevel(state, 500_000).solved, first.id).toBe(true);
    }
  });
});
