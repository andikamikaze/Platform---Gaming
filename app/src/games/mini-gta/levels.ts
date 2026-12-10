/*
 * Campaign data for mini-gta. Levels 1-100 are the legacy campaign: the
 * original game builds them from its 10 mission templates x 10 difficulty
 * tiers (`buildCampaignLevels`), so they are materialised here in the exact
 * legacy order. Levels 101+ reuse the legacy deterministic endless generator
 * (mulberry32 seeded by the level number, never Math.random()).
 */
import { defineCampaign, staticLevels } from "../../engine/levels";
import type {
  LevelCampaign,
  LevelEnvelope,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels";
import {
  CAMPAIGN_TOTAL,
  MISSIONS,
  POI_DEFS,
  VEHICLES,
  missionForLevel,
  mulberry32,
} from "./logic";
import type { MiniGtaLevelData } from "./logic";

export const GAME_ID = "mini-gta";
export const MAX_LEVEL = 9999;
export { CAMPAIGN_TOTAL };

/** Ported legacy `buildCampaignLevels`: 10 missions, 10 tiers each. */
export function buildCampaignLevels(): MiniGtaLevelData[] {
  const out: MiniGtaLevelData[] = [];
  for (let i = 1; i <= CAMPAIGN_TOTAL; i += 1) {
    const base = (i - 1) % MISSIONS.length;
    const tier = Math.floor((i - 1) / MISSIONS.length);
    const template = MISSIONS[base];
    out.push({
      id: i,
      name: `${template?.name ?? "Job"} ${tier + 1}`,
      base,
      rewardMul: 1 + tier * 0.35,
      timeMul: Math.max(0.55, 1 - tier * 0.06),
      heatAdd: tier * 6,
      enemyMul: 1 + tier * 0.18,
    });
  }
  return out;
}

/** The 100 legacy campaign levels, in their original order. */
export const MINI_GTA_LEVELS: readonly MiniGtaLevelData[] = buildCampaignLevels();

/** Ported legacy `generateEndlessLevel`: deterministic from level 101. */
export function generateEndlessLevel(levelNum: number): MiniGtaLevelData {
  const rng = mulberry32((levelNum * 2654435761) >>> 0);
  const tier = Math.floor((levelNum - 1) / MISSIONS.length);
  const base = (levelNum - 1) % MISSIONS.length;
  return {
    id: levelNum,
    endless: true,
    name: `Endless ${levelNum - CAMPAIGN_TOTAL} \u00b7 ${MISSIONS[base]?.name ?? "Job"}`,
    base,
    rewardMul: 1 + tier * 0.4 + rng() * 0.2,
    timeMul: Math.max(0.45, 1 - tier * 0.05),
    heatAdd: Math.min(120, tier * 6 + Math.floor(rng() * 10)),
    enemyMul: 1 + tier * 0.2 + rng() * 0.1,
  };
}

export function levelDataFor(index: number): MiniGtaLevelData {
  if (index <= MINI_GTA_LEVELS.length) {
    const level = MINI_GTA_LEVELS[index - 1];
    if (!level) throw new Error(`Missing static level ${index}`);
    return level;
  }
  return generateEndlessLevel(index);
}

export function isEndlessLevel(index: number): boolean {
  return index > CAMPAIGN_TOTAL;
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const miniGtaCampaign: LevelCampaign<MiniGtaLevelData> = defineCampaign({
  gameId: GAME_ID,
  levels: staticLevels(GAME_ID, MINI_GTA_LEVELS, { difficulty: difficultyFor }),
  generate(index: number): LevelEnvelope<MiniGtaLevelData> {
    return {
      id: `${GAME_ID}-endless-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

/* ------------------------------------------------------------------ */
/* Validation                                                         */
/* ------------------------------------------------------------------ */

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Structural checks shared by static and generated levels. */
export function validateMiniGtaLevel(data: MiniGtaLevelData, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (
    code: string,
    message: string,
    severity: LevelProblem["severity"] = "error",
  ): void => {
    problems.push({ severity, code, message });
  };

  if (!Number.isInteger(data.id) || data.id !== index) {
    push("mini-gta/id", `Level id ${data.id} does not match index ${index}.`);
  }
  if (typeof data.name !== "string" || data.name.trim() === "") {
    push("mini-gta/name", "Level name is empty.");
  }
  if (!Number.isInteger(data.base) || data.base < 0 || data.base >= MISSIONS.length) {
    push("mini-gta/base", `Mission base ${data.base} outside 0..${MISSIONS.length - 1}.`);
  }
  if (!isFiniteNumber(data.rewardMul) || data.rewardMul <= 0 || data.rewardMul > 20) {
    push("mini-gta/reward-mul", `Reward multiplier ${data.rewardMul} outside 0..20.`);
  }
  if (!isFiniteNumber(data.timeMul) || data.timeMul <= 0 || data.timeMul > 1.5) {
    push("mini-gta/time-mul", `Time multiplier ${data.timeMul} outside 0..1.5.`);
  }
  if (!isFiniteNumber(data.heatAdd) || data.heatAdd < 0 || data.heatAdd > 130) {
    push("mini-gta/heat", `Heat bonus ${data.heatAdd} outside 0..130.`);
  }
  if (!isFiniteNumber(data.enemyMul) || data.enemyMul < 0.5 || data.enemyMul > 20) {
    push("mini-gta/enemy-mul", `Enemy multiplier ${data.enemyMul} outside 0.5..20.`);
  }

  if (problems.length === 0) {
    const mission = missionForLevel(data);
    if (mission.steps.length === 0) push("mini-gta/steps", "Mission has no steps.");
    if (mission.reward <= 0) push("mini-gta/reward", `Mission reward ${mission.reward} must be > 0.`);
    if (mission.time !== undefined && mission.time < 30) {
      push("mini-gta/time", `Mission time limit ${mission.time}s is below 30s.`);
    }
    for (const [i, step] of mission.steps.entries()) {
      if (step.poi && !(step.poi in POI_DEFS)) {
        push("mini-gta/poi", `Step ${i} points at unknown POI "${step.poi}".`);
      }
      if (step.k === "kill" && (!step.n || step.n < 1)) {
        push("mini-gta/kill", `Step ${i} kill count ${step.n ?? 0} must be >= 1.`);
      }
      if ((step.k === "rob" || step.k === "hold") && (!step.sec || step.sec < 1)) {
        push("mini-gta/hold", `Step ${i} hold time ${step.sec ?? 0} must be >= 1s.`);
      }
    }
    if (mission.car && !VEHICLES.some((v) => v.id === mission.car?.[0])) {
      push("mini-gta/car", `Mission car "${mission.car[0]}" is not a known vehicle.`);
    }
  }

  return problems;
}

/**
 * A mission level is solvable when its template expands to a real mission with
 * at least one step, every referenced POI / vehicle exists, and there is no
 * impossible timer. The mission simulation itself is exercised by the tests.
 */
export function isMiniGtaLevelSolvable(data: MiniGtaLevelData): boolean {
  if (!Number.isInteger(data.base) || data.base < 0 || data.base >= MISSIONS.length) return false;
  const mission = missionForLevel(data);
  if (mission.steps.length === 0) return false;
  if (mission.reward <= 0) return false;
  if (mission.time !== undefined && mission.time < 30) return false;
  if (mission.car && !VEHICLES.some((v) => v.id === mission.car?.[0])) return false;
  return mission.steps.every((step) => !step.poi || step.poi in POI_DEFS);
}

export const miniGtaLevelValidator: LevelValidator<MiniGtaLevelData> = {
  validate(level) {
    return validateMiniGtaLevel(level.data, level.index);
  },
  isSolvable(level) {
    return isMiniGtaLevelSolvable(level.data);
  },
};
