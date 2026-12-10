import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { JANJI, MAX_PREDEFINED_LEVEL, beamSolve, type LegacyLevelSpec } from "./logic";
import { levelConfig, pemimpinCampaign } from "./levels";
import { LEGACY_LEVELS } from "./levels-data";

function levelProblems(data: LegacyLevelSpec, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const problem = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (data.id !== index) problem("pemimpin/id", `Level ${index} carries id ${data.id}.`);
  if (!Number.isInteger(data.tier) || data.tier < 0 || data.tier > 6) {
    problem("pemimpin/tier", `Invalid tier ${data.tier}.`);
  }
  if (!Number.isInteger(data.reg) || data.reg < 0 || data.reg > 2) {
    problem("pemimpin/region", `Invalid region ${data.reg}.`);
  }
  if (!data.name || !data.objective) problem("pemimpin/text", "Level needs a name and objective.");
  if (data.start.length !== 5 || !data.start.every((v) => Number.isInteger(v) && v >= 30 && v <= 90)) {
    problem("pemimpin/start", `Invalid starting stats [${data.start.join(", ")}].`);
  }
  if (data.drift.length !== 5 || !data.drift.every((v) => Number.isInteger(v) && v >= 1 && v <= 10)) {
    problem("pemimpin/drift", `Invalid drift [${data.drift.join(", ")}].`);
  }
  if (data.missions.length < 1 || data.missions.length > 3) {
    problem("pemimpin/missions", `Expected 1-3 missions, got ${data.missions.length}.`);
  }
  for (const mission of data.missions) {
    if (!Number.isInteger(mission.i) || mission.i < 0 || mission.i > 4) {
      problem("pemimpin/mission-index", `Invalid mission stat ${mission.i}.`);
    }
    if (!Number.isInteger(mission.v) || mission.v < 30 || mission.v > 90) {
      problem("pemimpin/mission-target", `Invalid mission target ${mission.v}.`);
    }
  }
  if (!Number.isInteger(data.term) || data.term < 18 || data.term > 40) {
    problem("pemimpin/term", `Invalid term ${data.term}.`);
  }
  if (!Number.isInteger(data.gov) || data.gov < 10 || data.gov > data.term - 2) {
    problem("pemimpin/gov", `Invalid evaluation turn ${data.gov} for term ${data.term}.`);
  }
  if (!Number.isInteger(data.instrEvery) || data.instrEvery < 4) {
    problem("pemimpin/instruction", `Invalid instruction cadence ${data.instrEvery}.`);
  }

  // Building is deterministic; a level is valid only when its deck is playable.
  const built = levelConfig(index);
  if (built.deck.length !== built.gov) {
    problem("pemimpin/deck", `Deck has ${built.deck.length} events, expected ${built.gov}.`);
  }
  for (const [position, event] of built.deck.entries()) {
    if (event.o.length !== 3) problem("pemimpin/options", `Turn ${position + 1} has ${event.o.length} options.`);
    for (const option of event.o) {
      if (option.e.length !== 5) problem("pemimpin/effects", `Option "${option.l}" has ${option.e.length} effects.`);
      if (option.e.some((v) => !Number.isInteger(v))) problem("pemimpin/effects", `Option "${option.l}" has a non-integer effect.`);
    }
  }
  if (built.jn.length !== JANJI.length) {
    problem("pemimpin/promises", `Expected ${JANJI.length} promise targets, got ${built.jn.length}.`);
  }
  if (built.paths < 1) problem("pemimpin/paths", `Beam search found no surviving path (${built.paths}).`);
  if (!built.missions.every((m) => m.i >= 0 && m.i <= 4)) {
    problem("pemimpin/mission-index", "Built mission references an unknown stat.");
  }
  return problems;
}

const validator: LevelValidator<LegacyLevelSpec> = {
  validate: (level) => levelProblems(level.data, level.index),
  // A level is solvable when at least one choice sequence survives every turn
  // of the deck with the level drift. The beam is the legacy solver.
  isSolvable: (level) => {
    const built = levelConfig(level.index);
    return beamSolve(built.deck, built.d, built.start).length > 0;
  },
};

describe("pemimpin-nusantara campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(pemimpinCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps the legacy level order and content", () => {
    expect(pemimpinCampaign.levels).toHaveLength(100);
    expect(LEGACY_LEVELS).toHaveLength(MAX_PREDEFINED_LEVEL);
    expect(pemimpinCampaign.levels[0]?.data.start).toEqual([46, 53, 50, 52, 71]);
    expect(pemimpinCampaign.levels[0]?.data.name).toBe("Redakan parkir liar dan got mampet");
    expect(pemimpinCampaign.levels[99]?.data.tier).toBe(6);
    expect(pemimpinCampaign.levels[99]?.data.name).toBe("Akhiri masa jabatan dengan legacy");
  });

  it("generates the same endless level twice", () => {
    const first = pemimpinCampaign.generate(123);
    const second = pemimpinCampaign.generate(123);
    expect(first).toEqual(second);
    expect(first.index).toBe(123);
    expect(first.data.id).toBe(123);
    expect(first.data.tier).toBeGreaterThanOrEqual(0);
    expect(first.data.tier).toBeLessThanOrEqual(6);
  });

  it("rejects indexes before the endless campaign", () => {
    expect(() => pemimpinCampaign.generate(50)).toThrow(/start at 101/);
  });
});
