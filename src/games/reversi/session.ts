/*
 * Reversi campaign session: board state, turn flow, AI scheduling state,
 * cheats and saved progress. Rules and AI live in logic.ts; this file is the
 * playable session around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; legacy reversiCampaignV2 keys are
 * intentionally ignored.
 */
import type { RoomContext } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  BLACK,
  BOARD_SIZE,
  type AiDifficulty,
  type Board,
  type Move,
  type Player,
  type ReversiObjective,
  WHITE,
  applyMove,
  bestMove,
  chooseAiMove,
  countDiscs,
  createStandardBoard,
  flipsFor,
  legalMoves,
  objectiveMet,
  otherPlayer,
  parseBoardRows,
} from "./logic";
import { type ReversiLevel, levelConfig } from "./levels";
import {
  type OnlineReversiAction,
  type OnlineReversiState,
  applyOnlineReversi,
  createOnlineReversiState,
  seatDisc,
} from "./online";

const STORAGE_KEY = "gamespace.v2.reversi";
const SCHEMA = 1;

interface LevelBest {
  margin: number;
  moves: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  best: Record<string, LevelBest>;
}

export interface ReversiResult {
  level: number;
  name: string;
  objective: ReversiObjective;
  /** The level objective was met. */
  met: boolean;
  /** Black finished with more discs. */
  gameWon: boolean;
  draw: boolean;
  black: number;
  white: number;
  margin: number;
  moves: number;
  /** A new best margin for this level was recorded. */
  best: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface ReversiEvents {
  onHud?: () => void;
  onWin?: (result: ReversiResult) => void;
}

export type Awaiting = "player" | "ai" | "over";

export class ReversiSession {
  levelIndex = 1;
  level: ReversiLevel = levelConfig(1);
  board: Board = createStandardBoard();
  turn: Player = BLACK;
  awaiting: Awaiting = "player";
  over = false;
  cheats = { auto: false, hint: false };
  aiDifficulty: AiDifficulty = "greedy";
  /** One-shot message (a pass, for example) for the scene to toast. */
  notice: string | null = null;
  moves = 0;
  lastResult: ReversiResult | null = null;
  online: OnlineTurnRoom<OnlineReversiState, OnlineReversiAction> | null = null;

  private onlineResultRound = 0;
  private progress: Progress;
  private cheated = false;
  private practice = false;
  private lastAiPass = false;
  private readonly events: ReversiEvents;
  private readonly random: () => number;

  constructor(events: ReversiEvents = {}, random: () => number = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.setup(this.progress.lastLevel);
  }

  /* ------------------------------- read state ------------------------------ */

  get black(): number {
    return countDiscs(this.board).black;
  }

  get white(): number {
    return countDiscs(this.board).white;
  }

  get margin(): number {
    return this.black - this.white;
  }

  get bestMargin(): number | null {
    return this.progress.best[String(this.levelIndex)]?.margin ?? null;
  }

  get bestLabel(): string {
    const best = this.bestMargin;
    return best === null ? "\u2014" : `+${best}`;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  /** AI think delay: the legacy 600ms, or 1100ms after a pass. */
  get aiDelay(): number {
    return this.lastAiPass ? 1100 : 600;
  }

  get hintMove(): Move | null {
    if (this.online || this.over || this.awaiting !== "player") return null;
    return bestMove(legalMoves(this.board, BLACK));
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get myDisc(): Player {
    return this.online ? seatDisc(this.online.seat) : BLACK;
  }

  get turnIsHuman(): boolean {
    return !this.over && this.turn === this.myDisc;
  }

  enableOnline(room: RoomContext<OnlineReversiState, OnlineReversiAction>): void {
    this.online = new OnlineTurnRoom(room, {
      createState: createOnlineReversiState,
      apply: applyOnlineReversi,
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

  /** Online intent; returns a local preview Move for the flip animation. */
  humanPlace(row: number, col: number): Move | null {
    if (!this.online) return null;
    if (!this.turnIsHuman) return null;
    const flips = flipsFor(this.board, row, col, this.myDisc);
    if (!flips) return null;
    this.online.send({ type: "move", row, col });
    return { row, col, flips };
  }

  private applyOnlineView(state: OnlineReversiState): void {
    this.board = state.board.map((row) => row.slice());
    this.turn = seatDisc(state.turn);
    this.over = state.over;
    this.awaiting = state.over ? "over" : state.turn === this.onlineSeat ? "player" : "ai";
    this.notice = state.notice;
    this.moves += 1;
    this.events.onHud?.();

    if (state.over && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      const { black, white } = countDiscs(this.board);
      const seat = this.onlineSeat;
      const won = state.winner === seat;
      this.events.onWin?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        objective: { type: "win" },
        met: won,
        gameWon: won,
        draw: state.winner === null,
        black,
        white,
        margin: black - white,
        moves: 0,
        best: false,
        cheated: false,
        endless: false,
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

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.setup(1);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    this.setup(this.levelIndex + 1);
    this.events.onHud?.();
  }

  load(index: number): void {
    if (this.online) return;
    this.setup(index);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    if (this.online) return;
    this.setup(index, true);
    this.cheated = true;
    this.events.onHud?.();
  }

  /* -------------------------------- gameplay ------------------------------- */

  /** Human places a black disc. Returns the applied move or null. */
  place(row: number, col: number): Move | null {
    if (this.online) return this.humanPlace(row, col);
    if (this.over || this.awaiting !== "player" || this.turn !== BLACK) return null;
    const flips = flipsFor(this.board, row, col, BLACK);
    if (!flips) return null;
    const move: Move = { row, col, flips };
    this.board = applyMove(this.board, move, BLACK);
    this.moves += 1;
    this.advance(BLACK);
    return move;
  }

  /** AI places a white disc. Returns the applied move or null. */
  playAi(): Move | null {
    if (this.online) return null;
    if (this.over || this.awaiting !== "ai" || this.turn !== WHITE) return null;
    const move = chooseAiMove(this.board, WHITE, this.aiDifficulty, this.random);
    if (!move) {
      const other = otherPlayer(this.turn);
      if (legalMoves(this.board, other).length > 0) {
        this.notice = "The AI has no legal moves. It passes.";
        this.turn = other;
        this.awaiting = other === BLACK ? "player" : "ai";
      } else {
        this.finish();
        return null;
      }
      this.events.onHud?.();
      return null;
    }
    this.board = applyMove(this.board, move, WHITE);
    this.moves += 1;
    this.advance(WHITE);
    return move;
  }

  /** Cheat: the human best move is played automatically. */
  playAuto(): Move | null {
    if (this.online) return null;
    if (this.over || this.awaiting !== "player" || !this.cheats.auto) return null;
    const move = bestMove(legalMoves(this.board, BLACK));
    if (!move) return null;
    this.board = applyMove(this.board, move, BLACK);
    this.moves += 1;
    this.advance(BLACK);
    return move;
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleAuto(): boolean {
    if (this.online) return false;
    this.cheats.auto = !this.cheats.auto;
    if (this.cheats.auto) this.cheated = true;
    this.events.onHud?.();
    return this.cheats.auto;
  }

  toggleHint(): boolean {
    if (this.online) return false;
    this.cheats.hint = !this.cheats.hint;
    if (this.cheats.hint) this.cheated = true;
    this.events.onHud?.();
    return this.cheats.hint;
  }

  toggleDifficulty(): AiDifficulty {
    if (this.online) return this.aiDifficulty;
    this.aiDifficulty = this.aiDifficulty === "greedy" ? "easy" : "greedy";
    if (this.aiDifficulty !== this.level.ai) this.cheated = true;
    this.events.onHud?.();
    return this.aiDifficulty;
  }

  /** Cheat: flip one random AI disc to black. */
  cheatFlip(): boolean {
    if (this.online || this.over) return false;
    const whites: { row: number; col: number }[] = [];
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        if (this.board[row]?.[col] === WHITE) whites.push({ row, col });
      }
    }
    if (whites.length === 0) return false;
    const pick = whites[Math.min(whites.length - 1, Math.floor(this.random() * whites.length))];
    if (!pick) return false;
    this.board = this.board.map((line) => [...line]);
    const target = this.board[pick.row];
    if (target) target[pick.col] = BLACK;
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Cheat: make every disc black and end the level as a win. */
  cheatWin(): boolean {
    if (this.online || this.over) return false;
    this.board = this.board.map((row) => row.map((): typeof BLACK => BLACK));
    this.cheated = true;
    this.finish();
    return true;
  }

  /* -------------------------------- internals ------------------------------ */

  private setup(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.board = parseBoardRows(this.level.board) ?? createStandardBoard();
    this.turn = this.level.turn === 2 ? WHITE : BLACK;
    this.aiDifficulty = this.level.ai;
    this.over = false;
    this.cheated = false;
    this.practice = practice;
    this.cheats = { auto: false, hint: false };
    this.moves = 0;
    this.notice = null;
    this.lastAiPass = false;
    this.lastResult = null;

    const discs = countDiscs(this.board);
    if (discs.black === 0 || discs.white === 0) {
      this.board = createStandardBoard();
      this.turn = BLACK;
    }
    this.resolveInitialTurn();

    if (!practice) {
      this.progress.lastLevel = this.levelIndex;
      saveProgress(this.progress);
    }
  }

  /** Passes the turn when the side to move has no legal move (legacy boot flow). */
  private resolveInitialTurn(): void {
    if (legalMoves(this.board, this.turn).length > 0) {
      this.awaiting = this.turn === BLACK ? "player" : "ai";
      return;
    }
    const other = otherPlayer(this.turn);
    if (legalMoves(this.board, other).length > 0) {
      this.notice =
        this.turn === BLACK
          ? "You have no legal moves. Your turn passes."
          : "The AI has no legal moves. It passes.";
      this.turn = other;
      this.awaiting = this.turn === BLACK ? "player" : "ai";
      return;
    }
    // Defensive: a level with no legal move at all falls back to the opening.
    this.board = createStandardBoard();
    this.turn = BLACK;
    this.awaiting = "player";
  }

  /** Legacy advance(): hand the turn over, pass when needed, or end the game. */
  private advance(player: Player): void {
    const other = otherPlayer(player);
    this.notice = null;
    this.lastAiPass = false;

    if (legalMoves(this.board, other).length > 0) {
      this.turn = other;
      this.awaiting = other === BLACK ? "player" : "ai";
      this.events.onHud?.();
      return;
    }

    if (legalMoves(this.board, player).length > 0) {
      this.notice =
        other === BLACK
          ? "You have no legal moves. Your turn passes."
          : "The AI has no legal moves. It passes.";
      this.turn = player;
      this.awaiting = player === BLACK ? "player" : "ai";
      this.lastAiPass = player === WHITE;
      this.events.onHud?.();
      return;
    }

    this.finish();
  }

  private finish(): void {
    if (this.over) return;
    const { black, white } = countDiscs(this.board);
    const met = objectiveMet(this.level.objective, black, white);
    const margin = black - white;
    const key = String(this.levelIndex);
    const previous = this.progress.best[key];
    const best = !this.cheated && met && (previous === undefined || margin > previous.margin);

    if (met && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.lastLevel = this.levelIndex + 1;
    }
    if (best) this.progress.best[key] = { margin, moves: this.moves };
    if (!this.practice) saveProgress(this.progress);

    this.over = true;
    this.awaiting = "over";
    const result: ReversiResult = {
      level: this.levelIndex,
      name: this.level.name,
      objective: this.level.objective,
      met,
      gameWon: black > white,
      draw: black === white,
      black,
      white,
      margin,
      moves: this.moves,
      best,
      cheated: this.cheated,
      endless: Boolean(this.level.endless),
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onWin?.(result);
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, lastLevel: 1, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, LevelBest> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (!value || typeof value !== "object") continue;
      best[key] = {
        margin: Math.floor(Number(value.margin) || 0),
        moves: Math.max(0, Math.floor(Number(value.moves) || 0)),
      };
    }
    const unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
    return {
      schema: SCHEMA,
      unlocked,
      lastLevel: Math.max(1, Math.min(unlocked, Math.floor(Number(raw.lastLevel) || 1))),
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
