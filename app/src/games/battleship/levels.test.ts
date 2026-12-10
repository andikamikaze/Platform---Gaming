import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  BOARD_SIZE,
  FLEET,
  TOTAL_SHIP_CELLS,
  canPlace,
  createPlayer,
  placeFleetFromSpec,
} from "./logic";
import { CAMPAIGN_LEVELS, type BattleshipLevel, battleshipCampaign } from "./levels";

function levelProblems(level: BattleshipLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("battleship/name", "Level name is empty.");
  if (level.fleet.length !== FLEET.length) {
    push("battleship/fleet-size", `Fleet has ${level.fleet.length} ships, expected ${FLEET.length}.`);
  }

  const grid: number[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => -1),
  );
  level.fleet.forEach((spec, index) => {
    const [row, col, horiz] = spec;
    const ship = FLEET[index];
    if (!ship) {
      push("battleship/ship-index", `No fleet definition for ship ${index}.`);
      return;
    }
    if (!Number.isInteger(row) || !Number.isInteger(col) || (horiz !== 0 && horiz !== 1)) {
      push("battleship/spec", `Ship ${index} has a malformed anchor ${row},${col},${horiz}.`);
      return;
    }
    if (!canPlace(grid, row, col, ship.len, horiz === 1)) {
      push(
        "battleship/placement",
        `Ship ${index} (${ship.name}) leaves the board or touches another ship at ${row},${col}.`,
      );
      return;
    }
    for (let step = 0; step < ship.len; step += 1) {
      const r = horiz === 1 ? row : row + step;
      const c = horiz === 1 ? col + step : col;
      const line = grid[r];
      if (line) line[c] = index;
    }
  });

  const money = (value: number): boolean => Number.isInteger(value) && value >= 0 && value <= 500;
  if (!money(level.aiMoney)) push("battleship/ai-money", `AI money ${level.aiMoney} is out of range.`);
  if (!money(level.playerMoney)) {
    push("battleship/player-money", `Player money ${level.playerMoney} is out of range.`);
  }
  if (!Number.isInteger(level.aiMines) || level.aiMines < 0 || level.aiMines > 5) {
    push("battleship/ai-mines", `AI mines ${level.aiMines} must be 0-5.`);
  }
  if (!Number.isInteger(level.aiSkill) || level.aiSkill < 0 || level.aiSkill > 4) {
    push("battleship/ai-skill", `AI skill ${level.aiSkill} must be 0-4.`);
  }
  if (!Number.isInteger(level.shotLimit) || level.shotLimit < 0) {
    push("battleship/shot-limit", `Shot limit ${level.shotLimit} must be a non-negative integer.`);
  } else if (level.shotLimit > 0 && level.shotLimit < TOTAL_SHIP_CELLS) {
    push(
      "battleship/shot-limit",
      `Shot limit ${level.shotLimit} is below the ${TOTAL_SHIP_CELLS} hull cells.`,
    );
  }
  if (!level.objective.includes("Sink")) {
    push("battleship/objective", `Objective "${level.objective}" does not mention sinking.`);
  }

  return problems;
}

const validator: LevelValidator<BattleshipLevel> = {
  validate: (level) => levelProblems(level.data),
};

describe("battleship campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(battleshipCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(battleshipCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(battleshipCampaign.levels[0]?.id).toBe("battleship-001");
    expect(battleshipCampaign.levels[0]?.data.name).toBe("Patrol Waters");
    expect(battleshipCampaign.levels[0]?.data.fleet).toHaveLength(FLEET.length);
    expect(battleshipCampaign.levels[9]?.data.shotLimit).toBe(68);
    expect(battleshipCampaign.levels[99]?.id).toBe("battleship-100");
    expect(battleshipCampaign.levels[99]?.data.name).toBe("Endgame Waters");
    expect(battleshipCampaign.levels[99]?.data.aiSkill).toBe(4);
    expect(battleshipCampaign.levels[99]?.data.shotLimit).toBe(45);
  });

  it("can place every handcrafted fleet on a fresh board", () => {
    for (const level of battleshipCampaign.levels) {
      const player = createPlayer("check", 60);
      expect(placeFleetFromSpec(player, level.data.fleet), level.id).toBe(true);
      expect(player.ships.every((ship) => ship.cells !== null), level.id).toBe(true);
    }
  });

  it("generates deterministic, placeable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = battleshipCampaign.generate(index);
      const second = battleshipCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`battleship-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.fleet).toHaveLength(FLEET.length);
      expect(placeFleetFromSpec(createPlayer("check", 60), first.data.fleet), first.id).toBe(true);
    }
  });
});
