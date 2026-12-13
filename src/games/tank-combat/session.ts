/*
 * Tank Combat play session: campaign progress, wave lifecycle, cheats and the
 * endless ladder. Rules and ballistics live in logic.ts; the Phaser scene
 * renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy tankCombatBest and
 * tankCombatCampaign_v1 keys are intentionally ignored (progress reset).
 */
import {
  type CheatKey,
  type CombatState,
  type RandomFn,
  type TankKey,
  advanceTurn,
  applyCheat,
  beginBattle,
  beginRun,
  botFire,
  botManeuver,
  createRun,
  fire,
  pickTank,
  resolveShot,
  setPose,
  startWave,
  toggleCheat,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.tank-combat";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface TankCombatProgress {
  schema: number;
  /** Next campaign level to play. */
  unlocked: number;
  bestScore: number;
  bestLevel: number;
  clears: number;
}

export interface TankCombatResult {
  level: number;
  name: string;
  cleared: boolean;
  score: number;
  best: number;
  newBest: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
  bonus: number;
  need: number;
  margin: number;
}

export interface TankCombatSessionEvents {
  onHud?: () => void;
  onResult?: (result: TankCombatResult) => void;
}

export interface TankCombatSessionDeps {
  random?: RandomFn;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): TankCombatProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0, clears: 0 };
}

function loadProgress(): TankCombatProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<TankCombatProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TankCombatProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class TankCombatSession {
  state: CombatState;
  readonly random: RandomFn;

  private progress: TankCombatProgress;
  private readonly events: TankCombatSessionEvents;
  private reported = false;

  constructor(events: TankCombatSessionEvents = {}, deps: TankCombatSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    // Resume the pick screen on the saved level so the HUD, endless flag and
    // level navigation never report level 1 while the board is at 100/101.
    // createRun() emits nothing: the scene's session field is not assigned yet.
    this.state = createRun(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get levelIndex(): number {
    return this.state.wave;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get clears(): number {
    return this.progress.clears;
  }

  get endless(): boolean {
    return this.state.wave > CAMPAIGN_LEVELS;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  pick(veh: TankKey): boolean {
    const ok = pickTank(this.state, veh);
    if (ok) this.events.onHud?.();
    return ok;
  }

  /** Picks a tank (optional) and rolls out on the next unlocked level. */
  begin(veh?: TankKey): boolean {
    if (veh && !this.pick(veh)) return false;
    if (!beginRun(this.state, levelConfig(this.progress.unlocked), this.random)) return false;
    this.reported = false;
    this.events.onHud?.();
    return true;
  }

  beginBattle(): void {
    if (beginBattle(this.state)) this.events.onHud?.();
  }

  pose(x: number, aim: number): void {
    setPose(this.state, x, aim);
  }

  fire(): void {
    if (this.state.turn !== 0) return;
    fire(this.state);
    this.events.onHud?.();
  }

  /** Applies the flying shell's impacts after the scene animation. */
  resolve(): void {
    resolveShot(this.state);
    this.events.onHud?.();
    this.checkEnded();
  }

  endTurn(): void {
    if (this.state.phase !== "battle" || this.state.turn !== 0) return;
    advanceTurn(this.state);
    this.events.onHud?.();
  }

  botManeuver(): void {
    botManeuver(this.state);
    this.events.onHud?.();
  }

  botFire(): void {
    botFire(this.state, this.random);
    this.events.onHud?.();
  }

  restart(): void {
    if (!this.state.player) {
      this.newRun();
      return;
    }
    this.retry();
  }

  retry(): void {
    if (!this.state.player) return;
    this.state.score = this.state.waveStartScore;
    startWave(this.state, levelConfig(this.state.wave), this.random);
    this.reported = false;
    this.events.onHud?.();
  }

  next(): void {
    if (!this.state.player) return;
    startWave(this.state, levelConfig(this.state.wave + 1), this.random);
    this.reported = false;
    this.events.onHud?.();
  }

  /** Jumps to a level, starting a run with the picked tank when needed. */
  load(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > MAX_LEVEL) return false;
    const n = Math.floor(index);
    if (!this.state.player) {
      const veh = this.state.pick ?? "medium";
      if (!pickTank(this.state, veh)) return false;
      if (!beginRun(this.state, levelConfig(n), this.random)) return false;
    } else {
      startWave(this.state, levelConfig(n), this.random);
    }
    this.reported = false;
    this.events.onHud?.();
    return true;
  }

  newRun(): void {
    this.state = createRun(this.progress.unlocked);
    this.reported = false;
    this.events.onHud?.();
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    const value = toggleCheat(this.state, key);
    this.events.onHud?.();
    return value;
  }

  cheatHeal(): void {
    applyCheat(this.state, "heal");
    this.events.onHud?.();
  }

  cheatScore(): void {
    applyCheat(this.state, "score");
    this.events.onHud?.();
  }

  cheatSkip(): boolean {
    if (this.state.phase !== "battle" && this.state.phase !== "clear") return false;
    this.state.cheated = true;
    this.next();
    return true;
  }

  /* ------------------------------- internals ------------------------------ */

  private checkEnded(): void {
    if (this.reported) return;
    if (this.state.phase === "clear") this.finishClear();
    else if (this.state.phase === "over") this.finishOver();
  }

  private finishClear(): void {
    this.reported = true;
    const state = this.state;
    const previousBest = this.progress.bestScore;
    const info = state.waveInfo;
    if (!state.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(state.wave + 1));
      this.progress.bestLevel = Math.max(this.progress.bestLevel, state.wave);
      this.progress.bestScore = Math.max(this.progress.bestScore, state.score);
      this.progress.clears += 1;
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: state.wave,
      name: state.levelName,
      cleared: true,
      score: state.score,
      best: this.progress.bestScore,
      newBest: !state.cheated && state.score > previousBest,
      campaignComplete: state.wave === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated: state.cheated,
      bonus: info?.bonus ?? 0,
      need: info?.need ?? 0,
      margin: info?.margin ?? 0,
    });
  }

  private finishOver(): void {
    this.reported = true;
    const state = this.state;
    const previousBest = this.progress.bestScore;
    if (!state.cheated) {
      this.progress.bestScore = Math.max(this.progress.bestScore, state.score);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: state.wave,
      name: state.levelName,
      cleared: false,
      score: state.score,
      best: this.progress.bestScore,
      newBest: !state.cheated && state.score > previousBest,
      campaignComplete: false,
      endless: this.endless,
      cheated: state.cheated,
      bonus: 0,
      need: state.waveInfo?.need ?? 0,
      margin: state.waveInfo?.margin ?? 0,
    });
  }
}
