import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { boardForSeed, isDifficulty, validateTiles } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, monopolyCampaign, type MonopolyLevel } from "./levels";

function levelProblems(level: MonopolyLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("monopoly/name", "Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    push("monopoly/seed", `Seed must be a uint32, got ${String(level.seed)}.`);
  }
  if (!isDifficulty(level.difficulty)) {
    push("monopoly/difficulty", `Unknown difficulty "${String(level.difficulty)}".`);
  }
  for (const [key, value] of [
    ["startCash", level.startCash],
    ["aiCash", level.aiCash],
  ] as const) {
    if (!Number.isFinite(value) || value < 400) push("monopoly/cash", `${key} must be >= 400.`);
  }
  if (!Number.isInteger(level.turnLimit) || level.turnLimit < 60) {
    push("monopoly/turn-limit", "Turn limit must be an integer >= 60.");
  }
  if (!Number.isFinite(level.potStart) || level.potStart < 0) {
    push("monopoly/pot", "Starting pot must be >= 0.");
  }
  if (!level.note.trim()) push("monopoly/note", "Level note is empty.");
  const objective = level.objective;
  if (!objective.text.trim()) push("monopoly/objective-text", "Objective text is empty.");
  if (!["win", "networth", "cash", "properties", "bankrupt"].includes(objective.type)) {
    push("monopoly/objective", `Unknown objective type "${String(objective.type)}".`);
  }
  if (objective.type !== "win") {
    if (!Number.isInteger(objective.value) || (objective.value ?? 0) < 1) {
      push("monopoly/objective-value", "Non-win objectives need a positive integer target.");
    }
    if (objective.type === "properties" && (objective.value ?? 0) > 22) {
      push("monopoly/objective-props", "There are only 22 streets; the property target is unreachable.");
    }
    if (objective.type === "bankrupt" && (objective.value ?? 0) > 2) {
      push("monopoly/objective-bankrupt", "There are only 2 rival seats to bankrupt.");
    }
    if ((objective.type === "cash" || objective.type === "networth") && (objective.value ?? 0) > 20000) {
      push("monopoly/objective-money", "Money target is beyond any realistic board total.");
    }
  }
  return problems;
}

const validator: LevelValidator<MonopolyLevel> = {
  validate: (level) => levelProblems(level.data),
  // A seeded city is solvable when the generated board passes the legacy
  // validateTiles() invariants and the turn cap still guarantees a winner.
  isSolvable: (level) => {
    const cash = Math.max(level.data.startCash, level.data.aiCash);
    const tiles = boardForSeed(level.data.seed, cash);
    return level.data.turnLimit >= 60 && validateTiles(tiles, cash);
  },
};

describe("monopoly campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(monopolyCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(monopolyCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(monopolyCampaign.levels[0]?.id).toBe("monopoly-001");
    expect(monopolyCampaign.levels[0]?.data).toMatchObject({
      name: "Harborview",
      seed: 2654435761,
      difficulty: "easy",
      startCash: 2160,
      aiCash: 1220,
      turnLimit: 360,
      potStart: 0,
      objective: { type: "win", text: "Bankrupt all rivals" },
      note: "Tutorial city",
    });
    expect(monopolyCampaign.levels[99]?.id).toBe("monopoly-100");
    expect(monopolyCampaign.levels[99]?.data).toMatchObject({
      name: "Quartzbay",
      seed: 3450571044,
      difficulty: "hard",
      startCash: 1200,
      aiCash: 1700,
      objective: { type: "win", text: "Win the grand finale" },
    });
  });

  it("keeps every legacy objective flavour in the table", () => {
    const types = new Set(monopolyCampaign.levels.map((level) => level.data.objective.type));
    expect(types).toEqual(new Set(["win", "networth", "cash", "properties", "bankrupt"]));
  });

  it("builds a valid, complete board for every static level", () => {
    for (const level of monopolyCampaign.levels) {
      const cash = Math.max(level.data.startCash, level.data.aiCash);
      const tiles = boardForSeed(level.data.seed, cash);
      expect(tiles, level.id).toHaveLength(40);
      expect(validateTiles(tiles, cash), level.id).toBe(true);
      expect(tiles.filter((tile) => tile.t === "prop"), level.id).toHaveLength(22);
      expect(tiles.filter((tile) => tile.t === "rail"), level.id).toHaveLength(4);
      expect(tiles.filter((tile) => tile.t === "util"), level.id).toHaveLength(2);
      for (const tile of tiles) {
        if (tile.t !== "prop") continue;
        expect(tile.rt, level.id).toHaveLength(7);
        for (let k = 1; k < (tile.rt?.length ?? 0); k += 1) {
          expect((tile.rt?.[k] ?? 0) > (tile.rt?.[k - 1] ?? 0), level.id).toBe(true);
        }
      }
    }
  });

  it("generates deterministic endless cities past 100", () => {
    expect(levelConfig(101)).toEqual(monopolyCampaign.generate(101).data);
    expect(levelConfig(101)).toMatchObject({
      name: "Neo Harbor 1",
      difficulty: "normal",
      startCash: 1494,
      aiCash: 1508,
      turnLimit: 318,
      potStart: 100,
      objective: { type: "win", text: "Bankrupt all rivals" },
      endless: true,
    });
    expect(levelConfig(102).objective).toMatchObject({ type: "networth", value: 2650 });
    expect(levelConfig(103).objective).toMatchObject({ type: "properties", value: 5 });
    expect(levelConfig(104).objective).toMatchObject({ type: "cash", value: 2480 });
    expect(levelConfig(105).objective).toMatchObject({ type: "bankrupt", value: 1 });
    expect(levelConfig(120).difficulty).toBe("normal");
    expect(levelConfig(121).difficulty).toBe("hard");
    for (const index of [101, 102, 105, 150, 500]) {
      const first = monopolyCampaign.generate(index);
      const second = monopolyCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`monopoly-${index}`);
      const cash = Math.max(first.data.startCash, first.data.aiCash);
      expect(validateTiles(boardForSeed(first.data.seed, cash), cash), first.id).toBe(true);
    }
  });

  it("keeps the endless seed formula deterministic and distinct from statics", () => {
    const staticSeeds = new Set(monopolyCampaign.levels.map((level) => level.data.seed));
    for (const index of [101, 102, 103, 250, 999]) {
      const seed = levelConfig(index).seed;
      expect(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff).toBe(true);
      expect(staticSeeds.has(seed)).toBe(false);
    }
    expect(levelConfig(101).seed).toBe(levelConfig(101).seed);
  });
});
