import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  COLS_A,
  COLS_B,
  DANGER_ROW,
  buildRows,
  colorsPresent,
  createModel,
  findHint,
  MAX_ROWS,
} from "./logic";
import { type BubbleShooterLevel, bubbleShooterCampaign, levelSeed } from "./levels";

const MAP_CHARS = /^[RBGYP.]*$/;

function levelProblems(level: BubbleShooterLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("bubble/name", "Level name is empty.");
  if (!Array.isArray(level.map) || level.map.length === 0) {
    push("bubble/map", "Level map is empty.");
  } else {
    if (level.map.length > DANGER_ROW) {
      push("bubble/map-rows", `Level starts with ${level.map.length} rows, past the danger line.`);
    }
    if (level.map.length > MAX_ROWS - 1) {
      push("bubble/map-height", "Level leaves no room for the endless rows.");
    }
    let bubbles = 0;
    level.map.forEach((line, r) => {
      const expected = r % 2 === 0 ? COLS_A : COLS_B;
      if (line.length !== expected) {
        push("bubble/map-row", `Row ${r} has ${line.length} cells, expected ${expected}.`);
      }
      if (!MAP_CHARS.test(line)) {
        push("bubble/map-char", `Row ${r} has characters outside RBGYP.`);
      }
      bubbles += line.replace(/\./g, "").length;
    });
    if (bubbles === 0) push("bubble/map-empty", "Level map has no bubbles.");
  }

  if (level.target.type === "score") {
    if (!Number.isFinite(level.target.value) || level.target.value <= 0) {
      push("bubble/target", `Score target ${level.target.value} is not positive.`);
    }
  } else if (level.target.type !== "clear") {
    push("bubble/target-type", "Unknown target type.");
  }

  if (level.moveLimit !== null && (!Number.isInteger(level.moveLimit) || level.moveLimit <= 0)) {
    push("bubble/move-limit", `Move limit ${level.moveLimit} must be a positive integer or null.`);
  }
  if (!Number.isInteger(level.newRowEvery) || level.newRowEvery < 2) {
    push("bubble/new-row", `Row cadence ${level.newRowEvery} must be an integer >= 2.`);
  }
  return problems;
}

const validator: LevelValidator<BubbleShooterLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
};

describe("bubble-shooter campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(bubbleShooterCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(bubbleShooterCampaign.levels).toHaveLength(100);
    const first = bubbleShooterCampaign.levels[0];
    expect(first?.id).toBe("bubble-shooter-001");
    expect(first?.data.name).toBe("Prism");
    expect(first?.data.map).toHaveLength(5);
    expect(first?.data.target).toEqual({ type: "clear" });
    expect(first?.data.moveLimit).toBeNull();
    expect(first?.data.newRowEvery).toBe(7);
    const last = bubbleShooterCampaign.levels[99];
    expect(last?.id).toBe("bubble-shooter-100");
    expect(last?.data.name).toBe("Finale");
    expect(last?.data.map).toHaveLength(11);
    expect(last?.data.moveLimit).toBe(30);
    expect(last?.data.newRowEvery).toBe(5);
  });

  it("builds every legacy map into a legal staggered board", () => {
    for (const level of bubbleShooterCampaign.levels) {
      const rows = buildRows(level.data);
      expect(rows.length, level.id).toBe(level.data.map.length);
      for (const row of rows) {
        expect(row.cells.length, level.id).toBe(row.off ? COLS_B : COLS_A);
        expect(row.cells.every((value) => value === null || (value >= 0 && value <= 4)), level.id).toBe(true);
      }
      expect(colorsPresent(rows).length, level.id).toBeGreaterThan(0);
    }
  });

  it("finds an aimable shot and a hint on every static level", () => {
    for (const level of bubbleShooterCampaign.levels) {
      const model = createModel(level.data, level.index, levelSeed(level.index));
      const hint = findHint(model.state);
      expect(hint, level.id).not.toBeNull();
      expect(hint?.cell.length, level.id).toBe(2);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = bubbleShooterCampaign.generate(index);
      const second = bubbleShooterCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`bubble-shooter-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });
});
