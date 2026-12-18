/*
 * Mob Control play session: level progression, campaign progress, best
 * score, cheats and the authoritative simulation loop. Rules live in
 * logic.ts; the scene only renders this state and forwards input.
 */
import {
  type CheatState,
  type InputState,
  type MobLevel,
  type Side,
  type Sim,
  botThink,
  clamp,
  createSim,
  levelToCfg,
  stepSim,
  tryChamp,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.mob-control";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = keyof CheatState;
export type CheatAction = "heal" | "winmap" | "reroll";

export const CHEAT_LABELS: Record<CheatKey, string> = {
  god: "God mode",
  freeze: "Freeze enemy",
  rapid: "Rapid fire",
  infchamp: "Infinite champions",
  slowmo: "Slow motion",
  power: "Power mobs",
};

export const CHEAT_KEYS: readonly CheatKey[] = ["god", "freeze", "rapid", "infchamp", "slowmo", "power"];

export interface MobProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface MobResult {
  level: number;
  won: boolean;
  winner: Side;
  hp: [number, number];
  score: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface MobEvents {
  onHud?: () => void;
  onResult?: (result: MobResult) => void;
}

interface ProgressUpdate {
  progress: MobProgress;
  best: boolean;
}

function freshCheats(): CheatState {
  return { god: false, freeze: false, rapid: false, infchamp: false, slowmo: false, power: false };
}

function freshProgress(): MobProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): MobProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<MobProgress>;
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

function saveProgress(progress: MobProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Pure progress bookkeeping for one finished round (cheat runs save nothing). */
export function updateProgress(
  progress: MobProgress,
  round: { level: number; score: number; won: boolean; cheated: boolean },
): ProgressUpdate {
  if (round.cheated) return { progress, best: false };
  const next: MobProgress = { ...progress };
  let best = false;
  if (round.score > next.bestScore) {
    next.bestScore = round.score;
    best = true;
  }
  if (round.won) {
    next.unlocked = Math.max(next.unlocked, Math.min(round.level + 1, UNLOCKED_CAP));
    next.bestLevel = Math.max(next.bestLevel, round.level);
  }
  return { progress: next, best };
}

/** One Mob Control campaign run: player cannon vs the level bot. */
export class MobSession {
  levelIndex: number;
  level: MobLevel;
  sim: Sim;
  cheats: CheatState = freshCheats();
  frozen = false;
  result: MobResult | null = null;

  private progress: MobProgress;
  private readonly events: MobEvents;
  private cheatUsed = false;
  private rerolls = 0;

  constructor(events: MobEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = Math.max(1, Math.min(UNLOCKED_CAP, this.progress.unlocked));
    this.level = levelConfig(this.levelIndex);
    this.sim = this.buildSim(this.level, this.level.first, "ready");
    // No HUD/result events here: the scene's session field is not assigned yet.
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

  get phase(): Sim["phase"] {
    return this.sim.phase;
  }

  get assisted(): boolean {
    return this.cheatUsed || CHEAT_KEYS.some((key) => this.cheats[key]);
  }

  private buildSim(level: MobLevel, first: Side, phase: Sim["phase"]): Sim {
    const sim = createSim(this.levelIndex - 1, levelToCfg(level), (level.seed ^ 0x51ab) >>> 0, {
      first,
      cheats: this.cheats,
      mySide: 0,
    });
    sim.phase = phase;
    this.result = null;
    return sim;
  }

  /** Loads a level. Emits nothing so the scene syncs once after the call. */
  load(index: number, phase: Sim["phase"] = "ready"): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.cheatUsed = false;
    this.rerolls = 0;
    this.sim = this.buildSim(this.level, this.level.first, phase);
  }

  restart(): void {
    this.load(this.levelIndex, "opening");
  }

  retry(): void {
    this.load(this.levelIndex, "opening");
  }

  next(): void {
    this.load(this.levelIndex + 1, "opening");
  }

  /** Back to the latest unlocked level after a loss. */
  newRun(): void {
    this.load(this.progress.unlocked, "opening");
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cheats = freshCheats();
    this.load(1, "opening");
    this.events.onHud?.();
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1), "opening");
  }

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    this.load(index, "opening");
    this.cheatUsed = true;
    this.events.onHud?.();
  }

  canNavigate(index: number): boolean {
    if (index < 1) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index, "opening");
    return true;
  }

  begin(): void {
    if (this.sim.phase !== "ready") return;
    this.sim.phase = "opening";
    this.events.onHud?.();
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  /** Advances one frame: player input, bot, champion and the simulation. */
  update(dt: number, input: InputState): void {
    if (this.frozen) return;
    if (this.sim.phase !== "opening" && this.sim.phase !== "battle") return;
    this.sim.inputs[0] = {
      move: clamp(Math.round(input.move), -1, 1),
      aim: clamp(input.aim, -1.05, 1.05),
      firing: input.firing,
    };
    const bot = botThink(this.sim, 1, dt, this.sim.cfg.skill);
    if (bot.champ) tryChamp(this.sim, 1);
    this.sim.inputs[1] = { move: bot.move, aim: bot.aim, firing: bot.firing };
    stepSim(this.sim, dt * (this.cheats.slowmo ? 0.55 : 1));
    if (this.sim.winner !== null && !this.result) this.finishRound();
  }

  fireChampion(): boolean {
    if (this.frozen) return false;
    const fired = tryChamp(this.sim, 0);
    if (fired) this.events.onHud?.();
    return fired;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheats[key];
    this.cheats[key] = on;
    if (on) this.cheatUsed = true;
    this.events.onHud?.();
    return on;
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  /** One-shot cheat card actions from the legacy cheats panel. */
  applyCheatAction(action: CheatAction): void {
    this.cheatUsed = true;
    if (action === "heal") {
      this.sim.hp[0] = this.sim.cfg.hp;
    } else if (action === "winmap") {
      if (this.sim.phase !== "ready" && this.sim.phase !== "end") this.sim.hp[1] = 0;
    } else {
      this.rerolls += 1;
      const seed = (this.level.seed + this.rerolls * 7919) >>> 0;
      this.sim = createSim(this.levelIndex - 1, levelToCfg(this.level), seed, {
        first: this.level.first,
        cheats: this.cheats,
        mySide: 0,
      });
      this.sim.phase = "opening";
      this.result = null;
    }
    this.events.onHud?.();
  }

  private finishRound(): void {
    const winner: Side = this.sim.winner ?? 1;
    const won = winner === 0;
    const score = this.sim.score[0];
    const cheated = this.assisted;
    const update = updateProgress(this.progress, {
      level: this.levelIndex,
      score,
      won,
      cheated,
    });
    this.progress = update.progress;
    if (!cheated) saveProgress(this.progress);
    this.result = {
      level: this.levelIndex,
      won,
      winner,
      hp: [this.sim.hp[0], this.sim.hp[1]],
      score,
      best: update.best,
      cheated,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS && !cheated,
    };
    this.events.onHud?.();
    this.events.onResult?.(this.result);
  }
}
