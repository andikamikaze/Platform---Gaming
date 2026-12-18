/*
 * Tic Tac Toe campaign session: board state, AI turns, cheats, score and
 * progress. Rules/AI live in logic.ts; this file is the play state around
 * them. Progress uses the gamespace.v2 namespace (legacy keys are ignored).
 */
import {
  type Board,
  type Player,
  type RandomFn,
  bestMoveFor,
  cloneBoard,
  emptyCells,
  otherPlayer,
  winnerOf,
} from "./logic";
import { CAMPAIGN_LEVELS, type TicTacToeAi, type TicTacToeLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.tic-tac-toe";
const SCHEMA = 1;

export interface TicTacToeScore {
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
  practice: boolean;
  campaignComplete: boolean;
  score: TicTacToeScore;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestStreak: number;
}

interface Snapshot {
  board: Board;
  turn: Player;
  over: boolean;
  winner: 0 | Player;
  winLine: readonly [number, number, number] | null;
  last: number;
  moves: number;
}

export interface TicTacToeEvents {
  onHud?: () => void;
  onRoundEnd?: (result: RoundResult) => void;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export function markLabel(mark: Player): "X" | "O" {
  return mark === 1 ? "X" : "O";
}

export class TicTacToeSession {
  levelIndex = 1;
  level: TicTacToeLevel = levelConfig(1);
  board: Board = cloneBoard(this.level.board);
  turn: Player = this.level.mover;
  humanMark: Player = this.level.mover;
  aiMark: Player = otherPlayer(this.level.mover);
  over = false;
  winner: 0 | Player = 0;
  winLine: readonly [number, number, number] | null = null;
  last = -1;
  moves = 0;
  difficulty: TicTacToeAi = "perfect";
  cheats = { hint: false };
  skipAi = false;
  practice = false;
  score: TicTacToeScore = { wins: 0, losses: 0, draws: 0 };
  puzzlesSolved = 0;

  private progress: Progress;
  private history: Snapshot[] = [];
  private streak = 0;
  private tallied = false;
  private assistedRound = false;
  private hintCache: { key: number; cell: number | null } = { key: -1, cell: null };
  private readonly events: TicTacToeEvents;
  private readonly random: RandomFn;

  constructor(events: TicTacToeEvents = {}, random: RandomFn = Math.random) {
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

  get streakCount(): number {
    return this.streak;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get levelName(): string {
    return this.level.name;
  }

  get objectiveText(): string {
    return "Find the forced win";
  }

  start(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.practice = practice;
    this.level = levelConfig(this.levelIndex);
    this.board = cloneBoard(this.level.board);
    this.turn = this.level.mover;
    this.humanMark = this.level.mover;
    this.aiMark = otherPlayer(this.level.mover);
    this.over = false;
    this.winner = 0;
    this.winLine = null;
    this.last = -1;
    this.moves = 9 - emptyCells(this.board).length;
    this.difficulty = this.level.ai;
    this.history = [];
    this.skipAi = false;
    this.cheats = { hint: false };
    this.tallied = false;
    this.assistedRound = false;
    this.hintCache = { key: -1, cell: null };
  }

  restart(): void {
    this.start(this.levelIndex, this.practice);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1, false);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = { wins: 0, losses: 0, draws: 0 };
    this.puzzlesSolved = 0;
    this.streak = 0;
    this.start(1);
    this.events.onHud?.();
  }

  /** Legacy "Puzzle" control: deal a generated practice position. */
  newPuzzle(levelNumber: number): void {
    this.start(levelNumber, true);
    this.events.onHud?.();
  }

  /** Places a mark. Returns false when the move is not legal. */
  place(cell: number, seat: Player): boolean {
    if (this.over || this.turn !== seat) return false;
    if (!Number.isInteger(cell) || cell < 0 || cell >= 9 || this.board[cell]) return false;

    if (seat === this.humanMark) this.history.push(this.snapshot());
    this.board[cell] = seat;
    this.moves += 1;
    this.last = cell;
    this.hintCache = { key: -1, cell: null };

    const win = winnerOf(this.board);
    if (win) {
      this.over = true;
      this.winner = win.player;
      this.winLine = win.line;
    } else if (seat === this.humanMark && this.skipAi) {
      this.skipAi = false; // cheat: the bot loses its next turn
    } else {
      this.turn = otherPlayer(seat);
    }

    if (this.over) this.finishRound();
    else this.events.onHud?.();
    return true;
  }

  needsAi(): boolean {
    return !this.over && this.turn === this.aiMark;
  }

  aiMove(): boolean {
    if (this.over || this.turn !== this.aiMark) return false;
    const move = this.pickAiMove();
    return move >= 0 && this.place(move, this.aiMark);
  }

  private pickAiMove(): number {
    const options = emptyCells(this.board);
    if (options.length === 0) return -1;
    if (this.difficulty === "easy" && this.random() < 0.4) {
      return options[Math.min(options.length - 1, Math.floor(this.random() * options.length))] ?? -1;
    }
    const best = bestMoveFor(this.board, this.aiMark, this.random);
    return best >= 0 ? best : (options[0] ?? -1);
  }

  /** Best cell for the human, cached per position so the hint does not flicker. */
  hintCell(): number | null {
    if (this.over || this.turn !== this.humanMark) return null;
    if (this.hintCache.key === this.moves) return this.hintCache.cell;
    const cell = bestMoveFor(this.board, this.humanMark, () => 0);
    const result = cell >= 0 ? cell : null;
    this.hintCache = { key: this.moves, cell: result };
    return result;
  }

  toggleHint(): boolean {
    this.cheats.hint = !this.cheats.hint;
    if (this.cheats.hint) this.assistedRound = true;
    this.events.onHud?.();
    return this.cheats.hint;
  }

  toggleDifficulty(): TicTacToeAi {
    this.difficulty = this.difficulty === "perfect" ? "easy" : "perfect";
    this.assistedRound = true;
    this.events.onHud?.();
    return this.difficulty;
  }

  toggleSkip(): boolean {
    if (this.over) return this.skipAi;
    this.skipAi = !this.skipAi;
    if (this.skipAi) this.assistedRound = true;
    this.events.onHud?.();
    return this.skipAi;
  }

  /** Cheat: play the hinted move right now. */
  playBestCheat(): boolean {
    if (this.over || this.turn !== this.humanMark) return false;
    const cell = this.hintCell();
    if (cell === null) return false;
    this.assistedRound = true;
    return this.place(cell, this.humanMark);
  }

  /** Rewinds to before the last human move (the AI reply included). */
  undo(): boolean {
    if (this.over) return false; // legacy only undoes while the round is live
    const snapshot = this.history.pop();
    if (!snapshot) return false;
    this.restore(snapshot);
    this.assistedRound = true;
    this.hintCache = { key: -1, cell: null };
    this.events.onHud?.();
    return true;
  }

  private snapshot(): Snapshot {
    return {
      board: cloneBoard(this.board),
      turn: this.turn,
      over: this.over,
      winner: this.winner,
      winLine: this.winLine,
      last: this.last,
      moves: this.moves,
    };
  }

  private restore(snapshot: Snapshot): void {
    this.board = cloneBoard(snapshot.board);
    this.turn = snapshot.turn;
    this.over = snapshot.over;
    this.winner = snapshot.winner;
    this.winLine = snapshot.winLine;
    this.last = snapshot.last;
    this.moves = snapshot.moves;
  }

  /** Checkpoint for the shared pause menu. */
  saveState(): unknown {
    return {
      ...this.snapshot(),
      levelIndex: this.levelIndex,
      humanMark: this.humanMark,
      aiMark: this.aiMark,
      difficulty: this.difficulty,
      cheats: { ...this.cheats },
      skipAi: this.skipAi,
      practice: this.practice,
      score: { ...this.score },
      puzzlesSolved: this.puzzlesSolved,
    };
  }

  loadState(state: unknown): void {
    if (!state || typeof state !== "object") return;
    const saved = state as Snapshot & {
      levelIndex?: number;
      humanMark?: Player;
      aiMark?: Player;
      difficulty?: TicTacToeAi;
      cheats?: { hint: boolean };
      skipAi?: boolean;
      practice?: boolean;
      score?: TicTacToeScore;
      puzzlesSolved?: number;
    };
    if (!Array.isArray(saved.board) || typeof saved.moves !== "number") return;

    this.levelIndex = Math.max(1, Math.floor(saved.levelIndex ?? this.levelIndex));
    this.level = levelConfig(this.levelIndex);
    this.restore(saved);
    if (saved.humanMark) this.humanMark = saved.humanMark;
    if (saved.aiMark) this.aiMark = saved.aiMark;
    if (saved.difficulty) this.difficulty = saved.difficulty;
    if (saved.cheats) this.cheats = { ...saved.cheats };
    if (typeof saved.skipAi === "boolean") this.skipAi = saved.skipAi;
    if (typeof saved.practice === "boolean") this.practice = saved.practice;
    if (saved.score) this.score = { ...saved.score };
    if (typeof saved.puzzlesSolved === "number") this.puzzlesSolved = saved.puzzlesSolved;
    this.history = [];
    this.hintCache = { key: -1, cell: null };
    this.events.onHud?.();
  }

  private finishRound(): void {
    if (this.tallied) return;
    this.tallied = true;
    const won = this.winner === this.humanMark;
    const draw = this.winner === 0;
    const assisted = this.assistedRound || this.cheats.hint;

    if (draw) this.score.draws += 1;
    else if (won) this.score.wins += 1;
    else this.score.losses += 1;

    this.streak = won ? this.streak + 1 : 0;
    if (won) {
      if (this.practice) {
        this.puzzlesSolved += 1;
      } else {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      if (!assisted && !this.practice) {
        this.progress.bestStreak = Math.max(this.progress.bestStreak, this.streak);
      }
    }
    saveProgress(this.progress);

    this.events.onHud?.();
    this.events.onRoundEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      draw,
      assisted,
      practice: this.practice,
      campaignComplete: !this.practice && won && this.levelIndex === CAMPAIGN_LEVELS,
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
