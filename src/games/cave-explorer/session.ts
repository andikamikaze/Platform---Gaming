/*
 * Cave Explorer play session: campaign level, race state, countdown, cheats,
 * hint and saved progress. Rules/physics live in logic.ts; the scene only
 * renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy caveExplorer* keys are
 * intentionally ignored (the migration resets progress).
 */
import {
  BOT_SPEED,
  FIXED_DT,
  GEM_SCORE,
  GRAV,
  HP0,
  JUMP_V,
  MOVE,
  READY_T,
  type CaveLevel,
  type InputState,
  type MoveOptions,
  type RaceEvent,
  type RaceState,
  type Racer,
  botInput,
  createRace,
  simTick,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.cave-explorer";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = "god" | "air" | "moon" | "speed" | "magnet" | "slow";
export type CheatAction = "heal" | "skip" | "newlvl";

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["god", "God mode"],
  ["air", "Air jump"],
  ["moon", "Low gravity"],
  ["speed", "Speed boost"],
  ["magnet", "Gem magnet"],
  ["slow", "Slow motion"],
];

export const CHEAT_ACTIONS: ReadonlyArray<readonly [CheatAction, string]> = [
  ["heal", "Heal"],
  ["skip", "Skip to exit"],
  ["newlvl", "New level"],
];

export interface PlayerInput {
  l: boolean;
  r: boolean;
  jh: boolean;
  jp: boolean;
}

export interface CaveResult {
  level: number;
  name: string;
  won: boolean;
  draw: boolean;
  reason: string;
  gems: number;
  gemsTotal: number;
  time: number;
  par: number;
  score: number;
  best: boolean;
  bestTime: number | null;
  assisted: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface CaveEvents {
  onHud?: () => void;
  onRaceEnd?: (result: CaveResult) => void;
  onEvent?: (event: RaceEvent) => void;
}

export interface CaveProgress {
  schema: number;
  unlocked: number;
  bestTimes: Record<string, number>;
  bestTime: number | null;
}

export interface ProgressUpdate {
  progress: CaveProgress;
  best: boolean;
}

function freshProgress(): CaveProgress {
  return { schema: SCHEMA, unlocked: 1, bestTimes: {}, bestTime: null };
}

function loadProgress(): CaveProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<CaveProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const times: Record<string, number> = {};
    if (raw.bestTimes && typeof raw.bestTimes === "object") {
      for (const [key, value] of Object.entries(raw.bestTimes)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > 0) times[key] = Math.floor(numeric);
      }
    }
    const best = Number(raw.bestTime);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestTimes: times,
      bestTime: Number.isFinite(best) && best > 0 ? Math.floor(best) : null,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: CaveProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Pure progress bookkeeping: only a clean win records a time and unlocks. */
export function updateProgress(
  progress: CaveProgress,
  round: { level: number; time: number; won: boolean; assisted: boolean },
): ProgressUpdate {
  if (!round.won || round.assisted || round.time <= 0) return { progress, best: false };
  const next: CaveProgress = { ...progress, bestTimes: { ...progress.bestTimes } };
  const key = String(round.level);
  const previous = next.bestTimes[key];
  const best = previous === undefined || round.time < previous;
  if (best) next.bestTimes[key] = round.time;
  if (next.bestTime === null || round.time < next.bestTime) next.bestTime = round.time;
  next.unlocked = Math.max(next.unlocked, Math.min(round.level + 1, UNLOCKED_CAP));
  return { progress: next, best };
}

/** One Cave Explorer run: a campaign level raced against the bot. */
export class CaveSession {
  levelIndex = 1;
  level: CaveLevel;
  state: RaceState;
  cheats: Record<CheatKey, boolean> = {
    god: false,
    air: false,
    moon: false,
    speed: false,
    magnet: false,
    slow: false,
  };
  /** Seconds of exit highlight left from the last hint. */
  hintTime = 0;

  private progress: CaveProgress;
  private acc = 0;
  private held: PlayerInput = { l: false, r: false, jh: false, jp: false };
  private pendingJump = false;
  private cheatUsed = false;
  private overHandled = false;
  private readonly events: CaveEvents;

  // Loaded silently: the scene's session field is not assigned during the
  // constructor, so emitting HUD/dialog events here would crash the play page.
  constructor(events: CaveEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.state = createRace(this.level);
    this.load(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestTime(): number | null {
    return this.progress.bestTime;
  }

  get bestForLevel(): number | null {
    return this.progress.bestTimes[String(this.levelIndex)] ?? null;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get player(): Racer {
    return this.state.racers[0];
  }

  get rival(): Racer {
    return this.state.racers[1];
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get assisted(): boolean {
    return this.cheatUsed;
  }

  get countdown(): number {
    return Math.max(0, READY_T - this.state.t);
  }

  get racing(): boolean {
    return this.state.phase === "play" && this.state.t >= READY_T;
  }

  get elapsed(): number {
    return Math.floor(this.state.t);
  }

  get gems(): number {
    return this.player.gct;
  }

  get gemsTotal(): number {
    return this.level.gems.length;
  }

  get hp(): number {
    return Math.max(0, this.player.hp);
  }

  get rivalHp(): number {
    return Math.max(0, this.rival.hp);
  }

  statusText(): string {
    if (this.over) {
      if (this.state.winner === 0) return "You win";
      if (this.state.winner === -1) return "Draw";
      return this.state.reason === "dead" ? "Out of hearts" : "Bot wins";
    }
    if (this.state.t < READY_T) return "Ready";
    if (this.player.dead) return "Spectating";
    if (this.player.fin) return "Finished";
    return "Racing";
  }

  /* ------------------------------- campaign ------------------------------ */

  /** Loads a level and starts a fresh race. Emits nothing. */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.state = createRace(this.level);
    this.acc = 0;
    this.pendingJump = false;
    this.hintTime = 0;
    this.overHandled = false;
    this.cheatUsed = this.anyCheatsOn();
    this.held = { l: false, r: false, jh: false, jp: false };
  }

  canNavigate(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; the run never saves progress or a best. */
  cheatLoad(index: number): void {
    this.load(index);
    this.cheatUsed = true;
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cheats = { god: false, air: false, moon: false, speed: false, magnet: false, slow: false };
    this.load(1);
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

  /* --------------------------------- play -------------------------------- */

  /** Advances the fixed-step simulation from held input. */
  advance(dtReal: number, input: PlayerInput): void {
    if (this.state.phase !== "play") return;
    this.held = { l: input.l, r: input.r, jh: input.jh, jp: false };
    if (input.jp) this.pendingJump = true;
    this.hintTime = Math.max(0, this.hintTime - dtReal);
    const scaled = dtReal * (this.cheats.slow ? 0.55 : 1);
    this.acc = Math.min(this.acc + scaled, FIXED_DT * 12);
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 12) {
      this.tick(FIXED_DT);
      this.acc -= FIXED_DT;
      steps += 1;
      if (this.over) break;
    }
    if (this.over) this.finish();
  }

  /** Highlight the exit for a few seconds. Returns false when already over. */
  hint(): boolean {
    if (this.over) return false;
    this.hintTime = 2.6;
    this.events.onHud?.();
    return true;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheats[key];
    this.cheats[key] = on;
    if (on) this.cheatUsed = true;
    this.events.onHud?.();
    return on;
  }

  disableCheats(): void {
    for (const key of Object.keys(this.cheats) as CheatKey[]) this.cheats[key] = false;
    this.events.onHud?.();
  }

  applyCheatAction(action: CheatAction): void {
    if (action === "newlvl") {
      this.next();
      return;
    }
    if (this.state.phase !== "play" || this.player.dead) return;
    if (action === "heal") {
      this.player.hp = HP0;
      this.cheatUsed = true;
    } else if (action === "skip") {
      this.player.x = this.level.exit.x - 30;
      this.player.y = this.level.exit.y + 10;
      this.player.vx = 0;
      this.player.vy = 0;
      this.cheatUsed = true;
    }
    this.events.onHud?.();
  }

  /* ------------------------------- internals ----------------------------- */

  private anyCheatsOn(): boolean {
    return (Object.keys(this.cheats) as CheatKey[]).some((key) => this.cheats[key]);
  }

  private cheatOptions(): MoveOptions {
    return {
      god: this.cheats.god,
      air: this.cheats.air,
      magnet: this.cheats.magnet,
      grav: this.cheats.moon ? GRAV * 0.55 : GRAV,
      jv: this.cheats.moon ? JUMP_V * 0.85 : JUMP_V,
      move: this.cheats.speed ? MOVE * 1.4 : MOVE,
    };
  }

  private tick(dt: number): void {
    const jump = this.pendingJump;
    this.pendingJump = false;
    const playerInput: InputState = {
      l: this.held.l,
      r: this.held.r,
      jh: this.held.jh,
      jp: jump,
    };
    const rivalInput = botInput(this.level, this.rival, this.state.t, dt);
    const inputs: [InputState | null, InputState | null] = [playerInput, rivalInput];
    const opts: [MoveOptions, MoveOptions] = [this.cheatOptions(), { move: MOVE * BOT_SPEED }];
    const events = simTick(this.state, this.level, inputs, dt, opts);
    for (const event of events) this.events.onEvent?.(event);
  }

  private finish(): void {
    if (this.overHandled) return;
    this.overHandled = true;
    const won = this.state.winner === 0;
    const draw = this.state.winner === -1;
    const time = Math.floor(this.state.t);
    let best = false;
    if (won && !this.cheatUsed) {
      const update = updateProgress(this.progress, {
        level: this.levelIndex,
        time,
        won,
        assisted: this.cheatUsed,
      });
      this.progress = update.progress;
      best = update.best;
      saveProgress(this.progress);
    }
    const result: CaveResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      draw,
      reason: this.state.reason,
      gems: this.player.gct,
      gemsTotal: this.level.gems.length,
      time,
      par: this.level.parTime,
      score: this.player.gct * GEM_SCORE,
      best,
      bestTime: this.bestForLevel,
      assisted: this.cheatUsed,
      campaignComplete: won && !this.cheatUsed && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    };
    this.events.onHud?.();
    this.events.onRaceEnd?.(result);
  }
}
