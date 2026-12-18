/** Campaign progress for City Take Over (v2 namespace, legacy keys ignored). */

export const PROGRESS_KEY = "gamespace.v2.city-take-over";

export interface CampaignProgress {
  /** Highest unlocked level (1-based). */
  unlocked: number;
  /** Best victory time in seconds, keyed by level number. */
  best: Record<string, number>;
}

export function emptyProgress(): CampaignProgress {
  return { unlocked: 1, best: {} };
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
      for (const [key, value] of Object.entries(record.best as Record<string, unknown>)) {
        const seconds = Number(value);
        if (Number.isFinite(seconds) && seconds > 0) best[key] = seconds;
      }
    }
    return { unlocked: clampLevel(record.unlocked), best };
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
      JSON.stringify({ unlocked: clampLevel(progress.unlocked), best: progress.best }),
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
  progress.best = fresh.best;
  saveProgress(progress);
  return progress;
}

export interface WinResult {
  unlockedNext: number;
  newBest: boolean;
  best: number;
}

/** Records a victory: unlocks the next level and keeps the fastest time. */
export function recordWin(
  progress: CampaignProgress,
  level: number,
  seconds: number,
): WinResult {
  const time = Math.max(1, Math.round(seconds * 10) / 10);
  const previous = bestFor(progress, level);
  const newBest = previous === null || time < previous;
  if (newBest) progress.best[String(level)] = time;
  if (level + 1 > progress.unlocked) progress.unlocked = level + 1;
  saveProgress(progress);
  return { unlockedNext: progress.unlocked, newBest, best: bestFor(progress, level) ?? time };
}
