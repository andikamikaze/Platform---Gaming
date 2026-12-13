import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CLUE_KINDS, isSolvable, makeLevel, type HauntedLevelDef } from "./logic";
import { CAMPAIGN_LEVELS, hauntedHouseCampaign } from "./levels";

function houseProblems(def: HauntedLevelDef): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code: `haunted-house/${code}`, message });
  };
  if (!Number.isFinite(def.seed) || def.seed <= 0) push("seed", "Level seed must be a positive number.");
  if (!(def.time > 0)) push("time", "Level time must be positive.");
  if (!(def.nerves >= 1)) push("nerves", "Level nerves must be at least 1.");
  const roomCounts = [def.rooms.attic, def.rooms.upper, def.rooms.ground, def.rooms.basement];
  if (roomCounts.some((count) => !Number.isInteger(count) || count < 2)) {
    push("rooms", "Every floor needs at least two rooms.");
  }
  if (def.requiredClues !== CLUE_KINDS.length) push("clues", "The house must hide one clue per digit.");
  if (!def.hasNote || !def.hasKey) push("items", "The torn note and the brass key are required to escape.");

  const house = makeLevel(def);
  if (!isSolvable(house)) push("solvable", "Generated house is not finishable.");
  if (!house.rooms.some((room) => room.type === "Foyer")) push("foyer", "House has no foyer.");
  for (const kind of CLUE_KINDS) {
    if (!house.items.some((item) => item.kind === `clue-${kind}`)) {
      push("clue-item", `House is missing the ${kind} clue.`);
    }
  }
  if (!house.items.some((item) => item.kind === "note")) push("note", "House is missing the torn note.");
  if (!house.items.some((item) => item.kind === "key")) push("key", "House is missing the brass key.");
  return problems;
}

const validator: LevelValidator<HauntedLevelDef> = {
  validate: (level) => houseProblems(level.data),
  isSolvable: (level) => isSolvable(makeLevel(level.data)),
};

describe("haunted-house campaign", () => {
  it(
    "validates 100 handcrafted houses plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(hauntedHouseCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps all 100 legacy level definitions in order", () => {
    expect(hauntedHouseCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(hauntedHouseCampaign.levels[0]?.id).toBe("haunted-house-001");
    expect(hauntedHouseCampaign.levels[0]?.data.name).toBe("Foyer Whispers");
    expect(hauntedHouseCampaign.levels[99]?.id).toBe("haunted-house-100");
    expect(hauntedHouseCampaign.levels[99]?.data.name).toBe("The Hundredth Door");
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = hauntedHouseCampaign.generate(index);
      const second = hauntedHouseCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`haunted-house-${index}`);
      expect(first.data.endless).toBe(true);
      expect(isSolvable(makeLevel(first.data)), first.id).toBe(true);
    }
  });
});
