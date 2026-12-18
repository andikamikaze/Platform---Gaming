/*
 * Farming campaign state: the running season, tool selection, campaign
 * progress and best times. Pure TypeScript (no Phaser), so the simulation can
 * be driven headlessly by tests.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  applyCheat,
  clamp,
  contextHint,
  doUse,
  frontTile,
  invTotal,
  makeFarmState,
  simStep,
  type CheatId,
  type CropId,
  type FarmLevel,
  type FarmState,
  type MoveInput,
  type SimMessage,
  type ToolId,
  type UseResult,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.farming";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
}

export interface FarmResultInfo {
  level: number;
  won: boolean;
  reason: "target" | "season" | "cheat";
  money: number;
  target: number;
  elapsedSec: number;
  best: number | null;
  newBest: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface FarmSessionEvents {
  onHud?: () => void;
  onResult?: (info: FarmResultInfo) => void;
}

export class FarmSession {
  levelIndex: number;
  level: FarmLevel;
  state: FarmState;
  tool: ToolId = "hoe";
  seed: CropId = "carrot";
  cheated = false;

  private progress: Progress;
  private reported = false;
  private pending: SimMessage[] = [];
  private readonly events: FarmSessionEvents;

  constructor(events: FarmSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clamp(this.progress.unlocked, 1, MAX_LEVEL);
    this.level = levelConfig(this.levelIndex);
    // No HUD/result events here: the scene attaches after construction.
    this.state = makeFarmState(this.level, "Farmer");
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) ? value : null;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  start(index: number): void {
    this.levelIndex = clamp(Math.floor(index), 1, MAX_LEVEL);
    this.level = levelConfig(this.levelIndex);
    this.state = makeFarmState(this.level, "Farmer");
    this.cheated = false;
    this.reported = false;
    this.pending = [];
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.cheated = true;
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
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  prev(): void {
    this.start(this.levelIndex - 1);
    this.events.onHud?.();
  }

  /** Advances the season by `dtMs` with the current movement input. */
  tick(dtMs: number, input: MoveInput): void {
    if (this.reported) return;
    this.pending.push(...simStep(this.state, dtMs, input));
    if (this.state.result) this.settle();
  }

  useAt(tx: number | null, ty: number | null): UseResult {
    if (this.reported) return { ok: false, msg: "" };
    const result = doUse(this.state, this.tool, this.seed, tx, ty);
    if (this.state.result) this.settle();
    else this.events.onHud?.();
    return result;
  }

  useFront(): UseResult {
    const [tx, ty] = frontTile(this.state);
    return this.useAt(tx, ty);
  }

  setTool(tool: ToolId): void {
    this.tool = tool;
    this.events.onHud?.();
  }

  nextTool(): void {
    const tools: readonly ToolId[] = ["hoe", "seed", "can", "hand"];
    const index = tools.indexOf(this.tool);
    this.setTool(tools[(index + 1) % tools.length] ?? "hoe");
  }

  cycleSeed(): void {
    const seeds: readonly CropId[] = ["carrot", "tomato", "pumpkin"];
    const index = seeds.indexOf(this.seed);
    this.seed = seeds[(index + 1) % seeds.length] ?? "carrot";
    this.events.onHud?.();
  }

  applyCheat(id: CheatId): void {
    if (this.state.result) return;
    applyCheat(this.state, id);
    this.cheated = true;
    if (this.state.result) this.settle();
    else this.events.onHud?.();
  }

  hint(): string {
    return contextHint(this.state, this.tool, this.seed);
  }

  bagValue(): number {
    const inv = this.state.player.inv;
    return inv.carrot * 12 + inv.tomato * 28 + inv.pumpkin * 55;
  }

  bagTotal(): number {
    return invTotal(this.state.player);
  }

  drainMessages(): SimMessage[] {
    const messages = this.pending;
    this.pending = [];
    return messages;
  }

  private settle(): void {
    if (this.reported || !this.state.result) return;
    this.reported = true;
    const result = this.state.result;
    const won = result.win;
    const seconds = Math.max(1, Math.ceil(this.state.elapsed / 1000));
    let newBest = false;
    if (won && !this.cheated) {
      const previous = this.best;
      if (previous === null || seconds < previous) {
        this.progress.bestByLevel[String(this.levelIndex)] = seconds;
        newBest = true;
      }
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
    }
    saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      reason: result.reason,
      money: this.state.player.money,
      target: this.state.target,
      elapsedSec: seconds,
      best: this.best,
      newBest,
      cheated: this.cheated,
      endless: this.endless,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds > 0) bestByLevel[key] = Math.round(seconds);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      bestByLevel,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
