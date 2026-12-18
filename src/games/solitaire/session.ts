/*
 * Solitaire campaign session: two-board race state, bot turn scheduling,
 * cheats/undo history and saved progress. Rules and the winnable-deal
 * generator live in logic.ts. Progress uses the gamespace.v2 namespace.
 */
import {
  type Action,
  type Board,
  type Card,
  type FromZone,
  type HintMove,
  type MatchState,
  type MoveAction,
  type Seat,
  type TopSource,
  MAX_PASSES,
  applyAction,
  applyBoardAction,
  boardFromDeal,
  botChoose,
  cloneBoard,
  createMatch,
  findFoundation,
  foundationPick,
  foundTotal,
  hintMove,
  isRed,
  rankLabel,
  resolveTurn,
  runCards,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.solitaire";
const SCHEMA = 1;

interface Progress {
  schema: number;
  level: number;
  unlocked: number;
}

export interface SolitaireResult {
  level: number;
  won: boolean;
  winner: Seat | "draw";
  reason: string;
  myFound: number;
  botFound: number;
  cheated: boolean;
}

export interface SolitaireEvents {
  onHud?: () => void;
  onResult?: (result: SolitaireResult) => void;
}

export interface Selection {
  src: "col" | "waste";
  col: number;
  idx: number;
  cards: Card[];
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `E${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class SolitaireSession {
  levelIndex = 1;
  match: MatchState;
  selected: Selection | null = null;
  cursor = -1;
  opponentOpen = false;
  cheated = false;
  hint: HintMove | { type: "draw" } | null = null;

  private progress: Progress;
  private history: Array<{ boards: [Board, Board]; turn: Seat; last: [string, string] }> = [];
  private reported = false;
  private pausedAt: number | null = null;
  private botDue: number | null = null;
  private botLeft = 0;
  private readonly events: SolitaireEvents;
  private readonly now: () => number;

  constructor(events: SolitaireEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    const level = levelConfig(this.progress.level);
    this.levelIndex = this.progress.level;
    this.match = createMatch(this.levelIndex, level.seed);
  }

  /* ------------------------------- read state ------------------------------ */

  get board(): Board {
    return this.match.boards[0];
  }

  get botBoard(): Board {
    return this.match.boards[1];
  }

  get over(): boolean {
    return this.match.phase === "over";
  }

  get myTurn(): boolean {
    return this.match.phase === "playing" && this.match.turn === 0 && !this.board.stuck;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLabel(): string {
    return this.progress.unlocked > CAMPAIGN_LEVELS
      ? `${this.progress.unlocked}+`
      : `${this.progress.unlocked}/${CAMPAIGN_LEVELS}`;
  }

  get passesLeft(): number {
    return Math.min(this.board.passes + 1, MAX_PASSES);
  }

  get canDraw(): boolean {
    return this.myTurn && (this.board.stock.length > 0 || this.canRecycle);
  }

  get canRecycle(): boolean {
    return this.board.stock.length === 0 && this.board.waste.length > 0 && this.board.passes < MAX_PASSES - 1;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  /* ------------------------------- lifecycle ------------------------------- */

  load(index: number, practice = false): void {
    const level = Math.max(1, Math.floor(index));
    this.levelIndex = level;
    this.match = createMatch(level, levelConfig(level).seed);
    this.selected = null;
    this.cursor = -1;
    this.history = [];
    this.cheated = practice;
    this.hint = null;
    this.reported = false;
    this.botDue = null;
    this.botLeft = 0;
    if (practice) return;
    this.progress = { ...this.progress, level };
    saveProgress(this.progress);
  }

  /** Loads any level for practice; the run never saves progress or unlocks. */
  cheatGoTo(index: number): void {
    this.load(index, true);
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  pause(frozen: boolean): void {
    const time = this.now();
    if (frozen) {
      if (this.pausedAt !== null) return;
      this.pausedAt = time;
      if (this.botDue !== null) {
        this.botLeft = Math.max(0, this.botDue - time);
        this.botDue = null;
      }
      return;
    }
    if (this.pausedAt === null) return;
    this.pausedAt = null;
    if (this.botLeft > 0) {
      this.botDue = time + this.botLeft;
      this.botLeft = 0;
    }
  }

  /** Drives the bot clock; called from the scene's update loop. */
  tick(now = this.now()): void {
    if (this.match.phase !== "playing" || this.pausedAt !== null) return;
    if (this.match.turn !== 1) {
      this.botDue = null;
      return;
    }
    if (this.botDue === null) {
      this.botDue = now + 700;
      return;
    }
    if (now >= this.botDue) {
      this.botDue = null;
      this.botTurn();
    }
  }

  private botTurn(): void {
    if (this.match.phase !== "playing" || this.match.turn !== 1) return;
    const board = this.botBoard;
    const action = botChoose(board);
    if (!action) {
      board.stuck = true;
      this.match.last[1] = "Bot is stuck.";
      resolveTurn(this.match, 1);
    } else {
      if (action.type === "draw") this.match.last[1] = "Bot drew a card.";
      else if (action.type === "recycle") this.match.last[1] = "Bot recycled the waste.";
      else if (action.type === "move") {
        const cards =
          action.from.z === "waste"
            ? [board.waste[board.waste.length - 1] as Card]
            : (board.cols[action.from.c] ?? []).slice(action.from.i);
        this.match.last[1] = `Bot: ${describeMove(cards, action.to)}`;
      }
      applyAction(this.match, 1, action);
    }
    this.afterAction();
  }

  /* ------------------------------ player moves ----------------------------- */

  drawOrRecycle(): boolean {
    if (!this.myTurn) return false;
    const action: Action = this.board.stock.length > 0 ? { type: "draw" } : { type: "recycle" };
    if (action.type === "recycle" && !this.canRecycle) return false;
    this.pushHistory();
    if (!applyAction(this.match, 0, action)) {
      this.history.pop();
      return false;
    }
    this.match.last[0] =
      action.type === "draw"
        ? "You drew a card."
        : action.type === "recycle"
          ? "You recycled the waste."
          : "You moved a card.";
    this.selected = null;
    this.hint = null;
    this.afterAction();
    return true;
  }

  selectColumn(c: number, i: number): boolean {
    if (!this.myTurn) return false;
    const cards = runCards(this.board, c, i);
    if (!cards) return false;
    this.selected = { src: "col", col: c, idx: i, cards };
    this.hint = null;
    this.events.onHud?.();
    return true;
  }

  selectWaste(): boolean {
    if (!this.myTurn) return false;
    const card = this.board.waste[this.board.waste.length - 1];
    if (!card) return false;
    if (this.selected?.src === "waste") this.selected = null;
    else this.selected = { src: "waste", col: -1, idx: -1, cards: [card] };
    this.hint = null;
    this.events.onHud?.();
    return true;
  }

  dropToColumn(c: number): boolean {
    if (!this.selected || !this.myTurn) return false;
    const from: FromZone =
      this.selected.src === "waste" ? { z: "waste" } : { z: "col", c: this.selected.col, i: this.selected.idx };
    return this.commit({ type: "move", from, to: { z: "col", c } });
  }

  dropToFoundation(f: number): boolean {
    if (!this.selected || this.selected.cards.length !== 1 || !this.myTurn) return false;
    const from: FromZone =
      this.selected.src === "waste" ? { z: "waste" } : { z: "col", c: this.selected.col, i: this.selected.idx };
    return this.commit({ type: "move", from, to: { z: "found", f } });
  }

  sendTopToFoundation(from: TopSource): boolean {
    if (!this.myTurn) return false;
    let card: Card | undefined;
    let source: FromZone;
    if (from.z === "waste") {
      card = this.board.waste[this.board.waste.length - 1];
      source = { z: "waste" };
    } else {
      const col = this.board.cols[from.c] ?? [];
      card = col[col.length - 1];
      if (!card?.up) return false;
      source = { z: "col", c: from.c, i: col.length - 1 };
    }
    if (!card) return false;
    const f = this.board.wild ? 0 : findFoundation(this.board, card);
    if (f < 0) return false;
    return this.commit({ type: "move", from: source, to: { z: "found", f } });
  }

  autoFoundation(): boolean {
    if (!this.myTurn) return false;
    const action = foundationPick(this.board);
    if (!action) return false;
    return this.commit(action);
  }

  private commit(action: MoveAction): boolean {
    this.pushHistory();
    if (!applyAction(this.match, 0, action)) {
      this.history.pop();
      return false;
    }
    this.match.last[0] = `You: ${describeMove(this.selected?.cards ?? [], action.to)}`;
    this.selected = null;
    this.hint = null;
    this.afterAction();
    return true;
  }

  /* --------------------------------- cheats -------------------------------- */

  revealAll(): void {
    this.cheated = true;
    for (const col of this.board.cols) for (const card of col) card.up = true;
    this.match.last[0] = "Cheat: revealed all cards.";
    this.afterAction(false);
  }

  resetPasses(): void {
    this.cheated = true;
    this.board.passes = 0;
    this.match.last[0] = "Cheat: passes reset.";
    this.afterAction(false);
  }

  armWild(): void {
    this.cheated = true;
    this.board.wild = true;
    this.match.last[0] = "Cheat: wild move armed.";
    this.afterAction(false);
  }

  collectFoundations(): void {
    if (!this.myTurn) return;
    this.cheated = true;
    this.pushHistory();
    let moved = 0;
    let action: MoveAction | null;
    while ((action = foundationPick(this.board))) {
      if (!applyBoardAction(this.board, action)) break;
      moved += 1;
      if (foundTotal(this.board) === 52) break;
    }
    this.match.last[0] = `Cheat: auto-collected ${moved} card(s).`;
    resolveTurn(this.match, 0);
    this.selected = null;
    this.afterAction();
  }

  undo(): boolean {
    const snapshot = this.history.pop();
    if (!snapshot) return false;
    this.cheated = true;
    this.match = {
      ...this.match,
      boards: snapshot.boards,
      turn: snapshot.turn,
      last: snapshot.last,
      phase: "playing",
      winner: null,
      reason: "",
    };
    this.selected = null;
    this.hint = null;
    this.reported = false;
    this.botDue = null;
    this.afterAction(false);
    return true;
  }

  hintMove(): HintMove | { type: "draw" } | null {
    if (!this.myTurn) return null;
    const hint = hintMove(this.board);
    this.hint = hint;
    this.events.onHud?.();
    return hint;
  }

  toggleOpponent(): void {
    this.opponentOpen = !this.opponentOpen;
    this.events.onHud?.();
  }

  moveCursor(delta: number): void {
    this.cursor = Math.max(0, Math.min(6, (this.cursor < 0 ? 3 : this.cursor) + delta));
    this.events.onHud?.();
  }

  columnKey(c: number): boolean {
    if (this.selected) return this.dropToColumn(c);
    const col = this.board.cols[c] ?? [];
    if (col.length === 0 || !col[col.length - 1]?.up) return false;
    return this.selectColumn(c, col.length - 1);
  }

  /* -------------------------------- helpers -------------------------------- */

  private pushHistory(): void {
    this.history.push({
      boards: [cloneBoard(this.match.boards[0]), cloneBoard(this.match.boards[1])],
      turn: this.match.turn,
      last: [this.match.last[0], this.match.last[1]],
    });
    if (this.history.length > 80) this.history.shift();
  }

  private afterAction(allowBot = true): void {
    this.events.onHud?.();
    if (this.match.phase === "over") {
      this.finish();
      return;
    }
    if (allowBot && this.match.turn === 1) this.botDue = this.now() + 700;
  }

  private finish(): void {
    if (this.reported) return;
    this.reported = true;
    const won = this.match.winner === 0;
    if (won && !this.cheated) {
      const next = Math.max(1, this.levelIndex + 1);
      this.progress = {
        ...this.progress,
        level: next,
        unlocked: Math.max(this.progress.unlocked, next),
      };
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      winner: this.match.winner ?? "draw",
      reason: this.match.reason,
      myFound: foundTotal(this.board),
      botFound: foundTotal(this.botBoard),
      cheated: this.cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, level: 1, unlocked: 1 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: Math.max(1, Math.floor(Number(raw.level) || 1)),
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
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

/* Kept for the scene: human-readable card labels in the last-move line. */
export function describeMove(cards: readonly Card[], to: MoveAction["to"]): string {
  const card = cards[0];
  if (!card) return "";
  const suit = isRed(card.s) ? (card.s === 1 ? "\u2665" : "\u2666") : card.s === 0 ? "\u2660" : "\u2663";
  const dest = to.z === "found" ? "the foundation" : `column ${to.c + 1}`;
  return `${rankLabel(card.r)}${suit}${cards.length > 1 ? ` +${cards.length - 1}` : ""} to ${dest}`;
}

/* Re-exported so tests can build boards without importing logic directly. */
export { boardFromDeal };
