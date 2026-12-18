/*
 * Paper.io play session: match state, cheats, hint and campaign progress.
 * Rules live in logic.ts; the scene renders this state and forwards input.
 * No Phaser, no DOM, so the whole loop is testable headlessly.
 */
import {
  CELL_COUNT,
  DX,
  DY,
  type Dir,
  type PaperIoLevel,
  type PaperIoState,
  areaOf,
  hintPath,
  idx,
  inBounds,
  kill,
  newGame,
  reverseDir,
  stepGame,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.paper-io";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export const PLAYER_NAMES = ["You", "Rex", "Ivy", "Zed"] as const;

export type CheatKey = "slow" | "dodge";
export const CHEAT_KEYS: readonly CheatKey[] = ["slow", "dodge"];
export const CHEAT_LABELS: Record<CheatKey, string> = {
  slow: "Slow motion",
  dodge: "Auto-dodge walls",
};
export const CHEAT_DESCRIPTIONS: Record<CheatKey, string> = {
  slow: "Runs the arena at roughly half speed.",
  dodge: "Steers away from walls and your own trail when the current heading is deadly.",
};

export type CheatAction = "time" | "land" | "clear";

export interface PaperIoResult {
  level: number;
  title: string;
  reason: string;
  won: boolean;
  land: number;
  kills: number;
  score: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface PaperIoEvents {
  onHud?: () => void;
  onResult?: (result: PaperIoResult) => void;
  onToast?: (message: string) => void;
}

interface PaperIoProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  current: number;
}

function freshProgress(): PaperIoProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, current: 1 };
}

function loadProgress(): PaperIoProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<PaperIoProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      current: Math.max(1, Math.floor(Number(raw.current) || 1)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: PaperIoProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class PaperIoSession {
  levelIndex = 1;
  level: PaperIoLevel = levelConfig(1);
  game: PaperIoState | null = null;
  targetArea = 1;
  phase: "playing" | "over" = "playing";
  lastResult: PaperIoResult | null = null;
  readonly cheatState: Record<CheatKey, boolean> = { slow: false, dodge: false };

  private readonly events: PaperIoEvents;
  private progress: PaperIoProgress;
  private wantDir = -1;
  private frozen = false;
  private cheated = false;
  private lastHudTick = -1;

  constructor(events: PaperIoEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.begin(Math.min(this.progress.current, this.progress.unlocked));
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get landShare(): number {
    return this.game ? (areaOf(this.game, 0) / CELL_COUNT) * 100 : 0;
  }

  get kills(): number {
    return this.game?.kills[0] ?? 0;
  }

  get timeLeft(): number {
    return this.game ? Math.max(0, this.game.timeLimit - this.game.t) : this.level.time;
  }

  canNavigate(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  start(index: number): void {
    this.begin(index);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    const next = this.levelIndex + 1;
    this.start(this.canNavigate(next) ? next : this.levelIndex);
  }

  previous(): void {
    if (this.canNavigate(this.levelIndex - 1)) this.start(this.levelIndex - 1);
  }

  /** Loads any level for practice; results never save progress or bests. */
  cheatJump(index: number): void {
    this.begin(index, true);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    for (const key of CHEAT_KEYS) this.cheatState[key] = false;
    this.begin(1);
    this.events.onHud?.();
  }

  setDirection(dir: Dir): void {
    this.wantDir = dir;
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  update(dtSeconds: number): void {
    const g = this.game;
    if (!g || this.frozen || this.phase !== "playing") return;
    const dt = Math.min(0.05, Math.max(0, dtSeconds)) * (this.cheatState.slow ? 0.55 : 1);
    if (dt <= 0) return;
    const want = [this.effectiveWant(), -1, -1, -1];
    const result = stepGame(g, dt, want);
    this.checkEnd(result.deaths);
    this.maybeHud();
  }

  hint(): number[] {
    return this.game ? hintPath(this.game, 0) : [];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheatState[key];
    this.cheatState[key] = on;
    if (on) this.cheated = true;
    this.events.onHud?.();
    return on;
  }

  disableCheats(): void {
    for (const key of CHEAT_KEYS) this.cheatState[key] = false;
    this.events.onHud?.();
  }

  cheatAction(action: CheatAction): void {
    const g = this.game;
    if (!g || this.phase !== "playing") return;
    this.cheated = true;
    if (action === "time") {
      g.t = Math.max(0, g.t - 30);
    } else if (action === "land") {
      let have = areaOf(g, 0);
      const goal = Math.min(CELL_COUNT, have + Math.floor(CELL_COUNT / 10));
      for (let c = 0; c < CELL_COUNT && have < goal; c += 1) {
        if (g.grid[c] !== 0) {
          g.grid[c] = 0;
          have += 1;
        }
      }
      this.events.onToast?.("Claimed 10% land");
    } else if (action === "clear") {
      const deaths: number[] = [];
      for (const p of g.players) {
        if (p.id !== 0 && p.alive) kill(g, p, deaths);
      }
      this.checkEnd(deaths);
    }
    this.events.onHud?.();
  }

  private begin(index: number, practice = false): void {
    const cap = practice ? UNLOCKED_CAP : this.progress.unlocked;
    const level = Math.max(1, Math.min(cap, Math.floor(index) || 1));
    this.levelIndex = level;
    if (!practice) {
      this.progress.current = level;
      saveProgress(this.progress);
    }
    this.level = levelConfig(level);
    this.targetArea = this.level.target;
    this.game = newGame(this.level.seed, {
      time: this.level.time,
      skill: this.level.skill,
      modifier: this.level.mod,
    });
    for (let i = 1 + this.level.bots; i < 4; i += 1) {
      const p = this.game.players[i];
      if (p && p.alive) {
        p.hidden = true;
        kill(this.game, p, []);
      }
    }
    this.wantDir = -1;
    this.phase = "playing";
    this.lastResult = null;
    this.cheated = practice || this.cheatState.slow || this.cheatState.dodge;
    this.lastHudTick = -1;
  }

  /* Auto-dodge only overrides the wanted direction when it would be deadly. */
  private effectiveWant(): number {
    const g = this.game;
    if (!g || !this.cheatState.dodge) return this.wantDir;
    const p = g.players[0];
    if (!p || !p.alive) return this.wantDir;
    const dir = this.wantDir >= 0 ? (this.wantDir as Dir) : p.dir;
    const deadly = (d: Dir): boolean => {
      const nx = p.cx + DX[d];
      const ny = p.cy + DY[d];
      return !inBounds(nx, ny) || p.trailSet.has(idx(nx, ny));
    };
    if (!deadly(dir)) return dir;
    for (const d of [((p.dir + 1) % 4) as Dir, ((p.dir + 3) % 4) as Dir, p.dir]) {
      if (reverseDir(d) !== p.dir && !deadly(d)) return d;
    }
    return p.dir;
  }

  private checkEnd(deaths: readonly number[]): void {
    const g = this.game;
    if (!g || this.phase !== "playing") return;
    const share = this.landShare;
    if (deaths.includes(0)) {
      this.finish(
        "Eliminated",
        false,
        `Your trail was cut or you hit a wall. Land held: ${share.toFixed(1)}%. Target was ${this.targetArea}%.`,
      );
      return;
    }
    if (share >= this.targetArea) {
      const next = this.levelIndex + 1;
      this.finish(
        "Level clear",
        true,
        `Target reached with ${share.toFixed(1)}% land. ` +
          (next > CAMPAIGN_LEVELS
            ? `Endless arena ${next - CAMPAIGN_LEVELS} unlocked.`
            : `Level ${next} unlocked.`),
      );
      return;
    }
    if (g.players.slice(1).every((p) => !p.alive)) {
      this.finish("Arena cleared", true, `All rivals eliminated. Your land: ${share.toFixed(1)}%.`);
      return;
    }
    if (g.over) {
      const areas = g.players.map((p) => areaOf(g, p.id));
      const best = Math.max(...areas);
      const leader = areas.indexOf(best);
      this.finish(
        "Time up",
        false,
        `You hold ${share.toFixed(1)}% - the target was ${this.targetArea}%. ` +
          `${PLAYER_NAMES[leader] ?? "A rival"} leads with ${((best / CELL_COUNT) * 100).toFixed(1)}%.`,
      );
    }
  }

  private finish(title: string, won: boolean, reason: string): void {
    if (!this.game) return;
    this.phase = "over";
    const land = this.landShare;
    const kills = this.kills;
    const score = this.computeScore(won);
    const best = !this.cheated && score > this.progress.bestScore;

    if (won && !this.cheated) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(UNLOCKED_CAP, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
    }
    if (best) this.progress.bestScore = score;
    saveProgress(this.progress);

    const result: PaperIoResult = {
      level: this.levelIndex,
      title,
      reason,
      won,
      land,
      kills,
      score,
      best,
      cheated: this.cheated,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onResult?.(result);
  }

  private computeScore(won: boolean): number {
    const g = this.game;
    if (!g) return 0;
    const remaining = Math.max(0, g.timeLimit - g.t);
    return Math.round(this.landShare * 100) + this.kills * 250 + (won ? Math.round(remaining) * 5 : 0);
  }

  private maybeHud(): void {
    const g = this.game;
    if (!g) return;
    const tick = Math.floor(g.t * 4);
    if (tick === this.lastHudTick) return;
    this.lastHudTick = tick;
    this.events.onHud?.();
  }
}
