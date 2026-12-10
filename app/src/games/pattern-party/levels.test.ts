import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  CAMPAIGN_LEVELS,
  countPatternSolutions,
  expectedNext,
  isWellFormedPattern,
  tileKey,
} from "./logic";
import { patternPartyCampaign, type PatternPartyLevel } from "./levels";

const validator = createPuzzleValidator<PatternPartyLevel>({
  solve: (level) => isWellFormedPattern(level.data),
  countSolutions: (level) => countPatternSolutions(level.data),
});

describe("pattern-party campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(patternPartyCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in order", () => {
    expect(patternPartyCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    patternPartyCampaign.levels.forEach((level, position) => {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.id).toBe(`pattern-party-${String(position + 1).padStart(3, "0")}`);
      expect(isWellFormedPattern(level.data), level.id).toBe(true);
      expect(countPatternSolutions(level.data), level.id).toBe(1);
    });
  });

  it("keeps the legacy timers and answer tiles", () => {
    const first = patternPartyCampaign.levels[0]?.data;
    const timed = patternPartyCampaign.levels[35]?.data;
    const last = patternPartyCampaign.levels[99]?.data;
    expect(first?.timer).toBe(0);
    expect(first?.kind).toBe("ab");
    expect(timed?.timer).toBe(22);
    expect(timed?.limits?.timeSeconds).toBe(22);
    expect(last?.kind).toBe("abcd");
    expect(last?.timer).toBe(7);

    for (const level of patternPartyCampaign.levels) {
      const expected = expectedNext(level.data.kind, level.data.seq.slice(0, 4));
      const answer = level.data.options[level.data.answerIdx];
      expect(expected, level.id).not.toBeNull();
      expect(answer, level.id).toBeDefined();
      if (!expected || !answer) continue;
      expect(tileKey(answer), level.id).toBe(tileKey(expected));
      expect(level.data.limits?.timeSeconds, level.id).toBe(
        level.data.timer > 0 ? level.data.timer : undefined,
      );
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = patternPartyCampaign.generate(index);
      const second = patternPartyCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`pattern-party-${index}`);
      expect(isWellFormedPattern(first.data), first.id).toBe(true);
      expect(first.data.timer).toBeGreaterThanOrEqual(6);
    }
  });
});
