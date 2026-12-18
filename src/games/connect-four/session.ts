/*
 * Connect Four campaign session: board state, AI turns, cheats, score and
 * progress. Rules/AI live in logic.ts; this file is the play state around
 * them. Progress uses the gamespace.v2 namespace (legacy keys are ignored).
 */
import type { RoomContext } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  type CellRef,
  type Grid,
  type Player,
  type RandomFn,
  analyzeThreats,
  bestColumn,
  cloneGrid,
  countDiscs,
  dropDisc,
  legalColumns,
  lowRow,
} from "./logic";
import { CAMPAIGN_LEVELS, type ConnectFourLevel, levelConfig } from "./levels";
import {
  type OnlineConnectAction,
  type OnlineConnectState,
  applyOnlineConnect,
  createOnlineConnectState,
} from "./online";

const STORAGE_KEY = "gamespace.v2.connect-four";
const SCHEMA = 1;

export interface ConnectFourScore {
  wins: number;
  losses: number;
  draws: number;
}

export interface RoundResult {
  level: number;
  name: string;
  won: boolean;
  draw: boolean;
  assisted: boolean;
  nextUnlocked: boolean;
  campaignComplete: boolean;
  score: ConnectFourScore;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestStreak: number;
}

interface Snapshot {
  grid: Grid;
  turn: Player;
  over: boolean;
  winner: 0 | Player;
  winCells: CellRef[] | null;
  lastMove: LastMove | null;
  moves: number;
}

export interface LastMove {
  row: number;
  col: number;
  player: Player;
}

export interface ConnectFourEvents {
  onHud?: () => void;
  onRoundEnd?: (result: RoundResult) => void;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class ConnectFourSession {
  levelIndex = 1;
  level: ConnectFourLevel = levelConfig(1);
  grid: Grid = cloneGrid(this.level.grid);
  turn: Player = 1;
  over = false;
  winner: 0 | Player = 0;
  winCells: CellRef[] | null = null;
  lastMove: LastMove | null = null;
  moves = 0;
  difficulty: "easy" | "hard" = "hard";
  cheats = { weak: false, threats: false, hint: false };
  skipAi = false;
  score: ConnectFourScore = { wins: 0, losses: 0, draws: 0 };

  private progress: Progress;
  private history: Snapshot[] = [];
  private streak = 0;
  private tallied = false;
  private assistedRound = false;
  private practice = false;
  private hintCache: { key: number; col: number | null } = { key: -1, col: null };
  private threatCache: { key: number; map: ReturnType<typeof analyzeThreats> } | null = null;
  online: OnlineTurnRoom<OnlineConnectState, OnlineConnectAction> | null = null;
  private onlineResultRound = 0;
  private readonly events: ConnectFourEvents;
  private readonly random: RandomFn;

  constructor(events: ConnectFourEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // start() must not emit HUD/round events: the scene is not assigned yet.
    this.start(this.progress.unlocked);
  }

  get bestStreak(): number {
    return this.progress.bestStreak;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get levelName(): string {
    return this.level.name;
  }

  get objectiveText(): string {
    if (this.online) return "Main sampai selesai";
    return this.level.objective.type === "win_in"
      ? `Win in ${this.level.objective.moves} move${this.level.objective.moves === 1 ? "" : "s"}`
      : "Win the match";
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  /** 1 = Red, 2 = Blue. Online seats map 0 -> Red, 1 -> Blue. */
  get myColor(): Player {
    return this.online ? ((this.online.seat + 1) as Player) : 1;
  }

  get turnIsHuman(): boolean {
    if (this.over) return false;
    return this.turn === this.myColor;
  }

  enableOnline(room: RoomContext<OnlineConnectState, OnlineConnectAction>): void {
    this.online = new OnlineTurnRoom(room, {
      createState: createOnlineConnectState,
      apply: applyOnlineConnect,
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

  /** Human input: local campaign drop or an online intent. */
  humanDrop(col: number): boolean {
    if (this.online) {
      if (!this.turnIsHuman) return false;
      this.online.send({ type: "drop", col });
      return true;
    }
    return this.drop(col, 1);
  }

  private applyOnlineView(state: OnlineConnectState): void {
    this.grid = cloneGrid(state.grid);
    this.turn = (state.turn + 1) as Player;
    this.over = state.over;
    this.winner = state.winner === null ? 0 : ((state.winner + 1) as Player);
    this.winCells = state.winCells;
    this.lastMove = state.lastMove;
    this.moves = countDiscs(this.grid).filled;
    this.events.onHud?.();

    if (state.over && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      const seat = this.online?.seat ?? 0;
      const won = state.winner === seat;
      const rival = 1 - seat;
      this.events.onRoundEnd?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        won,
        draw: state.winner === null,
        assisted: false,
        nextUnlocked: false,
        campaignComplete: false,
        score: {
          wins: state.scores[seat] ?? 0,
          losses: state.scores[rival] ?? 0,
          draws: 0,
        },
      });
    }
  }

  start(index: number): void {
    if (this.online) return;
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.grid = cloneGrid(this.level.grid);
    this.moves = countDiscs(this.grid).filled;
    this.turn = this.level.turn;
    this.over = false;
    this.winner = 0;
    this.winCells = null;
    this.lastMove = null;
    this.difficulty = this.level.ai;
    this.history = [];
    this.skipAi = false;
    this.tallied = false;
    this.assistedRound = false;
    this.practice = false;
    this.hintCache = { key: -1, col: null };
    this.threatCache = null;
  }

  restart(): void {
    if (this.online) {
      if (this.over) this.online.send({ type: "rematch" });
      return;
    }
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = { wins: 0, losses: 0, draws: 0 };
    this.streak = 0;
    this.cheats = { weak: false, threats: false, hint: false };
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the round never saves progress or bests. */
  cheatJump(index: number): void {
    if (this.online) return;
    this.start(index);
    this.practice = true;
  }

  /** Drops a disc for one seat. Returns false when the move is not legal. */
  drop(col: number, seat: Player): boolean {
    if (this.over || this.turn !== seat) return false;
    const outcome = dropDisc(this.grid, col, seat);
    if (!outcome) return false;

    if (seat === 1) this.history.push(this.snapshot());
    this.grid = outcome.grid;
    this.moves += 1;
    this.lastMove = { row: outcome.row, col, player: seat };
    this.hintCache = { key: -1, col: null };
    this.threatCache = null;

    if (outcome.winCells) {
      this.over = true;
      this.winner = seat;
      this.winCells = outcome.winCells;
    } else if (outcome.draw) {
      this.over = true;
      this.winner = 0;
      this.winCells = null;
    } else {
      let next: Player = seat === 1 ? 2 : 1;
      if (seat === 1 && this.skipAi) {
        this.skipAi = false; // cheat: extra turn, the AI is skipped once
        next = 1;
      }
      this.turn = next;
    }

    if (this.over) this.finishRound();
    else this.events.onHud?.();
    return true;
  }

  needsAi(): boolean {
    if (this.online) return false;
    return !this.over && this.turn === 2;
  }

  aiColumn(): number {
    if (this.over || this.turn !== 2) return -1;
    const columns = legalColumns(this.grid);
    if (!columns.length) return -1;
    if (this.cheats.weak) {
      return columns[Math.floor(this.random() * columns.length)] ?? columns[0] ?? -1;
    }
    const depth = this.difficulty === "easy" ? 1 : 4;
    const pick = bestColumn(this.grid, 2, depth, this.difficulty !== "easy", this.random);
    return pick >= 0 ? pick : (columns[0] ?? -1);
  }

  aiDrop(): boolean {
    const col = this.aiColumn();
    return col >= 0 && this.drop(col, 2);
  }

  /** Best column for the human, cached per board so it does not flicker. */
  hintColumn(): number | null {
    if (this.online || this.over || this.turn !== 1) return null;
    if (this.hintCache.key === this.moves) return this.hintCache.col;
    const col = bestColumn(this.grid, 1, 4, true, this.random);
    const result = col >= 0 && lowRow(this.grid, col) >= 0 ? col : null;
    this.hintCache = { key: this.moves, col: result };
    return result;
  }

  threats(): ReturnType<typeof analyzeThreats> | null {
    if (this.online || this.over) return null;
    if (this.threatCache?.key === this.moves) return this.threatCache.map;
    const map = analyzeThreats(this.grid, 3);
    this.threatCache = { key: this.moves, map };
    return map;
  }

  toggleWeak(): boolean {
    this.cheats.weak = !this.cheats.weak;
    this.assistedRound = true;
    this.events.onHud?.();
    return this.cheats.weak;
  }

  toggleThreats(): boolean {
    this.cheats.threats = !this.cheats.threats;
    this.events.onHud?.();
    return this.cheats.threats;
  }

  toggleHint(): boolean {
    this.cheats.hint = !this.cheats.hint;
    if (this.cheats.hint) this.assistedRound = true;
    this.events.onHud?.();
    return this.cheats.hint;
  }

  toggleSkip(): boolean {
    if (this.over) return this.skipAi;
    this.skipAi = !this.skipAi;
    if (this.skipAi) this.assistedRound = true;
    this.events.onHud?.();
    return this.skipAi;
  }

  toggleDifficulty(): "easy" | "hard" {
    this.difficulty = this.difficulty === "hard" ? "easy" : "hard";
    this.assistedRound = true;
    this.events.onHud?.();
    return this.difficulty;
  }

  /** Rewinds to before the last human move (the AI reply included). */
  undo(): boolean {
    if (this.online) return false;
    const snapshot = this.history.pop();
    if (!snapshot) return false;
    if (this.tallied) {
      if (this.winner === 0) this.score.draws = Math.max(0, this.score.draws - 1);
      else if (this.winner === 1) this.score.wins = Math.max(0, this.score.wins - 1);
      else this.score.losses = Math.max(0, this.score.losses - 1);
      if (this.winner === 1) this.streak = Math.max(0, this.streak - 1);
      this.tallied = false;
    }
    this.restore(snapshot);
    this.assistedRound = true;
    this.hintCache = { key: -1, col: null };
    this.threatCache = null;
    this.events.onHud?.();
    return true;
  }

  private snapshot(): Snapshot {
    return {
      grid: cloneGrid(this.grid),
      turn: this.turn,
      over: this.over,
      winner: this.winner,
      winCells: this.winCells ? this.winCells.map(([r, c]) => [r, c] as const) : null,
      lastMove: this.lastMove ? { ...this.lastMove } : null,
      moves: this.moves,
    };
  }

  private restore(snapshot: Snapshot): void {
    this.grid = cloneGrid(snapshot.grid);
    this.turn = snapshot.turn;
    this.over = snapshot.over;
    this.winner = snapshot.winner;
    this.winCells = snapshot.winCells;
    this.lastMove = snapshot.lastMove;
    this.moves = snapshot.moves;
  }

  /** Checkpoint for the shared pause menu. */
  saveState(): unknown {
    return {
      ...this.snapshot(),
      levelIndex: this.levelIndex,
      difficulty: this.difficulty,
      cheats: { ...this.cheats },
      skipAi: this.skipAi,
      score: { ...this.score },
    };
  }

  loadState(state: unknown): void {
    if (!state || typeof state !== "object") return;
    const saved = state as Snapshot & {
      levelIndex?: number;
      difficulty?: "easy" | "hard";
      cheats?: { weak: boolean; threats: boolean; hint: boolean };
      skipAi?: boolean;
      score?: ConnectFourScore;
    };
    if (!Array.isArray(saved.grid) || typeof saved.moves !== "number") return;

    this.levelIndex = Math.max(1, Math.floor(saved.levelIndex ?? this.levelIndex));
    this.level = levelConfig(this.levelIndex);
    this.restore(saved);
    if (saved.difficulty) this.difficulty = saved.difficulty;
    if (saved.cheats) this.cheats = { ...saved.cheats };
    if (typeof saved.skipAi === "boolean") this.skipAi = saved.skipAi;
    if (saved.score) this.score = { ...saved.score };
    this.history = [];
    this.hintCache = { key: -1, col: null };
    this.threatCache = null;
    this.events.onHud?.();
  }

  private finishRound(): void {
    if (this.tallied) return;
    this.tallied = true;
    const won = this.winner === 1;
    const draw = this.winner === 0;
    const assisted =
      this.practice || this.assistedRound || this.cheats.weak || this.cheats.hint || this.cheats.threats;
    if (draw) this.score.draws += 1;
    else if (won) this.score.wins += 1;
    else this.score.losses += 1;

    if (!this.practice) this.streak = won ? this.streak + 1 : 0;
    const nextUnlocked = !this.practice && won && this.levelIndex >= this.progress.unlocked;
    if (won && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      if (!assisted) this.progress.bestStreak = Math.max(this.progress.bestStreak, this.streak);
    }
    if (!this.practice) saveProgress(this.progress);

    this.events.onHud?.();
    this.events.onRoundEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      draw,
      assisted,
      nextUnlocked,
      campaignComplete: won && !this.practice && this.levelIndex === CAMPAIGN_LEVELS,
      score: { ...this.score },
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, bestStreak: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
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
