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
  type StyleId,
  EMPTY_IN,
  JALANAN_AREAS,
  JALANAN_BOUTS,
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
  jalananArea,
  jalananIsBoss,
  jalananLevel,
  startMatch,
  stepSim,
  styleAt,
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
  /** Best Jalanan gauntlet score. */
  gauntletBest: number;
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
  /** True when the result comes from the Jalanan gauntlet. */
  jalanan: boolean;
  /** Jalanan run score. */
  score: number;
  /** Final reputation 0-100. */
  reputation: number;
}

export interface FighterSessionEvents {
  onMatchEnd?: (result: FighterResult) => void;
  onHud?: () => void;
  /** A Jalanan bout chained into the next one; the view should reset. */
  onBout?: () => void;
}

export interface FighterSessionDeps {
  random?: () => number;
}

export type FighterMode = "campaign" | "jalanan";

function freshProgress(): FighterProgress {
  return {
    schema: SCHEMA,
    level: 1,
    bestLevel: 0,
    bestScore: 0,
    wins: 0,
    losses: 0,
    gauntletBest: 0,
  };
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
      gauntletBest: Math.max(0, Math.floor(Number(raw.gauntletBest) || 0)),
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
  /** Campaign or the Jalanan street gauntlet. */
  mode: FighterMode = "campaign";
  /** P1 aliran style. */
  style: StyleId = "gesit";
  /** Jalanan gauntlet position: area index, bout index and run score. */
  jalananArea = 0;
  jalananBout = 0;
  jalananScore = 0;

  private progress: FighterProgress;
  private readonly events: FighterSessionEvents;
  private readonly random: () => number;
  private accumulator = 0;
  private eventsOut: SimEvent[] = [];
  private tallied = false;
  private cheatUsed = false;
  private practice = false;
  /** HP carried between Jalanan bouts. */
  private jalananHp = 100;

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

  get jalananLabel(): string {
    return `${jalananArea(this.jalananArea).name} ${this.jalananBout + 1}/${JALANAN_BOUTS}`;
  }

  get gauntletBest(): number {
    return this.progress.gauntletBest;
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
      style: this.style,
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
    this.practice = false;
    this.cheats = freshCheats();
  }

  /** Loads the current Jalanan bout in the pre-match menu phase. */
  private loadJalananBout(): void {
    this.level = jalananLevel(this.jalananArea, this.jalananBout);
    this.state = this.createState();
    this.accumulator = 0;
    this.eventsOut = [];
    this.tallied = false;
    this.cheatUsed = false;
    this.practice = false;
    this.cheats = freshCheats();
  }

  /** Switches between the campaign and the Jalanan gauntlet. */
  setMode(mode: FighterMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode === "jalanan") {
      this.jalananArea = 0;
      this.jalananBout = 0;
      this.jalananScore = 0;
      this.jalananHp = 100;
      this.loadJalananBout();
    } else {
      this.load(this.levelIndex);
    }
    this.events.onHud?.();
  }

  /** Changes the aliran style and rebuilds the pre-match board. */
  setStyle(id: StyleId): void {
    this.style = styleAt(id).id;
    if (this.mode === "jalanan") this.loadJalananBout();
    else this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Starts the loaded level. */
  start(): void {
    if (this.state.phase !== "menu") return;
    startMatch(this.state);
    // HP carries between Jalanan bouts (the sim rebuilds fighters per round).
    if (this.mode === "jalanan") this.state.f[0].hp = this.jalananHp;
    this.accumulator = 0;
  }

  restart(): void {
    if (this.mode === "jalanan") this.loadJalananBout();
    else this.load(this.levelIndex);
    this.start();
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.mode = "campaign";
    this.jalananArea = 0;
    this.jalananBout = 0;
    this.jalananScore = 0;
    this.jalananHp = 100;
    this.load(1);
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
    this.mode = "campaign";
    this.load(index);
    this.start();
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.practice = true;
    this.cheatUsed = true;
    return true;
  }

  /** Returns to the hero-select menu for the current level or bout. */
  openMenu(): void {
    if (this.mode === "jalanan") this.loadJalananBout();
    else this.load(this.levelIndex);
    this.events.onHud?.();
  }

  setHero(index: number): number {
    this.hero = clamp(Math.trunc(index) || 0, 0, 2);
    if (this.mode === "jalanan") this.loadJalananBout();
    else this.load(this.levelIndex);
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
    if (this.mode === "jalanan") {
      this.finishJalanan(won);
      return;
    }
    const previousBest = this.progress.bestScore;
    if (!this.practice) {
      if (won) {
        this.progress.wins += 1;
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.level = Math.min(MAX_LEVEL, Math.max(this.progress.level, this.levelIndex + 1));
        if (!this.cheatUsed) this.progress.bestScore += 1;
      } else {
        this.progress.losses += 1;
      }
      saveProgress(this.progress);
    }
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
      jalanan: false,
      score: this.progress.bestScore,
      reputation: Math.round(S.rep),
    };
    this.events.onHud?.();
    this.events.onMatchEnd?.(result);
  }

  /**
   * Jalanan bout end: a win chains straight into the next bout without a
   * result dialog until the gauntlet is complete; a loss ends the run.
   */
  private finishJalanan(won: boolean): void {
    const S = this.state;
    const previousBest = this.progress.gauntletBest;
    this.jalananHp = Math.max(1, Math.ceil(S.f[0].hp));
    if (won) {
      this.jalananScore += 100 + Math.round(S.rep);
      if (jalananIsBoss(this.jalananBout)) this.jalananScore += 100;
      let nextBout = this.jalananBout + 1;
      let nextArea = this.jalananArea;
      if (nextBout >= JALANAN_BOUTS) {
        nextBout = 0;
        nextArea += 1;
        this.jalananHp = Math.min(100, this.jalananHp + 35);
      }
      if (nextArea < JALANAN_AREAS.length) {
        this.jalananArea = nextArea;
        this.jalananBout = nextBout;
        this.loadJalananBout();
        this.start();
        this.events.onBout?.();
        this.events.onHud?.();
        return;
      }
      this.recordGauntlet();
      this.events.onHud?.();
      this.events.onMatchEnd?.(this.jalananResult(true, S, previousBest));
      return;
    }
    this.recordGauntlet();
    this.events.onHud?.();
    this.events.onMatchEnd?.(this.jalananResult(false, S, previousBest));
  }

  private jalananResult(won: boolean, S: SimState, previousBest: number): FighterResult {
    return {
      level: this.jalananArea * JALANAN_BOUTS + this.jalananBout + 1,
      name: this.level.name,
      won,
      rounds: [S.wins[0], S.wins[1]],
      round: S.round,
      bestScore: this.progress.gauntletBest,
      newBest: this.jalananScore > previousBest,
      campaignComplete: false,
      endless: false,
      cheated: this.cheatUsed,
      jalanan: true,
      score: this.jalananScore,
      reputation: Math.round(S.rep),
    };
  }

  private recordGauntlet(): void {
    if (this.jalananScore <= this.progress.gauntletBest) return;
    this.progress.gauntletBest = this.jalananScore;
    saveProgress(this.progress);
  }
}
