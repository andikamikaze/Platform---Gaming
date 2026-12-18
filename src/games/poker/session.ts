/*
 * Poker campaign session: level progression, saved progress, best level and
 * the bridge between the Phaser scene and the headless table engine.
 * Progress uses the gamespace.v2 namespace; legacy poker* keys are ignored.
 */
import {
  PokerEngine,
  type CheatState,
  type LegalMoves,
  type PokerState,
  type RandomFn,
  legalMoves as legalMovesForSeat,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { OnlinePokerAction, PokerOnlineBridge } from "./online";

const STORAGE_KEY = "gamespace.v2.poker";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  handsWon: number;
}

export interface PokerLevelResult {
  level: number;
  cleared: boolean;
  cheated: boolean;
  hands: number;
  best: number;
  newBest: boolean;
}

export interface PokerEvents {
  onHud?: () => void;
  onLevelEnd?: (result: PokerLevelResult) => void;
}

export interface PokerScheduler {
  later: (ms: number, fn: () => void) => void;
  clearTimers?: () => void;
}

export class PokerSession {
  levelIndex = 1;

  private readonly engine: PokerEngine;
  private readonly events: PokerEvents;
  private progress: Progress;
  private carry = 0;
  private practice = false;
  online: PokerOnlineBridge | null = null;
  private onlineView: PokerState | null = null;
  private onlineResultShown = false;
  private readonly onlineTable = { active: false, names: [] as string[], chips: 0 };

  constructor(events: PokerEvents, scheduler: PokerScheduler, rng: RandomFn = Math.random) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new PokerEngine({
      rng,
      later: scheduler.later,
      clearTimers: scheduler.clearTimers,
      publish: () => {
        this.events.onHud?.();
        this.publishOnline();
      },
      onLevelClear: (num, cheated) => this.handleLevelClear(num, cheated),
      onGameOver: () => this.handleGameOver(),
      onlineTable: this.onlineTable,
    });
    // Silent setup: the scene is not assigned yet, so no HUD/result events.
    this.engine.load(this.tableFor(this.levelIndex, 0));
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): PokerState | null {
    return this.onlineView ?? this.engine.state;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  setOnline(bridge: PokerOnlineBridge): void {
    this.online = bridge;
    this.onlineTable.active = true;
    this.onlineTable.names = bridge.names.slice(0, 4);
    this.onlineTable.chips = 500;
  }

  /** Host deals the first online hand. */
  startOnline(): void {
    if (!this.online?.isHost) return;
    this.onlineTable.active = true;
    this.onlineTable.names = this.online.names.slice(0, 4);
    this.onlineTable.chips = 500;
    this.onlineView = null;
    this.onlineResultShown = false;
    this.engine.load(this.tableFor(1, 0));
    this.engine.begin();
  }

  applyOnlineAction(action: OnlinePokerAction, seat: number): void {
    if (!this.online?.isHost) return;
    if (action.type === "rematch") {
      this.startOnline();
      return;
    }
    if (action.type === "nextHand") {
      this.engine.nextHand();
      return;
    }
    this.engine.actFor(seat, action.kind, action.to);
  }

  applyPublishedState(state: PokerState): void {
    this.onlineView = state;
    this.events.onHud?.();
    if ((state.phase === "over" || state.phase === "levelEnd") && !this.onlineResultShown) {
      this.onlineResultShown = true;
      const seat = this.onlineSeat;
      const alive = state.players.filter((player) => !player.out);
      const winner = alive.length === 1 ? state.players.indexOf(alive[0]!) : -1;
      this.events.onLevelEnd?.({
        level: 0,
        cleared: winner === seat,
        cheated: false,
        hands: state.handNum,
        best: 0,
        newBest: false,
      });
    }
  }

  private publishOnline(): void {
    const state = this.engine.state;
    if (state && this.online) this.online.publish(state);
  }

  get level() {
    return this.engine.state?.level ?? null;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get handsWon(): number {
    return this.progress.handsWon;
  }

  get pot(): number {
    return this.engine.state?.players.reduce((sum, player) => sum + player.contributed, 0) ?? 0;
  }

  get myChips(): number {
    return this.state?.players[this.onlineSeat]?.chips ?? 0;
  }

  get handNum(): number {
    return this.engine.state?.handNum ?? 0;
  }

  get phase(): PokerState["phase"] {
    return this.state?.phase ?? "idle";
  }

  get turnIsHuman(): boolean {
    const state = this.state;
    return Boolean(state && state.phase === "betting" && state.turnIdx === this.onlineSeat);
  }

  get cheatsUsed(): boolean {
    return this.engine.state?.cheatsUsed ?? false;
  }

  get cheats(): CheatState {
    return this.engine.state?.cheats ?? { peek: false, rig: false, timid: false, turbo: false };
  }

  legalMoves(): LegalMoves | null {
    const state = this.state;
    return state ? legalMovesForSeat(state, this.onlineSeat) : null;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Deals the first hand; call from the scene once the view exists. */
  begin(): void {
    if (this.online) return;
    this.engine.begin();
  }

  restart(): void {
    if (this.online) {
      if (this.phase === "over" || this.phase === "levelEnd") this.online.send({ type: "rematch" });
      return;
    }
    this.practice = false;
    this.engine.load(this.tableFor(this.levelIndex, this.carry));
    this.engine.begin();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startAt(1);
  }

  next(): void {
    if (this.online) return;
    const carry = this.myChips;
    this.levelIndex += 1;
    this.carry = this.levelIndex > CAMPAIGN_LEVELS ? carry : 0;
    this.practice = false;
    this.engine.load(this.tableFor(this.levelIndex, this.carry));
    this.engine.begin();
  }

  startAt(index: number): void {
    if (this.online) return;
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.carry = 0;
    this.practice = false;
    this.engine.load(this.tableFor(this.levelIndex, 0));
    this.engine.begin();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.startAt(index);
    this.practice = true;
  }

  nextHand(): void {
    if (this.online) {
      this.online.send({ type: "nextHand" });
      return;
    }
    this.engine.nextHand();
  }

  act(kind: "fold" | "call" | "raise" | "allin", to?: number): boolean {
    if (this.online) {
      if (!this.turnIsHuman) return false;
      this.online.send({ type: "act", kind, ...(to === undefined ? {} : { to }) });
      return true;
    }
    return this.engine.act(kind, to);
  }

  setCheat(key: keyof CheatState, on: boolean): void {
    if (this.online) return;
    this.engine.setCheat(key, on);
  }

  addChips(): void {
    if (this.online) return;
    this.engine.addChips();
  }

  forceFold(): void {
    if (this.online) return;
    this.engine.forceFold();
  }

  /* -------------------------------- internals ----------------------------- */

  private tableFor(index: number, carry: number) {
    const envelope = levelConfig(index, carry);
    return {
      num: envelope.index,
      sb: envelope.data.sb,
      bb: envelope.data.bb,
      playerChips: envelope.data.playerChips,
      objective: envelope.data.objective,
      rivals: envelope.data.rivals.map((rival) => ({ ...rival })),
    };
  }

  private handleLevelClear(num: number, cheated: boolean): void {
    if (this.online) return;
    const practice = this.practice;
    const newBest = !cheated && !practice && num > this.progress.bestLevel;
    if (!cheated && !practice) {
      this.progress.bestLevel = Math.max(this.progress.bestLevel, num);
      this.progress.unlocked = Math.max(this.progress.unlocked, num + 1);
      this.progress.handsWon += 1;
      saveProgress(this.progress);
    }
    this.events.onLevelEnd?.({
      level: num,
      cleared: true,
      cheated: cheated || practice,
      hands: this.handNum,
      best: this.progress.bestLevel,
      newBest,
    });
  }

  private handleGameOver(): void {
    if (this.online) return;
    this.events.onLevelEnd?.({
      level: this.levelIndex,
      cleared: false,
      cheated: this.cheatsUsed,
      hands: this.handNum,
      best: this.progress.bestLevel,
      newBest: false,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, handsWon: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
      handsWon: Math.max(0, Math.floor(Number(raw.handsWon) || 0)),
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
