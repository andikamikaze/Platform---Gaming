/*
 * Agriculture Empire campaign session: level lifecycle, the running season
 * clock, saved progress and best earnings. Rules live in logic.ts, rendering
 * in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "agricultureEmpireCampaignV1" key is intentionally ignored.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  MAX_LEVEL,
  applyCheat,
  interact as interactWithPlot,
  makeEmpireState,
  tick as advanceClock,
  type AgricultureLevel,
  type CheatId,
  type EmpireResult,
  type EmpireState,
  type InteractResult,
  type ToolId,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.agriculture-empire";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestByLevel: Record<string, number>;
}

export interface EmpireResultInfo {
  level: number;
  levelName: string;
  won: boolean;
  reason: EmpireResult["reason"];
  money: number;
  target: number;
  remainingSec: number;
  best: number | null;
  newBest: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface EmpireSessionEvents {
  onHud?: () => void;
  onResult?: (info: EmpireResultInfo) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();

    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const money = Number(value);
      if (Number.isFinite(money) && money > 0) bestByLevel[key] = Math.round(money);
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      cleared: Math.max(0, Math.floor(Number(raw.cleared) || 0)),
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

export class AgricultureSession {
  levelIndex: number;
  level: AgricultureLevel;
  state: EmpireState;

  private progress: Progress;
  private reported = false;
  private readonly events: EmpireSessionEvents;

  constructor(events: EmpireSessionEvents = {}, options: { level?: number } = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(options.level ?? this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    // No HUD/result events here: the scene attaches after construction.
    this.state = makeEmpireState(this.level);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): number | null {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? null;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  get remainSec(): number {
    return Math.max(0, Math.ceil(this.state.remainingMs / 1000));
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = makeEmpireState(this.level);
    this.reported = false;
  }

  restart(): void {
    this.start(this.levelIndex);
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

  /** Advances the season clock and plant growth by `dtMs`. */
  tick(dtMs: number): void {
    if (this.reported) return;
    advanceClock(this.state, this.level, dtMs);
    if (this.state.result) this.settle();
  }

  selectTool(tool: ToolId): void {
    if (this.state.phase !== "play") return;
    this.state.tool = tool;
    this.events.onHud?.();
  }

  interactAt(index: number): InteractResult {
    if (this.reported) return { ok: false, msg: "" };
    const result = interactWithPlot(this.state, this.level, index);
    if (this.state.result) this.settle();
    else this.events.onHud?.();
    return result;
  }

  applyCheat(id: CheatId): void {
    if (this.state.result) return;
    applyCheat(this.state, this.level, id);
    if (this.state.result) this.settle();
    else this.events.onHud?.();
  }

  private settle(): void {
    if (this.reported || !this.state.result) return;
    this.reported = true;
    const result = this.state.result;
    const previousBest = this.best;
    let newBest = false;

    if (result.won && !this.state.cheated) {
      this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      if (previousBest === null || this.state.money > previousBest) {
        this.progress.bestByLevel[String(this.levelIndex)] = this.state.money;
        newBest = true;
      }
    }
    saveProgress(this.progress);

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      levelName: this.level.name,
      won: result.won,
      reason: result.reason,
      money: this.state.money,
      target: this.level.targetMoney,
      remainingSec: this.remainSec,
      best: this.best,
      newBest,
      cheated: this.state.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
