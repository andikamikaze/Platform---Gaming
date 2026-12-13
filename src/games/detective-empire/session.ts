/*
 * Detective Empire campaign session: level lifecycle, saved progress and
 * best earnings per level. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "detectiveEmpireCampaignV1" / "detectiveEmpireBest" keys are ignored.
 */
import { levelConfig } from "./levels";
import {
  CAMPAIGN_TOTAL,
  MAX_LEVEL,
  advanceDay,
  assignSelected,
  createAgencyState,
  hireDetective,
  hireCost,
  selectCase,
  selectDetective,
  upkeepCost,
  type AgencyState,
  type DetectiveLevelData,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.detective-empire";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
}

export interface DetectiveResultInfo {
  level: number;
  levelName: string;
  won: boolean;
  reason: string;
  money: number;
  target: number;
  day: number;
  dayLimit: number;
  best: number | null;
  newBest: boolean;
  endless: boolean;
}

export interface DetectiveSessionEvents {
  onHud?: () => void;
  onResult?: (info: DetectiveResultInfo) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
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
      const money = Number(value);
      if (Number.isFinite(money) && money > 0) bestByLevel[key] = Math.round(money);
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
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

export class DetectiveSession {
  levelIndex: number;
  level: DetectiveLevelData;
  state: AgencyState;

  private progress: Progress;
  private reported = false;
  private readonly events: DetectiveSessionEvents;

  constructor(events: DetectiveSessionEvents = {}, options: { level?: number } = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(options.level ?? this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    // No HUD/result events here: the scene attaches after construction.
    this.state = createAgencyState(this.level);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_TOTAL;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): number | null {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? null;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_TOTAL}`;
  }

  get hirePrice(): number {
    return hireCost(this.state);
  }

  get upkeepPrice(): number {
    return upkeepCost(this.state);
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = createAgencyState(this.level);
    this.reported = false;
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Goes to the next level after a win, otherwise replays the current one. */
  next(): void {
    this.start(this.state.result === "win" ? this.levelIndex + 1 : this.levelIndex);
  }

  hire(): boolean {
    const hired = hireDetective(this.state);
    this.events.onHud?.();
    return hired;
  }

  assign(): boolean {
    const assigned = assignSelected(this.state);
    this.events.onHud?.();
    return assigned;
  }

  pickDetective(id: string): void {
    selectDetective(this.state, id);
    this.events.onHud?.();
  }

  pickCase(id: string): void {
    selectCase(this.state, id);
    this.events.onHud?.();
  }

  /** Advances one day and settles the level when it ends. */
  advance(): void {
    if (this.reported) return;
    const outcome = advanceDay(this.state);
    this.events.onHud?.();
    if (outcome !== "playing") this.settle();
  }

  private settle(): void {
    if (this.reported) return;
    this.reported = true;
    const won = this.state.result === "win";
    const previousBest = this.progress.bestByLevel[String(this.levelIndex)] ?? null;
    let newBest = false;

    if (won) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      if (previousBest === null || this.state.money > previousBest) {
        this.progress.bestByLevel[String(this.levelIndex)] = Math.round(this.state.money);
        newBest = true;
      }
    }
    saveProgress(this.progress);

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      levelName: this.level.name,
      won,
      reason: won ? "" : (this.state.messages[0] ?? ""),
      money: this.state.money,
      target: this.level.targetMoney,
      day: this.state.day,
      dayLimit: this.level.dayLimit,
      best: this.best,
      newBest,
      endless: this.endless,
    });
  }
}
