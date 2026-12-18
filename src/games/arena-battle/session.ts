/*
 * Arena Battle play session: campaign progress, match lifecycle, cheats and
 * hint state. Rules/physics/bot AI live in logic.ts; the scene renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy arenaBattleCampaignV1
 * key is intentionally ignored (the migration resets progress).
 */
import {
  type ArenaEvent,
  type ArenaLevel,
  type Command,
  type MatchState,
  type RandomFn,
  buildArenaLayout,
  clamp,
  createMatch,
  defaultSettings,
  drainEvents,
  forceGoal,
  matchWinner,
  stepSim,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { ArenaOnline } from "./online";

const STORAGE_KEY = "gamespace.v2.arena-battle";
const SCHEMA = 1;
const STEP = 1 / 60;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface ArenaProgress {
  schema: number;
  /** Current campaign level (resumes at the next unplayed level after a win). */
  level: number;
  /** Best level reached. */
  bestLevel: number;
  /** Best win streak. */
  bestStreak: number;
  wins: number;
  losses: number;
}

export interface ArenaMatchResult {
  level: number;
  name: string;
  won: boolean;
  score: [number, number];
  wins: [number, number];
  round: number;
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface ArenaSessionEvents {
  onMatchEnd?: (result: ArenaMatchResult) => void;
  onHud?: () => void;
}

export interface ArenaSessionDeps {
  random?: RandomFn;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): ArenaProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 1, bestStreak: 0, wins: 0, losses: 0 };
}

function loadProgress(): ArenaProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<ArenaProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      bestLevel: clampLevel(Number(raw.bestLevel) || 1),
      bestStreak: Math.max(0, Math.floor(Number(raw.bestStreak) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ArenaProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class ArenaSession {
  levelIndex: number;
  level: ArenaLevel;
  state: MatchState;
  hintOn = false;
  online: ArenaOnline | null = null;
  /** P1 fighter pick (slot 0). Slots 1/3 come from the level foe list. */
  fighter = 0;
  ally = 2;

  private progress: ArenaProgress;
  private readonly events: ArenaSessionEvents;
  private readonly random: RandomFn;
  private accumulator = 0;
  private streak = 0;
  private tallied = false;
  /** True after a cheat jump; such runs never save progress, streaks or records. */
  private practice = false;

  constructor(events: ArenaSessionEvents = {}, deps: ArenaSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.streak = 0;
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    // start() emits nothing: the scene's session field is not assigned yet.
    this.state = this.createState();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestStreak(): number {
    return this.progress.bestStreak;
  }

  get unlocked(): number {
    return this.progress.bestLevel;
  }

  get record(): { wins: number; losses: number } {
    return { wins: this.progress.wins, losses: this.progress.losses };
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  get phaseDone(): boolean {
    return this.state.phase === "done";
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): 0 | 1 {
    return this.online?.seat ?? 0;
  }

  setOnline(online: ArenaOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /** Guest (and host) view of the authoritative online match. */
  applyOnlineState(state: MatchState): void {
    this.state = state;
    this.events.onHud?.();
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.accumulator = 0;
    this.tallied = false;
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress or records. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.streak = 0;
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.cheatJump(index);
    this.events.onHud?.();
    return true;
  }

  /** Moves the campaign cursor without resetting the live match. */
  private commitWin(): void {
    const next = clampLevel(this.levelIndex + 1);
    this.progress.wins += 1;
    this.progress.level = Math.max(this.progress.level, next);
    this.progress.bestLevel = Math.max(this.progress.bestLevel, next);
    this.progress.bestStreak = Math.max(this.progress.bestStreak, this.streak);
    saveProgress(this.progress);
  }

  private commitLoss(): void {
    this.progress.losses += 1;
    saveProgress(this.progress);
  }

  private createState(): MatchState {
    const level = this.level;
    const settings = defaultSettings();
    settings.humans = 1;
    settings.roundLen = level.roundLen;
    settings.roundsToWin = level.roundsToWin;
    settings.diff = level.ai >= 1 ? 1 : 0;
    settings.aiLevel = level.ai;
    // Arena layout is deterministic per level: same arena, pattern and jitter
    // on every attempt so a level is fair and reproducible.
    const arena = buildArenaLayout(
      level.arena,
      (level.id - 1) % 7,
      ((level.id * 2654435761) % 1000000) / 1000000,
    );
    const picks = [this.fighter, level.foe[0], this.ally, level.foe[1]];
    return createMatch({ settings, picks, levelDef: level, arena, random: this.random });
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the fixed-step simulation. `cmds` holds one command per seat. */
  advance(dtReal: number, cmds: readonly (Command | null)[] | null = null): void {
    if (this.tallied) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    let commands = cmds;
    while (this.accumulator >= STEP && steps < 8) {
      stepSim(this.state, STEP, commands);
      commands = commands
        ? commands.map((cmd) => (cmd ? { ...cmd, skl: false, dash: false, grab: false } : null))
        : null;
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.state.phase === "done") this.finishMatch();
  }

  /** Queued render/audio events for the scene. */
  takeEvents(): ArenaEvent[] {
    return drainEvents(this.state);
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /** Cycles P1's fighter and restarts the level with the new pick. */
  cycleFighter(direction = 1): number {
    this.fighter = (this.fighter + direction + 4) % 4;
    this.restart();
    return this.fighter;
  }

  /* -------------------------------- cheats ------------------------------- */

  cheatEnergy(): void {
    for (const p of this.state.players) {
      if (p.team === 0) {
        p.en = 100;
        p.cdS = 0;
        p.cdD = 0;
      }
    }
    this.events.onHud?.();
  }

  cheatHp(): void {
    for (const p of this.state.players) {
      if (p.team === 0) {
        p.hp = p.maxHp;
        p.koT = 0;
        p.stunT = 0;
      }
    }
    this.events.onHud?.();
  }

  cheatGoal(): void {
    forceGoal(this.state, 0);
    this.events.onHud?.();
  }

  cheatSkip(): void {
    const st = this.state;
    const need = st.settings.roundsToWin || 2;
    st.wins[0] = Math.min(need, (st.wins[0] ?? 0) + 1);
    st.phase = st.wins[0] >= need ? "matchend" : "roundend";
    st.phaseT = 0.6;
    this.events.onHud?.();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private finishMatch(): void {
    if (this.tallied) return;
    this.tallied = true;
    const st = this.state;
    const winner = matchWinner(st);
    const won = winner === 0;
    const previousBest = this.progress.bestStreak;
    if (!this.practice) {
      this.streak = won ? this.streak + 1 : 0;
      if (won) this.commitWin();
      else this.commitLoss();
    }
    const result: ArenaMatchResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      score: [st.score[0], st.score[1]],
      wins: [st.wins[0], st.wins[1]],
      round: st.round,
      best: !this.practice && won && this.streak > previousBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    };
    this.events.onHud?.();
    this.events.onMatchEnd?.(result);
  }
}
