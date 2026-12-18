/*
 * Food Match Swipe campaign state: board, cascades, score, cheats and progress.
 * Rules live in logic.ts; this file is the play session around them.
 */
import {
  type Cell,
  type Move,
  type RngState,
  type TileGrid,
  SIZE,
  TYPES,
  bestMove,
  clearCells,
  createRngState,
  dealLevel,
  fallFill,
  findMatches,
  foodAt,
  generateSolvableLevel,
  gridToTiles,
  hasAnyMove,
  nextRandom,
  swapped,
} from "./logic";
import { CAMPAIGN_LEVELS, type FoodMatchLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.food-match-swipe";
const SCHEMA = 1;
const PLAY_SEED_SALT = 0x5bd1e995;

export interface FoodMatchProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
}

export interface FoodMatchResult {
  level: number;
  won: boolean;
  score: number;
  collected: number;
  goal: number;
  movesLeft: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface FoodMatchEvents {
  onHud?: () => void;
  onResult?: (result: FoodMatchResult) => void;
}

export type SwapOutcome = "ok" | "blocked" | "rejected";
export type Phase = "playing" | "resolving" | "over";

export interface CascadeStep {
  done: boolean;
  cascade: number;
  cleared: number[];
  goalGained: number;
  scoreGained: number;
}

const IDLE_STEP: CascadeStep = { done: true, cascade: 0, cleared: [], goalGained: 0, scoreGained: 0 };

/** One campaign level: 7x7 board, target treat, goal counter, moves and cheats. */
export class FoodMatchSession {
  levelIndex = 1;
  level: FoodMatchLevel;
  board: TileGrid = [];
  target = 0;
  goal = 0;
  collected = 0;
  score = 0;
  movesLeft = 0;
  phase: Phase = "playing";
  winner: "win" | "lose" | null = null;
  cascade = 0;
  unlimited = false;
  cheated = false;
  message = "";
  lastReject: { cells: [number, number][]; n: number } | null = null;

  private nextId = 1;
  private rng: RngState = createRngState(0);
  private rejectSeq = 0;
  private progress: FoodMatchProgress;
  private readonly events: FoodMatchEvents;

  constructor(events: FoodMatchEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlockedLevel(): number {
    return this.progress.unlocked;
  }

  get status(): string {
    if (this.phase === "over") return this.winner === "win" ? "Level clear" : "Out of moves";
    if (this.phase === "resolving") return "Resolving...";
    return "Your turn";
  }

  /** Loads a level and deals a deterministic, solvability-checked board. */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    const dealt = dealLevel(this.level.seed, this.level.target, this.level.goal, this.level.moves);
    const tiles = gridToTiles(dealt.grid, 1);
    this.board = tiles.board;
    this.nextId = tiles.nextId;
    this.rng = createRngState((dealt.seed ^ PLAY_SEED_SALT) >>> 0);
    this.target = this.level.target;
    this.goal = this.level.goal;
    this.collected = 0;
    this.score = 0;
    this.movesLeft = this.level.moves;
    this.phase = "playing";
    this.winner = null;
    this.cascade = 0;
    this.unlimited = false;
    this.cheated = false;
    this.lastReject = null;
    this.rejectSeq = 0;
    this.message =
      `Level ${this.levelIndex}: ${this.goal} ${foodAt(this.target).name.toLowerCase()} ` +
      `in ${this.movesLeft} moves`;
  }

  /** Loads any level for practice; the run never saves progress or best score. */
  cheatJump(index: number): void {
    this.start(index);
    this.cheated = true;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Attempts an adjacent swap; rejected swaps do not consume a move. */
  swap(r1: number, c1: number, r2: number, c2: number): SwapOutcome {
    if (this.phase !== "playing") return "blocked";
    if (![r1, c1, r2, c2].every((value) => Number.isInteger(value) && value >= 0 && value < SIZE)) {
      return "blocked";
    }
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return "blocked";
    if (!this.board[r1]?.[c1] || !this.board[r2]?.[c2]) return "blocked";

    const next = swapped(this.board, r1, c1, r2, c2);
    if (findMatches(next).length === 0) {
      this.rejectSeq += 1;
      this.lastReject = { cells: [[r1, c1], [r2, c2]], n: this.rejectSeq };
      this.message = "That swap makes no match";
      return "rejected";
    }

    if (!this.unlimited) this.movesLeft = Math.max(0, this.movesLeft - 1);
    this.board = next;
    this.phase = "resolving";
    this.cascade = 0;
    this.message = "Matching...";
    return "ok";
  }

  /** Resolves one cascade: clears matches, refills, and reports what changed. */
  resolveStep(): CascadeStep {
    if (this.phase !== "resolving") return { ...IDLE_STEP, cascade: this.cascade };

    const matches = findMatches(this.board);
    if (matches.length === 0) {
      this.finishResolve();
      return { ...IDLE_STEP, cascade: this.cascade };
    }

    this.cascade += 1;
    let goalGained = 0;
    for (const key of matches) {
      if (this.board[Math.floor(key / SIZE)]?.[key % SIZE]?.t === this.target) goalGained += 1;
    }
    const scoreGained = matches.length * 10 * this.cascade;
    this.collected += goalGained;
    this.score += scoreGained;
    this.board = clearCells(this.board, matches);
    this.board = fallFill(this.board, () => ({
      t: Math.floor(nextRandom(this.rng) * TYPES),
      id: this.nextId++,
    }));
    this.message =
      this.cascade > 1
        ? `Combo x${this.cascade} · ${matches.length} cleared`
        : `${matches.length} cleared${goalGained ? ` · ${goalGained} goal` : ""}`;

    return { done: false, cascade: this.cascade, cleared: matches, goalGained, scoreGained };
  }

  private finishResolve(): void {
    if (this.collected >= this.goal) {
      this.finish(true);
      return;
    }
    if (this.movesLeft <= 0) {
      this.finish(false);
      return;
    }
    if (!hasAnyMove(this.board)) this.reshuffle();
    this.phase = "playing";
    if (!this.message.startsWith("Combo")) this.message = "Keep matching!";
  }

  private finish(won: boolean): void {
    this.phase = "over";
    this.winner = won ? "win" : "lose";
    this.message = won ? "Level clear!" : "Out of moves";

    let best = false;
    if (!this.cheated) {
      if (this.score > this.progress.bestScore) {
        this.progress.bestScore = this.score;
        best = true;
      }
      if (won) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(CAMPAIGN_LEVELS + 9999, this.levelIndex + 1),
        );
      }
      saveProgress(this.progress);
    }

    this.events.onResult?.({
      level: this.levelIndex,
      won,
      score: this.score,
      collected: this.collected,
      goal: this.goal,
      movesLeft: this.movesLeft,
      best,
      cheated: this.cheated,
      campaignComplete: won && !this.cheated && this.levelIndex >= CAMPAIGN_LEVELS,
    });
  }

  /* --------------------------------- cheats -------------------------------- */

  addMoves(count = 5): void {
    if (this.phase === "over") return;
    this.cheated = true;
    this.movesLeft += count;
    this.message = `Cheat: +${count} moves`;
  }

  addGoal(count = 5): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    this.collected += count;
    this.message = `Cheat: +${count} goal treats`;
    if (this.collected >= this.goal) this.finish(true);
  }

  toggleUnlimited(): boolean {
    if (this.phase === "over") return this.unlimited;
    this.cheated = true;
    this.unlimited = !this.unlimited;
    this.message = `Cheat: unlimited moves ${this.unlimited ? "on" : "off"}`;
    return this.unlimited;
  }

  shuffleCheat(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    this.reshuffle();
  }

  winCheat(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    this.collected = Math.max(this.collected, this.goal);
    this.finish(true);
  }

  /** Highlights the best adjacent swap for the goal treat. */
  hint(): Move | null {
    if (this.phase !== "playing") return null;
    return bestMove(this.board, this.target, () => nextRandom(this.rng));
  }

  /** Reshuffles the live tiles; deals a fresh solvable board if that fails. */
  reshuffle(): void {
    const flat: Cell[] = [];
    for (const row of this.board) for (const cell of row) flat.push(cell);

    for (let tries = 0; tries < 60; tries += 1) {
      for (let i = flat.length - 1; i > 0; i -= 1) {
        const j = Math.floor(nextRandom(this.rng) * (i + 1));
        const a = flat[i];
        const b = flat[j];
        if (a === undefined || b === undefined) continue;
        flat[i] = b;
        flat[j] = a;
      }
      const next: TileGrid = [];
      for (let r = 0; r < SIZE; r += 1) next.push(flat.slice(r * SIZE, r * SIZE + SIZE));
      if (findMatches(next).length === 0 && hasAnyMove(next)) {
        this.board = next;
        this.message = "No moves · treats reshuffled";
        return;
      }
    }

    const seed = Math.floor(nextRandom(this.rng) * 0x7fffffff) >>> 0;
    const grid = generateSolvableLevel(seed, this.target, this.goal, Math.max(1, this.movesLeft));
    const tiles = gridToTiles(grid, this.nextId);
    this.board = tiles.board;
    this.nextId = tiles.nextId;
    this.message = "No moves · fresh board dealt";
  }
}

function freshProgress(): FoodMatchProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0 };
}

function loadProgress(): FoodMatchProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<FoodMatchProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: FoodMatchProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
