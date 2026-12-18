/*
 * Checkers campaign session: board state, turn flow, game modes, cheats,
 * undo and saved progress. Rules and AI live in logic.ts; this file is the
 * playable session around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; legacy checkersCampaign keys are
 * intentionally ignored.
 */
import type { RoomContext } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  type BotConfig,
  type Color,
  type GameResult,
  type GameState,
  type MoveList,
  type ResultReason,
  type StepMove,
  type TurnMove,
  applySingleStep,
  bestTurnMove,
  chooseBotMove,
  colorName,
  colorOf,
  freeMoves,
  initialState,
  movesFor,
  objectiveText,
  opponent,
  parseBoard,
  pieceAt,
  standardBoard,
} from "./logic";
import { CAMPAIGN_LEVELS, type CheckersLevel, levelConfig } from "./levels";
import {
  type OnlineCheckersAction,
  type OnlineCheckersState,
  applyOnlineCheckers,
  createOnlineCheckersState,
  seatColor,
} from "./online";

const STORAGE_KEY = "gamespace.v2.checkers";
const SCHEMA = 1;

export type Submode = "campaign" | "bot" | "local";

/** Legacy Elo presets: search depth, evaluation noise, blunder rate, budget. */
export const ELO_PRESETS: Record<number, BotConfig> = {
  800: { depth: 1, noise: 150, rand: 0.35, ms: 60 },
  1200: { depth: 2, noise: 70, rand: 0.12, ms: 120 },
  1600: { depth: 4, noise: 25, rand: 0.02, ms: 300 },
  2000: { depth: 6, noise: 8, rand: 0, ms: 600 },
  2400: { depth: 9, noise: 0, rand: 0, ms: 1000 },
};

export const ELO_LADDER: readonly number[] = [800, 1200, 1600, 2000, 2400];

interface LevelBest {
  /** Fewest human turns used to clear the level. */
  moves: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  best: Record<string, LevelBest>;
}

export interface CheckersResult {
  level: number;
  name: string;
  winner: Color | null;
  reason: ResultReason;
  /** Red (the campaign player) won. */
  won: boolean;
  draw: boolean;
  objectiveMet: boolean;
  moves: number;
  /** A new best move count was recorded for this level. */
  best: boolean;
  cheated: boolean;
  endless: boolean;
  mode: Submode;
  title: string;
  detail: string;
}

export interface CheckersEvents {
  onHud?: () => void;
  onResult?: (result: CheckersResult) => void;
}

export interface CheckersCheats {
  remove: boolean;
  free: boolean;
  extra: boolean;
}

export class CheckersSession {
  levelIndex = 1;
  level: CheckersLevel = levelConfig(1);
  state: GameState = initialState(parseBoard(this.level.board), this.level.turn);
  mode: Submode = "campaign";
  elo = 1200;
  selected = -1;
  /** One-shot hint (from square + target) drawn by the scene. */
  hint: StepMove | null = null;
  cheats: CheckersCheats = { remove: false, free: false, extra: false };
  movesThisLevel = 0;
  lastResult: CheckersResult | null = null;
  online: OnlineTurnRoom<OnlineCheckersState, OnlineCheckersAction> | null = null;

  private onlineResultRound = 0;
  private progress: Progress;
  private history: GameState[] = [];
  private cheated = false;
  private practice = false;
  private settled = false;
  private readonly events: CheckersEvents;
  private readonly random: () => number;

  constructor(events: CheckersEvents = {}, random: () => number = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // No events from the constructor: the scene is not assigned yet.
    this.setup(this.progress.lastLevel);
  }

  /* ------------------------------- read state ------------------------------ */

  get board(): GameState["board"] {
    return this.state.board;
  }

  get turn(): Color {
    return this.state.turn;
  }

  get over(): boolean {
    return this.state.result !== null;
  }

  get result(): GameResult | null {
    return this.state.result;
  }

  get capturedByRed(): number {
    return this.state.capturedByRed;
  }

  get capturedByBlack(): number {
    return this.state.capturedByBlack;
  }

  get chain(): number {
    return this.state.chain;
  }

  get last(): GameState["last"] {
    return this.state.last;
  }

  get humanTurn(): boolean {
    return !this.state.result && this.isHumanColor(this.state.turn);
  }

  get needsAi(): boolean {
    if (this.online) return false;
    return !this.state.result && this.mode !== "local" && this.state.turn === "b";
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get myColor(): Color {
    return this.online ? seatColor(this.online.seat) : "r";
  }

  enableOnline(room: RoomContext<OnlineCheckersState, OnlineCheckersAction>): void {
    this.online = new OnlineTurnRoom(room, {
      createState: createOnlineCheckersState,
      apply: applyOnlineCheckers,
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

  private applyOnlineView(state: OnlineCheckersState): void {
    this.state = { ...state.game, board: state.game.board.slice() };
    this.selected = this.state.chain >= 0 ? this.state.chain : -1;
    this.hint = null;
    this.events.onHud?.();

    if (this.state.result && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      const winner = this.state.result.winner;
      this.events.onResult?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        winner,
        reason: this.state.result.reason,
        won: winner === this.myColor,
        draw: winner === null,
        objectiveMet: winner === this.myColor,
        moves: this.movesThisLevel,
        best: false,
        cheated: false,
        endless: false,
        mode: "local",
        title: winner === null ? "Draw" : winner === this.myColor ? "You win!" : "You lose",
        detail: `Kamu ${this.myColor === "r" ? "Red" : "Black"}.`,
      });
    }
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestMoves(): number | null {
    return this.progress.best[String(this.levelIndex)]?.moves ?? null;
  }

  get bestLabel(): string {
    if (this.online) return `Room ${this.online.code}`;
    const best = this.bestMoves;
    return best === null ? "\u2014" : String(best);
  }

  get modeLabel(): string {
    if (this.online) return "Online";
    if (this.mode === "campaign") return "Campaign";
    if (this.mode === "bot") return `vs Bot ${this.elo}`;
    return "2 Players";
  }

  get levelLabel(): string {
    if (this.online) return "Online";
    if (this.mode !== "campaign") return this.mode === "bot" ? "AI" : "2P";
    return this.levelIndex > CAMPAIGN_LEVELS
      ? `E${this.levelIndex - CAMPAIGN_LEVELS}`
      : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  get objectiveLabel(): string {
    if (this.online) return "Win the game";
    if (this.mode !== "campaign") return "Win the game";
    return objectiveText(this.level.objective);
  }

  get aiConfig(): BotConfig {
    if (this.mode === "campaign") return this.level.ai;
    return ELO_PRESETS[this.elo] ?? ELO_PRESETS[1200] ?? this.level.ai;
  }

  get aiLabel(): string {
    if (this.mode === "campaign") return `Depth ${this.level.ai.depth}`;
    return `Elo ${this.elo}`;
  }

  isHumanColor(color: Color): boolean {
    if (this.online) return color === this.myColor;
    return this.mode === "local" || color === "r";
  }

  /** Human-facing legal moves (the free-movement cheat applies offline). */
  legalNow(): MoveList {
    if (this.cheats.free && this.humanTurn && this.state.chain < 0) {
      return freeMoves(this.state.board, this.state.turn);
    }
    return movesFor(this.state);
  }

  statusText(): string {
    const result = this.state.result;
    if (this.online) {
      if (result) {
        if (result.winner === null) return "Draw";
        return result.winner === this.myColor ? "You win" : "You lose";
      }
      if (this.state.chain >= 0) return "Chain jump";
      if (this.humanTurn) return movesFor(this.state).type === "jump" ? "Forced jump" : "Your turn";
      return `${colorName(this.state.turn)} thinking\u2026`;
    }
    if (result) {
      if (result.winner === null) return "Draw";
      if (this.mode === "local") return `${colorName(result.winner)} wins`;
      return result.winner === "r" ? "Red wins" : "Black wins";
    }
    if (this.needsAi) return "Bot thinking\u2026";
    if (this.state.chain >= 0) return "Chain jump";
    if (movesFor(this.state).type === "jump") return "Forced jump";
    return `${colorName(this.state.turn)} to move`;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    if (this.online) {
      if (this.over) this.online.send({ type: "rematch" });
      return;
    }
    if (this.mode === "campaign") this.setup(this.levelIndex);
    else this.startMode(this.mode);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.mode = "campaign";
    this.setup(1);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    if (this.mode === "campaign") this.setup(this.levelIndex + 1);
    else this.startMode(this.mode);
    this.events.onHud?.();
  }

  load(index: number): void {
    if (this.online) return;
    this.setup(index);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or a best. */
  cheatJump(index: number): void {
    if (this.online) return;
    this.setup(index, true);
    this.events.onHud?.();
  }

  previousLevel(): void {
    if (this.online) return;
    this.load(Math.max(1, this.levelIndex - 1));
  }

  nextLevel(): void {
    if (this.online) return;
    this.load(this.levelIndex + 1);
  }

  startMode(mode: Submode): void {
    if (this.online) return;
    this.mode = mode;
    this.selected = -1;
    this.hint = null;
    this.history = [];
    this.movesThisLevel = 0;
    this.cheated = false;
    this.practice = false;
    this.settled = false;
    this.lastResult = null;
    this.cheats = { remove: false, free: false, extra: false };
    if (mode === "campaign") {
      this.setup(Math.max(1, this.progress.unlocked));
    } else {
      this.level = levelConfig(this.levelIndex);
      this.state = initialState(standardBoard(), "r");
    }
    this.events.onHud?.();
  }

  cycleMode(): Submode {
    if (this.online) return this.mode;
    const next: Submode =
      this.mode === "campaign" ? "bot" : this.mode === "bot" ? "local" : "campaign";
    this.startMode(next);
    return next;
  }

  cycleElo(): number {
    if (this.online) return this.elo;
    const index = ELO_LADDER.indexOf(this.elo);
    this.elo = ELO_LADDER[(index + 1) % ELO_LADDER.length] ?? 1200;
    this.events.onHud?.();
    return this.elo;
  }

  /* -------------------------------- gameplay ------------------------------- */

  /**
   * Handles a board tap: selects a piece, completes a move or removes an
   * enemy piece while the remove cheat is on. Returns true when a move landed.
   */
  selectSquare(index: number): boolean {
    const state = this.state;
    if (state.result || !this.humanTurn) return false;

    if (this.cheats.remove) {
      const piece = pieceAt(state.board, index);
      if (piece && colorOf(piece) !== state.turn) {
        this.cheatRemove(index);
        return false;
      }
    }

    if (this.selected >= 0) {
      const move = this.legalNow().list.find((m) => m.f === this.selected && m.t === index);
      if (move) return this.applyMove(move.f, move.t);
    }

    if (state.chain >= 0) {
      if (index === state.chain) this.selected = index;
      return false;
    }

    const piece = pieceAt(state.board, index);
    if (piece && colorOf(piece) === state.turn) {
      const legal = this.legalNow();
      if (legal.forced.length > 0 && !legal.forced.includes(index)) return false;
      this.selected = this.selected === index ? -1 : index;
    } else if (this.selected >= 0) {
      this.selected = -1;
    }
    return false;
  }

  /** Applies one jump/step. The AI plays its chain steps through this too. */
  applyMove(f: number, t: number, fromAi = false): boolean {
    const before = this.state;
    if (before.result) return false;
    if (this.online) {
      if (!this.humanTurn) return false;
      const move = this.legalNow().list.find((entry) => entry.f === f && entry.t === t);
      if (!move) return false;
      this.online.send({ type: "step", f, t });
      return true;
    }
    const list = fromAi ? movesFor(before).list : this.legalNow().list;
    const move = list.find((m) => m.f === f && m.t === t);
    if (!move) return false;

    const mover = before.turn;
    const human = this.isHumanColor(mover);
    if (before.chain < 0) this.pushSnapshot();

    const keepTurn = !fromAi && human && this.cheats.extra;
    this.state = applySingleStep(before, move, keepTurn);
    if (human && before.chain < 0) this.movesThisLevel += 1;
    this.selected = this.state.chain >= 0 ? this.state.chain : -1;
    this.hint = null;

    this.applyObjective();
    if (this.state.result && !this.settled) this.finishResult();
    this.events.onHud?.();
    return true;
  }

  /** The AI turn as a full jump chain, or null when it is not the AI's turn. */
  chooseAiTurn(): TurnMove | null {
    if (this.online || !this.needsAi) return null;
    return chooseBotMove(
      this.state.board,
      this.state.turn,
      this.aiConfig,
      this.random,
      () => performance.now(),
    );
  }

  /** Deterministic best move for the hint action. */
  showHint(): StepMove | null {
    if (this.online || this.state.result || !this.humanTurn) return null;
    const move = bestTurnMove(this.state.board, this.state.turn, 5);
    this.hint = move?.steps[0] ?? null;
    return this.hint;
  }

  clearHint(): void {
    this.hint = null;
  }

  undo(): boolean {
    if (this.online) return false;
    let snapshot = this.history.pop();
    if (!snapshot) return false;
    if (this.mode !== "local") {
      while (!this.isHumanColor(snapshot.turn) && this.history.length) {
        const previous = this.history.pop();
        if (!previous) break;
        snapshot = previous;
      }
    }
    if (!snapshot) return false;
    this.state = snapshot;
    this.selected = -1;
    this.hint = null;
    this.cheated = true;
    this.settled = false;
    this.lastResult = null;
    this.events.onHud?.();
    return true;
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleCheat(key: keyof CheckersCheats): boolean {
    if (this.online) return false;
    this.cheats[key] = !this.cheats[key];
    if (key === "remove") this.selected = -1;
    this.hint = null;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatRemove(index: number): boolean {
    if (this.online) return false;
    if (!this.cheatGuard()) return false;
    const piece = pieceAt(this.state.board, index);
    if (!piece || colorOf(piece) === this.state.turn) return false;
    this.pushSnapshot();
    const board = this.state.board.slice();
    board[index] = null;
    const capturedByRed = this.state.capturedByRed + (colorOf(piece) === "b" ? 1 : 0);
    const capturedByBlack = this.state.capturedByBlack + (colorOf(piece) === "r" ? 1 : 0);
    this.state = { ...this.state, board, capturedByRed, capturedByBlack };
    this.cheated = true;
    if (!board.some((cell) => cell !== null && colorOf(cell) === opponent(this.state.turn))) {
      this.state = { ...this.state, result: { winner: this.state.turn, reason: "captured" } };
      if (!this.settled) this.finishResult();
    }
    this.events.onHud?.();
    return true;
  }

  cheatCrown(): boolean {
    if (this.online) return false;
    if (!this.cheatGuard()) return false;
    this.pushSnapshot();
    const board = this.state.board.slice();
    for (let index = 0; index < board.length; index += 1) {
      const piece = board[index];
      if (piece && colorOf(piece) === this.state.turn && piece.toLowerCase() === piece) {
        board[index] = piece.toUpperCase() as typeof piece;
      }
    }
    this.state = { ...this.state, board };
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  cheatWin(): boolean {
    if (this.online) return false;
    if (!this.cheatGuard()) return false;
    this.pushSnapshot();
    const board = this.state.board.slice();
    const enemy = opponent(this.state.turn);
    let capturedByRed = this.state.capturedByRed;
    let capturedByBlack = this.state.capturedByBlack;
    for (let index = 0; index < board.length; index += 1) {
      const piece = board[index];
      if (!piece || colorOf(piece) !== enemy) continue;
      board[index] = null;
      if (enemy === "r") capturedByBlack += 1;
      else capturedByRed += 1;
    }
    this.state = {
      ...this.state,
      board,
      capturedByRed,
      capturedByBlack,
      result: { winner: this.state.turn, reason: "captured" },
    };
    this.cheated = true;
    if (!this.settled) this.finishResult();
    this.events.onHud?.();
    return true;
  }

  /* -------------------------------- internals ------------------------------ */

  private setup(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.state = initialState(parseBoard(this.level.board), this.level.turn);
    this.selected = -1;
    this.hint = null;
    this.history = [];
    this.movesThisLevel = 0;
    this.cheated = practice;
    this.practice = practice;
    this.settled = false;
    this.lastResult = null;
    this.cheats = { remove: false, free: false, extra: false };
    if (!practice) {
      this.progress.lastLevel = this.levelIndex;
      saveProgress(this.progress);
    }
  }

  private pushSnapshot(): void {
    this.history.push(this.state);
    if (this.history.length > 240) this.history.shift();
  }

  private cheatGuard(): boolean {
    return !this.state.result && this.humanTurn;
  }

  /** Campaign capture objectives can end the game early with a Red win. */
  private applyObjective(): void {
    if (this.state.result || this.mode !== "campaign") return;
    const objective = this.level.objective;
    if (objective.type === "capture" && this.state.capturedByRed >= objective.count) {
      this.state = { ...this.state, result: { winner: "r", reason: "objective" } };
    }
  }

  private objectiveMet(won: boolean): boolean {
    if (!won) return false;
    if (this.mode !== "campaign") return true;
    const objective = this.level.objective;
    if (objective.type === "capture") return this.state.capturedByRed >= objective.count;
    return true;
  }

  private finishResult(): void {
    const result = this.state.result;
    if (!result || this.settled) return;
    this.settled = true;

    const won = result.winner === "r";
    const draw = result.winner === null;
    const met = this.objectiveMet(won);

    let best = false;
    if (this.mode === "campaign" && met && !this.cheated) {
      const key = String(this.levelIndex);
      const previous = this.progress.best[key];
      if (!previous || this.movesThisLevel < previous.moves) {
        this.progress.best[key] = { moves: this.movesThisLevel };
        best = true;
      }
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
    }
    if (!this.practice) saveProgress(this.progress);

    let title: string;
    if (result.winner === null) title = "Draw";
    else if (this.mode === "local") title = `${colorName(result.winner)} wins`;
    else if (result.winner === "r") {
      title = this.mode === "campaign" ? (met ? "Level cleared" : "Win, but objective missed") : "You win";
    } else title = "Bot wins";

    const base =
      result.reason === "captured"
        ? "All pieces captured."
        : result.reason === "blocked"
          ? "No legal moves left."
          : result.reason === "objective"
            ? "Objective complete."
            : "80 moves without a capture.";
    const detail =
      this.mode === "campaign"
        ? `Level ${this.levelIndex} \u00b7 ${this.level.name}. ${base}${
            met && !this.practice ? ` Next: level ${this.levelIndex + 1}.` : ""
          }`
        : base;

    const info: CheckersResult = {
      level: this.levelIndex,
      name: this.level.name,
      winner: result.winner,
      reason: result.reason,
      won,
      draw,
      objectiveMet: met,
      moves: this.movesThisLevel,
      best,
      cheated: this.cheated,
      endless: Boolean(this.level.endless),
      mode: this.mode,
      title,
      detail,
    };
    this.lastResult = info;
    this.events.onResult?.(info);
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
      best[key] = { moves: Math.max(0, Math.floor(Number(value.moves) || 0)) };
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
