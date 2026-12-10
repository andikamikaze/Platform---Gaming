/*
 * Pure Reflex Race rules: level shape, the seeded round generator, the
 * exactly-one-answer invariant and the bot duel simulation. Ported from
 * Gaming/reflex-race.js. No Phaser, no DOM: shared by levels.ts, session.ts,
 * the Phaser scene and the unit tests.
 */

export const SHAPES = ["circle", "square", "triangle", "diamond", "star"] as const;
export const SHAPE_NAMES = ["Circle", "Square", "Triangle", "Diamond", "Star"] as const;

export interface GameColor {
  id: string;
  name: string;
  hex: string;
}

/* Okabe-Ito color-blind-safe palette. Shape outlines are also distinct. */
export const COLORS: readonly GameColor[] = [
  { id: "blue", name: "Blue", hex: "#0072B2" },
  { id: "orange", name: "Orange", hex: "#E69F00" },
  { id: "green", name: "Green", hex: "#009E73" },
  { id: "pink", name: "Pink", hex: "#CC79A7" },
  { id: "red", name: "Red", hex: "#D55E00" },
];

export interface AttrSet {
  shapes: number;
  colors: number;
}

export interface BotProfile {
  reactionMs: number;
  missRate: number;
  jitter: number;
}

export interface LevelMods {
  lockoutMs: number;
  penalty: number;
  matchBias: number;
}

/** One campaign entry: the duel parameters for a level. */
export interface ReflexLevelData {
  id: number;
  name: string;
  bot: BotProfile;
  targetPoints: number;
  boardSize: number;
  attrSet: AttrSet;
  mods: LevelMods;
  timeLimitSec: number;
  /** True for generated levels 101+. */
  endless?: boolean;
}

export interface ObjectSpec {
  shape: number;
  color: number;
}

export interface CardSpec {
  shape: number;
  color: number;
}

export interface Round {
  card: CardSpec;
  objects: ObjectSpec[];
  answerIndex: number;
  isMatch: boolean;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function r3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** mulberry32 - deterministic RNG (same seed -> same round / endless level). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roundSeed(levelId: number, roundNo: number): number {
  return (Math.imul(levelId, 2654435761) ^ Math.imul(roundNo, 2246822519)) >>> 0;
}

export function shuffle<T>(list: T[], rng: () => number): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = list[i];
    const b = list[j];
    if (a !== undefined && b !== undefined) {
      list[i] = b;
      list[j] = a;
    }
  }
  return list;
}

/**
 * Round generator. `forceMatch` (true/false) is used by the tutorial and by
 * tests. Invariant: MATCH round -> exactly one object shares BOTH attributes
 * and every other object shares exactly one; NO-MATCH round -> no object
 * shares both, exactly one shares neither, every other object shares exactly
 * one.
 */
export function generateRound(def: ReflexLevelData, seed: number, forceMatch?: boolean): Round {
  const rng = mulberry32(seed >>> 0);
  const shapes = def.attrSet.shapes;
  const colors = def.attrSet.colors;
  const size = def.boardSize;
  const roll = rng();
  const isMatch = typeof forceMatch === "boolean" ? forceMatch : roll < (def.mods.matchBias ?? 0.5);
  const card: CardSpec = { shape: (rng() * shapes) | 0, color: (rng() * colors) | 0 };
  const objects: ObjectSpec[] = [];
  const push = (shape: number, color: number): void => {
    objects.push({ shape, color });
  };

  interface PoolEntry extends ObjectSpec {
    kind: "s" | "c";
  }

  if (isMatch) {
    push(card.shape, card.color);
    const pool: PoolEntry[] = [];
    for (let c = 0; c < colors; c += 1) {
      if (c !== card.color) pool.push({ shape: card.shape, color: c, kind: "s" });
    }
    for (let s = 0; s < shapes; s += 1) {
      if (s !== card.shape) pool.push({ shape: s, color: card.color, kind: "c" });
    }
    shuffle(pool, rng);
    const sameShape = pool.filter((entry) => entry.kind === "s");
    const sameColor = pool.filter((entry) => entry.kind === "c");
    let flip = rng() < 0.5;
    while (objects.length < size) {
      let pick = flip ? sameShape.pop() : sameColor.pop();
      if (!pick) pick = flip ? sameColor.pop() : sameShape.pop();
      flip = !flip;
      if (pick) {
        push(pick.shape, pick.color);
      } else {
        const source = objects[1 + ((rng() * (objects.length - 1)) | 0)] ?? objects[0] ?? card;
        objects.push({ shape: source.shape, color: source.color });
      }
    }
  } else {
    const neither: ObjectSpec[] = [];
    for (let s = 0; s < shapes; s += 1) {
      if (s === card.shape) continue;
      for (let c = 0; c < colors; c += 1) {
        if (c !== card.color) neither.push({ shape: s, color: c });
      }
    }
    const odd = neither[(rng() * neither.length) | 0] ?? {
      shape: card.shape === 0 ? 1 : 0,
      color: card.color === 0 ? 1 : 0,
    };
    push(odd.shape, odd.color);
    const pool: PoolEntry[] = [];
    for (let c = 0; c < colors; c += 1) {
      if (c !== card.color) pool.push({ shape: card.shape, color: c, kind: "s" });
    }
    for (let s = 0; s < shapes; s += 1) {
      if (s !== card.shape) pool.push({ shape: s, color: card.color, kind: "c" });
    }
    shuffle(pool, rng);
    const sameShape = pool.filter((entry) => entry.kind === "s");
    const sameColor = pool.filter((entry) => entry.kind === "c");
    let flip = rng() < 0.5;
    while (objects.length < size) {
      let pick = flip ? sameShape.pop() : sameColor.pop();
      if (!pick) pick = flip ? sameColor.pop() : sameShape.pop();
      flip = !flip;
      if (pick) {
        push(pick.shape, pick.color);
      } else {
        const source = objects[1 + ((rng() * (objects.length - 1)) | 0)] ?? objects[0] ?? card;
        objects.push({ shape: source.shape, color: source.color });
      }
    }
  }
  shuffle(objects, rng);
  const answerIndex = objects.findIndex((entry) =>
    isMatch
      ? entry.shape === card.shape && entry.color === card.color
      : entry.shape !== card.shape && entry.color !== card.color,
  );
  return { card, objects, answerIndex, isMatch };
}

/** Returns an error string when the round breaks the exactly-one-answer invariant. */
export function validateRound(round: Round | null | undefined, def: ReflexLevelData): string | null {
  if (!round) return "missing round";
  if (!(round.card.shape >= 0 && round.card.shape < def.attrSet.shapes)) return "card shape";
  if (!(round.card.color >= 0 && round.card.color < def.attrSet.colors)) return "card color";
  if (round.objects.length !== def.boardSize) return "board size";
  let both = 0;
  let one = 0;
  let neither = 0;
  for (const entry of round.objects) {
    if (!(entry.shape >= 0 && entry.shape < def.attrSet.shapes)) return "object shape";
    if (!(entry.color >= 0 && entry.color < def.attrSet.colors)) return "object color";
    const shapeMatch = entry.shape === round.card.shape;
    const colorMatch = entry.color === round.card.color;
    if (shapeMatch && colorMatch) both += 1;
    else if (shapeMatch || colorMatch) one += 1;
    else neither += 1;
  }
  if (round.isMatch) {
    if (both !== 1) return `match both=${both}`;
    if (neither !== 0) return `match neither=${neither}`;
    if (one !== def.boardSize - 1) return `match one=${one}`;
    const answer = round.objects[round.answerIndex];
    if (!answer || answer.shape !== round.card.shape || answer.color !== round.card.color) {
      return "match answer";
    }
  } else {
    if (both !== 0) return `nomatch both=${both}`;
    if (neither !== 1) return `nomatch neither=${neither}`;
    if (one !== def.boardSize - 1) return `nomatch one=${one}`;
    const answer = round.objects[round.answerIndex];
    if (!answer || answer.shape === round.card.shape || answer.color === round.card.color) {
      return "nomatch answer";
    }
  }
  return null;
}

/** One jittered bot reaction delay, inside [reactionMs*(1-jitter), reactionMs*(1+jitter)]. */
export function botDelay(def: ReflexLevelData, rng: () => number): number {
  return def.bot.reactionMs * (1 - def.bot.jitter + rng() * def.bot.jitter * 2);
}

/**
 * Reference duel simulation for fairness checks. "Perfect-ish player": 340ms
 * base + visual search cost that grows with board size and attribute count,
 * +/-15% variation. The bot uses the level's reactionMs/jitter/missRate and
 * the real lockout + penalty rules.
 */
export function playerRoundMs(def: ReflexLevelData, rng: () => number): number {
  const search = (def.boardSize - 6) * 22 + (def.attrSet.shapes + def.attrSet.colors - 7) * 25;
  return (340 + search) * (0.85 + rng() * 0.3);
}

export function simulateDuel(def: ReflexLevelData, seed: number): "player" | "bot" | "draw" {
  const rng = mulberry32(seed >>> 0);
  const scores: [number, number] = [0, 0];
  const target = def.targetPoints;
  const maxRounds = target * 4;
  let sudden = false;
  for (let round = 1; round < 500; round += 1) {
    const playerTime = playerRoundMs(def, rng);
    let botTime = 0;
    let botDone = false;
    let attempts = 0;
    while (attempts < 3) {
      botTime += def.bot.reactionMs * (1 + def.bot.jitter * (rng() * 2 - 1));
      if (botTime > def.timeLimitSec * 1000) break;
      if (rng() < def.bot.missRate) {
        botTime += def.mods.lockoutMs;
        scores[1] = Math.max(0, scores[1] - def.mods.penalty);
        attempts += 1;
        continue;
      }
      botDone = true;
      break;
    }
    const playerInTime = playerTime <= def.timeLimitSec * 1000;
    let winner = -1;
    if (botDone && botTime < playerTime) winner = 1;
    else if (playerInTime) winner = 0;
    else if (botDone) winner = 1;
    if (winner === 0) scores[0] += 1;
    else if (winner === 1) scores[1] += 1;
    if (sudden) {
      if (winner === 0) return "player";
      if (winner === 1) return "bot";
      continue;
    }
    if (scores[0] >= target) return "player";
    if (scores[1] >= target) return "bot";
    if (round >= maxRounds) {
      if (scores[0] === scores[1]) sudden = true;
      else return scores[0] > scores[1] ? "player" : "bot";
    }
  }
  return "draw";
}

export function colorOf(index: number): GameColor {
  return COLORS[clamp(Math.trunc(index), 0, COLORS.length - 1)] ?? { id: "blue", name: "Blue", hex: "#0072B2" };
}

export function shapeName(index: number): string {
  return SHAPE_NAMES[clamp(Math.trunc(index), 0, SHAPE_NAMES.length - 1)] ?? "Circle";
}

export function objectLabel(entry: ObjectSpec): string {
  return `${colorOf(entry.color).name} ${shapeName(entry.shape).toLowerCase()}`;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(def: ReflexLevelData): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1) problems.push(`Level id ${def.id} must be a positive integer.`);
  if (!def.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(def.targetPoints) || def.targetPoints < 1 || def.targetPoints > 20) {
    problems.push(`Target points ${def.targetPoints} must be an integer 1-20.`);
  }
  if (!Number.isInteger(def.boardSize) || def.boardSize < 4 || def.boardSize > 9) {
    problems.push(`Board size ${def.boardSize} must be an integer 4-9.`);
  }
  if (!Number.isInteger(def.attrSet.shapes) || def.attrSet.shapes < 2 || def.attrSet.shapes > SHAPES.length) {
    problems.push(`Shape count ${def.attrSet.shapes} must be 2-${SHAPES.length}.`);
  }
  if (!Number.isInteger(def.attrSet.colors) || def.attrSet.colors < 2 || def.attrSet.colors > COLORS.length) {
    problems.push(`Color count ${def.attrSet.colors} must be 2-${COLORS.length}.`);
  }
  if (!Number.isFinite(def.bot.reactionMs) || def.bot.reactionMs < 200 || def.bot.reactionMs > 5000) {
    problems.push(`Bot reaction ${def.bot.reactionMs}ms is out of range.`);
  }
  if (!Number.isFinite(def.bot.missRate) || def.bot.missRate < 0 || def.bot.missRate > 0.6) {
    problems.push(`Bot miss rate ${def.bot.missRate} is out of range.`);
  }
  if (!Number.isFinite(def.bot.jitter) || def.bot.jitter < 0 || def.bot.jitter > 0.5) {
    problems.push(`Bot jitter ${def.bot.jitter} is out of range.`);
  }
  if (!Number.isFinite(def.mods.lockoutMs) || def.mods.lockoutMs < 0 || def.mods.lockoutMs > 5000) {
    problems.push(`Lockout ${def.mods.lockoutMs}ms is out of range.`);
  }
  if (!Number.isFinite(def.mods.penalty) || def.mods.penalty < 0 || def.mods.penalty > 5) {
    problems.push(`Penalty ${def.mods.penalty} is out of range.`);
  }
  if (!Number.isFinite(def.mods.matchBias) || def.mods.matchBias < 0 || def.mods.matchBias > 1) {
    problems.push(`Match bias ${def.mods.matchBias} is out of range.`);
  }
  if (!Number.isFinite(def.timeLimitSec) || def.timeLimitSec < 3 || def.timeLimitSec > 60) {
    problems.push(`Time limit ${def.timeLimitSec}s is out of range.`);
  }
  if (problems.length > 0) return problems;

  for (let roundNo = 1; roundNo <= 8; roundNo += 1) {
    const seed = roundSeed(def.id, roundNo);
    for (const force of [undefined, true, false] as const) {
      const round = generateRound(def, seed, force);
      const error = validateRound(round, def);
      if (error) {
        const kind = force === undefined ? "random" : force ? "match" : "no-match";
        problems.push(`Round ${roundNo} (${kind}) is invalid: ${error}.`);
      }
    }
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid and the reference
 * "perfect-ish" player can win it for at least one sampled seed.
 */
export function isLevelSolvable(def: ReflexLevelData): boolean {
  if (levelProblems(def).length > 0) return false;
  for (const seed of [1, 2, 3, 4, 5]) {
    if (simulateDuel(def, seed) === "player") return true;
  }
  return false;
}
