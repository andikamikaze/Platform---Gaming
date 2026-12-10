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
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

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
  private readonly progress: Progress;
  private carry = 0;

  constructor(events: PokerEvents, scheduler: PokerScheduler, rng: RandomFn = Math.random) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new PokerEngine({
      rng,
      later: scheduler.later,
      clearTimers: scheduler.clearTimers,
      publish: () => this.events.onHud?.(),
      onLevelClear: (num, cheated) => this.handleLevelClear(num, cheated),
      onGameOver: () => this.handleGameOver(),
    });
    // Silent setup: the scene is not assigned yet, so no HUD/result events.
    this.engine.load(this.tableFor(this.levelIndex, 0));
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): PokerState | null {
    return this.engine.state;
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
    return this.engine.state?.players[0]?.chips ?? 0;
  }

  get handNum(): number {
    return this.engine.state?.handNum ?? 0;
  }

  get phase(): PokerState["phase"] {
    return this.engine.state?.phase ?? "idle";
  }

  get turnIsHuman(): boolean {
    const state = this.engine.state;
    return Boolean(state && state.phase === "betting" && state.turnIdx === 0);
  }

  get cheatsUsed(): boolean {
    return this.engine.state?.cheatsUsed ?? false;
  }

  get cheats(): CheatState {
    return this.engine.state?.cheats ?? { peek: false, rig: false, timid: false, turbo: false };
  }

  legalMoves(): LegalMoves | null {
    const state = this.engine.state;
    return state ? legalMovesFor(state) : null;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Deals the first hand; call from the scene once the view exists. */
  begin(): void {
    this.engine.begin();
  }

  restart(): void {
    this.engine.load(this.tableFor(this.levelIndex, this.carry));
    this.engine.begin();
  }

  next(): void {
    const carry = this.myChips;
    this.levelIndex += 1;
    this.carry = this.levelIndex > CAMPAIGN_LEVELS ? carry : 0;
    this.engine.load(this.tableFor(this.levelIndex, this.carry));
    this.engine.begin();
  }

  startAt(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.carry = 0;
    this.engine.load(this.tableFor(this.levelIndex, 0));
    this.engine.begin();
  }

  nextHand(): void {
    this.engine.nextHand();
  }

  act(kind: "fold" | "call" | "raise" | "allin", to?: number): boolean {
    return this.engine.act(kind, to);
  }

  setCheat(key: keyof CheatState, on: boolean): void {
    this.engine.setCheat(key, on);
  }

  addChips(): void {
    this.engine.addChips();
  }

  forceFold(): void {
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
    const newBest = !cheated && num > this.progress.bestLevel;
    if (!cheated) {
      this.progress.bestLevel = Math.max(this.progress.bestLevel, num);
      this.progress.unlocked = Math.max(this.progress.unlocked, num + 1);
      this.progress.handsWon += 1;
      saveProgress(this.progress);
    }
    this.events.onLevelEnd?.({
      level: num,
      cleared: true,
      cheated,
      hands: this.handNum,
      best: this.progress.bestLevel,
      newBest,
    });
  }

  private handleGameOver(): void {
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

function legalMovesFor(state: PokerState): LegalMoves {
  const player = state.players[0];
  const betRound = player?.betRound ?? 0;
  const chips = player?.chips ?? 0;
  const toCall = Math.max(0, state.curBet - betRound);
  const maxTo = betRound + chips;
  const minTo = state.curBet + state.minRaise;
  const pot = state.players.reduce((sum, entry) => sum + entry.contributed, 0);
  return { toCall, maxTo, minTo, pot, canRaise: chips > toCall && maxTo >= minTo };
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
