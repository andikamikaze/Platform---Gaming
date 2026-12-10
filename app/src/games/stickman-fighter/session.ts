/*
 * Stickman Fighter play session: campaign progress, match lifecycle, cheats
 * and hint state. Rules/combat live in logic.ts; the Phaser scene renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * stickmanFighterCampaign_v1 / stickmanFighterWins keys are intentionally
 * ignored (the migration resets progress).
 */
import {
  type CheatFlags,
  type CheatKey,
  type InputState,
  type SimEvent,
  type SimState,
  type StickmanLevel,
  EMPTY_IN,
  anyCheat,
  botInput,
  cheatHeal,
  cheatWinRound,
  clamp,
  clampLevel,
  createMatch,
  freshCheats,
  heroIndex,
  hintLine,
  startMatch,
  stepSim,
  toggleCheat,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.stickman-fighter";
const SCHEMA = 1;
const STEP = 1 / 60;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface FighterProgress {
  schema: number;
  /** Current campaign level (resumes at the next unplayed level after a win). */
  level: number;
  /** Highest level cleared. */
  bestLevel: number;
  /** Legacy "total wins" best score. */
  bestScore: number;
  wins: number;
  losses: number;
}

export interface FighterResult {
  level: number;
  name: string;
  won: boolean;
  rounds: [number, number];
  round: number;
  bestScore: number;
  newBest: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface FighterSessionEvents {
  onMatchEnd?: (result: FighterResult) => void;
  onHud?: () => void;
}

export interface FighterSessionDeps {
  random?: () => number;
}

function freshProgress(): FighterProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 0, bestScore: 0, wins: 0, losses: 0 };
}

function loadProgress(): FighterProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<FighterProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: Math.min(MAX_LEVEL, clampLevel(Number(raw.level) || 1)),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: FighterProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class FighterSession {
  levelIndex: number;
  level: StickmanLevel;
  state: SimState;
  hintOn = false;
  /** P1 hero pick (0 blaze, 1 frost, 2 volt). */
  hero = 0;
  cheats: CheatFlags = freshCheats();

  private progress: FighterProgress;
  private readonly events: FighterSessionEvents;
  private readonly random: () => number;
  private accumulator = 0;
  private eventsOut: SimEvent[] = [];
  private tallied = false;
  private cheatUsed = false;

  constructor(events: FighterSessionEvents = {}, deps: FighterSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    // createState() emits nothing: the scene's session field is not assigned yet.
    this.state = this.createState();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  get cheated(): boolean {
    return this.cheatUsed;
  }

  /* ------------------------------ campaign ------------------------------- */

  private createState(): SimState {
    const seed = (this.random() * 1e9) >>> 0 || 1;
    const enemyHero = heroIndex(this.level.enemy.hero);
    return createMatch({
      seed,
      heroes: [this.hero, enemyHero],
      names: ["Kamu", this.level.enemy.name],
      diff: this.level.enemy.diff,
      hostSlot: 0,
      vsBot: true,
      levelDef: this.level,
    });
  }

  /** Loads a level in the pre-match menu phase. Emits nothing. */
  load(index: number): void {
    this.levelIndex = Math.min(MAX_LEVEL, clampLevel(index));
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.accumulator = 0;
    this.eventsOut = [];
    this.tallied = false;
    this.cheatUsed = false;
    this.cheats = freshCheats();
  }

  /** Starts the loaded level. */
  start(): void {
    if (this.state.phase !== "menu") return;
    startMatch(this.state);
    this.accumulator = 0;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.start();
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.start();
    this.events.onHud?.();
  }

  previous(): void {
    this.load(this.levelIndex - 1);
    this.start();
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.start();
    this.events.onHud?.();
    return true;
  }

  /** Returns to the hero-select menu for the current level. */
  openMenu(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  setHero(index: number): number {
    this.hero = clamp(Math.trunc(index) || 0, 0, 2);
    this.load(this.levelIndex);
    this.events.onHud?.();
    return this.hero;
  }

  cycleHero(direction = 1): number {
    return this.setHero((this.hero + direction + 3) % 3);
  }

  /* -------------------------------- input -------------------------------- */

  /**
   * Advances the fixed-step simulation. `input` is the P1 held state; the bot
   * derives its own input from the level tuning unless frozen by a cheat.
   */
  advance(dtReal: number, input: InputState): void {
    if (this.tallied) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      const S = this.state;
      const enemy = S.phase === "fight" && !this.cheats.botoff ? botInput(S, STEP) : EMPTY_IN;
      stepSim(S, [input, enemy], STEP, this.cheats);
      for (const event of S.ev) this.eventsOut.push(event);
      this.accumulator -= STEP;
      steps += 1;
      if (S.phase === "matchend") break;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.state.phase === "matchend") this.finishMatch();
  }

  /** Queued render events since the last call. */
  takeEvents(): SimEvent[] {
    const out = this.eventsOut;
    this.eventsOut = [];
    return out;
  }

  hintText(): string {
    return hintLine(this.state);
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    const on = toggleCheat(this.cheats, key);
    if (on) this.cheatUsed = true;
    this.events.onHud?.();
    return on;
  }

  cheatHeal(): void {
    cheatHeal(this.state);
    this.cheatUsed = true;
    this.events.onHud?.();
  }

  cheatWinRound(): void {
    cheatWinRound(this.state);
    this.cheatUsed = true;
    this.events.onHud?.();
  }

  get cheatsActive(): boolean {
    return anyCheat(this.cheats);
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private finishMatch(): void {
    if (this.tallied) return;
    this.tallied = true;
    const S = this.state;
    const won = S.matchWinner === 0;
    const previousBest = this.progress.bestScore;
    if (won) {
      this.progress.wins += 1;
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.level = Math.min(MAX_LEVEL, Math.max(this.progress.level, this.levelIndex + 1));
      if (!this.cheatUsed) this.progress.bestScore += 1;
    } else {
      this.progress.losses += 1;
    }
    saveProgress(this.progress);
    const result: FighterResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      rounds: [S.wins[0], S.wins[1]],
      round: S.round,
      bestScore: this.progress.bestScore,
      newBest: won && !this.cheatUsed && this.progress.bestScore > previousBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated: this.cheatUsed,
    };
    this.events.onHud?.();
    this.events.onMatchEnd?.(result);
  }
}
