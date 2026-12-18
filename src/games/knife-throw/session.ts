/*
 * Knife Throw play session: spinning log, knife flight, lives, score, cheats
 * and campaign progress. Rules live in logic.ts; the scene renders this state
 * and forwards input. Progress uses the gamespace.v2 namespace (legacy keys are
 * intentionally ignored).
 */
import {
  AIM_GAP,
  AMBIENT_SPEED,
  FLY_SECONDS,
  LIVES,
  MIN_GAP,
  SLOW_FACTOR,
  canStick,
  clamp,
  largestGap,
  landingAngle,
  predictedLandingAngle,
  preplacedAngles,
  type Direction,
  type KnifeThrowLevelData,
  type StuckKnife,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.knife-throw";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = "lives" | "slow" | "aim" | "ghost";

export interface KnifeThrowProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
}

export interface KnifeThrowResult {
  level: number;
  score: number;
  best: boolean;
  cheated: boolean;
}

export interface KnifeThrowEvents {
  onHud?: () => void;
  onStick?: (angle: number) => void;
  onClash?: (angle: number) => void;
  onClear?: (level: number) => void;
  onResult?: (result: KnifeThrowResult) => void;
}

function freshProgress(): KnifeThrowProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0 };
}

function loadProgress(): KnifeThrowProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<KnifeThrowProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: KnifeThrowProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** "12/100" inside the campaign, "101+" after it. */
export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `${index}+`;
}

/** Campaign state for one Knife Throw run: level, log, knives, lives, score. */
export class KnifeThrowSession {
  levelIndex = 1;
  level: KnifeThrowLevelData = levelConfig(1);
  /** Disc rotation in degrees; stuck knife angles are disc-local. */
  rot = 0;
  dir: Direction = 1;
  speed = 0;
  stuck: StuckKnife[] = [];
  /** Player knives landed on the current level (legacy HUD counter). */
  stuckCount = 0;
  need = 0;
  lives = LIVES;
  score = 0;
  phase: "playing" | "over" = "playing";
  hold = false;
  holdT = 0;
  banner = "";
  flying = false;
  flyT = 0;
  pendingAuto = false;
  cheats: Record<CheatKey, boolean> = { lives: false, slow: false, aim: false, ghost: false };
  cheated = false;

  private nextLevel = -1;
  private progress: KnifeThrowProgress;
  private practice = false;
  private readonly events: KnifeThrowEvents;

  constructor(events: KnifeThrowEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // start() must not emit HUD/result events: the scene's session field is
    // not assigned yet when this constructor runs.
    this.start(this.progress.unlocked);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  /** 0..1 flight progress of the thrown knife. */
  get flyProgress(): number {
    return this.flying ? clamp(this.flyT / FLY_SECONDS, 0, 1) : 0;
  }

  get effectiveSpeed(): number {
    return this.speed * (this.cheats.slow ? SLOW_FACTOR : 1);
  }

  get stuckAngles(): number[] {
    return this.stuck.map((knife) => knife.a);
  }

  /** Starts a fresh run (score and lives reset) at `index`. */
  start(index: number): void {
    this.score = 0;
    this.lives = LIVES;
    // Cheat toggles survive a restart like the legacy game; the run still
    // counts as assisted while any of them is on.
    this.cheated = Object.values(this.cheats).some(Boolean);
    this.practice = false;
    this.loadLevel(index);
  }

  /** Loads one level without touching the run score or lives. */
  loadLevel(index: number): void {
    this.levelIndex = Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.need = this.level.need;
    this.speed = this.level.speed;
    this.dir = this.level.dir;
    this.rot = 0;
    this.stuck = preplacedAngles(this.levelIndex, this.level).map((angle) => ({
      a: angle,
      owner: -1,
    }));
    this.stuckCount = 0;
    this.phase = "playing";
    this.hold = true;
    this.holdT = 1;
    this.banner = this.endless ? `ENDLESS ${this.levelIndex}` : `LEVEL ${this.levelIndex}`;
    this.nextLevel = -1;
    this.flying = false;
    this.flyT = 0;
    this.pendingAuto = false;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.loadLevel(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; clears never unlock or save. */
  cheatJump(index: number): void {
    this.loadLevel(index);
    this.practice = true;
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Cheat: jump to the next level without clearing this one. */
  skipLevel(): void {
    this.cheated = true;
    this.loadLevel(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Cheat: remove every stuck blade (the legacy counter is kept). */
  clearBoard(): void {
    this.cheated = true;
    this.stuck = [];
    this.events.onHud?.();
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    if (key === "aim" && !this.cheats.aim) this.pendingAuto = false;
    this.events.onHud?.();
    return this.cheats[key];
  }

  /** Widest free arc for the hint marker (disc-local degrees). */
  hintGap(): { center: number; size: number } | null {
    return largestGap(this.stuckAngles);
  }

  /** Player pressed throw; the auto-aim cheat waits for a safe moment. */
  submit(): boolean {
    if (this.phase !== "playing" || this.hold || this.flying) return false;
    if (this.cheats.aim && !this.safeNow()) {
      this.pendingAuto = true;
      this.events.onHud?.();
      return false;
    }
    return this.throwKnife();
  }

  throwKnife(): boolean {
    if (this.phase !== "playing" || this.hold || this.flying) return false;
    this.flying = true;
    this.flyT = 0;
    this.events.onHud?.();
    return true;
  }

  /** Advances the log, the flying knife, hold banners and auto-aim. */
  advance(dt: number): void {
    if (this.phase !== "playing") return;
    const step = clamp(dt, 0, 0.05);

    this.rot = (this.rot + this.dir * this.effectiveSpeed * step + 360) % 360;

    if (this.hold) {
      this.holdT -= step;
      if (this.holdT <= 0) {
        if (this.nextLevel > 0) this.loadLevel(this.nextLevel);
        else {
          this.hold = false;
          this.banner = "";
        }
        this.events.onHud?.();
      }
    }

    if (this.flying) {
      this.flyT += step;
      if (this.flyT >= FLY_SECONDS) this.land();
    }

    if (this.pendingAuto && !this.flying && !this.hold && this.safeNow()) {
      this.pendingAuto = false;
      this.throwKnife();
    }
  }

  /** Ambient spin while a run is over (the scene keeps the log alive). */
  ambientSpin(dt: number): void {
    if (this.phase !== "over") return;
    this.rot = (this.rot + AMBIENT_SPEED * clamp(dt, 0, 0.05) + 360) % 360;
  }

  private safeNow(): boolean {
    if (this.cheats.ghost) return true;
    const angles = this.stuckAngles;
    // Prefer the legacy extra clearance, but fall back to the real minimum gap
    // when the log is too full for it - otherwise auto-aim could wait forever.
    const widest = largestGap(angles);
    const clearance = (widest?.size ?? 360) >= AIM_GAP * 2 ? AIM_GAP : MIN_GAP;
    return canStick(
      predictedLandingAngle(this.rot, this.effectiveSpeed, this.dir),
      angles,
      clearance,
    );
  }

  private land(): void {
    const angle = landingAngle(this.rot);
    this.flying = false;
    this.flyT = 0;
    this.pendingAuto = false;
    if (this.cheats.ghost || canStick(angle, this.stuckAngles, MIN_GAP)) {
      this.stuck.push({ a: angle, owner: 0 });
      this.stuckCount += 1;
      this.score += 1;
      this.events.onStick?.(angle);
      if (this.stuckCount >= this.need) this.levelClear();
    } else {
      this.events.onClash?.(angle);
      if (!this.cheats.lives) this.lives = Math.max(0, this.lives - 1);
      if (this.lives <= 0) {
        this.finish();
        return;
      }
    }
    this.events.onHud?.();
  }

  private levelClear(): void {
    if (!this.practice) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(UNLOCKED_CAP, this.levelIndex + 1),
      );
      saveProgress(this.progress);
    }
    if (this.levelIndex === CAMPAIGN_LEVELS) {
      this.banner = "LEVEL 100 CLEAR! ENDLESS UNLOCKED";
      this.holdT = 1.4;
    } else {
      this.banner = `${this.endless ? "ENDLESS " : "LEVEL "}${this.levelIndex} CLEAR`;
      this.holdT = 1.15;
    }
    this.hold = true;
    this.nextLevel = this.levelIndex + 1;
    this.events.onClear?.(this.levelIndex);
  }

  private finish(): void {
    this.phase = "over";
    this.banner = "";
    this.hold = false;
    this.flying = false;
    this.pendingAuto = false;
    let best = false;
    if (!this.cheated && this.score > this.progress.bestScore) {
      this.progress.bestScore = this.score;
      best = true;
    }
    if (!this.practice) saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      score: this.score,
      best,
      cheated: this.cheated,
    });
  }
}
