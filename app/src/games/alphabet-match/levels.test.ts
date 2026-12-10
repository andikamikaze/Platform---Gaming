import { describe, expect, it } from "vitest";
import type { LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  CAMPAIGN_LEVELS,
  type AlphabetMatchLevel,
  isSolvable,
  isValidLevel,
  levelProblems,
  solutionCount,
} from "./logic";
import { alphabetMatchCampaign } from "./levels";

const validator: LevelValidator<AlphabetMatchLevel> = {
  validate: (level) =>
    levelProblems(level.data).map((message) => ({
      severity: "error" as const,
      code: "alphabet-match/level",
      message,
    })),
  isSolvable: (level) => isSolvable(level.data),
  // Each letter owns exactly one picture word, so a valid level has one pairing.
  countSolutions: (level) => solutionCount(level.data),
};

describe("alphabet-match campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(alphabetMatchCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every legacy level first", () => {
    expect(alphabetMatchCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(alphabetMatchCampaign.levels[0]?.data).toEqual({ letters: "AB" });
    expect(alphabetMatchCampaign.levels[12]?.data).toEqual({ letters: "YZ" });
    expect(alphabetMatchCampaign.levels[35]?.data).toEqual({ letters: "UVWX" });
    expect(alphabetMatchCampaign.levels[99]?.data).toEqual({ letters: "ADGJMQTW" });
  });

  it("extends past 100 with deterministic generated levels", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = alphabetMatchCampaign.generate(index);
      const second = alphabetMatchCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`alphabet-match-${String(index).padStart(3, "0")}`);
      expect(isValidLevel(first.data), first.id).toBe(true);
      expect(solutionCount(first.data), first.id).toBe(1);
    }
  });
});
