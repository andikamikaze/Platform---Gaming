export type CheckStatus = "pass" | "fail" | "skip";

export type AuditStatus = "pass" | "fail" | "partial";

export type AuditLogScope = "mount" | "menu" | "logic" | "ui" | "gameplay" | "win" | "lose" | "error";

export interface AuditLogLine {
  at: number;
  scope: AuditLogScope;
  status?: CheckStatus;
  text: string;
}

/** Appends one line to a card's live log. */
export type AuditLogFn = (scope: AuditLogScope, text: string, status?: CheckStatus) => void;

export interface CheckOutcome {
  status: CheckStatus;
  detail: string;
  ms?: number;
}

export interface LevelAuditResult {
  level: number;
  /** Shared main menu is present and its primary action starts the game. */
  menu?: CheckOutcome;
  logic: CheckOutcome;
  ui: CheckOutcome;
  gameplay: CheckOutcome;
  /** Result of the active "can I win" probe (level 1 by default). */
  win?: CheckOutcome;
  /** Result of the passive "can I lose" probe (level 1 by default). */
  lose?: CheckOutcome;
  log?: AuditLogLine[];
}

export interface GameAuditResult {
  id: string;
  name: string;
  at: number;
  levels: LevelAuditResult[];
  status: AuditStatus;
}

export function summarizeLevels(levels: readonly LevelAuditResult[]): AuditStatus {
  const checks = levels.flatMap((level) => [
    ...(level.menu ? [level.menu] : []),
    level.logic,
    level.ui,
    level.gameplay,
    ...(level.win ? [level.win] : []),
    ...(level.lose ? [level.lose] : []),
  ]);
  const ran = checks.filter((check) => check.status !== "skip");
  if (ran.length === 0) return "partial";
  if (ran.some((check) => check.status === "fail")) return "fail";
  return ran.length === checks.length ? "pass" : "partial";
}
