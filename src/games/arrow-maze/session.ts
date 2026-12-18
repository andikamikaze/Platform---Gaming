/*
 * Arrow-maze campaign state: board, lives, countdown, hints, cheats, score and
 * saved progress. Pure TypeScript (no Phaser), so it is testable headlessly.
 */
import type { ArrowMazeLevel } from "./levels";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  type Board,
  type FireOutcome,
  bestArrow,
  createBoard,
  fireAt,
  removeArrow,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.arrow-maze";
const SCHEMA = 1;
export const HINTS_PER_BOARD = 3;

interface Progress {
  schema: number;
  unlocked: number;
  bestScore: number;
}

export type ArrowMazePhase = "play" | "clear" | "over";
export type OverReason = "lives" | "time" | "";
export type CheatKey = "freeze" | "reveal" | "safe" | "time" | "skip";

export interface ArrowMazeCheats {
  freeze: boolean;
  reveal: boolean;
  safe: boolean;
}

export interface WinResult {
  level: number;
  score: number;
  lives: number;
  campaignComplete: boolean;
  skipped: boolean;
}

export interface LoseResult {
  level: number;
  score: number;
  reason: "lives" | "time";
}

export interface ArrowMazeEvents {
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class ArrowMazeSession {
  levelIndex = 1;
  level: ArrowMazeLevel;
  board: Board;
  lives = 3;
  hints = HINTS_PER_BOARD;
  timeLeft = 0;
  score = 0;
  phase: ArrowMazePhase = "play";
  reason: OverReason = "";
  cheats: ArrowMazeCheats = { freeze: false, reveal: false, safe: false };

  private progress: Progress;
  private lastSecond = -1;
  private readonly events: ArrowMazeEvents;
  /** True after a cheat jump; such runs never save progress or best score. */
  private practice = false;

  constructor(events: ArrowMazeEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.board = createBoard(this.level);
    this.start(this.progress.unlocked);
  }

  get best(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get over(): boolean {
    return this.phase !== "play";
  }

  get remaining(): number {
    return this.board.arrows.size;
  }

  get cheatActive(): boolean {
    return this.cheats.freeze || this.cheats.reveal || this.cheats.safe;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.board = createBoard(this.level);
    this.lives = this.level.lives;
    this.hints = HINTS_PER_BOARD;
    this.timeLeft = this.level.time;
    this.phase = "play";
    this.reason = "";
    this.lastSecond = Math.ceil(this.timeLeft);
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress or best score. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  /** Retries the current board, keeping the match score and cheat toggles. */
  restart(): void {
    this.start(this.levelIndex);
  }

  /** Back to level 1 with a fresh score and cheats. */
  restartCampaign(): void {
    this.score = 0;
    this.cheats = { freeze: false, reveal: false, safe: false };
    this.start(1);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.restartCampaign();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  tick(deltaMs: number): void {
    if (this.phase !== "play" || this.cheats.freeze) return;
    this.timeLeft = Math.max(0, this.timeLeft - Math.max(0, deltaMs) / 1000);
    const second = Math.ceil(this.timeLeft);
    if (second !== this.lastSecond) {
      this.lastSecond = second;
      this.events.onHud?.();
    }
    if (this.timeLeft <= 0) {
      this.phase = "over";
      this.reason = "time";
      this.save();
      this.events.onHud?.();
      this.events.onLose?.({ level: this.levelIndex, score: this.score, reason: "time" });
    }
  }

  fire(cell: number): FireOutcome {
    if (this.phase !== "play") return { kind: "empty" };
    const outcome = fireAt(this.board, cell);

    if (outcome.kind === "removed") {
      this.score += outcome.cells.length * 5;
      if (outcome.cleared) {
        this.score += 25;
        this.phase = "clear";
        if (!this.practice) {
          this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
          this.bumpBest();
          this.save();
        }
        this.events.onHud?.();
        this.events.onWin?.({
          level: this.levelIndex,
          score: this.score,
          lives: this.lives,
          campaignComplete: this.levelIndex === CAMPAIGN_LEVELS,
          skipped: false,
        });
        return outcome;
      }
      this.bumpBest();
    } else if (outcome.kind === "blocked" && !this.cheats.safe) {
      this.score = Math.max(0, this.score - 5);
      this.lives -= 1;
      if (this.lives <= 0) {
        this.phase = "over";
        this.reason = "lives";
        this.save();
        this.events.onHud?.();
        this.events.onLose?.({ level: this.levelIndex, score: this.score, reason: "lives" });
        return outcome;
      }
    }

    this.events.onHud?.();
    return outcome;
  }

  hint(): { id: number; cell: number } | null {
    if (this.phase !== "play" || this.hints <= 0) return null;
    const id = bestArrow(this.board);
    if (id === null) return null;
    const arrow = this.board.arrows.get(id);
    if (!arrow) return null;
    this.hints -= 1;
    this.events.onHud?.();
    return { id, cell: arrow.cells[arrow.cells.length - 1] ?? 0 };
  }

  cheat(key: CheatKey): void {
    if (this.phase !== "play") return;
    if (key === "freeze" || key === "reveal" || key === "safe") {
      this.cheats[key] = !this.cheats[key];
    } else if (key === "time") {
      this.timeLeft = Math.min(999, this.timeLeft + 30);
      this.lastSecond = Math.ceil(this.timeLeft);
    } else if (key === "skip") {
      for (const id of [...this.board.arrows.keys()]) removeArrow(this.board, id);
      this.phase = "clear";
      this.events.onHud?.();
      this.events.onWin?.({
        level: this.levelIndex,
        score: this.score,
        lives: this.lives,
        campaignComplete: false,
        skipped: true,
      });
      return;
    }
    this.events.onHud?.();
  }

  /** Cheat: pull the best (longest removable) arrow automatically. */
  fireBest(): FireOutcome {
    const id = bestArrow(this.board);
    if (id === null) return { kind: "empty" };
    const arrow = this.board.arrows.get(id);
    if (!arrow) return { kind: "empty" };
    return this.fire(arrow.cells[0] ?? 0);
  }

  private bumpBest(): void {
    if (this.practice || this.score <= this.progress.bestScore) return;
    this.progress.bestScore = this.score;
    this.save();
  }

  private save(): void {
    if (this.practice) return;
    saveProgress(this.progress);
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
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

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
