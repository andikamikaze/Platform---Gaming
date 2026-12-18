/*
 * Railway Empire Tycoon play session: campaign progress and the live rail
 * board. Rules live in logic.ts; the Phaser scene renders this state and
 * forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace. The legacy railwayTycoon* /
 * railwayEmpire* keys are intentionally ignored (the migration resets progress).
 */
import {
  CAMPAIGN_TOTAL,
  MAX_LEVEL,
  type BoardState,
  type BuildOutcome,
  type RailwayLevelDef,
  buildTrack,
  clampLevel,
  connectedCities,
  createBoardState,
  referenceRun,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.railway-empire-tycoon";
const SCHEMA = 1;

export interface RailwayProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestMoney: number;
  bestByLevel: Record<string, number>;
}

export type RailwayReason = "connect" | "target" | "budget" | "target-budget" | "cheat";

export interface RailwayResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: RailwayReason;
  tracks: number;
  budget: number;
  targetMoney: number;
  parTracks: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface RailwaySessionEvents {
  onHud?: () => void;
  onResult?: (result: RailwayResult) => void;
}

export function freshProgress(): RailwayProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestMoney: 0, bestByLevel: {} };
}

function loadProgress(): RailwayProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<RailwayProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const id = Math.floor(Number(key));
      const money = Math.floor(Number(value));
      if (id >= 1 && id <= MAX_LEVEL && money >= 0) bestByLevel[String(id)] = money;
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestMoney: Math.max(0, Math.floor(Number(raw.bestMoney) || 0)),
      bestByLevel,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: RailwayProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(progress.bestLevel))),
        bestMoney: Math.max(0, Math.floor(progress.bestMoney)),
        bestByLevel: progress.bestByLevel,
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Campaign state: current level, rail board and saved progress. */
export class RailwaySession {
  levelIndex: number;
  level: RailwayLevelDef;
  board: BoardState;
  cheated = false;

  private progress: RailwayProgress;
  private readonly events: RailwaySessionEvents;

  constructor(events: RailwaySessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    // createBoardState never emits: the scene's session field is not assigned yet.
    this.board = createBoardState(this.level);
  }

  /* ------------------------------- getters ------------------------------- */

  get connected(): number {
    return connectedCities(this.board.grid, this.level.cities);
  }

  get totalCities(): number {
    return this.level.cities.length;
  }

  get remaining(): number {
    return Math.max(0, this.board.budget - this.level.targetMoney);
  }

  get parTracks(): number {
    return referenceRun(this.level).parTracks;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestMoney(): number {
    return this.progress.bestMoney;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_TOTAL;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.board = createBoardState(this.level);
    this.cheated = false;
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatLoad(index: number): void {
    this.load(index);
    this.cheated = true;
  }

  /* ------------------------------- actions ------------------------------- */

  build(r: number, c: number): BuildOutcome {
    const outcome = buildTrack(this.board, this.level, r, c);
    if (outcome === "invalid") return outcome;
    if (outcome === "won") this.finish(true, "connect");
    else if (outcome === "lost-target") this.finish(false, "target");
    else if (outcome === "lost-budget") this.finish(false, "budget");
    else if (outcome === "lost-target-budget") this.finish(false, "target-budget");
    else this.events.onHud?.();
    return outcome;
  }

  /** Legacy cheat: +$500 on the current budget. */
  cheatMoney(): void {
    if (this.board.status !== "playing") return;
    this.cheated = true;
    this.board.budget += 500;
    this.events.onHud?.();
  }

  /** Legacy cheat: finish the level immediately (progress is not saved). */
  cheatWin(): void {
    if (this.board.status !== "playing") return;
    this.cheated = true;
    this.board.budget = Math.max(this.board.budget, this.level.targetMoney);
    this.board.status = "won";
    this.finish(true, "cheat");
  }

  /* ------------------------------ internals ------------------------------ */

  private finish(won: boolean, reason: RailwayReason): void {
    const key = String(this.levelIndex);
    const previousBest = this.progress.bestByLevel[key] ?? 0;
    const best = won && !this.cheated && this.board.budget > previousBest;

    if (won && !this.cheated) {
      this.progress = {
        schema: SCHEMA,
        unlocked: Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1)),
        bestLevel: Math.max(this.progress.bestLevel, this.levelIndex),
        bestMoney: Math.max(this.progress.bestMoney, this.board.budget),
        bestByLevel: {
          ...this.progress.bestByLevel,
          [key]: Math.max(previousBest, this.board.budget),
        },
      };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      levelName: this.level.name,
      won,
      reason,
      tracks: this.board.tracks,
      budget: this.board.budget,
      targetMoney: this.level.targetMoney,
      parTracks: this.parTracks,
      best,
      cheated: this.cheated,
      endless: this.endless,
      campaignComplete: won && this.levelIndex === CAMPAIGN_TOTAL,
    });
  }
}
