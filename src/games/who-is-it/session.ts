/*
 * Campaign session for who-is-it: owns the rules state, the 30s turn clock,
 * saved progress and the bot hook. No Phaser, no DOM.
 */
import {
  CAMPAIGN_LEVELS,
  type Difficulty,
  type Question,
  type Random,
  type RoundResult,
  type Seat,
  TURN_MS,
  type WhoIsItAction,
  type WhoIsItState,
  applyAction,
  awardScore,
  bestQuestion,
  botAction,
  clampLevel,
  createInitialState,
  isLocal2p,
  playerName,
  viewerSeat,
} from "./logic";
import { levelConfig } from "./levels";
import type { OnlineWhoAction, WhoOnlineBridge } from "./online";

const STORAGE_KEY = "gamespace.v2.who-is-it";
const SCHEMA = 1;

export interface WhoIsItProgress {
  schema: number;
  unlocked: number;
  cleared: number;
  matchBest: number | null;
}

export interface WhoIsItSessionOptions {
  now?: () => number;
  random?: Random;
}

export interface WhoIsItSessionEvents {
  onHud?: () => void;
  onRoundEnd?: (result: RoundResult) => void;
  onMatchEnd?: (winner: Seat, campaign: boolean) => void;
}

export interface StartOptions {
  campaign?: boolean;
  vsBot?: boolean;
  threeMiss?: boolean;
  difficulty?: Difficulty;
  levelNum?: number;
}

export class WhoIsItSession {
  state: WhoIsItState;

  private progress: WhoIsItProgress;
  private readonly events: WhoIsItSessionEvents;
  private readonly now: () => number;
  private readonly random: Random;
  private turnEndsAt: number | null = null;
  private pausedAt: number | null = null;
  private handoff = false;
  private assisted = false;
  online: WhoOnlineBridge | null = null;

  constructor(events: WhoIsItSessionEvents = {}, options: WhoIsItSessionOptions = {}) {
    this.events = events;
    this.now = options.now ?? (() => Date.now());
    this.random = options.random ?? Math.random;
    this.progress = loadProgress();
    this.state = createInitialState();
  }

  /* ------------------------------- progress ------------------------------- */

  get unlockedLevel(): number {
    return this.progress.unlocked;
  }

  get clearedLevels(): number {
    return this.progress.cleared;
  }

  get matchBest(): number | null {
    return this.progress.matchBest;
  }

  get bestLabel(): string {
    if (this.progress.cleared > 0) return `L${Math.min(this.progress.cleared, CAMPAIGN_LEVELS)}`;
    if (this.progress.matchBest !== null) return `${this.progress.matchBest}mv`;
    return "\u2014";
  }

  /* -------------------------------- lifecycle ----------------------------- */

  start(options: StartOptions): void {
    if (this.online) return;
    const campaign = Boolean(options.campaign);
    const levelNum = campaign ? clampLevel(options.levelNum ?? this.progress.unlocked) : 1;
    this.assisted = false;
    this.dispatch(
      {
        type: "start",
        campaign,
        vsBot: options.vsBot,
        threeMiss: options.threeMiss,
        difficulty: options.difficulty,
        levelNum,
        levelCase: campaign ? levelConfig(levelNum) : undefined,
      },
      0,
    );
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): Seat {
    return this.online?.seat ?? 0;
  }

  setOnline(bridge: WhoOnlineBridge): void {
    this.online = bridge;
    this.state = { ...this.state, vsBot: false, campaign: false, phase: "setup" };
    this.handoff = false;
    this.events.onHud?.();
  }

  /** Host opens the online match (both seats human). */
  startOnline(): void {
    if (!this.online?.isHost) return;
    const before = this.state;
    this.state = applyAction(before, { type: "start", vsBot: false }, 0, this.random);
    this.turnEndsAt = this.now() + TURN_MS;
    this.online.publish(this.state);
    this.events.onHud?.();
  }

  /** Host applies an action from either seat, then republishes. */
  applyOnlineAction(action: OnlineWhoAction, seat: Seat): void {
    if (!this.online?.isHost) return;
    const before = this.state;
    const after = applyAction(before, action, seat, this.random);
    if (after === before) return;
    this.state = after;
    this.afterChange(before);
    this.online.publish(after);
  }

  /** Guest applies the public state with its private card/board merged in. */
  applyPublishedWho(state: WhoIsItState): void {
    const before = this.state;
    this.state = state;
    this.events.onHud?.();
    if (before.phase === "playing" && state.phase === "roundEnd") {
      this.events.onRoundEnd?.(state.roundResult ?? { winner: 0, reason: "guess" });
    }
    if (before.phase === "playing" && state.phase === "matchEnd") {
      this.events.onMatchEnd?.(state.matchWinner ?? 0, false);
    }
  }

  toMenu(): void {
    if (this.online) return;
    this.state = createInitialState();
    this.turnEndsAt = null;
    this.pausedAt = null;
    this.handoff = false;
    this.events.onHud?.();
  }

  restart(): boolean {
    this.assisted = false;
    return this.dispatch({ type: "restart" });
  }

  /** Pause menu: wipes saved progress and starts a new campaign at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.assisted = false;
    this.toMenu();
    this.start({ campaign: true, levelNum: 1 });
  }

  /** Marks the current run as practice: results never save progress. */
  markPractice(): void {
    this.assisted = true;
  }

  next(): boolean {
    this.assisted = false;
    return this.dispatch({ type: "next" });
  }

  rematch(): boolean {
    this.assisted = false;
    const campaign = this.state.campaign;
    const nextLevel = campaign ? clampLevel(this.state.levelNum + 1) : 1;
    return this.dispatch({
      type: "rematch",
      levelCase: campaign ? levelConfig(nextLevel) : undefined,
    });
  }

  /* ------------------------------- gameplay ------------------------------- */

  flip(card: number): boolean {
    return this.dispatch({ type: "flip", card });
  }

  ask(qid: string): boolean {
    return this.dispatch({ type: "ask", qid });
  }

  guess(card: number): boolean {
    return this.dispatch({ type: "guess", card });
  }

  setAutoFlip(value: boolean): boolean {
    return this.dispatch({ type: "rule", key: "autoFlip", value });
  }

  botMove(): boolean {
    if (this.online) return false;
    const action = botAction(this.state, this.random);
    if (!action) return false;
    return this.dispatch(action, 1);
  }

  shouldBotMove(): boolean {
    if (this.online) return false;
    return this.state.phase === "playing" && this.state.vsBot && this.state.turn === 1;
  }

  hintQuestion(): Question | null {
    return bestQuestion(this.state, this.viewer());
  }

  viewer(): Seat {
    if (this.online) return this.online.seat;
    return viewerSeat(this.state);
  }

  nameFor(seat: Seat): string {
    if (this.online) return this.online.names[seat] ?? `P${seat + 1}`;
    return playerName(seat, this.state.vsBot);
  }

  isLocal2p(): boolean {
    if (this.online) return false;
    return isLocal2p(this.state);
  }

  /* --------------------------------- timer -------------------------------- */

  tick(): void {
    if (this.online) return;
    if (this.state.phase !== "playing" || this.handoff || this.pausedAt !== null) return;
    if (this.turnEndsAt !== null && this.now() >= this.turnEndsAt) {
      this.dispatch({ type: "timeout" }, this.state.turn);
    }
  }

  remainingMs(): number {
    if (this.state.phase !== "playing") return 0;
    if (this.handoff) return TURN_MS;
    const at = this.pausedAt ?? this.now();
    return this.turnEndsAt === null ? TURN_MS : Math.max(0, this.turnEndsAt - at);
  }

  pause(paused: boolean): void {
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = this.now();
      return;
    }
    if (this.pausedAt === null) return;
    const delta = this.now() - this.pausedAt;
    this.pausedAt = null;
    if (this.turnEndsAt !== null) this.turnEndsAt += delta;
  }

  /** Freezes the clock while the pass-device shield is up. */
  setHandoff(active: boolean): void {
    if (this.online) return;
    this.handoff = active;
    if (!active && this.state.phase === "playing") this.turnEndsAt = this.now() + TURN_MS;
  }

  isHandoff(): boolean {
    return this.online ? false : this.handoff;
  }

  /* --------------------------------- cheats ------------------------------- */

  skipTurnCheat(): boolean {
    if (this.online) return false;
    this.assisted = true;
    return this.dispatch({ type: "timeout" }, this.state.turn);
  }

  awardScoreCheat(): boolean {
    if (this.online || this.state.phase !== "playing") return false;
    this.assisted = true;
    const before = this.state;
    const after = awardScore(before, this.viewer());
    if (after === before) return false;
    this.state = after;
    this.afterChange(before);
    return true;
  }

  /* -------------------------------- internals ----------------------------- */

  private dispatch(action: WhoIsItAction, actor: Seat = this.actor()): boolean {
    if (this.online) {
      if (actor !== this.online.seat) return false;
      this.online.send(action);
      return true;
    }
    const before = this.state;
    const after = applyAction(before, action, actor, this.random);
    if (after === before) return false;
    this.state = after;
    this.afterChange(before);
    return true;
  }

  private actor(): Seat {
    if (this.online) return this.online.seat;
    return isLocal2p(this.state) && this.state.phase === "playing" ? this.state.turn : 0;
  }

  private afterChange(before: WhoIsItState): void {
    const after = this.state;
    if (
      after.phase === "playing" &&
      (before.phase !== "playing" || before.turn !== after.turn || before.round !== after.round)
    ) {
      this.turnEndsAt = this.now() + TURN_MS;
      this.handoff = false;
    } else if (after.phase !== "playing") {
      this.turnEndsAt = null;
    }

    this.saveProgress(before, after);
    this.events.onHud?.();

    if (before.phase === "playing" && after.phase === "roundEnd") {
      this.events.onRoundEnd?.(after.roundResult ?? { winner: 0, reason: "guess" });
    }
    if (before.phase === "playing" && after.phase === "matchEnd") {
      this.events.onMatchEnd?.(after.matchWinner ?? 0, after.campaign);
    }
  }

  private saveProgress(before: WhoIsItState, after: WhoIsItState): void {
    if (this.online || this.assisted) return;
    const enteredResult =
      before.phase === "playing" && (after.phase === "roundEnd" || after.phase === "matchEnd");
    if (!enteredResult) return;
    let dirty = false;

    if (
      after.campaign &&
      (after.phase === "roundEnd" || after.phase === "matchEnd") &&
      after.roundResult?.winner === 0
    ) {
      const cleared = Math.max(this.progress.cleared, after.levelNum);
      const unlocked = Math.max(this.progress.unlocked, clampLevel(after.levelNum + 1));
      if (cleared !== this.progress.cleared || unlocked !== this.progress.unlocked) {
        this.progress = { ...this.progress, cleared, unlocked };
        dirty = true;
      }
    }

    if (!after.campaign && after.phase === "matchEnd" && after.matchWinner !== null) {
      const winner = after.matchWinner;
      if (winner === 0 || isLocal2p(after)) {
        const moves = after.actions[winner];
        if (this.progress.matchBest === null || moves < this.progress.matchBest) {
          this.progress = { ...this.progress, matchBest: moves };
          dirty = true;
        }
      }
    }

    if (dirty) saveProgress(this.progress);
  }
}

function freshProgress(): WhoIsItProgress {
  return { schema: SCHEMA, unlocked: 1, cleared: 0, matchBest: null };
}

function loadProgress(): WhoIsItProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<WhoIsItProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const matchBest = raw.matchBest;
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      cleared: Math.max(0, Math.floor(Number(raw.cleared) || 0)),
      matchBest:
        matchBest === null || matchBest === undefined
          ? null
          : Math.max(0, Math.floor(Number(matchBest) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: WhoIsItProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
