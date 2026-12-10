import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { HOME_POS, type LudoLevelData, playOut } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, ludoCampaign } from "./levels";

function levelProblems(level: LudoLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("ludo/name", "Level name is empty.");
  for (const seat of ["red", "blue"] as const) {
    const pawns = level.setup[seat];
    if (pawns.length !== 4) push("ludo/setup", `${seat} needs 4 pawns, got ${pawns.length}.`);
    for (const position of pawns) {
      if (!Number.isInteger(position) || position < -1 || position > HOME_POS) {
        push("ludo/pawn", `${seat} pawn position out of range: ${String(position)}.`);
      }
    }
  }
  const objective = level.objective;
  if (objective.type !== "win") {
    if (!Number.isInteger(objective.count) || objective.count < 1 || objective.count > 4) {
      push("ludo/objective", `Objective count must be 1-4, got ${String(objective.count)}.`);
    }
    if (objective.type === "home") {
      const home = level.setup.red.filter((position) => position === HOME_POS).length;
      if (home >= objective.count) {
        push("ludo/objective-met", "Red already starts with the home objective met.");
      }
    }
  }
  for (const [key, value] of Object.entries(level.ai)) {
    if (!Number.isFinite(value)) push("ludo/ai", `AI weight ${key} is not finite.`);
  }
  if (level.ai.jitter < 0) push("ludo/ai-jitter", "AI jitter must be >= 0.");
  return problems;
}

const validator: LevelValidator<LudoLevelData> = {
  validate: (level) => levelProblems(level.data),
  // A seeded greedy playout proves the scenario starts, progresses and
  // reaches a winner inside the roll budget.
  isSolvable: (level) => {
    const playout = playOut(level.data, 0x1d0d, 1500);
    return playout.winner !== null && playout.rolls > 0;
  },
};

describe("ludo campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(ludoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(ludoCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(ludoCampaign.levels[0]?.id).toBe("ludo-001");
    expect(ludoCampaign.levels[0]?.data.name).toBe("First Roll");
    expect(ludoCampaign.levels[0]?.data.objective).toEqual({ type: "win" });
    expect(ludoCampaign.levels[72]?.data.setup).toEqual({ red: [56, 48, -1, -1], blue: [50, 44, -1, -1] });
    expect(ludoCampaign.levels[72]?.data.objective).toEqual({ type: "home", count: 3 });
    expect(ludoCampaign.levels[99]?.id).toBe("ludo-100");
    expect(ludoCampaign.levels[99]?.data.name).toBe("Final Crown");
    expect(ludoCampaign.levels[99]?.data.ai).toEqual({
      jitter: 0,
      captureW: 165,
      finishW: 122,
      enterW: 38,
      releaseW: 65,
      safeW: 18,
      threatW: 15,
    });
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = ludoCampaign.generate(index);
      const second = ludoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`ludo-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.setup.red).toHaveLength(4);
      expect(first.data.setup.blue).toHaveLength(4);
      expect(levelConfig(index)).toEqual(first.data);
    }
  });

  it("matches the legacy endless generator", () => {
    // Expected values produced by generateEndlessLevel() in Gaming/ludo.js.
    expect(ludoCampaign.generate(101).data).toEqual({
      name: "Endless Siege Crimson 101",
      setup: { red: [0, 30, -1, -1], blue: [28, 13, -1, -1] },
      ai: {
        jitter: 2,
        captureW: 143,
        finishW: 114,
        enterW: 34,
        releaseW: 58,
        safeW: 16,
        threatW: 12,
      },
      objective: { type: "win" },
      tip: "Endless scenario 101 \u2014 seeded match vs AI.",
      endless: true,
    });
    expect(ludoCampaign.generate(105).data.objective).toEqual({ type: "capture", count: 1 });
    expect(ludoCampaign.generate(150).data.name).toBe("Endless Chase Storm 150");
    expect(ludoCampaign.generate(500).data.ai).toEqual({
      jitter: 0,
      captureW: 180,
      finishW: 140,
      enterW: 50,
      releaseW: 80,
      safeW: 24,
      threatW: 20,
    });
  });
});
