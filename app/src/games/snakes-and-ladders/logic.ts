/*
 * Pure Snakes and Ladders rules, board generation and campaign helpers.
 * No Phaser, no DOM: shared by the scene, the campaign validator and tests.
 * Ported from Gaming/snakes-and-ladders.js.
 */

export const BOARD_SIDE = 10;
export const LAST_SQUARE = BOARD_SIDE * BOARD_SIDE;
export const START_SQUARE = 1;
export const DICE_FACES = 6;

export type RandomFn = () => number;

/** A ladder or snake: landing on `from` moves the token to `to`. */
export interface JumpPair {
  from: number;
  to: number;
}

export interface Board {
  ladders: JumpPair[];
  snakes: JumpPair[];
}

export type JumpKind = "ladder" | "snake";

export interface BoardJump {
  kind: JumpKind;
  to: number;
}

export interface BoardCell {
  /** 0 = bottom row, 9 = top row. */
  row: number;
  /** 0 = left column. */
  col: number;
}

export type BoardStyleKey = "classic" | "climb" | "venom" | "chaos" | "giants";

export interface BoardStyle {
  key: BoardStyleKey;
  label: string;
  ladders: number;
  snakes: number;
  minLength: number;
  maxLength: number;
}

/** Insertion order matters: endless levels cycle through this list. */
export const BOARD_STYLE_KEYS: readonly BoardStyleKey[] = [
  "classic",
  "climb",
  "venom",
  "chaos",
  "giants",
];

export const BOARD_STYLES: Record<BoardStyleKey, BoardStyle> = {
  classic: { key: "classic", label: "Classic", ladders: 6, snakes: 7, minLength: 10, maxLength: 35 },
  climb: { key: "climb", label: "Ladder Rush", ladders: 9, snakes: 4, minLength: 14, maxLength: 42 },
  venom: { key: "venom", label: "Snake Pit", ladders: 4, snakes: 9, minLength: 10, maxLength: 38 },
  chaos: { key: "chaos", label: "Chaos", ladders: 8, snakes: 8, minLength: 8, maxLength: 55 },
  giants: { key: "giants", label: "Giant Leaps", ladders: 5, snakes: 5, minLength: 30, maxLength: 70 },
};

/** The board the legacy generator falls back to when a seed cannot place jumps. */
export const CLASSIC_BOARD: Board = {
  ladders: [
    { from: 4, to: 25 },
    { from: 13, to: 46 },
    { from: 33, to: 49 },
    { from: 42, to: 63 },
    { from: 50, to: 69 },
    { from: 62, to: 81 },
    { from: 74, to: 92 },
  ],
  snakes: [
    { from: 27, to: 5 },
    { from: 40, to: 3 },
    { from: 43, to: 18 },
    { from: 54, to: 31 },
    { from: 66, to: 45 },
    { from: 76, to: 58 },
    { from: 89, to: 53 },
    { from: 99, to: 41 },
  ],
};

/** Mulberry32: the seeded RNG the legacy game used for endless boards. */
export function createSeededRandom(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function clampInt(value: number, min: number, max: number): number {
  const whole = Math.trunc(Number.isFinite(value) ? value : min);
  return Math.max(min, Math.min(max, whole));
}

/**
 * Board coordinates for a square. Square 1 is bottom-left, the numbering
 * boustrophedons upward, so square 100 is top-left.
 */
export function boardCell(square: number): BoardCell {
  const value = clampInt(square, START_SQUARE, LAST_SQUARE);
  const index = value - 1;
  const row = Math.floor(index / BOARD_SIDE);
  const rawCol = index % BOARD_SIDE;
  const col = row % 2 === 1 ? BOARD_SIDE - 1 - rawCol : rawCol;
  return { row, col };
}

/** Inverse of boardCell(). */
export function cellSquare(row: number, col: number): number {
  const r = clampInt(row, 0, BOARD_SIDE - 1);
  const c = clampInt(col, 0, BOARD_SIDE - 1);
  const rawCol = r % 2 === 1 ? BOARD_SIDE - 1 - c : c;
  return r * BOARD_SIDE + rawCol + 1;
}

export function jumpAt(board: Board, square: number): BoardJump | null {
  for (const ladder of board.ladders) {
    if (ladder.from === square) return { kind: "ladder", to: ladder.to };
  }
  for (const snake of board.snakes) {
    if (snake.from === square) return { kind: "snake", to: snake.to };
  }
  return null;
}

/**
 * Square-by-square hop path. Overshooting 100 bounces back from the finish
 * (98 + 5 -> 99, 100, 99, 98, 97), exactly like the legacy board.
 */
export function pathFor(from: number, die: number): number[] {
  const start = clampInt(from, START_SQUARE, LAST_SQUARE);
  const face = clampInt(die, 1, DICE_FACES);
  const path: number[] = [];
  if (start >= LAST_SQUARE) return path;
  const target = start + face;
  for (let square = start + 1; square <= Math.min(target, LAST_SQUARE); square += 1) {
    path.push(square);
  }
  if (target > LAST_SQUARE) {
    const end = 2 * LAST_SQUARE - target;
    for (let square = LAST_SQUARE - 1; square >= end; square -= 1) path.push(square);
  }
  return path;
}

export interface RollJump {
  kind: JumpKind;
  from: number;
  to: number;
}

export interface RollOutcome {
  from: number;
  die: number;
  path: number[];
  landing: number;
  bounced: boolean;
  jump: RollJump | null;
  /** A cheat shield blocked this snake. */
  shielded: boolean;
  final: number;
  won: boolean;
}

export interface RollOptions {
  /** Ignore snakes for this roll (offline cheat). */
  shield?: boolean;
}

/** Applies one die roll to a square, including bounce and a single ladder/snake jump. */
export function resolveRoll(board: Board, from: number, die: number, options: RollOptions = {}): RollOutcome {
  const face = clampInt(die, 1, DICE_FACES);
  const path = pathFor(from, face);
  const landing = path[path.length - 1] ?? clampInt(from, START_SQUARE, LAST_SQUARE);
  const bounced = from + face > LAST_SQUARE;
  let jump: RollJump | null = null;
  let shielded = false;
  if (landing !== LAST_SQUARE) {
    const found = jumpAt(board, landing);
    if (found) {
      if (found.kind === "snake" && options.shield) {
        shielded = true;
      } else {
        jump = { kind: found.kind, from: landing, to: found.to };
      }
    }
  }
  const final = jump ? jump.to : landing;
  return {
    from,
    die: face,
    path,
    landing,
    bounced,
    jump,
    shielded,
    final,
    won: final === LAST_SQUARE,
  };
}

/**
 * Reverse reachability from 100: which squares can still finish from here.
 * Mirrors the legacy solvable() graph (dice 1-6, bounce, one jump).
 */
export function finishReachability(board: Board): Uint8Array {
  const jump = new Map<number, number>();
  for (const ladder of board.ladders) jump.set(ladder.from, ladder.to);
  for (const snake of board.snakes) jump.set(snake.from, snake.to);
  const reverse: number[][] = Array.from({ length: LAST_SQUARE + 1 }, () => []);
  for (let square = 1; square < LAST_SQUARE; square += 1) {
    for (let die = 1; die <= DICE_FACES; die += 1) {
      let target = square + die;
      if (target > LAST_SQUARE) target = 2 * LAST_SQUARE - target;
      const resolved = target === LAST_SQUARE ? LAST_SQUARE : (jump.get(target) ?? target);
      reverse[resolved]?.push(square);
    }
  }
  const seen = new Uint8Array(LAST_SQUARE + 1);
  seen[LAST_SQUARE] = 1;
  const queue = [LAST_SQUARE];
  while (queue.length > 0) {
    const square = queue.pop();
    if (square === undefined) continue;
    for (const previous of reverse[square] ?? []) {
      if (!seen[previous]) {
        seen[previous] = 1;
        queue.push(previous);
      }
    }
  }
  return seen;
}

/** True when every square can still reach 100 (the legacy generator invariant). */
export function isSolvable(board: Board): boolean {
  const seen = finishReachability(board);
  for (let square = START_SQUARE; square < LAST_SQUARE; square += 1) {
    if (!seen[square]) return false;
  }
  return true;
}

/** True when the given square can still reach 100. */
export function canReachFinish(board: Board, from = START_SQUARE): boolean {
  return finishReachability(board)[clampInt(from, START_SQUARE, LAST_SQUARE)] === 1;
}

export interface RollHint {
  die: number;
  outcome: RollOutcome;
}

/** Best of the six faces by final square; used by the Hint control. */
export function hintRoll(board: Board, from: number, shield = false): RollHint {
  let best: RollHint | null = null;
  for (let die = 1; die <= DICE_FACES; die += 1) {
    const outcome = resolveRoll(board, from, die, { shield });
    if (!best || outcome.final > best.outcome.final) best = { die, outcome };
  }
  // die 1 always resolves, so this fallback is unreachable but keeps types honest.
  return best ?? { die: 1, outcome: resolveRoll(board, from, 1, { shield }) };
}

/**
 * Deterministic board from a seed, ported 1:1 from the legacy genBoard():
 * unique jump endpoints, no six snake heads in a row, and always solvable.
 */
export function generateBoard(seed: number, styleKey: BoardStyleKey): Board {
  const config = BOARD_STYLES[styleKey] ?? BOARD_STYLES.classic;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const random = createSeededRandom((seed + attempt * 7919) >>> 0);
    const used = new Set<number>([START_SQUARE, LAST_SQUARE]);
    const ladders: JumpPair[] = [];
    const snakes: JumpPair[] = [];
    let ok = true;

    const place = (count: number, isLadder: boolean): void => {
      for (let placedCount = 0; placedCount < count && ok; placedCount += 1) {
        let placed = false;
        for (let tries = 0; tries < 160 && !placed; tries += 1) {
          const length =
            config.minLength + Math.floor(random() * (config.maxLength - config.minLength + 1));
          let start: number;
          let end: number;
          if (isLadder) {
            start = 2 + Math.floor(random() * 87);
            end = start + length;
            if (end > 98) continue;
          } else {
            end = 2 + Math.floor(random() * 87);
            start = end + length;
            if (start > 99) continue;
          }
          if (used.has(start) || used.has(end)) continue;
          used.add(start);
          used.add(end);
          (isLadder ? ladders : snakes).push({ from: start, to: end });
          placed = true;
        }
        if (!placed) ok = false;
      }
    };

    place(config.ladders, true);
    if (ok) place(config.snakes, false);
    if (!ok) continue;

    const heads = new Set(snakes.map((snake) => snake.from));
    let run = 0;
    let blocked = false;
    for (let square = 2; square < LAST_SQUARE; square += 1) {
      run = heads.has(square) ? run + 1 : 0;
      if (run >= 6) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    if (!isSolvable({ ladders, snakes })) continue;
    return { ladders, snakes };
  }

  return {
    ladders: CLASSIC_BOARD.ladders.map((pair) => ({ ...pair })),
    snakes: CLASSIC_BOARD.snakes.map((pair) => ({ ...pair })),
  };
}
