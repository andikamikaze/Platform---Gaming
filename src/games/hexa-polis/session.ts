/**
 * Hexa Polis campaign progress. Lives in the gamespace.v2 namespace; the
 * legacy `hexaPolisCampaign_v1` / `hexaPolisBest` keys are intentionally
 * ignored so old random progress never leaks into the new campaign.
 */

export const PROGRESS_KEY = "gamespace.v2.hexa-polis";
const SCHEMA = 1;

export interface CampaignProgress {
  /** Highest unlocked level (1-based). */
  unlocked: number;
  /** Level the player was last on. */
  last: number;
  /** Best realm score per level. */
  best: Record<string, number>;
  wins: number;
  losses: number;
}

export function emptyProgress(): CampaignProgress {
  return { unlocked: 1, last: 1, best: {}, wins: 0, losses: 0 };
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function clampLevel(value: unknown): number {
  return Math.max(1, Math.min(100000, Math.floor(Number(value) || 1)));
}

export function loadProgress(): CampaignProgress {
  const store = storage();
  if (!store) return emptyProgress();
  try {
    const raw = store.getItem(PROGRESS_KEY);
    if (!raw) return emptyProgress();
    const parsed: unknown = JSON.parse(raw);
    const record =
      typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
    const best: Record<string, number> = {};
    if (typeof record.best === "object" && record.best !== null) {
      for (const [level, value] of Object.entries(record.best as Record<string, unknown>)) {
        const score = Math.max(0, Math.floor(Number(value) || 0));
        if (score > 0) best[level] = score;
      }
    }
    return {
      unlocked: clampLevel(record.unlocked),
      last: clampLevel(record.last),
      best,
      wins: Math.max(0, Math.floor(Number(record.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(record.losses) || 0)),
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: CampaignProgress): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        v: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        last: clampLevel(progress.last),
        best: progress.best,
        wins: progress.wins,
        losses: progress.losses,
      }),
    );
  } catch {
    // Storage can be full or blocked - progress is best effort.
  }
}

export function bestFor(progress: CampaignProgress, level: number): number | null {
  return progress.best[String(level)] ?? null;
}

/** Pause menu: clears campaign progress in memory and in storage. */
export function resetProgress(progress: CampaignProgress): CampaignProgress {
  const fresh = emptyProgress();
  progress.unlocked = fresh.unlocked;
  progress.last = fresh.last;
  progress.best = fresh.best;
  progress.wins = fresh.wins;
  progress.losses = fresh.losses;
  saveProgress(progress);
  return progress;
}

/** Remembers the current level so a reload continues where the player left. */
export function rememberLevel(progress: CampaignProgress, level: number): void {
  progress.last = clampLevel(level);
  saveProgress(progress);
}

export interface WinResult {
  unlockedNext: number;
  newBest: boolean;
  best: number;
}

/** Records a clean victory: unlocks the next level and keeps the best score. */
export function recordWin(
  progress: CampaignProgress,
  level: number,
  score: number,
): WinResult {
  const value = Math.max(0, Math.floor(score));
  const previous = bestFor(progress, level);
  const newBest = previous === null || value > previous;
  if (newBest) progress.best[String(level)] = value;
  if (level + 1 > progress.unlocked) progress.unlocked = level + 1;
  progress.last = level + 1;
  progress.wins += 1;
  saveProgress(progress);
  return { unlockedNext: progress.unlocked, newBest, best: bestFor(progress, level) ?? value };
}

export function recordLoss(progress: CampaignProgress, level: number): void {
  progress.last = clampLevel(level);
  progress.losses += 1;
  saveProgress(progress);
}
