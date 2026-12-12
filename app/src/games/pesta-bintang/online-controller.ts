/*
 * Bridges the pure online rules to a RoomContext. The host applies every
 * intent (its own included) and publishes the next snapshot; guests only send
 * intents. Pesta has no hidden information, so the shared state is complete
 * and no per-seat secrets are needed.
 */
import type { RoomAction, RoomContext } from "../../core/rooms/types";
import type { PestaMatchState } from "./logic";
import type { PestaViewController } from "./controller";
import {
  type PestaOnlineAction,
  type PestaOnlineState,
  applyPestaOnline,
  createOnlineState,
} from "./online";
import type { PestaAction } from "./session";

export interface PestaOnlineOptions {
  level?: number;
  seed?: number;
}

const ONLINE_HINT = "Online room: wait for your turn, then use your controls.";

export class PestaOnline {
  state: PestaOnlineState;
  version = 0;
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<PestaOnlineState, PestaOnlineAction>;
  private readonly level: number;
  private readonly seed: number;
  private readonly stops: Array<() => void> = [];
  private started = false;
  private clock = 0;
  private destroyed = false;

  constructor(
    room: RoomContext<PestaOnlineState, PestaOnlineAction>,
    options: PestaOnlineOptions = {},
  ) {
    this.room = room;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    this.level = options.level ?? 1;
    this.seed = options.seed ?? ((Date.now() ^ 0x9e3779b9) >>> 0);
    this.state = createOnlineState({
      level: this.level,
      names: this.roomNames(),
      hostSeat: this.isHost ? this.seat : 0,
      seed: this.seed,
    });
    this.stops.push(
      room.onState((state) => {
        this.state = state;
        this.version += 1;
      }),
      room.onAction((action) => this.handleAction(action)),
    );
  }

  get playerCount(): number {
    return this.room.players().length;
  }

  get names(): string[] {
    return this.roomNames();
  }

  /** Host pressed Start in the room lobby. */
  start(): void {
    if (!this.isHost || this.started || this.playerCount < 2) return;
    this.started = true;
    this.state = createOnlineState({
      level: this.level,
      names: this.roomNames(),
      hostSeat: this.seat,
      seed: this.seed,
    });
    this.version += 1;
    this.room.publishState(this.state);
  }

  send(action: PestaOnlineAction): void {
    if (this.destroyed) return;
    this.room.sendAction(action.t, action);
  }

  /** Host clock: feeds minigame ticks while the shared snapshot is live. */
  advance(ms: number): void {
    if (!this.isHost || this.destroyed) return;
    const mg = this.state.match.mg;
    if (!mg) {
      this.clock = 0;
      return;
    }
    this.clock += Math.max(0, ms);
    const step = mg.phase === "play" ? 500 : 1000;
    if (this.clock < step) return;
    const value = Math.min(2000, Math.floor(this.clock / step) * step);
    this.clock -= value;
    this.send({ t: "tick", ms: value });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const stop of this.stops) stop();
    this.stops.length = 0;
  }

  private roomNames(): string[] {
    const names = ["", "", "", ""];
    for (const player of this.room.players()) {
      if (player.seat <= 3) names[player.seat] = player.name;
    }
    return names;
  }

  private handleAction(action: RoomAction<PestaOnlineAction>): void {
    if (!this.isHost) return;
    const result = applyPestaOnline(this.state, action.seat, action.payload);
    if (result.error) return;
    this.state = result.state;
    this.version += 1;
    this.room.publishState(this.state);
  }
}

/**
 * Scene-facing adapter. It exposes the shared snapshot with only the local
 * seat marked human, so the existing hotseat UI enables exactly our controls.
 */
export class PestaOnlineView implements PestaViewController {
  readonly online = true;
  readonly roomCode: string;

  private readonly game: PestaOnline;
  private cached: PestaMatchState | null = null;
  private cachedVersion = -1;

  constructor(game: PestaOnline) {
    this.game = game;
    this.roomCode = game.code;
  }

  get state(): PestaMatchState {
    if (this.cached && this.cachedVersion === this.game.version) return this.cached;
    const match = this.game.state.match;
    this.cached = {
      ...match,
      players: match.players.map((player, seat) => ({
        ...player,
        human: seat === this.game.seat && !player.cpu,
        cpu: false,
      })),
    };
    this.cachedVersion = this.game.version;
    return this.cached;
  }

  get revision(): number {
    return this.game.version;
  }

  get levelNum(): number {
    return this.game.state.levelNum;
  }

  get levelLabel(): string {
    return `Room ${this.game.code}`;
  }

  get unlocked(): number {
    return 1;
  }

  get bestLabel(): string {
    const wins = this.game.state.scores.reduce((sum, value) => sum + value, 0);
    return `\u2B50 0 \u00B7 ${wins}W`;
  }

  get campaignWins(): number {
    return this.game.state.scores.reduce((sum, value) => sum + value, 0);
  }

  get humans(): readonly boolean[] {
    return this.state.players.map((player) => player.human);
  }

  begin(): void {
    /* The host starts the room from the lobby through GameInstance.startRoom. */
  }

  advance(dt: number): void {
    this.game.advance(dt);
  }

  stop(): void {
    this.game.destroy();
  }

  restart(): void {
    if (this.game.state.over) this.game.send({ t: "rematch" });
  }

  setLevel(_level: number): void {
    /* Online rooms keep one level for the whole match. */
  }

  nextLevel(): void {
    /* Online rooms use rematches instead of campaign levels. */
  }

  requestHint(): string {
    return ONLINE_HINT;
  }

  toggleHuman(_seat: number): void {
    /* Seats are fixed by the room. */
  }

  cycleCharacter(_seat: number): void {
    /* Characters belong to the room seats. */
  }

  cheatCoins(): void {
    /* Cheats are disabled online. */
  }

  cheatStar(): void {
    /* Cheats are disabled online. */
  }

  cheatForceMinigame(): void {
    /* Cheats are disabled online. */
  }

  cheatSkipTurn(): void {
    /* Cheats are disabled online. */
  }

  submit(action: PestaAction): boolean {
    this.game.send(action);
    return true;
  }

  press(seat: number): boolean {
    if (seat !== this.game.seat) return false;
    this.game.send({ t: "press" });
    return true;
  }

  lane(seat: number, lane: number): boolean {
    if (seat !== this.game.seat) return false;
    this.game.send({ t: "lane", v: lane });
    return true;
  }

  sequence(seat: number, value: number): boolean {
    if (seat !== this.game.seat) return false;
    this.game.send({ t: "seq", v: value });
    return true;
  }

  guess(seat: number, target: number): boolean {
    if (seat !== this.game.seat) return false;
    this.game.send({ t: "guess", v: target });
    return true;
  }
}
