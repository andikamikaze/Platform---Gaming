import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  gapCapacity,
  isLevelSolvable,
  levelProblems,
  preplacedAngles,
  type KnifeThrowLevelData,
} from "./logic";
import {
  CAMPAIGN_LEVELS,
  FAIRNESS_FIXES,
  LEGACY_LEVEL_DATA,
  knifeThrowCampaign,
} from "./levels";

function problemsFor(level: KnifeThrowLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "knife-throw/level",
    message,
  }));
}

const validator: LevelValidator<KnifeThrowLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.index, level.data),
  // No countSolutions: a timing game has infinitely many valid throw times.
};

describe("knife-throw campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(knifeThrowCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy campaign table order and fields", () => {
    expect(knifeThrowCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(LEGACY_LEVEL_DATA).toHaveLength(CAMPAIGN_LEVELS);
    const first = knifeThrowCampaign.levels[0];
    expect(first?.id).toBe("knife-throw-001");
    expect(first?.data.need).toBe(3);
    expect(first?.data.pre).toBe(0);
    expect(first?.data.speed).toBe(52);
    expect(first?.data.dir).toBe(1);
    const last = knifeThrowCampaign.levels[99];
    expect(last?.id).toBe("knife-throw-100");
    expect(last?.data.need).toBe(15);
    expect(last?.data.speed).toBe(276);
    expect(last?.data.dir).toBe(-1);
    expect(last?.data.pre).toBe(FAIRNESS_FIXES[100]?.pre);
  });

  it("keeps every legacy target, speed and direction, with only fairness repairs to obstacles", () => {
    for (const [position, legacy] of LEGACY_LEVEL_DATA.entries()) {
      const index = position + 1;
      const level = knifeThrowCampaign.levels[position];
      expect(level?.index, `level ${index} index`).toBe(index);
      expect(level?.data.need, `level ${index} need`).toBe(legacy.need);
      expect(level?.data.target, `level ${index} target`).toBe(legacy.need);
      expect(level?.data.speed, `level ${index} speed`).toBe(legacy.speed);
      expect(level?.data.dir, `level ${index} dir`).toBe(legacy.dir);
      const fix = FAIRNESS_FIXES[index];
      expect(level?.data.pre, `level ${index} pre`).toBe(fix?.pre ?? legacy.pre);
      expect(Boolean(level?.data.adjusted), `level ${index} adjusted`).toBe(Boolean(fix));
    }
  });

  it("only repairs levels that were mathematically unwinnable, and repairs them minimally", () => {
    for (const [position, legacy] of LEGACY_LEVEL_DATA.entries()) {
      const index = position + 1;
      const legacyData: KnifeThrowLevelData = {
        need: legacy.need,
        pre: legacy.pre,
        speed: legacy.speed,
        dir: legacy.dir,
        target: legacy.need,
      };
      const fix = FAIRNESS_FIXES[index];
      if (!fix) {
        expect(isLevelSolvable(index, legacyData), `level ${index} needs no fix`).toBe(true);
        continue;
      }
      expect(isLevelSolvable(index, legacyData), `level ${index} was unwinnable`).toBe(false);
      const fixed: KnifeThrowLevelData = { ...legacyData, pre: fix.pre };
      expect(isLevelSolvable(index, fixed), `level ${index} fixed`).toBe(true);
      const oneMore: KnifeThrowLevelData = { ...legacyData, pre: fix.pre + 1 };
      expect(isLevelSolvable(index, oneMore), `level ${index} fix is minimal`).toBe(false);
    }
  });

  it("makes every static level solvable and every generated sample too", () => {
    for (const level of knifeThrowCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.index, level.data), level.id).toBe(true);
    }
    for (const index of [101, 102, 110, 150, 500, 999]) {
      const generated = knifeThrowCampaign.generate(index);
      expect(levelProblems(generated.data), generated.id).toEqual([]);
      expect(isLevelSolvable(generated.index, generated.data), generated.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500, 999]) {
      const first = knifeThrowCampaign.generate(index);
      const second = knifeThrowCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`knife-throw-${index}`);
      expect(first.data.endless).toBe(true);
    }
  });

  it("raises the difficulty band every ten levels", () => {
    expect(knifeThrowCampaign.levels[0]?.difficulty).toBe(1);
    expect(knifeThrowCampaign.levels[49]?.difficulty).toBe(5);
    expect(knifeThrowCampaign.levels[99]?.difficulty).toBe(10);
  });

  it("counts room for more blades exactly", () => {
    expect(gapCapacity([])).toBe(21);
    expect(gapCapacity(preplacedAngles(1, { need: 1, pre: 0, speed: 1, dir: 1, target: 1 }))).toBe(21);
    const evenly = (count: number): number[] =>
      Array.from({ length: count }, (_, position) => (position * 360) / count);
    expect(gapCapacity(evenly(6))).toBe(12);
    expect(gapCapacity(evenly(7))).toBe(14);
    expect(gapCapacity(evenly(8))).toBe(8);
    expect(gapCapacity(evenly(9))).toBe(9);
  });
});
