import { getLevel } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";

const CAMPAIGN_MODULES = import.meta.glob("../../games/*/levels.ts");

/** Loads a game's campaign module on demand (Vite splits each game). */
export async function loadCampaign(gameId: string): Promise<LevelCampaign<unknown> | null> {
  const loader = CAMPAIGN_MODULES[`../../games/${gameId}/levels.ts`];
  if (!loader) return null;
  try {
    const module = (await loader()) as Record<string, unknown>;
    return findCampaign(module);
  } catch {
    return null;
  }
}

export interface LevelCheck {
  level: number;
  ok: boolean;
  detail: string;
}

export interface CampaignCheck {
  gameId: string;
  staticLevels: number;
  levels: LevelCheck[];
}

/** True for the shape every game's levels.ts exports. */
export function isLevelCampaign(value: unknown): value is LevelCampaign<unknown> {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<LevelCampaign<unknown>>;
  return (
    typeof candidate.gameId === "string" &&
    Array.isArray(candidate.levels) &&
    typeof candidate.generate === "function"
  );
}

export function findCampaign(module: Record<string, unknown>): LevelCampaign<unknown> | null {
  for (const value of Object.values(module)) {
    if (isLevelCampaign(value)) return value;
  }
  return null;
}

/**
 * Logic check for the requested levels: static levels resolve by index,
 * generated levels are deterministic and never collide with static ids.
 */
export function checkCampaign(
  campaign: LevelCampaign<unknown>,
  levels: readonly number[] = [1, 100, 101],
): CampaignCheck {
  const staticIds = new Set(campaign.levels.map((level) => level.id));
  const staticCount = campaign.levels.length;

  return {
    gameId: campaign.gameId,
    staticLevels: staticCount,
    levels: levels.map((level) => {
      const problems: string[] = [];
      try {
        const entry = getLevel(campaign, level);
        if (entry.index !== level) problems.push(`index ${entry.index} != ${level}`);
        if (!entry.id) problems.push("id kosong");
        if (entry.data === undefined || entry.data === null) problems.push("data kosong");
        if (level <= staticCount) {
          if (entry !== campaign.levels[level - 1]) problems.push("bukan level statis ke-" + level);
        } else {
          if (staticIds.has(entry.id)) problems.push("id generator bentrok dengan level statis");
          const again = campaign.generate(level);
          if (JSON.stringify(again) !== JSON.stringify(entry)) problems.push("generator tidak deterministik");
        }
        return {
          level,
          ok: problems.length === 0,
          detail: problems.length ? problems.join("; ") : `${entry.id} · ${staticCount} level statis`,
        };
      } catch (error) {
        return { level, ok: false, detail: error instanceof Error ? error.message : String(error) };
      }
    }),
  };
}
