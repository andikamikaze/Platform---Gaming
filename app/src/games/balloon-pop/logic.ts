/*
 * Pure Balloon Pop rules ported from Gaming/balloon-pop.js. No Phaser, no DOM:
 * reused by the scene, the session, the level campaign and the unit tests.
 *
 * Coordinates follow the legacy 480x640 SVG board: balloons spawn at y=690
 * (below the board) and rise with a per-size velocity until y=-70. Time is
 * expressed in milliseconds relative to the start of the turn so the whole
 * game can be replayed deterministically in tests.
 */

export const LANES = 7;
export const LIVES = 3;
/** Fixed spawn spacing inside a turn (legacy SLOT_MS). */
export const SLOT_MS = 1300;
/** Legacy accepted a pop this long after a balloon's natural life ended. */
export const POP_GRACE_MS = 300;
export const BOARD_WIDTH = 480;
export const BOARD_HEIGHT = 640;
/** Balloons spawn just below the board and leave above it. */
export const SPAWN_Y = 690;

export const COLORS = ["red", "blue", "yellow", "green", "purple"] as const;
export type BalloonColor = (typeof COLORS)[number];

export interface ColorPalette {
  readonly fill: string;
  readonly stroke: string;
  readonly soft: string;
}

/** Same palette as the legacy SVG balloons. */
export const PALETTE: Record<BalloonColor, ColorPalette> = {
  red: { fill: "#ef4444", stroke: "#b91c1c", soft: "#fee2e2" },
  blue: { fill: "#3b82f6", stroke: "#1d4ed8", soft: "#dbeafe" },
  yellow: { fill: "#fbbf24", stroke: "#b45309", soft: "#fef3c7" },
  green: { fill: "#22c55e", stroke: "#15803d", soft: "#dcfce7" },
  purple: { fill: "#a855f7", stroke: "#7e22ce", soft: "#f3e8ff" },
};

export const BALLOON_SIZES = ["S", "M", "L", "XL"] as const;
export type BalloonSize = (typeof BALLOON_SIZES)[number];
/** Balloon sizes plus the rocket kind. */
export type BalloonKind = BalloonSize | "R";

export interface SizeInfo {
  readonly radius: number;
  readonly points: number;
  readonly vy: number;
}

/** Legacy SIZES table: small balloons are worth more, rockets are worth 0. */
export const SIZES: Record<BalloonKind, SizeInfo> = {
  S: { radius: 16, points: 3, vy: 120 },
  M: { radius: 24, points: 2, vy: 100 },
  L: { radius: 32, points: 1, vy: 85 },
  XL: { radius: 40, points: 1, vy: 70 },
  R: { radius: 26, points: 0, vy: 110 },
};

/** One spawn entry from a level definition. */
export interface BalloonItem {
  lane: number;
  color?: BalloonColor;
  size?: BalloonSize;
  rocket?: boolean;
}

/** Only the level fields the rules need (keeps logic.ts free of levels.ts). */
export interface LevelRules {
  target: BalloonColor;
  /** Legacy turn timer in milliseconds. */
  timerMs: number;
  targetScore: number;
  items: readonly BalloonItem[];
}

export type PopResult = "pop" | "oops" | "boom" | "shield";
export type TurnStatus = "playing" | "won" | "lost";

export interface Balloon {
  id: number;
  lane: number;
  color: BalloonColor;
  rocket: boolean;
  size: BalloonKind;
  vy: number;
  /** Milliseconds after the turn start when the balloon appears. */
  spawnAt: number;
  /** Deterministic wobble (identical on every device). */
  amp: number;
  freq: number;
  phase: number;
  popped: boolean;
  poppedAt: number;
  result: PopResult | null;
  points: number;
}

export interface TurnState {
  levelIndex: number;
  target: BalloonColor;
  targetScore: number;
  turnMs: number;
  elapsed: number;
  balloons: Balloon[];
  score: number;
  lives: number;
  shield: boolean;
  status: TurnStatus;
  reason: string;
}

/** Horizontal center of a lane on the virtual board. */
export function laneX(lane: number): number {
  return 60 + lane * 60;
}

/** How long a balloon stays on screen: legacy 760000 / vy milliseconds. */
export function lifeMs(vy: number): number {
  return 760000 / vy;
}

export function balloonLifeMs(balloon: Pick<Balloon, "vy">): number {
  return lifeMs(balloon.vy);
}

function itemLifeMs(item: BalloonItem): number {
  const size: BalloonKind = item.rocket ? "R" : item.size ?? "M";
  return lifeMs(SIZES[size].vy);
}

export function maxItemLifeMs(items: readonly BalloonItem[]): number {
  let max = 0;
  for (const item of items) max = Math.max(max, itemLifeMs(item));
  return max;
}

/**
 * Effective turn length. The legacy campaign timer was often shorter than the
 * spawn schedule, which ended late levels before their balloons appeared. The
 * port keeps the legacy timer as a lower bound and always allows the last
 * balloon one full life, so every level can actually be played.
 */
export function turnDurationMs(level: LevelRules): number {
  const spawnEnd = Math.max(0, level.items.length - 1) * SLOT_MS;
  return Math.max(level.timerMs, spawnEnd + maxItemLifeMs(level.items) + POP_GRACE_MS);
}

/** Sum of the points the target-color balloons can award. */
export function targetPointsAvailable(level: LevelRules): number {
  let total = 0;
  for (const item of level.items) {
    if (item.rocket || item.color !== level.target || !item.size) continue;
    total += SIZES[item.size].points;
  }
  return total;
}

/** Builds a fresh turn exactly like the legacy `startTurn`. */
export function createTurn(level: LevelRules, levelIndex: number): TurnState {
  const balloons: Balloon[] = level.items.map((item, position) => {
    const id = levelIndex * 1000 + position;
    const size: BalloonKind = item.rocket ? "R" : item.size ?? "M";
    /* Rockets use a balloon color as camouflage (deterministic). */
    const color =
      item.color ?? COLORS[(id * 3 + levelIndex) % COLORS.length] ?? "red";
    return {
      id,
      lane: item.lane,
      color,
      rocket: Boolean(item.rocket),
      size,
      vy: SIZES[size].vy,
      spawnAt: position * SLOT_MS,
      amp: 6 + ((id * 7) % 9),
      freq: 0.7 + ((id * 13) % 10) / 10,
      phase: ((id * 37) % 628) / 100,
      popped: false,
      poppedAt: 0,
      result: null,
      points: 0,
    };
  });
  return {
    levelIndex,
    target: level.target,
    targetScore: level.targetScore,
    turnMs: turnDurationMs(level),
    elapsed: 0,
    balloons,
    score: 0,
    lives: LIVES,
    shield: false,
    status: "playing",
    reason: "",
  };
}

export function isBalloonActive(balloon: Balloon, elapsed: number): boolean {
  return (
    !balloon.popped &&
    elapsed >= balloon.spawnAt &&
    elapsed <= balloon.spawnAt + balloonLifeMs(balloon)
  );
}

export function isBalloonResolved(balloon: Balloon, elapsed: number): boolean {
  return balloon.popped || elapsed > balloon.spawnAt + balloonLifeMs(balloon);
}

export function balloonPosition(
  balloon: Balloon,
  elapsed: number,
): { x: number; y: number } {
  const age = Math.max(0, elapsed - balloon.spawnAt) / 1000;
  return {
    x: laneX(balloon.lane) + Math.sin(balloon.phase + balloon.freq * age) * balloon.amp,
    y: SPAWN_Y - balloon.vy * age,
  };
}

export interface PopOutcome {
  ok: boolean;
  kind: PopResult | null;
  points: number;
  balloon: Balloon | null;
}

const NO_POP: PopOutcome = { ok: false, kind: null, points: 0, balloon: null };

function settleTurn(turn: TurnState, elapsed: number): void {
  if (turn.status !== "playing") return;
  if (turn.lives <= 0) {
    turn.status = "lost";
    turn.reason = `You ran out of lives on Level ${turn.levelIndex}. Score ${turn.score}/${turn.targetScore}.`;
    return;
  }
  if (turn.score >= turn.targetScore) {
    turn.status = "won";
    turn.reason = `Level ${turn.levelIndex} clear! Score ${turn.score}/${turn.targetScore}.`;
    return;
  }
  if (elapsed >= turn.turnMs) {
    turn.status = "lost";
    turn.reason = `Time's up on Level ${turn.levelIndex}. Score ${turn.score}/${turn.targetScore}. Try again!`;
  }
}

/**
 * Pops one balloon (mutating score / lives / status) and reports what changed
 * so the view can animate it. Mirrors the legacy `applyAction("pop")`.
 */
export function popBalloon(turn: TurnState, id: number, elapsed: number): PopOutcome {
  if (turn.status !== "playing") return { ...NO_POP };
  const balloon = turn.balloons.find((entry) => entry.id === id);
  if (!balloon || balloon.popped) return { ...NO_POP };
  if (
    elapsed < balloon.spawnAt ||
    elapsed > balloon.spawnAt + balloonLifeMs(balloon) + POP_GRACE_MS
  ) {
    return { ...NO_POP };
  }

  balloon.popped = true;
  balloon.poppedAt = elapsed;
  if (balloon.rocket) {
    if (turn.shield) {
      balloon.result = "shield";
    } else {
      turn.lives = Math.max(0, turn.lives - 1);
      balloon.result = "boom";
    }
  } else if (balloon.color === turn.target) {
    balloon.points = SIZES[balloon.size].points;
    turn.score += balloon.points;
    balloon.result = "pop";
  } else {
    turn.score = Math.max(0, turn.score - 1);
    balloon.points = -1;
    balloon.result = "oops";
  }

  settleTurn(turn, elapsed);
  return { ok: true, kind: balloon.result, points: balloon.points, balloon };
}

/** Advances the turn clock and ends the turn on timeout or when all resolved. */
export function tickTurn(turn: TurnState, elapsed: number): void {
  turn.elapsed = Math.max(turn.elapsed, elapsed);
  if (turn.status !== "playing") return;
  const allDone =
    turn.balloons.length > 0 && turn.balloons.every((balloon) => isBalloonResolved(balloon, elapsed));
  if (elapsed >= turn.turnMs || allDone) settleTurn(turn, elapsed);
}

/** Highest (oldest) active balloon, optionally restricted to one lane. */
export function highestActive(
  turn: TurnState,
  elapsed: number,
  lane?: number,
): Balloon | null {
  let best: Balloon | null = null;
  let bestY = Number.POSITIVE_INFINITY;
  for (const balloon of turn.balloons) {
    if (!isBalloonActive(balloon, elapsed)) continue;
    if (lane !== undefined && balloon.lane !== lane) continue;
    const y = balloonPosition(balloon, elapsed).y;
    if (y < bestY) {
      bestY = y;
      best = balloon;
    }
  }
  return best;
}

/** Hint: the highest target-color balloon currently on screen. */
export function findHint(turn: TurnState, elapsed: number): Balloon | null {
  let best: Balloon | null = null;
  let bestY = Number.POSITIVE_INFINITY;
  for (const balloon of turn.balloons) {
    if (balloon.rocket || balloon.color !== turn.target) continue;
    if (!isBalloonActive(balloon, elapsed)) continue;
    const y = balloonPosition(balloon, elapsed).y;
    if (y < bestY) {
      bestY = y;
      best = balloon;
    }
  }
  return best;
}
