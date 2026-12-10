import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import type { HexaLevelData } from "./logic";
import {
  HEXA_LEVELS,
  generateEndlessLevel,
  hexaLevelValidator,
  hexaPolisCampaign,
  levelFor,
} from "./levels";

describe("hexa-polis campaign", () => {
  it("passes the shared campaign validator", async () => {
    const issues = await validateCampaign(hexaPolisCampaign, hexaLevelValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps all 100 legacy levels first, in their original order", () => {
    expect(HEXA_LEVELS).toHaveLength(100);
    expect(HEXA_LEVELS[0]?.name).toBe("First Claim");
    expect(HEXA_LEVELS[99]?.name).toBe("Hexa Throne");
    expect(HEXA_LEVELS.map((level) => level.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
  });

  it("generates endless levels deterministically from 101", () => {
    const first = hexaPolisCampaign.generate(101);
    const second = hexaPolisCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("hexa-polis-endless-101");
    expect(first.data.endless).toBe(true);
    expect(generateEndlessLevel(101)).toEqual(first.data);
  });

  it("matches the legacy endless generator output", () => {
    expect(generateEndlessLevel(101)).toEqual({
      id: 101,
      name: "Rift March 101",
      seed: 1158186610,
      playerFaction: "imperia",
      botFaction: "sylvari",
      startGold: 12,
      botStartGold: 71,
      botCap: 10,
      botAggro: 0.91,
      extraEnemy: 5,
      extraPlayer: 0,
      targetTurns: 18,
      neutralGuards: true,
      endless: true,
    });
    expect(generateEndlessLevel(500)).toEqual({
      id: 500,
      name: "Shadow Crown 500",
      seed: 837516021,
      playerFaction: "nomad",
      botFaction: "sylvari",
      startGold: 6,
      botStartGold: 120,
      botCap: 14,
      botAggro: 0.97,
      extraEnemy: 6,
      extraPlayer: 0,
      targetTurns: 13,
      neutralGuards: false,
      endless: true,
    });
  });

  it("keeps generated levels solvable deep into endless mode", () => {
    for (const index of [101, 150, 400, 999]) {
      const level = {
        id: `hexa-polis-endless-${index}`,
        index,
        data: generateEndlessLevel(index),
      };
      expect(hexaLevelValidator.isSolvable?.(level), `endless ${index}`).toBe(true);
    }
  });

  it("maps static and endless indexes through levelFor", () => {
    expect(levelFor(1)).toBe(HEXA_LEVELS[0]);
    expect(levelFor(100)).toBe(HEXA_LEVELS[99]);
    expect(levelFor(101)).toEqual(generateEndlessLevel(101));
  });

  it("flags a broken level", async () => {
    const broken = {
      id: 0,
      name: " ",
      seed: -1,
      playerFaction: "nope",
      botFaction: "nope",
      startGold: -5,
      botStartGold: 9999,
      botCap: 0,
      botAggro: 2,
      extraEnemy: -1,
      extraPlayer: 99,
      targetTurns: 0,
      neutralGuards: "yes",
    } as unknown as HexaLevelData;
    const problems = await hexaLevelValidator.validate({ id: "broken", index: 1, data: broken });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });
});
