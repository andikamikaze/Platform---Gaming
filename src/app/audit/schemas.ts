/*
 * Hints for the level override, read from each game's session source.
 * Games ignore saves whose `schema` does not match theirs, and they resume
 * from different progress fields (`unlocked`, `bestLevel`, `last`, ...), so a
 * fresh audit save must carry the same shape. The sources are tiny and loaded
 * on demand as raw text.
 */

const SESSION_SOURCES = import.meta.glob("../../games/*/session.ts", { query: "?raw", import: "default" });
const cache = new Map<string, SessionHints>();

export interface SessionHints {
  schema: number;
  /** Progress fields the session reads when choosing its starting level. */
  progressFields: string[];
}

const RESUME_FIELDS = new Set([
  "unlocked",
  "bestLevel",
  "maxUnlocked",
  "current",
  "last",
  "level",
  "levelIndex",
  "currentLevel",
  "selected",
  "unlockedLevel",
  "highestCleared",
]);

export async function sessionHintsFor(gameId: string): Promise<SessionHints> {
  const cached = cache.get(gameId);
  if (cached) return cached;

  const hints: SessionHints = { schema: 1, progressFields: [] };
  const loader = SESSION_SOURCES[`../../games/${gameId}/session.ts`];
  if (loader) {
    try {
      const source = (await loader()) as string;
      hints.schema = parseSchema(source) ?? 1;
      hints.progressFields = parseProgressFields(source);
    } catch {
      /* keep defaults */
    }
  }
  cache.set(gameId, hints);
  return hints;
}

/** Picks the campaign schema constant among any room/UI schemas in the file. */
export function parseSchema(source: string): number | undefined {
  const matches = [...source.matchAll(/(?:const|let)\s+([A-Z_]*SCHEMA[A-Z_]*)\s*=\s*(\d+)/g)];
  if (matches.length === 0) return undefined;
  const preferred =
    matches.find((match) => match[1] === "SCHEMA") ??
    matches.find((match) => match[1] === "PROGRESS_SCHEMA") ??
    matches[0];
  return Number(preferred?.[2]);
}

/** Progress fields referenced by the session that can hold a level number. */
export function parseProgressFields(source: string): string[] {
  const found = new Set<string>();
  for (const match of source.matchAll(/(?:progress|save\.progress)\.([A-Za-z_]\w*)/g)) {
    const field = match[1];
    if (field && RESUME_FIELDS.has(field)) found.add(field);
  }
  return [...found];
}
