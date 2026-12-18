/*
 * Clash Smash play session: campaign progress, run lifecycle, hint and cheats.
 * Rules/combat live in logic.ts; the Phaser scene renders this state and
 * forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy clashSmashCampaign_v2,
 * clashSmashSave_v1 and clashSmashBest keys are intentionally ignored (the
 * migration resets progress).
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  type ClashLevel,
  type RandomFn,
  type RunState,
  beginDash,
  cheatHeal,
  cheatKillAll,
  clampLevel,
  createRun,
  finishRun,
  stepRun,
  useShockwave,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.clash-smash";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface ClashProgress {
  schema: number;
  /** Current campaign level (resumes at the next unplayed level after a win). */
  level: number;
  /** Highest level reached. */
  bestLevel: number;
  bestScore: number;
  /** Stars per campaign level (1-3). */
  stars: Record<number, number>;
  coins: number;
  gems: number;
  /** Kept from the legacy save shape; no upgrade shop exists yet. */
  upHp: number;
  upDmg: number;
}

export interface ClashResult {
  level: number;
  name: string;
  won: boolean;
  stars: number;
  score: number;
  coins: number;
  time: number;
  timeTarget: number;
  hpRatio: number;
  bestScore: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface ClashSessionEvents {
  onHud?: () => void;
  onEnd?: (result: ClashResult) => void;
}

export interface ClashSessionDeps {
  random?: RandomFn;
}

function freshProgress(): ClashProgress {
  return {
    schema: SCHEMA,
    level: 1,
    bestLevel: 1,
    bestScore: 0,
    stars: {},
    coins: 0,
    gems: 0,
    upHp: 0,
    upDmg: 0,
  };
}

function loadProgress(): ClashProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<ClashProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const stars: Record<number, number> = {};
    if (raw.stars && typeof raw.stars === "object") {
      for (const [key, value] of Object.entries(raw.stars)) {
        const index = Number(key);
        if (Number.isInteger(index) && index >= 1) stars[index] = Math.max(0, Math.min(3, Math.floor(Number(value) || 0)));
      }
    }
    return {
      schema: SCHEMA,
      level: Math.min(MAX_LEVEL, clampLevel(Number(raw.level) || 1)),
      bestLevel: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      stars,
      coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
      gems: Math.max(0, Math.floor(Number(raw.gems) || 0)),
      upHp: Math.max(0, Math.min(5, Math.floor(Number(raw.upHp) || 0))),
      upDmg: Math.max(0, Math.min(5, Math.floor(Number(raw.upDmg) || 0))),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ClashProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class ClashSession {
  levelIndex: number;
  level: ClashLevel;
  run: RunState;
  hintOn = false;

  private progress: ClashProgress;
  private readonly events: ClashSessionEvents;
  private readonly random: RandomFn;
  private tallied = false;
  private practice = false;
  /** Legacy god toggle lived on the DOM and survived stage changes. */
  private godMode = false;

  constructor(events: ClashSessionEvents = {}, deps: ClashSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    // No events are emitted here: the scene's session field is not assigned yet.
    this.run = this.createRun();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get coins(): number {
    return this.progress.coins;
  }

  get gems(): number {
    return this.progress.gems;
  }

  get totalStars(): number {
    return Object.values(this.progress.stars).reduce((sum, value) => sum + value, 0);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  get isOver(): boolean {
    return this.run.phase !== "play";
  }

  starsFor(level: number): number {
    return this.progress.stars[level] ?? 0;
  }

  /* ------------------------------ campaign ------------------------------- */

  private createRun(): RunState {
    const run = createRun(this.level, {
      random: this.random,
      upHp: this.progress.upHp,
      upDmg: this.progress.upDmg,
      god: this.godMode,
    });
    run.cheated = this.godMode;
    return run;
  }

  /** Loads a level and starts a fresh run. Emits nothing. */
  load(index: number): void {
    this.levelIndex = Math.min(MAX_LEVEL, clampLevel(index));
    this.level = levelConfig(this.levelIndex);
    this.run = this.createRun();
    this.tallied = false;
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.godMode = false;
    this.load(1);
    this.events.onHud?.();
  }

  /**
   * Online room: adopt the host's authoritative run for rendering. Progress is
   * not tallied here - the room match does not award campaign stars or coins.
   */
  applyOnlineRun(run: RunState, level: ClashLevel): void {
    this.run = run;
    this.level = level;
    this.levelIndex = level.id;
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.practice = true;
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  beginDash(dx: number, dy: number, power: number): boolean {
    return beginDash(this.run, dx, dy, power);
  }

  shockwave(): boolean {
    return useShockwave(this.run);
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleGod(): boolean {
    this.godMode = !this.godMode;
    this.run.cheated = true;
    this.run.god = this.godMode;
    return this.godMode;
  }

  cheatHeal(): void {
    cheatHeal(this.run);
  }

  cheatKillAll(): void {
    cheatKillAll(this.run);
  }

  cheatSkip(): void {
    this.run.cheated = true;
    if (this.levelIndex < MAX_LEVEL) this.load(this.levelIndex + 1);
    else finishRun(this.run, true);
    this.events.onHud?.();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Advances the run by a real-time delta. Emits onEnd once when the run ends. */
  advance(dt: number): void {
    if (this.tallied) return;
    const step = Math.min(0.05, Math.max(0, dt));
    if (this.run.phase === "play") stepRun(this.run, step);
    if (this.run.phase !== "play") this.finish();
  }

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const run = this.run;
    const won = run.phase === "win";
    const cheatedRun = run.cheated || this.practice;
    const previousBestScore = this.progress.bestScore;
    let coinsEarned = 0;

    if (!cheatedRun && run.score > this.progress.bestScore) {
      this.progress.bestScore = run.score;
    }
    if (won && !cheatedRun) {
      coinsEarned = run.coinsRun + run.starsEarned * 10;
      this.progress.coins += coinsEarned;
      if (run.starsEarned === 3) this.progress.gems += 1;
      if (this.levelIndex <= CAMPAIGN_LEVELS) {
        this.progress.stars[this.levelIndex] = Math.max(
          this.progress.stars[this.levelIndex] ?? 0,
          run.starsEarned,
        );
      }
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.level = Math.min(MAX_LEVEL, Math.max(this.progress.level, this.levelIndex + 1));
    }
    if (!this.practice) saveProgress(this.progress);

    const result: ClashResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      stars: run.starsEarned,
      score: run.score,
      coins: coinsEarned,
      time: run.time,
      timeTarget: this.level.timeTarget,
      hpRatio: run.hero.maxHp > 0 ? run.hero.hp / run.hero.maxHp : 0,
      bestScore: this.progress.bestScore > previousBestScore,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated: cheatedRun,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}

/* --------------------------------- hint --------------------------------- */

export function hintLine(run: RunState): string {
  if (run.phase === "win") return "Stage clear! Next stage, or retry for a better star rating.";
  if (run.phase === "lose") return "Defeated - use bushes for cover and dash through 3+ enemies for a combo.";
  if (run.gateOpen) return "Gate open! Dash up to the golden gate at the top.";
  if (run.hero.dashing) return "Dashing - brief invulnerability; hit enemies to build the combo.";
  if (run.hero.dashCd > 0.05) return "Dash cooldown... keep moving.";
  if (run.hero.inBush) return "Hidden in the bush - dash out for bonus damage.";
  if (run.enemies.some((enemy) => !enemy.dead && enemy.type === "boss")) {
    return "Boss: dodge the web zones and clear the bees it spawns.";
  }
  return "Drag anywhere to aim, release to dash-smash through enemies.";
}
