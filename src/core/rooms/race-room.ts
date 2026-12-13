import type { RoomAction, RoomContext } from "./types";

/**
 * Shared race contract: the host owns the round clock and question, every
 * player answers once, then the host reveals and scores. Reused by quiz, word
 * and educational games; each game only supplies question/judge functions.
 */

export interface RaceAnswerEntry<A> {
  seat: number;
  answer: A;
  at: number;
  correct?: boolean;
  points?: number;
}

export interface RaceReveal<A> {
  answer: A;
  label: string;
}

export interface RaceState<Q, A> {
  phase: "idle" | "question" | "reveal" | "done";
  round: number;
  totalRounds: number;
  question: Q | null;
  endsAt: number | null;
  timeLimitMs: number;
  answers: RaceAnswerEntry<A>[];
  reveal: RaceReveal<A> | null;
  /** Points per seat. */
  scores: number[];
  version: number;
}

export type RaceAction<A> = { type: "answer"; answer: A } | { type: "next" } | { type: "rematch" };

export interface RaceDefinition<Q, A> {
  rounds: number;
  timeLimitMs: number;
  createQuestion(round: number, random: () => number): Q;
  /** null rejects the answer (for example an empty word). */
  judge(question: Q, answer: A): { correct: boolean; points: number } | null;
  /** Simultaneous games (rock-paper-scissors) score from the whole round. */
  judgeRound?(
    question: Q,
    answers: readonly RaceAnswerEntry<A>[],
  ): Array<{ seat: number; correct: boolean; points: number }> | null;
  reveal(question: Q): RaceReveal<A> | null;
}

export interface RaceOptions<Q, A> extends RaceDefinition<Q, A> {
  onChange(state: RaceState<Q, A>): void;
  random?: () => number;
}

function initialState<Q, A>(rounds: number): RaceState<Q, A> {
  return {
    phase: "idle",
    round: 0,
    totalRounds: rounds,
    question: null,
    endsAt: null,
    timeLimitMs: 0,
    answers: [],
    reveal: null,
    scores: [0, 0, 0, 0],
    version: 0,
  };
}

export class RaceRoom<Q, A> {
  state: RaceState<Q, A>;
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<RaceState<Q, A>, RaceAction<A>>;
  private readonly options: RaceOptions<Q, A>;
  private readonly stops: Array<() => void> = [];
  private started = false;

  constructor(room: RoomContext<RaceState<Q, A>, RaceAction<A>>, options: RaceOptions<Q, A>) {
    this.room = room;
    this.options = options;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    this.state = initialState<Q, A>(options.rounds);

    this.stops.push(
      room.onState((state) => {
        // The host keeps its authoritative copy (it holds the hidden answers).
        if (this.room.isHost) return;
        this.state = state;
        this.options.onChange(state);
      }),
      room.onAction((action) => this.handleAction(action)),
    );
  }

  get playerCount(): number {
    return this.room.players().length;
  }

  players() {
    return this.room.players();
  }

  playerName(seat: number): string {
    return this.room.players().find((player) => player.seat === seat)?.name ?? `P${seat + 1}`;
  }

  get myScore(): number {
    return this.state.scores[this.seat] ?? 0;
  }

  get answered(): boolean {
    return this.state.answers.some((entry) => entry.seat === this.seat);
  }

  start(): void {
    if (!this.isHost || this.started || this.playerCount < 2) return;
    this.started = true;
    this.beginRound(1);
  }

  submit(answer: A): void {
    if (this.state.phase !== "question" || this.answered) return;
    this.room.sendAction("answer", { type: "answer", answer });
  }

  /** Host clock: reveals when the deadline passes. Call from the scene update. */
  tick(now = Date.now()): void {
    if (!this.isHost || this.state.phase !== "question" || this.state.endsAt === null) return;
    if (now >= this.state.endsAt) this.revealRound();
  }

  next(): void {
    if (this.state.phase !== "reveal") return;
    this.room.sendAction("next", { type: "next" });
  }

  rematch(): void {
    if (this.state.phase !== "done") return;
    this.room.sendAction("rematch", { type: "rematch" });
  }

  private advance(): void {
    if (this.state.round >= this.state.totalRounds) {
      this.state = { ...this.state, phase: "done", version: this.state.version + 1 };
      this.publish();
      return;
    }
    this.beginRound(this.state.round + 1);
  }

  private reset(): void {
    this.state = { ...initialState<Q, A>(this.options.rounds), version: this.state.version + 1 };
    this.publish();
    this.beginRound(1);
  }

  destroy(): void {
    for (const stop of this.stops) stop();
  }

  private beginRound(round: number): void {
    const question = this.options.createQuestion(round, this.options.random ?? Math.random);
    this.state = {
      ...this.state,
      phase: "question",
      round,
      question,
      endsAt: Date.now() + this.options.timeLimitMs,
      timeLimitMs: this.options.timeLimitMs,
      answers: [],
      reveal: null,
      version: this.state.version + 1,
    };
    this.publish();
  }

  private revealRound(): void {
    const question = this.state.question;
    if (!question) return;
    const scores = this.state.scores.slice();
    let answers = this.state.answers;
    const roundJudged = this.options.judgeRound?.(question, answers) ?? null;
    if (roundJudged) {
      answers = answers.map((entry) => {
        const judged = roundJudged.find((item) => item.seat === entry.seat);
        if (!judged) return entry;
        if (judged.points > 0) scores[entry.seat] = (scores[entry.seat] ?? 0) + judged.points;
        return { ...entry, correct: judged.correct, points: judged.points };
      });
    } else {
      answers = answers.map((entry) => {
        const judged = this.options.judge(question, entry.answer);
        if (!judged) return entry;
        if (judged.points > 0) scores[entry.seat] = (scores[entry.seat] ?? 0) + judged.points;
        return { ...entry, correct: judged.correct, points: judged.points };
      });
    }
    this.state = {
      ...this.state,
      phase: "reveal",
      answers,
      scores,
      reveal: this.options.reveal(question),
      endsAt: null,
      version: this.state.version + 1,
    };
    this.publish();
  }

  private handleAction(action: RoomAction<RaceAction<A>>): void {
    if (!this.isHost) return;
    if (action.payload.type === "answer") {
      if (this.state.phase !== "question") return;
      if (this.state.answers.some((entry) => entry.seat === action.seat)) return;
      if (!this.room.players().some((player) => player.seat === action.seat)) return;
      this.state = {
        ...this.state,
        answers: [
          ...this.state.answers,
          { seat: action.seat, answer: action.payload.answer, at: action.createdAt },
        ],
      };
      if (this.state.answers.length >= this.room.players().length) this.revealRound();
      return;
    }
    if (action.payload.type === "next") {
      if (this.state.phase === "reveal") this.advance();
      return;
    }
    if (this.state.phase === "done") this.reset();
  }

  private publish(): void {
    this.room.publishState(this.publicView());
    this.options.onChange(this.state);
  }

  /** Hides the other players' answers until the reveal. */
  private publicView(): RaceState<Q, A> {
    if (this.state.phase !== "question") return this.state;
    return { ...this.state, answers: [] };
  }
}
