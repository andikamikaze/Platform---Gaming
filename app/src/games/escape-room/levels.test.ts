import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { solveLevel, validateLevelData, type EscapeRoomLevel } from "./logic";
import { escapeRoomCampaign } from "./levels";

function levelProblems(level: EscapeRoomLevel): LevelProblem[] {
  return validateLevelData(level).map((message) => ({
    severity: "error" as const,
    code: "escape-room/level",
    message,
  }));
}

const validator: LevelValidator<EscapeRoomLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => solveLevel(level.data) !== null,
  // A room has exactly one code; a solvable room is uniquely solved.
  countSolutions: (level, limit) => (limit > 0 && solveLevel(level.data) ? 1 : 0),
};

describe("escape-room campaign", () => {
  it(
    "validates 100 handcrafted rooms plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(escapeRoomCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps the 100 legacy rooms in order", () => {
    expect(escapeRoomCampaign.levels).toHaveLength(100);
    expect(escapeRoomCampaign.levels[0]?.id).toBe("escape-room-001");
    expect(escapeRoomCampaign.levels[0]?.data.name).toBe("Ruang Belajar 1");
    expect(escapeRoomCampaign.levels[0]?.data.containers).toEqual(["desk"]);
    expect(escapeRoomCampaign.levels[0]?.data.poster).toBe(false);
    expect(escapeRoomCampaign.levels[0]?.data.orderLoc).toBe("painting");
    expect(escapeRoomCampaign.levels[0]?.data.code).toBe("1234");
    expect(escapeRoomCampaign.levels[99]?.id).toBe("escape-room-100");
    expect(escapeRoomCampaign.levels[99]?.data.name).toBe("Ruang Jam 100");
    expect(escapeRoomCampaign.levels[99]?.data.containers).toEqual(["desk", "vent", "safe"]);
    expect(escapeRoomCampaign.levels[99]?.data.poster).toBe(true);
  });

  it("keeps every static room coherent and solvable", () => {
    for (const level of escapeRoomCampaign.levels) {
      expect(validateLevelData(level.data), level.id).toEqual([]);
      expect(solveLevel(level.data), level.id).not.toBeNull();
    }
  });

  it("generates deterministic, solvable rooms past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = escapeRoomCampaign.generate(index);
      const second = escapeRoomCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`escape-room-${index}`);
      expect(first.data.endless).toBe(true);
      expect(validateLevelData(first.data), first.id).toEqual([]);
      expect(solveLevel(first.data), first.id).not.toBeNull();
    }
  });
});
