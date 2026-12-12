import {
  RaceRoom,
  type RaceAction,
  type RaceDefinition,
  type RaceState,
} from "./race-room";
import type { RoomContext } from "./types";

/** How the generic race scene renders and collects one game's question. */
export interface RaceQuizChoice<A> {
  value: A;
  label: string;
}

export interface RaceQuizText {
  maxLength: number;
  placeholder?: string;
  /** Characters accepted from the keyboard. Defaults to letters and digits. */
  allowed?: RegExp;
}

export interface RaceQuizAdapter<Q, A> {
  prompt(question: Q): string;
  meta?(question: Q): string;
  /** Multiple-choice answer buttons, or null for a numeric answer. */
  choices?(question: Q): RaceQuizChoice<A>[] | null;
  /** Numeric keypad config, or null when the game uses choices. */
  numeric?(question: Q): { min?: number; max?: number } | null;
  /** Free-text answer (words, chains). The scene captures the keyboard. */
  text?(question: Q): RaceQuizText | null;
  /** Memorise games: hide the prompt after this many ms into the round. */
  promptHideAfterMs?(question: Q): number | null;
  answerLabel(answer: A): string;
  correctLabel(question: Q): string;
}

/**
 * One race game = a RaceRoom plus the tiny adapter the shared scene needs.
 * Games only supply question generation, judging and rendering labels.
 */
export class RaceQuizGame<Q, A> {
  readonly race: RaceRoom<Q, A>;
  readonly adapter: RaceQuizAdapter<Q, A>;
  onChange: ((state: RaceState<Q, A>) => void) | null = null;

  constructor(
    room: RoomContext<RaceState<Q, A>, RaceAction<A>>,
    definition: RaceDefinition<Q, A>,
    adapter: RaceQuizAdapter<Q, A>,
  ) {
    this.adapter = adapter;
    this.race = new RaceRoom(room, {
      ...definition,
      onChange: (state) => this.onChange?.(state),
    });
  }

  get state(): RaceState<Q, A> {
    return this.race.state;
  }

  get seat(): number {
    return this.race.seat;
  }

  get isHost(): boolean {
    return this.race.isHost;
  }

  get code(): string {
    return this.race.code;
  }

  get answered(): boolean {
    return this.race.answered;
  }

  get myScore(): number {
    return this.race.myScore;
  }

  playerName(seat: number): string {
    return this.race.playerName(seat);
  }

  start(): void {
    this.race.start();
  }

  submit(answer: A): void {
    this.race.submit(answer);
  }

  next(): void {
    this.race.next();
  }

  rematch(): void {
    this.race.rematch();
  }

  tick(): void {
    this.race.tick();
  }

  destroy(): void {
    this.race.destroy();
  }
}
