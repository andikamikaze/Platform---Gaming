import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, minGuesses } from "./logic";
import { type NumberHuntLevel, numberHuntCampaign } from "./levels";

function levelProblems(level: NumberHuntLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const { min, max, attempts, secret } = level;

  if (!Number.isInteger(min) || min < 1 || min > 998) push("number-hunt/min", `Invalid min ${min}.`);
  if (!Number.isInteger(max) || max <= min || max > 999) push("number-hunt/max", `Invalid max ${max}.`);
  if (!Number.isInteger(secret) || secret < min || secret > max) {
    push("number-hunt/secret", `Secret ${secret} is outside ${min}-${max}.`);
  }
  if (!Number.isInteger(attempts) || attempts < 1) {
    push("number-hunt/attempts", `Invalid attempts ${attempts}.`);
  } else if (attempts < minGuesses(max - min + 1)) {
    push("number-hunt/unfair", `${attempts} tries cannot guarantee ${min}-${max}.`);
  }
  if (level.objective.type !== "target-score" || level.objective.target !== secret) {
    push("number-hunt/objective", "Objective must be target-score with the secret as target.");
  }
  if (level.limits?.moves !== attempts) {
    push("number-hunt/limits", "Move limit must equal the attempt budget.");
  }

  return problems;
}

const validator: LevelValidator<NumberHuntLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  // A binary search always wins inside ceil(log2(n + 1)) guesses.
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("number-hunt campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(numberHuntCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels intact", () => {
    expect(numberHuntCampaign.levels).toHaveLength(100);
    expect(numberHuntCampaign.levels[0]?.id).toBe("number-hunt-001");
    expect(numberHuntCampaign.levels[0]?.data).toMatchObject({
      min: 1,
      max: 15,
      attempts: 6,
      secret: 9,
    });
    expect(numberHuntCampaign.levels[40]?.data).toMatchObject({
      min: 1,
      max: 100,
      attempts: 7,
      secret: 64,
    });
    expect(numberHuntCampaign.levels[99]?.id).toBe("number-hunt-100");
    expect(numberHuntCampaign.levels[99]?.data).toMatchObject({
      min: 1,
      max: 200,
      attempts: 8,
      secret: 164,
    });
    for (const level of numberHuntCampaign.levels) {
      const objective = level.data.objective;
      expect(objective.type, level.id).toBe("target-score");
      if (objective.type === "target-score") {
        expect(objective.target, level.id).toBe(level.data.secret);
      }
    }
  });

  it("keeps every static level solvable", () => {
    for (const level of numberHuntCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 150, 500]) {
      const first = numberHuntCampaign.generate(index);
      const second = numberHuntCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`number-hunt-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.secret).toBeGreaterThanOrEqual(first.data.min);
      expect(first.data.secret).toBeLessThanOrEqual(first.data.max);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
