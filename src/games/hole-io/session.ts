/*
 * Hole.io play session: campaign progress, cheats, local input and the
 * player's best score. Rules live in logic.ts; the scene renders this state
 * and forwards input. No Phaser, no DOM, so the loop is testable headlessly.
 */
import {
  type HoleInput,
  type HoleIoLevel,
  type HoleIoState,
  type Point,
  IDLE_INPUT,
  SEAT_NAMES,
  clamp,
  newGame,
  radiusFor,
  rankHoles,
  stepGame,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.hole-io";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = "speed" | "size" | "any" | "freeze" | "slow";

export const CHEAT_KEYS: readonly CheatKey[] = ["speed", "size", "any", "freeze", "slow"];

export const CHEAT_LABELS: Record<CheatKey, string> = {
  speed: "Double speed",
  size: "Giant hole",
  any: "Swallow anything",
  freeze: "Freeze rivals",
  slow: "Slow clock",
};

export const CHEAT_DESCRIPTIONS: Record<CheatKey, string> = {
  speed: "Moves your hole at twice the normal speed.",
  size: "Keeps your hole at least 120 units wide.",
  any: "Swallows every object regardless of size.",
  freeze: "Stops the rival holes from moving.",
  slow: "Makes the level clock run at a quarter speed.",
};

export interface HoleIoResult {
  level: number;
  title: string;
  reason: string;
  won: boolean;
  score: number;
  target: number;
  wave: number;
  rank: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface HoleIoEvents {
  onHud?: () => void;
  onResult?: (result: HoleIoResult) => void;
  onWave?: (wave: number, bonusMs: number) => void;
  onToast?: (message: string) => void;
}

interface HoleIoProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  current: number;
}

function freshProgress(): HoleIoProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, current: 1 };
}

function loadProgress(): HoleIoProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<HoleIoProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      current: Math.max(1, Math.floor(Number(raw.current) || 1)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: HoleIoProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class HoleIoSession {
  levelIndex = 1;
  level: HoleIoLevel = levelConfig(1);
  game: HoleIoState | null = null;
  phase: "playing" | "over" = "playing";
  lastResult: HoleIoResult | null = null;
  readonly cheatState: Record<CheatKey, boolean> = { speed: false, size: false, any: false, freeze: false, slow: false };

  private readonly events: HoleIoEvents;
  private progress: HoleIoProgress;
  private input: HoleInput = { ...IDLE_INPUT };
  private frozen = false;
  private cheated = false;
  private practice = false;
  private hudClock = 0;
  private headStartPending = true;

  constructor(events: HoleIoEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.begin(Math.min(this.progress.current, this.progress.unlocked));
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get score(): number {
    return this.game?.holes[0]?.score ?? 0;
  }

  get size(): number {
    return Math.round(this.game?.holes[0]?.r ?? 0);
  }

  get wave(): number {
    return this.game?.wave ?? 1;
  }

  get target(): number {
    return this.level.target;
  }

  get rank(): number {
    const holes = this.game?.holes ?? [];
    return rankHoles(holes).indexOf(0) + 1;
  }

  /** Whole seconds left, rounded up like the legacy HUD. */
  get timeLeft(): number {
    return Math.max(0, Math.ceil((this.game?.timeLeft ?? 0) / 1000));
  }

  get targetPoint(): Point | null {
    if (!this.input.hasTarget) return null;
    return { x: this.input.tx, y: this.input.ty };
  }

  canNavigate(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  start(index: number): void {
    this.begin(index);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.begin(1);
    this.events.onHud?.();
  }

  next(): void {
    const next = this.levelIndex + 1;
    this.start(this.canNavigate(next) ? next : this.levelIndex);
  }

  previous(): void {
    if (this.canNavigate(this.levelIndex - 1)) this.start(this.levelIndex - 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.begin(index, true);
    this.events.onHud?.();
  }

  setDirection(dx: number, dy: number): void {
    const x = clamp(dx, -1, 1);
    const y = clamp(dy, -1, 1);
    this.input.dx = x;
    this.input.dy = y;
    if (x !== 0 || y !== 0) this.input.hasTarget = false;
  }

  setTarget(x: number, y: number): void {
    this.input.tx = x;
    this.input.ty = y;
    this.input.hasTarget = true;
    this.input.dx = 0;
    this.input.dy = 0;
  }

  clearTarget(): void {
    this.input.hasTarget = false;
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  update(dtSeconds: number): void {
    const g = this.game;
    if (!g || this.frozen || this.phase !== "playing") return;
    const dt = Math.min(0.05, Math.max(0, dtSeconds));
    if (dt <= 0) return;

    const events = stepGame(g, dt, this.input, this.cheatState);

    if (this.headStartPending) {
      this.headStartPending = false;
      if (g.headStart.ms > 0) {
        const first = g.headStart.first;
        this.events.onToast?.(first === 0 ? "You start first!" : `${SEAT_NAMES[first] ?? "A rival"} starts first`);
      }
    }
    if (events.waveUp) this.events.onWave?.(g.wave, events.waveBonusMs);
    if (events.over) {
      this.finish(events.cleared);
      return;
    }

    this.hudClock += dt;
    if (this.hudClock >= 0.12) {
      this.hudClock = 0;
      this.events.onHud?.();
    }
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheatState[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheatState[key];
    this.cheatState[key] = on;
    if (on) this.cheated = true;
    this.events.onHud?.();
    return on;
  }

  disableCheats(): void {
    for (const key of CHEAT_KEYS) this.cheatState[key] = false;
    this.events.onHud?.();
  }

  addPoints(): void {
    const g = this.game;
    if (!g || this.phase !== "playing") return;
    const me = g.holes[0];
    if (!me) return;
    me.score += 500;
    me.r = radiusFor(me.score);
    this.cheated = true;
    this.events.onHud?.();
  }

  private begin(index: number, practice = false): void {
    const wanted = Math.max(1, Math.floor(index) || 1);
    const level = practice ? wanted : Math.max(1, Math.min(this.progress.unlocked, wanted));
    this.levelIndex = level;
    if (!practice) {
      this.progress.current = level;
      saveProgress(this.progress);
    }

    this.level = levelConfig(level);
    this.game = newGame(this.level.seed, { level: this.level, levelNumber: level });
    this.input = { ...IDLE_INPUT };
    for (const key of CHEAT_KEYS) this.cheatState[key] = false;
    this.cheated = false;
    this.practice = practice;
    this.phase = "playing";
    this.lastResult = null;
    this.hudClock = 0;
    this.headStartPending = true;
  }

  private finish(won: boolean): void {
    const g = this.game;
    if (!g) return;
    this.phase = "over";

    const score = this.score;
    const ranking = rankHoles(g.holes);
    const rank = ranking.indexOf(0) + 1;
    const best = !this.cheated && !this.practice && score > this.progress.bestScore;

    if (!this.cheated && !this.practice) {
      if (won) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(UNLOCKED_CAP, this.levelIndex + 1),
        );
      }
      if (score > this.progress.bestScore) this.progress.bestScore = score;
    }
    if (!this.practice) saveProgress(this.progress);

    const endless = this.levelIndex > CAMPAIGN_LEVELS;
    const title = won
      ? endless
        ? `Endless ${this.levelIndex - CAMPAIGN_LEVELS} cleared!`
        : this.levelIndex === CAMPAIGN_LEVELS
          ? "Level 100 cleared!"
          : `Level ${this.levelIndex} cleared!`
      : endless
        ? `Endless ${this.levelIndex - CAMPAIGN_LEVELS} failed`
        : `Level ${this.levelIndex} failed`;

    const result: HoleIoResult = {
      level: this.levelIndex,
      title,
      reason:
        `Score ${score} / target ${this.level.target} \u00b7 Wave ${g.wave} \u00b7 Rank #${rank}/4` +
        (this.cheated ? " \u00b7 cheat" : ""),
      won,
      score,
      target: this.level.target,
      wave: g.wave,
      rank,
      best,
      cheated: this.cheated || this.practice,
      endless,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onResult?.(result);
  }
}
