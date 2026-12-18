/*
 * City Builder campaign session: level lifecycle, saved progress, best
 * score and match bookkeeping. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "miniCityBuilderCampaign_v1" key is intentionally ignored.
 */
import {
  DEFAULT_ROUNDS,
  DEFAULT_STRIKES,
  DEFAULT_TARGET,
  START_MONEY,
  START_POP,
  applyEvent,
  canPlace,
  capacityOf,
  counts,
  demolish,
  describeAction,
  economy,
  generateBase,
  greedyAction,
  makeCity,
  place,
  scoreOf,
  tickCity,
  type BuildingType,
  type CheatId,
  type CityEvent,
  type CityLevel,
  type CityState,
  type GreedyAction,
  type PlaceReason,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.city-builder";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type CityEndReason = "target" | "bankrupt" | "census";

export interface CityBest {
  score: number;
  pop: number;
  money: number;
  rounds: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  current: number;
  best: Record<string, CityBest>;
}

export interface MatchEvent {
  event: CityEvent;
  fired: boolean;
}

export interface MiniCityMatch {
  levelIndex: number;
  level: CityLevel;
  seed: number;
  city: CityState;
  round: number;
  events: MatchEvent[];
  eventNote: string;
  phase: "playing" | "over";
  result: { won: boolean; reason: CityEndReason } | null;
  cheated: boolean;
}

export interface CityResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: CityEndReason;
  pop: number;
  target: number;
  money: number;
  happy: number;
  strikes: number;
  strikeLimit: number;
  rounds: number;
  roundLimit: number;
  score: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface CitySessionEvents {
  onHud?: () => void;
  onEnd?: (result: CityResult) => void;
}

export type CityAction =
  | { type: "build"; building: BuildingType; x: number; y: number }
  | { type: "demolish"; x: number; y: number }
  | { type: "pass" }
  | { type: "cheat"; cheat: CheatId }
  | { type: "restart" }
  | { type: "next" };

export interface CityHint {
  action: GreedyAction;
  text: string;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, current: 1, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, CityBest> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, entry] of Object.entries(raw.best)) {
        if (!entry || typeof entry !== "object") continue;
        const value = entry as Partial<CityBest>;
        best[key] = {
          score: Math.floor(Number(value.score) || 0),
          pop: Math.floor(Number(value.pop) || 0),
          money: Math.floor(Number(value.money) || 0),
          rounds: Math.floor(Number(value.rounds) || 0),
        };
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      current: clampLevel(Number(raw.current) || Number(raw.unlocked) || 1),
      best,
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

function reasonText(reason: PlaceReason, building: BuildingType): string {
  if (reason === "money") return "Not enough cash for that building.";
  if (reason === "road") return "Every building must touch a road.";
  if (reason === "water") return "You can't build on water.";
  if (reason === "occupied") return "That plot is occupied.";
  return `You can't build the ${building} there.`;
}

export class MiniCitySession {
  levelIndex = 1;
  match: MiniCityMatch;
  paused = false;

  private progress: Progress;
  private ended = false;
  private readonly events: CitySessionEvents;

  constructor(events: CitySessionEvents = {}, options: { level?: number } = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(options.level ?? this.progress.unlocked);
    this.match = this.buildMatch(this.levelIndex);
  }

  get level(): CityLevel {
    return this.match.level;
  }

  get city(): CityState {
    return this.match.city;
  }

  get round(): number {
    return this.match.round;
  }

  get endless(): boolean {
    return this.levelIndex > 100;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number | null {
    return this.progress.best[String(this.levelIndex)]?.score ?? null;
  }

  get cheated(): boolean {
    return this.match.cheated;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  canAct(): boolean {
    return !this.paused && this.match.phase === "playing";
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.ended = false;
    this.paused = false;
    this.match = this.buildMatch(this.levelIndex);
    this.progress.current = this.levelIndex;
    saveProgress(this.progress);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never records progress or bests. */
  practice(index: number): void {
    this.levelIndex = clampLevel(index);
    this.ended = false;
    this.paused = false;
    this.match = this.buildMatch(this.levelIndex);
    this.match.cheated = true;
    this.events.onHud?.();
  }

  goto(index: number): void {
    this.start(Math.max(1, Math.min(this.progress.unlocked, index)));
  }

  hint(): CityHint | null {
    if (!this.canAct()) return null;
    const action = greedyAction(this.match.city, this.match.level);
    return { action, text: describeAction(action) };
  }

  apply(action: CityAction): { ok: boolean; msg: string } {
    if (action.type === "restart") {
      this.restart();
      return { ok: true, msg: "Restarted." };
    }
    if (action.type === "next") {
      if (this.match.phase !== "over" || !this.match.result?.won) {
        return { ok: false, msg: "Win the level first." };
      }
      this.next();
      return { ok: true, msg: "Next level." };
    }
    if (action.type === "cheat") {
      if (this.match.phase !== "playing") return { ok: false, msg: "The level is over." };
      this.cheat(action.cheat);
      return { ok: true, msg: "Cheat applied." };
    }
    if (!this.canAct()) return { ok: false, msg: this.paused ? "Paused." : "The level is over." };

    const match = this.match;
    if (action.type === "build") {
      const check = canPlace(match.city, action.building, action.x, action.y);
      if (!check.ok) return { ok: false, msg: reasonText(check.reason, action.building) };
      place(match.city, action.building, action.x, action.y);
    } else if (action.type === "demolish") {
      if (!demolish(match.city, action.x, action.y)) {
        return { ok: false, msg: "Nothing to demolish there." };
      }
    }
    this.afterAction();
    return { ok: true, msg: "" };
  }

  cheat(id: CheatId): void {
    if (this.match.phase !== "playing") return;
    const city = this.match.city;
    const target = this.match.level.targetPop || DEFAULT_TARGET;
    this.match.cheated = true;
    if (id === "money") city.money += 500;
    else if (id === "fill") city.pop = Math.max(city.pop, capacityOf(counts(city.grid)));
    else if (id === "happy") {
      city.cheatHappy = !city.cheatHappy;
      if (city.cheatHappy) city.happy = 100;
    } else if (id === "free") city.cheatFree = !city.cheatFree;
    else if (id === "upkeep") city.cheatUpkeep = !city.cheatUpkeep;
    else if (id === "win") {
      city.pop = Math.max(city.pop, target);
      this.checkEnd();
    }
    this.events.onHud?.();
    if (this.match.result) this.finish();
  }

  private buildMatch(index: number): MiniCityMatch {
    const level = levelConfig(index);
    const generated = generateBase(level.mapSeed >>> 0, level);
    const city =
      makeCity(generated.base, level.startMoney, level.startPop) ??
      makeCity(generated.base, START_MONEY, START_POP);
    if (!city) throw new Error("City Builder: generated map has no buildable frontage.");
    return {
      levelIndex: index,
      level,
      seed: generated.seed,
      city,
      round: 0,
      events: level.events.map((event) => ({ event, fired: false })),
      eventNote: "",
      phase: "playing",
      result: null,
      cheated: false,
    };
  }

  private afterAction(): void {
    const match = this.match;
    match.round += 1;
    tickCity(match.city);
    this.applyDueEvents();
    this.checkEnd();
    this.events.onHud?.();
    if (match.phase === "over") this.finish();
  }

  private applyDueEvents(): void {
    const match = this.match;
    for (const entry of match.events) {
      if (entry.fired || match.round < entry.event.atRound) continue;
      entry.fired = true;
      applyEvent(match.city, entry.event);
      if (entry.event.text) match.eventNote = entry.event.text;
    }
  }

  private checkEnd(): void {
    const match = this.match;
    const target = match.level.targetPop || DEFAULT_TARGET;
    const strikeLimit = match.level.strikes || DEFAULT_STRIKES;
    const roundLimit = match.level.rounds || DEFAULT_ROUNDS;
    if (match.city.strikes >= strikeLimit) {
      match.result = { won: false, reason: "bankrupt" };
      match.phase = "over";
      return;
    }
    if (match.city.pop >= target) {
      match.result = { won: true, reason: "target" };
      match.phase = "over";
      return;
    }
    if (match.round >= roundLimit) {
      match.result = { won: match.city.pop >= target, reason: "census" };
      match.phase = "over";
    }
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    const match = this.match;
    const result = match.result;
    if (!result) return;
    const score = scoreOf(match.city, match.round);
    let best = false;
    if (!match.cheated) {
      if (result.won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      }
      const key = String(this.levelIndex);
      const previous = this.progress.best[key];
      if (result.won && (!previous || score > previous.score)) {
        this.progress.best[key] = {
          score,
          pop: Math.round(match.city.pop),
          money: Math.floor(match.city.money),
          rounds: match.round,
        };
        best = true;
      }
      saveProgress(this.progress);
    }
    const e = economy(match.city);
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: match.level.name,
      won: result.won,
      reason: result.reason,
      pop: Math.round(match.city.pop),
      target: match.level.targetPop,
      money: Math.floor(match.city.money),
      happy: Math.round(e.happy),
      strikes: match.city.strikes,
      strikeLimit: match.level.strikes,
      rounds: match.round,
      roundLimit: match.level.rounds,
      score,
      best,
      cheated: match.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
