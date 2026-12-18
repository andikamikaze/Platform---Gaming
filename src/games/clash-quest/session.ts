/*
 * Campaign state for clash-quest: the merge grid, deploy/battle phases, the
 * battle clock and saved progress. No Phaser, no DOM.
 */
import type { RoomContext } from "../../core/rooms/types";
import {
  ClashOnline,
  type OnlineClashAction,
  type OnlineClashState,
  battleView,
} from "./online";
import {
  BATTLE_LIMIT,
  Battle,
  COMBO_MAX,
  COMBO_WINDOW_MS,
  GRID_SIZE,
  type GridHint,
  MAX_TIER,
  TROOP_KEYS,
  type TroopCard,
  armyPower,
  canMerge,
  clampTier,
  comboMultiplier,
  emptyGrid,
  findGridHint,
  mergeCards,
  starsText,
} from "./logic";
import { CAMPAIGN_LEVELS, MAX_PREDEFINED, type ClashQuestLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.clash-quest";
const SCHEMA = 1;

export type Screen = "map" | "play";
export type Phase = "deploy" | "battle" | "win" | "lose";

export type TapAction = "select" | "deselect" | "merge" | "move" | "none";

export interface TapOutcome {
  action: TapAction;
  tier?: number;
}

export interface ClashResult {
  win: boolean;
  level: number;
  stars: number;
  coins: number;
  score: number;
  combo: number;
  message: string;
}

export type CheatAction = "coins" | "spawn" | "refill" | "win";

export interface ClashQuestEvents {
  onHud?: () => void;
  onResult?: (result: ClashResult) => void;
  onFloat?: (message: string) => void;
}

interface Progress {
  schema: number;
  coins: number;
  unlocked: number;
  stars: Record<string, number>;
  best: number;
  tutorialSeen: boolean;
}

function freshProgress(): Progress {
  return { schema: SCHEMA, coins: 0, unlocked: 1, stars: {}, best: 0, tutorialSeen: false };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const stars: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.stars ?? {})) {
      const count = Math.max(0, Math.min(3, Math.floor(Number(value) || 0)));
      if (count > 0) stars[key] = count;
    }
    return {
      schema: SCHEMA,
      coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      stars,
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
      tutorialSeen: Boolean(raw.tutorialSeen),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ ...progress, schema: SCHEMA }));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class ClashQuestSession {
  screen: Screen = "map";
  phase: Phase = "deploy";
  levelIndex: number;
  grid: Array<TroopCard | null> = emptyGrid();
  selected: number | null = null;
  combo = 0;
  maxCombo = 0;
  battle: Battle | null = null;
  lastResult: ClashResult | null = null;
  online: ClashOnline | null = null;

  private progress: Progress;
  private practice = false;
  private readonly events: ClashQuestEvents;
  private readonly now: () => number;
  private readonly random: () => number;
  private lastMergeAt = Number.NEGATIVE_INFINITY;
  private accumulator = 0;

  constructor(
    events: ClashQuestEvents = {},
    options: { now?: () => number; random?: () => number } = {},
  ) {
    this.events = events;
    this.now = options.now ?? (() => Date.now());
    this.random = options.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
  }

  /* ------------------------------ read state ------------------------------ */

  get level(): ClashQuestLevel {
    return levelConfig(this.levelIndex);
  }

  get coins(): number {
    return this.progress.coins;
  }

  get best(): number {
    return this.progress.best;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get tutorialSeen(): boolean {
    return this.progress.tutorialSeen;
  }

  get power(): number {
    return armyPower(this.grid);
  }

  get battleTime(): number {
    return this.battle?.time ?? 0;
  }

  get isEndless(): boolean {
    return this.levelIndex > MAX_PREDEFINED;
  }

  get hasArmy(): boolean {
    return this.grid.some((card) => card !== null);
  }

  starCount(index: number): number {
    return this.progress.stars[String(index)] ?? 0;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get onlineVersion(): number {
    return this.online?.version ?? 0;
  }

  /* ------------------------------- lifecycle ------------------------------ */

  markTutorialSeen(): void {
    if (this.progress.tutorialSeen) return;
    this.progress.tutorialSeen = true;
    saveProgress(this.progress);
  }

  openMap(): void {
    if (this.online) return;
    this.screen = "map";
    this.phase = "deploy";
    this.battle = null;
    this.selected = null;
    this.grid = emptyGrid();
    this.events.onHud?.();
  }

  startLevel(index: number): void {
    if (this.online) return;
    const target = Math.max(1, Math.floor(Number(index) || 1));
    this.beginLevel(Math.min(target, Math.max(1, this.progress.unlocked)), false);
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
    if (this.online) return;
    this.beginLevel(Math.max(1, Math.floor(Number(index) || 1)), true);
  }

  private beginLevel(index: number, practice: boolean): void {
    this.levelIndex = index;
    this.practice = practice;
    this.screen = "play";
    this.phase = "deploy";
    this.battle = null;
    this.selected = null;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastMergeAt = Number.NEGATIVE_INFINITY;
    this.accumulator = 0;
    this.lastResult = null;
    this.grid = emptyGrid();
    this.seedGrid();
    this.events.onHud?.();
  }

  restart(): void {
    if (this.online) {
      if (this.online.state.over) this.online.send({ type: "rematch" });
      return;
    }
    if (this.practice) this.cheatGoTo(this.levelIndex);
    else this.startLevel(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.beginLevel(1, false);
  }

  nextLevel(): void {
    if (this.online) return;
    if (this.practice) this.cheatGoTo(this.levelIndex + 1);
    else this.startLevel(this.levelIndex + 1);
  }

  /* -------------------------------- online -------------------------------- */

  enableOnline(room: RoomContext<OnlineClashState, OnlineClashAction>): void {
    this.online = new ClashOnline(room, { onChange: (state) => this.applyOnlineState(state) });
    this.screen = "play";
    this.levelIndex = this.online.state.level;
    this.applyOnlineState(this.online.state);
  }

  startOnline(): void {
    this.online?.start();
  }

  destroyOnline(): void {
    this.online?.destroy();
    this.online = null;
  }

  /** Host clock: advances the shared auto-battle and publishes snapshots. */
  tickOnline(dtMs: number): void {
    this.online?.tick(dtMs);
  }

  private applyOnlineState(state: OnlineClashState): void {
    const online = this.online;
    if (!online) return;
    const seatIndex = online.seat === 1 ? 1 : 0;
    const seat = state.seats[seatIndex];
    if (!seat) return;
    this.screen = "play";
    this.levelIndex = state.level;
    this.grid = seat.grid.map((card) => (card ? { type: card.type, tier: card.tier } : null));
    this.selected = seat.selected;
    this.combo = seat.combo;
    this.maxCombo = seat.maxCombo;
    this.phase = seat.phase;
    this.battle = battleView(state, seatIndex);
    this.lastResult = state.over ? this.onlineResult(state, seatIndex) : null;
    this.events.onHud?.();
  }

  private onlineResult(state: OnlineClashState, seatIndex: number): ClashResult {
    const win = state.winner === seatIndex;
    const draw = state.winner === null;
    return {
      win,
      level: state.level,
      stars: win ? 3 : 0,
      coins: 0,
      score: state.scores[seatIndex] ?? 0,
      combo: this.maxCombo,
      message: draw
        ? "Draw - both armies fell."
        : win
          ? "You cleared the level first!"
          : "Your rival cleared the level first.",
    };
  }

  private seedGrid(): void {
    const troops = this.level.startTroops;
    for (let index = 0; index < troops.length && index < GRID_SIZE; index += 1) {
      const card = troops[index];
      if (card) this.grid[index] = { type: card.type, tier: clampTier(card.tier) };
    }
  }

  /* -------------------------------- deploy -------------------------------- */

  recruit(): number {
    if (this.screen !== "play" || this.phase !== "deploy") return 0;
    if (this.online) {
      this.online.send({ type: "recruit" });
      return 0;
    }
    let added = 0;
    for (let i = 0; i < 3; i += 1) if (this.spawnRandomTroop(1)) added += 1;
    if (added > 0) this.events.onHud?.();
    return added;
  }

  private spawnRandomTroop(tier: number): boolean {
    const empties: number[] = [];
    for (let index = 0; index < this.grid.length; index += 1) if (!this.grid[index]) empties.push(index);
    if (empties.length === 0) return false;
    const slot = empties[Math.floor(this.random() * empties.length)];
    const type = TROOP_KEYS[Math.floor(this.random() * TROOP_KEYS.length)];
    if (slot === undefined || !type) return false;
    this.grid[slot] = { type, tier: clampTier(tier) };
    return true;
  }

  /** Tap/click on a board cell: select, merge or move/swap. */
  tapCell(index: number): TapOutcome {
    if (this.screen !== "play" || this.phase !== "deploy") return { action: "none" };
    if (index < 0 || index >= GRID_SIZE) return { action: "none" };
    if (this.online) {
      this.online.send({ type: "tap", index });
      return { action: "none" };
    }
    const target = this.grid[index] ?? null;

    if (this.selected === null) {
      if (!target) return { action: "none" };
      this.selected = index;
      this.events.onHud?.();
      return { action: "select" };
    }

    if (this.selected === index) {
      this.selected = null;
      this.events.onHud?.();
      return { action: "deselect" };
    }

    const from = this.selected;
    this.selected = null;
    const source = this.grid[from] ?? null;
    if (!source) {
      this.events.onHud?.();
      return { action: "none" };
    }

    if (target && canMerge(source, target)) {
      const merged = mergeCards(source, target);
      this.grid[index] = merged;
      this.grid[from] = null;
      this.registerMerge();
      this.events.onHud?.();
      return { action: "merge", tier: merged.tier };
    }

    this.grid[index] = source;
    this.grid[from] = target;
    this.events.onHud?.();
    return { action: "move" };
  }

  private registerMerge(): void {
    const now = this.now();
    if (now - this.lastMergeAt <= COMBO_WINDOW_MS) {
      this.combo = Math.min(COMBO_MAX, this.combo + 1);
    } else {
      this.combo = 1;
    }
    this.lastMergeAt = now;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
  }

  hint(): GridHint {
    return findGridHint(this.grid);
  }

  /* -------------------------------- battle -------------------------------- */

  beginBattle(): boolean {
    if (this.screen !== "play" || this.phase !== "deploy") return false;
    if (this.online) {
      if (!this.hasArmy) return false;
      this.online.send({ type: "battle" });
      return true;
    }
    const cards = this.grid.filter((card): card is TroopCard => card !== null);
    if (cards.length === 0) return false;
    this.battle = new Battle(cards, this.level.waves, comboMultiplier(this.combo), this.level.timeLimit);
    this.phase = "battle";
    this.selected = null;
    this.accumulator = 0;
    this.events.onHud?.();
    return true;
  }

  /** Advances the battle clock; returns true when something changed on screen. */
  tick(dtSeconds: number): boolean {
    if (this.online) return false;
    if (this.phase !== "battle" || !this.battle) return false;
    this.accumulator += Math.max(0, dtSeconds);
    let changed = false;
    let guard = 0;
    while (this.accumulator >= 0.25 && guard < 8) {
      this.accumulator -= 0.25;
      guard += 1;
      const status = this.battle.step();
      changed = true;
      if (status !== "ongoing") {
        this.resolveBattle(status === "win");
        break;
      }
    }
    if (changed) this.events.onHud?.();
    return changed;
  }

  private resolveBattle(win: boolean): void {
    const battle = this.battle;
    if (!battle) return;
    const level = this.level;
    const total = battle.player.length || 1;
    const left = battle.playerLeft();
    let stars = 0;
    let coins = 0;
    let score = 0;

    if (win) {
      stars = 1;
      if (left > total * 0.5) stars = 2;
      if (this.maxCombo >= 3) stars = 3;
      coins = level.reward + left * 5 + this.maxCombo * 8;
      score = this.power + coins + stars * 50;
      if (!this.practice) {
        const key = String(this.levelIndex);
        this.progress.stars[key] = Math.max(this.progress.stars[key] ?? 0, stars);
        this.progress.coins += coins;
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.best = Math.max(this.progress.best, score);
        saveProgress(this.progress);
      }
      this.phase = "win";
      const cleared = this.levelIndex === CAMPAIGN_LEVELS ? " Level 100 cleared! Endless mode unlocked." : "";
      this.lastResult = {
        win: true,
        level: this.levelIndex,
        stars,
        coins,
        score,
        combo: this.maxCombo,
        message: `Victory! ${starsText(stars)} +${coins} coins.${cleared}`,
      };
    } else {
      coins = Math.max(5, Math.floor(level.reward * 0.15));
      score = this.power;
      if (!this.practice) {
        this.progress.coins += coins;
        this.progress.best = Math.max(this.progress.best, score);
        saveProgress(this.progress);
      }
      this.phase = "lose";
      const reason = battle.time <= 0 ? "Time ran out." : "Your army was defeated.";
      this.lastResult = {
        win: false,
        level: this.levelIndex,
        stars: 0,
        coins,
        score,
        combo: this.maxCombo,
        message: `${reason} Try merging to higher tiers before battle.`,
      };
    }

    this.events.onResult?.(this.lastResult);
    this.events.onHud?.();
  }

  /* -------------------------------- cheats -------------------------------- */

  cheat(action: CheatAction): string {
    if (this.online) return "Cheats are disabled online.";
    if (action === "coins") {
      this.progress.coins += 500;
      saveProgress(this.progress);
      this.events.onHud?.();
      return "+500 coins";
    }

    if (this.screen !== "play" || this.phase !== "deploy") this.startLevel(this.levelIndex);

    if (action === "spawn") {
      const empties: number[] = [];
      for (let index = 0; index < this.grid.length; index += 1) if (!this.grid[index]) empties.push(index);
      const slot = empties[Math.floor(this.random() * empties.length)];
      const type = TROOP_KEYS[Math.floor(this.random() * TROOP_KEYS.length)];
      if (slot === undefined || !type) return "No empty slot";
      this.grid[slot] = { type, tier: MAX_TIER };
      this.events.onHud?.();
      return "Spawned a tier-4 troop";
    }

    if (action === "refill") {
      for (let index = 0; index < this.grid.length; index += 1) {
        if (this.grid[index]) continue;
        const type = TROOP_KEYS[Math.floor(this.random() * TROOP_KEYS.length)] ?? "barbarian";
        this.grid[index] = { type, tier: 1 };
      }
      this.events.onHud?.();
      return "Grid refilled";
    }

    // Instant win keeps the legacy behaviour: progress and reward are granted.
    let cards = this.grid.filter((card): card is TroopCard => card !== null);
    if (cards.length === 0) {
      this.spawnRandomTroop(2);
      cards = this.grid.filter((card): card is TroopCard => card !== null);
    }
    this.battle = new Battle(cards, [], 1, Math.max(1, this.level.timeLimit || BATTLE_LIMIT));
    this.maxCombo = Math.max(this.maxCombo, 3);
    this.phase = "battle";
    this.resolveBattle(true);
    return "Instant win";
  }
}
