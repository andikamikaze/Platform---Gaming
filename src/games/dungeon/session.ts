/*
 * Dungeon play session: campaign level, run state, cheats, hints and
 * saved progress. Rules live in logic.ts; the scene renders this state and
 * forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy miniDungeonCampaign_*
 * keys are intentionally ignored (the migration resets progress).
 */
import {
  type CheatKind,
  type DungeonState,
  type ParsedLevel,
  type Vec,
  act,
  active,
  current,
  hintPath,
  newGame,
  score,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, parsedLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.dungeon";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatToggle = Extract<CheatKind, "god" | "reveal" | "freeze">;
export type CheatAction = Extract<CheatKind, "heal" | "key" | "slay" | "warp" | "coins">;

export const CHEAT_TOGGLES: ReadonlyArray<readonly [CheatToggle, string]> = [
  ["god", "God mode"],
  ["reveal", "Reveal map"],
  ["freeze", "Freeze enemies"],
];

export const CHEAT_ACTIONS: ReadonlyArray<readonly [CheatAction, string]> = [
  ["heal", "Full heal"],
  ["key", "Give key"],
  ["slay", "Slay all"],
  ["warp", "Warp to exit"],
  ["coins", "+10 coins"],
];

export interface DungeonProgress {
  schema: number;
  unlocked: number;
  best: number;
}

export interface DungeonResult {
  level: number;
  won: boolean;
  score: number;
  best: number;
  newBest: boolean;
  coins: number;
  kills: number;
  steps: number;
  cheated: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface DungeonEvents {
  onHud?: () => void;
  onResult?: (result: DungeonResult) => void;
}

function freshProgress(): DungeonProgress {
  return { schema: SCHEMA, unlocked: 1, best: 0 };
}

function loadProgress(): DungeonProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<DungeonProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: DungeonProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Dungeon run: a campaign crypt played turn by turn. */
export class DungeonSession {
  levelIndex = 1;
  level = levelConfig(1);
  parsed: ParsedLevel = parsedLevel(1);
  state: DungeonState;

  private progress: DungeonProgress;
  private runSeq = 0;
  private overHandled = false;
  private readonly events: DungeonEvents;

  // No HUD/result events in the constructor: the scene's session field is not
  // assigned yet, so emitting here would crash the play page.
  constructor(events: DungeonEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.state = newGame(this.parsed, this.levelIndex, this.nextSeed());
    this.load(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get player(): DungeonState["players"][number] | undefined {
    return this.state.players[0];
  }

  get hp(): number {
    return Math.max(0, this.player?.hp ?? 0);
  }

  get coins(): number {
    return this.player?.coins ?? 0;
  }

  get kills(): number {
    return this.player?.kills ?? 0;
  }

  get steps(): number {
    return this.player?.steps ?? 0;
  }

  get round(): number {
    return this.state.round;
  }

  get hasKey(): boolean {
    return this.state.key.holder === 0;
  }

  get best(): number {
    return this.progress.best;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get scoreNow(): number {
    return score(this.state, 0);
  }

  get assisted(): boolean {
    return this.state.cheated;
  }

  get over(): boolean {
    return this.state.phase !== "play";
  }

  statusText(): string {
    if (this.state.phase === "clear") return "Level clear";
    if (this.state.phase === "lose") return "You fell";
    const myTurn = current(this.state) === 0 && active(this.state, 0);
    return myTurn ? "Your turn" : "Enemies moving";
  }

  cheatOn(key: CheatToggle): boolean {
    if (key === "god") return this.player?.god ?? false;
    return this.state.cheats[key];
  }

  /* ------------------------------- campaign ------------------------------ */

  /** Loads a level and starts a fresh run. Emits nothing. */
  load(index: number, practice = false): void {
    const max = practice ? UNLOCKED_CAP : Math.max(CAMPAIGN_LEVELS, this.progress.unlocked);
    this.levelIndex = Math.max(1, Math.min(max, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.parsed = parsedLevel(this.levelIndex);
    this.state = newGame(this.parsed, this.levelIndex, this.nextSeed());
    this.state.cheated = practice;
    this.overHandled = false;
  }

  /** Loads any level for practice; clears never save progress or bests. */
  cheatGoTo(index: number): void {
    this.load(index, true);
    this.events.onHud?.();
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

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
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

  move(dx: number, dy: number): boolean {
    if (!this.canPlay()) return false;
    const moved = act(this.state, this.parsed, { t: "move", d: [dx, dy] }, 0);
    if (moved) this.afterAction();
    return moved;
  }

  wait(): boolean {
    if (!this.canPlay()) return false;
    const waited = act(this.state, this.parsed, { t: "wait" }, 0);
    if (waited) this.afterAction();
    return waited;
  }

  applyCheat(cheat: CheatKind): boolean {
    const applied = act(this.state, this.parsed, { t: "cheat", c: cheat }, 0);
    if (applied) this.afterAction();
    return applied;
  }

  /** Shortest-path preview toward the key (or the exit when the key is held). */
  hint(max = 7): Vec[] {
    const player = this.player;
    if (!player || this.over) return [];
    const target = this.hasKey ? this.state.exit : this.state.key;
    return hintPath(this.parsed, player, target, max);
  }

  /* ------------------------------- internals ----------------------------- */

  private nextSeed(): number {
    const seed = (this.levelIndex * 0x9e3779b1 + this.runSeq * 0x85ebca6b) >>> 0;
    this.runSeq = (this.runSeq + 1) >>> 0;
    return seed;
  }

  private canPlay(): boolean {
    return this.state.phase === "play" && current(this.state) === 0 && active(this.state, 0);
  }

  private afterAction(): void {
    this.events.onHud?.();
    if (this.state.phase !== "play") this.finish();
  }

  private finish(): void {
    if (this.overHandled) return;
    this.overHandled = true;
    const won = this.state.phase === "clear";
    const points = score(this.state, 0);
    const previousBest = this.progress.best;
    if (!this.state.cheated) {
      if (points > this.progress.best) this.progress.best = points;
      if (won) this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      score: points,
      best: this.progress.best,
      newBest: !this.state.cheated && points > previousBest,
      coins: this.coins,
      kills: this.kills,
      steps: this.steps,
      cheated: this.state.cheated,
      campaignComplete: won && !this.state.cheated && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }
}
