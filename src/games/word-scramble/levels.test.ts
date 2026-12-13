import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isAnagram } from "./logic";
import {
  CAMPAIGN_LEVELS,
  MAX_WORD_LENGTH,
  levelConfig,
  wordScrambleCampaign,
  wordScrambleValidator,
} from "./levels";

describe("word-scramble campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(wordScrambleCampaign, wordScrambleValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level order and data", () => {
    expect(wordScrambleCampaign.levels).toHaveLength(100);
    expect(wordScrambleCampaign.levels[0]?.data).toMatchObject({
      word: "LAMP",
      clue: "A desk light source",
      grid: "LPMA",
      timeMs: 30_000,
      attempts: 6,
    });
    expect(wordScrambleCampaign.levels[99]?.data).toMatchObject({
      word: "LANTERN",
      clue: "A portable light holder",
      grid: "ELNNATR",
      timeMs: 18_000,
      attempts: 4,
    });
  });

  it("keeps every static grid an anagram of its answer", () => {
    for (const level of wordScrambleCampaign.levels) {
      expect(level.data.word.length, level.id).toBeGreaterThanOrEqual(3);
      expect(level.data.word.length, level.id).toBeLessThanOrEqual(MAX_WORD_LENGTH);
      expect(isAnagram(level.data.word, level.data.grid), level.id).toBe(true);
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 130, 145, 201]) {
      const first = wordScrambleCampaign.generate(index);
      const second = wordScrambleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`word-scramble-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.word.length, first.id).toBeGreaterThanOrEqual(6);
      expect(isAnagram(first.data.word, first.data.grid), first.id).toBe(true);
      expect(first.data.timeMs, first.id).toBeGreaterThanOrEqual(14_000);
      expect(first.data.attempts, first.id).toBeGreaterThanOrEqual(3);
    }
  });

  it("serves static data up to 100 and the generator afterwards", () => {
    expect(levelConfig(1).word).toBe("LAMP");
    expect(levelConfig(CAMPAIGN_LEVELS).word).toBe("LANTERN");
    expect(levelConfig(101)).toEqual(wordScrambleCampaign.generate(101).data);
    expect(levelConfig(150)).toEqual(wordScrambleCampaign.generate(150).data);
  });

  it("tightens the endless clock with the tier and keeps it above the floor", () => {
    const early = wordScrambleCampaign.generate(101).data;
    const late = wordScrambleCampaign.generate(200).data;
    expect(late.timeMs).toBeLessThanOrEqual(early.timeMs);
    // Legacy formula: max(14000, 20000 - min(4000, tier * 40)) bottoms out at 16s.
    expect(wordScrambleCampaign.generate(999).data.timeMs).toBe(16_000);
    expect(wordScrambleCampaign.generate(131).data.attempts).toBe(3);
  });
});
