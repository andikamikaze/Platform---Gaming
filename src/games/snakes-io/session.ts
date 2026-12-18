/*
 * Snakes Io play session: match state, cheats, input and campaign progress.
 * Rules live in logic.ts; the scene renders this state and forwards input.
 * No Phaser, no DOM, so the whole loop is testable headlessly.
 */
import {
  MODS,
  type MatchInput,
  type MatchState,
  PLAYER_SEAT,
  SEG,
  START_SEGS,
  type SnakesIoLevelDef,
  checkEnd,
  createMatch,
  killSnake,
  respawnBots,
  segs,
  stepMatch,
  tuneBots,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.snakes-io";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;
/** Seconds survived before the survival difficulty tier rises. */
const TIER_SECONDS = 20;

export type CheatKey = "god" | "magnet" | "slow" | "freeBoost";
export const CHEAT_KEYS: readonly CheatKey[] = ["god", "magnet", "slow", "freeBoost"];
export const CHEAT_LABELS: Record<CheatKey, string> = {
  god: "Invincible",
  magnet: "Food magnet",
  slow: "Slow bots",
  freeBoost: "Free boost",
};
export const CHEAT_DESCRIPTIONS: Record<CheatKey, string> = {
  god: "Walls and rival bodies cannot kill you.",
  magnet: "Orbs drift toward your head from two cells away.",
  slow: "Rival bots move at roughly half speed.",
  freeBoost: "Boost without burning your length.",
};

export type CheatAction = "grow" | "wipe";

export interface SnakesIoResult {
  level: number;
  won: boolean;
  title: string;
  reason: string;
  score: number;
  length: number;
  target: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
  /** True when the run was the survival endless mode (tier in `level`). */
  survival: boolean;
  campaignComplete: boolean;
}

export interface SnakesIoEvents {
  onHud?: () => void;
  onResult?: (result: SnakesIoResult) => void;
  onToast?: (message: string) => void;
}

interface SnakesIoProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  current: number;
  /** Highest survival tier reached; survival runs continue from here. */
  endlessTier: number;
}

function freshProgress(): SnakesIoProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, current: 1, endlessTier: 1 };
}

function loadProgress(): SnakesIoProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<SnakesIoProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      current: Math.max(1, Math.floor(Number(raw.current) || 1)),
      endlessTier: Math.max(1, Math.min(9999, Math.floor(Number(raw.endlessTier) || 1))),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: SnakesIoProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class SnakesIoSession {
  levelIndex = 1;
  level: SnakesIoLevelDef = levelConfig(1);
  state: MatchState | null = null;
  phase: "playing" | "over" = "playing";
  lastResult: SnakesIoResult | null = null;
  readonly cheatState: Record<CheatKey, boolean> = {
    god: false,
    magnet: false,
    slow: false,
    freeBoost: false,
  };
  turnOrder: readonly string[] = [];

  private readonly events: SnakesIoEvents;
  private progress: SnakesIoProgress;
  private frozen = false;
  private cheated = false;
  private input: MatchInput = { steer: 0, boost: false, aim: null };
  private hudAcc = 0;
  private mode: "campaign" | "endless" = "campaign";
  private runTier = 1;
  private tierSeconds = 0;

  constructor(events: SnakesIoEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.begin(Math.min(this.progress.current, this.progress.unlocked));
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

  /** True while the survival endless mode owns the session. */
  get survival(): boolean {
    return this.mode === "endless";
  }

  /** Current survival tier (rises every TIER_SECONDS survived). */
  get tier(): number {
    return this.runTier;
  }

  /** 0..1 progress toward the next survival tier (footer timer bar). */
  get tierProgress(): number {
    return Math.max(0, Math.min(1, this.tierSeconds / TIER_SECONDS));
  }

  /** Saved survival checkpoint tier used by the main menu. */
  get endlessTier(): number {
    return this.progress.endlessTier;
  }

  get score(): number {
    return this.state?.snakes[PLAYER_SEAT]?.score ?? 0;
  }

  get length(): number {
    const me = this.state?.snakes[PLAYER_SEAT];
    return me ? segs(me) : 0;
  }

  get target(): number {
    return this.state?.target ?? this.level.target;
  }

  get rivalsAlive(): number {
    return this.state?.snakes.filter((snake) => snake.ai && snake.alive).length ?? 0;
  }

  get playerAlive(): boolean {
    return this.state?.snakes[PLAYER_SEAT]?.alive ?? false;
  }

  canNavigate(index: number): boolean {
    if (this.mode === "endless") return false;
    if (!Number.isInteger(index) || index < 1) return false;
    return index <= this.progress.unlocked;
  }

  start(index: number): void {
    this.begin(index);
    this.events.onHud?.();
    this.events.onToast?.(`Turn order: ${this.turnOrder.join(" → ")}`);
  }

  /** Starts survival endless at the saved tier checkpoint. */
  startEndless(): void {
    const tier = this.progress.endlessTier;
    this.begin(CAMPAIGN_LEVELS + tier, false, tier);
    this.events.onHud?.();
    this.events.onToast?.(`Endless survival - tier ${tier}`);
  }

  restart(): void {
    if (this.mode === "endless") this.startEndless();
    else this.start(this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  previous(): void {
    this.start(Math.max(1, this.levelIndex - 1));
  }

  /** Loads any level for practice; the run never saves progress, bests or unlocks. */
  cheatJump(index: number): void {
    this.begin(index, true);
    this.events.onHud?.();
  }

  setInput(steer: number, boost: boolean, aim: number | null): void {
    this.input = { steer, boost, aim };
  }

  /** Freezes the loop while a pause overlay or dialog owns the screen. */
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  /** Advances the match. Called once per frame by the scene. */
  update(dtSeconds: number): void {
    const state = this.state;
    if (!state || this.frozen || this.phase !== "playing") return;
    const dt = Math.min(0.05, Math.max(0, dtSeconds));
    if (dt <= 0) return;

    stepMatch(state, dt, this.input, this.cheatState);
    if (this.mode === "endless" && state.status === "running") this.updateEndless(dt);
    this.hudAcc += dt;
    if (this.hudAcc >= 0.25) {
      this.hudAcc = 0;
      this.events.onHud?.();
    }
    if (state.status === "over") this.finish();
  }

  /** Survival escalation: the tier rises on a timer and bots respawn per wave. */
  private updateEndless(dt: number): void {
    const state = this.state;
    if (!state) return;
    const mod = MODS[this.level.mod] ?? MODS.normal;
    this.tierSeconds += dt;
    if (this.tierSeconds >= TIER_SECONDS) {
      this.tierSeconds -= TIER_SECONDS;
      this.runTier += 1;
      tuneBots(state, this.runTier, mod);
      if (!this.cheated) {
        this.progress.endlessTier = Math.max(this.progress.endlessTier, this.runTier);
        saveProgress(this.progress);
      }
      this.events.onToast?.(`Tier ${this.runTier} - rivals speed up`);
    }
    if (state.snakes.every((snake) => !snake.ai || !snake.alive)) {
      const revived = respawnBots(state, this.runTier, mod);
      if (revived > 0) this.events.onToast?.(`Wave clear - ${revived} rivals respawned`);
    }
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

  cheatAction(action: CheatAction): void {
    const state = this.state;
    if (!state || this.phase !== "playing") return;
    this.cheated = true;
    if (action === "grow") {
      const me = state.snakes[PLAYER_SEAT];
      if (me && me.alive) {
        me.len += 10 * SEG;
        this.events.onToast?.("+10 length");
      }
    } else {
      for (const snake of state.snakes) {
        if (snake.ai && snake.alive) killSnake(state, snake);
      }
      checkEnd(state);
      if (state.status === "over") this.finish();
    }
    this.events.onHud?.();
  }

  private begin(index: number, practice = false, survivalTier: number | null = null): void {
    const survival = survivalTier != null;
    const cap = practice || survival ? UNLOCKED_CAP : this.progress.unlocked;
    const level = Math.max(1, Math.min(cap, Math.floor(index) || 1));
    this.levelIndex = level;
    if (!practice && !survival) {
      this.progress.current = level;
      saveProgress(this.progress);
    }
    this.level = levelConfig(level);
    this.state = createMatch(this.level, level, survival ? { survival: true, tier: survivalTier } : {});
    this.mode = survival ? "endless" : "campaign";
    this.runTier = survival ? survivalTier : 1;
    this.tierSeconds = 0;
    if (survival) {
      /* Longer starting snake at higher tiers, so a checkpoint is not instant death. */
      const me = this.state.snakes[PLAYER_SEAT];
      if (me) {
        me.len = Math.min(60, START_SEGS + survivalTier) * SEG;
        const need = Math.floor(me.len / SEG) + 1;
        while (me.path.length < need) {
          const tail = me.path[me.path.length - 1] ?? { x: me.x, y: me.y };
          me.path.push({ x: tail.x - Math.cos(me.ang) * SEG, y: tail.y - Math.sin(me.ang) * SEG });
        }
      }
    }
    this.turnOrder = [...this.state.snakes]
      .sort((a, b) => a.wait - b.wait)
      .map((snake) => snake.name);
    this.input = { steer: 0, boost: false, aim: null };
    this.phase = "playing";
    this.lastResult = null;
    this.cheated = practice || CHEAT_KEYS.some((key) => this.cheatState[key]);
    this.hudAcc = 0;
  }

  private finish(): void {
    const state = this.state;
    if (!state || this.phase === "over") return;
    this.phase = "over";

    const me = state.snakes[PLAYER_SEAT];
    const won = state.winner === PLAYER_SEAT;
    const score = me?.score ?? 0;
    const length = me ? segs(me) : 0;
    const target = state.target;
    const best = !this.cheated && score > this.progress.bestScore;

    if (this.mode === "endless") {
      if (best) this.progress.bestScore = score;
      if (!this.cheated) {
        this.progress.endlessTier = Math.max(this.progress.endlessTier, this.runTier);
      }
      saveProgress(this.progress);
      const survivalResult: SnakesIoResult = {
        level: this.runTier,
        won: false,
        title: "Endless run over",
        reason: state.reason || "You were eliminated.",
        score,
        length,
        target,
        best,
        cheated: this.cheated,
        endless: true,
        survival: true,
        campaignComplete: false,
      };
      this.lastResult = survivalResult;
      this.events.onHud?.();
      this.events.onResult?.(survivalResult);
      return;
    }

    if (won && !this.cheated) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(UNLOCKED_CAP, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
    }
    if (best) this.progress.bestScore = score;
    saveProgress(this.progress);

    const campaignComplete = won && this.levelIndex === CAMPAIGN_LEVELS;
    const title = won
      ? campaignComplete
        ? "Campaign complete!"
        : this.levelIndex > CAMPAIGN_LEVELS
          ? "Endless clear!"
          : "Level complete!"
      : state.winner === null
        ? "Draw"
        : "Game over";
    const result: SnakesIoResult = {
      level: this.levelIndex,
      won,
      title,
      reason: state.reason,
      score,
      length,
      target,
      best,
      cheated: this.cheated,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
      survival: false,
      campaignComplete,
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onResult?.(result);
  }
}
