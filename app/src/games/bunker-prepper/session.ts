/*
 * Bunker Prepper campaign session: level lifecycle, saved progress, best
 * score and the bot hand-off. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; legacy bunkerPrepper* keys are
 * intentionally ignored.
 */
import type { BunkerAction, BunkerLevelData, BunkerState, CheatId, ResourceMap } from "./logic";
import {
  DIG_TARGET,
  TARGETS,
  botChoose,
  createInitialState,
  describeAction,
  hintAction,
  ready,
  stepGame,
} from "./logic";
import { BUNKER_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.bunker-prepper";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type BunkerMode = "bot" | "local";

interface Progress {
  schema: number;
  unlocked: number;
  current: number;
  bestSpare: number;
}

export interface BunkerResult {
  level: number;
  levelName: string;
  winner: number | null;
  won: boolean;
  reason: string;
  ready: [number, number];
  spareMinutes: number;
  best: boolean;
  cheated: boolean;
  local: boolean;
  endless: boolean;
}

export interface BunkerSessionEvents {
  onHud?: () => void;
  onEnd?: (result: BunkerResult) => void;
}

export interface BunkerHint {
  action: BunkerAction;
  text: string;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, current: 1, bestSpare: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      current: clampLevel(Number(raw.current) || Number(raw.unlocked) || 1),
      bestSpare: Math.max(0, Math.floor(Number(raw.bestSpare) || 0)),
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

export class BunkerSession {
  levelIndex = 1;
  state: BunkerState;
  mode: BunkerMode;
  paused = false;

  private progress: Progress;
  private seed: number;
  private ended = false;
  private readonly events: BunkerSessionEvents;

  constructor(events: BunkerSessionEvents = {}, options: { seed?: number; mode?: BunkerMode } = {}) {
    this.events = events;
    this.mode = options.mode ?? "bot";
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.current);
    this.seed = (options.seed ?? Date.now()) >>> 0;
    this.state = this.build();
  }

  get level(): BunkerLevelData {
    return levelConfig(this.levelIndex);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestSpareMinutes(): number {
    return this.progress.bestSpare;
  }

  get endless(): boolean {
    return this.levelIndex > BUNKER_LEVELS;
  }

  /** The human seat that currently owns the screen (0 for vs-bot). */
  get viewerSeat(): number {
    return this.mode === "local" ? this.state.turn : 0;
  }

  setMode(mode: BunkerMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.events.onHud?.();
  }

  canAct(seat: number): boolean {
    if (this.paused || this.state.over) return false;
    if (this.state.turn !== seat) return false;
    return this.mode === "local" || seat === 0;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.ended = false;
    this.paused = false;
    this.state = this.build();
    this.events.onHud?.();
  }

  restart(): void {
    this.seed = (this.seed + 0x9e3779b9) >>> 0;
    this.start(this.levelIndex);
  }

  next(): void {
    this.seed = (this.seed + 0x9e3779b9) >>> 0;
    this.start(this.levelIndex + 1);
  }

  reroll(): void {
    this.seed = (this.seed + 0x9e3779b9) >>> 0;
    this.ended = false;
    this.state = this.build();
    this.events.onHud?.();
  }

  hint(seat: number): BunkerHint | null {
    if (!this.canAct(seat)) return null;
    const action = hintAction(this.state, seat);
    return { action, text: describeAction(action) };
  }

  cheat(id: CheatId, seat = 0): void {
    this.apply({ type: "cheat", id }, seat);
  }

  botTurn(): void {
    if (this.mode !== "bot" || this.state.over || this.state.turn !== 1) return;
    const result = this.apply(botChoose(this.state, 1), 1);
    if (!result.ok) this.apply({ type: "rest" }, 1);
  }

  apply(action: BunkerAction, actor: number): { ok: boolean; msg: string } {
    if (action.type === "restart") {
      if (this.state && !this.state.over) return { ok: false, msg: "Finish the race first." };
      this.restart();
      return { ok: true, msg: "Restarted." };
    }
    if (action.type === "next") {
      if (!this.state.over || this.state.winner === null || this.state.winner < 0) {
        return { ok: false, msg: "Win the race first." };
      }
      if (this.mode === "bot" && this.state.winner !== 0) return { ok: false, msg: "Only a win advances." };
      this.next();
      return { ok: true, msg: "Next level." };
    }
    if (action.type === "reroll") {
      this.reroll();
      return { ok: true, msg: "New map." };
    }
    if (this.paused) return { ok: false, msg: "Paused." };
    const result = stepGame(this.state, action, actor);
    if (result.ok) {
      if (this.state.over) this.finish();
      this.events.onHud?.();
    }
    return result;
  }

  private build(): BunkerState {
    return createInitialState(this.level, this.levelIndex, this.seed);
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    const st = this.state;
    const spareMinutes = Math.max(0, Math.round((st.deadline - st.min) / 60));
    const won = this.mode === "bot" ? st.winner === 0 : st.winner !== null && st.winner >= 0;
    let best = false;
    if (!st.cheated) {
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.current = this.levelIndex + 1;
      }
      if (st.winner === 0 && spareMinutes > this.progress.bestSpare) {
        this.progress.bestSpare = spareMinutes;
        best = true;
      }
      saveProgress(this.progress);
    }
    const targets: ResourceMap = TARGETS;
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: st.levelName,
      winner: st.winner,
      won,
      reason: st.reason,
      ready: [
        ready(st.players[0], targets, DIG_TARGET),
        ready(st.players[1], targets, DIG_TARGET),
      ],
      spareMinutes,
      best,
      cheated: st.cheated,
      local: this.mode === "local",
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
