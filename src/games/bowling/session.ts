/*
 * Bowling campaign session: frame flow, roll simulation, bot turns, cheats,
 * score and progress. Rules/physics live in logic.ts; this file is the play
 * state around them. Progress uses the gamespace.v2 namespace (legacy keys are
 * intentionally ignored).
 */
import {
  ADVANCE_MS,
  BowlingSim,
  DT,
  FRAMES,
  PINS,
  allPins,
  botPlan,
  clamp,
  currentFrameRolls,
  isSplit,
  scoreGame,
  suggestRoll,
  tenthAllowed,
  type ArenaParams,
  type RandomFn,
  type RollParams,
  type Side,
  type SteerEvent,
  type SuggestedRoll,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.bowling";
const SCHEMA = 1;

export type Phase = "aim" | "rolling" | "over";
export type CheatKey = "guide" | "pocket" | "power" | "strike" | "weak";
export type BowlingCheats = Record<CheatKey, boolean>;

export interface PendingRoll {
  id: number;
  by: Side;
  x0: number;
  hook: number;
  power: number;
  seed: number;
  cheat: boolean;
  standing: number[];
  steerEvents: SteerEvent[];
  knocked: number[] | null;
  gutter: boolean;
  dur: number | null;
}

export interface BowlingState {
  names: [string, string];
  frame: number;
  turn: Side;
  first: Side;
  phase: Phase;
  rolls: [number[], number[]];
  standing: [number[], number[]];
  pending: PendingRoll | null;
  seq: number;
}

export type BannerKind = "strike" | "spare" | "split" | "gutter" | "miss" | "pins";

export interface RollBanner {
  kind: BannerKind;
  count: number;
  standing: number[];
  knocked: number[];
  by: Side;
  /** Consecutive strikes including this roll (1 = plain strike). */
  streak: number;
}

export interface BowlingRoundResult {
  level: number;
  name: string;
  won: boolean;
  score: number;
  botScore: number;
  target: number;
  best: boolean;
  campaignComplete: boolean;
  assisted: boolean;
}

export interface BowlingEvents {
  onHud?: () => void;
  onRollStart?: (pending: PendingRoll) => void;
  onRollEnd?: (pending: PendingRoll) => void;
  onBanner?: (banner: RollBanner) => void;
  onGameEnd?: (result: BowlingRoundResult) => void;
}

export interface RollRequest {
  x0: number;
  hook: number;
  power: number;
  seed: number;
  cheat?: boolean;
}

export interface BowlingProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  muted: boolean;
  seenHelp: boolean;
}

export class BowlingSession {
  state: BowlingState;
  levelIndex: number;
  sim: BowlingSim | null = null;
  cheats: BowlingCheats = { guide: false, pocket: false, power: false, strike: false, weak: false };
  steer = 0;

  private level = levelConfig(1);
  private progress: BowlingProgress;
  private practice = false;
  private accumulator = 0;
  private advanceDelay = 0;
  private assisted = false;
  private readonly events: BowlingEvents;
  private readonly random: RandomFn;

  constructor(events: BowlingEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    // start() must not emit HUD/end events: the scene is not assigned yet.
    this.state = this.createState();
  }

  get currentLevel() {
    return this.level;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get muted(): boolean {
    return this.progress.muted;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canAct(): boolean {
    const s = this.state;
    return s.phase === "aim" && !s.pending && s.turn === 0;
  }

  get needsAi(): boolean {
    const s = this.state;
    return s.phase === "aim" && !s.pending && s.turn === 1;
  }

  get simulating(): boolean {
    return this.state.phase === "rolling";
  }

  get pending(): PendingRoll | null {
    return this.state.pending;
  }

  restart(): void {
    this.startLevel(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    this.saveProgress();
    this.startLevel(1);
    this.events.onHud?.();
  }

  next(): void {
    this.startLevel(this.levelIndex + 1);
    this.events.onHud?.();
  }

  setLevel(index: number): void {
    this.startLevel(index);
    if (this.progress.unlocked < this.levelIndex) {
      this.progress.unlocked = this.levelIndex;
      this.saveProgress();
    }
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.startLevel(index);
    this.practice = true;
    this.events.onHud?.();
  }

  arena(): ArenaParams {
    return this.level.arena;
  }

  /** Starts a roll for the current turn. Returns false when it is not allowed. */
  roll(request: RollRequest): boolean {
    const s = this.state;
    if (s.phase !== "aim" || s.pending) return false;
    const by = s.turn;
    const hook = request.hook === -1 || request.hook === 1 ? request.hook : 0;
    const pending: PendingRoll = {
      id: (s.seq += 1),
      by,
      x0: clamp(Number(request.x0) || 0, -80, 80),
      hook,
      power: clamp(Number(request.power) || 0, 0, 1),
      seed: (Number(request.seed) || 1) | 0,
      cheat: Boolean(request.cheat),
      standing: s.standing[by].slice(),
      steerEvents: [],
      knocked: null,
      gutter: false,
      dur: null,
    };
    s.pending = pending;
    s.phase = "rolling";
    this.steer = 0;
    this.accumulator = 0;
    const params: RollParams = {
      x0: pending.x0,
      hook: pending.hook,
      power: pending.power,
      seed: pending.seed,
    };
    this.sim = new BowlingSim(params, pending.standing, pending.cheat, this.level.arena);
    this.events.onRollStart?.(pending);
    this.events.onHud?.();
    return true;
  }

  /** Bot turn: plan from the current rack, then bowl. */
  botRoll(): boolean {
    if (!this.needsAi) return false;
    const plan = botPlan(this.state.standing[1], this.level.ai, this.cheats.weak, this.random);
    return this.roll(plan);
  }

  /** Steer events while the local ball rolls (part of the deterministic state). */
  pushSteer(value: number): void {
    const pending = this.state.pending;
    const sim = this.sim;
    if (!pending || !sim || sim.done || pending.by !== 0) return;
    const v = clamp(Number(value) || 0, -1, 1);
    this.steer = v;
    const last = pending.steerEvents[pending.steerEvents.length - 1];
    if (last && Math.abs(last.v - v) < 0.07) return;
    pending.steerEvents.push({ step: sim.steps, v });
    sim.setEvents(pending.steerEvents);
  }

  /** Fixed-timestep physics plus the post-roll pause between rolls. */
  advance(dt: number): void {
    const pending = this.state.pending;
    const sim = this.sim;
    if (this.state.phase !== "rolling" || !pending || !sim) return;
    if (pending.knocked === null) {
      this.accumulator += Math.min(0.1, Math.max(0, dt));
      let steps = 0;
      while (this.accumulator >= DT && !sim.done && steps < 24) {
        sim.step();
        this.accumulator -= DT;
        steps += 1;
      }
      if (sim.done) {
        pending.knocked = sim.knocked();
        pending.gutter = sim.ball.gutter;
        pending.dur = sim.time;
        this.advanceDelay = ADVANCE_MS / 1000;
        this.emitBanner(pending);
        this.events.onRollEnd?.(pending);
        this.events.onHud?.();
      }
      return;
    }
    this.advanceDelay -= dt;
    if (this.advanceDelay <= 0) this.settleRoll();
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.assisted = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  /** Hint: a deterministic ghost-roll search. Counts as assisted. */
  hint(): SuggestedRoll | null {
    if (!this.canAct) return null;
    const suggestion = suggestRoll(this.state.standing[0], this.level.arena);
    this.assisted = true;
    return suggestion;
  }

  toggleMuted(): boolean {
    this.progress.muted = !this.progress.muted;
    this.saveProgress();
    this.events.onHud?.();
    return this.progress.muted;
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    this.saveProgress();
  }

  /* ------------------------------- internals ------------------------------- */

  private startLevel(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.sim = null;
    this.accumulator = 0;
    this.advanceDelay = 0;
    this.steer = 0;
    this.assisted = false;
    this.practice = false;
    this.state = this.createState();
  }

  private createState(): BowlingState {
    const first: Side = this.random() < 0.5 ? 0 : 1;
    return {
      names: ["You", "Bot"],
      frame: 0,
      turn: first,
      first,
      phase: "aim",
      rolls: [[], []],
      standing: [allPins(), allPins()],
      pending: null,
      seq: 0,
    };
  }

  private emitBanner(pending: PendingRoll): void {
    const knocked = pending.knocked;
    if (!knocked) return;
    const count = knocked.length;
    const base = {
      count,
      standing: pending.standing.slice(),
      knocked: knocked.slice(),
      by: pending.by,
    };
    if (count === PINS && pending.standing.length === PINS) {
      const rolls = this.state.rolls[pending.by];
      let streak = 1;
      for (let i = rolls.length - 1; i >= 0 && rolls[i] === 10; i -= 1) streak += 1;
      this.events.onBanner?.({ ...base, kind: "strike", streak });
    } else if (count === pending.standing.length && count > 0) {
      this.events.onBanner?.({ ...base, kind: "spare", streak: 0 });
    } else if (count === 0) {
      this.events.onBanner?.({ ...base, kind: pending.gutter ? "gutter" : "miss", streak: 0 });
    } else {
      const remaining = pending.standing.filter((index) => !knocked.includes(index));
      const firstBall = currentFrameRolls(this.state.rolls[pending.by], this.state.frame).length === 0;
      this.events.onBanner?.({
        ...base,
        kind: firstBall && isSplit(remaining) ? "split" : "pins",
        streak: 0,
      });
    }
  }

  private settleRoll(): void {
    const pending = this.state.pending;
    if (!pending || pending.knocked === null) return;
    const by = pending.by;
    const s = this.state;
    s.standing[by] = s.standing[by].filter((index) => !pending.knocked?.includes(index));
    s.rolls[by].push(pending.knocked.length);
    const frameRolls = currentFrameRolls(s.rolls[by], s.frame);
    const done =
      s.frame < 9
        ? frameRolls[0] === 10 || frameRolls.length >= 2
        : frameRolls.length >= tenthAllowed(frameRolls);
    if (done) {
      s.standing[by] = allPins();
      if (s.turn === s.first) {
        s.turn = (1 - s.first) as Side;
        s.phase = "aim";
      } else {
        s.frame += 1;
        if (s.frame >= FRAMES) s.phase = "over";
        else {
          s.turn = s.first;
          s.phase = "aim";
        }
      }
    } else {
      if (s.frame === 9 && s.standing[by].length === 0) s.standing[by] = allPins();
      s.phase = "aim";
    }
    s.pending = null;
    this.sim = null;
    this.accumulator = 0;
    this.steer = 0;
    if (s.phase === "over") this.finishGame();
    this.events.onHud?.();
  }

  private finishGame(): void {
    const s = this.state;
    const score = scoreGame(s.rolls[0]).total;
    const botScore = scoreGame(s.rolls[1]).total;
    const target = this.level.target;
    const won = score >= target;
    const previousBest = this.progress.bestScore;
    const practice = this.practice;
    const best = !practice && !this.assisted && score > previousBest;
    if (!practice) {
      if (!this.assisted) {
        this.progress.bestScore = Math.max(previousBest, score);
        if (won) this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      }
      this.saveProgress();
    }
    this.events.onGameEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      score,
      botScore,
      target,
      best,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      assisted: this.assisted || practice,
    });
  }

  private saveProgress(): void {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      /* storage blocked: progress stays in memory for this session */
    }
  }
}

export function clampLevel(value: number): number {
  const numeric = Number.isFinite(value) ? Math.floor(value) : 1;
  return Math.max(1, Math.min(CAMPAIGN_LEVELS + 999, numeric || 1));
}

export function freshProgress(): BowlingProgress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    bestLevel: 0,
    bestScore: 0,
    muted: false,
    seenHelp: false,
  };
}

export function loadProgress(): BowlingProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<BowlingProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      muted: Boolean(raw.muted),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}
