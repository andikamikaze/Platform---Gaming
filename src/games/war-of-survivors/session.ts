/*
 * War of Survivors campaign session: level lifecycle, saved progress, best
 * score and hint/cheat plumbing. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; legacy warOfSurvivors* keys are
 * intentionally ignored.
 */
import type { RoomContext } from "../../core/rooms/types";
import type { SurvivorAction, SurvivorHint, WarLevelData, WarState } from "./logic";
import {
  CAP,
  HUMAN_SEAT,
  MAX_BOARDS,
  bunkerReadiness,
  hintFor,
  living,
  newGame,
  resolveDay,
  sanitizeAction,
  scoreOf,
} from "./logic";
import { isEndless, levelConfig } from "./levels";
import type { OnlineWarAction, OnlineWarState } from "./online";
import { WarOnline } from "./online-controller";

const STORAGE_KEY = "gamespace.v2.war-of-survivors";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type CheatOp = "god" | "supply" | "heal" | "feed" | "rest" | "boards" | "win" | "level";

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface WarResult {
  level: number;
  levelName: string;
  won: boolean;
  score: number;
  targetScore: number;
  alive: number;
  minAlive: number;
  targetsMet: boolean;
  best: boolean;
  cheated: boolean;
  endless: boolean;
  bunkerReady: number;
}

export interface WarSessionEvents {
  onHud?: () => void;
  onEnd?: (result: WarResult) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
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

export class WarSession {
  levelIndex = 1;
  state: WarState;
  paused = false;

  private progress: Progress;
  private ended = false;
  private readonly events: WarSessionEvents;
  private online: WarOnline | null = null;
  private onlineEnded = false;
  private onlineResultRound = -1;

  constructor(events: WarSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.state = this.build();
  }

  get level(): WarLevelData {
    return levelConfig(this.levelIndex);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get endless(): boolean {
    return isEndless(this.levelIndex);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  canAct(): boolean {
    return !this.paused && this.state.phase === "play" && !this.onlineEnded;
  }

  /* -------------------------------- online -------------------------------- */

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineCode(): string {
    return this.online?.code ?? "";
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get onlineReady(): boolean {
    return this.onlineEnded;
  }

  enableOnline(room: RoomContext<OnlineWarState, OnlineWarAction>): void {
    this.online = new WarOnline(room, this);
    this.applyOnlineView(this.online.state);
  }

  startOnline(): void {
    this.online?.start();
  }

  destroyOnline(): void {
    this.online?.destroy();
    this.online = null;
    this.onlineEnded = false;
  }

  /** Mirrors the host-authoritative snapshot into the fields the scene draws. */
  applyOnlineView(state: OnlineWarState): void {
    this.state = state.war;
    this.levelIndex = state.war.levelNum;
    this.onlineEnded = state.ended[this.online?.seat ?? 0] ?? false;
    if (state.over && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      this.events.onEnd?.(this.onlineResult(state));
    }
    this.events.onHud?.();
  }

  private onlineResult(state: OnlineWarState): WarResult {
    const st = state.war;
    const won = st.phase === "won";
    const score = Object.values(st.scores).reduce((sum, value) => sum + value, 0);
    const alive = st.party.filter((p) => p.alive).length;
    const target = st.level.target;
    return {
      level: st.levelNum,
      levelName: st.level.name,
      won,
      score,
      targetScore: target.score,
      alive,
      minAlive: target.minAlive,
      targetsMet: alive >= target.minAlive && score >= target.score,
      best: false,
      cheated: false,
      endless: isEndless(st.levelNum),
      bunkerReady: bunkerReadiness(st),
    };
  }

  start(index: number): void {
    if (this.online) return;
    this.levelIndex = clampLevel(index);
    this.ended = false;
    this.paused = false;
    this.state = this.build();
    this.events.onHud?.();
  }

  restart(): void {
    if (this.online) {
      if (this.state.phase !== "play") this.online.rematch();
      return;
    }
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    if (this.online) {
      if (this.state.phase !== "play") this.online.rematch();
      return;
    }
    this.start(this.levelIndex + 1);
  }

  assign(pid: string, action: SurvivorAction): boolean {
    if (!this.canAct()) return false;
    const survivor = this.state.party.find((p) => p.id === pid);
    if (!survivor || !survivor.alive) return false;
    if (this.online) {
      this.online.assign(pid, sanitizeAction(action));
      return true;
    }
    survivor.action = sanitizeAction(action);
    this.events.onHud?.();
    return true;
  }

  endDay(): void {
    if (!this.canAct()) return;
    if (this.online) {
      this.online.endDay();
      return;
    }
    const resolution = resolveDay(this.state, { god: this.state.cheats.god });
    this.state = resolution.next;
    for (const line of resolution.report) this.state.log.push({ d: this.state.day - 1, t: line });
    if (this.state.log.length > 12) this.state.log.splice(0, this.state.log.length - 12);
    if (this.state.phase !== "play") this.finish();
    this.events.onHud?.();
  }

  hint(pid?: string): SurvivorHint | null {
    if (!this.canAct()) return null;
    return hintFor(this.state, pid);
  }

  /** Applies a cheat. `level` jumps to another scenario without marking the run. */
  cheat(op: CheatOp, value?: number): void {
    if (this.online) return;
    if (op === "level") {
      const target = Math.floor(Number(value));
      if (Number.isFinite(target) && target >= 1) {
        this.start(Math.min(MAX_LEVEL, target));
        this.state.cheats.used = true;
      }
      return;
    }
    if (this.state.phase !== "play") return;
    this.state.cheats.used = true;
    if (op === "god") {
      this.state.cheats.god = !this.state.cheats.god;
    } else if (op === "supply") {
      this.state.inv = { food: CAP, wood: CAP, meds: CAP };
    } else if (op === "heal") {
      for (const p of living(this.state)) p.hp = 100;
    } else if (op === "feed") {
      for (const p of living(this.state)) p.hunger = 0;
    } else if (op === "rest") {
      for (const p of living(this.state)) p.fatigue = 0;
    } else if (op === "boards") {
      this.state.security = MAX_BOARDS;
    } else if (op === "win") {
      this.state.phase = "won";
      this.state.report = ["\u{1F54A} Cheat: the ceasefire was called early."];
      this.finish();
    }
    this.events.onHud?.();
  }

  private build(): WarState {
    return newGame(this.level, this.levelIndex, [HUMAN_SEAT]);
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    const st = this.state;
    const won = st.phase === "won";
    const score = scoreOf(st);
    const alive = st.party.filter((p) => p.alive).length;
    const target = st.level.target;
    const targetsMet = alive >= target.minAlive && score >= target.score;
    let best = false;
    if (!st.cheats.used) {
      if (won) {
        this.progress.unlocked = clampLevel(Math.max(this.progress.unlocked, this.levelIndex + 1));
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      if (won && score > this.progress.bestScore) {
        this.progress.bestScore = score;
        best = true;
      }
      saveProgress(this.progress);
    }
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: st.level.name,
      won,
      score,
      targetScore: target.score,
      alive,
      minAlive: target.minAlive,
      targetsMet,
      best,
      cheated: st.cheats.used,
      endless: this.endless,
      bunkerReady: bunkerReadiness(st),
    });
  }
}

export { STORAGE_KEY };
