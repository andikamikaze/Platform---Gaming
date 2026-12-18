/*
 * Campaign state for remember-where: memorize timer, lives, scores, turns,
 * the bot opponent and local cheats. No Phaser, no DOM.
 */
import {
  MAX_LIVES,
  PLACEMENT_POINTS,
  PREDEFINED_LEVELS,
  START_LIVES,
  botAccuracy,
  buildBotMemory,
  memorizeMs,
  mulberry32,
  speedBonus,
  type RememberRound,
  type ShapeId,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.remember-where";
const SCHEMA = 1;
const MAX_LEVEL = 9999;
const CLEAR_DELAY_MS = 1200;
const BOT_MIN_DELAY_MS = 800;
const BOT_EXTRA_DELAY_MS = 800;

export type GameMode = "solo" | "bot";
export type SessionPhase = "lobby" | "memorize" | "pick" | "clear" | "over";
export type Seat = 0 | 1;
export type CheatKey = "xray" | "slow" | "god";

export interface GameEvent {
  kind: "ok" | "bad" | "clear";
  cell: number;
  seat: Seat;
}

export interface GameOverResult {
  cleared: boolean;
  level: number;
  score: number;
  best: boolean;
  winner: Seat | null;
}

export interface RememberEvents {
  onChange?: () => void;
  onEvent?: (event: GameEvent) => void;
  onToast?: (message: string) => void;
  onRoundStart?: (round: RememberRound) => void;
  onGameOver?: (result: GameOverResult) => void;
}

interface Progress {
  schema: number;
  best: number;
  bestLevel: number;
}

/** One campaign run: rounds, shared lives, per-seat scores and the bot turn. */
export class RememberSession {
  phase: SessionPhase = "lobby";
  mode: GameMode = "solo";
  round: RememberRound | null = null;
  levelIndex = 1;
  lives = START_LIVES;
  scores: [number, number] = [0, 0];
  mistakes: [number, number] = [0, 0];
  turn: Seat = 0;
  tray: ShapeId[] = [];
  placed: Record<number, { id: ShapeId; seat: Seat }> = {};
  cheats: Record<CheatKey, boolean> = { xray: false, slow: false, god: false };
  cheated = false;
  memMs = 0;
  result: GameOverResult | null = null;
  best: number;

  private readonly events: RememberEvents;
  private readonly now: () => number;
  private progress: Progress;
  private memEndsAt = 0;
  private pickStartedAt = 0;
  private clearEndsAt = 0;
  private botAt: number | null = null;
  private botMemory: Partial<Record<ShapeId, number>> = {};
  private slowApplied = false;
  private suspended = false;
  private suspendedAt = 0;
  private roundRandom: () => number = mulberry32(1);

  constructor(events: RememberEvents = {}, now: () => number = () => Date.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.best = this.progress.best;
    /* bestLevel is the saved campaign position: resume there instead of 1. */
    this.levelIndex = clampLevel(this.progress.bestLevel);
  }

  get k(): number {
    return this.round?.k ?? 0;
  }

  get grid(): number {
    return this.round?.grid ?? 4;
  }

  get found(): number {
    return Object.keys(this.placed).length;
  }

  get levelCap(): string {
    return this.levelIndex > PREDEFINED_LEVELS ? `${this.levelIndex}/\u221e` : `${this.levelIndex}/${PREDEFINED_LEVELS}`;
  }

  get isSuspended(): boolean {
    return this.suspended;
  }

  startRun(mode: GameMode): void {
    this.mode = mode;
    /* A run starts at the resumed/current campaign level, not back at 1. */
    this.lives = START_LIVES;
    this.scores = [0, 0];
    this.mistakes = [0, 0];
    this.cheated = false;
    this.result = null;
    this.beginRound();
  }

  restart(): void {
    this.startRun(this.mode);
  }

  /** Pause menu: wipes saved progress and starts a fresh run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.best = this.progress.best;
    this.cheats = { xray: false, slow: false, god: false };
    this.levelIndex = 1;
    this.startRun(this.mode);
  }

  /** Loads any level for practice; the run never saves best or campaign position. */
  cheatJump(index: number): void {
    this.levelIndex = clampLevel(index);
    this.startRun(this.mode);
    this.cheated = true;
  }

  resetToLobby(): void {
    this.phase = "lobby";
    this.round = null;
    this.tray = [];
    this.placed = {};
    /* Back to the saved campaign position; the run state itself is discarded. */
    this.levelIndex = clampLevel(this.progress.bestLevel);
    this.lives = START_LIVES;
    this.scores = [0, 0];
    this.mistakes = [0, 0];
    this.turn = 0;
    this.result = null;
    this.botAt = null;
    this.clearEndsAt = 0;
    this.memEndsAt = 0;
    this.changed();
  }

  isHumanTurn(): boolean {
    return this.mode === "solo" || this.turn === 0;
  }

  canAct(): boolean {
    return this.phase === "pick" && !this.suspended && this.isHumanTurn();
  }

  seatLabel(seat: Seat): string {
    if (this.mode === "bot") return seat === 0 ? "You" : "Bot";
    return `P${seat + 1}`;
  }

  remainingMemMs(): number {
    const reference = this.suspended ? this.suspendedAt : this.now();
    return Math.max(0, this.memEndsAt - reference);
  }

  /* ---------- timing ---------- */

  tick(): void {
    if (this.suspended) return;
    const now = this.now();
    if (this.phase === "memorize" && now >= this.memEndsAt) {
      this.enterPick();
      return;
    }
    if (this.phase === "pick" && this.botAt !== null && now >= this.botAt) {
      this.botMove();
      return;
    }
    if (this.phase === "clear" && now >= this.clearEndsAt) {
      this.nextRound();
    }
  }

  /** Freezes every deadline while the shell pause overlay or a dialog is open. */
  setSuspended(suspended: boolean): void {
    if (suspended === this.suspended) return;
    const now = this.now();
    if (suspended) {
      this.suspended = true;
      this.suspendedAt = now;
      return;
    }
    const elapsed = now - this.suspendedAt;
    this.suspended = false;
    if (this.phase === "memorize") this.memEndsAt += elapsed;
    if (this.phase === "pick") {
      this.pickStartedAt += elapsed;
      if (this.botAt !== null) this.botAt += elapsed;
    }
    if (this.phase === "clear") this.clearEndsAt += elapsed;
  }

  /* ---------- actions ---------- */

  place(objectId: ShapeId, cell: number, seat: Seat = this.turn): boolean {
    const round = this.round;
    if (!round || this.phase !== "pick") return false;
    if (this.mode !== "solo" && seat !== this.turn) return false;
    const object = round.objects.find((entry) => entry.id === objectId);
    if (!object || !this.tray.includes(objectId)) return false;
    if (!Number.isInteger(cell) || cell < 0 || cell >= round.grid * round.grid) return false;
    if (this.placed[cell]) return false;

    if (object.cell === cell) {
      this.placed[cell] = { id: objectId, seat };
      this.tray = this.tray.filter((id) => id !== objectId);
      this.scores[seat] += PLACEMENT_POINTS;
      this.events.onEvent?.({ kind: "ok", cell, seat });
      if (this.tray.length === 0) {
        this.roundClear(seat, false);
        return true;
      }
    } else {
      this.mistakes[seat] += 1;
      if (!this.cheats.god) this.lives -= 1;
      this.events.onEvent?.({ kind: "bad", cell, seat });
      if (this.lives <= 0) {
        this.gameOver(false);
        return true;
      }
    }

    if (this.mode !== "solo") {
      this.turn = this.turn === 0 ? 1 : 0;
      this.scheduleBot();
    }
    this.changed();
    return true;
  }

  setCheat(key: CheatKey, on?: boolean): boolean {
    const next = on ?? !this.cheats[key];
    this.cheats[key] = next;
    this.cheated = true;
    if (key === "slow" && next) this.applySlowNow();
    this.changed();
    return next;
  }

  addLife(): void {
    this.cheated = true;
    this.lives = Math.min(MAX_LIVES, this.lives + 1);
    this.changed();
  }

  solveRound(): boolean {
    const round = this.round;
    if (!round || this.phase !== "pick") return false;
    this.cheated = true;
    for (const id of [...this.tray]) {
      const object = round.objects.find((entry) => entry.id === id);
      if (!object) continue;
      this.placed[object.cell] = { id, seat: 0 };
      this.scores[0] += PLACEMENT_POINTS;
    }
    this.tray = [];
    this.roundClear(0, false);
    return true;
  }

  skipRound(): boolean {
    if (this.phase !== "pick") return false;
    this.cheated = true;
    this.roundClear(0, true);
    return true;
  }

  /** Reveals one answer; marks the run as cheated because it leaks the board. */
  hint(objectId?: ShapeId): { shape: ShapeId; cell: number } | null {
    const round = this.round;
    if (!round || this.phase !== "pick") return null;
    const id = objectId && this.tray.includes(objectId) ? objectId : this.tray[0];
    if (!id) return null;
    const object = round.objects.find((entry) => entry.id === id);
    if (!object) return null;
    this.cheated = true;
    this.changed();
    return { shape: object.shape, cell: object.cell };
  }

  /* ---------- round flow ---------- */

  private beginRound(): void {
    const round = levelConfig(this.levelIndex);
    /* A round can begin while a dialog is still open (menu -> play). Rebase the
       suspension clock so the menu wait is not added to the new deadlines. */
    if (this.suspended) this.suspendedAt = this.now();
    this.round = round;
    this.tray = [...round.tray];
    this.placed = {};
    this.phase = "memorize";
    this.result = null;
    this.roundRandom = mulberry32((this.levelIndex * 2654435761 + 0x9e3779b9) >>> 0);
    this.turn = this.mode === "solo" ? 0 : this.roundRandom() < 0.5 ? 0 : 1;
    this.slowApplied = this.cheats.slow;
    this.memMs = memorizeMs(round.k) * (this.slowApplied ? 3 : 1);
    this.memEndsAt = this.now() + this.memMs;
    this.pickStartedAt = 0;
    this.clearEndsAt = 0;
    this.botAt = null;
    this.botMemory =
      this.mode === "bot"
        ? buildBotMemory(round.objects, botAccuracy(this.levelIndex), round.grid * round.grid, this.roundRandom)
        : {};
    this.events.onToast?.(this.roundNote());
    this.events.onRoundStart?.(round);
    this.changed();
  }

  private roundNote(): string {
    const endless = this.levelIndex > PREDEFINED_LEVELS ? " (endless)" : "";
    const starter = this.mode === "solo" ? "" : ` \u00b7 ${this.seatLabel(this.turn)} goes first`;
    return `Level ${this.levelIndex}${endless}: memorize ${this.k} shapes!${starter}`;
  }

  private enterPick(): void {
    if (this.phase !== "memorize") return;
    this.phase = "pick";
    this.pickStartedAt = this.now();
    this.scheduleBot();
    this.changed();
  }

  private nextRound(): void {
    if (this.phase !== "clear") return;
    this.levelIndex += 1;
    this.beginRound();
  }

  private roundClear(seat: Seat, skipped: boolean): void {
    const round = this.round;
    if (!round) return;
    const seconds = Math.max(0, (this.now() - this.pickStartedAt) / 1000);
    const bonus = skipped ? 0 : speedBonus(round.k, seconds);
    this.scores[seat] += bonus;
    this.phase = "clear";
    this.botAt = null;
    this.clearEndsAt = this.now() + CLEAR_DELAY_MS;
    this.events.onEvent?.({ kind: "clear", cell: -1, seat });
    const milestone = !skipped && this.levelIndex === PREDEFINED_LEVELS ? " \u00b7 100 levels done, endless starts!" : "";
    this.events.onToast?.(
      skipped
        ? `Level ${this.levelIndex} skipped (cheat)`
        : `Level ${this.levelIndex} cleared \u00b7 speed bonus +${bonus}${milestone}`,
    );
    this.changed();
  }

  private gameOver(cleared: boolean): void {
    this.phase = "over";
    this.botAt = null;
    this.clearEndsAt = 0;
    const winner: Seat | null =
      this.mode === "solo"
        ? null
        : this.scores[0] === this.scores[1]
          ? null
          : this.scores[0] > this.scores[1]
            ? 0
            : 1;
    const previousBest = this.progress.best;
    if (!this.cheated && this.scores[0] > previousBest) {
      this.progress.best = this.scores[0];
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      saveProgress(this.progress);
    }
    this.best = this.progress.best;
    this.result = {
      cleared,
      level: this.levelIndex,
      score: this.scores[0],
      best: !this.cheated && this.scores[0] > previousBest,
      winner,
    };
    this.changed();
    this.events.onGameOver?.(this.result);
  }

  /* ---------- helpers ---------- */

  private applySlowNow(): void {
    if (!this.cheats.slow || this.phase !== "memorize" || this.slowApplied) return;
    const left = Math.max(0, this.memEndsAt - this.now());
    this.memEndsAt = this.now() + left * 3;
    this.memMs = Math.max(this.memMs, left * 3);
    this.slowApplied = true;
  }

  private scheduleBot(): void {
    if (this.mode !== "bot" || this.phase !== "pick" || this.turn !== 1) {
      this.botAt = null;
      return;
    }
    this.botAt = this.now() + BOT_MIN_DELAY_MS + this.roundRandom() * BOT_EXTRA_DELAY_MS;
  }

  private botMove(): void {
    this.botAt = null;
    if (this.mode !== "bot" || this.phase !== "pick" || this.turn !== 1 || this.suspended) return;
    if (this.tray.length === 0) return;
    const index = Math.floor(this.roundRandom() * this.tray.length);
    const id = this.tray[index] ?? this.tray[0];
    if (!id) return;
    let cell = this.botMemory[id];
    if (cell === undefined || this.placed[cell]) {
      const free: number[] = [];
      for (let position = 0; position < this.grid * this.grid; position += 1) {
        if (!this.placed[position]) free.push(position);
      }
      const pick = free[Math.floor(this.roundRandom() * free.length)];
      if (pick === undefined) return;
      cell = pick;
    }
    this.place(id, cell, 1);
  }

  private changed(): void {
    this.events.onChange?.();
  }
}

function clampLevel(index: number): number {
  const value = Math.floor(Number(index));
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, value));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, best: 0, bestLevel: 1 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
      bestLevel: clampLevel(Number(raw.bestLevel ?? 1)),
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
