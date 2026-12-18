/*
 * Cat Crash play session: campaign progress, slingshot lifecycle, ammo, score,
 * cheats and endless progression. Rules and physics live in logic.ts; the
 * Phaser scene renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy catCrashCampaignV1 and
 * catCrashBest keys are intentionally ignored (the migration resets progress).
 */
import {
  type Ammo,
  type BlockState,
  type CatCrashLevel,
  type CatProjectile,
  type CatType,
  type CheatFlags,
  type CheatKey,
  type DogState,
  type ShotAim,
  CAT_KEYS,
  DOG_KINDS,
  GROUND,
  WORLD_W,
  ammoOf,
  boostZip,
  clamp,
  createWorld,
  explode,
  launchCat,
  stepCat,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.cat-crash";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type CatCrashPhase = "aim" | "flight" | "resolve" | "levelend" | "over";

export interface CatCrashProgress {
  schema: number;
  unlocked: number;
  best: number;
}

export interface CatCrashResult {
  level: number;
  name: string;
  cleared: boolean;
  score: number;
  best: number;
  newBest: boolean;
  endless: boolean;
  campaignComplete: boolean;
  dogsLeft: number;
}

export interface CatCrashEvents {
  onHud?: () => void;
  onResult?: (result: CatCrashResult) => void;
  onBlockKilled?: (block: BlockState) => void;
  onDogKilled?: (dog: DogState) => void;
  onExplosion?: (x: number, y: number) => void;
  onStreak?: (cat: CatProjectile) => void;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): CatCrashProgress {
  return { schema: SCHEMA, unlocked: 1, best: 0 };
}

function loadProgress(): CatCrashProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<CatCrashProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: CatCrashProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class CatCrashSession {
  levelIndex = 1;
  level: CatCrashLevel;
  blocks: BlockState[] = [];
  dogs: DogState[] = [];
  ammo: Ammo;
  phase: CatCrashPhase = "aim";
  score = 0;
  cat: CatProjectile | null = null;
  aim: ShotAim = { angle: 45, power: 0.62 };
  selected: CatType = "tabby";
  readonly cheats: CheatFlags = {
    ammo: false,
    onehit: false,
    power: false,
    slow: false,
    arc: false,
  };

  private progress: CatCrashProgress;
  private readonly events: CatCrashEvents;
  private flightTime = 0;
  private resolveTimer = 0;
  private practice = false;

  constructor(events: CatCrashEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    const world = createWorld(this.level);
    this.blocks = world.blocks;
    this.dogs = world.dogs;
    this.ammo = ammoOf(this.level);
    this.selected = this.firstAvailable();
    // The scene's session field is not assigned yet: emit nothing here.
  }

  /* ------------------------------- getters ------------------------------- */

  get best(): number {
    return this.progress.best;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get dogsLeft(): number {
    return this.dogs.filter((dog) => !dog.dead).length;
  }

  get cleared(): boolean {
    return this.dogs.length > 0 && this.dogs.every((dog) => dog.dead);
  }

  get freeAmmo(): boolean {
    return this.cheats.ammo;
  }

  get hasAmmo(): boolean {
    return this.cheats.ammo || CAT_KEYS.some((key) => this.ammo[key] > 0);
  }

  firstAvailable(): CatType {
    return CAT_KEYS.find((key) => this.ammo[key] > 0) ?? "tabby";
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and resets the sling. Emits nothing (constructor-safe). */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    const world = createWorld(this.level);
    this.blocks = world.blocks;
    this.dogs = world.dogs;
    this.ammo = ammoOf(this.level);
    this.phase = "aim";
    this.cat = null;
    this.aim = { angle: 45, power: 0.62 };
    this.flightTime = 0;
    this.resolveTimer = 0;
    this.selected = this.firstAvailable();
    this.practice = false;
  }

  startLevel(index: number): void {
    this.load(index);
    this.events.onHud?.();
  }

  restart(): void {
    this.score = 0;
    this.startLevel(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = 0;
    for (const key of Object.keys(this.cheats) as CheatKey[]) this.cheats[key] = false;
    this.startLevel(1);
  }

  next(): void {
    if (this.phase !== "levelend" && this.phase !== "over") return;
    this.startLevel(this.levelIndex + 1);
  }

  goTo(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > MAX_LEVEL) return false;
    this.startLevel(Math.floor(index));
    return true;
  }

  /** Loads any level for practice; the run never saves progress or a best. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.practice = true;
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  setAim(aim: ShotAim): void {
    if (this.phase !== "aim") return;
    this.aim = {
      angle: clamp(Number(aim.angle) || 45, 2, 88),
      power: clamp(Number(aim.power) || 0.5, 0.12, 1),
    };
    this.events.onHud?.();
  }

  adjustAim(angleDelta: number, powerDelta: number): void {
    this.setAim({ angle: this.aim.angle + angleDelta, power: this.aim.power + powerDelta });
  }

  selectCat(type: CatType): boolean {
    if (this.phase !== "aim") return false;
    if (this.ammo[type] <= 0 && !this.cheats.ammo) return false;
    this.selected = type;
    this.events.onHud?.();
    return true;
  }

  cycleCat(): void {
    const start = CAT_KEYS.indexOf(this.selected);
    for (let offset = 1; offset <= CAT_KEYS.length; offset += 1) {
      const key = CAT_KEYS[(start + offset) % CAT_KEYS.length];
      if (!key) continue;
      if (this.ammo[key] > 0 || this.cheats.ammo) {
        this.selected = key;
        this.events.onHud?.();
        return;
      }
    }
  }

  launch(aim: ShotAim = this.aim, type: CatType = this.selected): boolean {
    if (this.phase !== "aim") return false;
    if (this.ammo[type] <= 0 && !this.cheats.ammo) return false;
    const angle = clamp(Number(aim.angle) || 45, 2, 88);
    const power = clamp(Number(aim.power) || 0.5, 0.12, 1);
    if (!this.cheats.ammo) this.ammo[type] -= 1;
    this.aim = { angle, power };
    this.selected = type;
    this.cat = launchCat(this.aim, type, { power: this.cheats.power });
    this.phase = "flight";
    this.flightTime = 0;
    this.events.onHud?.();
    return true;
  }

  ability(): boolean {
    const cat = this.cat;
    if (this.phase !== "flight" || !cat || cat.used) return false;
    if (cat.type === "zip") {
      boostZip(cat);
      this.events.onStreak?.(cat);
      this.events.onHud?.();
      return true;
    }
    if (cat.type === "boom") {
      cat.used = true;
      const blast = explode(this, cat.x, cat.y);
      this.score += blast.score;
      this.emitKills(blast.killedBlocks, blast.killedDogs);
      this.events.onExplosion?.(cat.x, cat.y);
      this.cat = null;
      this.beginResolve();
      return true;
    }
    return false;
  }

  /* -------------------------------- update -------------------------------- */

  /** Advances flight physics or the short resolve delay. Called every frame. */
  advance(dt: number): void {
    if (this.phase === "flight" && this.cat) {
      const step = Math.min(0.033, Math.max(0, dt)) * (this.cheats.slow ? 0.45 : 1);
      this.flightTime += step;
      const events = stepCat(this.cat, this, step, { onehit: this.cheats.onehit });
      this.score += events.score;
      this.emitKills(events.killedBlocks, events.killedDogs);
      if (events.explosion) {
        this.events.onExplosion?.(events.explosion.x, events.explosion.y);
        this.cat = null;
        this.beginResolve();
        return;
      }
      const cat = this.cat;
      const speed = Math.hypot(cat.vx, cat.vy);
      if (
        (speed < 60 && cat.y >= GROUND - cat.r - 1) ||
        this.flightTime > 9 ||
        cat.x < -40 ||
        cat.x > WORLD_W + 40
      ) {
        this.beginResolve();
      }
      return;
    }
    if (this.phase === "resolve") {
      this.resolveTimer -= dt;
      if (this.resolveTimer <= 0) this.resolveTurn();
    }
  }

  private beginResolve(): void {
    if (this.phase !== "flight") return;
    this.phase = "resolve";
    this.resolveTimer = 0.55;
    this.events.onHud?.();
  }

  private resolveTurn(): void {
    this.cat = null;
    if (this.cleared || !this.hasAmmo) {
      this.finishLevel(this.cleared);
      return;
    }
    this.phase = "aim";
    this.aim = { angle: 45, power: 0.62 };
    this.selected = this.firstAvailable();
    this.events.onHud?.();
  }

  private finishLevel(cleared: boolean): void {
    const clearedLevel = this.levelIndex;
    this.phase = cleared ? "levelend" : "over";
    this.cat = null;
    if (cleared) {
      this.score += 1000;
      this.score += 250 * CAT_KEYS.reduce((total, key) => total + this.ammo[key], 0);
    }
    const previousBest = this.progress.best;
    if (!this.practice) {
      if (cleared && clearedLevel + 1 > this.progress.unlocked) {
        this.progress.unlocked = clearedLevel + 1;
      }
      if (this.score > this.progress.best) this.progress.best = this.score;
      saveProgress(this.progress);
    }

    const result: CatCrashResult = {
      level: clearedLevel,
      name: this.level.name,
      cleared,
      score: this.score,
      best: this.progress.best,
      newBest: !this.practice && this.score > previousBest,
      endless: clearedLevel > CAMPAIGN_LEVELS,
      campaignComplete: cleared && !this.practice && clearedLevel === CAMPAIGN_LEVELS,
      dogsLeft: this.dogsLeft,
    };
    this.events.onHud?.();
    this.events.onResult?.(result);
  }

  private emitKills(blocks: readonly BlockState[], dogs: readonly DogState[]): void {
    for (const block of blocks) this.events.onBlockKilled?.(block);
    for (const dog of dogs) this.events.onDogKilled?.(dog);
    if (blocks.length > 0 || dogs.length > 0) this.events.onHud?.();
  }

  /* -------------------------------- cheats -------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }

  addAmmo(): void {
    for (const key of CAT_KEYS) this.ammo[key] += 1;
    this.events.onHud?.();
  }

  cheatClear(): void {
    if (this.phase !== "aim") return;
    for (const dog of this.dogs) {
      if (dog.dead) continue;
      dog.dead = true;
      dog.hp = 0;
      this.score += DOG_KINDS[dog.kind].score;
      this.events.onDogKilled?.(dog);
    }
    this.finishLevel(true);
  }

  cheatSkip(): void {
    if (this.phase !== "aim") return;
    this.finishLevel(false);
  }
}
