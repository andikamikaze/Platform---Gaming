/*
 * Candy Land session: seats, deck, automatic card movement and win state.
 * Rules live in logic.ts; this file is the playable state around them,
 * including bot seats for solo-vs-bot and pass-and-play hotseat. No Phaser,
 * no DOM.
 */
import {
  CASTLE_INDEX,
  buildDeck,
  buildPath,
  cardLabel,
  destinationForCard,
  mulberry32,
  resolveLanding,
  shuffle,
  type CandyCard,
  type CandySpace,
  type RandomFn,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.candy-land";
const SCHEMA = 1;

export type SeatKind = "human" | "bot";
export type SetupKind = "vsBot" | "pass";

export interface CandySeat {
  name: string;
  kind: SeatKind;
  /** Token colour index drawn by the scene (red, blue, green, yellow). */
  colorIndex: number;
  pos: number;
  skipNext: boolean;
  draws: number;
}

export interface DrawOutcome {
  seat: number;
  card: CandyCard | null;
  from: number;
  /** Spaces stepped through, including the landing space and any shortcut hop. */
  path: number[];
  to: number;
  shortcutTo: number | null;
  stickyHit: boolean;
  /** True when the seat was stuck and lost this turn without drawing. */
  skipped: boolean;
  won: boolean;
}

export interface CandyEvents {
  onHud?: () => void;
  onResult?: (winner: number) => void;
}

export interface CandyCheats {
  /** Force the next drawn card type, or null for a fair draw. */
  forceCard: CandyCard | null;
  /** Sticky spaces do not skip turns. */
  stickyShield: boolean;
}

interface Progress {
  schema: number;
  fastestWin: number | null;
  wins: number;
}

function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Progress;
      if (parsed.schema === SCHEMA) return { ...parsed, wins: parsed.wins ?? 0 };
    }
  } catch {
    /* storage unavailable */
  }
  return { schema: SCHEMA, fastestWin: null, wins: 0 };
}

function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage unavailable */
  }
}

export function seatDisplayName(kind: SeatKind, index: number, setup: SetupKind): string {
  if (setup === "vsBot") {
    if (index === 0) return "You";
    return index === 1 ? "Bot" : `Bot ${index}`;
  }
  return kind === "human" ? `Player ${index + 1}` : `Seat ${index + 1}`;
}

export class CandyLandSession {
  readonly path: CandySpace[] = buildPath();
  seats: CandySeat[] = [];
  turn = 0;
  winner: number | null = null;
  lastCard: CandyCard | null = null;
  lastOutcome: DrawOutcome | null = null;
  message = "";
  deck: CandyCard[] = [];
  discard: CandyCard[] = [];
  cheated = false;
  cheats: CandyCheats = { forceCard: null, stickyShield: false };
  setupKind: SetupKind = "vsBot";
  seatCount = 2;

  private readonly events: CandyEvents;
  private readonly rng: RandomFn;
  private progress: Progress;
  private settled = false;
  /** Events stay silent until the initial setup finishes (scene not ready). */
  private ready = false;

  constructor(events: CandyEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.rng = random;
    this.progress = loadProgress();
    this.setup("vsBot", 2);
    this.ready = true;
  }

  get over(): boolean {
    return this.winner !== null;
  }

  get fastestWin(): number | null {
    return this.progress.fastestWin;
  }

  get totalWins(): number {
    return this.progress.wins;
  }

  setup(kind: SetupKind, seatCount: number, seed?: number): void {
    this.setupKind = kind;
    this.seatCount = Math.max(2, Math.min(4, Math.trunc(seatCount)));
    const rng = seed !== undefined ? mulberry32(seed) : this.rng;
    this.seats = Array.from({ length: this.seatCount }, (_, index) => ({
      name: seatDisplayName(kind === "vsBot" && index > 0 ? "bot" : "human", index, kind),
      kind: kind === "vsBot" && index > 0 ? "bot" : "human",
      colorIndex: index,
      pos: 0,
      skipNext: false,
      draws: 0,
    }));
    this.turn = 0;
    this.winner = null;
    this.lastCard = null;
    this.lastOutcome = null;
    this.settled = false;
    this.deck = buildDeck(rng);
    this.discard = [];
    this.message =
      kind === "vsBot"
        ? "Tap the deck to draw your card!"
        : "Player 1 starts - tap the deck to draw!";
    if (this.ready) this.events.onHud?.();
  }

  restart(seed?: number): void {
    this.setup(this.setupKind, this.seatCount, seed);
  }

  /** Pause menu: wipes saved wins and deals a fresh board. */
  newGame(): void {
    this.progress = { schema: SCHEMA, fastestWin: null, wins: 0 };
    saveProgress(this.progress);
    this.cheated = false;
    this.cheats = { forceCard: null, stickyShield: false };
    this.restart();
  }

  private drawFromDeck(): CandyCard {
    if (this.cheats.forceCard) {
      const forced = this.cheats.forceCard;
      this.cheats.forceCard = null;
      return forced;
    }
    if (this.deck.length === 0) {
      this.deck = shuffle(this.discard, this.rng);
      this.discard = [];
    }
    const card = this.deck.pop() as CandyCard;
    this.discard.push(card);
    return card;
  }

  /** Current seat draws a card and moves automatically. Returns the outcome. */
  draw(): DrawOutcome | null {
    if (this.over || this.seats.length === 0) return null;
    const seat = this.seats[this.turn] as CandySeat;
    const seatIndex = this.turn;
    if (seat.skipNext) {
      seat.skipNext = false;
      this.lastCard = null;
      const outcome: DrawOutcome = {
        seat: seatIndex,
        card: null,
        from: seat.pos,
        path: [seat.pos],
        to: seat.pos,
        shortcutTo: null,
        stickyHit: false,
        skipped: true,
        won: false,
      };
      this.lastOutcome = outcome;
      this.message = `${seat.name} is stuck! Turn skipped.`;
      this.advanceTurn();
      this.events.onHud?.();
      return outcome;
    }
    const card = this.drawFromDeck();
    this.lastCard = card;
    const from = seat.pos;
    const destination = destinationForCard(this.path, from, card);
    const landing = resolveLanding(this.path, destination);
    const stickyHit = landing.sticky && !this.cheats.stickyShield;
    seat.pos = landing.pos;
    seat.draws += 1;
    if (stickyHit) seat.skipNext = true;
    const won = landing.pos >= CASTLE_INDEX;
    // Stepped path for the hop animation (jumps teleport in at most 3 hops).
    const stepped: number[] = [];
    if (destination < from) {
      stepped.push(destination);
    } else {
      for (let i = from + 1; i <= destination; i += 1) stepped.push(i);
    }
    if (landing.shortcutTo !== null && landing.shortcutTo !== destination) {
      stepped.push(landing.shortcutTo);
    }
    if (stepped.length === 0) stepped.push(destination);
    const outcome: DrawOutcome = {
      seat: seatIndex,
      card,
      from,
      path: stepped,
      to: landing.pos,
      shortcutTo: landing.shortcutTo,
      stickyHit,
      skipped: false,
      won,
    };
    this.lastOutcome = outcome;
    if (won) {
      this.winner = seatIndex;
      this.message = `${seat.name} reached Candy Castle!`;
      this.settle();
    } else if (landing.shortcutTo !== null) {
      this.message = `${seat.name} drew ${cardLabel(card)} - shortcut!`;
    } else if (stickyHit) {
      this.message = `${seat.name} drew ${cardLabel(card)} - sticky space!`;
    } else {
      this.message = `${seat.name} drew ${cardLabel(card)}.`;
    }
    if (!won) this.advanceTurn();
    this.events.onHud?.();
    if (won) this.events.onResult?.(seatIndex);
    return outcome;
  }

  private advanceTurn(): void {
    this.turn = (this.turn + 1) % Math.max(1, this.seats.length);
  }

  private settle(): void {
    if (this.settled) return;
    this.settled = true;
    this.progress.wins += 1;
    const winner = this.seats[this.winner as number];
    if (winner && !this.cheated) {
      const draws = winner.draws;
      if (this.progress.fastestWin === null || draws < this.progress.fastestWin) {
        this.progress.fastestWin = draws;
      }
    }
    saveProgress(this.progress);
  }

  /* ------------------------------- cheats ---------------------------------- */

  instantWin(): void {
    if (this.over || this.seats.length === 0) return;
    this.cheated = true;
    const seat = this.seats[this.turn] as CandySeat;
    seat.pos = CASTLE_INDEX;
    this.winner = this.turn;
    this.message = `${seat.name} reached Candy Castle!`;
    this.settle();
    this.events.onHud?.();
    this.events.onResult?.(this.turn);
  }
}
