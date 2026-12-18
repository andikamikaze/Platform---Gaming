/*
 * Stickman Beat 'Em Up play session: campaign progress, run lifecycle and
 * cheat plumbing. Rules/combat live in logic.ts; the Phaser scene renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace. Schema 2 adds difficulty, medals,
 * daily challenge, endless boons, achievements and lifetime stats; schema 1
 * saves migrate in place with defaults for the new fields.
 */
import {
  type BeatEmUpLevel,
  type BoonKey,
  type CheatAction,
  type CheatFlags,
  type CheatKey,
  type Difficulty,
  type GameState,
  type InputState,
  type SimEvent,
  BOON_KEYS,
  DIFFICULTIES,
  MAX_LEVEL,
  anyCheat,
  applyBoons,
  applyCheatAction,
  applyDifficulty,
  beginRun,
  cheatCount,
  clamp,
  createInitialState,
  decorateLevel,
  isBoonKey,
  isDifficulty,
  rankFor,
  rollBoons,
  stepSim,
  toggleCheat,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.stickman-beat-em-up";
const SCHEMA = 2;
const STEP = 1 / 60;

export interface BeatEmUpStats {
  kos: number;
  clears: number;
  perfect: number;
  bestCombo: number;
  bestEndless: number;
  playSeconds: number;
}

export interface BeatEmUpDaily {
  date: string;
  best: number;
  streak: number;
}

export interface BeatEmUpProgress {
  schema: number;
  /** First uncleared campaign level (the run resumes here). */
  unlocked: number;
  /** Best score per level number. */
  best: Record<string, number>;
  /** Best clear time per level number. */
  bestTime: Record<string, number>;
  /** Medal bitmask per level number: 1 clear, 2 under par, 4 no-hit. */
  medals: Record<string, number>;
  bestScore: number;
  clears: number;
  difficulty: Difficulty;
  daily: BeatEmUpDaily;
  endless: { boons: BoonKey[] };
  achievements: string[];
  stats: BeatEmUpStats;
  skin: number;
}

export interface BeatEmUpResult {
  level: number;
  name: string;
  won: boolean;
  score: number;
  kos: number;
  timeSec: number;
  par: number;
  parHit: boolean;
  bestScore: number;
  newBest: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
  stars: number;
  noHit: boolean;
  rank: string;
  daily: boolean;
  dailyBest: number;
  dailyStreak: number;
  achievements: string[];
  difficulty: Difficulty;
}

export interface BeatEmUpSessionEvents {
  onHud?: () => void;
  onEnd?: (result: BeatEmUpResult) => void;
}

export interface BeatEmUpSessionOptions {
  /** Injectable date key (UTC by default) for the daily challenge tests. */
  dateKey?: () => string;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  check: (progress: BeatEmUpProgress) => boolean;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "first-blood", name: "First Blood", desc: "Clear your first level.", check: (p) => p.clears >= 1 },
  { id: "street-regular", name: "Street Regular", desc: "Clear 10 levels.", check: (p) => p.clears >= 10 },
  { id: "kingpin-slayer", name: "Kingpin Slayer", desc: "Clear all 100 campaign levels.", check: (p) => p.unlocked > CAMPAIGN_LEVELS },
  { id: "combo-20", name: "Combo Artist", desc: "Reach a 20-hit combo.", check: (p) => p.stats.bestCombo >= 20 },
  { id: "combo-50", name: "Untouchable", desc: "Reach a 50-hit combo.", check: (p) => p.stats.bestCombo >= 50 },
  { id: "flawless", name: "Flawless", desc: "Clear a level without taking damage.", check: (p) => p.stats.perfect >= 1 },
  { id: "crowd-control", name: "Crowd Control", desc: "Knock out 100 foes.", check: (p) => p.stats.kos >= 100 },
  { id: "one-man-army", name: "One-Man Army", desc: "Knock out 1000 foes.", check: (p) => p.stats.kos >= 1000 },
  { id: "endless-runner", name: "Endless Runner", desc: "Reach endless stage 10.", check: (p) => p.stats.bestEndless >= 10 },
  { id: "daily-habit", name: "Habit", desc: "Keep a 7-day daily streak.", check: (p) => p.daily.streak >= 7 },
];

export function utcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function previousDateKey(key: string): string {
  const time = Date.parse(`${key}T00:00:00Z`);
  if (!Number.isFinite(time)) return key;
  return utcDateKey(new Date(time - 86_400_000));
}

/** FNV-1a of the date key: the daily level seed. */
export function dailySeed(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return hash >>> 0;
}

function freshStats(): BeatEmUpStats {
  return { kos: 0, clears: 0, perfect: 0, bestCombo: 0, bestEndless: 0, playSeconds: 0 };
}

function freshProgress(): BeatEmUpProgress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    best: {},
    bestTime: {},
    medals: {},
    bestScore: 0,
    clears: 0,
    difficulty: "normal",
    daily: { date: "", best: 0, streak: 0 },
    endless: { boons: [] },
    achievements: [],
    stats: freshStats(),
    skin: 0,
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function numberRecord(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (value && typeof value === "object") {
    for (const [key, raw] of Object.entries(value)) {
      const n = Math.max(0, Math.floor(Number(raw) || 0));
      if (n > 0) out[key] = n;
    }
  }
  return out;
}

function normalizeStats(value: unknown): BeatEmUpStats {
  const base = freshStats();
  if (!value || typeof value !== "object") return base;
  const raw = value as Record<string, unknown>;
  base.kos = Math.max(0, Math.floor(Number(raw.kos) || 0));
  base.clears = Math.max(0, Math.floor(Number(raw.clears) || 0));
  base.perfect = Math.max(0, Math.floor(Number(raw.perfect) || 0));
  base.bestCombo = Math.max(0, Math.floor(Number(raw.bestCombo) || 0));
  base.bestEndless = Math.max(0, Math.floor(Number(raw.bestEndless) || 0));
  base.playSeconds = Math.max(0, Number(raw.playSeconds) || 0);
  return base;
}

function loadProgress(): BeatEmUpProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Record<string, unknown> | null;
    if (!raw || (raw.schema !== 1 && raw.schema !== SCHEMA)) return freshProgress();
    const base = freshProgress();
    const daily = (raw.daily && typeof raw.daily === "object" ? raw.daily : {}) as Record<string, unknown>;
    const endless = (raw.endless && typeof raw.endless === "object" ? raw.endless : {}) as Record<string, unknown>;
    return {
      ...base,
      unlocked: clampInt(raw.unlocked, 1, MAX_LEVEL, 1),
      best: numberRecord(raw.best),
      bestTime: numberRecord(raw.bestTime),
      medals: numberRecord(raw.medals),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
      difficulty: typeof raw.difficulty === "string" && isDifficulty(raw.difficulty) ? raw.difficulty : "normal",
      daily: {
        date: typeof daily.date === "string" ? daily.date : "",
        best: Math.max(0, Math.floor(Number(daily.best) || 0)),
        streak: Math.max(0, Math.floor(Number(daily.streak) || 0)),
      },
      endless: {
        boons: Array.isArray(endless.boons) ? endless.boons.filter((boon): boon is BoonKey => typeof boon === "string" && isBoonKey(boon)) : [],
      },
      achievements: Array.isArray(raw.achievements)
        ? raw.achievements.filter((id): id is string => typeof id === "string")
        : [],
      stats: normalizeStats(raw.stats),
      skin: clampInt(raw.skin, 0, 3, 0),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BeatEmUpProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Medal bitmask: 1 clear, 2 under par, 4 no-hit. */
export function medalBits(won: boolean, parHit: boolean, noHit: boolean): number {
  return (won ? 1 : 0) | (parHit ? 2 : 0) | (noHit ? 4 : 0);
}

export function medalCount(bits: number): number {
  return (bits & 1 ? 1 : 0) + (bits & 2 ? 1 : 0) + (bits & 4 ? 1 : 0);
}

export class BeatEmUpSession {
  levelIndex: number;
  level: BeatEmUpLevel;
  state: GameState;

  private progress: BeatEmUpProgress;
  private readonly events: BeatEmUpSessionEvents;
  private readonly dateKey: () => string;
  private accumulator = 0;
  private eventsOut: SimEvent[] = [];
  private tallied = false;
  private dailyMode = false;
  private boonOptions: BoonKey[] | null = null;

  // Loaded silently: the scene's session field is not assigned during the
  // constructor, so emitting HUD/dialog events here would crash the play page.
  constructor(events: BeatEmUpSessionEvents = {}, options: BeatEmUpSessionOptions = {}) {
    this.events = events;
    this.dateKey = options.dateKey ?? (() => utcDateKey());
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = this.buildLevel(this.levelIndex);
    this.state = createInitialState(this.level, false, ["You"]);
    this.state.scoreMul = DIFFICULTIES[this.progress.difficulty].score;
  }

  /* ------------------------------- getters ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestForLevel(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  get clears(): number {
    return this.progress.clears;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get phase(): GameState["phase"] {
    return this.state.phase;
  }

  get cheats(): CheatFlags {
    return this.state.cheats;
  }

  get cheated(): boolean {
    return this.state.cheated;
  }

  get cheatsActive(): boolean {
    return anyCheat(this.state.cheats);
  }

  get activeCheatCount(): number {
    return cheatCount(this.state.cheats);
  }

  get difficulty(): Difficulty {
    return this.progress.difficulty;
  }

  get isDaily(): boolean {
    return this.dailyMode;
  }

  get dailyBest(): number {
    return this.progress.daily.date === this.dateKey() ? this.progress.daily.best : 0;
  }

  get dailyStreak(): number {
    return this.progress.daily.streak;
  }

  get pendingBoons(): BoonKey[] | null {
    return this.boonOptions;
  }

  get boons(): readonly BoonKey[] {
    return this.progress.endless.boons;
  }

  get achievements(): readonly string[] {
    return this.progress.achievements;
  }

  get stats(): BeatEmUpStats {
    return this.progress.stats;
  }

  get skin(): number {
    return this.progress.skin;
  }

  medalsFor(index: number): number {
    return this.progress.medals[String(index)] ?? 0;
  }

  bestFor(index: number): number {
    return this.progress.best[String(index)] ?? 0;
  }

  bestTimeFor(index: number): number {
    return this.progress.bestTime[String(index)] ?? 0;
  }

  /* ------------------------------ campaign ------------------------------- */

  private buildLevel(index: number): BeatEmUpLevel {
    return decorateLevel(applyDifficulty(levelConfig(index), this.progress.difficulty));
  }

  /**
   * Loads a level into a ready state. Emits nothing; callers refresh the HUD
   * after the session field is safely assigned.
   */
  load(index: number): void {
    this.dailyMode = false;
    this.boonOptions = null;
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = this.buildLevel(this.levelIndex);
    this.state = createInitialState(this.level, false, ["You"]);
    this.state.scoreMul = DIFFICULTIES[this.progress.difficulty].score;
    if (this.levelIndex > CAMPAIGN_LEVELS && this.progress.endless.boons.length) {
      applyBoons(this.state, this.progress.endless.boons);
    }
    this.accumulator = 0;
    this.eventsOut = [];
    this.tallied = false;
  }

  /** Starts the ready level. Queues the intro events for the scene. */
  start(): void {
    if (this.state.phase !== "ready") return;
    const ev: SimEvent[] = [];
    beginRun(this.state, this.level, ev);
    this.eventsOut.push(...ev);
    this.accumulator = 0;
  }

  restart(): void {
    if (this.dailyMode) {
      this.enterDaily();
      return;
    }
    this.load(this.levelIndex);
    this.start();
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.start();
    this.events.onHud?.();
  }

  next(): void {
    if (this.dailyMode) {
      this.dailyMode = false;
      this.load(this.levelIndex);
      this.start();
      this.events.onHud?.();
      return;
    }
    const nextIndex = Math.min(MAX_LEVEL, this.levelIndex + 1);
    this.load(nextIndex);
    if (
      nextIndex > CAMPAIGN_LEVELS &&
      nextIndex !== CAMPAIGN_LEVELS + 1 &&
      (nextIndex - CAMPAIGN_LEVELS) % 5 === 1
    ) {
      const options = rollBoons(nextIndex, BOON_KEYS.length).filter(
        (boon) => !this.progress.endless.boons.includes(boon),
      );
      if (options.length) {
        this.boonOptions = options.slice(0, 3);
        this.events.onHud?.();
        return;
      }
    }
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

  /** Campaign jump for an unlocked level; never marks the run as cheated. */
  playLevel(index: number): boolean {
    if (index < 1 || index > this.progress.unlocked) return false;
    return this.goTo(index);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.state.cheated = true;
    return true;
  }

  /** Restarts the stage, optionally keeping the active cheat toggles. */
  restartStage(keepCheats = false): void {
    const cheats = keepCheats ? { ...this.state.cheats } : null;
    this.load(this.levelIndex);
    if (cheats) {
      this.state.cheats = cheats;
      this.state.cheated = true;
    }
    this.start();
    this.events.onHud?.();
  }

  setDifficulty(difficulty: Difficulty): void {
    if (!isDifficulty(difficulty) || this.progress.difficulty === difficulty) return;
    this.progress.difficulty = difficulty;
    saveProgress(this.progress);
    if (!this.dailyMode) {
      this.load(this.levelIndex);
      this.events.onHud?.();
    }
  }

  setSkin(skin: number): void {
    this.progress.skin = clampInt(skin, 0, 3, 0);
    saveProgress(this.progress);
  }

  /* -------------------------------- daily -------------------------------- */

  /** Plays today's seeded challenge; campaign progress is untouched. */
  enterDaily(): void {
    const key = this.dateKey();
    const dailyLevel = decorateLevel(applyDifficulty(this.dailyLevel(key), this.progress.difficulty));
    dailyLevel.name = `Daily ${key}`;
    dailyLevel.levelNum = this.levelIndex;
    this.dailyMode = true;
    this.boonOptions = null;
    this.level = dailyLevel;
    this.state = createInitialState(this.level, false, ["You"]);
    this.state.scoreMul = DIFFICULTIES[this.progress.difficulty].score;
    this.accumulator = 0;
    this.eventsOut = [];
    this.tallied = false;
    this.start();
    this.events.onHud?.();
  }

  private dailyLevel(key: string): BeatEmUpLevel {
    const level = levelConfig((dailySeed(key) % CAMPAIGN_LEVELS) + 1);
    return {
      ...level,
      seed: dailySeed(key),
      name: `Daily ${key}`,
      endless: false,
      target: { ...level.target, par: Math.round(level.target.par * 1.1) },
    };
  }

  /* --------------------------------- boons -------------------------------- */

  chooseBoon(boon: BoonKey): void {
    if (!this.boonOptions?.includes(boon)) return;
    if (!this.progress.endless.boons.includes(boon)) this.progress.endless.boons.push(boon);
    this.boonOptions = null;
    saveProgress(this.progress);
    this.load(this.levelIndex);
    this.start();
    this.events.onHud?.();
  }

  /** Skips the pending boon choice and starts the level as-is. */
  discardBoons(): void {
    this.boonOptions = null;
  }

  /* -------------------------------- input -------------------------------- */

  /** True once the run has ended (win or lose). A getter avoids narrowing the phase literal. */
  private get runOver(): boolean {
    return this.state.phase === "win" || this.state.phase === "lose";
  }

  /** Advances the fixed-step simulation and drains gameplay events. */
  advance(dtReal: number, input: InputState): void {
    if (this.state.phase !== "play") return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8 && this.state.phase === "play") {
      const ev: SimEvent[] = [];
      stepSim(this.state, this.level, [input, { l: false, r: false, j: false, a: false, s: false, g: false }], STEP, ev);
      this.eventsOut.push(...ev);
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.runOver) this.finish();
  }

  /** Queued render events since the last call. */
  takeEvents(): SimEvent[] {
    const out = this.eventsOut;
    this.eventsOut = [];
    return out;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    const on = toggleCheat(this.state.cheats, key);
    this.state.cheated = true;
    this.events.onHud?.();
    return on;
  }

  cheatAction(action: CheatAction): void {
    const ev: SimEvent[] = [];
    applyCheatAction(this.state, this.level, action, ev);
    this.state.cheated = true;
    this.eventsOut.push(...ev);
    this.events.onHud?.();
    if (this.state.phase === "win" || this.state.phase === "lose") this.finish();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const S = this.state;
    const won = S.phase === "win";
    const previousBest = this.progress.bestScore;
    const noHit = won && S.hitsTaken === 0;
    const parHit = won && S.par > 0 && S.t <= S.par;
    const bestRank = rankFor(Math.max(0, ...S.players.map((p) => p.bestCombo))).letter;
    const newAchievements: string[] = [];
    if (!S.cheated) {
      if (this.dailyMode) {
        const key = this.dateKey();
        const sameDay = this.progress.daily.date === key;
        const streak = sameDay
          ? this.progress.daily.streak
          : this.progress.daily.date === previousDateKey(key)
            ? this.progress.daily.streak + 1
            : 1;
        this.progress.daily = {
          date: key,
          best: Math.max(sameDay ? this.progress.daily.best : 0, S.score),
          streak,
        };
      } else if (won) {
        const key = String(this.levelIndex);
        this.progress.best[key] = Math.max(this.progress.best[key] ?? 0, S.score);
        this.progress.bestScore = Math.max(this.progress.bestScore, S.score);
        this.progress.bestTime[key] = Math.min(this.progress.bestTime[key] || Infinity, Math.round(S.t * 10) / 10);
        this.progress.medals[key] = (this.progress.medals[key] ?? 0) | medalBits(true, parHit, noHit);
        this.progress.clears += 1;
        if (this.levelIndex >= this.progress.unlocked) {
          this.progress.unlocked = Math.min(MAX_LEVEL, this.levelIndex + 1);
        }
      } else if (S.score > this.progress.bestScore) {
        this.progress.bestScore = S.score;
      }
      const stats = this.progress.stats;
      stats.kos += S.kos;
      if (won) stats.clears += 1;
      if (noHit) stats.perfect += 1;
      stats.bestCombo = Math.max(stats.bestCombo, ...S.players.map((p) => p.bestCombo));
      if (this.endless && !this.dailyMode) stats.bestEndless = Math.max(stats.bestEndless, this.levelIndex - CAMPAIGN_LEVELS);
      stats.playSeconds += S.t;
      for (const achievement of ACHIEVEMENTS) {
        if (this.progress.achievements.includes(achievement.id)) continue;
        if (achievement.check(this.progress)) {
          this.progress.achievements.push(achievement.id);
          newAchievements.push(achievement.name);
        }
      }
      saveProgress(this.progress);
    }
    const result: BeatEmUpResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      score: S.score,
      kos: S.kos,
      timeSec: S.t,
      par: S.par,
      parHit,
      bestScore: this.progress.bestScore,
      newBest: !this.dailyMode && S.score > previousBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS && !this.dailyMode,
      endless: this.endless && !this.dailyMode,
      cheated: S.cheated,
      stars: medalCount(medalBits(won, parHit, noHit)),
      noHit,
      rank: bestRank,
      daily: this.dailyMode,
      dailyBest: this.dailyBest,
      dailyStreak: this.dailyStreak,
      achievements: newAchievements,
      difficulty: this.progress.difficulty,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}
