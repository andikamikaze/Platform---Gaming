import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import {
  CAMPAIGN_LEVELS,
  WORD_BANK,
  getWordGuessLevel,
  wordGuessCampaign,
  wordGuessValidator,
} from "./levels";

describe("word-guess levels", () => {
  it("validates 100 handcrafted levels plus the endless generator", async () => {
    const issues = await validateCampaign(wordGuessCampaign, wordGuessValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every legacy level first and extends to exactly 100", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(wordGuessCampaign.levels).toHaveLength(100);
    expect(wordGuessCampaign.levels[0]?.data.word).toBe("MOON");
    expect(wordGuessCampaign.levels[99]?.data.word).toBe("RAINBOW");
  });

  it("generates deterministic endless levels from 101", () => {
    const first = getWordGuessLevel(101);
    const second = getWordGuessLevel(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.data.endless).toBe(true);
    expect(WORD_BANK.some((record) => record.word === first.data.word)).toBe(true);
  });

  it("serves static data up to level 100 and generated data after", () => {
    expect(getWordGuessLevel(50).data.endless).toBeUndefined();
    expect(getWordGuessLevel(101).data.endless).toBe(true);
    expect(getWordGuessLevel(250).index).toBe(250);
  });
});
