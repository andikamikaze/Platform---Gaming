/*
 * Traffic Control play session: campaign progress, best score, duel shifts,
 * cheats and hint. Rules live in logic.ts; the Phaser scene only renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * trafficControlCampaign_v1 / trafficControlBest keys are ignored.
 */
import {
  CAMPAIGN_LEVELS,
  MAX_PREDEFINED,
  SHIFT_MS,
  evaluateEnd,
  hintFor,
  lanesFor,
  makeState,
  mapFromDef,
  mulberry32,
  stepGame,
  switchLights,
  type CheatAction,
  type CheatKey,
  type Hint,
  type OverInfo,
  type TrafficMap,
  type TrafficMode,
  type TrafficState,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.traffic-control";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

interface TrafficProgress {
  schema: number;
  unlocked: number;
  best: number;
}

export interface TrafficResult {
  level: number;
  endless: boolean;
  duel: boolean;
  won: boolean;
  kind: OverInfo["kind"];
  winner: number | null;
  fault: number;
  passed: number;
  target: number;
  best: number;
  cheated: boolean;
}

export interface TrafficSessionEvents {
  onHud?: () => void;
  onResult?: (result: TrafficResult) => void;
}

function freshProgress(): TrafficProgress {
  return { schema: SCHEMA, unlocked: 1, best: 0 };
}

function loadProgress(): TrafficProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<TrafficProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best = Number(raw.best);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      best: Number.isFinite(best) && best > 0 ? Math.floor(best) : 0,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TrafficProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Traffic Control campaign run plus its progress and cheats. */
export class TrafficSession {
  levelIndex = 1;
  map: TrafficMap;
  state: TrafficState;
  mode: TrafficMode = "solo";
  cheated = false;

  private progress: TrafficProgress;
  private rng: () => number;
  private practice = false;
  private reported = false;
  private readonly events: TrafficSessionEvents;

  constructor(events: TrafficSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, this.progress.unlocked));
    this.map = mapFromDef(levelConfig(this.levelIndex), this.levelIndex);
    this.rng = mulberry32((this.map.seed ^ 0x2545f491) >>> 0);
    this.state = makeState(this.map, {
      mode: this.mode,
      phase: "intro",
      level: this.levelIndex,
      rng: this.rng,
    });
  }

  /* ------------------------------- accessors ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): number {
    return this.progress.best;
  }

  get endless(): boolean {
    return this.levelIndex > MAX_PREDEFINED;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  get queueLimit(): number {
    return this.map.gridlock - 1;
  }

  isMyTurn(): boolean {
    return this.state.phase === "running" && (this.state.mode === "solo" || this.state.controller === 0);
  }

  seatName(seat: number): string {
    if (this.state.mode === "solo") return "You";
    return seat === 0 ? "You" : "Bot";
  }

  /* ------------------------------- lifecycle ------------------------------- */

  private load(index: number, phase: TrafficState["phase"], emit: boolean): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.map = mapFromDef(levelConfig(this.levelIndex), this.levelIndex);
    this.rng = mulberry32((this.map.seed ^ 0x2545f491) >>> 0);
    this.state = makeState(this.map, { mode: this.mode, phase, level: this.levelIndex, rng: this.rng });
    this.cheated = false;
    this.practice = false;
    this.reported = false;
    if (emit) this.events.onHud?.();
  }

  startGame(): void {
    if (this.state.phase !== "intro") return;
    this.state.phase = "running";
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex, "running", true);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.mode = "solo";
    this.load(1, "running", true);
  }

  next(): void {
    this.load(this.levelIndex + 1, "running", true);
  }

  prev(): void {
    this.load(this.levelIndex - 1, "running", true);
  }

  goTo(index: number): void {
    this.load(index, "intro", true);
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
    this.goTo(index);
    this.practice = true;
  }

  setMode(mode: TrafficMode): void {
    if (this.state.phase !== "intro" && this.state.phase !== "over") return;
    this.mode = mode;
    this.state.mode = mode;
    this.state.controller = mode === "duel" ? (this.rng() < 0.5 ? 0 : 1) : 0;
    this.state.first = this.state.controller;
    this.state.scores = [0, 0];
    this.state.shiftLeft = SHIFT_MS;
    this.events.onHud?.();
  }

  /* --------------------------------- ticking -------------------------------- */

  tick(dtMs: number): void {
    if (this.state.phase !== "running") return;
    const dt = Math.min(120, dtMs) * (this.state.cheats.slow ? 0.55 : 1);
    stepGame(this.state, dt, this.rng);
    if (this.state.over && !this.reported) this.settle();
  }

  /* --------------------------------- input ---------------------------------- */

  trySwitch(): boolean {
    if (!this.isMyTurn() || this.state.yellow > 0) return false;
    const changed = switchLights(this.state, this.map, lanesFor(this.map));
    if (changed) this.events.onHud?.();
    return changed;
  }

  hint(): Hint {
    return hintFor(this.state, this.map, lanesFor(this.map));
  }

  /* --------------------------------- cheats --------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    const on = !this.state.cheats[key];
    this.state.cheats[key] = on;
    this.state.cheated = true;
    this.cheated = true;
    this.events.onHud?.();
    return on;
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.state.cheats[key];
  }

  cheatAction(action: CheatAction): void {
    this.state.cheated = true;
    this.cheated = true;
    if (action === "pass5" && this.state.phase === "running") {
      this.state.passed += 5;
      this.state.scores[this.state.controller === 0 ? 0 : 1] += 5;
      evaluateEnd(this.state);
    } else if (action === "clear") {
      this.state.cars = [];
      this.state.pending = [];
    } else if (action === "skip" && this.state.yellow > 0) {
      this.state.yellow = 0;
      this.state.green = this.state.green === "ns" ? "ew" : "ns";
      this.state.greenFor = 0;
    }
    if (this.state.over && !this.reported) this.settle();
    this.events.onHud?.();
  }

  /* --------------------------------- result --------------------------------- */

  private settle(): void {
    const over = this.state.over;
    if (!over || this.reported) return;
    this.reported = true;
    const won = over.kind === "win";
    if (this.state.mode === "solo" && !this.practice) {
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      }
      if (!this.cheated && this.state.passed > this.progress.best) {
        this.progress.best = this.state.passed;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      endless: this.endless,
      duel: this.state.mode !== "solo",
      won,
      kind: over.kind,
      winner: over.winner,
      fault: over.fault,
      passed: this.state.passed,
      target: this.map.target,
      best: this.progress.best,
      cheated: this.cheated,
    });
  }
}
