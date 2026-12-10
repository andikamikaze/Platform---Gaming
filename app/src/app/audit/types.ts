export type CheckStatus = "pass" | "fail" | "skip";

export type AuditStatus = "pass" | "fail" | "partial";

export interface CheckOutcome {
  status: CheckStatus;
  detail: string;
  ms?: number;
}

export interface LevelAuditResult {
  level: number;
  logic: CheckOutcome;
  ui: CheckOutcome;
  gameplay: CheckOutcome;
}

export interface GameAuditResult {
  id: string;
  name: string;
  at: number;
  levels: LevelAuditResult[];
  status: AuditStatus;
}

export function summarizeLevels(levels: readonly LevelAuditResult[]): AuditStatus {
  const checks = levels.flatMap((level) => [level.logic, level.ui, level.gameplay]);
  const ran = checks.filter((check) => check.status !== "skip");
  if (ran.length === 0) return "partial";
  if (ran.some((check) => check.status === "fail")) return "fail";
  return ran.length === checks.length ? "pass" : "partial";
}
