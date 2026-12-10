/** A single playable level. `index` is 1-based. */
export interface LevelEnvelope<TData = unknown> {
  id: string;
  index: number;
  /** Optional 1-10 difficulty used for progression curves. */
  difficulty?: number;
  data: TData;
}

/** Exactly 100 handcrafted levels plus a deterministic generator for 101+. */
export interface LevelCampaign<TData = unknown> {
  gameId: string;
  levels: readonly LevelEnvelope<TData>[];
  generate(index: number): LevelEnvelope<TData>;
}

export type IssueSeverity = "error" | "warning";

export interface LevelProblem {
  severity: IssueSeverity;
  code: string;
  message: string;
}

export interface LevelIssue extends LevelProblem {
  gameId: string;
  levelIndex: number | null;
}

/**
 * Game-specific validation hooks. The campaign harness adds bookkeeping
 * (ids, indexes, determinism) around them.
 */
export interface LevelValidator<TData = unknown> {
  validate(level: LevelEnvelope<TData>): LevelProblem[] | Promise<LevelProblem[]>;
  /** Return true when the level has at least one solution. */
  isSolvable?(level: LevelEnvelope<TData>): boolean | Promise<boolean>;
  /** Count solutions up to `limit`; the harness expects exactly 1 for static levels. */
  countSolutions?(level: LevelEnvelope<TData>, limit: number): number | Promise<number>;
}
