/*
 * EDM Pad play session: campaign state machine, loop studio and progress.
 * The rules live in logic.ts/levels.ts; this file keeps the state the Phaser
 * scene renders and the GameShell HUD reads. Progress uses the
 * gamespace.v2.edm-pad namespace (legacy edmPad* keys are ignored).
 */
import {
  BASE_STEP_MS,
  LIVES,
  MAX_HITS,
  PADS,
  PHASE_CYCLES,
  STEPS,
  TOL,
  type EdmEvent,
  type EdmHit,
  type EchoJudgement,
  judgeEcho,
  levelStepMs,
  levelTol,
  levelTarget,
} from "./logic";
import { CAMPAIGN_LEVELS, type EdmPadLevel, levelConfig } from "./levels";
import type { EdmPadOnlineAction } from "./online";

const STORAGE_KEY = "gamespace.v2.edm-pad";
const SCHEMA = 1;
const MAX_SAVED_LOOPS = 12;
const END_DELAY_MS = 1400;
const SLOW_STEP_MS = 240;

export type EdmMode = "free" | "loop" | "battle";
export type EdmPhase = "preview" | "input" | "end" | "over";
export type CheatKey = "lives" | "slow" | "lenient" | "reveal" | "auto";

export interface SavedLoop {
  id: number;
  name: string;
  hits: EdmEvent[];
}

export interface EdmProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  loops: SavedLoop[];
}

export interface EchoResult extends EchoJudgement {
  level: number;
  lives: number;
  score: number;
}

export interface BattleResult {
  level: number;
  score: number;
  bestLevel: number;
  bestScore: number;
  reachedEndless: boolean;
  cheated: boolean;
}

export interface EdmSessionEvents {
  onHud?: () => void;
  onEcho?: (result: EchoResult) => void;
  onBattleResult?: (result: BattleResult) => void;
}

/** Minimal bridge the online controller implements for the session. */
export interface EdmPadOnlineLink {
  readonly seat: number;
  send(action: EdmPadOnlineAction): void;
}

export interface StepTick {
  step: number;
  cycle: number;
  /** Pads to flash for this step: preview playback, loop playback or auto-echo. */
  flashes: number[];
}

export class EdmPadSession {
  mode: EdmMode = "battle";
  phase: EdmPhase = "preview";
  levelIndex = 1;
  lives = LIVES;
  score = 0;
  events: EdmEvent[] = [];
  hits: EdmHit[] = [];
  targetScore = 1;
  levelTolerance = TOL;
  baseStepMs = BASE_STEP_MS;
  loopPlaying = false;
  loopRecording = true;
  loopHits: EdmEvent[] = [];
  loopStep = 0;
  readonly cheats: Record<CheatKey, boolean> = {
    lives: false,
    slow: false,
    lenient: false,
    reveal: false,
    auto: false,
  };
  cheated = false;
  lastEcho: EchoResult | null = null;
  online: EdmPadOnlineLink | null = null;

  private readonly callbacks: EdmSessionEvents;
  private progress: EdmProgress;
  private clockMs = 0;
  private lastAbs = -1;
  private endDelay = 0;
  private pendingOk = false;
  private loopPosMs = 0;
  private loopLastAbs = -1;

  constructor(callbacks: EdmSessionEvents = {}) {
    this.callbacks = callbacks;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.applyLevel(this.levelIndex);
  }

  /* -------------------------------- getters ------------------------------- */

  get level(): EdmPadLevel {
    return levelConfig(this.levelIndex);
  }

  get stepMs(): number {
    return this.cheats.slow ? Math.max(this.baseStepMs, SLOW_STEP_MS) : this.baseStepMs;
  }

  get tolerance(): number {
    return this.cheats.lenient ? 3 : Math.max(TOL, this.levelTolerance);
  }

  get currentStep(): number {
    return Math.floor(this.clockMs / this.stepMs) % STEPS;
  }

  get currentCycle(): number {
    return Math.floor(Math.floor(this.clockMs / this.stepMs) / STEPS);
  }

  get modeLabel(): string {
    if (this.online) return "Shared jam";
    if (this.mode === "free") return "Free jam";
    if (this.mode === "loop") return "Loop studio";
    return "VS Bot";
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS ? `E${this.levelIndex}` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  get scoreLabel(): string {
    if (this.mode === "loop") return String(this.loopHits.length);
    return this.mode === "battle" ? String(this.score) : "0";
  }

  get livesLabel(): string {
    let label = "";
    for (let index = 0; index < LIVES; index += 1) label += index < this.lives ? "♥" : "♡";
    return label;
  }

  get targetLabel(): string {
    return this.mode === "battle" ? String(this.targetScore) : "—";
  }

  get bestLabel(): string {
    return this.progress.bestLevel > 0 ? `R${this.progress.bestLevel}` : "—";
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get savedLoops(): readonly SavedLoop[] {
    return this.progress.loops;
  }

  get isOver(): boolean {
    return this.phase === "over";
  }

  /* --------------------------------- clock -------------------------------- */

  /**
   * Advances the sequencer by `deltaMs` and returns the step that was reached,
   * or null when nothing changed. Purely time based, so pausing the scene is
   * enough to freeze the game.
   */
  advance(deltaMs: number): StepTick | null {
    const delta = Math.max(0, Math.min(250, deltaMs));
    if (this.mode === "loop") return this.advanceLoop(delta);
    if (this.mode !== "battle" || this.phase === "over") return null;

    if (this.phase === "end") {
      this.endDelay -= delta;
      if (this.endDelay <= 0) this.afterEcho();
      return null;
    }

    this.clockMs += delta;
    const abs = Math.floor(this.clockMs / this.stepMs);
    if (abs === this.lastAbs) return null;
    this.lastAbs = abs;
    const step = abs % STEPS;
    const cycle = Math.floor(abs / STEPS);
    const flashes: number[] = [];

    if (this.phase === "preview") {
      for (const event of this.events) {
        if (event.step === step) flashes.push(event.pad);
      }
    } else if (this.phase === "input" && this.cheats.auto) {
      for (const event of this.events) {
        if (event.step !== step) continue;
        this.recordHit(event.pad);
        flashes.push(event.pad);
      }
    }

    const cycles = this.phase === "preview" ? PHASE_CYCLES.preview : this.phase === "input" ? PHASE_CYCLES.input : 0;
    if (cycles > 0 && cycle >= cycles) {
      if (this.phase === "preview") this.beginInput();
      else if (this.phase === "input") this.judge();
    }
    return { step, cycle, flashes };
  }

  private advanceLoop(delta: number): StepTick | null {
    if (!this.loopPlaying) return null;
    this.loopPosMs += delta;
    const abs = Math.floor(this.loopPosMs / BASE_STEP_MS);
    if (abs === this.loopLastAbs) return null;
    this.loopLastAbs = abs;
    const step = abs % STEPS;
    this.loopStep = step;
    return { step, cycle: Math.floor(abs / STEPS), flashes: this.loopHits.filter((hit) => hit.step === step).map((hit) => hit.pad) };
  }

  /* ------------------------------ battle flow ----------------------------- */

  private applyLevel(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    const level = levelConfig(this.levelIndex);
    this.events = level.events.map((event) => ({ step: event.step, pad: event.pad }));
    this.targetScore = levelTarget(level.targetScore, this.events.length);
    this.levelTolerance = levelTol(level.tol);
    this.baseStepMs = levelStepMs(level.bpm);
    this.hits = [];
    this.clockMs = 0;
    this.lastAbs = -1;
    this.phase = "preview";
    this.endDelay = 0;
    this.lastEcho = null;
  }

  private beginInput(): void {
    this.phase = "input";
    this.hits = [];
    this.clockMs = 0;
    this.lastAbs = -1;
    this.callbacks.onHud?.();
  }

  private recordHit(pad: number): void {
    if (this.hits.length >= MAX_HITS) return;
    this.hits.push({ step: this.currentStep, pad, cycle: this.currentCycle });
  }

  private judge(): void {
    const judgement = judgeEcho(this.hits, this.events, this.tolerance, PHASE_CYCLES.input, this.targetScore);
    this.pendingOk = judgement.ok;
    if (judgement.ok) {
      this.score += Math.max(1, judgement.matched);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
      if (!this.cheated) saveProgress(this.progress);
    } else if (!this.cheats.lives) {
      this.lives -= 1;
    }

    const result: EchoResult = { ...judgement, level: this.levelIndex, lives: this.lives, score: this.score };
    this.lastEcho = result;
    this.phase = this.lives <= 0 ? "over" : "end";
    this.endDelay = END_DELAY_MS;
    this.callbacks.onEcho?.(result);
    this.callbacks.onHud?.();

    if (this.phase === "over") {
      if (!this.cheated) saveProgress(this.progress);
      this.callbacks.onBattleResult?.({
        level: this.levelIndex,
        score: this.score,
        bestLevel: this.progress.bestLevel,
        bestScore: this.progress.bestScore,
        reachedEndless: this.levelIndex >= CAMPAIGN_LEVELS,
        cheated: this.cheated,
      });
    }
  }

  private afterEcho(): void {
    if (this.phase === "over") return;
    this.applyLevel(this.pendingOk ? this.levelIndex + 1 : this.levelIndex);
    this.callbacks.onHud?.();
  }

  /* --------------------------------- input -------------------------------- */

  /** A pad press from keyboard, touch or canvas. Returns pads to flash. */
  hit(pad: number): number[] {
    const value = Math.max(0, Math.min(PADS - 1, Math.floor(pad)));
    if (this.online) {
      this.online.send({ type: "hit", pad: value, step: this.loopStep });
      this.callbacks.onHud?.();
      return [value];
    }
    if (this.mode === "loop") {
      if (!this.loopPlaying) {
        this.loopPlaying = true;
        this.loopPosMs = 0;
        this.loopLastAbs = -1;
      }
      if (this.loopRecording && !this.loopHits.some((hit) => hit.step === this.loopStep && hit.pad === value)) {
        this.loopHits.push({ step: this.loopStep, pad: value });
      }
      this.callbacks.onHud?.();
      return [value];
    }
    if (this.mode === "battle" && this.phase === "input") {
      this.recordHit(value);
      this.callbacks.onHud?.();
    }
    return [value];
  }

  /* -------------------------------- modes --------------------------------- */

  setMode(mode: EdmMode): void {
    if (this.online && mode !== "loop") return;
    if (this.mode === mode) return;
    this.mode = mode;
    this.loopPlaying = false;
    if (mode === "battle") this.restartBattle();
    this.callbacks.onHud?.();
  }

  restart(): void {
    if (this.mode === "loop") this.restartLoop();
    else if (this.mode === "battle") this.restartBattle();
  }

  restartBattle(): void {
    this.lives = LIVES;
    this.score = 0;
    this.applyLevel(this.progress.unlocked);
    this.callbacks.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.mode = "battle";
    this.lives = LIVES;
    this.score = 0;
    this.loopHits = [];
    this.loopPlaying = false;
    this.loopPosMs = 0;
    this.loopLastAbs = -1;
    this.cheated = Object.values(this.cheats).some(Boolean);
    this.applyLevel(1);
    this.callbacks.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): void {
    if (this.online) return;
    this.lives = LIVES;
    this.score = 0;
    this.applyLevel(Math.max(1, Math.floor(index)));
    this.cheated = true;
    this.callbacks.onHud?.();
  }

  /* -------------------------------- online -------------------------------- */

  /** Switches the session to the shared jam; offline play is untouched. */
  enableOnline(link: EdmPadOnlineLink): void {
    this.online = link;
    this.setMode("loop");
  }

  destroyOnline(): void {
    this.online = null;
  }

  /** Mirrors the host-authoritative shared pattern into the loop player. */
  applyOnlineState(pattern: readonly EdmEvent[], playing: boolean): void {
    this.loopHits = pattern.map((event) => ({ step: event.step, pad: event.pad }));
    this.loopPlaying = playing;
    this.callbacks.onHud?.();
  }

  /* -------------------------------- cheats -------------------------------- */

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    this.callbacks.onHud?.();
    return this.cheats[key];
  }

  /* ----------------------------- loop studio ------------------------------ */

  toggleLoopPlay(): void {
    if (this.online) {
      this.online.send({ type: "play" });
      return;
    }
    this.loopPlaying = !this.loopPlaying;
    this.loopPosMs = this.loopPlaying ? this.loopPosMs : 0;
    this.loopLastAbs = -1;
    this.callbacks.onHud?.();
  }

  stopLoop(): void {
    this.loopPlaying = false;
    this.loopPosMs = 0;
    this.loopLastAbs = -1;
    this.loopStep = 0;
    this.callbacks.onHud?.();
  }

  restartLoop(): void {
    if (this.online) {
      this.online.send({ type: "clear" });
      this.online.send({ type: "play" });
      return;
    }
    this.loopPosMs = 0;
    this.loopLastAbs = -1;
    this.loopPlaying = true;
    this.callbacks.onHud?.();
  }

  toggleLoopRecord(): boolean {
    this.loopRecording = !this.loopRecording;
    this.callbacks.onHud?.();
    return this.loopRecording;
  }

  clearLoop(): void {
    if (this.online) {
      this.online.send({ type: "clear" });
      return;
    }
    this.loopHits = [];
    this.callbacks.onHud?.();
  }

  saveLoop(): SavedLoop | null {
    if (this.loopHits.length === 0) return null;
    const id = this.progress.loops.reduce((max, loop) => Math.max(max, loop.id), 0) + 1;
    const saved: SavedLoop = {
      id,
      name: `Loop ${this.progress.loops.length + 1}`,
      hits: this.loopHits.map((hit) => ({ step: hit.step, pad: hit.pad })),
    };
    this.progress.loops = [...this.progress.loops.slice(-(MAX_SAVED_LOOPS - 1)), saved];
    saveProgress(this.progress);
    this.callbacks.onHud?.();
    return saved;
  }

  playSavedLoop(id: number): boolean {
    const saved = this.progress.loops.find((loop) => loop.id === id);
    if (!saved) return false;
    this.loopHits = saved.hits.map((hit) => ({ step: hit.step, pad: hit.pad }));
    this.loopPosMs = 0;
    this.loopLastAbs = -1;
    this.loopPlaying = true;
    this.callbacks.onHud?.();
    return true;
  }

  deleteSavedLoop(id: number): void {
    this.progress.loops = this.progress.loops.filter((loop) => loop.id !== id);
    saveProgress(this.progress);
    this.callbacks.onHud?.();
  }

  /* ------------------------------- helpers -------------------------------- */

  hintSteps(): EdmEvent[] {
    return this.events.map((event) => ({ step: event.step, pad: event.pad }));
  }

  revealedEvents(): EdmEvent[] {
    if (!this.cheats.reveal) return [];
    if (this.phase !== "preview" && this.phase !== "input") return [];
    return this.events;
  }
}

function freshProgress(): EdmProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, loops: [] };
}

function sanitizeLoops(raw: unknown): SavedLoop[] {
  if (!Array.isArray(raw)) return [];
  const loops: SavedLoop[] = [];
  for (const entry of raw.slice(0, MAX_SAVED_LOOPS)) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as { id?: unknown; name?: unknown; hits?: unknown };
    if (!Array.isArray(record.hits)) continue;
    const hits: EdmEvent[] = [];
    for (const hit of record.hits) {
      if (!hit || typeof hit !== "object") continue;
      const value = hit as { step?: unknown; pad?: unknown };
      const step = Math.floor(Number(value.step));
      const pad = Math.floor(Number(value.pad));
      if (!Number.isFinite(step) || !Number.isFinite(pad)) continue;
      if (step < 0 || step >= STEPS || pad < 0 || pad >= PADS) continue;
      hits.push({ step, pad });
    }
    if (hits.length === 0) continue;
    loops.push({
      id: Math.max(1, Math.floor(Number(record.id) || loops.length + 1)),
      name: typeof record.name === "string" && record.name ? record.name : `Loop ${loops.length + 1}`,
      hits,
    });
  }
  return loops;
}

function loadProgress(): EdmProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<EdmProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      loops: sanitizeLoops(raw.loops),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: EdmProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
