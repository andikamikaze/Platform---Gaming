/*
 * Campaign state for word-search: selection, found words, misses, hints,
 * cheats, the pause-aware clock and saved progress. Pure TypeScript (no
 * Phaser), so the rules stay testable.
 */
import { CAMPAIGN_LEVELS, levelConfig, type WordSearchLevel } from "./levels";
import { SIZE, lineCells, matchLine, type Cell } from "./logic";

export const STORAGE_KEY = "gamespace.v2.word-search";
const SCHEMA = 1;

export interface Hint {
  word: string;
  row: number;
  col: number;
  at: number;
}

export type MoveKind = "found" | "miss" | "invalid" | "solve";

export interface LastMove {
  at: number;
  ok: boolean;
  word: string;
  cells: Cell[];
  kind: MoveKind;
}

export type SelectKind = "found" | "miss" | "invalid" | "none";

export interface SelectResult {
  kind: SelectKind;
  word?: string;
  cells: Cell[];
}

export interface WinResult {
  level: number;
  timeSec: number;
  best: boolean;
  campaignComplete: boolean;
}

export interface WordSearchEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
  seenHelp: boolean;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function sameCell(a: Cell, b: Cell): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** Rules, clock, cheats and campaign progress for one word-search run. */
export class WordSearchSession {
  levelIndex = 1;
  level: WordSearchLevel;
  found: boolean[] = [];
  misses = 0;
  hints: Hint[] = [];
  moves = 0;
  lastMove: LastMove = { at: 0, ok: false, word: "", cells: [], kind: "miss" };
  over = false;
  revealed = false;
  anchor: Cell | null = null;
  cur: Cell | null = null;
  cursor: Cell = [0, 0];

  private progress: Progress;
  private dragMode: "fresh" | "complete" = "fresh";
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private frozenAt: number | null = null;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: WordSearchEvents;
  private readonly now: () => number;

  constructor(events: WordSearchEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get total(): number {
    return this.level.placements.length;
  }

  get foundCount(): number {
    return this.found.filter(Boolean).length;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get bestTime(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value === undefined ? null : value;
  }

  get bestLabel(): string {
    const best = this.bestTime;
    return best === null ? "—" : formatTime(best);
  }

  get levelLabel(): string {
    return this.levelIndex <= CAMPAIGN_LEVELS
      ? `${this.levelIndex}/${CAMPAIGN_LEVELS}`
      : `${this.levelIndex}+`;
  }

  get statusLabel(): string {
    return this.over ? "Complete" : "Playing";
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get message(): string {
    const hint = this.hints[this.hints.length - 1];
    const move = this.lastMove;
    if (hint && hint.at >= move.at) {
      return `Hint unlocked: ${hint.word} starts at R${hint.row + 1}·C${hint.col + 1}.`;
    }
    if (move.at > 0) {
      if (move.kind === "found") return `Found ${move.word} ✔`;
      if (move.kind === "solve") return "Everything solved! (cheat)";
      if (move.kind === "invalid") return "Straight lines only - across, down or diagonal.";
      return "No word there - try again.";
    }
    return "Select a word: drag across the grid or set two ends.";
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(index: number): void {
    this.levelIndex = clampIndex(index);
    this.level = levelConfig(this.levelIndex);
    this.found = this.level.placements.map(() => false);
    this.misses = 0;
    this.hints = [];
    this.moves = 0;
    this.lastMove = { at: 0, ok: false, word: "", cells: [], kind: "miss" };
    this.over = false;
    this.revealed = false;
    this.anchor = null;
    this.cur = null;
    this.cursor = [0, 0];
    this.dragMode = "fresh";
    this.startedAt = this.now();
    this.elapsedMs = 0;
    this.frozenAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress or best times. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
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
  }

  /* -------------------------------- clock -------------------------------- */

  tick(): void {
    if (this.startedAt === null || this.over || this.frozenAt !== null) return;
    this.elapsedMs = Math.max(0, this.now() - this.startedAt);
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  /** Pause the clock for overlays/pause; the elapsed span is subtracted on resume. */
  setFrozen(frozen: boolean): void {
    if (frozen) {
      if (this.frozenAt === null) this.frozenAt = this.now();
      return;
    }
    if (this.frozenAt === null) return;
    if (this.startedAt !== null) this.startedAt += this.now() - this.frozenAt;
    this.frozenAt = null;
  }

  /* ----------------------------- selection ------------------------------- */

  selectionCells(): Cell[] {
    if (!this.anchor) return [];
    if (this.cur) {
      const line = lineCells(this.anchor[0], this.anchor[1], this.cur[0], this.cur[1]);
      if (line) return line;
      return [this.anchor, this.cur];
    }
    return [this.anchor];
  }

  pointerDown(cell: Cell): void {
    if (this.over) return;
    if (this.anchor && !sameCell(cell, this.anchor)) {
      this.dragMode = "complete";
      this.cur = cell;
    } else {
      this.dragMode = "fresh";
      this.anchor = cell;
      this.cur = cell;
    }
    this.cursor = cell;
  }

  pointerMove(cell: Cell): void {
    if (!this.anchor) return;
    this.cur = cell;
    this.cursor = cell;
  }

  pointerUp(cell: Cell | null): SelectResult {
    const anchor = this.anchor;
    if (!anchor) return { kind: "none", cells: [] };
    const end = cell ?? this.cur;
    if (!end) return { kind: "none", cells: [] };
    if (sameCell(end, anchor)) {
      /* A tap on the same cell cancels a completed selection; a fresh tap waits. */
      if (this.dragMode === "complete") {
        this.anchor = null;
        this.cur = null;
      }
      return { kind: "none", cells: [] };
    }
    const result = this.submit(anchor, end);
    this.anchor = null;
    this.cur = null;
    return result;
  }

  moveCursor(rowDelta: number, colDelta: number): void {
    const row = Math.max(0, Math.min(SIZE - 1, this.cursor[0] + rowDelta));
    const col = Math.max(0, Math.min(SIZE - 1, this.cursor[1] + colDelta));
    this.cursor = [row, col];
    if (this.anchor) this.cur = this.cursor;
  }

  confirm(): SelectResult {
    if (this.over) return { kind: "none", cells: [] };
    if (!this.anchor) {
      this.anchor = this.cursor;
      this.cur = this.cursor;
      return { kind: "none", cells: [] };
    }
    if (this.cur && sameCell(this.cur, this.anchor)) {
      this.anchor = null;
      this.cur = null;
      return { kind: "none", cells: [] };
    }
    const result = this.submit(this.anchor, this.cur ?? this.cursor);
    this.anchor = null;
    this.cur = null;
    return result;
  }

  cancelSelection(): void {
    this.anchor = null;
    this.cur = null;
  }

  /* ------------------------------- helpers ------------------------------- */

  isFound(word: string): boolean {
    const index = this.level.placements.findIndex((placement) => placement.word === word);
    return index >= 0 && this.found[index] === true;
  }

  addHint(): boolean {
    const candidate = this.level.placements.find(
      (placement, index) => !this.found[index] && !this.hints.some((hint) => hint.word === placement.word),
    );
    if (!candidate) return false;
    const first = candidate.cells[0];
    if (!first) return false;
    this.hints.push({ word: candidate.word, row: first[0], col: first[1], at: this.now() });
    return true;
  }

  hintNow(): boolean {
    if (this.over) return false;
    return this.addHint();
  }

  autoFind(): SelectResult {
    if (this.over) return { kind: "none", cells: [] };
    const index = this.found.findIndex((value) => !value);
    const placement = index >= 0 ? this.level.placements[index] : undefined;
    const first = placement?.cells[0];
    const last = placement?.cells[placement.cells.length - 1];
    if (!first || !last) return { kind: "none", cells: [] };
    return this.submit(first, last);
  }

  toggleReveal(): boolean {
    this.revealed = !this.revealed;
    return this.revealed;
  }

  solveAll(): void {
    if (this.over) return;
    this.found = this.found.map(() => true);
    this.lastMove = { at: this.now(), ok: true, word: "ALL", cells: [], kind: "solve" };
    this.finish();
  }

  consumeHelpPrompt(): boolean {
    if (this.progress.seenHelp) return false;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
    return true;
  }

  /* ------------------------------ internals ------------------------------ */

  private submit(from: Cell, to: Cell): SelectResult {
    if (this.over) return { kind: "none", cells: [] };
    const cells = lineCells(from[0], from[1], to[0], to[1]);
    if (!cells) {
      this.lastMove = { at: this.now(), ok: false, word: "", cells: [], kind: "invalid" };
      return { kind: "invalid", cells: [] };
    }

    const hit = matchLine(
      this.level.grid,
      from[0],
      from[1],
      to[0],
      to[1],
      this.level.placements.map((placement, index) => ({
        word: placement.word,
        found: this.found[index] ?? false,
      })),
    );
    this.moves += 1;

    if (hit) {
      const index = this.level.placements.findIndex((placement) => placement.word === hit.word);
      if (index >= 0 && !this.found[index]) {
        this.found[index] = true;
        this.misses = 0;
        this.lastMove = { at: this.now(), ok: true, word: hit.word, cells, kind: "found" };
        if (this.found.every(Boolean)) this.finish();
        else this.events.onHud?.();
        return { kind: "found", word: hit.word, cells };
      }
    }

    this.misses += 1;
    this.lastMove = { at: this.now(), ok: false, word: "", cells, kind: "miss" };
    if (this.misses >= 2) {
      this.addHint();
      this.misses = 0;
    }
    this.events.onHud?.();
    return { kind: "miss", cells };
  }

  private finish(): void {
    if (this.over) return;
    this.over = true;
    if (this.startedAt !== null) this.elapsedMs = Math.max(0, this.now() - this.startedAt);
    const timeSec = this.timeSec;
    const key = String(this.levelIndex);
    const previous = this.progress.bestByLevel[key];
    const best = !this.practice && (previous === undefined || timeSec < previous);
    if (best) this.progress.bestByLevel[key] = timeSec;
    if (!this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(9999, this.levelIndex + 1));
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      timeSec,
      best,
      campaignComplete: this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}

function clampIndex(value: number): number {
  return Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {}, seenHelp: false };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) bestByLevel[key] = Math.floor(seconds);
    }
    return {
      schema: SCHEMA,
      unlocked: clampIndex(Number(raw.unlocked) || 1),
      bestByLevel,
      seenHelp: Boolean(raw.seenHelp),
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
