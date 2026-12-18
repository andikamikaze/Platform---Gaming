/*
 * Chomp campaign session: board state, AI turns, cheats, score and saved
 * progress. Rules and AI live in logic.ts; this file is the playable state
 * around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; legacy chompBest/chompStats/
 * chompSettings/chompProgress keys are intentionally ignored.
 */
import type { RoomContext } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  type ChompMove,
  type Difficulty,
  type Player,
  type RandomFn,
  type SolverMemo,
  applyBite,
  isLegalMove,
  isPoisonOnly,
  listLegalMoves,
  pickAiMove,
  winningMove,
} from "./logic";
import { CAMPAIGN_LEVELS, type ChompLevel, levelConfig } from "./levels";
import {
  type OnlineChompAction,
  type OnlineChompState,
  applyOnlineChomp,
  createOnlineChompState,
} from "./online";

const STORAGE_KEY = "gamespace.v2.chomp";
const SCHEMA = 1;

export type ChompMode = "soloBot" | "versusLocal";

export interface ChompScore {
  wins: number;
  losses: number;
}

export interface ChompResult {
  level: number;
  name: string;
  winner: Player | null;
  /** The human side (seat 0 vs bot, or either human in local 2P) won. */
  humanWon: boolean;
  assisted: boolean;
  turns: number;
  mode: ChompMode;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  wins: number;
  losses: number;
  bestStreak: number;
}

interface Snapshot {
  widths: number[];
  turn: Player;
  over: boolean;
  winner: Player | null;
  moves: number;
}

export interface ChompEvents {
  onHud?: () => void;
  onRoundEnd?: (result: ChompResult) => void;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class ChompSession {
  levelIndex = 1;
  level: ChompLevel = levelConfig(1);
  widths: number[] = [...this.level.widths];
  turn: Player = 0;
  over = false;
  winner: Player | null = null;
  moves = 0;
  lastMove: ChompMove | null = null;
  mode: ChompMode = "soloBot";
  difficulty: Difficulty = "hard";
  assisted = false;
  score: ChompScore = { wins: 0, losses: 0 };
  memo: SolverMemo = new Map();
  online: OnlineTurnRoom<OnlineChompState, OnlineChompAction> | null = null;

  private onlineResultRound = 0;
  private rowsCache: number | null = null;
  private colsCache: number | null = null;
  private progress: Progress;
  private history: Snapshot[] = [];
  private streak = 0;
  private tallyBackup: { score: ChompScore; streak: number; progress: Progress } | null = null;
  private readonly events: ChompEvents;
  private readonly random: RandomFn;

  constructor(events: ChompEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.score = { wins: this.progress.wins, losses: this.progress.losses };
    // setup() never emits: the scene is not assigned yet.
    this.setup(this.progress.unlocked);
  }

  /* ------------------------------- read state ------------------------------ */

  get rows(): number {
    return this.rowsCache ?? this.level.rows;
  }

  get cols(): number {
    return this.colsCache ?? this.level.cols;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestLabel(): string {
    return this.progress.bestLevel > 0 ? String(this.progress.bestLevel) : "\u2014";
  }

  get bestStreak(): number {
    return this.progress.bestStreak;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  playerLabel(seat: Player): string {
    if (this.online) return this.online.playerName(seat);
    if (this.mode === "soloBot") return seat === 0 ? "You" : "Bot";
    return seat === 0 ? "P1" : "P2";
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get turnIsHuman(): boolean {
    return !this.over && this.turn === this.onlineSeat;
  }

  enableOnline(room: RoomContext<OnlineChompState, OnlineChompAction>): void {
    this.online = new OnlineTurnRoom(room, {
      createState: (round, scores) => createOnlineChompState(this.rows, this.cols, round, scores),
      apply: applyOnlineChomp,
      onChange: (state) => this.applyOnlineView(state),
    });
    this.applyOnlineView(this.online.state);
  }

  startOnline(): void {
    this.online?.start();
  }

  destroyOnline(): void {
    this.online?.destroy();
    this.online = null;
  }

  /** Human input: local bite or an online intent. */
  humanBite(r: number, c: number): boolean {
    if (!this.online) return this.bite(r, c);
    if (!this.turnIsHuman || !isLegalMove(this.widths, r, c)) return false;
    this.online.send({ type: "bite", r, c });
    return true;
  }

  private applyOnlineView(state: OnlineChompState): void {
    this.widths = [...state.widths];
    this.rowsCache = state.rows;
    this.colsCache = state.cols;
    this.turn = state.turn as Player;
    this.over = state.over;
    this.winner = state.winner === null ? null : (state.winner as Player);
    this.lastMove = state.lastMove;
    this.moves += 1;
    this.events.onHud?.();

    if (state.over && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      const seat = this.onlineSeat;
      this.events.onRoundEnd?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        winner: this.winner,
        humanWon: state.winner === seat,
        assisted: false,
        turns: this.moves,
        mode: "versusLocal",
      });
    }
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    if (this.online) {
      if (this.over) this.online.send({ type: "rematch" });
      return;
    }
    this.setup(this.levelIndex);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = { wins: 0, losses: 0 };
    this.streak = 0;
    this.setup(1);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    this.setup(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    if (this.online) return;
    this.setup(Math.max(1, this.levelIndex - 1));
    this.events.onHud?.();
  }

  load(index: number): void {
    if (this.online) return;
    this.setup(index);
    this.events.onHud?.();
  }

  private setup(index: number): void {
    this.rowsCache = null;
    this.colsCache = null;
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.widths = [...this.level.widths];
    if (isPoisonOnly(this.widths)) {
      // Defensive: a malformed level falls back to the full tray.
      this.widths = Array.from({ length: this.level.rows }, () => this.level.cols);
    }
    this.turn = 0;
    this.over = false;
    this.winner = null;
    this.moves = 0;
    this.lastMove = null;
    this.difficulty = this.level.ai;
    this.assisted = false;
    this.history = [];
    this.tallyBackup = null;
    this.memo = new Map();
  }

  /* -------------------------------- gameplay ------------------------------- */

  /** Applies a bite for the side to move. Returns false when it is illegal. */
  bite(r: number, c: number): boolean {
    if (this.online) return false;
    if (this.over || !isLegalMove(this.widths, r, c)) return false;
    this.history.push(this.snapshot());
    this.lastMove = { r, c };
    this.moves += 1;

    if (r === 0 && c === 0) {
      // The current player ate the poison square and loses.
      this.widths = applyBite(this.widths, r, c);
      this.finish(this.turn === 0 ? 1 : 0);
      return true;
    }

    this.widths = applyBite(this.widths, r, c);
    if (isPoisonOnly(this.widths)) {
      // The opponent is forced to eat the poison next; resolve it now.
      this.finish(this.turn);
      return true;
    }

    this.turn = this.turn === 0 ? 1 : 0;
    this.events.onHud?.();
    return true;
  }

  needsAi(): boolean {
    if (this.online) return false;
    return !this.over && this.mode === "soloBot" && this.turn === 1;
  }

  aiMove(): boolean {
    if (!this.needsAi()) return false;
    const move = pickAiMove(this.widths, this.difficulty, this.memo, this.random);
    return this.bite(move.r, move.c);
  }

  /** Best bite for the side to move; random legal fallback when lost. */
  hint(): ChompMove | null {
    if (this.online || this.over) return null;
    const move = winningMove(this.widths, this.memo);
    if (move) {
      this.assisted = true;
      return move;
    }
    const legal = listLegalMoves(this.widths, true);
    if (legal.length === 0) return null;
    this.assisted = true;
    return legal[Math.floor(this.random() * legal.length)] ?? legal[0] ?? null;
  }

  /** Cheat: the hard AI plays the current side's move. */
  autoMove(): boolean {
    if (this.online || this.over) return false;
    this.assisted = true;
    const move = pickAiMove(this.widths, "hard", this.memo, this.random);
    return this.bite(move.r, move.c);
  }

  /** Rewinds past the last decision (including an AI reply). */
  undo(): boolean {
    if (this.online) return false;
    if (this.history.length === 0) return false;
    while (this.history.length > 0) {
      const snapshot = this.history.pop();
      if (!snapshot) break;
      this.restore(snapshot);
      if (this.mode === "versusLocal" || this.turn === 0) break;
    }
    if (this.tallyBackup) {
      this.score = { ...this.tallyBackup.score };
      this.streak = this.tallyBackup.streak;
      this.progress = { ...this.tallyBackup.progress };
      this.tallyBackup = null;
      saveProgress(this.progress);
    }
    this.assisted = true;
    this.events.onHud?.();
    return true;
  }

  /* --------------------------------- modes --------------------------------- */

  toggleMode(): ChompMode {
    if (this.online) return this.mode;
    this.mode = this.mode === "soloBot" ? "versusLocal" : "soloBot";
    this.events.onHud?.();
    return this.mode;
  }

  toggleDifficulty(): Difficulty {
    if (this.online) return this.difficulty;
    this.difficulty = this.difficulty === "hard" ? "easy" : "hard";
    this.events.onHud?.();
    return this.difficulty;
  }

  /* -------------------------------- internals ------------------------------ */

  private snapshot(): Snapshot {
    return {
      widths: [...this.widths],
      turn: this.turn,
      over: this.over,
      winner: this.winner,
      moves: this.moves,
    };
  }

  private restore(snapshot: Snapshot): void {
    this.widths = [...snapshot.widths];
    this.turn = snapshot.turn;
    this.over = snapshot.over;
    this.winner = snapshot.winner;
    this.moves = snapshot.moves;
    this.lastMove = null;
  }

  private finish(winner: Player): void {
    if (this.over) return;
    this.over = true;
    this.winner = winner;
    this.tallyBackup = {
      score: { ...this.score },
      streak: this.streak,
      progress: { ...this.progress },
    };

    if (!this.assisted) {
      if (this.mode === "soloBot") {
        if (winner === 0) {
          this.score.wins += 1;
          this.streak += 1;
          this.progress.bestStreak = Math.max(this.progress.bestStreak, this.streak);
          this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
          this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        } else {
          this.score.losses += 1;
          this.streak = 0;
        }
        this.progress.wins = this.score.wins;
        this.progress.losses = this.score.losses;
      } else {
        // Local 2P clears the level whoever wins.
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onRoundEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      winner,
      humanWon: this.mode === "soloBot" ? winner === 0 : true,
      assisted: this.assisted,
      turns: this.moves,
      mode: this.mode,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, wins: 0, losses: 0, bestStreak: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
    return {
      schema: SCHEMA,
      unlocked,
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
      bestStreak: Math.max(0, Math.floor(Number(raw.bestStreak) || 0)),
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
