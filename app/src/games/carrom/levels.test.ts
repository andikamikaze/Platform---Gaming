import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  BASE_Y,
  BOARD,
  POCKET_R,
  POCKETS,
  R_COIN,
  R_STR,
  WALL,
  type CarromLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, carromCampaign } from "./levels";

const MIN = WALL + R_COIN;
const MAX = BOARD - WALL - R_COIN;

function levelProblems(level: CarromLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("carrom/name", "Level name is empty.");
  if (level.mode !== "trick" && level.mode !== "duel") {
    push("carrom/mode", `Unknown mode "${String(level.mode)}".`);
  }
  if (level.turn !== "w" && level.turn !== "b") {
    push("carrom/turn", `Unknown first turn "${String(level.turn)}".`);
  }
  if (level.coins.length === 0) push("carrom/coins", "Level has no coins.");

  level.coins.forEach((coin, index) => {
    if (!Number.isFinite(coin.x) || !Number.isFinite(coin.y)) {
      push("carrom/coin-position", `Coin ${index} has a non-finite position.`);
      return;
    }
    if (coin.x < MIN || coin.x > MAX || coin.y < MIN || coin.y > MAX) {
      push("carrom/coin-bounds", `Coin ${index} at ${coin.x},${coin.y} is outside the board.`);
    }
    for (const pocket of POCKETS) {
      if (Math.hypot(coin.x - pocket[0], coin.y - pocket[1]) < POCKET_R + R_COIN) {
        push("carrom/coin-pocket", `Coin ${index} starts inside a pocket.`);
      }
    }
    for (const baseline of [BASE_Y.w, BASE_Y.b]) {
      const nearestX = Math.max(70, Math.min(370, coin.x));
      if (Math.hypot(coin.x - nearestX, coin.y - baseline) < R_COIN + R_STR) {
        push("carrom/coin-baseline", `Coin ${index} overlaps the striker baseline.`);
      }
    }
    if ((coin.c === "queen") !== Boolean(coin.q)) {
      push("carrom/coin-queen", `Coin ${index} queen flag does not match its colour.`);
    }
  });

  for (let i = 0; i < level.coins.length; i += 1) {
    const a = level.coins[i];
    if (!a) continue;
    for (let j = i + 1; j < level.coins.length; j += 1) {
      const b = level.coins[j];
      if (!b) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < R_COIN * 2 - 0.01) {
        push("carrom/coin-overlap", `Coins ${i} and ${j} overlap.`);
      }
    }
  }

  const objective = level.objective;
  const queens = level.coins.filter((coin) => coin.q).length;
  if (objective.type === "win") {
    const color = objective.color === "black" ? "black" : "white";
    const total = level.coins.filter((coin) => !coin.q && coin.c === color).length;
    if (total < 1) push("carrom/objective", `Win objective has no ${color} coin to clear.`);
  } else if (objective.type === "pocket") {
    const count = Math.max(1, Number(objective.count) || 1);
    if (objective.target === "queen") {
      if (queens < 1) push("carrom/objective-queen", "Queen objective but no queen on the board.");
      if (count > queens) push("carrom/objective-count", `Queen objective needs ${count} queens.`);
    } else {
      const whites = level.coins.filter((coin) => !coin.q && coin.c === "white").length;
      if (objective.needQueen && queens < 1) {
        push("carrom/objective-queen", "needQueen objective but no queen on the board.");
      }
      const available = whites + (objective.needQueen ? queens : 0);
      if (count > available) {
        push("carrom/objective-count", `Objective needs ${count} coins but only ${available} are available.`);
      }
    }
  } else {
    push("carrom/objective", `Unknown objective type "${String(objective.type)}".`);
  }

  if (level.mode === "trick") {
    if (level.shots === null || !Number.isInteger(level.shots) || level.shots < 1) {
      push("carrom/shots", "Trick level needs a positive shot limit.");
    }
    if (level.ai) push("carrom/trick-ai", "Trick level should not have an AI profile.");
  } else {
    if (level.shots !== null) push("carrom/duel-shots", "Duel level should not have a shot limit.");
    if (!level.ai) push("carrom/duel-ai", "Duel level is missing its AI profile.");
  }
  if (level.ai) {
    const { err, powMin, powVar } = level.ai;
    if (!(err >= 0 && err <= 0.6)) push("carrom/ai-err", `AI error ${err} is out of range.`);
    if (!(powMin >= 0 && powMin <= 1)) push("carrom/ai-power", `AI min power ${powMin} is out of range.`);
    if (!(powVar >= 0 && powVar <= 1)) push("carrom/ai-power", `AI power variance ${powVar} is out of range.`);
  }

  return problems;
}

const validator: LevelValidator<CarromLevel> = {
  validate: (level) => levelProblems(level.data),
};

describe("carrom campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(carromCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(carromCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(carromCampaign.levels[0]?.id).toBe("carrom-001");
    expect(carromCampaign.levels[0]?.data.name).toBe("Straight Pocket");
    expect(carromCampaign.levels[9]?.data.shots).toBe(2);
    expect(carromCampaign.levels[40]?.data.mode).toBe("duel");
    expect(carromCampaign.levels[40]?.data.coins).toHaveLength(6);
    expect(carromCampaign.levels[99]?.id).toBe("carrom-100");
    expect(carromCampaign.levels[99]?.data.name).toBe("Carrom Champion");
    expect(carromCampaign.levels[99]?.data.ai?.err).toBeCloseTo(0.057);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = carromCampaign.generate(index);
      const second = carromCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`carrom-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("matches the legacy endless generator fingerprints", () => {
    const duel = carromCampaign.generate(101).data;
    expect(duel.mode).toBe("duel");
    expect(duel.coins).toHaveLength(6);
    expect(duel.coins[0]).toEqual({ x: 138.4, y: 301.6, c: "white" });
    expect(duel.coins[5]).toEqual({ x: 301.6, y: 138.4, c: "black" });
    expect(duel.ai).toEqual({ err: 0.118, powMin: 0.602, powVar: 0.319 });

    const withQueen = carromCampaign.generate(102).data;
    expect(withQueen.coins).toHaveLength(7);
    expect(withQueen.coins[0]?.q).toBe(true);
    expect(withQueen.ai).toEqual({ err: 0.117, powMin: 0.604, powVar: 0.317 });

    const trick = carromCampaign.generate(103).data;
    expect(trick.mode).toBe("trick");
    expect(trick.shots).toBe(3);
    expect(trick.coins).toEqual([{ x: 334.96, y: 294.66, c: "white" }]);

    expect(carromCampaign.generate(150).data.ai).toEqual({ err: 0.045, powMin: 0.7, powVar: 0.245 });
    expect(carromCampaign.generate(500).data.ai).toEqual({ err: 0.035, powMin: 0.82, powVar: 0.16 });
  });
});
