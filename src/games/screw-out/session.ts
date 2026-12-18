/*
 * Screw Out campaign state: board, countdown, tray, turn order, score,
 * hints, cheats and saved progress. Rules live in logic.ts.
 */
import {
  CLEAR_COUNT,
  TRAY_CAPACITY,
  type BoardState,
  type Panel,
  type PickOutcome,
  type ScrewRef,
  type Slot,
  SCREW_NAME,
  applyPick,
  bestMove,
  isLevelClear,
  isStuck,
  solveState,
  toPanels,
} from "./logic";
import { CAMPAIGN_LEVELS, type ScrewOutLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.screw-out";
const SCHEMA = 1;

export type GameMode = "solo" | "bot";
export type SessionPhase = "ready" | "playing" | "between" | "over";
export type EndReason = "" | "time" | "stuck";

export interface WinResult {
  level: number;
  score: number;
  best: boolean;
  cheated: boolean;
  hintsUsed: number;
  versus: boolean;
  scores: [number, number];
}

export interface LoseResult {
  level: number;
  reason: "time" | "stuck";
  score: number;
}

export interface ScrewOutEvents {
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onHud?: () => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScores: Record<string, number>;
}

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function levelSeconds(level: ScrewOutLevel): number {
  return Math.max(1, Math.round(level.limits?.timeSeconds ?? 90));
}

function levelNumber(index: number): number {
  return Math.max(1, Math.floor(index));
}

export class ScrewOutSession {
  levelIndex = 1;
  level: ScrewOutLevel;
  panels: Panel[] = [];
  slots: Slot[] = [];

  phase: SessionPhase = "ready";
  mode: GameMode = "solo";
  versus = false;
  turn = 0;
  scores: [number, number] = [0, 0];

  timeLeft = 0;
  timeTotal = 0;
  hintsLeft = 3;
  hintRef: ScrewRef | null = null;

  cheated = false;
  autoPlay = false;
  frozen = false;
  xray = false;
  endReason: EndReason = "";
  message = "Pick a mode to begin.";

  private progress: Progress;
  private paused = false;
  private practice = false;
  private lastClock = -1;
  private readonly events: ScrewOutEvents;

  constructor(events: ScrewOutEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = levelNumber(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.panels = toPanels(this.level.panels);
    this.timeTotal = levelSeconds(this.level);
    this.timeLeft = this.timeTotal;
  }

  get boardState(): BoardState {
    return { panels: this.panels, slots: this.slots };
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number | null {
    return this.progress.bestScores[String(this.levelIndex)] ?? null;
  }

  get score(): number {
    return this.scores[0] ?? 0;
  }

  get hintsUsed(): number {
    return Math.max(0, 3 - this.hintsLeft);
  }

  get alivePanels(): number {
    return this.panels.filter((p) => p.alive).length;
  }

  get statusText(): string {
    if (this.phase === "ready") return "Ready";
    if (this.phase === "between") return "Level clear!";
    if (this.phase === "over") return this.endReason === "stuck" ? "Stuck" : "Time up";
    if (this.versus) return this.turn === 0 ? "Your turn" : "Bot turn";
    return "Unscrew!";
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS ? `${this.levelIndex}+` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  /* ------------------------------- lifecycle ------------------------------- */

  start(mode: GameMode, levelNum?: number): void {
    this.mode = mode;
    this.versus = mode === "bot";
    this.scores = [0, 0];
    this.load(levelNum ?? this.progress.unlocked);
    this.turn = this.startingTurn();
    this.phase = "playing";
    this.message = this.versus
      ? `${this.turn === 0 ? "You" : "Bot"} starts level ${this.levelIndex}.`
      : `Level ${this.levelIndex} - unscrew every panel.`;
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
    this.turn = this.startingTurn();
    this.phase = "playing";
    this.message = `Level ${this.levelIndex} restarted.`;
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a fresh run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start("solo", 1);
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.turn = this.startingTurn();
    this.phase = "playing";
    const endless = this.levelIndex > CAMPAIGN_LEVELS ? " (Endless)" : "";
    this.message = `Level ${this.levelIndex}${endless} - unscrew every panel.`;
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(index);
    this.turn = this.startingTurn();
    this.phase = "playing";
    this.cheated = true;
    this.practice = true;
    this.message = `Level ${this.levelIndex} (practice) - unscrew every panel.`;
    this.events.onHud?.();
  }

  /** Deterministic coin toss: you start odd levels, the bot starts even ones. */
  private startingTurn(): number {
    return this.versus ? (this.levelIndex - 1) % 2 : 0;
  }

  private load(index: number): void {
    this.levelIndex = levelNumber(index);
    this.level = levelConfig(this.levelIndex);
    this.panels = toPanels(this.level.panels);
    this.slots = [];
    this.timeTotal = Math.round(levelSeconds(this.level) * (this.versus ? 1.5 : 1));
    this.timeLeft = this.timeTotal;
    this.hintsLeft = 3;
    this.hintRef = null;
    this.endReason = "";
    this.cheated = false;
    this.autoPlay = false;
    this.frozen = false;
    this.practice = false;
    this.lastClock = -1;
  }

  /* --------------------------------- clock --------------------------------- */

  pause(frozen: boolean): void {
    this.paused = frozen;
  }

  tick(deltaMs: number): void {
    if (this.phase !== "playing" || this.paused || this.frozen) return;
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.timeLeft = Math.max(0, this.timeLeft - deltaMs / 1000);
    const clock = Math.ceil(this.timeLeft);
    if (clock !== this.lastClock) {
      this.lastClock = clock;
      this.events.onHud?.();
    }
    if (this.timeLeft <= 0) {
      this.phase = "over";
      this.endReason = "time";
      this.message = "The clock ran out.";
      this.events.onHud?.();
      this.events.onLose?.({ level: this.levelIndex, reason: "time", score: this.score });
    }
  }

  /* --------------------------------- picks --------------------------------- */

  pick(pi: number, si: number): PickOutcome {
    const idle: PickOutcome = {
      ok: false,
      reason: "gone",
      state: this.boardState,
      loosened: false,
      cleared: false,
      removedPanel: false,
      levelClear: false,
      stuck: false,
    };
    if (this.phase !== "playing") return idle;

    const result = applyPick(this.boardState, pi, si);
    if (!result.ok) {
      this.message =
        result.reason === "buried"
          ? "That screw is hidden under a panel above it."
          : result.reason === "full"
            ? `Tray is full - only ${this.slots.map((sl) => SCREW_NAME[sl.c]).join(", ")} screws fit now.`
            : "That screw is already out.";
      this.events.onHud?.();
      return result;
    }

    this.panels = result.state.panels;
    this.slots = result.state.slots;

    const seat = this.versus ? this.turn : 0;
    this.scores[seat] = (this.scores[seat] ?? 0) + (result.loosened ? 2 : 10);
    if (result.cleared) this.scores[seat] = (this.scores[seat] ?? 0) + 15;
    if (result.removedPanel) this.scores[seat] = (this.scores[seat] ?? 0) + 25;

    if (result.levelClear) {
      this.scores[seat] = (this.scores[seat] ?? 0) + 20;
      this.finishLevel();
    } else if (result.stuck) {
      this.phase = "over";
      this.endReason = "stuck";
      this.message = "The tray is full and only fresh colours are reachable.";
      this.events.onLose?.({ level: this.levelIndex, reason: "stuck", score: this.score });
    } else {
      if (this.versus) this.turn = 1 - this.turn;
      const parts: string[] = [];
      if (result.loosened) parts.push("Tight screw loosened - one more turn.");
      if (result.cleared) parts.push("Three of a kind - slot cleared!");
      if (result.removedPanel) parts.push("Panel popped loose!");
      if (!parts.length) {
        parts.push(this.versus ? `${this.turn === 0 ? "Your" : "Bot"} turn.` : "Keep unscrewing.");
      }
      this.message = parts.join(" ");
    }

    this.events.onHud?.();
    return result;
  }

  private finishLevel(): void {
    this.phase = "between";
    const cleared = this.levelIndex;

    let best = false;
    if (!this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, cleared + 1);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, cleared);
      if (!this.cheated) {
        const previous = this.progress.bestScores[String(cleared)] ?? 0;
        if (this.score > previous) {
          this.progress.bestScores[String(cleared)] = this.score;
          best = true;
        }
      }
      saveProgress(this.progress);
    }

    this.message =
      cleared >= CAMPAIGN_LEVELS
        ? `Level ${cleared} clear! Endless mode from level ${CAMPAIGN_LEVELS + 1}+.`
        : `Level ${cleared} clear - next stack ready.`;
    this.events.onWin?.({
      level: cleared,
      score: this.score,
      best,
      cheated: this.cheated,
      hintsUsed: this.hintsUsed,
      versus: this.versus,
      scores: [this.scores[0], this.scores[1]],
    });
  }

  private afterBoardChange(): void {
    if (isLevelClear(this.boardState)) {
      this.finishLevel();
      return;
    }
    if (isStuck(this.boardState)) {
      this.phase = "over";
      this.endReason = "stuck";
      this.message = "The tray is full and only fresh colours are reachable.";
      this.events.onLose?.({ level: this.levelIndex, reason: "stuck", score: this.score });
    }
  }

  /* --------------------------------- hints --------------------------------- */

  hint(): ScrewRef | null {
    if (this.phase !== "playing" || this.hintsLeft <= 0) return null;
    const move = bestMove(this.boardState);
    if (!move) return null;
    this.hintsLeft -= 1;
    this.hintRef = move;
    this.message = "Hint: the glowing screw is a good turn.";
    this.events.onHud?.();
    return move;
  }

  botMove(): ScrewRef | null {
    return bestMove(this.boardState);
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleFreeze(): boolean {
    this.cheated = true;
    this.frozen = !this.frozen;
    this.message = this.frozen ? "Cheat: timer frozen." : "Cheat: timer resumed.";
    this.events.onHud?.();
    return this.frozen;
  }

  toggleAuto(): boolean {
    this.autoPlay = !this.autoPlay;
    if (this.autoPlay) this.cheated = true;
    this.message = this.autoPlay ? "Cheat: auto-play on." : "Cheat: auto-play off.";
    this.events.onHud?.();
    return this.autoPlay;
  }

  toggleXray(): boolean {
    this.xray = !this.xray;
    if (this.xray) this.cheated = true;
    this.events.onHud?.();
    return this.xray;
  }

  addTime(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    this.timeLeft = Math.min(999, this.timeLeft + 30);
    this.message = "Cheat: +30 seconds.";
    this.events.onHud?.();
  }

  emptyTray(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    this.slots = [];
    this.message = "Cheat: tray emptied.";
    this.events.onHud?.();
  }

  /** Auto-solves one screw along a real solution from the current board. */
  solveOne(): ScrewRef | null {
    if (this.phase !== "playing") return null;
    const info = solveState(this.boardState);
    if (!info.solvable || !info.firstMove) return null;
    const ref = info.firstMove;
    const panel = this.panels[ref.pi];
    const screw = panel?.screws[ref.si];
    if (!panel || !screw) return null;

    this.cheated = true;
    screw.loose = true;
    screw.out = true;
    const slot = this.slots.find((sl) => sl.c === screw.c);
    if (slot) {
      slot.n += 1;
      if (slot.n >= CLEAR_COUNT) this.slots = this.slots.filter((sl) => sl !== slot);
    } else if (this.slots.length < TRAY_CAPACITY) {
      this.slots.push({ c: screw.c, n: 1 });
    }
    if (panel.screws.every((s) => s.out)) panel.alive = false;
    this.message = "Cheat: one screw auto-solved.";
    this.afterBoardChange();
    this.events.onHud?.();
    return ref;
  }

  popTop(): boolean {
    if (this.phase !== "playing") return false;
    const top = this.panels.filter((p) => p.alive).sort((a, b) => b.z - a.z)[0];
    if (!top) return false;
    this.cheated = true;
    for (const screw of top.screws) {
      screw.out = true;
      screw.loose = true;
    }
    top.alive = false;
    this.message = "Cheat: top panel popped.";
    this.afterBoardChange();
    this.events.onHud?.();
    return true;
  }

  skipLevel(): void {
    if (this.phase !== "playing" && this.phase !== "between") return;
    this.cheated = true;
    if (!this.practice) {
      const cleared = this.levelIndex;
      this.progress.unlocked = Math.max(this.progress.unlocked, cleared + 1);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, cleared);
      saveProgress(this.progress);
    }
    this.next();
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScores: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestScores: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestScores ?? {})) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) bestScores[key] = value;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScores,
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
