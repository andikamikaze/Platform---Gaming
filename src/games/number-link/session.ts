/*
 * Number Link campaign state: paths, timer, stars, hints, cheats and progress.
 * Rules live in logic.ts; this file is the play session around them.
 */
import {
  type Cell,
  type NumberLinkLevel,
  type Paths,
  allLinked,
  beginPath,
  clonePaths,
  cutPath,
  isPairComplete,
  linkedCount,
  ownerAt,
  sameCell,
  stepToward,
} from "./logic";
import { CAMPAIGN_LEVEL_COUNT, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.number-link";
const SCHEMA = 1;

export interface LevelBest {
  stars: number;
  bestTimeSec: number | null;
  bestMoves: number | null;
}

interface Progress {
  schema: number;
  unlocked: number;
  levels: Record<string, LevelBest>;
}

export interface WinResult {
  level: number;
  moves: number;
  timeSec: number;
  stars: number;
  best: boolean;
  cheated: boolean;
  hintsUsed: number;
}

export interface NumberLinkEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
  onToast?: (message: string) => void;
}

export interface RunSnapshot {
  paths: Paths;
  moves: number;
}

export type GestureOutcome = "started" | "blocked" | "none";
export type StepOutcome = "moved" | "connected" | "invalid" | "idle";

export function formatTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Level label used by the HUD: "12/100" inside the campaign, "101+" after. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVEL_COUNT ? `${index}+` : `${index}/${CAMPAIGN_LEVEL_COUNT}`;
}

export class NumberLinkSession {
  levelIndex = 1;
  level: NumberLinkLevel = levelConfig(1);
  paths: Paths = {};
  moves = 0;
  hintsUsed = 0;
  cheated = false;
  solutionShown = false;
  over = false;
  won = false;
  active: number | null = null;
  dragging = false;

  private progress: Progress;
  private practice = false;
  private history: RunSnapshot[] = [];
  private pending: RunSnapshot | null = null;
  private startedAt: number;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private readonly events: NumberLinkEvents;
  private readonly now: () => number;

  constructor(events: NumberLinkEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.startedAt = this.now();
    this.load(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get totalStars(): number {
    return Object.values(this.progress.levels).reduce((sum, entry) => sum + entry.stars, 0);
  }

  get best(): LevelBest | null {
    return this.progress.levels[String(this.levelIndex)] ?? null;
  }

  get linked(): number {
    return linkedCount(this.level.pairs, this.paths);
  }

  get totalPairs(): number {
    return this.level.pairs.length;
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.paths = {};
    this.moves = 0;
    this.hintsUsed = 0;
    this.cheated = false;
    this.solutionShown = false;
    this.over = false;
    this.won = false;
    this.active = null;
    this.dragging = false;
    this.history = [];
    this.pending = null;
    this.elapsedMs = 0;
    this.startedAt = this.now();
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
  }

  tick(): void {
    if (this.over || this.solutionShown || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  /** Idempotent freeze used by pause and by open dialogs. */
  pause(frozen: boolean): void {
    const time = this.now();
    if (frozen) {
      if (this.pausedAt !== null) return;
      this.pausedAt = time;
      this.elapsedMs = time - this.startedAt;
      return;
    }
    if (this.pausedAt === null) return;
    this.startedAt += time - this.pausedAt;
    this.pausedAt = null;
  }

  /* ------------------------------- drawing -------------------------------- */

  begin(cell: Cell): GestureOutcome {
    if (this.over || this.solutionShown) return "none";
    if (this.level.blocked.some((blocked) => sameCell(blocked, cell))) return "blocked";
    this.pending = this.snapshot();
    const result = beginPath(this.paths, this.level.pairs, cell);
    if (!result) {
      this.pending = null;
      return "none";
    }
    this.paths = result.paths;
    this.active = result.active;
    this.dragging = true;
    return "started";
  }

  stepTo(cell: Cell): StepOutcome {
    if (!this.dragging || this.active === null || this.over || this.solutionShown) return "idle";
    const walk = stepToward(
      this.paths,
      this.level.pairs,
      this.active,
      cell,
      this.level.size,
      this.level.blocked,
    );
    this.paths = walk.paths;
    this.moves += walk.extended;
    if (walk.invalidAt) {
      this.events.onHud?.();
      return "invalid";
    }
    if (walk.connected) {
      this.finishGesture();
      return "connected";
    }
    this.events.onHud?.();
    return "moved";
  }

  end(): boolean {
    if (!this.dragging) return false;
    this.finishGesture();
    return true;
  }

  private finishGesture(): void {
    if (this.active !== null) {
      const path = this.paths[this.active];
      if (path && path.length < 2) delete this.paths[this.active];
    }
    if (this.pending) this.pushHistory(this.pending);
    this.pending = null;
    this.dragging = false;
    this.active = null;
    this.events.onHud?.();
    this.checkWin();
  }

  /* ------------------------------- actions -------------------------------- */

  undo(): boolean {
    if (this.over || this.solutionShown) return false;
    const snapshot = this.history.pop();
    if (!snapshot) {
      this.events.onToast?.("Nothing to undo.");
      return false;
    }
    this.paths = snapshot.paths;
    this.moves = snapshot.moves;
    this.active = null;
    this.dragging = false;
    this.pending = null;
    this.events.onHud?.();
    return true;
  }

  resetLevel(): void {
    this.paths = {};
    this.moves = 0;
    this.hintsUsed = 0;
    this.cheated = false;
    this.solutionShown = false;
    this.over = false;
    this.won = false;
    this.active = null;
    this.dragging = false;
    this.history = [];
    this.pending = null;
    this.elapsedMs = 0;
    this.startedAt = this.now();
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.events.onHud?.();
  }

  /** Hint: completes one pair with its witness path (counts as a cheat, like legacy). */
  hint(): number | null {
    if (this.over || this.solutionShown) return null;
    const target = this.level.pairs.find((pair) => !this.pathMatchesSolution(pair.number));
    if (!target) return null;
    if (!this.applySolution(target.number)) return null;
    this.hintsUsed += 1;
    this.cheated = true;
    this.events.onHud?.();
    this.checkWin();
    return target.number;
  }

  /** Cheat: reveals one unfinished pair without counting a hint. */
  revealPath(): number | null {
    if (this.over || this.solutionShown) return null;
    const target = this.level.pairs.find((pair) => !isPairComplete(pair, this.paths[pair.number]));
    if (!target) return null;
    if (!this.applySolution(target.number)) return null;
    this.cheated = true;
    this.events.onHud?.();
    this.checkWin();
    return target.number;
  }

  showSolution(): boolean {
    if (this.over || this.solutionShown) return false;
    this.solutionShown = true;
    this.cheated = true;
    this.dragging = false;
    this.active = null;
    this.pending = null;
    const paths: Paths = {};
    for (const pair of this.level.pairs) {
      const solution = this.level.solution[String(pair.number)];
      if (solution) paths[pair.number] = solution.map((cell): Cell => [cell[0], cell[1]]);
    }
    this.paths = paths;
    this.events.onHud?.();
    return true;
  }

  resetProgress(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.resetProgress();
    this.events.onHud?.();
  }

  /* -------------------------------- helpers -------------------------------- */

  private snapshot(): RunSnapshot {
    return { paths: clonePaths(this.paths), moves: this.moves };
  }

  private pushHistory(snapshot: RunSnapshot): void {
    const current = JSON.stringify({ paths: this.paths, moves: this.moves });
    const before = JSON.stringify({ paths: snapshot.paths, moves: snapshot.moves });
    if (current === before) return;
    this.history.push(snapshot);
    if (this.history.length > 120) this.history.shift();
  }

  private pathMatchesSolution(number: number): boolean {
    const path = this.paths[number];
    const solution = this.level.solution[String(number)];
    if (!path || !solution || path.length !== solution.length) return false;
    const forward = path.every((cell, index) => {
      const other = solution[index];
      return other !== undefined && sameCell(cell, other);
    });
    const reverse = path.every((cell, index) => {
      const other = solution[solution.length - 1 - index];
      return other !== undefined && sameCell(cell, other);
    });
    return forward || reverse;
  }

  private applySolution(number: number): boolean {
    const solution = this.level.solution[String(number)];
    if (!solution) return false;
    const before = this.snapshot();
    let next = clonePaths(this.paths);
    for (const cell of solution) {
      const owner = ownerAt(next, cell, number);
      if (owner !== null) next = cutPath(next, owner, cell);
    }
    next[number] = solution.map((cell): Cell => [cell[0], cell[1]]);
    this.paths = next;
    this.pushHistory(before);
    return true;
  }

  private starsForRun(): number {
    if (this.cheated) return 1;
    return this.timeSec <= this.level.targetTimeSec ? 3 : 2;
  }

  private checkWin(): void {
    if (this.won || this.over || this.solutionShown) return;
    if (!allLinked(this.level.pairs, this.paths)) return;
    this.finish();
  }

  private finish(): void {
    if (this.over) return;
    const end = this.pausedAt ?? this.now();
    this.elapsedMs = Math.max(this.elapsedMs, end - this.startedAt);
    this.over = true;
    this.won = true;
    const stars = this.starsForRun();
    const previous = this.best;
    const practice = this.practice;
    const best = !practice && stars > (previous?.stars ?? 0);

    if (!practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.levels[String(this.levelIndex)] = {
        stars: Math.max(previous?.stars ?? 0, stars),
        bestTimeSec: this.cheated
          ? (previous?.bestTimeSec ?? null)
          : Math.min(previous?.bestTimeSec ?? Number.POSITIVE_INFINITY, this.timeSec),
        bestMoves: this.cheated
          ? (previous?.bestMoves ?? null)
          : Math.min(previous?.bestMoves ?? Number.POSITIVE_INFINITY, this.moves),
      };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      timeSec: this.timeSec,
      stars,
      best,
      cheated: this.cheated || practice,
      hintsUsed: this.hintsUsed,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, levels: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const levels: Record<string, LevelBest> = {};
    for (const [key, value] of Object.entries(raw.levels ?? {})) {
      if (!value || typeof value !== "object") continue;
      const stars = Math.max(0, Math.min(3, Math.floor(Number(value.stars) || 0)));
      const bestTimeSec =
        value.bestTimeSec === null || value.bestTimeSec === undefined
          ? null
          : Math.max(0, Math.floor(Number(value.bestTimeSec) || 0));
      const bestMoves =
        value.bestMoves === null || value.bestMoves === undefined
          ? null
          : Math.max(0, Math.floor(Number(value.bestMoves) || 0));
      levels[key] = { stars, bestTimeSec, bestMoves };
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      levels,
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
