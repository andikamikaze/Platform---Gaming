/*
 * Chess campaign session: board state, turn flow, game modes, objectives,
 * cheats, undo and saved progress. Rules and AI live in logic.ts; this file is
 * the playable session around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; legacy chess_campaign_v2 keys are
 * intentionally ignored.
 */
import type { RoomContext } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  CAT_BOTS,
  type CatBot,
  type ChessState,
  type Color,
  type Move,
  type MoveClass,
  MATE_SCORE,
  WHITE,
  analyzeScores,
  applyMove,
  catPick,
  classifyMove,
  cloneState,
  colorName,
  initialState,
  inCheck,
  legalMoves,
  materialEval,
  notate,
  opponent,
  pieceColor,
  pieceType,
  pieceValue,
  positionKey,
  recomputeGameOver,
  sanDisambiguation,
} from "./logic";
import { CAMPAIGN_LEVELS, type ChessLevel, objectiveText, stateFromLevel, levelConfig } from "./levels";
import {
  type OnlineChessAction,
  type OnlineChessState,
  applyOnlineChess,
  createOnlineChessState,
  seatColor,
} from "./online";

const STORAGE_KEY = "gamespace.v2.chess";
const SCHEMA = 1;
/** Root-move analysis depth used to badge every played move. */
const ANALYZE_DEPTH = 2;
/** Root-move analysis depth used by the hint cheat. */
const HINT_DEPTH = 3;

export type ChessMode = "campaign" | "bot" | "local";

export type CheatKind = "remove" | "promote";

export interface ChessCheats {
  freeze: boolean;
}

interface LevelBest {
  /** Fewest human moves used to clear the level. */
  moves: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  best: Record<string, LevelBest>;
}

export interface ChessResult {
  level: number;
  name: string;
  winner: Color | null;
  reason: string;
  won: boolean;
  draw: boolean;
  objectiveMet: boolean;
  moves: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
  mode: ChessMode;
  title: string;
  detail: string;
}

export interface ChessEvents {
  onHud?: () => void;
  onResult?: (result: ChessResult) => void;
}

export const CLASS_LABELS: Record<MoveClass, { symbol: string; label: string }> = {
  brilliant: { symbol: "!!", label: "Brilliant" },
  great: { symbol: "!", label: "Great" },
  best: { symbol: "\u2605", label: "Best" },
  excellent: { symbol: "\u2713", label: "Excellent" },
  good: { symbol: "\u2713", label: "Good" },
  book: { symbol: "\u25a3", label: "Book" },
  inaccuracy: { symbol: "?!", label: "Inaccuracy" },
  mistake: { symbol: "?", label: "Mistake" },
  miss: { symbol: "\u2715", label: "Miss" },
  blunder: { symbol: "??", label: "Blunder" },
};

export class ChessSession {
  levelIndex = 1;
  level: ChessLevel = levelConfig(1);
  state: ChessState = stateFromLevel(this.level);
  mode: ChessMode = "campaign";
  /** Cat-bot index used outside the campaign. */
  eloIndex = 2;
  selected = -1;
  hint: Move | null = null;
  cheats: ChessCheats = { freeze: false };
  pendingCheat: CheatKind | null = null;
  movesThisLevel = 0;
  lastResult: ChessResult | null = null;
  online: OnlineTurnRoom<OnlineChessState, OnlineChessAction> | null = null;

  private onlineResultRound = 0;
  private progress: Progress;
  private history: ChessState[] = [];
  private cheated = false;
  private practice = false;
  private settled = false;
  private readonly events: ChessEvents;
  private readonly random: () => number;

  constructor(events: ChessEvents = {}, random: () => number = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // No events from the constructor: the scene is not assigned yet.
    this.setup(this.progress.lastLevel);
  }

  /* ------------------------------- read state ------------------------------ */

  get over(): boolean {
    return this.state.over !== null || this.settled;
  }

  get humanColor(): Color | null {
    if (this.online) return seatColor(this.online.seat);
    if (this.mode === "local") return null;
    if (this.mode === "campaign") return this.level.player;
    return WHITE;
  }

  get humanTurn(): boolean {
    if (this.over) return false;
    if (this.online) return this.state.turn === this.humanColor;
    if (this.mode === "local") return true;
    return this.state.turn === this.humanColor;
  }

  get needsAi(): boolean {
    if (this.online) return false;
    return !this.over && this.mode !== "local" && this.state.turn !== this.humanColor;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  enableOnline(room: RoomContext<OnlineChessState, OnlineChessAction>): void {
    this.online = new OnlineTurnRoom(room, {
      createState: createOnlineChessState,
      apply: applyOnlineChess,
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

  private applyOnlineView(state: OnlineChessState): void {
    this.state = cloneState(state.game);
    this.selected = -1;
    this.hint = null;
    this.events.onHud?.();

    if (state.over && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      const win = state.game.over?.win ?? null;
      const won = win !== null && win === this.humanColor;
      this.events.onResult?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        winner: win,
        reason: state.game.over?.kind ?? "draw",
        won,
        draw: win === null,
        objectiveMet: won,
        moves: this.movesThisLevel,
        best: false,
        cheated: false,
        endless: false,
        mode: "local",
        title: win === null ? "Draw" : won ? "You win!" : "You lose",
        detail: `Kamu ${this.humanColor === "w" ? "White" : "Black"}.`,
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
    if (this.mode !== "campaign") return "\u2014";
    const best = this.bestMoves;
    return best === null ? "\u2014" : String(best);
  }

  get aiConfig(): CatBot {
    if (this.mode === "campaign") {
      return CAT_BOTS[Math.max(0, Math.min(CAT_BOTS.length - 1, this.level.ai))] ?? CAT_BOTS[0]!;
    }
    return CAT_BOTS[Math.max(0, Math.min(CAT_BOTS.length - 1, this.eloIndex))] ?? CAT_BOTS[2]!;
  }

  get aiLabel(): string {
    return this.aiConfig.name;
  }

  get modeLabel(): string {
    if (this.online) return "Online";
    if (this.mode === "campaign") return "Campaign";
    if (this.mode === "bot") return `vs Bot ${this.aiConfig.elo}`;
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

  get turnLabel(): string {
    return colorName(this.state.turn).toUpperCase();
  }

  isHumanColor(color: Color): boolean {
    if (this.online) return color === this.humanColor;
    return this.mode === "local" || color === this.humanColor;
  }

  legalNow(): Move[] {
    return legalMoves(this.state.b, this.state.cast, this.state.ep, this.state.turn);
  }

  statusText(): string {
    if (this.online) {
      if (this.state.over) {
        if (this.state.over.win === null) return drawReason(this.state.over.kind);
        return this.state.over.win === this.humanColor ? "You win" : "You lose";
      }
      if (this.humanTurn) {
        return inCheck(this.state.b, this.state.turn) ? "Your king is in check" : "Your turn";
      }
      return `${colorName(this.state.turn)} thinking\u2026`;
    }
    if (this.lastResult) return this.lastResult.title;
    if (this.settled) return "Level cleared";
    if (this.state.over) {
      if (this.state.over.kind === "mate") {
        return `${colorName(this.state.over.win ?? opponent(this.state.turn))} wins by checkmate`;
      }
      return drawReason(this.state.over.kind);
    }
    if (this.pendingCheat) {
      return this.pendingCheat === "remove" ? "Cheat: pick an enemy piece" : "Cheat: pick your pawn";
    }
    if (this.needsAi) return `${this.aiLabel} thinking\u2026`;
    if (inCheck(this.state.b, this.state.turn)) return `${colorName(this.state.turn)} in check`;
    return `${colorName(this.state.turn)} to move`;
  }

  evalLabel(): string {
    const value = this.state.eval;
    if (Math.abs(value) > MATE_SCORE - 500) return value > 0 ? "+M" : "-M";
    return `${value >= 0 ? "+" : ""}${(value / 100).toFixed(1)}`;
  }

  capturedLabel(): string {
    const white = Math.round(this.state.capW.reduce((sum, piece) => sum + pieceValue(piece), 0) / 100);
    const black = Math.round(this.state.capB.reduce((sum, piece) => sum + pieceValue(piece), 0) / 100);
    return `W ${white} \u00b7 B ${black}`;
  }

  lastMoveLabel(): string {
    const move = this.state.moves[this.state.moves.length - 1];
    if (!move) return "\u2014";
    const badge = CLASS_LABELS[move.cls];
    return `${move.san} ${badge.symbol}`;
  }

  materialLabel(): string {
    const diff = Math.round(materialEval(this.state.b) / 100);
    return diff === 0 ? "even" : `${diff > 0 ? "+" : ""}${diff}`;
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

  startMode(mode: ChessMode): void {
    if (this.online) return;
    this.mode = mode;
    this.history = [];
    this.movesThisLevel = 0;
    this.cheated = false;
    this.practice = false;
    this.settled = false;
    this.lastResult = null;
    this.cheats = { freeze: false };
    this.pendingCheat = null;
    this.selected = -1;
    this.hint = null;
    if (mode === "campaign") {
      this.setup(Math.max(1, this.progress.unlocked));
    } else {
      this.state = initialState();
      this.state.keys = [positionKey(this.state)];
    }
    this.events.onHud?.();
  }

  cycleMode(): ChessMode {
    if (this.online) return this.mode;
    const next: ChessMode =
      this.mode === "campaign" ? "bot" : this.mode === "bot" ? "local" : "campaign";
    this.startMode(next);
    return next;
  }

  cycleElo(): number {
    if (this.online) return this.aiConfig.elo;
    this.eloIndex = (this.eloIndex + 1) % CAT_BOTS.length;
    this.events.onHud?.();
    return this.aiConfig.elo;
  }

  /* -------------------------------- gameplay ------------------------------- */

  /** Board tap: selects a piece, completes a move or targets a cheat. */
  selectSquare(index: number): boolean {
    if (this.over) return false;
    if (this.pendingCheat) {
      if (!this.cheatTarget(index)) {
        this.pendingCheat = null;
        this.events.onHud?.();
      }
      return false;
    }
    if (!this.humanTurn) return false;

    if (this.selected >= 0) {
      const move = this.legalNow().find((entry) => entry.f === this.selected && entry.t === index);
      if (move) return this.applyMove(move.f, move.t);
    }

    const piece = this.state.b[index];
    if (piece && pieceColor(piece) === this.state.turn) {
      this.selected = this.selected === index ? -1 : index;
    } else {
      this.selected = -1;
    }
    return false;
  }

  /** Applies a legal move. AI moves bypass the human-turn guard. */
  applyMove(f: number, t: number, fromAi = false): boolean {
    if (this.over) return false;
    if (!fromAi && !this.humanTurn) return false;
    const move = this.legalNow().find((entry) => entry.f === f && entry.t === t);
    if (!move) return false;
    if (this.online) {
      this.online.send({ type: "move", f, t });
      this.selected = -1;
      return true;
    }
    return this.commitMove(move, fromAi);
  }

  /** The AI turn as a single move, or null when it is not the AI's turn. */
  chooseAiMove(): Move | null {
    if (this.online || !this.needsAi) return null;
    return catPick(this.state, this.aiConfig, this.random);
  }

  /** Deterministic best move for the hint action. */
  showHint(): Move | null {
    if (this.online || this.over || !this.humanTurn) return null;
    const scores = analyzeScores(this.state, HINT_DEPTH, this.legalNow(), true);
    this.hint = scores[0]?.m ?? null;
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
    this.state = snapshot;
    this.selected = -1;
    this.hint = null;
    this.pendingCheat = null;
    this.cheated = true;
    this.settled = false;
    this.lastResult = null;
    this.events.onHud?.();
    return true;
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleFreeze(): boolean {
    if (this.online) return false;
    this.cheats.freeze = !this.cheats.freeze;
    this.events.onHud?.();
    return this.cheats.freeze;
  }

  armCheat(kind: CheatKind): void {
    if (this.online) return;
    if (this.over) return;
    this.pendingCheat = kind;
    this.selected = -1;
    this.events.onHud?.();
  }

  cheatTarget(index: number): boolean {
    if (this.online) return false;
    const kind = this.pendingCheat;
    if (!kind || this.over) return false;
    const piece = this.state.b[index];
    if (!piece) return false;
    if (kind === "remove") {
      if (pieceColor(piece) === this.state.turn || pieceType(piece) === "k") return false;
      this.pushSnapshot();
      const board = this.state.b.slice();
      board[index] = null;
      this.state = { ...cloneState(this.state), b: board };
    } else {
      if (pieceColor(piece) !== this.state.turn || pieceType(piece) !== "p") return false;
      this.pushSnapshot();
      const board = this.state.b.slice();
      board[index] = `${pieceColor(piece)}q`;
      this.state = { ...cloneState(this.state), b: board };
    }
    this.cheated = true;
    this.pendingCheat = null;
    this.state.keys.push(positionKey(this.state));
    recomputeGameOver(this.state);
    this.settle();
    this.events.onHud?.();
    return true;
  }

  cheatSkip(): boolean {
    if (this.online) return false;
    if (this.over) return false;
    this.pushSnapshot();
    this.state.turn = opponent(this.state.turn);
    this.state.ep = -1;
    this.state.keys.push(positionKey(this.state));
    recomputeGameOver(this.state);
    this.cheated = true;
    this.settle();
    this.events.onHud?.();
    return true;
  }

  /* -------------------------------- internals ------------------------------ */

  private setup(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.state = stateFromLevel(this.level);
    this.state.keys = [positionKey(this.state)];
    this.selected = -1;
    this.hint = null;
    this.history = [];
    this.movesThisLevel = 0;
    this.cheated = practice;
    this.practice = practice;
    this.settled = false;
    this.lastResult = null;
    this.cheats = { freeze: false };
    this.pendingCheat = null;
    if (!practice) {
      this.progress.lastLevel = this.levelIndex;
      saveProgress(this.progress);
    }
  }

  private pushSnapshot(): void {
    this.history.push(cloneState(this.state));
    if (this.history.length > 240) this.history.shift();
  }

  private commitMove(move: Move, fromAi: boolean): boolean {
    const mover = this.state.turn;
    const piece = this.state.b[move.f];
    if (!piece) return false;
    const legal = this.legalNow();
    const scores = analyzeScores(this.state, ANALYZE_DEPTH, legal, true);
    const analysis = classifyMove(this.state, move, legal, scores);
    const disambiguation = sanDisambiguation(move, piece, legal, this.state.b);

    this.pushSnapshot();
    const captured = applyMove(this.state, move);
    if (captured) (mover === WHITE ? this.state.capW : this.state.capB).push(captured);
    this.state.last = { f: move.f, t: move.t };
    this.state.half = captured || pieceType(piece) === "p" ? 0 : this.state.half + 1;
    this.state.turn = opponent(mover);

    const replies = this.legalNow();
    const check = inCheck(this.state.b, this.state.turn);
    const mate = replies.length === 0 && check;
    this.state.moves.push({
      f: move.f,
      t: move.t,
      san: notate(move, piece, Boolean(captured), check, mate, disambiguation),
      cls: analysis.cls,
    });
    this.state.eval = analysis.ev;
    this.state.keys.push(positionKey(this.state));
    recomputeGameOver(this.state);

    if (!fromAi && this.isHumanColor(mover)) this.movesThisLevel += 1;
    this.selected = -1;
    this.hint = null;
    this.pendingCheat = null;
    this.settle();
    this.events.onHud?.();
    return true;
  }

  private advantageForPlayer(): number {
    const material = materialEval(this.state.b);
    return this.level.player === WHITE ? material : -material;
  }

  /** Turns a finished position (or a reached advantage target) into a result. */
  private settle(): void {
    if (this.settled) return;
    const over = this.state.over;
    if (!over && this.mode === "campaign" && this.level.objective.type === "advantage") {
      const target = this.level.objective.evalCp ?? 300;
      if (this.advantageForPlayer() >= target) {
        this.finish(this.level.player, "objective");
        return;
      }
    }
    if (!over) return;
    this.finish(over.win, over.kind);
  }

  private finish(winner: Color | null, reason: string): void {
    if (this.settled) return;
    this.settled = true;

    const player = this.humanColor;
    const won = player === null ? winner === WHITE : winner === player;
    const draw = winner === null;
    const objectiveMet =
      this.mode !== "campaign"
        ? true
        : this.level.objective.type === "advantage"
          ? reason === "objective" || won
          : won;

    let best = false;
    if (this.mode === "campaign" && objectiveMet && !this.cheated) {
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
    if (this.mode === "local") {
      title = draw ? "Draw" : `${colorName(winner ?? WHITE)} wins`;
    } else if (draw) {
      title = "Draw";
    } else if (this.mode === "campaign") {
      title = objectiveMet ? "Level cleared" : "Level failed";
    } else {
      title = won ? "You win" : `${this.aiLabel} wins`;
    }

    const base =
      reason === "objective"
        ? "Advantage target reached."
        : reason === "mate"
          ? "Checkmate."
          : reason === "stale"
            ? "Stalemate."
            : reason === "material"
              ? "Insufficient material."
              : reason === "fifty"
                ? "50-move rule."
                : reason === "repeat"
                  ? "Threefold repetition."
                  : "Game over.";

    const detail =
      this.mode === "campaign"
        ? `Level ${this.levelIndex} \u00b7 ${this.level.name}. ${base}${
            objectiveMet && !this.practice ? ` Next: level ${this.levelIndex + 1}.` : ""
          }`
        : base;

    const result: ChessResult = {
      level: this.levelIndex,
      name: this.level.name,
      winner,
      reason,
      won,
      draw,
      objectiveMet,
      moves: this.movesThisLevel,
      best,
      cheated: this.cheated,
      endless: Boolean(this.level.endless),
      mode: this.mode,
      title,
      detail,
    };
    this.lastResult = result;
    this.events.onResult?.(result);
  }
}

function drawReason(kind: string): string {
  if (kind === "stale") return "Stalemate";
  if (kind === "material") return "Insufficient material";
  if (kind === "fifty") return "50-move rule";
  if (kind === "repeat") return "Threefold repetition";
  return "Draw";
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
