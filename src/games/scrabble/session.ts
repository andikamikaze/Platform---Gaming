/*
 * Scrabble session (Solo practice + VS Bot): board, bag, racks, tile drafts,
 * exchanges, passes and end-of-game adjustments. Rules and move generation
 * live in logic.ts; this file is the playable state around them. No Phaser,
 * no DOM.
 */
import {
  BOARD_SIZE,
  LETTER_VALUES,
  adjustScores,
  buildBag,
  drawTiles,
  emptyBoard,
  generateMoves,
  mulberry32,
  rackValue,
  refillRack,
  shuffle,
  validatePlacement,
  type Board,
  type GeneratedMove,
  type Placement,
  type RandomFn,
  type Tile,
  type ValidationResult,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.scrabble";
const SCHEMA = 1;
export const SCORELESS_LIMIT = 6;

export type SetupKind = "solo" | "vsBot";
export type SeatKind = "human" | "bot";

export interface ScrabbleSeat {
  name: string;
  kind: SeatKind;
  rack: Tile[];
  score: number;
  words: { word: string; score: number }[];
}

export interface DraftTile {
  tileId: number;
  row: number;
  col: number;
  letter: string;
}

export interface ScrabbleResult {
  totals: number[];
  winner: number;
  wentOut: number | null;
  solo: boolean;
}

export interface ScrabbleEvents {
  onHud?: () => void;
  onResult?: (result: ScrabbleResult) => void;
}

export function tileLetterRank(tile: Tile): number {
  if (tile.letter === null) return -1; // a blank beats every letter
  return tile.letter.charCodeAt(0) - 97;
}

export class ScrabbleSession {
  board: Board = emptyBoard();
  bag: Tile[] = [];
  seats: ScrabbleSeat[] = [];
  turn = 0;
  mode: SetupKind = "vsBot";
  draft: DraftTile[] = [];
  scorelessStreak = 0;
  movesPlayed = 0;
  winner: number | null = null;
  result: ScrabbleResult | null = null;
  message = "";
  lastError = "";
  cheated = false;
  bestSoloScore: number | null = null;

  private readonly events: ScrabbleEvents;
  private readonly rng: RandomFn;
  private ready = false;
  private settled = false;

  constructor(events: ScrabbleEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.rng = random;
    this.bestSoloScore = loadBest();
    this.setup("vsBot");
    this.ready = true;
  }

  get over(): boolean {
    return this.winner !== null;
  }

  get isFirstMove(): boolean {
    return this.movesPlayed === 0;
  }

  get current(): ScrabbleSeat | null {
    return this.seats[this.turn] ?? null;
  }

  private emit(): void {
    if (this.ready) this.events.onHud?.();
  }

  setup(mode: SetupKind, seed?: number): void {
    this.mode = mode;
    const rng = seed !== undefined ? mulberry32(seed) : this.rng;
    this.board = emptyBoard();
    this.bag = buildBag(rng);
    const seatCount = mode === "solo" ? 1 : 2;
    this.seats = Array.from({ length: seatCount }, (_, i) => ({
      name: i === 0 ? "You" : "Bot",
      kind: i === 0 ? "human" : "bot",
      rack: drawTiles(this.bag, 7),
      score: 0,
      words: [],
    }));
    this.turn = 0;
    if (mode === "vsBot") {
      this.turn = this.determineFirstPlayer(rng);
    }
    this.draft = [];
    this.scorelessStreak = 0;
    this.movesPlayed = 0;
    this.winner = null;
    this.result = null;
    this.settled = false;
    this.lastError = "";
    const first = this.seats[this.turn];
    this.message =
      mode === "solo"
        ? "Solo practice: build words on the board and chase your best score!"
        : `${first?.name ?? "You"} goes first. ${this.isFirstMove ? "Cover the centre star!" : ""}`.trim();
    this.emit();
  }

  private determineFirstPlayer(rng: RandomFn): number {
    const draws = this.seats.map((seat) => {
      const tile = this.bag.pop() as Tile;
      void seat;
      return tile;
    });
    const returned = draws.filter(Boolean) as Tile[];
    this.bag.push(...returned);
    this.bag = shuffle(this.bag, rng);
    const ranks = draws.map((tile) => (tile ? tileLetterRank(tile) : 99));
    return (ranks[1] as number) < (ranks[0] as number) ? 1 : 0;
  }

  restart(seed?: number): void {
    this.setup(this.mode, seed);
  }

  /** Pause menu: wipes the saved best score and starts a fresh match. */
  newGame(): void {
    this.bestSoloScore = null;
    try {
      globalThis.localStorage?.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
    this.cheated = false;
    this.setup(this.mode);
  }

  /* ---------------------------------- draft -------------------------------- */

  tileById(seatIndex: number, tileId: number): Tile | null {
    return this.seats[seatIndex]?.rack.find((t) => t.id === tileId) ?? null;
  }

  draftPlace(tileId: number, row: number, col: number, letter: string): boolean {
    if (this.over || !this.current || this.current.kind !== "human") return false;
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
      this.lastError = "Off the board.";
      return false;
    }
    if (this.board[row]?.[col]) {
      this.lastError = "That square is taken.";
      return false;
    }
    if (this.draft.some((d) => d.row === row && d.col === col)) {
      this.lastError = "A tile is already drafted there.";
      return false;
    }
    if (this.draft.some((d) => d.tileId === tileId)) {
      this.lastError = "That tile is already placed - tap it on the board to take it back.";
      return false;
    }
    const tile = this.tileById(this.turn, tileId);
    if (!tile) {
      this.lastError = "Tile not on your rack.";
      return false;
    }
    const chosen = tile.letter ?? letter.toLowerCase();
    if (!/^[a-z]$/.test(chosen)) {
      this.lastError = "Choose a letter for the blank tile.";
      return false;
    }
    this.draft.push({ tileId, row, col, letter: chosen });
    this.lastError = "";
    this.emit();
    return true;
  }

  draftRecallAt(row: number, col: number): boolean {
    const index = this.draft.findIndex((d) => d.row === row && d.col === col);
    if (index < 0) return false;
    this.draft.splice(index, 1);
    this.emit();
    return true;
  }

  draftClear(): void {
    this.draft = [];
    this.emit();
  }

  draftPlacements(): Placement[] {
    return this.draft.map((d) => {
      const tile = this.tileById(this.turn, d.tileId);
      return { row: d.row, col: d.col, letter: d.letter, blank: tile?.letter === null };
    });
  }

  previewDraft(): ValidationResult {
    return validatePlacement(this.board, this.draftPlacements(), this.isFirstMove);
  }

  shuffleRack(): void {
    const seat = this.current;
    if (!seat || seat.kind !== "human" || this.over) return;
    seat.rack = shuffle(seat.rack, this.rng);
    this.emit();
  }

  /* ---------------------------------- turns -------------------------------- */

  playDraft(): ValidationResult | null {
    const seat = this.current;
    if (!seat || seat.kind !== "human" || this.over || this.draft.length === 0) return null;
    const validation = this.previewDraft();
    if (!validation.ok) {
      this.lastError = validation.reason;
      this.emit();
      return validation;
    }
    const playedNames = validation.words.map((w) => `${w.word.toUpperCase()} ${w.score}`).join(" + ");
    this.applyPlacement(this.turn, this.draftPlacements(), validation.score);
    for (const word of validation.words) seat.words.push({ word: word.word, score: word.score });
    this.message = `${seat.name} played ${playedNames} for ${validation.score} pts.`;
    this.draft = [];
    this.lastError = "";
    this.finishTurn(seat);
    return validation;
  }

  private applyPlacement(seatIndex: number, placements: readonly Placement[], score: number): void {
    const seat = this.seats[seatIndex] as ScrabbleSeat;
    const usedIds = new Set<number>();
    for (const placement of placements) {
      const rackIndex = seat.rack.findIndex(
        (t) =>
          !usedIds.has(t.id) &&
          (placement.blank ? t.letter === null : t.letter === placement.letter),
      );
      if (rackIndex < 0) continue;
      const tile = seat.rack[rackIndex] as Tile;
      usedIds.add(tile.id);
    }
    seat.rack = seat.rack.filter((t) => !usedIds.has(t.id));
    for (const placement of placements) {
      const rowCells = this.board[placement.row] as (import("./logic").BoardCell | null)[];
      rowCells[placement.col] = {
        letter: placement.letter,
        value: placement.blank ? 0 : (LETTER_VALUES[placement.letter] ?? 0),
        blank: placement.blank,
      };
    }
    seat.score += score;
    this.movesPlayed += 1;
    this.scorelessStreak = 0;
    refillRack(seat.rack, this.bag);
  }

  exchange(tileIds: readonly number[]): boolean {
    const seat = this.current;
    if (!seat || this.over || this.bag.length < 7 || tileIds.length === 0) return false;
    if (seat.kind === "human" && this.draft.length > 0) return false;
    const rack = seat.rack;
    const picked = rack.filter((t) => tileIds.includes(t.id));
    if (picked.length !== tileIds.length) return false;
    seat.rack = rack.filter((t) => !tileIds.includes(t.id));
    this.bag.push(...picked);
    this.bag = shuffle(this.bag, this.rng);
    refillRack(seat.rack, this.bag);
    this.message = `${seat.name} exchanged ${picked.length} tile${picked.length === 1 ? "" : "s"}.`;
    this.scorelessStreak += 1;
    this.finishTurn(seat, true);
    return true;
  }

  pass(): boolean {
    const seat = this.current;
    if (!seat || this.over) return false;
    if (seat.kind === "human") this.draft = [];
    this.scorelessStreak += 1;
    this.message = `${seat.name} passes.`;
    this.finishTurn(seat, true);
    return true;
  }

  private finishTurn(seat: ScrabbleSeat, scoreless = false): void {
    void scoreless;
    const seatIndex = this.turn;
    if (this.bag.length === 0 && seat.rack.length === 0) {
      this.settle(seatIndex);
      return;
    }
    if (this.scorelessStreak >= SCORELESS_LIMIT) {
      this.settle(null);
      return;
    }
    if (this.mode === "vsBot") {
      this.turn = seatIndex === 0 ? 1 : 0;
    }
    this.emit();
  }

  /* ---------------------------------- bot ---------------------------------- */

  hint(): GeneratedMove | null {
    const seat = this.current;
    if (!seat || seat.kind !== "human" || this.over) return null;
    const moves = generateMoves(this.board, seat.rack, this.isFirstMove, 1);
    return moves[0] ?? null;
  }

  botAct(): boolean {
    if (this.mode !== "vsBot" || this.over) return false;
    const seat = this.current;
    if (!seat || seat.kind !== "bot") return false;
    const moves = generateMoves(this.board, seat.rack, this.isFirstMove, 5);
    if (moves.length > 0) {
      const move = moves[Math.floor(this.rng() * Math.min(3, moves.length))] as GeneratedMove;
      const played = move.words.map((w) => `${w.word.toUpperCase()} ${w.score}`).join(" + ");
      this.applyPlacement(this.turn, move.placements, move.score);
      for (const word of move.words) seat.words.push({ word: word.word, score: word.score });
      this.message = `Bot played ${played} for ${move.score} pts.`;
      this.finishTurn(seat);
      return true;
    }
    if (this.bag.length >= 7 && seat.rack.length > 0) {
      return this.exchange(seat.rack.map((t) => t.id).slice(0, 3));
    }
    return this.pass();
  }

  /* --------------------------------- ending -------------------------------- */

  private settle(wentOut: number | null): void {
    if (this.settled) return;
    this.settled = true;
    const scores = this.seats.map((s) => s.score);
    const racks = this.seats.map((s) => s.rack);
    const adjusted =
      this.mode === "solo" || wentOut === null
        ? this.mode === "solo"
          ? scores.map((score, i) => ({ total: score, leftoverValue: rackValue(racks[i] ?? []) }))
          : adjustScores(scores, racks, null)
        : adjustScores(scores, racks, wentOut);
    const totals = adjusted.map((a) => a.total);
    let winner = 0;
    for (let i = 1; i < totals.length; i += 1) {
      if ((totals[i] as number) > (totals[winner] as number)) winner = i;
    }
    this.winner = winner;
    this.result = { totals, winner, wentOut, solo: this.mode === "solo" };
    if (this.mode === "solo" && !this.cheated) {
      const total = totals[0] ?? 0;
      if (this.bestSoloScore === null || total > this.bestSoloScore) {
        this.bestSoloScore = total;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: SCHEMA, best: total }));
        } catch {
          /* storage unavailable */
        }
      }
      this.message = `Solo finished! Score ${total} - best ${this.bestSoloScore}.`;
    } else {
      const winnerSeat = this.seats[winner];
      this.message = `${winnerSeat?.name ?? "Someone"} wins ${totals[winner]} to ${totals.map((t, i) => (i === winner ? null : t)).filter((v) => v !== null).join(", ")}.`;
    }
    if (this.ready) {
      this.emit();
      this.events.onResult?.(this.result);
    }
  }

  /* --------------------------------- cheats -------------------------------- */

  addBlankTile(): void {
    const seat = this.seats[0];
    if (!seat || this.over) return;
    if (seat.rack.length >= 12) return;
    seat.rack.push({ id: Math.floor(this.rng() * 1_000_000_000), letter: null, value: 0 });
    this.cheated = true;
    this.emit();
  }
}

function loadBest(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { schema: number; best?: number };
      if (parsed.schema === SCHEMA && typeof parsed.best === "number") return parsed.best;
    }
  } catch {
    /* storage unavailable */
  }
  return null;
}
