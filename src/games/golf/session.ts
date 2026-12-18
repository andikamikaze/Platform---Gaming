/*
 * Golf campaign session: level flow, stroke accounting, cheats and
 * progress. Rules/physics live in logic.ts; this file is the play state around
 * them. Progress uses the gamespace.v2 namespace (legacy keys are ignored).
 */
import {
  STROKE_CAP,
  clamp,
  createBall,
  planShots,
  shotSpeed,
  stepBall,
  type BallState,
  type GolfLevelData,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

export const STORAGE_KEY = "gamespace.v2.golf";
const SCHEMA = 1;
const FIXED_STEP = 0.016;

export type GolfPhase = "aim" | "roll" | "done";

export interface GolfCheats {
  noCap: boolean;
  noPenalty: boolean;
  maxPower: boolean;
}

export type GolfCheatKey = keyof GolfCheats;

export interface GolfResult {
  level: number;
  name: string;
  cleared: boolean;
  beatAi: boolean;
  strokes: number;
  par: number;
  target: number;
  rivalName: string;
  rivalTarget: number;
  cupR: number;
  windX: number;
  windY: number;
  friction: number;
  best: boolean;
  campaignComplete: boolean;
  assisted: boolean;
}

export interface GolfEvents {
  onHud?: () => void;
  onLevelEnd?: (result: GolfResult) => void;
}

export interface GolfProgress {
  schema: number;
  unlocked: number;
  best: Record<string, number>;
  seenHelp: boolean;
}

export class GolfSession {
  levelIndex = 1;
  level: GolfLevelData = levelConfig(1);
  ball: BallState = createBall(this.level.hole, this.level.arena);
  phase: GolfPhase = "aim";
  strokes = 0;
  aimAngle = 0;
  power = 0;
  charging = false;
  cheats: GolfCheats = { noCap: false, noPenalty: false, maxPower: false };
  message = "";
  assisted = false;

  private chargePhase = 0;
  private accumulator = 0;
  private shotStart = { x: 0, y: 0 };
  private bestThisLevel = false;
  private practice = false;
  private progress: GolfProgress;
  private readonly events: GolfEvents;

  constructor(events: GolfEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // loadLevel must not emit: the scene is not assigned yet.
    this.loadLevel(this.progress.unlocked);
  }

  get best(): number | null {
    const value = this.progress.best[String(this.levelIndex)];
    return value !== undefined && value > 0 ? value : null;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canAim(): boolean {
    return this.phase === "aim" && !this.ball.holed;
  }

  get modeLabel(): string {
    if (this.phase === "roll") return "Roll";
    if (this.phase === "done") return "Done";
    return this.charging ? `Charge ${Math.round(this.power * 100)}%` : "Aim";
  }

  loadLevel(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.ball = createBall(this.level.hole, this.level.arena);
    this.strokes = 0;
    this.power = 0;
    this.chargePhase = 0;
    this.charging = false;
    this.accumulator = 0;
    this.phase = "aim";
    this.assisted = false;
    this.bestThisLevel = false;
    this.practice = false;
    const { tee, cup } = this.level.hole;
    this.aimAngle = ((Math.atan2(cup.y - tee.y, cup.x - tee.x) * 180) / Math.PI + 360) % 360;
    const ai = this.level.ai;
    this.message = `Level ${this.levelIndex}: ${this.level.name}. Par ${this.level.par}, target ${this.level.targetStrokes}. Rival ${ai.name} aims for ${ai.target}.`;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.loadLevel(index);
    this.practice = true;
    this.events.onHud?.();
  }

  restart(): void {
    this.loadLevel(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    this.saveProgress();
    this.loadLevel(1);
    this.events.onHud?.();
  }

  next(): void {
    this.loadLevel(this.levelIndex + 1);
    this.events.onHud?.();
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    this.saveProgress();
  }

  setAim(degrees: number): void {
    if (!Number.isFinite(degrees)) return;
    this.aimAngle = ((degrees % 360) + 360) % 360;
  }

  adjustAim(delta: number): void {
    this.setAim(this.aimAngle + delta);
  }

  adjustPower(delta: number): void {
    if (this.charging) return;
    this.power = clamp(this.power + delta, 0, 1);
  }

  startCharge(): void {
    if (!this.canAim || this.charging) return;
    this.charging = true;
    this.chargePhase = 0;
    this.power = 0;
  }

  releaseCharge(): boolean {
    if (!this.charging) return false;
    this.charging = false;
    if (!this.canAim) return false;
    return this.putt();
  }

  putt(): boolean {
    if (!this.canAim) return false;
    this.strokes += 1;
    this.shotStart = { x: this.ball.x, y: this.ball.y };
    const speed = shotSpeed(this.cheats.maxPower ? 1 : this.power);
    const angle = (this.aimAngle * Math.PI) / 180;
    this.ball.vx = Math.cos(angle) * speed;
    this.ball.vy = Math.sin(angle) * speed;
    this.power = 0;
    this.chargePhase = 0;
    this.phase = "roll";
    this.accumulator = 0;
    this.message = "Rolling...";
    this.events.onHud?.();
    return true;
  }

  /** One-shot aim assist from the campaign planner. */
  hint(): boolean {
    if (!this.canAim) return false;
    const plan = planShots(this.level);
    const shot = plan?.[0];
    if (!plan || !shot) {
      const { cup } = this.level.hole;
      this.setAim((Math.atan2(cup.y - this.ball.y, cup.x - this.ball.x) * 180) / Math.PI);
      this.message = "Hint: aim at the cup.";
      return false;
    }
    this.setAim(shot.angle);
    this.power = clamp(shot.power, 0.05, 1);
    this.assisted = true;
    this.message = `Hint: ${Math.round(shot.angle)}° at ${Math.round(shot.power * 100)}% power.`;
    return true;
  }

  toggleCheat(key: GolfCheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }

  /** Cheat: mark the level cleared and move on. */
  cheatSkip(): void {
    if (this.phase === "done") return;
    this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
    const best = this.best;
    if (best === null || this.strokes < best) {
      this.progress.best[String(this.levelIndex)] = this.strokes || 1;
    }
    this.saveProgress();
    this.next();
  }

  /** Cheat: drop the current ball in the cup. */
  cheatSink(): boolean {
    if (this.phase === "done" || this.ball.holed) return false;
    this.ball.holed = true;
    this.onCup();
    return true;
  }

  /** Cheat: reset the stroke counter for this level. */
  cheatReset(): void {
    this.strokes = 0;
    this.events.onHud?.();
  }

  /**
   * Advances charging or rolling. Called from the scene's update loop only:
   * everything here is DOM-free.
   */
  advance(dtReal: number): void {
    const dt = clamp(dtReal, 0, 0.05);
    if (this.phase === "aim") {
      if (this.charging) {
        this.chargePhase += dt / 0.85;
        const pp = this.chargePhase % 2;
        this.power = pp < 1 ? pp : 2 - pp;
      }
      return;
    }
    if (this.phase !== "roll") return;
    this.accumulator += dt;
    while (this.accumulator >= FIXED_STEP) {
      this.accumulator -= FIXED_STEP;
      const event = stepBall(this.ball, FIXED_STEP * 1000);
      if (event === "water") {
        this.onWater();
        return;
      }
      if (event === "cup") {
        this.onCup();
        return;
      }
      if (this.ball.vx === 0 && this.ball.vy === 0) {
        this.onStopped();
        return;
      }
    }
  }

  /* ------------------------------- internals ------------------------------- */

  private onWater(): void {
    if (!this.cheats.noPenalty) this.strokes += 1;
    this.message = this.cheats.noPenalty
      ? "Splash! No penalty (cheat) - ball back at the last spot."
      : "Splash! One stroke penalty - ball back at the last spot.";
    this.ball.x = this.shotStart.x;
    this.ball.y = this.shotStart.y;
    this.ball.vx = 0;
    this.ball.vy = 0;
    if (!this.cheats.noCap && this.strokes >= STROKE_CAP && !this.ball.holed) {
      this.capOut();
      return;
    }
    this.phase = "aim";
    this.events.onHud?.();
  }

  private onStopped(): void {
    if (!this.cheats.noCap && this.strokes >= STROKE_CAP) {
      this.capOut();
      return;
    }
    this.phase = "aim";
    this.message = `Stroke ${this.strokes} done. Line up the next one.`;
    this.events.onHud?.();
  }

  private onCup(): void {
    const cleared = this.strokes <= this.level.targetStrokes;
    const beatAi = this.strokes <= this.level.ai.target;
    if (cleared) {
      if (!this.practice) {
        const best = this.best;
        if (this.strokes > 0 && (best === null || this.strokes < best)) {
          this.progress.best[String(this.levelIndex)] = this.strokes;
          this.bestThisLevel = true;
        }
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.saveProgress();
      }
      this.message = `In the cup! Level ${this.levelIndex} cleared in ${this.strokes} stroke${this.strokes === 1 ? "" : "s"} (par ${this.level.par}).`;
    } else {
      this.message = `Holed in ${this.strokes}, but target was ${this.level.targetStrokes}. Try again.`;
    }
    this.finish(cleared, beatAi);
  }

  private capOut(): void {
    this.message = `Stroke cap of ${STROKE_CAP} reached on level ${this.levelIndex} - challenge failed.`;
    this.finish(false, false);
  }

  private finish(cleared: boolean, beatAi: boolean): void {
    this.phase = "done";
    this.charging = false;
    this.events.onHud?.();
    this.events.onLevelEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      cleared,
      beatAi,
      strokes: this.strokes,
      par: this.level.par,
      target: this.level.targetStrokes,
      rivalName: this.level.ai.name,
      rivalTarget: this.level.ai.target,
      cupR: this.level.arena.cupR,
      windX: this.level.arena.windX,
      windY: this.level.arena.windY,
      friction: this.level.arena.frictionMult,
      best: this.bestThisLevel,
      campaignComplete: cleared && this.levelIndex === CAMPAIGN_LEVELS,
      assisted: this.assisted,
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

export function freshProgress(): GolfProgress {
  return { schema: SCHEMA, unlocked: 1, best: {}, seenHelp: false };
}

export function loadProgress(): GolfProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<GolfProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, value] of Object.entries(raw.best)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > 0) best[key] = Math.floor(numeric);
      }
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      best,
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}
