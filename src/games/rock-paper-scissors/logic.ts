/*
 * Pure Rock Paper Scissors rules and machine AI, ported from
 * Gaming/rock-paper-scissors.js. No Phaser, no DOM: reused by the scene,
 * the session, the campaign tests and the level generator.
 *
 * The legacy AI is a deterministic pattern engine: every throw is derived
 * from a seeded mulberry32 stream keyed by level, round and both scores, so
 * the same match state always produces the same machine move.
 */

export const MOVES = ["rock", "paper", "scissors"] as const;
export type Move = (typeof MOVES)[number];

export const LABEL: Record<Move, string> = {
  rock: "Rock",
  paper: "Paper",
  scissors: "Scissors",
};

/** The move each throw beats. */
export const BEATS: Record<Move, Move> = {
  rock: "scissors",
  paper: "rock",
  scissors: "paper",
};

/** The move that loses to a given throw (used by the rig cheat). */
export const LOSER: Record<Move, Move> = {
  rock: "scissors",
  paper: "rock",
  scissors: "paper",
};

/** The move that beats a given throw. */
export const COUNTER: Record<Move, Move> = {
  rock: "paper",
  paper: "scissors",
  scissors: "rock",
};

export type ReactMode = "counter-last" | "copy-last" | "lose-last" | "counter-favorite";

export type AiPattern =
  | { type: "random" }
  | { type: "sequence"; moves: Move[] }
  | { type: "favorite"; move: Move; weight: number }
  | { type: "weighted"; rock: number; paper: number; scissors: number }
  | { type: "react"; mode: ReactMode }
  | { type: "adaptive" }
  | { type: "mixed"; modes: AiPattern[] };

export type PlayerCounts = Record<Move, number>;

export interface AiContext {
  levelNum: number;
  round: number;
  youWins: number;
  foeWins: number;
  lastPlayer: Move | null;
  playerCounts: PlayerCounts;
  playerFavorite?: Move | null;
}

/** Returns 1 when a beats b, -1 when b beats a and 0 for a tie. */
export function judge(a: Move, b: Move): -1 | 0 | 1 {
  if (a === b) return 0;
  return BEATS[a] === b ? 1 : -1;
}

export function isMove(value: unknown): value is Move {
  return value === "rock" || value === "paper" || value === "scissors";
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** mulberry32, byte-for-byte the legacy seeded generator. */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWeighted(rng: () => number, weights: Record<Move, number>): Move {
  const total = MOVES.reduce((sum, move) => sum + Math.max(0, Number(weights[move]) || 0), 0) || 1;
  let roll = rng() * total;
  for (const move of MOVES) {
    roll -= Math.max(0, Number(weights[move]) || 0);
    if (roll < 0) return move;
  }
  return "scissors";
}

function randomMove(rng: () => number): Move {
  return MOVES[Math.floor(rng() * MOVES.length)] ?? "rock";
}

/**
 * Legacy machine brain: resolves the pattern for the current match context.
 * Deterministic for a given context (the RNG seed only uses match state).
 */
export function aiMoveFromPattern(pattern: AiPattern, ctx: AiContext): Move {
  const rng = mulberry32(
    (ctx.levelNum * 1103515245 + ctx.round * 1013904223 + ctx.youWins * 97 + ctx.foeWins * 131) >>> 0,
  );
  const lastPlayer = ctx.lastPlayer ?? null;
  const counts = ctx.playerCounts ?? { rock: 0, paper: 0, scissors: 0 };

  const resolve = (current: AiPattern): Move => {
    switch (current.type) {
      case "random":
        return randomMove(rng);
      case "sequence": {
        const sequence = current.moves.length > 0 ? current.moves : [...MOVES];
        const move = sequence[ctx.round % sequence.length];
        return isMove(move) ? move : randomMove(rng);
      }
      case "favorite": {
        const favorite = isMove(current.move) ? current.move : "rock";
        const weight = clamp(Number(current.weight) || 0.7, 0, 1);
        return rng() < weight ? favorite : randomMove(rng);
      }
      case "weighted":
        return pickWeighted(rng, current);
      case "react": {
        if (!lastPlayer) return randomMove(rng);
        if (current.mode === "counter-last") return COUNTER[lastPlayer];
        if (current.mode === "copy-last") return lastPlayer;
        if (current.mode === "lose-last") return BEATS[lastPlayer];
        if (current.mode === "counter-favorite") {
          const favorite = ctx.playerFavorite ?? lastPlayer;
          return COUNTER[favorite];
        }
        return randomMove(rng);
      }
      case "adaptive": {
        const entries = MOVES.map((move) => [move, counts[move] || 0] as const).sort(
          (a, b) => b[1] - a[1],
        );
        const top = entries[0];
        if (!top || top[1] === 0) return randomMove(rng);
        const tied = entries.filter((entry) => entry[1] === top[1]).map((entry) => entry[0]);
        const predicted = tied[Math.floor(rng() * tied.length)] ?? top[0];
        return COUNTER[predicted];
      }
      case "mixed": {
        const modes = current.modes.length > 0 ? current.modes : [{ type: "random" } as const];
        const mode = modes[ctx.round % modes.length] ?? { type: "random" };
        return resolve(mode);
      }
    }
  };

  const move = resolve(pattern);
  return isMove(move) ? move : "rock";
}

/** Highest move count a level's adaptive brain can observe. */
export function favoriteOf(counts: PlayerCounts): Move | null {
  let best: Move | null = null;
  for (const move of MOVES) {
    if (best === null || counts[move] > counts[best]) best = move;
  }
  return best;
}

/**
 * Solvability evidence for a level: a perfect reader counters every planned
 * throw and therefore reaches the target first. Deterministic patterns mean
 * the machine's next throw is always knowable, so this must succeed.
 */
export function simulatePerfectMatch(
  level: { target: number; pattern: AiPattern },
  levelNum: number,
): boolean {
  if (!Number.isInteger(level.target) || level.target < 1) return false;
  const counts: PlayerCounts = { rock: 0, paper: 0, scissors: 0 };
  let lastPlayer: Move | null = null;
  let you = 0;
  let foe = 0;
  for (let round = 0; round < 1000; round += 1) {
    const ai = aiMoveFromPattern(level.pattern, {
      levelNum,
      round,
      youWins: you,
      foeWins: foe,
      lastPlayer,
      playerCounts: { ...counts },
      playerFavorite: favoriteOf(counts),
    });
    const player = COUNTER[ai];
    counts[player] += 1;
    lastPlayer = player;
    // COUNTER always beats the machine's throw, so only the player can score.
    you += 1;
    if (you >= level.target) return true;
    if (foe >= level.target) return false;
  }
  return false;
}

/** Structural check for serialisable level patterns (used by the validator). */
export function patternProblem(value: unknown): string | null {
  if (!value || typeof value !== "object") return "Pattern must be an object.";
  const type = (value as { type?: unknown }).type;
  if (type === "random" || type === "adaptive") return null;
  if (type === "sequence") {
    const moves = (value as { moves?: unknown }).moves;
    if (!Array.isArray(moves) || moves.length === 0) return "Sequence needs at least one move.";
    for (const move of moves) {
      if (!isMove(move)) return `Sequence has an invalid move: ${String(move)}.`;
    }
    return null;
  }
  if (type === "favorite") {
    const record = value as { move?: unknown; weight?: unknown };
    if (!isMove(record.move)) return `Favorite has an invalid move: ${String(record.move)}.`;
    const weight = Number(record.weight);
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
      return `Favorite weight must be 0-1, got ${String(record.weight)}.`;
    }
    return null;
  }
  if (type === "weighted") {
    const record = value as { rock?: unknown; paper?: unknown; scissors?: unknown };
    let total = 0;
    for (const move of MOVES) {
      const weight = Number(record[move]);
      if (!Number.isFinite(weight) || weight < 0) {
        return `Weighted ${move} must be a non-negative number.`;
      }
      total += weight;
    }
    if (total <= 0) return "Weighted pattern needs a positive total weight.";
    return null;
  }
  if (type === "react") {
    const mode = (value as { mode?: unknown }).mode;
    if (mode !== "counter-last" && mode !== "copy-last" && mode !== "lose-last" && mode !== "counter-favorite") {
      return `Unknown react mode: ${String(mode)}.`;
    }
    return null;
  }
  if (type === "mixed") {
    const modes = (value as { modes?: unknown }).modes;
    if (!Array.isArray(modes) || modes.length === 0) return "Mixed pattern needs at least one mode.";
    for (const [index, mode] of modes.entries()) {
      const problem = patternProblem(mode);
      if (problem) return `Mixed mode ${index + 1}: ${problem}`;
    }
    return null;
  }
  return `Unknown pattern type: ${String(type)}.`;
}
