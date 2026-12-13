import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CATEGORIES, WORD_BANK, simulateReferenceMatch } from "./logic";
import {
  CAMPAIGN_LEVELS,
  generateEndlessLevel,
  imposterCampaign,
  type ImposterLevel,
} from "./levels";

const MODS = new Set(["humanImposter", "noDiscussion", "sharpBots", "sloppyBots"]);

const validator: LevelValidator<ImposterLevel> = {
  validate(level) {
    const problems: LevelProblem[] = [];
    const data = level.data;
    const fail = (message: string): void => {
      problems.push({ severity: "error", code: "imposter/invalid-level", message });
    };
    if (!Number.isInteger(data.id) || data.id < 1) fail(`invalid level id ${data.id}`);
    if (!data.name.trim()) fail("level name is empty");
    if (!Number.isInteger(data.botCount) || data.botCount < 3 || data.botCount > 9) {
      fail(`botCount out of range: ${data.botCount}`);
    }
    if (!Number.isInteger(data.botSkill) || data.botSkill < 1 || data.botSkill > 10) {
      fail(`botSkill out of range: ${data.botSkill}`);
    }
    if (!Number.isInteger(data.imposterCount) || data.imposterCount < 1 || data.imposterCount > 2) {
      fail(`imposterCount out of range: ${data.imposterCount}`);
    }
    if (!data.categoryPool.length) fail("category pool is empty");
    for (const category of data.categoryPool) {
      if (!(category in WORD_BANK)) fail(`unknown category ${category}`);
    }
    if (!Number.isInteger(data.clueRounds) || data.clueRounds < 1) {
      fail(`clueRounds out of range: ${data.clueRounds}`);
    }
    if (!Number.isInteger(data.discussionSec) || data.discussionSec < 1) {
      fail(`discussionSec out of range: ${data.discussionSec}`);
    }
    for (const mod of data.mods) {
      if (!MODS.has(mod)) fail(`unknown mod ${mod}`);
    }
    return problems;
  },
  isSolvable(level) {
    const result = simulateReferenceMatch(level.data);
    return (
      (result.outcome === "crew" || result.outcome === "imposters") &&
      result.rounds >= 1 &&
      result.rounds <= 8
    );
  },
};

describe("imposter campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(imposterCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level ids in order", () => {
    expect(imposterCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    imposterCampaign.levels.forEach((level, index) => {
      expect(level.data.id, level.id).toBe(index + 1);
      expect(level.data.name.length, level.id).toBeGreaterThan(0);
    });
  });

  it("generates deterministic endless tables beyond level 100", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.botCount).toBeGreaterThanOrEqual(4);
    expect(first.botCount).toBeLessThanOrEqual(9);
    expect(first.categoryPool).toHaveLength(3);
    expect(first.discussionSec).toBeGreaterThanOrEqual(8);
    expect(imposterCampaign.generate(101).data).toEqual(first);
  });

  it("ships the complete legacy word bank", () => {
    expect(CATEGORIES).toHaveLength(11);
    for (const category of CATEGORIES) {
      const entries = WORD_BANK[category] ?? [];
      expect(entries, category).toHaveLength(30);
      for (const entry of entries) {
        expect(entry.w.length, category).toBeGreaterThan(0);
        expect(entry.c.length, entry.w).toBeGreaterThanOrEqual(2);
        expect(entry.d, entry.w).toBeGreaterThanOrEqual(1);
        expect(entry.d, entry.w).toBeLessThanOrEqual(3);
      }
    }
  });

  it("resolves every handcrafted level with the reference simulation", () => {
    for (const level of imposterCampaign.levels) {
      const result = simulateReferenceMatch(level.data);
      expect(["crew", "imposters"], level.id).toContain(result.outcome);
      expect(result.rounds, level.id).toBeLessThanOrEqual(8);
    }
  });
});
