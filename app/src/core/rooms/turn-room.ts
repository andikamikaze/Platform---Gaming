import type { RoomAction, RoomContext } from "./types";

/**
 * Shared base for seat-based online games: the host applies every action and
 * publishes the next state; guests only send intents. Games extend this state
 * with their own board/pieces fields.
 */
export interface OnlineTurnState {
  /** Seat whose turn it is. */
  turn: number;
  over: boolean;
  /** Winning seat, or null for a draw or an ongoing round. */
  winner: number | null;
  round: number;
  /** Wins per seat (index = seat). */
  scores: number[];
}

export interface OnlineApplyResult<S> {
  state: S;
  error?: string;
}

export interface OnlineTurnOptions<S extends OnlineTurnState, A> {
  createState(round: number, scores: number[]): S;
  apply(state: S, seat: number, action: A): OnlineApplyResult<S>;
  /** Called for every accepted state, local or remote. */
  onChange(state: S): void;
  /** Publish the opening state as soon as two players are seated. */
  autoStart?: boolean;
  /** Turn clock in ms. 0 disables it. Default 45_000. */
  turnMs?: number;
  /**
   * What happens when the clock expires for a seated player. Default:
   * forfeit for 2P matches, pass the turn for 3-4P. A function lets the game
   * decide (return null to leave the state alone).
   */
  timeout?: "pass" | "forfeit" | ((state: S, seat: number) => OnlineApplyResult<S> | null);
  /** Injectable clock for tests. */
  now?: () => number;
}

/**
 * Bridges a seat-based game to a RoomContext. Games keep their pure rules in
 * their own `online.ts` and use this class for transport and host authority.
 */
export class OnlineTurnRoom<S extends OnlineTurnState, A> {
  state: S;
  /** Bumped on every accepted state so scenes can poll for redraws. */
  version = 0;
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<S, A>;
  private readonly options: OnlineTurnOptions<S, A>;
  private readonly stops: Array<() => void> = [];
  private started = false;
  private turnEndsAt: number | null = null;
  private activeSeats = new Set<number>();
  private clock: ReturnType<typeof setInterval> | null = null;
  private readonly turnMs: number;
  private readonly now: () => number;

  constructor(room: RoomContext<S, A>, options: OnlineTurnOptions<S, A>) {
    this.room = room;
    this.options = options;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    this.turnMs = Math.max(0, options.turnMs ?? 45_000);
    this.now = options.now ?? (() => Date.now());
    this.state = options.createState(1, [0, 0, 0, 0]);
    for (const player of room.players()) this.activeSeats.add(player.seat);

    this.stops.push(
      room.onState((state) => this.accept(state)),
      room.onAction((action) => this.handleAction(action)),
      room.onPlayers((players) => {
        this.handlePlayers(players.map((player) => player.seat));
        this.maybeStart();
      }),
    );
    this.maybeStart();
  }

  /** Seconds left in the current turn, or null when no clock runs. */
  secondsLeft(now = this.now()): number | null {
    if (this.turnEndsAt === null) return null;
    return Math.max(0, Math.ceil((this.turnEndsAt - now) / 1000));
  }

  /** Host clock check; called on an interval, or manually from scenes/tests. */
  tick(now = this.now()): void {
    if (!this.isHost || !this.started || this.state.over) return;
    if (this.turnEndsAt === null || now < this.turnEndsAt) return;
    this.expire();
  }

  private accept(state: S): void {
    this.state = state;
    this.started = true;
    this.version += 1;
    this.resetClock();
    this.armClock();
    this.options.onChange(state);
  }

  private resetClock(): void {
    this.turnEndsAt = this.turnMs > 0 && !this.state.over ? this.now() + this.turnMs : null;
  }

  private expire(): void {
    const seat = this.state.turn;
    const handler = this.options.timeout;
    if (typeof handler === "function") {
      const result = handler(this.state, seat);
      if (result) this.accept(result.state);
      else this.resetClock();
      return;
    }
    const policy = handler ?? (this.activeSeats.size <= 2 ? "forfeit" : "pass");
    if (policy === "forfeit") {
      const winner = [...this.activeSeats].filter((entry) => entry !== seat).sort((a, b) => a - b)[0] ?? null;
      this.accept({ ...this.state, over: true, winner });
      return;
    }
    this.passTurn(seat);
  }

  private passTurn(from: number): void {
    const seats = [...this.activeSeats].sort((a, b) => a - b);
    if (seats.length === 0) {
      this.resetClock();
      return;
    }
    const next = seats.find((entry) => entry > from) ?? seats[0]!;
    if (next === from) {
      this.resetClock();
      return;
    }
    this.accept({ ...this.state, turn: next });
  }

  private handlePlayers(seats: number[]): void {
    const next = new Set(seats);
    const lostSeat = [...this.activeSeats].some((seat) => !next.has(seat));
    this.activeSeats = next;
    if (!lostSeat || !this.isHost || !this.started || this.state.over) return;
    if (next.size < 2) {
      this.accept({ ...this.state, over: true, winner: [...next][0] ?? null });
      return;
    }
    if (!next.has(this.state.turn)) this.passTurn(this.state.turn);
  }

  private armClock(): void {
    if (this.clock !== null || !this.isHost || this.turnMs === 0) return;
    this.clock = setInterval(() => this.tick(), 1000);
  }

  private disarmClock(): void {
    if (this.clock === null) return;
    clearInterval(this.clock);
    this.clock = null;
  }

  get playerCount(): number {
    return this.room.players().length;
  }

  playerName(seat: number): string {
    return this.room.players().find((player) => player.seat === seat)?.name ?? `P${seat + 1}`;
  }

  /** Host clicked Start in the lobby. */
  start(): void {
    if (!this.isHost || this.started || this.playerCount < 2) return;
    this.started = true;
    this.resetClock();
    this.armClock();
    this.room.publishState(this.state);
  }

  /** All local input goes through here, including the host's own moves. */
  send(action: A): void {
    this.room.sendAction("move", action);
  }

  destroy(): void {
    this.disarmClock();
    for (const stop of this.stops) stop();
  }

  private maybeStart(): void {
    if (this.options.autoStart === false) return;
    if (!this.started && this.isHost && this.playerCount >= 2) this.start();
  }

  private handleAction(action: RoomAction<A>): void {
    if (!this.isHost) return;
    const result = this.options.apply(this.state, action.seat, action.payload);
    if (result.error) return;
    this.room.publishState(result.state);
    this.accept(result.state);
  }
}
