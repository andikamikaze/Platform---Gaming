/*
 * Level override for the in-browser audit.
 *
 * Every migrated game keeps progress in the `gamespace.v2.<id>` namespace and
 * resumes from some saved level field. The audit temporarily writes a target
 * level into that save, then restores the exact previous value.
 */

export const STORAGE_PREFIX = "gamespace.v2.";

export interface StorageSnapshot {
  key: string;
  raw: string | null;
}

export interface LevelOverrideOptions {
  /** Schema the game expects, so it accepts a freshly seeded save. */
  schema?: number;
  /** Progress fields the session reads when resuming (from its source). */
  fields?: readonly string[];
}

export function campaignStorageKey(gameId: string): string {
  return `${STORAGE_PREFIX}${gameId}`;
}

export function snapshotGameStorage(storage: Storage, gameId: string): StorageSnapshot {
  const key = campaignStorageKey(gameId);
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    /* storage blocked */
  }
  return { key, raw };
}

/**
 * Sets the level fields in the game's save. Returns the snapshot needed to
 * restore the player's progress afterwards.
 */
export function applyLevelOverride(
  storage: Storage,
  gameId: string,
  level: number,
  options: LevelOverrideOptions = {},
): StorageSnapshot {
  const snapshot = snapshotGameStorage(storage, gameId);
  const target = Math.max(1, Math.floor(level));

  let parsed: unknown = null;
  try {
    parsed = snapshot.raw ? JSON.parse(snapshot.raw) : null;
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) parsed = {};

  const save = parsed as Record<string, unknown>;
  if (options.schema !== undefined && !("schema" in save)) save.schema = options.schema;

  const fields = new Set(["unlocked", "level", ...(options.fields ?? [])]);
  for (const field of fields) {
    // "Last cleared" counters resume at +1, so aim one below the target.
    const value = field === "highestCleared" ? Math.max(0, target - 1) : target;
    if (!overrideField(save, field, value, 0)) save[field] = value;
  }

  try {
    storage.setItem(snapshot.key, JSON.stringify(save));
  } catch {
    /* storage blocked */
  }
  return snapshot;
}

export function restoreGameStorage(storage: Storage, snapshot: StorageSnapshot): void {
  try {
    if (snapshot.raw === null) storage.removeItem(snapshot.key);
    else storage.setItem(snapshot.key, snapshot.raw);
  } catch {
    /* storage blocked */
  }
}

function overrideField(node: Record<string, unknown>, field: string, value: number, depth: number): boolean {
  if (depth > 3) return false;
  let found = false;
  if (field in node) {
    const existing = node[field];
    if (existing === undefined || typeof existing === "number") {
      node[field] = value;
      found = true;
    }
  }
  for (const child of Object.values(node)) {
    if (child && typeof child === "object" && !Array.isArray(child)) {
      if (overrideField(child as Record<string, unknown>, field, value, depth + 1)) found = true;
    }
  }
  return found;
}
