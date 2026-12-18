/*
 * Number Merge run state: board, spawn queue, score and campaign progress.
 * No Phaser, no DOM: the scene renders it and unit tests can drive it.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  type Board,
  type MergeStep,
  type SimStep,
  COLS,
  allFull,
  bestMove,
  compactBoard,
  emptyBoard,
  hashBoard,
  maxTile,
  resolveDrop,
  spawnFrom,
  stepRng,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.number-merge";
const SCHEMA = 1;
const HISTORY_LIMIT = 12;
const MAX_LEVEL = CAMPAIGN_LEVELS + 999;

export type GameMode = "campaign" | "endless";
export type Outcome = "" | "target" | "overflow" | "full";

export interface Progress {
  schema: number;
  bestScore: number;
  bestLevel: number;
}

export interface LastMove {
  c: number;
  v: number;
  r: number;
  overflow: boolean;
  merges: MergeStep[];
  chain: number;
  gained: number;
  moves: number;
}

interface HistoryEntry {
  board: Board;
  queue: number[];
  rng: number;
  spawnPtr: number;
  score: number;
  bestTile: number;
  moves: number;
}

export interface NumberMergeEvents {
  onChange?: () => void;
}

/** Campaign/endless session ported from the legacy `state` object. */
export class NumberMergeSession {
  mode: GameMode = "campaign";
  level = 1;
  board: Board = emptyBoard();
  queue: number[] = [2, 2];
  target = 128;
  score = 0;
  bestTile = 2;
  moves = 0;
  status: "playing" | "over" = "playing";
  outcome: Outcome = "";
  cheated = false;
  lastMove: LastMove | null = null;

  private progress: Progress;
  private rng = 0;
  private spawnPtr = 0;
  private witness: SimStep[] = [];
  private history: HistoryEntry[] = [];
  private readonly events: NumberMergeEvents;
  private readonly seedSource: () => number;

  constructor(events: NumberMergeEvents = {}, seedSource: () => number = () => Date.now() >>> 0) {
    this.events = events;
    this.seedSource = seedSource;
    this.progress = loadProgress();
    this.loadCampaign(this.progress.bestLevel);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get currentBlock(): number {
    return this.queue[0] ?? 2;
  }

  get upcomingBlock(): number {
    return this.queue[1] ?? 2;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get levelLabel(): string {
    if (this.mode === "endless") return "Endless";
    return this.level <= CAMPAIGN_LEVELS ? `Lv ${this.level}` : `Endless ${this.level}`;
  }

  startCampaign(level: number = this.progress.bestLevel): void {
    this.loadCampaign(level);
    this.events.onChange?.();
  }

  startEndless(seed: number = this.seedSource()): void {
    this.loadEndless(seed);
    this.events.onChange?.();
  }

  restart(): void {
    if (this.mode === "campaign") this.startCampaign(this.level);
    else this.startEndless();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startCampaign(1);
  }

  nextLevel(): void {
    if (this.mode !== "campaign") {
      this.startEndless();
      return;
    }
    this.startCampaign(Math.min(MAX_LEVEL, this.level + 1));
  }

  /** Loads a campaign level for practice; the run never saves progress. */
  cheatJump(level: number): void {
    this.loadCampaign(Math.max(1, Math.floor(level)));
    this.cheated = true;
    this.events.onChange?.();
  }

  drop(column: number): void {
    if (this.status !== "playing") return;
    const c = Math.max(0, Math.min(COLS - 1, Math.floor(column)));
    this.pushHistory();

    const value = this.currentBlock;
    const result = resolveDrop(this.board, c, value);
    this.moves += 1;

    if (result.overflow) {
      this.status = "over";
      this.outcome = "overflow";
      this.lastMove = {
        c,
        v: value,
        r: result.landing,
        overflow: true,
        merges: [],
        chain: 0,
        gained: 0,
        moves: this.moves,
      };
      this.persist();
      this.events.onChange?.();
      return;
    }

    this.board = result.board;
    this.score += result.gained;
    this.bestTile = Math.max(this.bestTile, maxTile(this.board));
    this.lastMove = {
      c,
      v: value,
      r: result.landing,
      overflow: false,
      merges: result.merges,
      chain: result.chain,
      gained: result.gained,
      moves: this.moves,
    };
    this.queue = [this.queue[1] ?? 2, this.drawSpawn()];
    this.bestTile = Math.max(this.bestTile, this.currentBlock, this.upcomingBlock);

    if (maxTile(this.board) >= this.target) {
      this.status = "over";
      this.outcome = "target";
    } else if (allFull(this.board)) {
      this.status = "over";
      this.outcome = "full";
    }
    if (this.status === "over") this.persist();
    this.events.onChange?.();
  }

  undo(): boolean {
    const entry = this.history.pop();
    if (!entry) return false;
    this.board = entry.board;
    this.queue = entry.queue;
    this.rng = entry.rng;
    this.spawnPtr = entry.spawnPtr;
    this.score = entry.score;
    this.bestTile = entry.bestTile;
    this.moves = entry.moves;
    this.status = "playing";
    this.outcome = "";
    this.lastMove = null;
    this.cheated = true;
    this.events.onChange?.();
    return true;
  }

  erase(c: number, r: number): boolean {
    if (this.status !== "playing") return false;
    const column = this.board[c];
    if (!column || !column[r]) return false;
    this.pushHistory();
    column[r] = 0;
    this.board = compactBoard(this.board);
    this.cheated = true;
    this.lastMove = null;
    this.events.onChange?.();
    return true;
  }

  setNext(value: number): boolean {
    if (value < 2 || value > 1024 || (value & (value - 1)) !== 0) return false;
    this.queue[1] = value;
    this.cheated = true;
    this.events.onChange?.();
    return true;
  }

  hint(): number | null {
    if (this.status !== "playing") return null;
    if (this.mode === "campaign") {
      const hash = hashBoard(this.board);
      for (const step of this.witness) {
        if (step.h === hash && step.v === this.currentBlock) return step.c;
      }
    }
    const move = bestMove(this.board, this.currentBlock, this.target);
    return move ? move.c : null;
  }

  private loadCampaign(level: number): void {
    const next = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
    const data = levelConfig(next);
    this.mode = "campaign";
    this.level = next;
    this.board = data.columns.map((column) => [...column]);
    this.queue = [data.queue[0], data.queue[1]];
    this.target = data.target;
    this.rng = data.seed >>> 0;
    this.spawnPtr = data.spawnPtr ?? 0;
    this.witness = data.witness ? data.witness.map((step) => ({ ...step })) : [];
    this.score = 0;
    this.moves = 0;
    this.bestTile = Math.max(maxTile(this.board), this.currentBlock, this.upcomingBlock);
    this.status = "playing";
    this.outcome = "";
    this.cheated = false;
    this.lastMove = null;
    this.history = [];
  }

  private loadEndless(seed: number): void {
    this.mode = "endless";
    this.level = 0;
    this.board = emptyBoard();
    this.witness = [];
    this.spawnPtr = 0;
    this.rng = seed >>> 0;
    this.target = 2048;
    this.score = 0;
    this.moves = 0;
    this.status = "playing";
    this.outcome = "";
    this.cheated = false;
    this.lastMove = null;
    this.history = [];
    this.queue = [this.drawSpawn(), this.drawSpawn()];
    this.bestTile = Math.max(this.currentBlock, this.upcomingBlock);
  }

  private drawSpawn(): number {
    if (this.spawnPtr < this.witness.length) {
      const step = this.witness[this.spawnPtr];
      this.spawnPtr += 1;
      if (step) return step.v;
    }
    const next = stepRng(this.rng);
    this.rng = next.s;
    return spawnFrom(next.r);
  }

  private pushHistory(): void {
    this.history.push({
      board: this.board.map((column) => [...column]),
      queue: [...this.queue],
      rng: this.rng,
      spawnPtr: this.spawnPtr,
      score: this.score,
      bestTile: this.bestTile,
      moves: this.moves,
    });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  private persist(): void {
    if (this.cheated) return;
    let changed = false;
    if (this.score > this.progress.bestScore) {
      this.progress.bestScore = this.score;
      changed = true;
    }
    if (this.outcome === "target" && this.mode === "campaign" && this.level >= this.progress.bestLevel) {
      this.progress.bestLevel = Math.min(MAX_LEVEL, this.level + 1);
      changed = true;
    }
    if (changed) saveProgress(this.progress);
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, bestScore: 0, bestLevel: 1 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      bestScore: Math.max(0, Number(raw.bestScore) || 0),
      bestLevel: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 1))),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
