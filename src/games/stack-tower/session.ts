/*
 * Stack Tower play session: tower state, turn timing, bot, cheats, campaign
 * progress and best score. Rules stay in logic.ts; the scene only renders
 * this state and forwards input.
 */
import {
  BLOCK_H,
  type Block,
  type DropEvent,
  PAD,
  type Seat,
  type Spawn,
  VIEW_W,
  clamp,
  gauss,
  movingX as computeMovingX,
  resolveDrop,
  speedAt,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

export { BLOCK_H, PAD, VIEW_W };

const STORAGE_KEY = "gamespace.v2.stack-tower";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = "slow" | "freeze" | "auto" | "wide" | "guide";
export type DropOutcome = "none" | "perfect" | "cut" | "miss";
export type RoundReason = "target" | "miss" | "cheat";

export interface StackTowerProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface StackTowerResult {
  level: number;
  won: boolean;
  winner: Seat;
  reason: RoundReason;
  drops: number;
  target: number;
  scores: [number, number];
  perfects: [number, number];
  cheated: boolean;
  best: boolean;
  campaignComplete: boolean;
}

export interface StackTowerEvents {
  onHud?: () => void;
  onResult?: (result: StackTowerResult) => void;
}

export interface StackTowerDeps {
  now?: () => number;
  random?: () => number;
}

interface BotPlan {
  target: number;
  readyAt: number;
  prevX: number | null;
}

interface ProgressUpdate {
  progress: StackTowerProgress;
  best: boolean;
}

function freshProgress(): StackTowerProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): StackTowerProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<StackTowerProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: StackTowerProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/**
 * Pure progress bookkeeping for one finished round: best score always counts
 * (unless cheated), campaign unlock only on a target win by the player.
 */
export function updateProgress(
  progress: StackTowerProgress,
  round: { level: number; score: number; won: boolean; reason: RoundReason; cheated: boolean },
): ProgressUpdate {
  if (round.cheated) return { progress, best: false };
  const next: StackTowerProgress = { ...progress };
  let best = false;
  if (round.score > next.bestScore) {
    next.bestScore = round.score;
    best = true;
  }
  if (round.won && round.reason === "target") {
    next.unlocked = Math.max(next.unlocked, Math.min(round.level + 1, UNLOCKED_CAP));
    next.bestLevel = Math.max(next.bestLevel, round.level);
  }
  return { progress: next, best };
}

/** Campaign state for one Stack Tower duel: tower, turn, bot, cheats. */
export class StackTowerSession {
  levelIndex = 1;
  level = levelConfig(1);
  blocks: Block[] = [];
  spawn: Spawn | null = null;
  turnStartedAt = 0;
  turn: Seat = 0;
  phase: "playing" | "over" = "playing";
  scores: [number, number] = [0, 0];
  perfects: [number, number] = [0, 0];
  streaks: [number, number] = [0, 0];
  drops = 0;
  lastEvent: DropEvent | null = null;
  result: { winner: Seat; reason: RoundReason } | null = null;
  cheats: Record<CheatKey, boolean> = { slow: false, freeze: false, auto: false, wide: false, guide: false };
  cheated = false;

  private progress: StackTowerProgress;
  private readonly events: StackTowerEvents;
  private readonly clock: () => number;
  private readonly random: () => number;
  private botPlan: BotPlan | null = null;
  private freezeAt: number | null = null;
  private cheatFrozenAt: number | null = null;

  constructor(events: StackTowerEvents = {}, deps: StackTowerDeps = {}) {
    this.events = events;
    this.clock = deps.now ?? (() => performance.now());
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked);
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

  get previousBlock(): Block {
    return this.blocks[this.blocks.length - 1] ?? { x: 0, w: 0, by: -1, perfect: false };
  }

  get slowFactor(): number {
    return this.cheats.slow ? 0.5 : 1;
  }

  get isFrozen(): boolean {
    return this.freezeAt !== null || this.cheatFrozenAt !== null;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  /** Current effective time: frozen by a dialog/pause or the freeze cheat. */
  now(): number {
    if (this.freezeAt !== null) return this.freezeAt;
    if (this.cheatFrozenAt !== null) return this.cheatFrozenAt;
    return this.clock();
  }

  /** Current moving-block left edge. */
  get movingX(): number {
    if (!this.spawn) return 0;
    return computeMovingX(this.spawn, this.turnStartedAt, this.now(), this.slowFactor);
  }

  /** Loads a level and starts a fresh round. Emits nothing so callers sync once. */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.blocks = [
      {
        x: VIEW_W / 2 - this.level.baseW / 2,
        w: this.level.baseW,
        by: -1,
        perfect: false,
      },
    ];
    this.spawn = null;
    this.turn = this.random() < 0.5 ? 0 : 1;
    this.phase = "playing";
    this.scores = [0, 0];
    this.perfects = [0, 0];
    this.streaks = [0, 0];
    this.drops = 0;
    this.lastEvent = null;
    this.result = null;
    this.cheats = { slow: false, freeze: false, auto: false, wide: false, guide: false };
    this.cheated = false;
    this.botPlan = null;
    this.freezeAt = null;
    this.cheatFrozenAt = null;
    this.spawnFor();
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
  }

  canNavigate(index: number): boolean {
    if (index < 1) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
  }

  /** Loads any level for practice; the round never saves progress or best score. */
  cheatGoTo(index: number): void {
    this.load(index);
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Freezes/unfreezes the clock for pause overlays and open dialogs. */
  setFrozen(frozen: boolean): void {
    if (frozen) {
      if (this.freezeAt === null) this.freezeAt = this.clock();
      return;
    }
    if (this.freezeAt === null) return;
    this.shiftTime(this.clock() - this.freezeAt);
    this.freezeAt = null;
  }

  /**
   * Drops the moving block for the player. `atX` overrides the moving
   * position (the legacy action carried x; used by tests and replays).
   */
  playerDrop(atX?: number): DropOutcome {
    if (this.phase !== "playing" || this.turn !== 0 || this.isFrozen) return "none";
    let x = atX ?? this.movingX;
    if (atX === undefined && this.cheats.auto) x = this.previousBlock.x;
    return this.applyDrop(0, x);
  }

  /** Advances the bot; call once per frame while the round is running. */
  botStep(): void {
    if (this.phase !== "playing" || this.turn !== 1 || this.isFrozen || !this.spawn) return;
    if (!this.botPlan) this.planBot();
    const plan = this.botPlan;
    if (!plan) return;
    const x = this.movingX;
    if (this.now() >= plan.readyAt && plan.prevX !== null && (plan.prevX - plan.target) * (x - plan.target) <= 0) {
      this.botPlan = null;
      this.applyDrop(1, x);
      return;
    }
    plan.prevX = x;
  }

  toggleCheat(key: CheatKey): boolean {
    return this.setCheat(key, !this.cheats[key]);
  }

  setCheat(key: CheatKey, on: boolean): boolean {
    if (key === "slow") {
      const oldFactor = this.slowFactor;
      const newFactor = on ? 0.5 : 1;
      if (oldFactor !== newFactor && this.spawn) {
        const now = this.clock();
        this.turnStartedAt = Math.round(now - ((now - this.turnStartedAt) * oldFactor) / newFactor);
      }
    } else if (key === "freeze") {
      if (on && this.cheatFrozenAt === null) {
        this.cheatFrozenAt = this.clock();
      } else if (!on && this.cheatFrozenAt !== null) {
        this.shiftTime(this.clock() - this.cheatFrozenAt);
        this.cheatFrozenAt = null;
      }
    }
    this.cheats[key] = on;
    if (on) this.cheated = true;
    this.events.onHud?.();
    return on;
  }

  /** Instantly finishes the tower up to the target (cheat). */
  cheatWin(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    while (this.drops < this.level.target) {
      const prev = this.previousBlock;
      this.blocks.push({ x: prev.x, w: prev.w, perfect: true, by: 0 });
      this.drops += 1;
    }
    this.spawn = null;
    this.phase = "over";
    this.result = { winner: 0, reason: "cheat" };
    this.finishRound(0, "cheat");
  }

  private spawnFor(): void {
    const prev = this.previousBlock;
    this.spawn = {
      side: this.blocks.length % 2 === 1 ? "L" : "R",
      w: prev.w,
      speed: speedAt(this.level, this.drops),
    };
    this.turnStartedAt = this.now();
    this.botPlan = null;
    if (this.turn === 1) this.planBot();
  }

  private planBot(): void {
    if (!this.spawn) return;
    const prev = this.previousBlock;
    const skill = this.level.botSkill;
    const sigma = (1 - skill) * prev.w * 0.5 + this.spawn.speed * 0.03;
    const target = clamp(prev.x + gauss(this.random) * sigma, PAD, VIEW_W - PAD - this.spawn.w);
    this.botPlan = {
      target,
      readyAt: this.now() + 350 + this.random() * 550,
      prevX: null,
    };
  }

  private applyDrop(seat: Seat, x: number): DropOutcome {
    const prev = this.previousBlock;
    const spawn = this.spawn;
    if (!spawn || this.phase !== "playing") return "none";
    const w = spawn.w;
    const effective = this.cheats.wide ? { tol: this.level.tol, minW: 2 } : this.level;
    let landed = resolveDrop(effective, prev, x, w);

    if (!landed) {
      this.lastEvent = {
        type: "miss",
        x,
        w,
        kept: null,
        row: this.blocks.length,
        by: seat,
        at: this.clock(),
      };
      this.spawn = null;
      this.phase = "over";
      const winner = (1 - seat) as Seat;
      this.result = { winner, reason: "miss" };
      this.finishRound(winner, "miss");
      return "miss";
    }

    const outcome: DropOutcome = landed.perfect ? "perfect" : "cut";
    if (landed.perfect) {
      this.perfects[seat] += 1;
      this.streaks[seat] += 1;
      this.scores[seat] += 50;
      if (this.level.regen > 0 && this.streaks[seat] % 3 === 0 && landed.w < this.level.baseW) {
        const grow = Math.min(this.level.regen, this.level.baseW - landed.w);
        landed = {
          ...landed,
          x: clamp(landed.x - grow / 2, PAD, VIEW_W - PAD - landed.w - grow),
          w: landed.w + grow,
        };
      }
    } else {
      this.streaks[seat] = 0;
    }

    if (this.cheats.wide && landed.w < 60) {
      const center = landed.x + landed.w / 2;
      landed = { ...landed, w: 60, x: clamp(center - 30, PAD, VIEW_W - PAD - 60) };
    }

    this.scores[seat] += 10 + Math.round(landed.w / 10);
    this.blocks.push({ x: landed.x, w: landed.w, perfect: landed.perfect, by: seat });
    this.drops += 1;
    this.lastEvent = {
      type: landed.perfect ? "perfect" : "cut",
      x,
      w,
      kept: { x: landed.x, w: landed.w },
      row: this.blocks.length - 1,
      by: seat,
      at: this.clock(),
    };

    if (this.drops >= this.level.target) {
      this.spawn = null;
      this.phase = "over";
      this.result = { winner: seat, reason: "target" };
      this.finishRound(seat, "target");
    } else {
      this.turn = (1 - this.turn) as Seat;
      this.spawnFor();
      this.events.onHud?.();
    }
    return outcome;
  }

  private finishRound(winner: Seat, reason: RoundReason): void {
    const won = winner === 0;
    const update = updateProgress(this.progress, {
      level: this.levelIndex,
      score: this.scores[0],
      won,
      reason,
      cheated: this.cheated,
    });
    this.progress = update.progress;
    if (!this.cheated) saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      winner,
      reason,
      drops: this.drops,
      target: this.level.target,
      scores: [this.scores[0], this.scores[1]],
      perfects: [this.perfects[0], this.perfects[1]],
      cheated: this.cheated,
      best: update.best,
      campaignComplete: won && reason === "target" && this.levelIndex >= CAMPAIGN_LEVELS && !this.cheated,
    });
  }

  /** Moves turn/bot clocks forward when a pause or dialog releases the game. */
  private shiftTime(delta: number): void {
    if (delta === 0) return;
    if (this.spawn) this.turnStartedAt += delta;
    if (this.botPlan) this.botPlan.readyAt += delta;
    if (this.freezeAt !== null) this.freezeAt += delta;
    if (this.cheatFrozenAt !== null) this.cheatFrozenAt += delta;
  }
}
