/*
 * Campaign state for water-sort: board, moves, undo history, clock, score,
 * cheats and saved progress. Pure TypeScript (no Phaser), so it is testable.
 */
import type { WaterSortLevel } from "./levels";
import { levelConfig } from "./levels";
import {
  CAP,
  applyPour,
  bottleDone,
  hasLegalMove,
  isSolved,
  pourAmount,
  solve,
  type Bottles,
  type PourMove,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.water-sort";
const SCHEMA = 1;

export interface LevelBest {
  moves: number;
  timeSec: number;
  score: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, LevelBest>;
}

export type WaterSortPhase = "playing" | "won" | "stuck";

export interface WinResult {
  level: number;
  moves: number;
  par: number;
  timeSec: number;
  score: number;
  best: boolean;
  cheated: boolean;
}

export interface WaterSortEvents {
  onWin?: (result: WinResult) => void;
  onStuck?: () => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class WaterSortSession {
  levelIndex = 1;
  level: WaterSortLevel;
  bottles: Bottles = [];
  moves = 0;
  history: PourMove[] = [];
  cheated = false;
  extraEmpties = 0;
  phase: WaterSortPhase = "playing";

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private readonly events: WaterSortEvents;
  private readonly now: () => number;
  private practice = false;

  constructor(events: WaterSortEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get score(): number {
    return Math.max(0, 1000 + this.level.colors * 150 - this.moves * 8 - this.timeSec * 3);
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  /** Highest level reached, shown in the BEST chip like the legacy game. */
  get bestLevel(): number {
    return Math.max(0, this.progress.unlocked - 1);
  }

  get solvedBottles(): number {
    return this.bottles.filter((bottle) => bottle.length === CAP && bottleDone(bottle)).length;
  }

  get canUndo(): boolean {
    return (this.phase === "playing" || this.phase === "stuck") && this.history.length > 0;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.bottles = this.level.bottles.map((bottle) => [...bottle]);
    this.moves = 0;
    this.history = [];
    this.cheated = false;
    this.extraEmpties = 0;
    this.phase = "playing";
    this.startedAt = null;
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  tick(): void {
    if (this.startedAt === null || this.phase === "won" || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  pause(paused: boolean): void {
    const stamp = this.now();
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = stamp;
      return;
    }
    if (this.pausedAt === null) return;
    if (this.startedAt !== null) this.startedAt += stamp - this.pausedAt;
    this.pausedAt = null;
  }

  /** Pours `s` into `d`; returns the applied move or null when illegal. */
  pour(s: number, d: number, options: { cheat?: boolean } = {}): PourMove | null {
    if (this.phase !== "playing") return null;
    const n = pourAmount(this.bottles, s, d);
    if (n === 0) return null;
    if (options.cheat) this.cheated = true;
    this.bottles = applyPour(this.bottles, s, d, n);
    this.moves += 1;
    this.history.push({ s, d, n });
    this.ensureClock();
    if (isSolved(this.bottles)) {
      this.finish();
    } else if (!hasLegalMove(this.bottles)) {
      this.phase = "stuck";
      this.events.onHud?.();
      this.events.onStuck?.();
    } else {
      this.events.onHud?.();
    }
    return { s, d, n };
  }

  undo(): boolean {
    if (!this.canUndo) return false;
    const move = this.history.pop();
    if (!move) return false;
    this.bottles = applyPour(this.bottles, move.d, move.s, move.n);
    this.moves = Math.max(0, this.moves - 1);
    this.phase = "playing";
    this.events.onHud?.();
    return true;
  }

  markCheated(): void {
    if (this.phase !== "won") this.cheated = true;
  }

  /** Solver's next move, highlighted by the hint cheat. */
  hint(): PourMove | null {
    if (this.phase !== "playing") return null;
    const path = solve(this.bottles);
    const move = path?.[0];
    if (!move) return null;
    this.cheated = true;
    return move;
  }

  /** Plays one correct move (cheat). */
  solveStep(): PourMove | null {
    if (this.phase !== "playing") return null;
    const path = solve(this.bottles);
    const move = path?.[0];
    if (!move) return null;
    this.cheated = true;
    return this.pour(move.s, move.d, { cheat: true });
  }

  /** Cheat: add one more empty bottle (max two per level). */
  addEmptyBottle(): boolean {
    if (this.phase !== "playing" || this.extraEmpties >= 2) return false;
    this.bottles.push([]);
    this.extraEmpties += 1;
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Cheat: consolidate one color into a single bottle. Returns a status line. */
  tidyColor(): string {
    if (this.phase !== "playing") return "Tidy is only available while playing";
    const bottles = this.bottles;
    let pick = -1;
    let target = -1;
    let bestCount = 0;

    for (let color = 0; color < this.level.colors; color += 1) {
      if (bottles.some((bottle) => bottle.length === CAP && bottle.every((v) => v === color))) continue;
      let candidate = -1;
      let count = 0;
      for (let i = 0; i < bottles.length; i += 1) {
        const bottle = bottles[i];
        if (!bottle) continue;
        if (
          bottle.length > 0 &&
          bottle.length < CAP &&
          bottle.every((value) => value === color) &&
          bottle.length > count
        ) {
          candidate = i;
          count = bottle.length;
        }
      }
      if (candidate >= 0 && count > bestCount) {
        pick = color;
        target = candidate;
        bestCount = count;
      }
    }

    if (pick < 0) {
      const emptyIndex = bottles.findIndex((bottle) => bottle.length === 0);
      if (emptyIndex >= 0) {
        let spread = -1;
        for (let color = 0; color < this.level.colors; color += 1) {
          if (bottles.some((bottle) => bottle.length === CAP && bottle.every((v) => v === color))) continue;
          const count = bottles.filter((bottle) => bottle.includes(color)).length;
          if (count > spread) {
            spread = count;
            pick = color;
          }
        }
        target = emptyIndex;
      }
    }

    if (pick < 0 || target < 0) return "No target for this cheat";

    const next = bottles.map((bottle) => bottle.filter((value) => value !== pick));
    next[target] = Array<number>(CAP).fill(pick);
    if (!solve(next)) return "That cheat would dead-end the puzzle - cancelled";

    this.bottles = next;
    this.cheated = true;
    if (isSolved(next)) {
      this.finish();
    } else if (!hasLegalMove(next)) {
      this.phase = "stuck";
      this.events.onHud?.();
      this.events.onStuck?.();
    } else {
      this.events.onHud?.();
    }
    return `Color ${pick + 1} tidied`;
  }

  /** Cheat: count the level as cleared. */
  skipLevel(): void {
    if (this.phase === "won") return;
    this.cheated = true;
    this.finish();
  }

  private ensureClock(): void {
    if (this.startedAt === null) this.startedAt = this.now() - this.elapsedMs;
  }

  private refreshClock(): void {
    if (this.startedAt !== null && this.pausedAt === null) this.elapsedMs = this.now() - this.startedAt;
  }

  private finish(): void {
    this.refreshClock();
    this.phase = "won";
    const cheated = this.cheated;
    const score = this.score;
    const previous = this.best;
    const best = !cheated && !this.practice && (!previous || score > previous.score);

    // The next level always unlocks (legacy behavior); cheated runs just do
    // not record a personal best. Practice jumps save nothing at all.
    if (!this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) {
        this.progress.best[String(this.levelIndex)] = { moves: this.moves, timeSec: this.timeSec, score };
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      par: this.level.par,
      timeSec: this.timeSec,
      score,
      best,
      cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();

    const best: Record<string, LevelBest> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (!value || typeof value !== "object") continue;
      best[key] = {
        moves: Number(value.moves) || 0,
        timeSec: Number(value.timeSec) || 0,
        score: Number(value.score) || 0,
      };
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      best,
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
