import { GAMES } from "../data/games.generated";
import statuses from "./migration-status.generated.json";

export type MigrationStatus = "legacy" | "migrated" | "broken";

interface StatusEntry {
  status: Exclude<MigrationStatus, "legacy">;
  verifiedAt: string;
  checks: Record<string, boolean | null>;
}

/*
 * Written by tools/verify-game.mjs. Never edit this file by hand: run
 * `npm run verify:game -- <id>` instead.
 */
const STATUS = statuses as Record<string, StatusEntry>;

export function migrationStatus(id: string): MigrationStatus {
  return STATUS[id]?.status ?? "legacy";
}

export function migrationVerifiedAt(id: string): string | null {
  return STATUS[id]?.verifiedAt ?? null;
}

export function migrationCounts(): Record<MigrationStatus, number> {
  const counts: Record<MigrationStatus, number> = { legacy: 0, migrated: 0, broken: 0 };
  for (const game of GAMES) counts[migrationStatus(game.id)] += 1;
  return counts;
}
