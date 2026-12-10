import type { LevelCampaign, LevelEnvelope, LevelIssue, LevelValidator } from "./types";

export interface ValidateCampaignOptions {
  /** Handcrafted levels expected before the endless generator. Default 100. */
  expectedStaticLevels?: number;
  /** How many generated levels (101+) to sample. Default 10. */
  endlessSamples?: number;
  /** Require exactly one solution when the validator can count them. Default true. */
  checkUniqueSolutions?: boolean;
}

/**
 * Validates a full campaign: static levels 1-100, then sampled endless levels
 * from 101. The generator must be deterministic and every level must pass the
 * game validator (plus solver and uniqueness checks when provided).
 */
export async function validateCampaign<TData>(
  campaign: LevelCampaign<TData>,
  validator: LevelValidator<TData>,
  options: ValidateCampaignOptions = {},
): Promise<LevelIssue[]> {
  const expected = options.expectedStaticLevels ?? 100;
  const endlessSamples = options.endlessSamples ?? 10;
  const checkUnique = options.checkUniqueSolutions ?? true;
  const issues: LevelIssue[] = [];
  const ids = new Set<string>();

  if (!campaign.gameId.trim()) {
    issues.push(issue(campaign, null, "error", "campaign/game-id", "Campaign gameId is empty."));
  }

  if (campaign.levels.length !== expected) {
    issues.push(
      issue(
        campaign,
        null,
        "error",
        "campaign/size",
        `Expected ${expected} static levels, got ${campaign.levels.length}.`,
      ),
    );
  }

  for (const [position, level] of campaign.levels.entries()) {
    const expectedIndex = position + 1;
    if (level.index !== expectedIndex) {
      issues.push(
        issue(
          campaign,
          level.index,
          "error",
          "campaign/index",
          `Expected level index ${expectedIndex}, got ${level.index}.`,
        ),
      );
    }
    if (!level.id) {
      issues.push(issue(campaign, level.index, "error", "level/id", "Level id is empty."));
    } else if (ids.has(level.id)) {
      issues.push(
        issue(campaign, level.index, "error", "level/duplicate-id", `Duplicate level id "${level.id}".`),
      );
    } else {
      ids.add(level.id);
    }
    issues.push(...(await validateLevel(campaign, level, validator, checkUnique)));
  }

  for (let index = 101; index < 101 + endlessSamples; index += 1) {
    let first: LevelEnvelope<TData>;
    let second: LevelEnvelope<TData>;
    try {
      first = campaign.generate(index);
      second = campaign.generate(index);
    } catch (error) {
      issues.push(issue(campaign, index, "error", "generator/throw", messageOf(error)));
      continue;
    }

    if (JSON.stringify(first) !== JSON.stringify(second)) {
      issues.push(
        issue(
          campaign,
          index,
          "error",
          "generator/non-deterministic",
          "generate(index) returned different levels for the same index.",
        ),
      );
    }
    if (first.index !== index) {
      issues.push(
        issue(campaign, index, "error", "generator/index", `Generated level has index ${first.index}.`),
      );
    }
    if (ids.has(first.id)) {
      issues.push(
        issue(
          campaign,
          index,
          "error",
          "generator/duplicate-id",
          `Generated id "${first.id}" collides with a static level.`,
        ),
      );
    }
    issues.push(...(await validateLevel(campaign, first, validator, false)));
  }

  return issues;
}

async function validateLevel<TData>(
  campaign: LevelCampaign<TData>,
  level: LevelEnvelope<TData>,
  validator: LevelValidator<TData>,
  checkUnique: boolean,
): Promise<LevelIssue[]> {
  const issues: LevelIssue[] = [];

  if (!Number.isInteger(level.index) || level.index < 1) {
    issues.push(issue(campaign, level.index, "error", "level/index", "Level index must be a positive integer."));
  }
  if (level.difficulty !== undefined && (level.difficulty < 1 || level.difficulty > 10)) {
    issues.push(
      issue(campaign, level.index, "warning", "level/difficulty", "Difficulty should be between 1 and 10."),
    );
  }
  if (level.data === undefined || level.data === null) {
    issues.push(issue(campaign, level.index, "error", "level/data", "Level data is missing."));
    return issues;
  }

  try {
    const problems = await validator.validate(level);
    for (const problem of problems) {
      issues.push({ gameId: campaign.gameId, levelIndex: level.index, ...problem });
    }
  } catch (error) {
    issues.push(issue(campaign, level.index, "error", "level/validator-throw", messageOf(error)));
    return issues;
  }

  if (validator.isSolvable) {
    try {
      if (!(await validator.isSolvable(level))) {
        issues.push(issue(campaign, level.index, "error", "level/unsolvable", "Solver found no solution."));
      }
    } catch (error) {
      issues.push(issue(campaign, level.index, "error", "level/solver-throw", messageOf(error)));
    }
  }

  if (checkUnique && validator.countSolutions) {
    try {
      const count = await validator.countSolutions(level, 2);
      if (count !== 1) {
        issues.push(
          issue(
            campaign,
            level.index,
            "error",
            "level/not-unique",
            `Expected exactly 1 solution, counted ${count}.`,
          ),
        );
      }
    } catch (error) {
      issues.push(issue(campaign, level.index, "error", "level/counter-throw", messageOf(error)));
    }
  }

  return issues;
}

function issue(
  campaign: Pick<LevelCampaign, "gameId">,
  levelIndex: number | null,
  severity: LevelIssue["severity"],
  code: string,
  message: string,
): LevelIssue {
  return { gameId: campaign.gameId, levelIndex, severity, code, message };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function hasErrors(issues: readonly LevelIssue[]): boolean {
  return issues.some((entry) => entry.severity === "error");
}

export function formatIssues(issues: readonly LevelIssue[]): string {
  if (issues.length === 0) return "No level issues.";
  return issues
    .map(
      (entry) =>
        `[${entry.severity}] ${entry.gameId}${entry.levelIndex === null ? "" : `#${entry.levelIndex}`} ` +
        `${entry.code}: ${entry.message}`,
    )
    .join("\n");
}
