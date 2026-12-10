/*
 * Campaign data for zombie-survival. Levels 1-100 are the legacy campaign
 * table built by the same formula as Gaming/zombie-survival.js
 * (`buildCampaignLevels`); 101+ reuses the legacy deterministic endless
 * generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type WaveSpec,
  type ZombieLevelData,
  type ZombieType,
  makeWaveSpec,
  mulberry32,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

/**
 * Ported verbatim from the legacy `buildCampaignLevels` formula. The legacy
 * game already ships exactly 100 static campaign levels, so all of them are
 * kept, in order, before the endless generator.
 */
function buildCampaignLevels(): ZombieLevelData[] {
  const levels: ZombieLevelData[] = [];
  const push = (
    id: number,
    name: string,
    arenaSeed: number,
    waves: WaveSpec[],
    target: ZombieLevelData["target"],
    note: string,
  ): void => {
    levels.push({ id, name, arenaSeed: arenaSeed >>> 0, waves, target, note });
  };
  for (let i = 1; i <= CAMPAIGN_LEVELS; i += 1) {
    const band =
      i <= 10 ? 0 : i <= 20 ? 1 : i <= 30 ? 2 : i <= 40 ? 3 : i <= 50 ? 4 :
      i <= 60 ? 5 : i <= 70 ? 6 : i <= 80 ? 7 : i <= 90 ? 8 : 9;
    const boss = i === 20 || i === 40 || i === 60 || i === 80 || i === 100;
    const baseCount = 4 + Math.floor(i * 0.1) + (boss ? 2 : 0);
    const count = Math.min(18, baseCount);
    const hp = Math.round(24 + i * 0.55 + (boss ? 8 : 0));
    const spd = Math.round(48 + i * 0.42 + (band >= 5 ? 4 : 0));
    const eliteChance = i < 15 ? 0 : Math.min(0.35, 0.04 + (i - 15) * 0.0035);

    let mix: Partial<Record<ZombieType, number>>;
    if (i <= 10) mix = { walker: 1 };
    else if (i <= 20) mix = { walker: 0.72, runner: 0.28 };
    else if (i <= 35) mix = { walker: 0.58, runner: 0.27, brute: 0.15 };
    else if (i <= 55) mix = { walker: 0.45, runner: 0.35, brute: 0.2 };
    else if (i <= 75) mix = { walker: 0.38, runner: 0.36, brute: 0.26 };
    else mix = { walker: 0.3, runner: 0.38, brute: 0.32 };

    /* Handcrafted curve tweaks for milestones and variety. */
    let name = `Outbreak ${i}`;
    let arenaSeed = (0xc0de000 + i * 1013 + band * 77) >>> 0;
    let pace = Math.max(0.34, 0.72 - i * 0.0028);

    if (i === 1) {
      name = "First Bite";
      mix = { walker: 1 };
    } else if (i === 2) {
      name = "Dead Alley";
    } else if (i === 3) {
      name = "Cornered";
      pace = 0.66;
    } else if (i === 5) {
      name = "Supply Run";
      mix = { walker: 0.85, runner: 0.15 };
    } else if (i === 10) {
      name = "Night Shift";
      pace = 0.58;
    } else if (i === 15) {
      name = "Fast Lanes";
      mix = { walker: 0.45, runner: 0.55 };
      pace = 0.5;
    } else if (i === 20) {
      name = "Abomination Gate";
    } else if (i === 25) {
      name = "Heavy Steps";
      mix = { walker: 0.35, runner: 0.2, brute: 0.45 };
    } else if (i === 30) {
      name = "Crossfire";
      pace = 0.46;
    } else if (i === 33) {
      name = "Broken Blockade";
      arenaSeed = (arenaSeed ^ 0x33aa55) >>> 0;
    } else if (i === 40) {
      name = "Boss Yard";
    } else if (i === 50) {
      name = "Halfway Hell";
      mix = { walker: 0.34, runner: 0.36, brute: 0.3 };
      pace = 0.42;
    } else if (i === 60) {
      name = "Warlord Pit";
    } else if (i === 66) {
      name = "No Safe Corner";
      arenaSeed = (arenaSeed ^ 0x66cc99) >>> 0;
      pace = 0.4;
    } else if (i === 75) {
      name = "Riot Swarm";
      mix = { walker: 0.25, runner: 0.45, brute: 0.3 };
    } else if (i === 80) {
      name = "Tyrant Block";
    } else if (i === 90) {
      name = "Last District";
      pace = 0.36;
    } else if (i === 99) {
      name = "The Brink";
      mix = { walker: 0.22, runner: 0.4, brute: 0.38 };
      pace = 0.34;
    } else if (i === 100) {
      name = "The Abomination's Hold";
    }

    /* Slight handcrafted variation so levels are not a flat formula. */
    const countVar = i % 5 === 0 ? 1 : i % 7 === 0 ? -1 : 0;
    const hpVar = i % 4 === 0 ? 4 : i % 3 === 0 ? -2 : 0;
    const spdVar = i % 6 === 0 ? 4 : i % 5 === 0 ? -3 : 0;
    const finalCount = Math.max(4, Math.min(20, count + countVar + (boss ? 1 : 0)));
    const finalHp = Math.max(20, hp + hpVar);
    const finalSpd = Math.max(45, Math.min(112, spd + spdVar));

    const wave = makeWaveSpec(finalCount, finalHp, finalSpd, mix, boss, eliteChance, pace);
    const waves: WaveSpec[] = [];
    if (i >= 35 && i % 10 !== 0 && i % 3 === 0) {
      const preCount = Math.max(3, Math.floor(finalCount * 0.45));
      waves.push(
        makeWaveSpec(
          preCount,
          Math.max(20, finalHp - 8),
          Math.max(45, finalSpd - 6),
          {
            walker: Math.max(0.2, (mix.walker ?? 0) + 0.15),
            runner: mix.runner ?? 0,
            brute: Math.max(0, (mix.brute ?? 0) - 0.1),
          },
          false,
          Math.max(0, eliteChance - 0.05),
          Math.min(0.9, pace + 0.08),
        ),
      );
    }
    waves.push(wave);
    const killTarget = waves.reduce((sum, entry) => sum + entry.count + (entry.boss ? 1 : 0), 0);
    push(i, name, arenaSeed, waves, { type: "clear", kills: killTarget }, `band-${band}`);
  }
  return levels;
}

export const LEGACY_LEVELS: readonly ZombieLevelData[] = buildCampaignLevels();

/**
 * Deterministic endless scenario generator for 101+, ported from the legacy
 * `generateEndlessLevel`. A given index always produces the same scenario.
 */
export function generateEndlessLevel(levelNum: number): ZombieLevelData {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const tier = n - CAMPAIGN_LEVELS;
  const r = mulberry32((n * 2654435761) >>> 0);
  const boss = n % 10 === 0;
  const count = Math.min(24, 12 + Math.floor(tier * 0.35) + Math.floor(r() * 3) + (boss ? 2 : 0));
  const hp = Math.min(140, Math.round(72 + tier * 1.4 + r() * 10));
  const spd = Math.min(128, Math.round(86 + tier * 0.7 + r() * 8));
  const eliteChance = Math.min(0.45, 0.18 + tier * 0.002);
  const pace = Math.max(0.26, 0.42 - tier * 0.0015);
  const roll = r();
  const mix: Partial<Record<ZombieType, number>> =
    roll < 0.33
      ? { walker: 0.28, runner: 0.42, brute: 0.3 }
      : roll < 0.66
        ? { walker: 0.22, runner: 0.34, brute: 0.44 }
        : { walker: 0.18, runner: 0.46, brute: 0.36 };
  const waves: WaveSpec[] = [];
  const preRaw = 1 + Math.floor(tier / 25) > 1;
  const pre = preRaw ? 1 : n % 3 === 0 ? 1 : 0;
  if (pre) {
    const preCount = Math.max(4, Math.floor(count * 0.45));
    waves.push(
      makeWaveSpec(
        preCount,
        Math.max(28, hp - 14),
        Math.max(50, spd - 10),
        { walker: 0.4, runner: 0.35, brute: 0.25 },
        false,
        Math.max(0.05, eliteChance - 0.08),
        Math.min(0.8, pace + 0.1),
      ),
    );
  }
  waves.push(makeWaveSpec(count, hp, spd, mix, boss, eliteChance, pace));
  const killTarget = waves.reduce((sum, entry) => sum + entry.count + (entry.boss ? 1 : 0), 0);
  return {
    id: n,
    name: boss ? `Endless Boss ${tier}` : `Endless Swarm ${tier}`,
    arenaSeed: (n * 1103515245 + 12345) >>> 0,
    waves,
    target: { type: "clear", kills: killTarget },
    endless: true,
  };
}

export const zombieSurvivalCampaign: LevelCampaign<ZombieLevelData> = {
  gameId: "zombie-survival",
  levels: staticLevels("zombie-survival", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `zombie-survival-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): ZombieLevelData {
  return getLevel(zombieSurvivalCampaign, index).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS} (Lv ${index})` : `${index}/${CAMPAIGN_LEVELS}`;
}
