/*
 * Boat Slalom play session: match flow, the local run, the rival simulation,
 * cheats, hint and campaign progress. Rules/physics live in logic.ts; the
 * scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy boatSlalomCampaign_v1
 * key is intentionally ignored (the migration resets progress).
 */
import {
  BASE_SPEED,
  BOAT_HALF,
  CAMPAIGN_LEVELS,
  DEFAULT_GATES,
  FIXED_DT,
  PATROL_PENALTY,
  BUOY_PENALTY,
  MISS_PENALTY,
  type BoatSlalomLevel,
  type Course,
  type PathSample,
  type RunStats,
  START_X,
  TRAIL_LEN,
  clamp,
  clampBank,
  judgeGate,
  makeCourse,
  patrolX,
  simulateRun,
  steer,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.boat-slalom";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;
const BOT_DELAY = 0.9;

export type Seat = 0 | 1;
export type MatchPhase = "ready" | "running" | "done";
export type CheatKey = "slow" | "wide" | "free" | "ghost" | "auto" | "turbo" | "showGhost";

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["slow", "Slow motion"],
  ["wide", "Wide gates"],
  ["free", "No penalties"],
  ["ghost", "Ghost hull"],
  ["auto", "Auto-steer"],
  ["turbo", "Turbo engine"],
  ["showGhost", "Rival ghost"],
];

export interface InputState {
  left: boolean;
  right: boolean;
  pointerDir: number;
}

export interface FxEvent {
  t: number;
  z: number;
  x: number;
  label: string;
  color: string;
}

/** One live player run. Mirrors the legacy localRun object. */
export interface PlayerRun {
  t: number;
  elapsed: number;
  z: number;
  x: number;
  vx: number;
  pens: number;
  clean: number;
  hits: number;
  missed: number;
  patrolHits: number;
  driftHits: number;
  next: number;
  trail: Array<{ z: number; x: number }>;
  path: PathSample[];
  sAcc: number;
  cool: number[];
  dcool: number[];
  pre: number;
  glide: number;
  assisted: boolean;
  hintTime: number;
  fx: FxEvent[];
}

export interface MatchResult {
  level: number;
  name: string;
  won: boolean;
  player: RunStats;
  rival: RunStats;
  target: number;
  targetMet: boolean;
  best: boolean;
  assisted: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface BoatSlalomEvents {
  onHud?: () => void;
  onMatchEnd?: (result: MatchResult) => void;
}

export interface BoatSlalomDeps {
  random?: () => number;
}

export interface BoatProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestTotals: Record<string, number>;
  bestTotal: number | null;
}

export interface ProgressUpdate {
  progress: BoatProgress;
  best: boolean;
}

function freshProgress(): BoatProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestTotals: {}, bestTotal: null };
}

function loadProgress(): BoatProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<BoatProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const totals: Record<string, number> = {};
    if (raw.bestTotals && typeof raw.bestTotals === "object") {
      for (const [key, value] of Object.entries(raw.bestTotals)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > 0) totals[key] = numeric;
      }
    }
    const best = Number(raw.bestTotal);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestTotals: totals,
      bestTotal: Number.isFinite(best) && best > 0 ? best : null,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BoatProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/**
 * Pure progress bookkeeping for a finished match. Only a clean win advances
 * the campaign and saves a best total (legacy rule: assisted runs do not).
 */
export function updateProgress(
  progress: BoatProgress,
  round: { level: number; total: number; won: boolean; assisted: boolean },
): ProgressUpdate {
  if (!round.won || round.assisted) return { progress, best: false };
  const next: BoatProgress = {
    ...progress,
    bestTotals: { ...progress.bestTotals },
  };
  let best = false;
  const key = String(round.level);
  const previous = next.bestTotals[key];
  if (previous === undefined || round.total < previous) {
    next.bestTotals[key] = round.total;
    best = true;
  }
  if (next.bestTotal === null || round.total < next.bestTotal) next.bestTotal = round.total;
  next.unlocked = Math.max(next.unlocked, Math.min(round.level + 1, UNLOCKED_CAP));
  next.bestLevel = Math.max(next.bestLevel, round.level);
  return { progress: next, best };
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export class BoatSlalomSession {
  levelIndex = 1;
  level: BoatSlalomLevel;
  course: Course;
  order: [Seat, Seat] = [0, 1];
  turn: 0 | 1 = 0;
  phase: MatchPhase = "ready";
  results: [RunStats | null, RunStats | null] = [null, null];
  localRun: PlayerRun | null = null;
  cheats: Record<CheatKey, boolean> = {
    slow: false,
    wide: false,
    free: false,
    ghost: false,
    auto: false,
    turbo: false,
    showGhost: true,
  };

  private progress: BoatProgress;
  private acc = 0;
  private botAt = 0;
  private readonly events: BoatSlalomEvents;
  private readonly random: () => number;

  constructor(events: BoatSlalomEvents = {}, deps: BoatSlalomDeps = {}) {
    this.events = events;
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.course = makeCourse(this.level);
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get currentSeat(): Seat {
    return this.order[this.turn];
  }

  get gateCount(): number {
    return this.course.gateCount || this.course.gates.length || DEFAULT_GATES;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get bestTotalForLevel(): number | null {
    const value = this.progress.bestTotals[String(this.levelIndex)];
    return value === undefined ? null : value;
  }

  get bestTotal(): number | null {
    return this.progress.bestTotal;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get gateExtra(): number {
    return this.cheats.wide ? 44 : 0;
  }

  get matchWon(): boolean {
    const player = this.results[0];
    const rival = this.results[1];
    if (!player || !rival) return false;
    return player.total <= rival.total;
  }

  /* ------------------------------- campaign ------------------------------ */

  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.course = makeCourse(this.level);
    this.order = this.random() < 0.5 ? [0, 1] : [1, 0];
    this.turn = 0;
    this.phase = "ready";
    this.results = [null, null];
    this.localRun = null;
    this.acc = 0;
    this.botAt = this.order[0] === 1 ? BOT_DELAY : 0;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
    this.events.onHud?.();
  }

  canNavigate(index: number): boolean {
    if (index < 1) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /* --------------------------------- match ------------------------------- */

  /** Starts the player's run when it is their turn. */
  startRun(): boolean {
    if (this.phase !== "ready" || this.currentSeat !== 0 || this.localRun) return false;
    this.localRun = this.createRun();
    this.phase = "running";
    this.acc = 0;
    this.events.onHud?.();
    return true;
  }

  /** Advances the clock, the fixed-step physics and the rival timer. */
  advance(dtReal: number, input: InputState): void {
    if (this.phase === "done") return;
    if (this.phase === "ready" && this.currentSeat === 1) {
      this.botAt -= dtReal;
      if (this.botAt <= 0) this.runRival();
      return;
    }
    const run = this.localRun;
    if (!run) return;
    if (run.pre > 0) {
      run.pre -= dtReal;
      return;
    }
    this.acc += dtReal * (this.cheats.slow ? 0.55 : 1);
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 8 && this.localRun) {
      this.stepPhysics(input);
      this.acc -= FIXED_DT;
      steps += 1;
    }
    const active = this.localRun;
    if (active && active.glide > 0) {
      active.glide -= dtReal;
      if (active.glide <= 0) this.finishLocalRun();
    }
    const remaining = this.localRun;
    if (remaining) remaining.fx = remaining.fx.filter((fx) => remaining.t - fx.t < 1.2);
  }

  /** Hint: two seconds of auto-steering. Marks the run as assisted. */
  hint(): boolean {
    const run = this.localRun;
    if (!run || this.phase !== "running") return false;
    run.hintTime = Math.max(run.hintTime, 2);
    run.assisted = true;
    this.events.onHud?.();
    return true;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (key !== "showGhost" && this.cheats[key] && this.localRun) this.localRun.assisted = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  /* ------------------------------- internals ------------------------------ */

  private createRun(): PlayerRun {
    return {
      t: 0,
      elapsed: 0,
      z: 0,
      x: START_X,
      vx: 0,
      pens: 0,
      clean: 0,
      hits: 0,
      missed: 0,
      patrolHits: 0,
      driftHits: 0,
      next: 0,
      trail: [],
      path: [],
      sAcc: 0,
      cool: this.course.patrols.map(() => -9),
      dcool: this.course.drifts.map(() => -9),
      pre: 0.9,
      glide: 0,
      assisted: false,
      hintTime: 0,
      fx: [],
    };
  }

  private addFx(run: PlayerRun, z: number, x: number, label: string, color: string): void {
    run.fx.push({ t: run.t, z, x, label, color });
  }

  /** One fixed tick of the legacy player physics. */
  private stepPhysics(input: InputState): void {
    const run = this.localRun;
    if (!run) return;
    const gateCount = this.gateCount;
    const speed = BASE_SPEED * (this.course.speedMult || 1);
    if (
      this.cheats.slow ||
      this.cheats.wide ||
      this.cheats.free ||
      this.cheats.ghost ||
      this.cheats.auto ||
      this.cheats.turbo ||
      run.hintTime > 0
    ) {
      run.assisted = true;
    }
    run.z += speed * (this.cheats.turbo ? 1.22 : 1) * FIXED_DT;
    run.vx += (this.course.wind || 0) * 12 * FIXED_DT;

    let dir: number;
    if (this.cheats.auto || run.hintTime > 0) {
      const gate = this.course.gates[Math.min(run.next, gateCount - 1)];
      const target = gate ? gate.cx : START_X;
      const desired = clamp((target - run.x) * 3, -235, 235);
      dir = desired > run.vx + 12 ? 1 : desired < run.vx - 12 ? -1 : 0;
    } else {
      dir =
        (input.right || input.pointerDir > 0 ? 1 : 0) -
        (input.left || input.pointerDir < 0 ? 1 : 0);
    }
    run.vx = steer(FIXED_DT, run.vx, dir);
    run.x += run.vx * FIXED_DT;
    [run.x, run.vx] = clampBank(this.course, run.z, run.x, run.vx);

    if (!this.cheats.ghost) {
      this.course.patrols.forEach((patrol, index) => {
        const px = patrolX(this.course, patrol, run.t);
        if (
          Math.abs(run.z - patrol.z) < 26 &&
          Math.abs(run.x - px) < 31 &&
          run.t - (run.cool[index] ?? -9) > 1
        ) {
          run.cool[index] = run.t;
          run.patrolHits += 1;
          if (!this.cheats.free) run.pens += PATROL_PENALTY;
          run.vx = (run.x >= px ? 1 : -1) * 90;
          this.addFx(run, patrol.z, px, this.cheats.free ? "GHOST" : "+2s", "#fbbf24");
        }
      });
      this.course.drifts.forEach((drift, index) => {
        if (
          Math.abs(run.z - drift.z) < 24 &&
          Math.abs(run.x - drift.x) < drift.r + BOAT_HALF - 2 &&
          run.t - (run.dcool[index] ?? -9) > 1
        ) {
          run.dcool[index] = run.t;
          run.driftHits += 1;
          if (!this.cheats.free) run.pens += BUOY_PENALTY;
          run.vx = (run.x >= drift.x ? 1 : -1) * 80;
          this.addFx(run, drift.z, drift.x, this.cheats.free ? "LOG" : "+1s", "#fb923c");
        }
      });
    }

    const lastTrail = run.trail[run.trail.length - 1];
    if (!lastTrail || run.z - lastTrail.z >= 8) run.trail.push({ z: run.z, x: run.x });
    while (run.trail.length && run.z - (run.trail[0]?.z ?? run.z) > TRAIL_LEN) run.trail.shift();

    run.t += FIXED_DT;
    if (run.hintTime > 0) run.hintTime = Math.max(0, run.hintTime - FIXED_DT);
    if (run.next < gateCount) {
      run.elapsed += FIXED_DT;
      run.sAcc += FIXED_DT;
      if (run.sAcc >= 0.12) {
        run.sAcc = 0;
        run.path.push([Number(run.t.toFixed(2)), Number(run.z.toFixed(1)), Number(run.x.toFixed(1))]);
      }
      const extra = this.gateExtra;
      while (run.next < gateCount) {
        const gate = this.course.gates[run.next];
        if (!gate || run.z < gate.z) break;
        const verdict = judgeGate(gate, run.x, BOAT_HALF, extra);
        if (verdict === "pass") {
          run.clean += 1;
          this.addFx(run, gate.z, gate.cx, "CLEAN", "#4ade80");
        } else if (verdict === "hit") {
          run.hits += 1;
          if (!this.cheats.free) run.pens += BUOY_PENALTY;
          run.vx = (run.x >= gate.cx ? -1 : 1) * 70;
          this.addFx(run, gate.z, gate.cx, this.cheats.free ? "BUOY" : "+1s", "#fbbf24");
        } else {
          run.missed += 1;
          if (!this.cheats.free) run.pens += MISS_PENALTY;
          this.addFx(run, gate.z, gate.cx, this.cheats.free ? "MISS" : "+3s", "#f87171");
        }
        run.next += 1;
        if (run.next >= gateCount) run.glide = 0.6;
      }
    }
  }

  private finishLocalRun(): void {
    const run = this.localRun;
    if (!run) return;
    this.results[0] = {
      time: round2(run.elapsed),
      pens: run.pens,
      clean: run.clean,
      hits: run.hits,
      missed: run.missed,
      patrolHits: run.patrolHits,
      driftHits: run.driftHits,
      total: round2(run.elapsed + run.pens),
      path: run.path.slice(),
      done: true,
      assisted: run.assisted,
    };
    this.localRun = null;
    this.acc = 0;
    if (this.turn === 0) {
      this.turn = 1;
      this.phase = "ready";
      this.botAt = BOT_DELAY;
    } else {
      this.phase = "done";
      this.finishMatch();
    }
    this.events.onHud?.();
  }

  private runRival(): void {
    const result = simulateRun(this.course, this.level.rival.skill);
    this.results[1] = result;
    if (this.turn === 0) {
      this.turn = 1;
      this.phase = "ready";
    } else {
      this.phase = "done";
      this.finishMatch();
    }
    this.events.onHud?.();
  }

  private finishMatch(): void {
    const player = this.results[0];
    const rival = this.results[1];
    if (!player || !rival) return;
    const won = player.total <= rival.total;
    const update = updateProgress(this.progress, {
      level: this.levelIndex,
      total: player.total,
      won,
      assisted: player.assisted,
    });
    this.progress = update.progress;
    if (won && !player.assisted) saveProgress(this.progress);
    const target = this.level.targetTotal;
    this.events.onMatchEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      player,
      rival,
      target,
      targetMet: target > 0 && player.total <= target,
      best: update.best,
      assisted: player.assisted,
      campaignComplete: won && !player.assisted && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }
}
