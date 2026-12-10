import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import { isDictionaryWord } from "./logic";
import { CAMPAIGN_LEVELS, getWordleLevel, wordleCampaign, wordleValidator } from "./levels";

describe("wordle levels", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(wordleCampaign, wordleValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every legacy level first and extends to exactly 100", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(wordleCampaign.levels).toHaveLength(100);
    expect(wordleCampaign.levels[0]?.data.answer).toBe("APPLE");
    expect(wordleCampaign.levels[99]?.data.answer).toBe("ROCKY");
    expect(wordleCampaign.levels[99]?.data.tries).toBe(5);
  });

  it("generates deterministic endless levels from 101", () => {
    const first = getWordleLevel(101);
    const second = getWordleLevel(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("wordle-101");
    expect(first.data.endless).toBe(true);
    expect(isDictionaryWord(first.data.answer)).toBe(true);
  });

  it("serves static data up to level 100 and generated data after", () => {
    expect(getWordleLevel(50).data.endless).toBeUndefined();
    expect(getWordleLevel(101).data.endless).toBe(true);
    expect(getWordleLevel(250).index).toBe(250);
    expect(getWordleLevel(250).data.tries).toBe(5);
  });

  it("avoids repeating the campaign tail in the first endless levels", () => {
    const tail = new Set(wordleCampaign.levels.slice(-12).map((level) => level.data.answer));
    for (const index of [101, 102, 103]) {
      expect(tail.has(getWordleLevel(index).data.answer), `level ${index}`).toBe(false);
    }
  });
});
