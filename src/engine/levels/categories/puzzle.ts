import type { LevelEnvelope, LevelProblem, LevelValidator } from "../types";

export interface GridBoard {
  rows: number;
  cols: number;
  /** Row-major cells. Game-specific encoding, e.g. "" for an empty cell. */
  cells: readonly string[];
}

export type PuzzleObjective =
  | { type: "clear" }
  | { type: "solve" }
  | { type: "sort" }
  | { type: "target-score"; target: number }
  | { type: "merge"; target: number };

export interface PuzzleLimits {
  moves?: number;
  timeSeconds?: number;
}

/**
 * Shared shape for every puzzle-category level. Games may extend it with
 * extra fields; the shared validator only checks the common contract.
 */
export interface PuzzleLevelData {
  board?: GridBoard;
  objective: PuzzleObjective;
  limits?: PuzzleLimits;
}

export interface PuzzleValidatorOptions<TData extends PuzzleLevelData> {
  /** Return true when the level has at least one solution. */
  solve?: (level: LevelEnvelope<TData>) => boolean;
  /** Count solutions up to `limit` for uniqueness checks. */
  countSolutions?: (level: LevelEnvelope<TData>, limit: number) => number;
}

const MAX_BOARD_SIZE = 64;
const OBJECTIVE_TYPES = new Set(["clear", "solve", "sort", "target-score", "merge"]);

export function createPuzzleValidator<TData extends PuzzleLevelData>(
  options: PuzzleValidatorOptions<TData> = {},
): LevelValidator<TData> {
  const validator: LevelValidator<TData> = {
    validate: (level) => validatePuzzleLevel(level),
  };
  if (options.solve) {
    validator.isSolvable = (level) => options.solve?.(level) ?? false;
  }
  if (options.countSolutions) {
    validator.countSolutions = (level, limit) => options.countSolutions?.(level, limit) ?? 0;
  }
  return validator;
}

/** Structural checks shared by every puzzle game. */
export function validatePuzzleLevel<TData extends PuzzleLevelData>(
  level: LevelEnvelope<TData>,
): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const data = level.data;
  if (!data || typeof data !== "object") {
    return [{ severity: "error", code: "puzzle/data", message: "Level data must be an object." }];
  }

  const objective = data.objective as { type?: string; target?: number } | undefined;
  if (!objective?.type) {
    problems.push({ severity: "error", code: "puzzle/objective", message: "Missing objective." });
  } else if (!OBJECTIVE_TYPES.has(objective.type)) {
    problems.push({
      severity: "error",
      code: "puzzle/objective-type",
      message: `Unknown objective "${objective.type}".`,
    });
  } else if (objective.type === "target-score" || objective.type === "merge") {
    const target = objective.target;
    if (!Number.isFinite(target) || (target ?? 0) <= 0) {
      problems.push({
        severity: "error",
        code: "puzzle/objective-target",
        message: `Objective "${objective.type}" needs a positive target.`,
      });
    }
  }

  const board = data.board;
  if (board) {
    if (!Number.isInteger(board.rows) || board.rows < 1 || board.rows > MAX_BOARD_SIZE) {
      problems.push({
        severity: "error",
        code: "puzzle/board-rows",
        message: `Board rows must be an integer between 1 and ${MAX_BOARD_SIZE}.`,
      });
    }
    if (!Number.isInteger(board.cols) || board.cols < 1 || board.cols > MAX_BOARD_SIZE) {
      problems.push({
        severity: "error",
        code: "puzzle/board-cols",
        message: `Board cols must be an integer between 1 and ${MAX_BOARD_SIZE}.`,
      });
    }
    if (!Array.isArray(board.cells)) {
      problems.push({ severity: "error", code: "puzzle/board-cells", message: "Board cells must be an array." });
    } else if (board.cells.length !== board.rows * board.cols) {
      problems.push({
        severity: "error",
        code: "puzzle/board-cells",
        message: `Board has ${board.cells.length} cells, expected ${board.rows * board.cols}.`,
      });
    } else if (board.cells.some((cell) => typeof cell !== "string")) {
      problems.push({
        severity: "error",
        code: "puzzle/board-cell-type",
        message: "Every board cell must be a string.",
      });
    }
  }

  if (data.limits) {
    if (data.limits.moves !== undefined && (!Number.isInteger(data.limits.moves) || data.limits.moves <= 0)) {
      problems.push({
        severity: "error",
        code: "puzzle/limit-moves",
        message: "Move limit must be a positive integer.",
      });
    }
    if (
      data.limits.timeSeconds !== undefined &&
      (!Number.isFinite(data.limits.timeSeconds) || data.limits.timeSeconds <= 0)
    ) {
      problems.push({
        severity: "error",
        code: "puzzle/limit-time",
        message: "Time limit must be a positive number of seconds.",
      });
    }
  }

  return problems;
}
