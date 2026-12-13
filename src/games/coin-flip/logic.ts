/*
 * Pure Coin Flip rules, ported from Gaming/coin-flip.js. No Phaser, no DOM:
 * the scene, the session, the campaign tests and the level generator all share
 * this module.
 *
 * Legacy rules kept 1:1: two seats race to `target` correct calls, each seat
 * has its own flip budget (`batasRonde + modalAwal`), turns alternate, the
 * coin stream is a seeded mulberry32 keyed by the level seed and the cheats
 * (peek, rig, lucky, jinx, +4 flips, instant win) mutate the live seat.
 */

export type Face = "heads" | "tails";
export type Seat = 0 | 1;
export type Phase = "call" | "flipping" | "over";
export type Winner = Seat | "draw" | null;
export type CheatKey = "peek" | "rig" | "lucky" | "jinx" | "flips" | "win";

export const FACES: readonly Face[] = ["heads", "tails"];
export const DEFAULT_TARGET = 8;
export const DEFAULT_MAX_FLIPS = 12;

export function isFace(value: unknown): value is Face {
  return value === "heads" || value === "tails";
}

export function opposite(face: Face): Face {
  return face === "heads" ? "tails" : "heads";
}

/** mulberry32, byte-for-byte the legacy seeded generator. */
export function makeRng(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollFace(rng: () => number): Face {
  return rng() < 0.5 ? "heads" : "tails";
}

/* ------------------------------- level data ------------------------------- */

/** One campaign scenario, the legacy LEVELS entry shape. */
export interface CoinLevel {
  /** Legacy numeric id (1-based). */
  id: number;
  /** Extra flips added on top of the round budget (legacy modalAwal). */
  modalAwal: number;
  /** Correct calls needed to win the level. */
  target: number;
  /** Base flip budget per seat (legacy batasRonde). */
  batasRonde: number;
  /** Seed of the level's coin stream. */
  seed: number;
  /** Legacy scripted event hook, kept for parity; the legacy rules never read it. */
  scriptEvent: "bonus-flip" | null;
}

export function targetOf(level: CoinLevel): number {
  return Math.max(1, level.target | 0) || DEFAULT_TARGET;
}

export function budgetOf(level: CoinLevel): number {
  const target = targetOf(level);
  const raw = (level.batasRonde | 0) + (level.modalAwal | 0);
  return Math.max(target, raw || DEFAULT_MAX_FLIPS);
}

/** Structural check used by levels.test.ts through validateCampaign. */
export function levelProblem(level: CoinLevel): string | null {
  if (!Number.isInteger(level.id) || level.id < 1) {
    return `Level id must be a positive integer, got ${String(level.id)}.`;
  }
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 15) {
    return `Target must be an integer 1-15, got ${String(level.target)}.`;
  }
  if (!Number.isInteger(level.batasRonde) || level.batasRonde < level.target) {
    return `Round budget ${String(level.batasRonde)} cannot cover target ${String(level.target)}.`;
  }
  if (level.modalAwal !== 0 && level.modalAwal !== 1) {
    return `modalAwal must be 0 or 1, got ${String(level.modalAwal)}.`;
  }
  if (!Number.isInteger(level.seed) || level.seed <= 0) {
    return `Seed must be a positive integer, got ${String(level.seed)}.`;
  }
  if (level.scriptEvent !== null && level.scriptEvent !== "bonus-flip") {
    return `Unknown scriptEvent ${String(level.scriptEvent)}.`;
  }
  return null;
}

/* --------------------------------- match ---------------------------------- */

export interface SeatState {
  correct: number;
  used: number;
  streak: number;
  best: number;
  budget: number;
  history: boolean[];
  /** Next outcome of this seat's coin stream. */
  next: Face;
  rig: boolean;
  lucky: boolean;
  jinx: boolean;
  peek: boolean;
}

export interface PendingFlip {
  seat: Seat;
  call: Face;
  outcome: Face;
}

export interface FlipResult {
  seat: Seat;
  call: Face;
  outcome: Face;
  hit: boolean;
}

export interface CoinMatchOptions {
  /** Seat that flips first. Defaults to the human seat (0). */
  first?: Seat;
  /** Independent seed for the bot's calls; defaults to the level seed. */
  botSeed?: number;
}

/**
 * One level in progress: the legacy `state` object plus the pure rules.
 * The coin stream is per level, so a retry replays the same sequence.
 */
export class CoinMatch {
  readonly level: CoinLevel;
  readonly target: number;
  readonly first: Seat;
  readonly seats: [SeatState, SeatState];
  phase: Phase = "call";
  turn: Seat;
  winner: Winner = null;
  pending: PendingFlip | null = null;
  lastResult: FlipResult | null = null;
  seq = 0;

  private readonly coinRng: () => number;
  private readonly botRng: () => number;

  constructor(level: CoinLevel, options: CoinMatchOptions = {}) {
    this.level = level;
    this.target = targetOf(level);
    this.first = options.first ?? 0;
    this.turn = this.first;
    this.coinRng = makeRng(level.seed);
    this.botRng = makeRng(((options.botSeed ?? level.seed) ^ 0x9e3779b9) >>> 0);

    const budget = budgetOf(level);
    const makeSeat = (): SeatState => ({
      correct: 0,
      used: 0,
      streak: 0,
      best: 0,
      budget,
      history: [],
      next: rollFace(this.coinRng),
      rig: false,
      lucky: false,
      jinx: false,
      peek: false,
    });
    this.seats = [makeSeat(), makeSeat()];
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get won(): boolean {
    return this.winner === 0;
  }

  remaining(seat: Seat): number {
    const state = this.seats[seat];
    return Math.max(0, state.budget - state.used);
  }

  canCall(seat: Seat): boolean {
    return this.phase === "call" && this.turn === seat && this.seats[seat].used < this.seats[seat].budget;
  }

  /** Legacy computeOutcome: lucky/rig force a hit, jinx forces a miss. */
  computeOutcome(seat: Seat, call: Face): Face {
    const state = this.seats[seat];
    if (state.lucky || state.rig) return call;
    if (state.jinx) return opposite(call);
    return state.next;
  }

  call(seat: Seat, call: Face): boolean {
    if (!isFace(call) || !this.canCall(seat)) return false;
    this.pending = { seat, call, outcome: this.computeOutcome(seat, call) };
    this.seq += 1;
    this.phase = "flipping";
    return true;
  }

  /** Legacy resolvePending: scores the flip, rerolls, then decides turn/winner. */
  resolve(): FlipResult | null {
    const pending = this.pending;
    if (!pending || this.phase !== "flipping") return null;

    const seat = this.seats[pending.seat];
    const hit = pending.call === pending.outcome;
    seat.used += 1;
    seat.history.push(hit);
    if (hit) {
      seat.correct += 1;
      seat.streak += 1;
      if (seat.streak > seat.best) seat.best = seat.streak;
    } else {
      seat.streak = 0;
    }
    seat.rig = false;
    seat.peek = false;
    seat.next = rollFace(this.coinRng);

    const result: FlipResult = {
      seat: pending.seat,
      call: pending.call,
      outcome: pending.outcome,
      hit,
    };
    this.lastResult = result;
    this.pending = null;

    if (seat.correct >= this.target) {
      this.winner = pending.seat;
      this.phase = "over";
      return result;
    }

    const [a, b] = this.seats;
    const aOut = a.used >= a.budget;
    const bOut = b.used >= b.budget;
    if (aOut && bOut) {
      this.winner = a.correct > b.correct ? 0 : b.correct > a.correct ? 1 : "draw";
      this.phase = "over";
      return result;
    }

    const other: Seat = pending.seat === 0 ? 1 : 0;
    const otherOut = this.seats[other].used >= this.seats[other].budget;
    this.turn = otherOut ? pending.seat : other;
    this.phase = "call";
    return result;
  }

  /** The bot's call from its own deterministic stream (legacy used Math.random). */
  botCall(): Face {
    return rollFace(this.botRng);
  }

  cheat(seat: Seat, key: CheatKey): boolean {
    if (this.phase === "flipping") return false;
    const state = this.seats[seat];
    switch (key) {
      case "peek":
        state.peek = true;
        return true;
      case "rig":
        state.rig = true;
        return true;
      case "lucky":
        state.lucky = !state.lucky;
        return true;
      case "jinx":
        this.seats[1].jinx = !this.seats[1].jinx;
        return true;
      case "flips":
        state.budget += 4;
        return true;
      case "win":
        state.correct = this.target;
        this.winner = seat;
        this.phase = "over";
        return true;
      default:
        return false;
    }
  }
}

/** Hint for the human seat: the next outcome of their coin stream. */
export function hintFor(match: CoinMatch): Face | null {
  return match.canCall(0) ? match.seats[0].next : null;
}

/**
 * Solvability evidence: a perfect reader calls the next outcome every turn,
 * so with a budget that covers the target the human always wins. The bot
 * uses its real deterministic policy so a bad level shape still fails.
 */
export function simulatePerfectLevel(level: CoinLevel, options: CoinMatchOptions = {}): boolean {
  const match = new CoinMatch(level, options);
  for (let step = 0; step < 500 && match.phase !== "over"; step += 1) {
    const seat = match.turn;
    const call = seat === 0 ? match.seats[0].next : match.botCall();
    if (!match.call(seat, call)) return false;
    match.resolve();
  }
  return match.winner === 0;
}
