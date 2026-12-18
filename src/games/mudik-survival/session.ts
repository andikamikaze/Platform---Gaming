/*
 * Mudik Survival session: vehicle/goal selection, run state, seeded
 * legs, meta unlocks (bus after any finish, train after a 300+ score).
 */
import {
  TOTAL_LEGS,
  freshRun,
  mulberry32,
  resolveLeg,
  runScore,
  type DestId,
  type GoalId,
  type LegAction,
  type RunState,
  type VehicleId,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.mudik-survival";
const SCHEMA = 1;

export interface MudikProgress {
  schema: number;
  bestScore: number;
  runs: number;
  finishes: number;
  unlocked: VehicleId[];
}

export interface MudikEvents {
  onHud?: () => void;
  onResult?: (score: number, won: boolean) => void;
}

function loadProgress(): MudikProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<MudikProgress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        runs: Math.max(0, Math.floor(Number(raw.runs) || 0)),
        finishes: Math.max(0, Math.floor(Number(raw.finishes) || 0)),
        unlocked: Array.isArray(raw.unlocked) ? (raw.unlocked as VehicleId[]) : ["motor", "mobil"],
      };
    }
  } catch {
    /* fresh */
  }
  return { schema: SCHEMA, bestScore: 0, runs: 0, finishes: 0, unlocked: ["motor", "mobil"] };
}

export class MudikSession {
  phase: "pickVehicle" | "pickDestination" | "pickGoal" | "run" | "done" = "pickVehicle";
  pendingVehicle: VehicleId | null = null;
  pendingDest: DestId = "kampung";
  run: RunState | null = null;
  score = 0;

  private progress: MudikProgress = loadProgress();
  private readonly events: MudikEvents;
  private seedCounter = 1;

  constructor(events: MudikEvents = {}) {
    this.events = events;
    try {
      const raw = globalThis.localStorage?.getItem(`${STORAGE_KEY}.seed`);
      this.seedCounter = raw ? Math.max(1, Math.floor(Number(raw) || 1)) : 1;
    } catch {
      this.seedCounter = 1;
    }
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  isUnlocked(id: VehicleId): boolean {
    return this.progress.unlocked.includes(id);
  }

  restart(): void {
    this.phase = "pickVehicle";
    this.pendingVehicle = null;
    this.pendingDest = "kampung";
    this.run = null;
    this.score = 0;
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and returns to the run setup. */
  newGame(): void {
    this.progress = { schema: SCHEMA, bestScore: 0, runs: 0, finishes: 0, unlocked: ["motor", "mobil"] };
    this.seedCounter = 1;
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.progress));
      globalThis.localStorage?.removeItem(`${STORAGE_KEY}.seed`);
    } catch {
      /* session-only */
    }
    this.restart();
  }

  pickVehicle(id: VehicleId): boolean {
    if (!this.isUnlocked(id)) return false;
    this.pendingVehicle = id;
    this.phase = "pickDestination";
    this.events.onHud?.();
    return true;
  }

  pickDestination(dest: DestId): void {
    if (this.phase !== "pickDestination") return;
    this.pendingDest = dest;
    this.phase = "pickGoal";
    this.events.onHud?.();
  }

  pickGoal(goal: GoalId): void {
    if (this.phase !== "pickGoal" || !this.pendingVehicle) return;
    this.run = freshRun(this.pendingVehicle, goal, this.pendingDest);
    this.phase = "run";
    this.events.onHud?.();
  }

  act(action: LegAction): void {
    if (this.phase !== "run" || !this.run || this.run.over) return;
    const rng = mulberry32(this.seedCounter * 7919 + this.run.legs * 104729);
    this.seedCounter += 1;
    try {
      globalThis.localStorage?.setItem(`${STORAGE_KEY}.seed`, String(this.seedCounter));
    } catch {
      /* session-only */
    }
    this.run = resolveLeg(this.run, action, rng);
    if (this.run.over) {
      this.phase = "done";
      this.score = runScore(this.run);
      this.progress = {
        schema: SCHEMA,
        bestScore: Math.max(this.progress.bestScore, this.score),
        runs: this.progress.runs + 1,
        finishes: this.progress.finishes + (this.run.won ? 1 : 0),
        unlocked: [
          ...new Set<VehicleId>([
            ...this.progress.unlocked,
            ...(this.run.won ? (["bus"] as VehicleId[]) : []),
            ...(this.score >= 300 ? (["kereta"] as VehicleId[]) : []),
          ]),
        ],
      };
      try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.progress));
      } catch {
        /* session-only */
      }
      this.events.onResult?.(this.score, this.run.won);
    }
    this.events.onHud?.();
  }

  get totalLegs(): number {
    return TOTAL_LEGS;
  }
}
